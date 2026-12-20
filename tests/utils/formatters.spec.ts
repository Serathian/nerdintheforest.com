import { describe, it, expect } from 'vitest'
import {
  calculateReadTime,
  calculateLoadoutStats,
  getLocationVisits,
  getLocationMediaArchive,
  formatCoordinates,
  formatWeight,
  getAmenityMeta
} from '../../utils/formatters'
import { mockLoadouts, mockGearItems } from '../../data/mockGearData'
import { mockLocations, mockDispatches } from '../../data/mockNordicTrail'

describe('utils/formatters Specification', () => {
  it('calculates read time accurately from text and string arrays', () => {
    // 200 words = 1 min
    const shortText = 'One two three four five'
    expect(calculateReadTime(shortText)).toBe('1 MIN READ')

    const words450 = new Array(450).fill('word').join(' ')
    expect(calculateReadTime(words450)).toBe('3 MIN READ')

    const arrayText = ['Paragraph one with words.', 'Paragraph two with more words.']
    expect(calculateReadTime(arrayText)).toBe('1 MIN READ')
  })

  it('computes loadout base weight accurately excluding worn gear', () => {
    const autumnLoadout = mockLoadouts.find(l => l.season === 'autumn')!
    expect(autumnLoadout).toBeDefined()

    const stats = calculateLoadoutStats(autumnLoadout)
    expect(Number(stats.baseWeightKg)).toBeGreaterThan(0)
    expect(Number(stats.totalWeightKg)).toBeGreaterThanOrEqual(Number(stats.baseWeightKg))
    expect(stats.itemCount).toBe(autumnLoadout.items.length)
  })

  it('derives location visit count and status directly from linked dispatches', () => {
    // Unvisited location (note-2) has 0 dispatches
    const unvisitedLoc = mockLocations.find(l => l.id === 'note-2')!
    expect(unvisitedLoc).toBeDefined()
    const unvisitedStats = getLocationVisits(unvisitedLoc, mockDispatches)
    expect(unvisitedStats.isVisited).toBe(false)
    expect(unvisitedStats.visitCount).toBe(0)
    expect(unvisitedStats.dispatches).toHaveLength(0)

    // Visited location (note-1) has dispatches
    const visitedLoc = mockLocations.find(l => l.id === 'note-1')!
    expect(visitedLoc).toBeDefined()
    const visitedStats = getLocationVisits(visitedLoc, mockDispatches)
    expect(visitedStats.isVisited).toBe(true)
    expect(visitedStats.visitCount).toBeGreaterThanOrEqual(2)
    expect(visitedStats.dispatches.length).toBe(visitedStats.visitCount)
  })

  it('formats GPS coordinates into surveyor stamp format', () => {
    const stamp = formatCoordinates(60.2710, 10.7320)
    expect(stamp).toBe('[60.2710°N • 10.7320°E]')

    const southWest = formatCoordinates(-33.8688, -151.2093)
    expect(southWest).toBe('[33.8688°S • 151.2093°W]')
  })

  it('formats weight in grams and kilograms', () => {
    expect(formatWeight(63)).toBe('63g')
    expect(formatWeight(439)).toBe('439g')
    expect(formatWeight(1700)).toBe('1.7 kg')
    expect(formatWeight(2600)).toBe('2.6 kg')
  })

  it('resolves amenity metadata labels and icons', () => {
    const shelter = getAmenityMeta('timber_shelter')
    expect(shelter.label).toBe('Wood Shed')
    expect(shelter.icon).toBe('cabin')

    const hearth = getAmenityMeta('stone_hearth')
    expect(hearth.label).toBe('Fire Pit')
    expect(hearth.icon).toBe('local_fire_department')

    const picnicTable = getAmenityMeta('picnic_table')
    expect(picnicTable.label).toBe('Picnic Table')
    expect(picnicTable.icon).toBe('deck')

    const kitchen = getAmenityMeta('forest_kitchen')
    expect(kitchen.label).toBe('Forest Kitchen')
    expect(kitchen.icon).toBe('skillet')
  })

  it('supports multi-location dispatches registering visits to all linked locations', () => {
    // dispatch-1 links both note-1 and note-3
    const loc1 = mockLocations.find(l => l.id === 'note-1')!
    const loc3 = mockLocations.find(l => l.id === 'note-3')!

    const visits1 = getLocationVisits(loc1, mockDispatches)
    const visits3 = getLocationVisits(loc3, mockDispatches)

    expect(visits1.dispatches.some(d => d.id === 'dispatch-1')).toBe(true)
    expect(visits3.dispatches.some(d => d.id === 'dispatch-1')).toBe(true)
  })

  it('extracts and aggregates tagged survey photos into a location photo archive', () => {
    const loc1 = mockLocations.find(l => l.id === 'note-1')!
    const archive = getLocationMediaArchive(loc1, mockDispatches)

    expect(archive.length).toBeGreaterThan(0)
    // First photo should be cover image or tagged dispatch photo
    expect(archive[0].url).toBeDefined()
    // Check that dispatch-1 tagged photos are in the archive
    const dispatchTagged = archive.find(p => p.dispatchTitle.includes('Langvatnet'))
    expect(dispatchTagged).toBeDefined()
  })

  it('deduplicates loadout stats across gearSets and items and ignores null/unresolved refs', () => {
    const pot = { id: 'pot', name: 'Titanium Pot', brand: 'Toaks', category: 'cook' as const, weightGrams: 110 }
    const burner = { id: 'burner', name: 'Gas Burner', brand: 'Soto', category: 'cook' as const, weightGrams: 80 }
    const stand = { id: 'stand', name: 'Gas Stand', brand: 'Primus', category: 'cook' as const, weightGrams: 40 }
    const fuel = { id: 'fuel', name: 'Gas Canister', brand: 'Primus', category: 'cook' as const, weightGrams: 200 }

    const cookingSet = {
      id: 'set-cook',
      slug: 'cooking-set',
      name: 'Cooking Set',
      category: 'cook' as const,
      items: [pot, burner, stand]
    }

    const stats = calculateLoadoutStats({
      id: 'test-loadout',
      slug: 'test-loadout',
      title: 'Test Loadout',
      season: 'autumn',
      tempRange: '0°C',
      gearSets: [
        { gearSet: 'set-cook', status: 'packed' },
        { gearSet: null as any, status: 'packed' },
        { gearSet: 'missing-set', status: 'packed' }
      ],
      items: [
        // Duplicate pot overridden to worn (excluded from base weight, counted once in total)
        { item: pot, status: 'worn' },
        { item: fuel, status: 'consumable' },
        { item: 'unresolved-item-id', status: 'packed' }
      ]
    }, [cookingSet])

    // Unique carried items: pot (110g worn), burner (80g packed), stand (40g packed), fuel (200g consumable)
    expect(stats.itemCount).toBe(4)
    expect(stats.baseWeightKg).toBe('0.12') // burner 80 + stand 40
    expect(stats.totalWeightKg).toBe('0.43') // 110 + 80 + 40 + 200
  })

  it('includes gearSet extraItems weights and counts in calculateLoadoutStats', () => {
    const pot = { id: 'pot', name: 'Titanium Pot', brand: 'Toaks', category: 'cook' as const, weightGrams: 100 }
    const cookSet = {
      id: 'cook-set',
      slug: 'cook-set',
      name: 'Cooking Set',
      category: 'cook' as const,
      items: [pot],
      extraItems: [
        { id: 'ex-1', name: 'BIC Mini Lighter', weightGrams: 15 },
        { id: 'ex-2', name: 'Windscreen Foil' }
      ]
    }
    const utilitySet = {
      id: 'util-set',
      slug: 'util-set',
      name: 'Utility Kit',
      category: 'electronics' as const,
      items: [],
      extraItems: [
        { id: 'u1', name: 'USB-C Cable', weightGrams: 25 }
      ]
    }

    const stats = calculateLoadoutStats({
      id: 'ld-1',
      slug: 'ld-1',
      title: 'Extra Items Loadout',
      season: 'autumn',
      tempRange: '0°C',
      gearSets: [
        { gearSet: 'cook-set', status: 'packed' },
        { gearSet: 'util-set', status: 'essential' }
      ],
      items: []
    }, [cookSet, utilitySet])

    expect(stats.itemCount).toBe(4)
    expect(stats.baseWeightKg).toBe('0.14') // 100 + 15 + 25
    expect(stats.totalWeightKg).toBe('0.14')
  })

  it('extracts YouTube IDs across standard URL formats and resolves affiliate links', async () => {
    const { extractYouTubeId, resolveGearOutboundLink } = await import('../../utils/formatters')

    expect(extractYouTubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ')
    expect(extractYouTubeId('https://youtu.be/dQw4w9WgXcQ?t=42')).toBe('dQw4w9WgXcQ')
    expect(extractYouTubeId('https://youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ')
    expect(extractYouTubeId('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ')
    expect(extractYouTubeId('https://example.com/not-youtube')).toBeNull()

    const aff = resolveGearOutboundLink({
      productUrl: 'https://maker.example.com/pot',
      affiliateUrl: 'https://aff.example.com/pot',
      merchantName: 'REI',
      isAffiliate: true,
    })
    expect(aff).toEqual({
      url: 'https://aff.example.com/pot',
      label: 'VIEW AT REI',
      rel: 'sponsored noopener noreferrer',
      isAffiliate: true,
    })

    const plain = resolveGearOutboundLink({ productUrl: 'https://maker.example.com/pot' })
    expect(plain).toEqual({
      url: 'https://maker.example.com/pot',
      label: 'PRODUCT SPEC',
      rel: 'noopener noreferrer',
      isAffiliate: false,
    })
  })

  it('scopes calculateLoadoutStats weights and counts for seasonal gear set variations', () => {
    const hammock = { id: 'hammock', name: 'Hammock', brand: 'Warbonnet', category: 'shelter' as const, weightGrams: 600 }
    const tarp = { id: 'tarp', name: 'Tarp', brand: 'DD', category: 'shelter' as const, weightGrams: 400 }
    const underquilt = { id: 'uq', name: 'Underquilt', brand: 'EE', category: 'sleep' as const, weightGrams: 550 }
    const foamPad = { id: 'pad', name: 'Foam Pad', brand: 'Therm-a-Rest', category: 'sleep' as const, weightGrams: 350 }

    const hammockSet = {
      id: 'set-hammock',
      slug: 'hammock-setup',
      name: 'Hammock Setup',
      category: 'shelter' as const,
      items: [hammock, tarp],
      seasonalItems: [
        { seasons: ['spring', 'autumn', 'winter'] as ('spring' | 'summer' | 'autumn' | 'winter')[], item: underquilt },
        { seasons: ['summer'] as ('spring' | 'summer' | 'autumn' | 'winter')[], item: foamPad }
      ],
      extraItems: [
        { id: 'ex-core', name: 'Tree Straps', weightGrams: 50 },
        { id: 'ex-winter', name: 'Frost Cover', weightGrams: 100, seasons: ['winter'] as ('spring' | 'summer' | 'autumn' | 'winter')[] }
      ]
    }

    const summerStats = calculateLoadoutStats({
      id: 'summer',
      slug: 'summer',
      title: 'Summer',
      season: 'summer',
      tempRange: '15°C',
      gearSets: [{ gearSet: hammockSet, status: 'packed' }],
      items: []
    }, [hammockSet])
    // 600 + 400 + 350 + 50 = 1400g = 1.40kg (4 items; excludes underquilt & frost cover)
    expect(summerStats.itemCount).toBe(4)
    expect(summerStats.baseWeightKg).toBe('1.40')

    const winterStats = calculateLoadoutStats({
      id: 'winter',
      slug: 'winter',
      title: 'Winter',
      season: 'winter',
      tempRange: '-10°C',
      gearSets: [{ gearSet: hammockSet, status: 'packed' }],
      items: []
    }, [hammockSet])
    // 600 + 400 + 550 + 50 + 100 = 1700g = 1.70kg (5 items; excludes foam pad)
    expect(winterStats.itemCount).toBe(5)
    expect(winterStats.baseWeightKg).toBe('1.70')

    // Explicit seasonVariant override on a summer loadout using autumn variant (600 + 400 + 550 + 50 = 1600g)
    const overrideStats = calculateLoadoutStats({
      id: 'summer-override',
      slug: 'summer-override',
      title: 'Chilly Summer',
      season: 'summer',
      tempRange: '4°C',
      gearSets: [{ gearSet: hammockSet, seasonVariant: 'autumn', status: 'packed' }],
      items: []
    }, [hammockSet])
    expect(overrideStats.itemCount).toBe(4)
    expect(overrideStats.baseWeightKg).toBe('1.60')
  })

  it('selects appropriate CMS image size variants with fallback and builds responsive srcset', async () => {
    const { buildCmsImageSrcset, buildCmsMedia, selectCmsImageUrl } = await import('../../utils/formatters')

    const media = buildCmsMedia({
      id: 42,
      url: '/api/nitf_media/file/shelter-orig.jpg',
      alt: 'Timber lean-to',
      width: 2400,
      height: 1600,
      sizes: {
        thumbnail: { url: '/api/nitf_media/file/shelter-400.webp', width: 400, height: 267 },
        card: { url: '/api/nitf_media/file/shelter-768.webp', width: 768, height: 512 },
        tablet: { url: '/api/nitf_media/file/shelter-1024.webp', width: 1024, height: 683 },
        hero: { url: '/api/nitf_media/file/shelter-1600.webp', width: 1600, height: 1067 }
      }
    })

    expect(media).toBeDefined()
    expect(selectCmsImageUrl(media, 'thumbnail')).toBe('/api/cms/nitf_media/file/shelter-400.webp')
    expect(selectCmsImageUrl(media, 'card')).toBe('/api/cms/nitf_media/file/shelter-768.webp')
    expect(selectCmsImageUrl(media, 'tablet')).toBe('/api/cms/nitf_media/file/shelter-1024.webp')
    expect(selectCmsImageUrl(media, 'hero')).toBe('/api/cms/nitf_media/file/shelter-1600.webp')
    expect(selectCmsImageUrl(media, 'full')).toBe('/api/cms/nitf_media/file/shelter-orig.jpg')

    expect(buildCmsImageSrcset(media)).toBe(
      '/api/cms/nitf_media/file/shelter-400.webp 400w, ' +
      '/api/cms/nitf_media/file/shelter-768.webp 768w, ' +
      '/api/cms/nitf_media/file/shelter-1024.webp 1024w, ' +
      '/api/cms/nitf_media/file/shelter-1600.webp 1600w, ' +
      '/api/cms/nitf_media/file/shelter-orig.jpg 2400w'
    )

    // Graceful fallback when requested size is missing or sizes are absent
    const partial = { url: '/api/nitf_media/file/only-orig.jpg', sizes: { thumbnail: { url: '/api/nitf_media/file/only-400.webp', width: 400 } } }
    expect(selectCmsImageUrl(partial, 'card')).toBe('/api/cms/nitf_media/file/only-400.webp')
    expect(selectCmsImageUrl({ url: '/api/nitf_media/file/legacy.jpg' }, 'card')).toBe('/api/cms/nitf_media/file/legacy.jpg')
    expect(selectCmsImageUrl('/api/nitf_media/file/raw.jpg', 'thumbnail')).toBe('/api/cms/nitf_media/file/raw.jpg')
    expect(selectCmsImageUrl(undefined, 'card')).toBeUndefined()
    expect(buildCmsImageSrcset({ url: '/api/nitf_media/file/no-width.jpg' })).toBeUndefined()
  })

  it('uses smaller card/thumbnail CMS variants for cards and hero variants for detail views', async () => {
    const { transformCmsDispatch, transformCmsLocation, transformLocationToFieldNote, transformCmsLoadout } = await import('../../composables/useNitfCms')
    const { convertLoadoutToKit } = await import('../../utils/gearKitTransformers')

    const makeMedia = (name: string) => ({
      id: 10,
      url: `https://cdn.example.com/${name}-orig.jpg`,
      alt: name,
      width: 2400,
      sizes: {
        thumbnail: { url: `https://cdn.example.com/${name}-400.webp`, width: 400 },
        card: { url: `https://cdn.example.com/${name}-768.webp`, width: 768 },
        tablet: { url: `https://cdn.example.com/${name}-1024.webp`, width: 1024 },
        hero: { url: `https://cdn.example.com/${name}-1600.webp`, width: 1600 }
      }
    })

    const loc = transformCmsLocation({
      id: 1,
      slug: 'helvetinjarvi-laavu',
      name: 'Helvetinjärvi Lean-to',
      area: { id: 2, slug: 'pirkanmaa', name: 'Pirkanmaa' },
      category: 'lean_to',
      latitude: 62.03,
      longitude: 23.85,
      cover_image: makeMedia('laavu')
    })
    const dispatch = transformCmsDispatch({
      id: 3,
      slug: 'winter-ridge',
      title: 'Winter Ridge',
      status: 'published',
      locations: [{ id: 1, slug: 'helvetinjarvi-laavu', name: 'Helvetinjärvi Lean-to' }],
      hero_image: makeMedia('ridge')
    })

    const note = transformLocationToFieldNote(loc, 'Pirkanmaa', 0, [dispatch])
    expect(note.heroImage).toBe('https://cdn.example.com/laavu-768.webp')
    expect(note.dispatches?.[0]?.heroImage).toBe('https://cdn.example.com/ridge-768.webp')

    const loadout = transformCmsLoadout({
      id: 5,
      slug: 'autumn-kit',
      title: 'Autumn Kit',
      season: 'autumn',
      temp_range: '0°C',
      hero_image: makeMedia('kit'),
      items: [],
      gear_sets: []
    })
    const kit = convertLoadoutToKit(loadout, [], [])
    expect(kit.cardImage).toBe('https://cdn.example.com/kit-768.webp')
    expect(kit.heroImage).toBe('https://cdn.example.com/kit-1600.webp')
    expect(kit.heroSrcset).toContain('https://cdn.example.com/kit-400.webp 400w')
  })
})
