import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { useNitfCms, getFetchHeaders, extractRichTextBlocks, extractRichTextParagraphs, transformCmsDispatch } from '../../composables/useNitfCms'

describe('useNitfCms Composable & Data Transformers', () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('starts empty with zero mock data fallback before CMS loads', () => {
    const {
      fieldNotes,
      mapWaypoints,
      locations,
      dispatches,
      areas,
      gearItems,
      gearReviews,
      loadouts,
      gearInsights,
      loadoutKits,
      gearCategories,
    } = useNitfCms()

    expect(fieldNotes.value).toEqual([])
    expect(mapWaypoints.value).toEqual([])
    expect(locations.value).toEqual([])
    expect(dispatches.value).toEqual([])
    expect(areas.value).toEqual([])
    expect(gearItems.value).toEqual([])
    expect(gearReviews.value).toEqual([])
    expect(loadouts.value).toEqual([])
    expect(gearInsights.value).toEqual([])
    expect(loadoutKits.value).toEqual([])
    expect(gearCategories.value).toEqual([])
  })

  it('sets error and preserves empty state instead of mocks when CMS is offline', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network offline')))

    const {
      locations,
      dispatches,
      gearItems,
      loadoutKits,
      error,
      fetchWaypoints,
      fetchPosts,
      fetchGear,
      fetchLocationBySlug,
      fetchDispatchBySlug,
    } = useNitfCms()

    await fetchWaypoints()
    expect(locations.value).toEqual([])
    expect(error.value).toBeTruthy()

    await fetchPosts()
    expect(dispatches.value).toEqual([])
    expect(error.value).toBeTruthy()

    await fetchGear()
    expect(gearItems.value).toEqual([])
    expect(loadoutKits.value).toEqual([])
    expect(error.value).toBeTruthy()

    await expect(fetchLocationBySlug('non-existent')).resolves.toBeNull()
    await expect(fetchDispatchBySlug('non-existent')).resolves.toBeNull()
  })

  it('hydrates empty and populated CMS docs without leaking mock content', async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/nitf_areas')) {
        return {
          ok: true,
          json: async () => ({
            docs: [{ id: 'area-1', name: 'Pirkanmaa', slug: 'pirkanmaa' }],
          }),
        }
      }
      if (url.includes('/nitf_locations')) {
        return {
          ok: true,
          json: async () => ({
            docs: [
              {
                id: 'loc-1',
                name: 'Vähä-Riutta Laavu',
                slug: 'vaha-riutta-laavu',
                area: { id: 'area-1', name: 'Pirkanmaa', slug: 'pirkanmaa' },
                category: 'shelter',
                latitude: 61.34,
                longitude: 23.76,
                amenities: ['timber_shelter'],
              },
            ],
          }),
        }
      }
      if (url.includes('/nitf_dispatches')) {
        return {
          ok: true,
          json: async () => ({ docs: [] }),
        }
      }
      return {
        ok: true,
        json: async () => ({ docs: [] }),
      }
    })
    vi.stubGlobal('fetch', fetchMock)

    const { locations, fieldNotes, mapWaypoints, dispatches, error, fetchWaypoints, fetchPosts } = useNitfCms()
    await fetchWaypoints()
    await fetchPosts()

    expect(error.value).toBeNull()
    expect(locations.value).toHaveLength(1)
    expect(fieldNotes.value).toHaveLength(1)
    expect(fieldNotes.value[0].area).toBe('Pirkanmaa')
    expect(mapWaypoints.value).toHaveLength(1)
    expect(dispatches.value).toEqual([])
  })

  it('transforms live Payload CMS location docs into client models', async () => {
    const { transformCmsLocation, transformLocationToFieldNote } = await import('../../composables/useNitfCms')

    const rawLocationDoc = {
      id: 12,
      name: 'Kaitajärvi Kota',
      slug: 'kaitajarvi-kota',
      category: 'lappish_hut',
      latitude: 61.852,
      longitude: 24.125,
      elevation: 180,
      summary: 'Timber kota on the eastern shore of Kaitajärvi lake.',
      amenities: ['timber_shelter', 'stone_hearth', 'outhouse', 'forest_kitchen'],
      area: {
        id: 6,
        name: 'Pirkanmaa',
        slug: 'pirkanmaa'
      },
      trailhead: {
        id: 11,
        name: 'Kaitajärvi Trailhead',
        slug: 'kaitajarvi-trailhead',
        category: 'trailhead',
        latitude: 61.848,
        longitude: 24.110,
        elevation_gain: 35
      },
      elevation_gain: 35
    }

    const loc = transformCmsLocation(rawLocationDoc)
    expect(loc.id).toBe('kaitajarvi-kota')
    expect(loc.category).toBe('lappish_hut')
    expect(loc.latitude).toBe(61.852)
    expect(loc.amenities).toEqual(['timber_shelter', 'stone_hearth', 'outhouse', 'forest_kitchen'])
    expect(loc.trailhead).toBeDefined()
    expect(typeof loc.trailhead).toBe('object')
    if (typeof loc.trailhead === 'object') {
      expect(loc.trailhead?.name).toBe('Kaitajärvi Trailhead')
      expect(loc.trailhead?.latitude).toBe(61.848)
    }

    const fieldNote = transformLocationToFieldNote(loc, 'Pirkanmaa', 0, [])
    expect(fieldNote.title).toBe('Kaitajärvi Kota')
    expect(fieldNote.category).toBe('LAPPISH_HUT')
    expect(fieldNote.area).toBe('Pirkanmaa')
    expect(fieldNote.trailhead?.name).toBe('Kaitajärvi Trailhead')
    expect(fieldNote.visitedCount).toBe(0)
    expect(fieldNote.amenities.some(a => a.icon === 'cabin')).toBe(true)
    expect(fieldNote.amenities.some(a => a.icon === 'local_fire_department')).toBe(true)
    expect(fieldNote.amenities.some(a => a.icon === 'skillet' && a.label === 'Forest Kitchen')).toBe(true)
  })

  it('transforms CMS gear sets and loadouts safely skipping null or unresolved set refs', async () => {
    const { transformCmsGearItem, transformCmsGearSet, transformCmsLoadout } = await import('../../composables/useNitfCms')

    const pot = transformCmsGearItem({ id: 10, name: 'Pot', brand: 'Toaks', category: 'cook', weight_grams: 110 })
    const burner = transformCmsGearItem({ id: 11, name: 'Gas Burner', brand: 'Soto', category: 'cook', weight_grams: 80 })

    const gearSet = transformCmsGearSet(
      {
        id: 5,
        name: 'Cooking Set',
        slug: 'cooking-set',
        category: 'cook',
        spec_note: 'Nested stove & pot',
        description: 'Compact alpine kitchen',
        items: [10, { id: 11, name: 'Gas Burner', brand: 'Soto', category: 'cook', weight_grams: 80 }, null],
        extra_items: [
          { id: 'ex-1', name: 'BIC Mini Lighter', weight_grams: 11, note: 'Stored inside pot' },
          { id: 'ex-2', name: '   ' }
        ]
      },
      [pot, burner]
    )

    expect(gearSet.id).toBe('5')
    expect(gearSet.slug).toBe('cooking-set')
    expect(gearSet.specNote).toBe('Nested stove & pot')
    expect(gearSet.items).toHaveLength(2)
    expect(typeof gearSet.items[0]).toBe('object')
    expect(gearSet.extraItems).toEqual([
      { id: 'ex-1', name: 'BIC Mini Lighter', weightGrams: 11, note: 'Stored inside pot' }
    ])

    const loadout = transformCmsLoadout(
      {
        id: 20,
        slug: 'autumn-solo',
        title: 'Autumn Solo',
        season: 'autumn',
        temp_range: '0°C',
        items: [],
        gear_sets: [
          { gear_set: 5, status: 'packed', custom_note: 'Stow upright' },
          { gear_set: null, status: 'packed' },
          { gear_set: 'deleted-set-id', status: 'packed' }
        ]
      },
      [pot, burner],
      [gearSet]
    )

    expect(loadout.gearSets).toHaveLength(1)
    expect((loadout.gearSets![0].gearSet as any).id).toBe('5')
    expect(loadout.gearSets![0].customNote).toBe('Stow upright')
  })

  it('fetches gearSets in fetchGear() and populates grouped gearCategories and loadoutKits', async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/nitf_gear_items')) {
        return {
          ok: true,
          json: async () => ({
            docs: [
              { id: 1, name: 'Pot', brand: 'Toaks', category: 'cook', weight_grams: 110 },
              { id: 2, name: 'Gas Burner', brand: 'Soto', category: 'cook', weight_grams: 80 },
              { id: 3, name: 'Gas Stand', brand: 'Primus', category: 'cook', weight_grams: 40 }
            ]
          })
        }
      }
      if (url.includes('/nitf_gear_sets')) {
        return {
          ok: true,
          json: async () => ({
            docs: [
              {
                id: 1,
                name: 'Cooking Set',
                slug: 'cooking-set',
                category: 'cook',
                items: [
                  { id: 1, name: 'Pot', brand: 'Toaks', category: 'cook', weight_grams: 110 },
                  { id: 2, name: 'Gas Burner', brand: 'Soto', category: 'cook', weight_grams: 80 },
                  { id: 3, name: 'Gas Stand', brand: 'Primus', category: 'cook', weight_grams: 40 }
                ]
              }
            ]
          })
        }
      }
      if (url.includes('/nitf_loadouts')) {
        return {
          ok: true,
          json: async () => ({
            docs: [
              {
                id: 7,
                slug: 'taiga',
                title: 'Taiga Kit',
                season: 'autumn',
                temp_range: '-2°C',
                items: [],
                gear_sets: [
                  {
                    gear_set: {
                      id: 1,
                      name: 'Cooking Set',
                      slug: 'cooking-set',
                      category: 'cook',
                      items: [
                        { id: 1, name: 'Pot', brand: 'Toaks', category: 'cook', weight_grams: 110 },
                        { id: 2, name: 'Gas Burner', brand: 'Soto', category: 'cook', weight_grams: 80 },
                        { id: 3, name: 'Gas Stand', brand: 'Primus', category: 'cook', weight_grams: 40 }
                      ]
                    },
                    status: 'packed'
                  }
                ]
              }
            ]
          })
        }
      }
      return { ok: true, json: async () => ({ docs: [] }) }
    })
    vi.stubGlobal('fetch', fetchMock)

    const { gearSets, gearCategories, lockerGearSets, loadoutKits, error, fetchGear } = useNitfCms()
    await fetchGear()

    expect(error.value).toBeNull()
    expect(gearSets.value).toHaveLength(1)
    expect(gearCategories.value).toHaveLength(1)
    expect(gearCategories.value[0].items).toHaveLength(3)
    expect(lockerGearSets.value).toHaveLength(1)
    expect(lockerGearSets.value[0].id).toBe('set-1')
    expect(lockerGearSets.value[0].members).toHaveLength(3)

    expect(loadoutKits.value).toHaveLength(1)
    expect(loadoutKits.value[0].totalItemsCount).toBe(3)
    expect(loadoutKits.value[0].baseWeightKg).toBe(0.23)
    expect(loadoutKits.value[0].categories[0].items).toHaveLength(1)
    expect(loadoutKits.value[0].categories[0].items[0].id).toBe('set-1')
  })

  it('degrades gracefully when /nitf_gear_sets returns 404 without breaking gearItems or loadouts', async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/nitf_gear_items')) {
        return {
          ok: true,
          json: async () => ({
            docs: [{ id: 1, name: 'Akto 1P', brand: 'Hilleberg', category: 'shelter', weight_grams: 1700 }]
          })
        }
      }
      if (url.includes('/nitf_gear_sets')) {
        return { ok: false, status: 404, json: async () => ({}) }
      }
      if (url.includes('/nitf_loadouts')) {
        return {
          ok: true,
          json: async () => ({
            docs: [
              {
                id: 1,
                slug: 'autumn',
                title: 'Autumn',
                season: 'autumn',
                temp_range: '0°C',
                items: [{ item: { id: 1, name: 'Akto 1P', brand: 'Hilleberg', category: 'shelter', weight_grams: 1700 }, status: 'packed' }]
              }
            ]
          })
        }
      }
      return { ok: true, json: async () => ({ docs: [] }) }
    })
    vi.stubGlobal('fetch', fetchMock)

    const { gearItems, gearSets, gearCategories, loadoutKits, error, fetchGear } = useNitfCms()
    await fetchGear()

    expect(error.value).toBeNull()
    expect(gearSets.value).toEqual([])
    expect(gearItems.value).toHaveLength(1)
    expect(gearCategories.value[0].items[0].id).toBe('1')
    expect(loadoutKits.value[0].totalItemsCount).toBe(1)
  })

  it('extracts youtubeId from youtube_url on dispatches and maps affiliate fields on gear items', async () => {
    const { transformCmsDispatch, transformCmsGearItem } = await import('../../composables/useNitfCms')

    const dispatch = transformCmsDispatch({
      id: 42,
      slug: 'winter-film-log',
      title: 'Winter Film Log',
      status: 'published',
      excerpt: 'Sub-zero ski tour film',
      youtube_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      locations: [],
    })

    expect(dispatch.youtubeUrl).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ')
    expect(dispatch.youtubeId).toBe('dQw4w9WgXcQ')

    const item = transformCmsGearItem({
      id: 7,
      name: 'WindMaster',
      brand: 'Soto',
      category: 'cook',
      weight_grams: 80,
      product_url: 'https://sotooutdoors.com/windmaster',
      affiliate_url: 'https://rei.example/aff/windmaster',
      merchant_name: 'REI',
      is_affiliate: true,
    })

    expect(item.affiliateUrl).toBe('https://rei.example/aff/windmaster')
    expect(item.merchantName).toBe('REI')
    expect(item.isAffiliate).toBe(true)
  })

  it('transforms seasonal_items and extra_items seasons on GearSet docs', async () => {
    const { transformCmsGearItem, transformCmsGearSet } = await import('../../composables/useNitfCms')

    const hammock = transformCmsGearItem({ id: 20, name: 'Hammock', brand: 'Warbonnet', category: 'shelter', weight_grams: 620 })
    const quilt = transformCmsGearItem({ id: 21, name: 'Underquilt', brand: 'EE', category: 'sleep', weight_grams: 540 })

    const set = transformCmsGearSet(
      {
        id: 8,
        name: 'Hammock Setup',
        slug: 'hammock-setup',
        category: 'shelter',
        items: [20],
        seasonal_items: [
          { id: 's-1', seasons: ['spring', 'AUTUMN', 'winter'], item: 21, note: 'Cool-weather underside quilt' },
          { id: 's-bad', seasons: [], item: 21 }
        ],
        extra_items: [
          { id: 'e-1', name: 'Tree Straps', weight_grams: 48 },
          { id: 'e-2', name: 'Frost Skirt', weight_grams: 65, seasons: ['winter'] }
        ]
      },
      [hammock, quilt]
    )

    expect(set.seasonalItems).toHaveLength(1)
    expect(set.seasonalItems![0].seasons).toEqual(['spring', 'autumn', 'winter'])
    expect((set.seasonalItems![0].item as any).name).toBe('Underquilt')
    expect(set.seasonalItems![0].note).toBe('Cool-weather underside quilt')
    expect(set.extraItems).toEqual([
      { id: 'e-1', name: 'Tree Straps', weightGrams: 48, note: undefined },
      { id: 'e-2', name: 'Frost Skirt', weightGrams: 65, note: undefined, seasons: ['winter'] }
    ])
  })

  it('preserves SSR x-field-pass-session header and cmsApiInternal across post-await Nuxt context loss', async () => {
    let contextLost = false

    vi.stubGlobal('useRequestHeaders', () => {
      if (contextLost) {
        throw new Error('Nuxt instance is unavailable after await')
      }
      return { cookie: 'other=1; nitf_field_pass=v1.ssr-token.sig' }
    })

    vi.stubGlobal('useRuntimeConfig', () => {
      if (contextLost) {
        throw new Error('Nuxt instance is unavailable after await')
      }
      return {
        cmsApiInternal: 'http://internal-cms:3000/api',
        public: { cmsApiBase: '/api/cms' }
      }
    })

    const recordedRequests: Array<{ url: string; headers?: Record<string, string> }> = []
    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: { headers?: Record<string, string> }) => {
      recordedRequests.push({ url, headers: init?.headers })
      if (url.includes('/nitf_areas')) {
        return {
          ok: true,
          json: async () => ({
            docs: [{ id: 1, slug: 'pirkanmaa', name: 'Pirkanmaa', locked_count: 0 }]
          })
        }
      }
      if (url.includes('/nitf_locations?where[slug][equals]=pirkanmaa-quiet-ridge')) {
        return {
          ok: true,
          json: async () => ({
            docs: [
              {
                id: 9,
                slug: 'pirkanmaa-quiet-ridge',
                name: 'Pirkanmaa Quiet Ridge',
                access_tier: 'field_pass',
                area: { id: 1, slug: 'pirkanmaa', name: 'Pirkanmaa' },
                category: 'shelter',
                latitude: 61.7142,
                longitude: 23.9415,
                amenities: ['timber_shelter']
              }
            ]
          })
        }
      }
      if (url.includes('/nitf_locations')) {
        return {
          ok: true,
          json: async () => ({
            docs: [
              {
                id: 9,
                slug: 'pirkanmaa-quiet-ridge',
                name: 'Pirkanmaa Quiet Ridge',
                access_tier: 'field_pass',
                area: { id: 1, slug: 'pirkanmaa', name: 'Pirkanmaa' },
                category: 'shelter',
                latitude: 61.7142,
                longitude: 23.9415,
                amenities: ['timber_shelter']
              }
            ]
          })
        }
      }
      if (url.includes('/nitf_dispatches')) {
        return {
          ok: true,
          json: async () => ({
            docs: [
              {
                id: 15,
                slug: 'quiet-ridge-bivouac',
                title: 'Quiet Ridge Bivouac',
                status: 'published',
                locations: [],
                content: 'Unlocked private dispatch.'
              }
            ]
          })
        }
      }
      return { ok: true, json: async () => ({ docs: [] }) }
    })
    vi.stubGlobal('fetch', fetchMock)

    // Synchronous setup call succeeds and captures SSR cookie + cmsApiInternal
    const { fetchWaypoints, fetchLocationBySlug, fetchDispatchBySlug } = useNitfCms()

    // Simulate Nuxt 3 SSR context loss after await boundary
    await Promise.resolve()
    contextLost = true

    // Direct getFetchHeaders() without arg falls back safely without crashing
    expect(getFetchHeaders()).toEqual({})
    // Explicit cookie header still works after context loss
    expect(getFetchHeaders('nitf_field_pass=v1.ssr-token.sig')).toEqual({
      'x-field-pass-session': 'v1.ssr-token.sig'
    })

    // Chained async calls: fetchWaypoints() awaits fetchAreas() before fetching /nitf_locations
    const wpResult = await fetchWaypoints()
    expect(wpResult.docs).toHaveLength(1)
    expect(wpResult.docs[0].isFieldPass).toBe(true)

    // Subsequent post-await fetchLocationBySlug() -> awaits fetchPosts()
    const loc = await fetchLocationBySlug('pirkanmaa-quiet-ridge')
    expect(loc?.slug).toBe('pirkanmaa-quiet-ridge')
    expect(loc?.accessTier).toBe('field_pass')

    // Subsequent post-await fetchDispatchBySlug()
    const dispatch = await fetchDispatchBySlug('quiet-ridge-bivouac')
    expect(dispatch?.slug).toBe('quiet-ridge-bivouac')

    expect(recordedRequests.length).toBeGreaterThanOrEqual(5)
    for (const req of recordedRequests) {
      expect(req.url.startsWith('http://internal-cms:3000/api/')).toBe(true)
      expect(req.headers).toEqual({ 'x-field-pass-session': 'v1.ssr-token.sig' })
    }
  })

  it('preserves SSR cmsApiInternal and session cookie in fetchGearSets() after await fetchGearItems()', async () => {
    vi.stubGlobal('window', undefined)

    let contextLost = false
    vi.stubGlobal('useRequestHeaders', () => {
      if (contextLost) {
        throw new Error('Nuxt instance is unavailable after await')
      }
      return { cookie: 'nitf_field_pass=v1.ssr-token.sig' }
    })

    vi.stubGlobal('useRuntimeConfig', () => {
      if (contextLost) {
        throw new Error('Nuxt instance is unavailable after await')
      }
      return {
        cmsApiInternal: 'http://internal-cms:3000/api',
        public: { cmsApiBase: '/api/cms' }
      }
    })

    const recordedRequests: Array<{ url: string; headers?: Record<string, string> }> = []
    const fetchMock = vi.fn().mockImplementation(async (url: string, init?: { headers?: Record<string, string> }) => {
      recordedRequests.push({ url, headers: init?.headers })
      if (url.includes('/nitf_gear_items')) {
        contextLost = true
        return {
          ok: true,
          json: async () => ({
            docs: [{ id: 56, name: 'Premium Narrow Trowel', brand: 'Fiskars', category: 'hygiene_repair', weight_grams: 110 }]
          })
        }
      }
      if (url.includes('/nitf_gear_sets')) {
        return {
          ok: true,
          json: async () => ({
            docs: [{
              id: 7,
              slug: 'bathroom-kit',
              name: 'Bathroom Kit',
              category: 'hygiene_repair',
              items: [56],
              extra_items: []
            }]
          })
        }
      }
      return { ok: true, json: async () => ({ docs: [] }) }
    })
    vi.stubGlobal('fetch', fetchMock)

    const { fetchGear, gearSets } = useNitfCms()
    await fetchGear()

    const gearSetReq = recordedRequests.find(r => r.url.includes('/nitf_gear_sets'))
    expect(gearSetReq).toBeDefined()
    expect(gearSetReq?.url).toBe('http://internal-cms:3000/api/nitf_gear_sets?depth=2&limit=100')
    expect(gearSetReq?.headers).toEqual({ 'x-field-pass-session': 'v1.ssr-token.sig' })
    expect(gearSets.value).toHaveLength(1)
    expect(gearSets.value[0].name).toBe('Bathroom Kit')
  })

  it('extracts Lexical upload image blocks with relative and absolute URLs alongside text paragraphs', () => {
    const lexicalDoc = {
      root: {
        type: 'root',
        children: [
          {
            type: 'paragraph',
            children: [{ type: 'text', text: 'First morning along the ridge.' }]
          },
          {
            type: 'upload',
            relationTo: 'nitf_media',
            value: {
              id: 101,
              url: '/api/nitf_media/file/ridge-frost.jpg',
              alt: 'Frost on the ridge',
              mimeType: 'image/jpeg',
              width: 1600,
              height: 1200
            },
            fields: {
              caption: 'Dawn frost above Langvatnet'
            }
          },
          {
            type: 'paragraph',
            children: [
              { type: 'text', text: 'Trail notes: ' },
              {
                type: 'upload',
                relationTo: 'nitf_media',
                value: {
                  id: 102,
                  url: 'https://cdn.example.com/nitf_media/camp-kettle.webp',
                  alt: 'Titanium kettle over embers',
                  mimeType: 'image/webp'
                }
              },
              { type: 'text', text: ' coffee brewed fast.' }
            ]
          },
          {
            type: 'upload',
            relationTo: 'nitf_media',
            value: {
              id: 103,
              filename: 'fallback-photo.jpg',
              alt: 'Fallback filename photo',
              mimeType: 'image/jpeg'
            }
          },
          {
            type: 'upload',
            relationTo: 'nitf_media',
            value: {
              id: 104,
              url: '/api/nitf_media/file/route-map.pdf',
              alt: 'PDF map',
              mimeType: 'application/pdf'
            }
          }
        ]
      }
    }

    const blocks = extractRichTextBlocks(lexicalDoc, 'Fallback excerpt')
    expect(blocks).toEqual([
      'First morning along the ridge.',
      {
        type: 'image',
        url: '/api/cms/nitf_media/file/ridge-frost.jpg',
        alt: 'Frost on the ridge',
        caption: 'Dawn frost above Langvatnet',
        width: 1600,
        height: 1200
      },
      'Trail notes:',
      {
        type: 'image',
        url: 'https://cdn.example.com/nitf_media/camp-kettle.webp',
        alt: 'Titanium kettle over embers'
      },
      'coffee brewed fast.',
      {
        type: 'image',
        url: '/api/cms/nitf_media/file/fallback-photo.jpg',
        alt: 'Fallback filename photo'
      }
    ])

    // extractRichTextParagraphs remains backwards-compatible and returns text-only strings
    expect(extractRichTextParagraphs(lexicalDoc, 'Fallback excerpt')).toEqual([
      'First morning along the ridge.',
      'Trail notes:',
      'coffee brewed fast.'
    ])

    // transformCmsDispatch preserves image blocks in dispatch.content
    const dispatch = transformCmsDispatch({
      id: 42,
      slug: 'ridge-frost-log',
      title: 'Ridge Frost Log',
      excerpt: 'Fallback excerpt',
      content: lexicalDoc
    })
    expect(dispatch.content).toEqual(blocks)
  })

  it('extractRichTextBlocks parses inline Lexical location_update blocks into ContentLocationUpdateBlock', async () => {
    const { extractRichTextBlocks, transformCmsDispatch } = await import('../../composables/useNitfCms')

    const lexicalDoc = {
      root: {
        children: [
          { type: 'paragraph', children: [{ text: 'Reached the lean-to at 17:00.' }] },
          {
            type: 'block',
            fields: {
              blockType: 'location_update',
              location: {
                id: 7,
                slug: 'kintulammi-laavu',
                name: 'Kintulammi Lean-to',
                category: 'lean_to',
                latitude: 61.64,
                longitude: 24.02,
                amenities: []
              },
              condition_note: 'Roof dry; birch logs stacked under eaves.',
              date: '2026-11-02'
            }
          },
          {
            type: 'block',
            fields: {
              blockType: 'location_update',
              location: null,
              condition_note: 'Missing location should be skipped.'
            }
          }
        ]
      }
    }

    const blocks = extractRichTextBlocks(lexicalDoc)
    expect(blocks).toHaveLength(2)
    expect(blocks[0]).toBe('Reached the lean-to at 17:00.')
    expect(blocks[1]).toEqual({
      type: 'location_update',
      location: expect.objectContaining({
        id: 'kintulammi-laavu',
        slug: 'kintulammi-laavu',
        name: 'Kintulammi Lean-to'
      }),
      conditionNote: 'Roof dry; birch logs stacked under eaves.',
      date: '2026-11-02'
    })

    const dispatch = transformCmsDispatch({
      id: 43,
      slug: 'november-check',
      title: 'November Check',
      content: lexicalDoc
    })
    expect(dispatch.content).toEqual(blocks)
  })

  it('extractRichTextBlocks parses Lexical and pre-structured html blocks', async () => {
    const { extractRichTextBlocks } = await import('../../composables/useNitfCms')
    const iframe = '<iframe src="https://retkihub.app/embed/spot/x" height="152"></iframe>'

    const lexical = {
      root: {
        children: [
          { type: 'paragraph', children: [{ text: 'Before.' }] },
          { type: 'block', fields: { blockType: 'html', html: `  ${iframe}\n` } },
          { type: 'block', fields: { blockType: 'html', html: '   ' } }
        ]
      }
    }

    expect(extractRichTextBlocks(lexical)).toEqual(['Before.', { type: 'html', html: iframe }])
    expect(extractRichTextBlocks([{ type: 'html', html: iframe }])).toEqual([{ type: 'html', html: iframe }])
  })
})
