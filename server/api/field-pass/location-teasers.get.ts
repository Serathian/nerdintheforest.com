import {
  defineEventHandler,
  getCookie,
  setHeader,
  createError
} from 'h3'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'private, no-store')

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
    upstream = await fetch(`${cmsInternal}/field-pass/location-teasers`, {
      method: 'GET',
      headers
    })
  } catch (err: any) {
    throw createError({
      statusCode: 502,
      statusMessage: `Location teasers proxy error: ${err?.message || 'Could not reach CMS'}`
    })
  }

  const data = (await upstream.json().catch(() => ({}))) as Record<string, any>
  if (!upstream.ok) {
    throw createError({
      statusCode: upstream.status,
      statusMessage: data?.error || upstream.statusText || 'Failed to load location teasers',
      data
    })
  }

  return {
    docs: Array.isArray(data.docs) ? data.docs : []
  }
})
