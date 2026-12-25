import {
  defineEventHandler,
  getRouterParam,
  getCookie,
  getRequestHeader,
  setHeader,
  setResponseStatus,
  createError
} from 'h3'

const ALLOWED_COLLECTIONS = new Set([
  'nitf_areas',
  'nitf_locations',
  'nitf_dispatches',
  'nitf_trips',
  'nitf_gear_items',
  'nitf_gear_types',
  'nitf_gear_sets',
  'nitf_gear_reviews',
  'nitf_loadouts',
  'nitf_media'
])

const NO_STORE_COLLECTIONS = new Set([
  'nitf_locations',
  'nitf_dispatches',
  'nitf_trips',
  'nitf_areas',
  'nitf_media'
])

export default defineEventHandler(async (event) => {
  const method = (event.method || event.node?.req?.method || 'GET').toUpperCase()
  if (method !== 'GET' && method !== 'HEAD') {
    throw createError({
      statusCode: 405,
      statusMessage: 'Method Not Allowed'
    })
  }

  const rawPath = getRouterParam(event, 'path') || ''
  const normalizedPath = rawPath.replace(/^\/+|\/+$/g, '')

  let decodedPath = normalizedPath
  try {
    decodedPath = decodeURIComponent(normalizedPath)
  } catch {
    throw createError({
      statusCode: 403,
      statusMessage: 'Forbidden CMS path'
    })
  }

  if (
    !normalizedPath ||
    normalizedPath.includes('..') ||
    decodedPath.includes('..') ||
    normalizedPath.includes('\\') ||
    decodedPath.includes('\\') ||
    normalizedPath.includes('\0') ||
    decodedPath.includes('\0')
  ) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Forbidden CMS path'
    })
  }

  const collection = normalizedPath.split('/')[0] || ''
  if (!ALLOWED_COLLECTIONS.has(collection)) {
    throw createError({
      statusCode: 403,
      statusMessage: `Forbidden CMS collection: ${collection}`
    })
  }

  const config = typeof useRuntimeConfig === 'function' ? useRuntimeConfig(event) : undefined
  const targetBase = String(
    config?.cmsApiInternal || process.env.NUXT_CMS_API_INTERNAL || process.env.CMS_API_INTERNAL || 'http://localhost:3000/api'
  ).replace(/\/+$/, '')

  // Preserve query string parameters
  const reqUrl = event.node?.req?.url || ''
  const queryIndex = reqUrl.indexOf('?')
  const queryString = queryIndex !== -1 ? reqUrl.slice(queryIndex) : ''

  const targetUrl = `${targetBase}/${normalizedPath}${queryString}`

  const sessionToken = getCookie(event, 'nitf_field_pass')
  const headers: Record<string, string> = {}
  const acceptHeader = getRequestHeader(event, 'accept')
  if (acceptHeader) {
    headers.accept = acceptHeader
  }
  const rangeHeader = getRequestHeader(event, 'range')
  if (rangeHeader) {
    headers.range = rangeHeader
  }
  if (sessionToken) {
    headers['x-field-pass-session'] = sessionToken
  }

  if (NO_STORE_COLLECTIONS.has(collection) || Boolean(sessionToken)) {
    setHeader(event, 'Cache-Control', 'private, no-store')
  }

  let upstream: Response
  try {
    upstream = await fetch(targetUrl, {
      method,
      headers
    })
  } catch (err: any) {
    throw createError({
      statusCode: 502,
      statusMessage: `CMS Proxy Error: ${err?.message || 'Could not connect to CMS'}`
    })
  }

  const contentType = upstream.headers.get('content-type') || ''
  if (contentType) {
    setHeader(event, 'Content-Type', contentType)
  }
  const acceptRanges = upstream.headers.get('accept-ranges')
  if (acceptRanges) {
    setHeader(event, 'Accept-Ranges', acceptRanges)
  }
  const contentRange = upstream.headers.get('content-range')
  if (contentRange) {
    setHeader(event, 'Content-Range', contentRange)
  }
  const contentLength = upstream.headers.get('content-length')
  if (contentLength) {
    setHeader(event, 'Content-Length', contentLength)
  }

  if (!upstream.ok) {
    let errorData: any = undefined
    try {
      errorData = contentType.includes('application/json') ? await upstream.json() : await upstream.text()
    } catch {
      errorData = undefined
    }
    throw createError({
      statusCode: upstream.status,
      statusMessage: upstream.statusText || 'CMS Proxy Error',
      data: errorData
    })
  }

  setResponseStatus(event, upstream.status)

  if (method === 'HEAD') {
    return null
  }

  if (contentType.includes('application/json')) {
    return await upstream.json()
  }

  const buf = await upstream.arrayBuffer()
  return Buffer.from(buf)
})
