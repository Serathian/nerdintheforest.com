import {
  defineEventHandler,
  readBody,
  setHeader,
  createError
} from 'h3'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'private, no-store')

  const config = typeof useRuntimeConfig === 'function' ? useRuntimeConfig(event) : undefined
  const cmsInternal = String(
    config?.cmsApiInternal || process.env.NUXT_CMS_API_INTERNAL || process.env.CMS_API_INTERNAL || 'http://localhost:3000/api'
  ).replace(/\/+$/, '')

  const body = ((await readBody(event).catch(() => ({}))) || {}) as {
    email?: string
    redirectTo?: string
  }

  let upstream: Response
  try {
    upstream = await fetch(`${cmsInternal}/field-pass/magic-link/request`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        email: body.email,
        redirectTo: body.redirectTo
      })
    })
  } catch (err: any) {
    throw createError({
      statusCode: 502,
      statusMessage: `Magic-link request proxy error: ${err?.message || 'Could not reach CMS'}`
    })
  }

  const data = (await upstream.json().catch(() => ({}))) as Record<string, any>
  if (!upstream.ok) {
    throw createError({
      statusCode: upstream.status,
      statusMessage: data?.error || upstream.statusText || 'Magic-link request failed',
      data
    })
  }

  return data
})
