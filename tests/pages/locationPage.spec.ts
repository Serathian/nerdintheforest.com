import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { mockLocations, mockDispatches } from '../../data/mockNordicTrail'
import { getLocationVisits, getLocationMediaArchive, formatCoordinates } from '../../utils/formatters'
import { transformCmsLocation, transformLocationToFieldNote } from '../../composables/useNitfCms'
import { filterFieldNotes } from '../../utils/fieldNoteFilters'
import { buildLocationSeo } from '../../utils/seo'

describe('Dedicated Location Page Data Layer (/locations/[slug])', () => {
  it('resolves location details by slug with full metadata', () => {
    const loc = mockLocations.find(l => l.slug === 'langvatnet-gapahuk')
    expect(loc).toBeDefined()
    expect(loc?.name).toBe('Langvatnet Gapahuk')
    expect(loc?.latitude).toBeCloseTo(60.271)
    expect(loc?.longitude).toBeCloseTo(10.732)
    expect(loc?.category).toBe('lean_to')
    expect(loc?.amenities).toContain('timber_shelter')
    expect(loc?.amenities).toContain('stone_hearth')
  })

  it('resolves Kikut Peak by slug matching CMS seed data', () => {
    const kikut = mockLocations.find(l => l.slug === 'kikut-peak')
    expect(kikut).toBeDefined()
    expect(kikut?.name).toBe('Kikut Peak (604m)')
    expect(kikut?.elevation).toBe(604)
    expect(kikut?.latitude).toBeCloseTo(60.088)
    expect(kikut?.longitude).toBeCloseTo(10.655)
    expect(kikut?.category).toBe('wild_camp')
  })

  it('aggregates multi-location visits across multiple outings', () => {
    const loc1 = mockLocations.find(l => l.id === 'note-1')!
    const loc3 = mockLocations.find(l => l.id === 'note-3')!

    const visits1 = getLocationVisits(loc1, mockDispatches)
    const visits3 = getLocationVisits(loc3, mockDispatches)

    // Both note-1 and note-3 are visited by dispatch-1
    expect(visits1.dispatches.some(d => d.id === 'dispatch-1')).toBe(true)
    expect(visits3.dispatches.some(d => d.id === 'dispatch-1')).toBe(true)

    // Visit count is greater than 0
    expect(visits1.visitCount).toBeGreaterThan(0)
    expect(visits3.visitCount).toBeGreaterThan(0)
  })

  it('aggregates photo archive items with captions and dispatch context', () => {
    const loc1 = mockLocations.find(l => l.id === 'note-1')!
    const archive = getLocationMediaArchive(loc1, mockDispatches)

    expect(archive.length).toBeGreaterThanOrEqual(2)
    const firstPhoto = archive[0]
    expect(firstPhoto.url).toBeDefined()

    // Contains tagged photo from dispatch-1
    const tagged = archive.find(p => p.caption?.includes('timber gapahuk'))
    expect(tagged).toBeDefined()
    expect(tagged?.dispatchTitle).toContain('Langvatnet')
  })

  it('formats coordinates and stamps for SEO & telemetry', () => {
    const loc = mockLocations.find(l => l.slug === 'langvatnet-gapahuk')!
    const coords = formatCoordinates(loc.latitude, loc.longitude)
    expect(coords).toMatch(/^\[\d+\.\d+°N • \d+\.\d+°E\]$/)
  })

  it('#21 preserves empty tent_spaces and shelter_capacity as undefined without mock defaults', () => {
    const emptyCapLoc = transformCmsLocation({
      id: 101,
      name: 'Empty Capacity Laavu',
      slug: 'empty-capacity-laavu',
      category: 'lean_to',
      latitude: 61.5,
      longitude: 23.8,
      amenities: ['timber_shelter']
    })
    expect(emptyCapLoc.tentSpaces).toBeUndefined()
    expect(emptyCapLoc.shelterCapacity).toBeUndefined()

    const explicitZeroLoc = transformCmsLocation({
      id: 102,
      name: 'Zero Tent Spaces Rock',
      slug: 'zero-tent-rock',
      category: 'fire_pit',
      latitude: 61.5,
      longitude: 23.8,
      tent_spaces: 0,
      shelter_capacity: 0
    })
    expect(explicitZeroLoc.tentSpaces).toBe(0)
    expect(explicitZeroLoc.shelterCapacity).toBe(0)
  })

  it('#42, #39, #22 maps hero_video, youtube_url, cover_image fallback, and hammock_approved', () => {
    const loc = transformCmsLocation({
      id: 103,
      name: 'Kaitajärvi Ridge',
      slug: 'kaitajarvi-ridge',
      category: 'lean_to',
      latitude: 61.85,
      longitude: 24.12,
      hammock_approved: true,
      hero_video: {
        id: 'vid-1',
        url: 'https://cdn.example.com/nitf_media/ridge-hero.mp4',
        alt: 'Ridge hero clip',
        mimeType: 'video/mp4'
      },
      youtube_url: 'https://youtu.be/dQw4w9WgXcQ',
      cover_image: {
        id: 'img-1',
        url: 'https://cdn.example.com/nitf_media/ridge-cover.jpg',
        alt: 'Ridge cover'
      }
    })

    expect(loc.hammockApproved).toBe(true)
    expect(loc.heroVideo?.url).toBe('https://cdn.example.com/nitf_media/ridge-hero.mp4')
    expect(loc.youtubeId).toBe('dQw4w9WgXcQ')

    const note = transformLocationToFieldNote(loc, 'Pirkanmaa', 0, [])
    expect(note.hammockApproved).toBe(true)
    expect(note.heroImage).toBe('https://cdn.example.com/nitf_media/ridge-cover.jpg')
    expect(note.heroVideo).toBe('https://cdn.example.com/nitf_media/ridge-hero.mp4')
    expect(note.youtubeId).toBe('dQw4w9WgXcQ')
  })

  it('#39 falls back to YouTube thumbnail for preview photo when no cover photo exists', () => {
    const loc = transformCmsLocation({
      id: 104,
      name: 'Video Only Spot',
      slug: 'video-only-spot',
      category: 'wild_camp',
      latitude: 61.85,
      longitude: 24.12,
      youtube_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
    })
    const note = transformLocationToFieldNote(loc, 'Pirkanmaa', 0, [])
    expect(note.heroImage).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg')
  })

  it('#25, #42, #22 location page template omits amenity subtitles and supports hero video + hammock stamp', () => {
    const pageSrc = readFileSync(resolve(__dirname, '../../pages/locations/[slug].vue'), 'utf8')
    expect(pageSrc).not.toContain('CONFIRMED FIELD READY')
    expect(pageSrc).toContain('data-testid="location-hero-video"')
    expect(pageSrc).toContain('data-testid="location-hero-youtube"')
    expect(pageSrc).toContain('data-testid="hammock-approved-stamp"')
  })

  it('#39, #22 location preview peek template renders preview media, hammock stamp, and compact Navigate/Share/Details actions', () => {
    const peekSrc = readFileSync(resolve(__dirname, '../../components/molecules/MobileLocationPeek.vue'), 'utf8')
    expect(peekSrc).toContain('data-testid="location-preview-media"')
    expect(peekSrc).not.toContain('FIELD FILM')
    expect(peekSrc).toContain('data-testid="peek-hammock-stamp"')
    expect(peekSrc).toContain('data-testid="peek-navigate-btn"')
    expect(peekSrc).toContain('data-testid="peek-share-btn"')
    expect(peekSrc).toContain('data-testid="peek-details-btn"')
  })

  it('routes location header ATLAS MAP to / (separate from openInAtlasMap) and dispatch back button to /ledger', () => {
    const locSrc = readFileSync(resolve(__dirname, '../../pages/locations/[slug].vue'), 'utf8')
    expect(locSrc).toContain('function goToAtlasMap()')
    expect(locSrc).toContain('@click="goToAtlasMap"')
    expect(locSrc).toContain('@click="openInAtlasMap"')

    const dispatchSrc = readFileSync(resolve(__dirname, '../../pages/dispatches/[slug].vue'), 'utf8')
    expect(dispatchSrc).toContain('function goToFieldLedger()')
    expect(dispatchSrc).toContain('@click="goToFieldLedger"')
    expect(dispatchSrc).toContain('<span>FIELD LEDGER</span>')
    expect(dispatchSrc).toContain('@click="openInAtlas"')
  })

  it('#44 uses compact TBD readout and minmax(0, 1fr) grid tracks for undefined site capacity', () => {
    const pageSrc = readFileSync(resolve(__dirname, '../../pages/locations/[slug].vue'), 'utf8')
    expect(pageSrc).toContain(": 'TBD'")
    expect(pageSrc).not.toContain(": 'UNSURVEYED'")
    expect(pageSrc).toContain('grid-template-columns: minmax(0, 1fr) minmax(0, 1fr)')
    expect(pageSrc).toContain('min-width: 0;')
  })

  it('#27 renders direct-parking fallback and empty-state trailhead hint instead of an empty access panel', () => {
    const pageSrc = readFileSync(resolve(__dirname, '../../pages/locations/[slug].vue'), 'utf8')
    expect(pageSrc).toContain('data-testid="trailhead-details-box"')
    expect(pageSrc).toContain('data-testid="trailhead-direct-parking-box"')
    expect(pageSrc).toContain('data-testid="trailhead-empty-hint"')
    expect(pageSrc).toContain('NO LINKED TRAILHEAD — REMOTE BACKCOUNTRY ACCESS OR PENDING FIELD SURVEY')
  })

  it('#80 renders verified amenities in a two-column grid without horizontal overflow', () => {
    const pageSrc = readFileSync(resolve(__dirname, '../../pages/locations/[slug].vue'), 'utf8')
    expect(pageSrc).toContain('grid-template-columns: repeat(2, minmax(0, 1fr))')
    expect(pageSrc).toMatch(/\.amenities-list\s*\{[\s\S]*?display:\s*grid;[\s\S]*?grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\);/)
    expect(pageSrc).toMatch(/\.amenity-item\s*\{[\s\S]*?min-width:\s*0;/)
  })

  it('#56 maps localName, supports bilingual search, and renders localName subtitle & SEO metadata', () => {
    const loc = transformCmsLocation({
      id: 201,
      name: 'Kintulammi Lean-to',
      local_name: 'Kintulammin laavu',
      slug: 'kintulammi-lean-to',
      category: 'lean_to',
      latitude: 61.642,
      longitude: 24.021,
      elevation: 145,
      summary: 'Quiet timber shelter in Kintulammi nature reserve.'
    })
    expect(loc.localName).toBe('Kintulammin laavu')

    const note = transformLocationToFieldNote(loc, 'Pirkanmaa', 0, [])
    expect(note.localName).toBe('Kintulammin laavu')

    const byFi = filterFieldNotes([note], { searchQuery: 'kintulammin laavu' })
    expect(byFi).toHaveLength(1)
    const byEn = filterFieldNotes([note], { searchQuery: 'Kintulammi Lean-to' })
    expect(byEn).toHaveLength(1)

    const seoWithLocal = buildLocationSeo(loc, 'Pirkanmaa', [], 'https://nerdintheforest.com', false)
    expect(seoWithLocal.jsonLd?.alternateName).toBe('Kintulammin laavu')

    const locNoLocal = transformCmsLocation({
      id: 202,
      name: 'Unnamed Ridge',
      slug: 'unnamed-ridge',
      category: 'wild_camp',
      latitude: 61.7,
      longitude: 24.1
    })
    expect(locNoLocal.localName).toBeUndefined()
    const seoWithoutLocal = buildLocationSeo(locNoLocal, 'Pirkanmaa', [], 'https://nerdintheforest.com', false)
    expect('alternateName' in (seoWithoutLocal.jsonLd || {})).toBe(false)

    const pageSrc = readFileSync(resolve(__dirname, '../../pages/locations/[slug].vue'), 'utf8')
    expect(pageSrc).toContain('data-testid="location-local-name"')
    expect(pageSrc).toContain('buildLocationSeo')
    expect(pageSrc).toContain("rel: 'canonical'")
    expect(pageSrc).toContain("property: 'og:locale:alternate'")
  })

  it('#62 renders Field Condition Updates feed on location dossier and latest update on MobileLocationPeek', () => {
    const pageSrc = readFileSync(resolve(__dirname, '../../pages/locations/[slug].vue'), 'utf8')
    expect(pageSrc).toContain('getLocationConditionUpdates')
    expect(pageSrc).toContain('data-testid="location-condition-updates"')
    expect(pageSrc).toContain('FIELD CONDITION UPDATES')

    const peekSrc = readFileSync(resolve(__dirname, '../../components/molecules/MobileLocationPeek.vue'), 'utf8')
    expect(peekSrc).toContain('location.latestConditionUpdate')
    expect(peekSrc).toContain('data-testid="peek-condition-update"')
  })
})
