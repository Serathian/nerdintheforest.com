import {
  defineEventHandler,
  getCookie,
  deleteCookie,
  setHeader,
  getRequestHeader,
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

const DEFAULT_DEV_CAPABILITIES = {
  mockCheckout: false,
  devOutbox: false
}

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

  try {
    const upstream = await fetch(`${cmsInternal}/field-pass/session`, {
      method: 'GET',
      headers
    })

    if (!upstream.ok) {
      return {
        authenticated: false,
        member: null,
        devCapabilities: { ...DEFAULT_DEV_CAPABILITIES }
      }
    }

    const data = (await upstream.json().catch(() => ({}))) as Record<string, any>
    const authenticated = Boolean(data.authenticated)

    if (!authenticated && sessionToken) {
      deleteCookie(event, 'nitf_field_pass', {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: isSecureCookie(event, config)
      })
    }

    return {
      authenticated,
      member: authenticated ? (data.member ?? null) : null,
      devCapabilities: {
        mockCheckout: Boolean(data.devCapabilities?.mockCheckout),
        devOutbox: Boolean(data.devCapabilities?.devOutbox)
      }
    }
  } catch {
    return {
      authenticated: false,
      member: null,
      devCapabilities: { ...DEFAULT_DEV_CAPABILITIES }
    }
  }
})
