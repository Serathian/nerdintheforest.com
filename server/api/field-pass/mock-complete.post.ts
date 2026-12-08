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
    checkoutId?: string
  }

  let upstream: Response
  try {
    upstream = await fetch(`${cmsInternal}/field-pass/mock-complete`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        email: body.email,
        checkoutId: body.checkoutId
      })
    })
  } catch (err: any) {
    throw createError({
      statusCode: 502,
      statusMessage: `Mock checkout proxy error: ${err?.message || 'Could not reach CMS'}`
    })
  }

  const data = (await upstream.json().catch(() => ({}))) as Record<string, any>
  if (!upstream.ok) {
    throw createError({
      statusCode: upstream.status,
      statusMessage: data?.error || upstream.statusText || 'Mock checkout failed',
      data
    })
  }

  const { sessionToken: _stripped, ...safeData } = data
  return safeData
})
