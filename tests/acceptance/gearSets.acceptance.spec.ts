import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { useNitfCms } from '../../composables/useNitfCms'
import {
  filterLockerCategories,
  computeLockerSummary,
  getCategoryUnderlyingItemCount,
  findParentSetForGearItem,
  getSetBadgeLabel,
  getSetSectionLabel,
  formatLoadoutManifestMarkdown
} from '../../utils/gearLedger'

/**
 * Black-box acceptance suite verifying the full Payload CMS REST API JSON ->
 * useNitfCms transformers -> Equipment Locker & Field Loadouts view models ->
 * gearLedger UI helpers pipeline against ORIGINAL_REQUEST.md and SPEC.md.
 */
describe('Acceptance: Gear Sets End-to-End CMS-to-UI Pipeline', () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  function buildRealisticCmsResponses() {
    const potDoc = {
      id: 101,
      name: 'Toaks Titanium 750ml Pot',
      brand: 'Toaks',
      category: 'cook',
      weight_grams: 110,
      spec_note: '750ml Titanium • Bail Handle',
      notes: 'Nests 110g fuel canister cleanly.'
    }
    const burnerDoc = {
      id: 102,
      name: 'Soto WindMaster Gas Burner',
      brand: 'Soto',
      category: 'cook',
      weight_grams: 80,
      spec_note: 'Micro-regulator 4-Flex',
      notes: 'Steady boil in ridge gusts.'
    }
    const standDoc = {
      id: 103,
      name: 'Primus Folding Gas Stand',
      brand: 'Primus',
      category: 'cook',
      weight_grams: 40,
      spec_note: 'Tri-leg Canister Stabilizer',
      notes: 'Essential on uneven granite shelves.'
    }
    const tentDoc = {
      id: 104,
      name: 'Akto 1P Tent',
      brand: 'Hilleberg',
      category: 'shelter',
      weight_grams: 1700,
      spec_note: 'Kerlon 1200 • 4-Season Solo Tunnel',
      notes: 'Standalone shelter.'
    }
    const filterDoc = {
      id: 105,
      name: 'Katadyn BeFree 1.0L',
      brand: 'Katadyn',
      category: 'water',
      weight_grams: 63,
      spec_note: '0.1 Micron Hollow Fiber',
      notes: 'Tarn and brook water filtration.'
    }
    const mugDoc = {
      id: 106,
      name: 'Titanium Mug 450ml',
      brand: 'Snow Peak',
      category: 'cook',
      weight_grams: 70,
      spec_note: 'Single-wall Titanium',
      notes: 'Cross-category hydration + brew cup.'
    }

    const cookingSetDoc = {
      id: 101, // Intentionally collides with potDoc.id (101) to assert 'set-' prefix isolation
      name: 'Cooking Set',
      slug: 'cooking-set',
      category: 'cook',
      spec_note: 'Pot, Gas Burner & Gas Stand',
      description: 'Complete backcountry stove & titanium pot system.',
      items: [potDoc, burnerDoc, standDoc]
    }

    const brewAndHydrateSetDoc = {
      id: 102,
      name: 'Trail Hydration & Brew Kit',
      slug: 'trail-hydration-brew',
      category: 'water',
      spec_note: 'Filter + Mug Combo',
      description: 'Cross-category water treatment and hot brew pair.',
      items: [filterDoc, mugDoc]
    }

    const gearReviewsDocs = [
      {
        id: 201,
        slug: 'soto-windmaster-field-report',
        title: 'Soto WindMaster in Sub-Zero Ridge Wind',
        gear_item: burnerDoc,
        topic: 'thermal',
        published_at: '2026-10-15T08:00:00.000Z',
        duration_tested: '35 Nights',
        summary: 'Consistent micro-regulated flame.',
        verdict: 'Top alpine canister burner.',
        key_takeaways: [
          { takeaway: 'Concave burner head blocks crosswinds.' },
          { takeaway: '4-Flex pot support locks pot securely.' },
          { takeaway: 'Lightweight 80g assembly.' }
        ]
      }
    ]

    const loadoutsDocs = [
      {
        id: 301,
        slug: 'autumn-taiga-solo',
        title: 'Autumn Taiga Solo',
        season: 'autumn',
        temp_range: '-2°C to 8°C',
        description: 'Full cooking set carried via gear_sets plus standalone tent & deleted set ref',
        items: [
          { item: tentDoc, status: 'packed' },
          // Override burner status to 'essential' to create mixed status within Cooking Set
          { item: burnerDoc, status: 'essential', custom_note: 'Keep in outer lid pocket' }
        ],
        gear_sets: [
          { gear_set: cookingSetDoc, status: 'packed' },
          // Deleted / null gear_set reference (simulating ON DELETE set null) must not crash or emit broken row
          { gear_set: null, status: 'packed' },
          { gear_set: 99999, status: 'packed' }
        ]
      },
      {
        id: 302,
        slug: 'fastpack-partial-cook',
        title: 'Fastpack Ridge Overnight',
        season: 'summer',
        temp_range: '8°C to 20°C',
        description: 'Implicit partial Cooking Set (2 of 3 items) + standalone tent',
        items: [
          { item: tentDoc, status: 'packed' },
          { item: potDoc, status: 'packed' },
          { item: burnerDoc, status: 'worn', custom_note: 'Stowed in hipbelt' }
        ],
        gear_sets: []
      }
    ]

    return {
      '/nitf_gear_items': { docs: [potDoc, burnerDoc, standDoc, tentDoc, filterDoc, mugDoc] },
      '/nitf_gear_sets': { docs: [cookingSetDoc, brewAndHydrateSetDoc] },
      '/nitf_gear_reviews': { docs: gearReviewsDocs },
      '/nitf_loadouts': { docs: loadoutsDocs },
      '/nitf_dispatches': { docs: [] }
    }
  }

  function stubCmsFetch(payloads: Record<string, any>) {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      for (const [pathFragment, body] of Object.entries(payloads)) {
        if (url.includes(pathFragment)) {
          return { ok: true, status: 200, json: async () => body }
        }
      }
      return { ok: true, status: 200, json: async () => ({ docs: [] }) }
    })
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }

  it('separates gear kits into lockerGearSets while keeping all items in categories and grouping sets in Field Loadouts', async () => {
    stubCmsFetch(buildRealisticCmsResponses())

    const { gearItems, gearSets, gearCategories, lockerGearSets, loadoutKits, error, fetchGear } = useNitfCms()
    await fetchGear()

    expect(error.value).toBeNull()
    expect(gearItems.value).toHaveLength(6)
    expect(gearSets.value).toHaveLength(2)

    // --- 1. EQUIPMENT LOCKER: DEDICATED GEAR KITS + ALL ITEMS PER CATEGORY ---
    expect(lockerGearSets.value).toHaveLength(2)
    const lockerCookSet = lockerGearSets.value.find(s => s.id === 'set-101')!
    expect(lockerCookSet).toBeDefined()
    expect(lockerCookSet.isSet).toBe(true)
    expect(lockerCookSet.name).toBe('Cooking Set')
    expect(lockerCookSet.weightGrams).toBe(230) // 110 + 80 + 40
    expect(lockerCookSet.members?.map(m => m.name)).toEqual([
      'Toaks Titanium 750ml Pot',
      'Soto WindMaster Gas Burner',
      'Primus Folding Gas Stand'
    ])
    expect(getSetBadgeLabel(lockerCookSet)).toBe('SET • 3 ITEMS')
    expect(getSetSectionLabel(lockerCookSet)).toBe('SET CONTENTS (3 ITEMS)')
    expect(lockerCookSet.insightIds).toEqual([])
    expect(lockerCookSet.members![1].insightIds).toEqual(['soto-windmaster-field-report'])

    const lockerBrewSet = lockerGearSets.value.find(s => s.id === 'set-102')!
    expect(lockerBrewSet).toBeDefined()
    expect(lockerBrewSet.members?.map(m => m.id)).toEqual(['105', '106'])

    // Every individual item appears in its own category regardless of kit membership
    const cookCat = gearCategories.value.find(c => c.name === 'COOK')
    expect(cookCat?.items.map(i => i.id)).toEqual(['101', '102', '103', '106'])
    expect(getCategoryUnderlyingItemCount(cookCat!.items)).toBe(4)

    const shelterCat = gearCategories.value.find(c => c.name === 'SHELTER')
    expect(shelterCat?.items.map(i => i.id)).toEqual(['104'])
    expect(shelterCat!.items[0].name).toBe('Akto 1P Tent')

    const waterCat = gearCategories.value.find(c => c.name === 'WATER')
    expect(waterCat?.items.map(i => i.id)).toEqual(['105'])

    // Zero double-counting in Locker summary: 110+80+40+1700+63+70 = 2063g = 2.06 KG, 6 items
    expect(computeLockerSummary(gearCategories.value)).toEqual({
      itemCount: 6,
      totalWeightKg: '2.06'
    })

    // --- 2. FIELD LOADOUTS (FULL SET + MIXED STATUS + DELETED SET REF) ---
    const autumnKit = loadoutKits.value.find(k => k.slug === 'autumn-taiga-solo')!
    expect(autumnKit).toBeDefined()
    // Carried items: Tent (1700, packed) + Pot (110, packed) + Burner (80, essential) + Stand (40, packed) = 4 items, 1.93 kg
    expect(autumnKit.totalItemsCount).toBe(4)
    expect(autumnKit.baseWeightKg).toBe(1.93)

    const autumnCookCat = autumnKit.categories.find(c => c.name === 'COOK')!
    expect(autumnCookCat.items).toHaveLength(1)
    const autumnCookSet = autumnCookCat.items[0]
    expect(autumnCookSet.id).toBe('set-101')
    expect(autumnCookSet.isSet).toBe(true)
    expect(autumnCookSet.members).toHaveLength(3)
    expect(autumnCookSet.hasMixedStatus).toBe(true)
    expect(autumnCookSet.status).toBe('PACKED')
    expect(autumnCookSet.members![1].status).toBe('ESSENTIAL')
    expect(autumnCookSet.members![1].note).toBe('Keep in outer lid pocket')

    // Markdown export preserves set hierarchy & indented member rows
    const md = formatLoadoutManifestMarkdown(autumnKit)
    expect(md).toContain('- [PACKED] Cooking Set (230g • 3 items)')
    expect(md).toContain('  - Toaks Titanium 750ml Pot (110g)')
    expect(md).toContain('  - Soto WindMaster Gas Burner (80g)')
    expect(md).toContain('  - Primus Folding Gas Stand (40g)')

    // --- 3. FIELD LOADOUTS (PARTIAL IMPLICIT SET) ---
    const partialKit = loadoutKits.value.find(k => k.slug === 'fastpack-partial-cook')!
    expect(partialKit).toBeDefined()
    // Carried items: Tent (1700, packed) + Pot (110, packed) + Burner (80, worn) = 3 items
    // Base weight (packed + essential only): 1700 + 110 = 1810g = 1.81 kg
    expect(partialKit.totalItemsCount).toBe(3)
    expect(partialKit.baseWeightKg).toBe(1.81)

    const partialCookSet = partialKit.categories.find(c => c.name === 'COOK')!.items[0]
    expect(partialCookSet.id).toBe('set-101')
    expect(partialCookSet.isSet).toBe(true)
    expect(partialCookSet.members).toHaveLength(2)
    expect(partialCookSet.totalSetItemsCount).toBe(3)
    expect(partialCookSet.weightGrams).toBe(190) // 110 + 80 carried only, NOT 230
    expect(partialCookSet.hasMixedStatus).toBe(true)
    expect(getSetBadgeLabel(partialCookSet)).toBe('SET • 2/3 ITEMS')
    expect(getSetSectionLabel(partialCookSet)).toBe('PACKED FROM SET (2 OF 3)')
  })

  it('supports cross-category filtering, search across nested members, and deep-link parent set resolution', async () => {
    stubCmsFetch(buildRealisticCmsResponses())

    const { gearCategories, lockerGearSets, fetchGear } = useNitfCms()
    await fetchGear()

    const kitsSection = [{ name: 'GEAR KITS', items: lockerGearSets.value }]

    // Filtering Equipment Locker by 'COOK' returns all 4 cook items directly, and filtering Gear Kits surfaces both sets containing COOK members
    const cookFiltered = filterLockerCategories(gearCategories.value, 'COOK', '')
    expect(cookFiltered.map(c => c.name)).toEqual(['COOK'])
    expect(cookFiltered[0].items.map(i => i.id)).toEqual(['101', '102', '103', '106'])

    const cookKitsFiltered = filterLockerCategories(kitsSection, 'COOK', '')
    expect(cookKitsFiltered[0].items.map(i => i.id)).toEqual(['set-101', 'set-102'])

    // Searching by brand/name ('WindMaster') matches both the item directly and Cooking Set in Gear Kits
    const searchWindmaster = filterLockerCategories(gearCategories.value, 'ALL', 'WindMaster')
    expect(searchWindmaster).toHaveLength(1)
    expect(searchWindmaster[0].items[0].id).toBe('102')

    const searchKitsWindmaster = filterLockerCategories(kitsSection, 'ALL', 'WindMaster')
    expect(searchKitsWindmaster[0].items[0].id).toBe('set-101')

    // Filtering by 'PACKED' finds Autumn Taiga Solo items (Tent + Pot/Burner/Stand) and excludes unpacked items/kits
    const packedFiltered = filterLockerCategories(gearCategories.value, 'PACKED', '')
    expect(packedFiltered.map(c => c.name)).toEqual(['SHELTER', 'COOK'])
    expect(packedFiltered[0].items[0].id).toBe('104')
    expect(packedFiltered[1].items.map(i => i.id)).toEqual(['101', '102', '103'])

    const packedKitsFiltered = filterLockerCategories(kitsSection, 'PACKED', '')
    expect(packedKitsFiltered[0].items.map(i => i.id)).toEqual(['set-101'])

    // Parent set resolution works against lockerGearSets
    const parentSet = findParentSetForGearItem(kitsSection, '102')
    expect(parentSet).not.toBeNull()
    expect(parentSet!.id).toBe('set-101')
    expect(findParentSetForGearItem(kitsSection, '104')).toBeNull()
  })
})
