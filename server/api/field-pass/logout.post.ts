import {
  defineEventHandler,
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

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  const config = typeof useRuntimeConfig === 'function' ? useRuntimeConfig(event) : undefined

  deleteCookie(event, 'nitf_field_pass', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: isSecureCookie(event, config)
  })

  return { ok: true }
})
