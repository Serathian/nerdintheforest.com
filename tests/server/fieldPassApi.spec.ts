import { createRequire } from 'node:module'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import { Readable } from 'node:stream'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

vi.mock('h3', async () => {
  const rootReq = createRequire(import.meta.url)
  const nuxtPkg = rootReq.resolve('nuxt/package.json')
  const nuxtReq = createRequire(nuxtPkg)
  return nuxtReq('h3')
})

import { createEvent, type H3Event } from 'h3'

import cmsProxyHandler from '../../server/api/cms/[...path]'
import checkoutHandler from '../../server/api/field-pass/checkout.post'
import checkoutCompleteHandler from '../../server/api/field-pass/checkout-complete.post'
import mockCompleteHandler from '../../server/api/field-pass/mock-complete.post'
import polarWebhookHandler from '../../server/api/field-pass/webhooks/polar.post'
import magicLinkRequestHandler from '../../server/api/field-pass/magic-link/request.post'
import magicLinkVerifyHandler from '../../server/api/field-pass/magic-link/verify.post'
import sessionHandler from '../../server/api/field-pass/session.get'
import logoutHandler from '../../server/api/field-pass/logout.post'
import gateStatusHandler from '../../server/api/field-pass/gate-status.get'
import dispatchTeasersHandler from '../../server/api/field-pass/dispatch-teasers.get'
import locationTeasersHandler from '../../server/api/field-pass/location-teasers.get'
import devOutboxHandler from '../../server/api/field-pass/dev/outbox.get'
import dispatchGpxHandler from '../../server/api/dispatches/[slug]/gpx.get'

function makeEvent(opts: {
  method?: string
  url?: string
  headers?: Record<string, string>
  body?: string | Buffer
  params?: Record<string, string>
  encrypted?: boolean
} = {}): H3Event {
  const socket = new Socket()
  if (opts.encrypted) {
    ;(socket as any).encrypted = true
  }
  const req = new IncomingMessage(socket)
  req.method = opts.method || 'GET'
  req.url = opts.url || '/'
  req.headers = Object.fromEntries(
    Object.entries(opts.headers || {}).map(([k, v]) => [k.toLowerCase(), v])
  )

  if (opts.body !== undefined) {
    const buf = typeof opts.body === 'string' ? Buffer.from(opts.body) : opts.body
    if (!req.headers['content-length']) {
      req.headers['content-length'] = String(buf.length)
    }
    req.push(buf)
    req.push(null)
  } else {
    req.push(null)
  }

  const res = new ServerResponse(req)
  const event = createEvent(req, res)
  if (opts.params) {
    event.context.params = opts.params
  }
  return event
}

function getSetCookies(event: H3Event): string[] {
  const header = event.node.res.getHeader('set-cookie')
  if (!header) return []
  return Array.isArray(header) ? header.map(String) : [String(header)]
}

