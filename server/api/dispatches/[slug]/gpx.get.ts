import path from 'node:path'
import {
  defineEventHandler,
  getRouterParam,
  getCookie,
  setHeader,
  createError
} from 'h3'

function sanitizeFilename(rawName: string | undefined, fallbackSlug: string): string {
  const safeSlug = fallbackSlug.replace(/[^a-zA-Z0-9._-]/g, '_') || 'track'
  const fallback = `${safeSlug}.gpx`
  if (!rawName) return fallback

  const base = path.posix
    .basename(rawName.replaceAll('\\', '/'))
    .replace(/["'\r\n\x00-\x1f\x7f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^\.+/, '')

  if (!base) return fallback
  return base.toLowerCase().endsWith('.gpx') ? base : `${base}.gpx`
}

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'private, no-store')

  const slug = String(getRouterParam(event, 'slug') || '').trim()
  if (!slug) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Dispatch slug is required'
    })
  }

  const sessionToken = getCookie(event, 'nitf_field_pass')
  if (!sessionToken) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Field Pass required to download GPX tracks',
      data: { error: 'Field Pass required to download GPX tracks' }
    })
  }

  const config = typeof useRuntimeConfig === 'function' ? useRuntimeConfig(event) : undefined
  const cmsInternal = String(
    config?.cmsApiInternal || process.env.NUXT_CMS_API_INTERNAL || process.env.CMS_API_INTERNAL || 'http://localhost:3000/api'
  ).replace(/\/+$/, '')

  let cmsOrigin: string
  try {
    cmsOrigin = new URL(cmsInternal).origin
  } catch {
    throw createError({
      statusCode: 500,
      statusMessage: 'Invalid CMS_API_INTERNAL configuration'
    })
  }

  let dispatchRes: Response
  try {
    dispatchRes = await fetch(
      `${cmsInternal}/nitf_dispatches?where[slug][equals]=${encodeURIComponent(slug)}&depth=1&limit=1`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'x-field-pass-session': sessionToken
        }
      }
    )
  } catch (err: any) {
    throw createError({
      statusCode: 502,
      statusMessage: `CMS GPX lookup error: ${err?.message || 'Could not reach CMS'}`
    })
  }

  if (dispatchRes.status === 401 || dispatchRes.status === 403) {
    throw createError({
      statusCode: dispatchRes.status,
      statusMessage: 'Field Pass required to download GPX tracks',
      data: { error: 'Field Pass required to download GPX tracks' }
    })
  }

  if (!dispatchRes.ok) {
    throw createError({
      statusCode: dispatchRes.status,
      statusMessage: 'Could not retrieve dispatch'
    })
  }

  const dispatchData = (await dispatchRes.json().catch(() => ({}))) as { docs?: any[] }
  const doc = Array.isArray(dispatchData.docs) ? dispatchData.docs[0] : undefined
  if (!doc) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Dispatch not found'
    })
  }

  const gpxField = doc.gpx_file
  const rawFileUrl =
    typeof gpxField === 'object' && gpxField !== null
      ? gpxField.url
      : typeof gpxField === 'string' && (gpxField.startsWith('/') || gpxField.startsWith('http'))
        ? gpxField
        : undefined

  if (!rawFileUrl) {
    if (doc.has_gpx_file === false) {
      throw createError({
        statusCode: 404,
        statusMessage: 'No GPX track attached to this dispatch',
        data: { error: 'No GPX track attached to this dispatch' }
      })
    }
    throw createError({
      statusCode: 403,
      statusMessage: 'Field Pass required to download GPX tracks',
      data: { error: 'Field Pass required to download GPX tracks' }
    })
  }

  let resolvedUrl: URL
  try {
    resolvedUrl = new URL(rawFileUrl, cmsOrigin)
  } catch {
    throw createError({
      statusCode: 502,
      statusMessage: 'Invalid GPX media URL'
    })
  }

  if (resolvedUrl.protocol !== 'http:' && resolvedUrl.protocol !== 'https:') {
    throw createError({
      statusCode: 502,
      statusMessage: 'Unsupported GPX URL protocol'
    })
  }

  const fileHeaders: Record<string, string> = {
    Accept: 'application/gpx+xml, application/xml, text/xml, */*'
  }
  if (resolvedUrl.origin === cmsOrigin) {
    fileHeaders['x-field-pass-session'] = sessionToken
  }

  let fileRes: Response
  try {
    fileRes = await fetch(resolvedUrl.toString(), {
      method: 'GET',
      headers: fileHeaders
    })
  } catch (err: any) {
    throw createError({
      statusCode: 502,
      statusMessage: `GPX download error: ${err?.message || 'Could not retrieve GPX file'}`
    })
  }

  if (fileRes.status === 401 || fileRes.status === 403) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Field Pass required to download GPX tracks',
      data: { error: 'Field Pass required to download GPX tracks' }
    })
  }

  if (!fileRes.ok) {
    throw createError({
      statusCode: fileRes.status,
      statusMessage: 'Failed to retrieve GPX file'
    })
  }

  const rawFilename =
    (typeof gpxField === 'object' && gpxField !== null ? gpxField.filename : undefined) ||
    path.posix.basename(resolvedUrl.pathname)
  const safeFilename = sanitizeFilename(rawFilename, slug)

  setHeader(event, 'Content-Type', 'application/gpx+xml; charset=utf-8')
  setHeader(event, 'Content-Disposition', `attachment; filename="${safeFilename}"`)
  setHeader(event, 'Cache-Control', 'private, no-store')

  const buf = await fileRes.arrayBuffer()
  return Buffer.from(buf)
})
