import {
  defineEventHandler,
  getQuery,
  getCookie,
  setHeader,
  createError
} from 'h3'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'private, no-store')

  const query = getQuery(event)
  const type = String(query.type || '').trim()
  const slug = String(query.slug || '').trim()

  if ((type !== 'location' && type !== 'dispatch') || !slug) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Query params type (location|dispatch) and slug are required'
    })
  }

  const config = typeof useRuntimeConfig === 'function' ? useRuntimeConfig(event) : undefined
  const cmsInternal = String(
    config?.cmsApiInternal || process.env.NUXT_CMS_API_INTERNAL || process.env.CMS_API_INTERNAL || 'http://localhost:3000/api'
  ).replace(/\/+$/, '')

  const sessionToken = getCookie(event, 'nitf_field_pass')
  const headers: Record<string, string> = {
    Accept: 'application/json'
  }
  if (sessionToken) {
    headers['x-field-pass-session'] = sessionToken
  }

  let upstream: Response
  try {
    upstream = await fetch(
      `${cmsInternal}/field-pass/gate-status?type=${encodeURIComponent(type)}&slug=${encodeURIComponent(slug)}`,
      {
        method: 'GET',
        headers
      }
    )
  } catch (err: any) {
    throw createError({
      statusCode: 502,
      statusMessage: `Gate status proxy error: ${err?.message || 'Could not reach CMS'}`
    })
  }

  const data = (await upstream.json().catch(() => ({}))) as Record<string, any>
  if (!upstream.ok) {
    throw createError({
      statusCode: upstream.status,
      statusMessage: data?.error || upstream.statusText || 'Gate status check failed',
      data
    })
  }

  return {
    exists: Boolean(data.exists),
    locked: Boolean(data.locked)
  }
})
