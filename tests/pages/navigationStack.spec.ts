import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createSSRApp, defineComponent, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { parse, compileScript, compileTemplate } from 'vue/compiler-sfc'
import {
  getGearItemProductPath,
  getLoadoutPath,
  getGearReviewPath,
  resolveLegacyGearRedirect,
  resolveLegacyAtlasRedirect
} from '../../utils/gearLedger'
import { convertReviewToInsight } from '../../utils/gearKitTransformers'
import type { GearReview } from '../../types/models'

const loadSource = (relPath: string) =>
  readFileSync(resolve(__dirname, '../..', relPath), 'utf-8')

describe('URL Navigation Stack & Path Helpers (#36)', () => {
  it('builds dedicated path-based URLs for gear items, loadouts, and reviews', () => {
    expect(getGearItemProductPath({ id: '1', slug: 'hilleberg-akto' })).toBe('/gear/items/hilleberg-akto')
    expect(getGearItemProductPath({ id: '1' })).toBe('/gear/items/1')

    expect(getLoadoutPath({ id: 'w1', slug: 'winter-subzero' })).toBe('/gear/loadouts/winter-subzero')
    expect(getLoadoutPath({ id: 'w1' })).toBe('/gear/loadouts/w1')

    expect(getGearReviewPath({ id: 'r1', slug: 'akto-arctic-review' })).toBe('/gear/reviews/akto-arctic-review')
    expect(getGearReviewPath({ id: 'r1' })).toBe('/gear/reviews/r1')
  })

  it('preserves review slug in convertReviewToInsight', () => {
    const review: GearReview = {
      id: 'rev-1',
      slug: 'akto-arctic-review',
      title: 'Akto in Deep Frost',
      gearItem: {
        id: 'g-1',
        slug: 'hilleberg-akto',
        name: 'Akto',
        brand: 'Hilleberg',
        category: 'shelter',
        weightGrams: 1700
      },
      topic: 'durability',
      publishedAt: '2026-10-01',
      durationTested: '20 nights',
      summary: 'Held steady in 25 m/s ridge gusts.',
      verdict: 'Bombproof solo shelter.',
      keyTakeaways: ['Zero pole flex', 'Fast pitch in gloves', 'Dry inner'],
      content: 'Full field report.'
    }

    const insight = convertReviewToInsight(review)
    expect(insight.slug).toBe('akto-arctic-review')
    expect(getGearReviewPath(insight)).toBe('/gear/reviews/akto-arctic-review')
  })

  it('resolves legacy /gear query-param URLs to dedicated path routes', () => {
    const insights = [{ id: 'rev-1', slug: 'akto-arctic-review' }]
    const loadouts = [{ id: 'kit-1', slug: 'winter-subzero' }]

    expect(resolveLegacyGearRedirect({ insight: 'rev-1' }, { insights, loadouts })).toBe(
      '/gear/reviews/akto-arctic-review'
    )
    expect(resolveLegacyGearRedirect({ insight: 'unknown-slug' }, { insights, loadouts })).toBe(
      '/gear/reviews/unknown-slug'
    )
    expect(resolveLegacyGearRedirect({ loadout: 'kit-1' }, { insights, loadouts })).toBe(
      '/gear/loadouts/winter-subzero'
    )
    expect(resolveLegacyGearRedirect({ tab: 'gear', submode: 'loadouts' }, { insights, loadouts })).toBe(
      '/gear/loadouts'
    )
    expect(resolveLegacyGearRedirect({ tab: 'gear' }, { insights, loadouts })).toBe('/gear/locker')
    expect(resolveLegacyGearRedirect({}, { insights, loadouts })).toBeNull()
  })

  it('resolves legacy / atlas query-param URLs to /atlas/... routes', () => {
    expect(resolveLegacyAtlasRedirect({ dispatch: 'northern-taiga' })).toBe('/atlas/dispatch/northern-taiga')
    expect(resolveLegacyAtlasRedirect({ story: 'northern-taiga' })).toBe('/atlas/dispatch/northern-taiga')
    expect(resolveLegacyAtlasRedirect({ location: 'pine-ridge' })).toBe('/atlas/location/pine-ridge')
    expect(resolveLegacyAtlasRedirect({})).toBeNull()
  })
})