describe('Nitro Field Pass & CMS BFF Server Routes', () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
    vi.stubGlobal('useRuntimeConfig', () => ({
      cmsApiInternal: 'http://cms.internal:3000/api',
      cookieSecure: '',
      public: {
        cmsApiBase: '/api/cms',
        siteUrl: 'https://nerdintheforest.com'
      }
    }))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  describe('server/api/cms/[...path].ts', () => {
    it('rejects non-GET/HEAD methods with 405', async () => {
      const event = makeEvent({
        method: 'POST',
        url: '/api/cms/nitf_locations',
        params: { path: 'nitf_locations' }
      })
      await expect(cmsProxyHandler(event)).rejects.toMatchObject({ statusCode: 405 })
    })

    it('rejects /users, private Field Pass collections, and path traversal with 403', async () => {
      for (const badPath of [
        'users',
        'users/1',
        'nitf_field_passes',
        'nitf_magic_links',
        'nitf_polar_events',
        '../users',
        '%2e%2e/users',
        ''
      ]) {
        const event = makeEvent({
          method: 'GET',
          url: `/api/cms/${badPath}`,
          params: { path: badPath }
        })
        await expect(cmsProxyHandler(event)).rejects.toMatchObject({ statusCode: 403 })
      }
    })

    it('forwards x-field-pass-session and sets Cache-Control: private, no-store on sensitive collections and authenticated requests', async () => {
      const fetchMock = vi.fn().mockImplementation(async () => {
        return new Response(JSON.stringify({ docs: [{ id: 1 }] }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        })
      })
      vi.stubGlobal('fetch', fetchMock)

      // 1. Unauthenticated nitf_locations -> private, no-store, no session header
      const locEvent = makeEvent({
        method: 'GET',
        url: '/api/cms/nitf_locations?limit=50',
        params: { path: 'nitf_locations' }
      })
      const locRes = await cmsProxyHandler(locEvent)
      expect(locRes).toEqual({ docs: [{ id: 1 }] })
      expect(fetchMock).toHaveBeenLastCalledWith(
        'http://cms.internal:3000/api/nitf_locations?limit=50',
        expect.objectContaining({
          method: 'GET',
          headers: expect.not.objectContaining({ 'x-field-pass-session': expect.anything() })
        })
      )
      expect(locEvent.node.res.getHeader('cache-control')).toBe('private, no-store')

      // 2. Unauthenticated nitf_loadouts & nitf_gear_types -> allowed, no private/no-store forced
      const loadoutEvent = makeEvent({
        method: 'GET',
        url: '/api/cms/nitf_loadouts?depth=2',
        params: { path: 'nitf_loadouts' }
      })
      await cmsProxyHandler(loadoutEvent)
      expect(loadoutEvent.node.res.getHeader('cache-control')).toBeUndefined()

      const gearTypesEvent = makeEvent({
        method: 'GET',
        url: '/api/cms/nitf_gear_types?limit=200',
        params: { path: 'nitf_gear_types' }
      })
      const gearTypesRes = await cmsProxyHandler(gearTypesEvent)
      expect(gearTypesRes).toEqual({ docs: [{ id: 1 }] })

      // 3. Authenticated nitf_loadouts -> forwards x-field-pass-session and sets private, no-store
      const authLoadoutEvent = makeEvent({
        method: 'GET',
        url: '/api/cms/nitf_loadouts?depth=2',
        headers: { cookie: 'nitf_field_pass=v1.tok.sig' },
        params: { path: 'nitf_loadouts' }
      })
      await cmsProxyHandler(authLoadoutEvent)
      expect(fetchMock).toHaveBeenLastCalledWith(
        'http://cms.internal:3000/api/nitf_loadouts?depth=2',
        expect.objectContaining({
          headers: expect.objectContaining({ 'x-field-pass-session': 'v1.tok.sig' })
        })
      )
      expect(authLoadoutEvent.node.res.getHeader('cache-control')).toBe('private, no-store')
    })

    it('supports HEAD requests and binary media forwarding on nitf_media', async () => {
      const fetchMock = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
        if (init?.method === 'HEAD') {
          return new Response(null, { status: 200, headers: { 'content-type': 'image/jpeg' } })
        }
        return new Response(Buffer.from([1, 2, 3]), {
          status: 200,
          headers: { 'content-type': 'image/jpeg' }
        })
      })
      vi.stubGlobal('fetch', fetchMock)

      const headEvent = makeEvent({
        method: 'HEAD',
        url: '/api/cms/nitf_media/file/photo.jpg',
        params: { path: 'nitf_media/file/photo.jpg' }
      })
      const headRes = await cmsProxyHandler(headEvent)
      expect(headRes).toBeNull()
      expect(headEvent.node.res.getHeader('cache-control')).toBe('private, no-store')

      const getEvent = makeEvent({
        method: 'GET',
        url: '/api/cms/nitf_media/file/photo.jpg',
        params: { path: 'nitf_media/file/photo.jpg' }
      })
      const binRes = await cmsProxyHandler(getEvent)
      expect(Buffer.isBuffer(binRes)).toBe(true)
      expect(Array.from(binRes as Buffer)).toEqual([1, 2, 3])
    })

    it('proxies GET /api/cms/nitf_gear_sets to internal CMS without forcing private no-store when unauthenticated', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ docs: [{ id: 7, name: 'Bathroom Kit' }] }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        })
      )
      vi.stubGlobal('fetch', fetchMock)

      const event = makeEvent({
        method: 'GET',
        url: '/api/cms/nitf_gear_sets?depth=2&limit=100',
        params: { path: 'nitf_gear_sets' }
      })
      const res = await cmsProxyHandler(event)
      expect(res).toEqual({ docs: [{ id: 7, name: 'Bathroom Kit' }] })
      expect(fetchMock).toHaveBeenCalledWith(
        'http://cms.internal:3000/api/nitf_gear_sets?depth=2&limit=100',
        expect.objectContaining({
          method: 'GET',
          headers: expect.not.objectContaining({ 'x-field-pass-session': expect.anything() })
        })
      )
      expect(event.node.res.getHeader('cache-control')).toBeUndefined()
    })
  })

  describe('Checkout & Checkout-Complete Flow', () => {
    it('checkout.post stores checkoutProof in HTTP-only cookie and strips it from browser JSON', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            checkoutUrl: 'https://polar.sh/checkout/chk_1',
            checkoutId: 'chk_1',
            checkoutProof: 'v1.secret_proof.sig',
            mode: 'polar'
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      )
      vi.stubGlobal('fetch', fetchMock)

      const event = makeEvent({
        method: 'POST',
        url: '/api/field-pass/checkout',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-proto': 'https'
        },
        body: JSON.stringify({ email: 'hiker@example.com', returnTo: '/locations/koli' })
      })

      const body = await checkoutHandler(event)
      expect(body).toEqual({
        checkoutUrl: 'https://polar.sh/checkout/chk_1',
        checkoutId: 'chk_1',
        mode: 'polar'
      })
      expect((body as any).checkoutProof).toBeUndefined()

      const cookies = getSetCookies(event)
      expect(cookies.some(c => c.includes('nitf_checkout_pending=') && c.includes('HttpOnly') && c.includes('Secure') && c.includes('SameSite=Lax'))).toBe(true)
    })

    it('checkout-complete.post rejects missing or mismatched checkout cookie with 403', async () => {
      const missingCookieEvent = makeEvent({
        method: 'POST',
        url: '/api/field-pass/checkout-complete',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ checkoutId: 'chk_1' })
      })
      await expect(checkoutCompleteHandler(missingCookieEvent)).rejects.toMatchObject({ statusCode: 403 })

      const mismatchEvent = makeEvent({
        method: 'POST',
        url: '/api/field-pass/checkout-complete',
        headers: {
          'content-type': 'application/json',
          cookie: `nitf_checkout_pending=${encodeURIComponent(JSON.stringify({ checkoutId: 'chk_other', checkoutProof: 'proof' }))}`
        },
        body: JSON.stringify({ checkoutId: 'chk_1' })
      })
      await expect(checkoutCompleteHandler(mismatchEvent)).rejects.toMatchObject({ statusCode: 403 })
    })

    it('checkout-complete.post forwards checkoutProof, sets HTTP-only session cookie, clears pending cookie, and strips sessionToken', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            activated: true,
            sessionToken: 'v1.session.token',
            member: { email: 'hiker@example.com', status: 'active' }
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      )
      vi.stubGlobal('fetch', fetchMock)

      const pendingCookie = encodeURIComponent(
        JSON.stringify({ checkoutId: 'chk_1', checkoutProof: 'v1.proof.sig' })
      )
      const event = makeEvent({
        method: 'POST',
        url: '/api/field-pass/checkout-complete',
        headers: {
          'content-type': 'application/json',
          cookie: `nitf_checkout_pending=${pendingCookie}`,
          'x-forwarded-proto': 'https'
        },
        body: JSON.stringify({ checkoutId: 'chk_1' })
      })

      const res = await checkoutCompleteHandler(event)
      expect(res).toEqual({
        activated: true,
        member: { email: 'hiker@example.com', status: 'active' }
      })
      expect((res as any).sessionToken).toBeUndefined()

      expect(fetchMock).toHaveBeenCalledWith(
        'http://cms.internal:3000/api/field-pass/checkout-complete?checkout_id=chk_1',
        expect.objectContaining({
          headers: expect.objectContaining({ 'x-field-pass-checkout-proof': 'v1.proof.sig' })
        })
      )

      const cookies = getSetCookies(event)
      expect(cookies.some(c => c.includes('nitf_field_pass=v1.session.token') && c.includes('HttpOnly') && c.includes('Secure'))).toBe(true)
      expect(cookies.some(c => c.startsWith('nitf_checkout_pending=;') && c.includes('Max-Age=0'))).toBe(true)
    })
  })

  describe('Polar Webhook, Magic Link, Session, Logout, Gate Status & Dev Routes', () => {
    it('webhooks/polar.post forwards raw body verbatim and Standard Webhooks headers', async () => {
      const rawPayload = '{"type":"order.paid","data":{"id":"ord_1"}}'
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ received: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        })
      )
      vi.stubGlobal('fetch', fetchMock)

      const event = makeEvent({
        method: 'POST',
        url: '/api/field-pass/webhooks/polar',
        headers: {
          'content-type': 'application/json',
          'webhook-id': 'msg_123',
          'webhook-timestamp': '1700000000',
          'webhook-signature': 'v1,abc123=='
        },
        body: rawPayload
      })

      const res = await polarWebhookHandler(event)
      expect(res).toEqual({ received: true })
      const [url, init] = fetchMock.mock.calls[0]
      expect(url).toBe('http://cms.internal:3000/api/field-pass/webhooks/polar')
      expect((init as RequestInit).headers).toMatchObject({
        'webhook-id': 'msg_123',
        'webhook-timestamp': '1700000000',
        'webhook-signature': 'v1,abc123=='
      })
      expect(Buffer.from((init as RequestInit).body as Uint8Array).toString('utf8')).toBe(rawPayload)
    })

    it('magic-link/request.post proxies email and redirectTo', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ ok: true, message: 'Sent' }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        })
      )
      vi.stubGlobal('fetch', fetchMock)

      const event = makeEvent({
        method: 'POST',
        url: '/api/field-pass/magic-link/request',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'user@example.com', redirectTo: '/ledger' })
      })
      const res = await magicLinkRequestHandler(event)
      expect(res).toEqual({ ok: true, message: 'Sent' })
    })

    it('magic-link/verify.post sets HTTP-only cookie, strips sessionToken, and prevents open redirects', async () => {
      for (const [unsafeRedirect, expectedRedirect] of [
        ['/dispatches/koli', '/dispatches/koli'],
        ['//evil.com', '/'],
        ['/\\evil.com', '/'],
        ['https://evil.com/phish', '/'],
        ['javascript:alert(1)', '/']
      ]) {
        const fetchMock = vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              ok: true,
              sessionToken: 'v1.magic.session',
              member: { email: 'user@example.com', status: 'active' },
              redirectTo: unsafeRedirect
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          )
        )
        vi.stubGlobal('fetch', fetchMock)

        const event = makeEvent({
          method: 'POST',
          url: '/api/field-pass/magic-link/verify',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ token: 'magic-tok' })
        })

        const res = await magicLinkVerifyHandler(event)
        expect(res).toEqual({
          ok: true,
          member: { email: 'user@example.com', status: 'active' },
          redirectTo: expectedRedirect
        })
        expect((res as any).sessionToken).toBeUndefined()
        const cookies = getSetCookies(event)
        expect(cookies.some(c => c.includes('nitf_field_pass=v1.magic.session') && c.includes('HttpOnly'))).toBe(true)
      }
    })

    it('session.get forwards x-field-pass-session and clears stale cookie if unauthenticated', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            authenticated: false,
            member: null,
            devCapabilities: { mockCheckout: false, devOutbox: false }
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      )
      vi.stubGlobal('fetch', fetchMock)

      const event = makeEvent({
        method: 'GET',
        url: '/api/field-pass/session',
        headers: { cookie: 'nitf_field_pass=stale.tok' }
      })

      const res = await sessionHandler(event)
      expect(res).toEqual({
        authenticated: false,
        member: null,
        devCapabilities: { mockCheckout: false, devOutbox: false }
      })
      expect(fetchMock).toHaveBeenCalledWith(
        'http://cms.internal:3000/api/field-pass/session',
        expect.objectContaining({
          headers: expect.objectContaining({ 'x-field-pass-session': 'stale.tok' })
        })
      )
      const cookies = getSetCookies(event)
      expect(cookies.some(c => c.startsWith('nitf_field_pass=;') && c.includes('Max-Age=0'))).toBe(true)
    })

    it('logout.post clears nitf_field_pass cookie and returns { ok: true }', async () => {
      const event = makeEvent({
        method: 'POST',
        url: '/api/field-pass/logout',
        headers: { cookie: 'nitf_field_pass=v1.tok.sig' }
      })
      const res = await logoutHandler(event)
      expect(res).toEqual({ ok: true })
      const cookies = getSetCookies(event)
      expect(cookies.some(c => c.startsWith('nitf_field_pass=;') && c.includes('Max-Age=0'))).toBe(true)
    })

    it('gate-status.get validates params and forwards x-field-pass-session', async () => {
      const badEvent = makeEvent({ method: 'GET', url: '/api/field-pass/gate-status?type=invalid&slug=a' })
      await expect(gateStatusHandler(badEvent)).rejects.toMatchObject({ statusCode: 400 })

      const fetchMock = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ exists: true, locked: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        })
      )
      vi.stubGlobal('fetch', fetchMock)

      const event = makeEvent({
        method: 'GET',
        url: '/api/field-pass/gate-status?type=location&slug=koli-quiet-tarn',
        headers: { cookie: 'nitf_field_pass=v1.tok.sig' }
      })
      const res = await gateStatusHandler(event)
      expect(res).toEqual({ exists: true, locked: true })
      expect(fetchMock).toHaveBeenCalledWith(
        'http://cms.internal:3000/api/field-pass/gate-status?type=location&slug=koli-quiet-tarn',
        expect.objectContaining({
          headers: expect.objectContaining({ 'x-field-pass-session': 'v1.tok.sig' })
        })
      )
    })

    it('mock-complete.post and dev/outbox.get proxy to CMS dev endpoints and propagate 404 when disabled', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(
          new Response(JSON.stringify({ error: 'Not found' }), {
            status: 404,
            headers: { 'content-type': 'application/json' }
          })
        )
      )

      const mockEvent = makeEvent({
        method: 'POST',
        url: '/api/field-pass/mock-complete',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'a@b.com' })
      })
      await expect(mockCompleteHandler(mockEvent)).rejects.toMatchObject({ statusCode: 404 })

      const outboxEvent = makeEvent({ method: 'GET', url: '/api/field-pass/dev/outbox' })
      await expect(devOutboxHandler(outboxEvent)).rejects.toMatchObject({ statusCode: 404 })
    })
  })

  describe('server/api/dispatches/[slug]/gpx.get.ts', () => {
    it('returns 401 when nitf_field_pass cookie is missing', async () => {
      const event = makeEvent({
        method: 'GET',
        url: '/api/dispatches/quiet-ridge/gpx',
        params: { slug: 'quiet-ridge' }
      })
      await expect(dispatchGpxHandler(event)).rejects.toMatchObject({ statusCode: 401 })
    })

    it('returns 403 when CMS redacts gpx_file', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({ docs: [{ id: 1, slug: 'quiet-ridge', has_gpx_file: true }] }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          )
        )
      )

      const event = makeEvent({
        method: 'GET',
        url: '/api/dispatches/quiet-ridge/gpx',
        headers: { cookie: 'nitf_field_pass=invalid.tok' },
        params: { slug: 'quiet-ridge' }
      })
      await expect(dispatchGpxHandler(event)).rejects.toMatchObject({ statusCode: 403 })
    })

    it('resolves relative /api/nitf_media/... against CMS origin without double /api, forwards session header to CMS origin, and sanitizes filename', async () => {
      const gpxXml = '<?xml version="1.0"?><gpx version="1.1"></gpx>'
      const fetchMock = vi.fn().mockImplementation(async (url: string) => {
        if (url.includes('/nitf_dispatches')) {
          return new Response(
            JSON.stringify({
              docs: [
                {
                  id: 1,
                  slug: 'koli-ridge',
                  gpx_file: {
                    id: 7,
                    url: '/api/nitf_media/file/koli-ridge.gpx',
                    filename: '../../evil"\r\npath.gpx'
                  }
                }
              ]
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          )
        }
        return new Response(gpxXml, {
          status: 200,
          headers: { 'content-type': 'application/gpx+xml' }
        })
      })
      vi.stubGlobal('fetch', fetchMock)

      const event = makeEvent({
        method: 'GET',
        url: '/api/dispatches/koli-ridge/gpx',
        headers: { cookie: 'nitf_field_pass=v1.valid.sig' },
        params: { slug: 'koli-ridge' }
      })

      const body = await dispatchGpxHandler(event)
      expect(Buffer.from(body as Buffer).toString('utf8')).toBe(gpxXml)

      // Check second fetch call resolved against CMS origin without /api/api double-prefixing
      const [fileUrl, fileInit] = fetchMock.mock.calls[1]
      expect(fileUrl).toBe('http://cms.internal:3000/api/nitf_media/file/koli-ridge.gpx')
      expect((fileInit as RequestInit).headers).toMatchObject({
        'x-field-pass-session': 'v1.valid.sig'
      })

      expect(event.node.res.getHeader('content-type')).toBe('application/gpx+xml; charset=utf-8')
      expect(event.node.res.getHeader('cache-control')).toBe('private, no-store')
      const disposition = String(event.node.res.getHeader('content-disposition'))
      expect(disposition).toBe('attachment; filename="evilpath.gpx"')
    })

    it('never forwards x-field-pass-session to external S3/CDN origin', async () => {
      const fetchMock = vi.fn().mockImplementation(async (url: string) => {
        if (url.includes('/nitf_dispatches')) {
          return new Response(
            JSON.stringify({
              docs: [
                {
                  id: 2,
                  slug: 's3-track',
                  gpx_file: {
                    id: 8,
                    url: 'https://cdn.example.com/tracks/s3-track.gpx',
                    filename: 's3-track.gpx'
                  }
                }
              ]
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          )
        }
        return new Response('<gpx/>', { status: 200 })
      })
      vi.stubGlobal('fetch', fetchMock)

      const event = makeEvent({
        method: 'GET',
        url: '/api/dispatches/s3-track/gpx',
        headers: { cookie: 'nitf_field_pass=v1.valid.sig' },
        params: { slug: 's3-track' }
      })

      await dispatchGpxHandler(event)
      const [fileUrl, fileInit] = fetchMock.mock.calls[1]
      expect(fileUrl).toBe('https://cdn.example.com/tracks/s3-track.gpx')
      expect(((fileInit as RequestInit).headers as Record<string, string>)['x-field-pass-session']).toBeUndefined()
    })
  })

  describe('Dispatch Teasers Proxy (dispatch-teasers.get)', () => {
    it('forwards x-field-pass-session when cookie exists and returns Cache-Control: private, no-store', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            docs: [
              {
                id: 'locked-dispatch-1',
                locked: true,
                areaName: 'Pirkanmaa',
                heroImageUrl: '/api/nitf_media/file/ridge.jpg',
                publishedAt: '2026-10-15T00:00:00.000Z'
              }
            ]
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      )
      vi.stubGlobal('fetch', fetchMock)

      const anonEvent = makeEvent({
        method: 'GET',
        url: '/api/field-pass/dispatch-teasers'
      })
      const anonBody = await dispatchTeasersHandler(anonEvent)
      expect(anonEvent.node.res.getHeader('cache-control')).toBe('private, no-store')
      expect(anonBody.docs).toHaveLength(1)
      expect(anonBody.docs[0]).toMatchObject({
        id: 'locked-dispatch-1',
        locked: true,
        areaName: 'Pirkanmaa'
      })
      const [anonUrl, anonInit] = fetchMock.mock.calls[0]
      expect(anonUrl).toBe('http://cms.internal:3000/api/field-pass/dispatch-teasers')
      expect(((anonInit as RequestInit).headers as Record<string, string>)['x-field-pass-session']).toBeUndefined()

      const authEvent = makeEvent({
        method: 'GET',
        url: '/api/field-pass/dispatch-teasers',
        headers: { cookie: 'nitf_field_pass=v1.member.sig' }
      })
      await dispatchTeasersHandler(authEvent)
      const [, authInit] = fetchMock.mock.calls[1]
      expect((authInit as RequestInit).headers).toMatchObject({
        'x-field-pass-session': 'v1.member.sig'
      })
    })
  })

  describe('Location Teasers Proxy (location-teasers.get)', () => {
    it('forwards x-field-pass-session when cookie exists and sets Cache-Control: private, no-store', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            docs: [
              {
                id: 'locked-location-1',
                locked: true,
                areaName: 'Pirkanmaa',
                areaSlug: 'pirkanmaa',
                updatedAt: '2026-11-02T07:30:00.000Z'
              }
            ]
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      )
      vi.stubGlobal('fetch', fetchMock)

      const anonEvent = makeEvent({
        method: 'GET',
        url: '/api/field-pass/location-teasers'
      })
      const anonBody = await locationTeasersHandler(anonEvent)
      expect(anonEvent.node.res.getHeader('cache-control')).toBe('private, no-store')
      expect(anonBody.docs).toHaveLength(1)
      expect(anonBody.docs[0]).toMatchObject({
        id: 'locked-location-1',
        locked: true,
        areaName: 'Pirkanmaa',
        areaSlug: 'pirkanmaa'
      })
      const [anonUrl] = fetchMock.mock.calls[0]
      expect(anonUrl).toBe('http://cms.internal:3000/api/field-pass/location-teasers')

      const authEvent = makeEvent({
        method: 'GET',
        url: '/api/field-pass/location-teasers',
        headers: { cookie: 'nitf_field_pass=v1.member.sig' }
      })
      await locationTeasersHandler(authEvent)
      const [, authInit] = fetchMock.mock.calls[1]
      expect((authInit as RequestInit).headers).toMatchObject({
        'x-field-pass-session': 'v1.member.sig'
      })
    })
  })
})
