import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

describe('Crawlability: robots.txt & sitemap.xml.ts', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  it('public/robots.txt and server/routes/robots.txt.ts allow root, disallow /api/ and /field-pass/verify, and link sitemap', async () => {
    const robots = readFileSync(resolve(__dirname, '../../public/robots.txt'), 'utf8')
    expect(robots).toContain('User-agent: *')
    expect(robots).toContain('Allow: /')
    expect(robots).toContain('Disallow: /api/')
    expect(robots).toContain('Disallow: /field-pass/verify')
    expect(robots).toContain('Sitemap: https://nerdintheforest.com/sitemap.xml')

    vi.stubGlobal('defineEventHandler', (fn: any) => fn)
    vi.stubGlobal('setHeader', vi.fn())
    vi.stubGlobal('useRuntimeConfig', () => ({
      public: { siteUrl: 'https://nerdintheforest.com/' }
    }))
    const robotsMod = await import('../../server/routes/robots.txt')
    const dynamicRobots = robotsMod.default({} as any)
    expect(dynamicRobots).toContain('Disallow: /api/')
    expect(dynamicRobots).toContain('Disallow: /field-pass/verify')
    expect(dynamicRobots).toContain('Sitemap: https://nerdintheforest.com/sitemap.xml')
  })

  it('sitemap.xml.ts includes static routes and dynamic locations, dispatches, gear items, reviews, and loadouts', async () => {
    const headers: Record<string, string> = {}
    vi.stubGlobal('defineEventHandler', (fn: any) => fn)
    vi.stubGlobal('setHeader', (_event: any, name: string, value: string) => {
      headers[name] = value
    })
    vi.stubGlobal('useRuntimeConfig', () => ({
      cmsApiInternal: 'http://cms.local/api',
      public: { siteUrl: 'https://nerdintheforest.com/' }
    }))

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/nitf_locations')) {
          return {
            ok: true,
            json: async () => ({ docs: [{ slug: 'kintulammi-laavu', updatedAt: '2026-10-01T00:00:00Z' }] })
          }
        }
        if (url.includes('/nitf_dispatches')) {
          return {
            ok: true,
            json: async () => ({ docs: [{ slug: 'autumn-pirkanmaa-loop', updatedAt: '2026-10-02T00:00:00Z' }] })
          }
        }
        if (url.includes('/nitf_gear_items')) {
          return {
            ok: true,
            json: async () => ({ docs: [{ id: 10, slug: 'trangia-27' }] })
          }
        }
        if (url.includes('/nitf_gear_reviews')) {
          return {
            ok: true,
            json: async () => ({ docs: [{ id: 20, slug: 'trangia-27-winter-test' }] })
          }
        }
        if (url.includes('/nitf_loadouts')) {
          return {
            ok: true,
            json: async () => ({ docs: [{ id: 30, slug: 'pirkanmaa-3-season' }] })
          }
        }
        return { ok: false, json: async () => ({ docs: [] }) }
      })
    )

    const mod = await import('../../server/routes/sitemap.xml')
    const xml = await mod.default({} as any)

    expect(headers['Content-Type']).toBe('application/xml; charset=utf-8')
    expect(xml).toContain('<loc>https://nerdintheforest.com/</loc>')
    expect(xml).toContain('<loc>https://nerdintheforest.com/ledger</loc>')
    expect(xml).toContain('<loc>https://nerdintheforest.com/gear</loc>')
    expect(xml).toContain('<loc>https://nerdintheforest.com/gear/loadouts</loc>')
    expect(xml).toContain('<loc>https://nerdintheforest.com/gear/locker</loc>')
    expect(xml).toContain('<loc>https://nerdintheforest.com/ethos</loc>')
    expect(xml).toContain('<loc>https://nerdintheforest.com/terms</loc>')
    expect(xml).toContain('<loc>https://nerdintheforest.com/privacy</loc>')
    expect(xml).toContain('<loc>https://nerdintheforest.com/refund-policy</loc>')
    expect(xml).toContain('<loc>https://nerdintheforest.com/locations/kintulammi-laavu</loc>')
    expect(xml).toContain('<loc>https://nerdintheforest.com/dispatches/autumn-pirkanmaa-loop</loc>')
    expect(xml).toContain('<loc>https://nerdintheforest.com/gear/items/trangia-27</loc>')
    expect(xml).toContain('<loc>https://nerdintheforest.com/gear/reviews/trangia-27-winter-test</loc>')
    expect(xml).toContain('<loc>https://nerdintheforest.com/gear/loadouts/pirkanmaa-3-season</loc>')
  })
})