describe('BottomNav Active Tab States (#36)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  async function renderBottomNavForPath(path: string): Promise<string> {
    const src = loadSource('components/organisms/BottomNav.vue')
    const { descriptor, errors } = parse(src, { filename: 'BottomNav.vue' })
    expect(errors).toEqual([])

    const compiledScript = compileScript(descriptor, {
      id: 'bottom-nav-test',
      inlineTemplate: false
    })

    const NuxtLinkStub = defineComponent({
      props: { to: { type: [String, Object], required: true } },
      setup(props, { slots, attrs }) {
        return () =>
          h('a', { href: String(props.to), class: attrs.class }, slots.default?.())
      }
    })

    // Evaluate component with mocked useRoute
    const useRoute = () => ({ path })
    const scriptBody = compiledScript.content
      .replace(/import\s+\{[^}]*\}\s+from\s+['"]vue['"];?\n?/g, '')
      .replace(/\(path:\s*string\)/g, '(path)')
      .replace('export default ', 'return ')

    const fn = new Function('computed', 'useRoute', '_defineComponent', scriptBody)
    const { computed } = await import('vue')
    const comp = fn(computed, useRoute, defineComponent)

    const templateResult = compileTemplate({
      source: descriptor.template!.content,
      filename: 'BottomNav.vue',
      id: 'bottom-nav-tpl',
      compilerOptions: {
        mode: 'function',
        prefixIdentifiers: true,
        bindingMetadata: compiledScript.bindings
      }
    })
    const renderFn = new Function('Vue', templateResult.code)(await import('vue'))

    const app = createSSRApp({
      ...comp,
      render: renderFn
    })
    app.component('NuxtLink', NuxtLinkStub)
    return await renderToString(app)
  }

  it('keeps Atlas tab active on /, /atlas/dispatch/[slug], and /atlas/location/[slug]', async () => {
    for (const p of ['/', '/atlas/dispatch/arctic-loop', '/atlas/location/pine-ridge']) {
      const html = await renderBottomNavForPath(p)
      expect(html).toMatch(/href="\/" class="nav-item active"/)
      expect(html).not.toMatch(/href="\/gear" class="nav-item active"/)
    }
  })

  it('keeps Gear tab active across /gear, /gear/locker, /gear/loadouts, /gear/items/[slug], and /gear/reviews/[slug]', async () => {
    for (const p of [
      '/gear',
      '/gear/locker',
      '/gear/loadouts',
      '/gear/loadouts/winter-subzero',
      '/gear/items/hilleberg-akto',
      '/gear/reviews/akto-arctic-review'
    ]) {
      const html = await renderBottomNavForPath(p)
      expect(html).toMatch(/href="\/gear" class="nav-item active"/)
      expect(html).not.toMatch(/href="\/" class="nav-item active"/)
    }
  })
})

describe('Route Architecture & Navigation Contracts (#36)', () => {
  it('uses real URL links for gear reviews and removes query-param router.replace modal state', () => {
    const gearIndexSrc = loadSource('pages/gear/index.vue')
    expect(gearIndexSrc).toContain('getGearReviewPath(insight)')
    expect(gearIndexSrc).toContain('resolveLegacyGearRedirect')
    expect(gearIndexSrc).toContain('navigateTo(')
    expect(gearIndexSrc).not.toContain('InsightReader')
    expect(gearIndexSrc).not.toContain('router.replace({ query:')

    const gearReviewPageSrc = loadSource('pages/gear/reviews/[slug].vue')
    expect(gearReviewPageSrc).toContain('<InsightReader')
    expect(gearReviewPageSrc).toContain(':standalone="true"')
    expect(gearReviewPageSrc).toContain('gearItemPath')

    const gearItemPageSrc = loadSource('pages/gear/items/[slug].vue')
    expect(gearItemPageSrc).toContain('getGearReviewPath(rev)')
    expect(gearItemPageSrc).not.toContain('InsightReader')

    const loadoutPageSrc = loadSource('pages/gear/loadouts/[slug].vue')
    expect(loadoutPageSrc).toContain('router.push(getGearReviewPath(insight))')

    const lockerPageSrc = loadSource('pages/gear/locker.vue')
    expect(lockerPageSrc).toContain('getGearReviewPath(rev)')
    expect(lockerPageSrc).not.toContain('openInsight(')
    expect(lockerPageSrc).not.toContain('switchGearSubMode')

    const insightReaderSrc = loadSource('components/organisms/InsightReader.vue')
    expect(insightReaderSrc).toContain('window.history.state?.back')
    expect(insightReaderSrc).not.toContain('window.history.length > 1')

    expect(gearIndexSrc).not.toContain('<button\n                type="button"\n                class="coord-tag gear-link-chip')
    expect(gearIndexSrc).toContain('class="card-stretched-link"')
  })

  it('routes Atlas dispatch inspection and location deep links via /atlas/... pages instead of query params', () => {
    const indexSrc = loadSource('pages/index.vue')
    expect(indexSrc).toContain('resolveLegacyAtlasRedirect')
    expect(indexSrc).toContain('navigateTo(legacyTarget, { replace: true })')
    expect(indexSrc).toContain('<AtlasMapView />')

    const atlasDispatchSrc = loadSource('pages/atlas/dispatch/[slug].vue')
    expect(atlasDispatchSrc).toContain('<AtlasMapView :dispatch-slug="dispatchSlug" />')

    const atlasLocationSrc = loadSource('pages/atlas/location/[slug].vue')
    expect(atlasLocationSrc).toContain('<AtlasMapView :location-slug="locationSlug" />')

    const dispatchPageSrc = loadSource('pages/dispatches/[slug].vue')
    expect(dispatchPageSrc).toContain('/atlas/dispatch/')
    expect(dispatchPageSrc).not.toContain('/?dispatch=')

    const locationPageSrc = loadSource('pages/locations/[slug].vue')
    expect(locationPageSrc).toContain('/atlas/location/')
    expect(locationPageSrc).not.toContain('/?location=')

    const peekSrc = loadSource('components/molecules/MobileLocationPeek.vue')
    expect(peekSrc).toContain('/atlas/location/')
    expect(peekSrc).not.toContain('/?location=')
  })
})
