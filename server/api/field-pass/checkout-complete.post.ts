import {
  defineEventHandler,
  readBody,
  getCookie,
  setCookie,
  deleteCookie,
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

const SESSION_COOKIE_MAX_AGE = 60 * 60 * 24 * 30 // 30 days

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'private, no-store')

  const config = typeof useRuntimeConfig === 'function' ? useRuntimeConfig(event) : undefined
  const cmsInternal = String(
    config?.cmsApiInternal || process.env.NUXT_CMS_API_INTERNAL || process.env.CMS_API_INTERNAL || 'http://localhost:3000/api'
  ).replace(/\/+$/, '')

  const body = ((await readBody(event).catch(() => ({}))) || {}) as {
    checkoutId?: string
    checkout_id?: string
  }
  const checkoutId = String(body.checkoutId || body.checkout_id || '').trim()
  if (!checkoutId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'checkoutId is required'
    })
  }

  const pendingRaw = getCookie(event, 'nitf_checkout_pending')
  if (!pendingRaw) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Missing pending checkout cookie'
    })
  }

  let parsed: { checkoutId?: string; checkoutProof?: string } | null = null
  try {
    parsed = JSON.parse(pendingRaw)
  } catch {
    parsed = null
  }

  if (!parsed || parsed.checkoutId !== checkoutId || !parsed.checkoutProof) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Checkout proof mismatch'
    })
  }

  let upstream: Response
  try {
    upstream = await fetch(
      `${cmsInternal}/field-pass/checkout-complete?checkout_id=${encodeURIComponent(checkoutId)}`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'x-field-pass-checkout-proof': parsed.checkoutProof
        }
      }
    )
  } catch (err: any) {
    throw createError({
      statusCode: 502,
      statusMessage: `Checkout completion proxy error: ${err?.message || 'Could not reach CMS'}`
    })
  }

  const data = (await upstream.json().catch(() => ({}))) as Record<string, any>
  if (!upstream.ok) {
    throw createError({
      statusCode: upstream.status,
      statusMessage: data?.error || upstream.statusText || 'Checkout verification failed',
      data
    })
  }

  if (data.activated && data.sessionToken) {
    const secure = isSecureCookie(event, config)
    setCookie(event, 'nitf_field_pass', String(data.sessionToken), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_COOKIE_MAX_AGE,
      secure
    })
    deleteCookie(event, 'nitf_checkout_pending', {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure
    })
    return {
      activated: true,
      member: data.member ?? null
    }
  }

  return {
    activated: false,
    member: null
  }
})
