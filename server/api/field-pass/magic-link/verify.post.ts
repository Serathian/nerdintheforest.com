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

function sanitizeRedirectTo(raw: unknown): string {
  if (typeof raw !== 'string') return '/'
  const trimmed = raw.trim()
  return /^\/(?![\/\\])/.test(trimmed) ? trimmed : '/'
}

const SESSION_COOKIE_MAX_AGE = 60 * 60 * 24 * 30 // 30 days

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'private, no-store')

  const config = typeof useRuntimeConfig === 'function' ? useRuntimeConfig(event) : undefined
  const cmsInternal = String(
    config?.cmsApiInternal || process.env.NUXT_CMS_API_INTERNAL || process.env.CMS_API_INTERNAL || 'http://localhost:3000/api'
  ).replace(/\/+$/, '')

  const body = ((await readBody(event).catch(() => ({}))) || {}) as {
    token?: string
  }
  const token = typeof body.token === 'string' ? body.token.trim() : ''
  if (!token) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Magic-link token is required'
    })
  }

  let upstream: Response
  try {
    upstream = await fetch(`${cmsInternal}/field-pass/magic-link/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({ token })
    })
  } catch (err: any) {
    throw createError({
      statusCode: 502,
      statusMessage: `Magic-link verification proxy error: ${err?.message || 'Could not reach CMS'}`
    })
  }

  const data = (await upstream.json().catch(() => ({}))) as Record<string, any>
  if (!upstream.ok) {
    throw createError({
      statusCode: upstream.status,
      statusMessage: data?.error || upstream.statusText || 'Invalid or expired magic link',
      data
    })
  }

  if (!data.sessionToken || typeof data.sessionToken !== 'string') {
    throw createError({
      statusCode: 502,
      statusMessage: 'CMS verification did not return a session token'
    })
  }

  setCookie(event, 'nitf_field_pass', data.sessionToken, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_COOKIE_MAX_AGE,
    secure: isSecureCookie(event, config)
  })

  return {
    ok: Boolean(data.ok ?? true),
    member: data.member ?? null,
    redirectTo: sanitizeRedirectTo(data.redirectTo)
  }
})
