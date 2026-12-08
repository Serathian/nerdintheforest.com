import {
  defineEventHandler,
  readBody,
  setCookie,
  setHeader,
  getRequestHeader,
  createError,
  type H3Event
} from 'h3'

function isSecureCookie(event: H3Event, config: any): boolean {
  const override = String(config?.cookieSecure ?? process.env.COOKIE_SECURE ?? '').trim().toLowerCase()
  if (override === 'true') return true
  if (override === 'false') return false
  const forwardedProto = getRequestHeader(event, 'x-forwarded-proto') || ''
  const firstProto = forwardedProto.split(',')[0]?.trim().toLowerCase()
  if (firstProto === 'https') return true
  if ((event.node?.req?.socket as any)?.encrypted === true) return true
  return false
}

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'private, no-store')

  const config = typeof useRuntimeConfig === 'function' ? useRuntimeConfig(event) : undefined
  const cmsInternal = String(
    config?.cmsApiInternal || process.env.NUXT_CMS_API_INTERNAL || process.env.CMS_API_INTERNAL || 'http://localhost:3000/api'
  ).replace(/\/+$/, '')

  const body = ((await readBody(event).catch(() => ({}))) || {}) as {
    email?: string
    returnTo?: string
  }

  let upstream: Response
  try {
    upstream = await fetch(`${cmsInternal}/field-pass/checkout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        email: body.email,
        returnTo: body.returnTo
      })
    })
  } catch (err: any) {
    throw createError({
      statusCode: 502,
      statusMessage: `Checkout proxy error: ${err?.message || 'Could not reach CMS'}`
    })
  }

  const data = (await upstream.json().catch(() => ({}))) as Record<string, any>
  if (!upstream.ok) {
    throw createError({
      statusCode: upstream.status,
      statusMessage: data?.error || upstream.statusText || 'Checkout creation failed',
      data
    })
  }

  const { checkoutUrl, checkoutId, checkoutProof, mode } = data
  if (!checkoutUrl || !checkoutId || !checkoutProof) {
    throw createError({
      statusCode: 502,
      statusMessage: 'Invalid checkout response from CMS'
    })
  }

  setCookie(
    event,
    'nitf_checkout_pending',
    JSON.stringify({ checkoutId, checkoutProof }),
    {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 1800,
      secure: isSecureCookie(event, config)
    }
  )

  return {
    checkoutUrl,
    checkoutId,
    mode: mode || 'polar'
  }
})
