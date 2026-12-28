import { describe, it, expect } from 'vitest'
import {
  buildCanonicalUrl,
  getBilingualCategoryLabel,
  buildLocationSeo,
  buildSiteWebSiteJsonLd
} from '../../utils/seo'
import type { Location } from '../../types/models'

const baseLocation: Location = {
  id: 'loc-1',
  slug: 'seitseminen-laavu',
  name: 'Seitseminen Lean-to',
  localName: 'Seitsemisen laavu',
  area: 'pirkanmaa',
  category: 'lean_to',
  latitude: 61.9342,
  longitude: 23.4281,
  elevation: 168,
  summary: 'Timber shelter beside calm forest mire in Seitseminen National Park.',
  amenities: ['timber_shelter', 'stone_hearth']
}

describe('Bilingual EN/FI & Pirkanmaa SEO helpers (utils/seo.ts)', () => {
  it('buildCanonicalUrl normalizes origin trailing slashes and path leading slashes', () => {
    expect(buildCanonicalUrl('https://nerdintheforest.com/', '/locations/seitseminen-laavu')).toBe(
      'https://nerdintheforest.com/locations/seitseminen-laavu'
    )
    expect(buildCanonicalUrl('https://nerdintheforest.com', 'ledger')).toBe(
      'https://nerdintheforest.com/ledger'
    )
    expect(buildCanonicalUrl('', '/')).toBe('https://nerdintheforest.com/')
  })

  it('maps English + Finnish hiking category labels', () => {
    expect(getBilingualCategoryLabel('SHELTER').combined).toBe('Lean-to Shelter / Laavu')
    expect(getBilingualCategoryLabel('FIRE_PIT').combined).toBe('Campfire Site / Nuotiopaikka')
    expect(getBilingualCategoryLabel('CAMPING').combined).toBe('Wild Camp / Telttailualue')
    expect(getBilingualCategoryLabel('WATER_SOURCE').combined).toBe('Spring & Water / Lähde')
    expect(getBilingualCategoryLabel('VIEWPOINT').combined).toBe('Scenic Viewpoint / Näköalapaikka')
    expect(getBilingualCategoryLabel('TRAILHEAD').combined).toBe('Trailhead Parking / Pysäköintialue')
    expect(getBilingualCategoryLabel('HUT').combined).toBe('Wilderness Hut / Autiotupa')
    expect(getBilingualCategoryLabel('lean_to').fi).toBe('Laavu')
  })

  it('buildLocationSeo includes localName, Finnish terms, alternateName, and PostalAddress when localName is distinct', () => {
    const seo = buildLocationSeo(
      baseLocation,
      'Pirkanmaa',
      [{ url: 'https://cdn.example.com/laavu.jpg', alt: 'Seitseminen timber shelter' }],
      'https://nerdintheforest.com/',
      false
    )

    expect(seo.hasDistinctLocalName).toBe(true)
    expect(seo.title).toBe('Seitseminen Lean-to (Seitsemisen laavu) — Pirkanmaa Hiking & Laavu | Nerd in the Forest')
    expect(seo.description).toContain('Seitsemisen laavu')
    expect(seo.description).toContain('Pirkanmaa')
    expect(seo.description).toContain('Lean-to Shelter / Laavu')
    expect(seo.description).toContain('168m elevation')
    expect(seo.canonicalUrl).toBe('https://nerdintheforest.com/locations/seitseminen-laavu')
    expect(seo.keywords).toContain('Seitsemisen laavu')
    expect(seo.keywords).toContain('retkeily')
    expect(seo.keywords).toContain('Laavu')

    expect(seo.jsonLd).not.toBeNull()
    expect(seo.jsonLd?.['@type']).toBe('Place')
    expect(seo.jsonLd?.alternateName).toBe('Seitsemisen laavu')
    expect(seo.jsonLd?.url).toBe('https://nerdintheforest.com/locations/seitseminen-laavu')
    expect(seo.jsonLd?.address).toEqual({
      '@type': 'PostalAddress',
      addressRegion: 'Pirkanmaa',
      addressCountry: 'FI'
    })
    expect(seo.jsonLd?.geo).toEqual({
      '@type': 'GeoCoordinates',
      latitude: 61.9342,
      longitude: 23.4281,
      elevation: 168
    })
    expect(seo.jsonLd?.amenityFeature?.length).toBe(2)
    expect(seo.jsonLd?.photo?.[0]?.contentUrl).toBe('https://cdn.example.com/laavu.jpg')
  })

  it('buildLocationSeo omits alternateName when localName is missing or identical to name', () => {
    const withoutLocal = buildLocationSeo(
      { ...baseLocation, localName: undefined },
      'Pirkanmaa',
      [],
      'https://nerdintheforest.com',
      false
    )
    expect(withoutLocal.hasDistinctLocalName).toBe(false)
    expect(withoutLocal.title).toBe('Seitseminen Lean-to — Pirkanmaa Hiking & Laavu | Nerd in the Forest')
    expect('alternateName' in (withoutLocal.jsonLd || {})).toBe(false)

    const sameLocal = buildLocationSeo(
      { ...baseLocation, localName: 'seitseminen lean-to' },
      'Pirkanmaa',
      [],
      'https://nerdintheforest.com',
      false
    )
    expect(sameLocal.hasDistinctLocalName).toBe(false)
    expect('alternateName' in (sameLocal.jsonLd || {})).toBe(false)
  })

  it('buildLocationSeo handles null location for locked and missing states', () => {
    const locked = buildLocationSeo(null, 'Pirkanmaa', [], 'https://nerdintheforest.com', true, '/locations/secret')
    expect(locked.title).toContain('Field Pass Required')
    expect(locked.jsonLd).toBeNull()
    expect(locked.canonicalUrl).toBe('https://nerdintheforest.com/locations/secret')

    const missing = buildLocationSeo(null, 'Pirkanmaa', [], 'https://nerdintheforest.com', false, '/locations/unknown')
    expect(missing.title).toBe('Survey Waypoint — Nerd in the Forest')
    expect(missing.jsonLd).toBeNull()
  })

  it('buildSiteWebSiteJsonLd returns bilingual WebSite schema for Pirkanmaa & Finland', () => {
    const schema = buildSiteWebSiteJsonLd('https://nerdintheforest.com/')
    expect(schema['@type']).toBe('WebSite')
    expect(schema.url).toBe('https://nerdintheforest.com/')
    expect(schema.inLanguage).toEqual(['en', 'fi'])
    expect(schema.description).toContain('Pirkanmaa')
    expect(schema.description).toContain('retkeily')
  })
})
