import { createRequire } from 'node:module'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

vi.mock('h3', async () => {
  const rootReq = createRequire(import.meta.url)
  const nuxtPkg = rootReq.resolve('nuxt/package.json')
  const nuxtReq = createRequire(nuxtPkg)
  return nuxtReq('h3')
})

import { createEvent, defineEventHandler, setHeader, type H3Event } from 'h3'

;(globalThis as any).defineEventHandler = defineEventHandler
;(globalThis as any).setHeader = setHeader

import cmsProxyHandler from '../../server/api/cms/[...path]'
import checkoutCompleteHandler from '../../server/api/field-pass/checkout-complete.post'
import magicLinkVerifyHandler from '../../server/api/field-pass/magic-link/verify.post'
import sessionHandler from '../../server/api/field-pass/session.get'
import dispatchGpxHandler from '../../server/api/dispatches/[slug]/gpx.get'

async function loadSitemapHandler() {
  const mod = await import('../../server/routes/sitemap.xml')
  return mod.default
}

function makeEvent(opts: {
  method?: string
  url?: string
  headers?: Record<string, string>
  body?: string | Buffer
  params?: Record<string, string>
} = {}): H3Event {
  const socket = new Socket()
  const req = new IncomingMessage(socket)
  req.method = opts.method || 'GET'
  req.url = opts.url || '/'
  req.headers = Object.fromEntries(
    Object.entries(opts.headers || {}).map(([k, v]) => [k.toLowerCase(), v]),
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

describe('Field Pass Empirical Challenger Probes (nerdintheforest.com Nitro BFF)', () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
    vi.stubGlobal('useRuntimeConfig', () => ({
      cmsApiInternal: 'http://cms.internal:3000/api',
      cookieSecure: '',
      public: {
        cmsApiBase: '/api/cms',
        siteUrl: 'https://nerdintheforest.com',
      },
    }))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  describe('cms/[...path] Traversal & Allowlist Probes', () => {
    it('blocks traversal variants, backslashes, null bytes, non-allowlisted collections, and write methods', async () => {
      const badPaths = [
        '../users',
        '%2e%2e/users',
        'nitf_locations/../users',
        'nitf_locations/%2e%2e/users',
        'nitf_locations\\..\\users',
        'nitf_locations%5c..%5cusers',
        'nitf_locations%00/users',
        'nitf_locations%2f1',
        'nitf_field_passes',
        'nitf_magic_links',
        'nitf_polar_events',
        'users',
        'jr_posts',
        'field-pass/dev/outbox',
      ]

      for (const badPath of badPaths) {
        const event = makeEvent({
          method: 'GET',
          url: `/api/cms/${badPath}`,
          params: { path: badPath },
        })
        await expect(cmsProxyHandler(event)).rejects.toMatchObject({ statusCode: 403 })
      }

      for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
        const event = makeEvent({
          method,
          url: '/api/cms/nitf_locations',
          params: { path: 'nitf_locations' },
        })
        await expect(cmsProxyHandler(event)).rejects.toMatchObject({ statusCode: 405 })
      }
    })
  })

  describe('dispatches/[slug]/gpx.get.ts Injection & Token Leakage Probes', () => {
    it('sanitizes header-injection and path-traversal filenames in Content-Disposition', async () => {
      const dangerousFilenames = [
        '../../etc/passwd',
        'track"\r\nX-Injected: 1\r\n.gpx',
        '../"evil\nSet-Cookie: a=b',
        '....//....//secret.GPX',
        '...',
      ]

      for (const rawFilename of dangerousFilenames) {
        const fetchMock = vi.fn().mockImplementation(async (url: string) => {
          if (url.includes('/nitf_dispatches')) {
            return new Response(
              JSON.stringify({
                docs: [
                  {
                    id: 10,
                    slug: 'ridge-walk',
                    gpx_file: {
                      id: 99,
                      url: '/api/nitf_media/file/track.gpx',
                      filename: rawFilename,
                    },
                  },
                ],
              }),
              { status: 200, headers: { 'content-type': 'application/json' } },
            )
          }
          return new Response('<gpx/>', { status: 200 })
        })
        vi.stubGlobal('fetch', fetchMock)

        const event = makeEvent({
          method: 'GET',
          url: '/api/dispatches/ridge-walk/gpx',
          headers: { cookie: 'nitf_field_pass=v1.valid.sig' },
          params: { slug: 'ridge-walk' },
        })

        await dispatchGpxHandler(event)
        const disposition = String(event.node.res.getHeader('content-disposition'))
        expect(disposition).toMatch(/^attachment; filename="[a-zA-Z0-9._-]+\.gpx"$/i)
        expect(disposition).not.toContain('\r')
        expect(disposition).not.toContain('\n')
        expect(disposition).not.toContain('..')
        expect(disposition).not.toContain('/')
        expect(disposition).not.toContain('\\')
      }
    })

    it('never forwards x-field-pass-session to external S3/CDN or protocol-relative URLs and rejects unsafe protocols', async () => {
      for (const externalUrl of [
        'https://my-bucket.s3.eu-north-1.amazonaws.com/nitf_media/secret.gpx',
        '//evil.example.com/secret.gpx',
      ]) {
        const fetchMock = vi.fn().mockImplementation(async (url: string) => {
          if (url.includes('/nitf_dispatches')) {
            return new Response(
              JSON.stringify({
                docs: [
                  {
                    id: 11,
                    slug: 's3-ridge',
                    gpx_file: {
                      id: 101,
                      url: externalUrl,
                      filename: 's3-ridge.gpx',
                    },
                  },
                ],
              }),
              { status: 200, headers: { 'content-type': 'application/json' } },
            )
          }
          return new Response('<gpx/>', { status: 200 })
        })
        vi.stubGlobal('fetch', fetchMock)

        const event = makeEvent({
          method: 'GET',
          url: '/api/dispatches/s3-ridge/gpx',
          headers: { cookie: 'nitf_field_pass=v1.secret_session.sig' },
          params: { slug: 's3-ridge' },
        })

        await dispatchGpxHandler(event)
        expect(fetchMock).toHaveBeenCalledTimes(2)
        const [, secondInit] = fetchMock.mock.calls[1]
        const sentHeaders = (secondInit as RequestInit).headers as Record<string, string>
        expect(sentHeaders['x-field-pass-session']).toBeUndefined()
      }

      // Unsupported protocol (file:// or javascript:) must fail with 502
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              docs: [
                {
                  id: 12,
                  slug: 'bad-proto',
                  gpx_file: { id: 102, url: 'file:///etc/passwd', filename: 'x.gpx' },
                },
              ],
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          ),
        ),
      )
      const badProtoEvent = makeEvent({
        method: 'GET',
        url: '/api/dispatches/bad-proto/gpx',
        headers: { cookie: 'nitf_field_pass=v1.secret_session.sig' },
        params: { slug: 'bad-proto' },
      })
      await expect(dispatchGpxHandler(badProtoEvent)).rejects.toMatchObject({ statusCode: 502 })
    })
  })

  describe('checkout-complete, magic-link/verify, session & sitemap.xml Probes', () => {
    it('rejects malformed checkout_pending cookie and missing checkoutProof with 403', async () => {
      for (const cookieVal of [
        'not-json',
        encodeURIComponent(JSON.stringify({ checkoutId: 'chk_1' })),
        encodeURIComponent(JSON.stringify({ checkoutId: 'chk_other', checkoutProof: 'v1.a.b' })),
      ]) {
        const event = makeEvent({
          method: 'POST',
          url: '/api/field-pass/checkout-complete',
          headers: {
            'content-type': 'application/json',
            cookie: `nitf_checkout_pending=${cookieVal}`,
          },
          body: JSON.stringify({ checkoutId: 'chk_1' }),
        })
        await expect(checkoutCompleteHandler(event)).rejects.toMatchObject({ statusCode: 403 })
      }
    })

    it('sanitizes dangerous redirectTo payloads on magic-link/verify and strips sessionToken', async () => {
      for (const bad of ['//evil.com', '/\\evil.com', 'https://evil.com', 'javascript:alert(1)', '///evil.com']) {
        vi.stubGlobal(
          'fetch',
          vi.fn().mockResolvedValue(
            new Response(
              JSON.stringify({
                ok: true,
                sessionToken: 'v1.raw.secret',
                member: { email: 'a@b.com', status: 'active' },
                redirectTo: bad,
              }),
              { status: 200, headers: { 'content-type': 'application/json' } },
            ),
          ),
        )
        const event = makeEvent({
          method: 'POST',
          url: '/api/field-pass/magic-link/verify',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ token: 'tok' }),
        })
        const res = await magicLinkVerifyHandler(event)
        expect(res.redirectTo).toBe('/')
        expect((res as any).sessionToken).toBeUndefined()
      }
    })

    it('clears stale cookie on session.get when upstream returns authenticated: false, and never forwards cookie in sitemap.xml', async () => {
      const fetchMock = vi.fn().mockImplementation(async (url: string) => {
        if (url.includes('/nitf_locations')) {
          return new Response(JSON.stringify({ docs: [{ slug: 'public-laavu' }] }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        }
        if (url.includes('/nitf_dispatches')) {
          return new Response(JSON.stringify({ docs: [{ slug: 'public-dispatch' }] }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        }
        return new Response(
          JSON.stringify({
            authenticated: false,
            member: null,
            devCapabilities: { mockCheckout: false, devOutbox: false },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        )
      })
      vi.stubGlobal('fetch', fetchMock)

      const sessEvent = makeEvent({
        method: 'GET',
        url: '/api/field-pass/session',
        headers: { cookie: 'nitf_field_pass=revoked.tok.sig' },
      })
      const sessRes = await sessionHandler(sessEvent)
      expect(sessRes.authenticated).toBe(false)

      const sitemapEvent = makeEvent({
        method: 'GET',
        url: '/sitemap.xml',
        headers: { cookie: 'nitf_field_pass=v1.valid.sig' },
      })
      const sitemapHandler = await loadSitemapHandler()
      const xml = await sitemapHandler(sitemapEvent)
      expect(xml).toContain('/locations/public-laavu')
      expect(xml).toContain('/dispatches/public-dispatch')
      for (const [, init] of fetchMock.mock.calls.slice(1)) {
        const hdrs = ((init as RequestInit)?.headers || {}) as Record<string, string>
        expect(hdrs['x-field-pass-session']).toBeUndefined()
      }
    })
  })
})
