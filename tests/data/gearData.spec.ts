import { describe, it, expect } from 'vitest'
import {
  mockLoadoutKits,
  mockGearInsights,
  mockGearItems,
  mockGearReviews,
  mockLoadouts
} from '../../data/mockGearData'
import {
  convertGearItemsToCategories,
  convertGearSetsToCategoryItems,
  convertLoadoutToKit,
  getMatchingLoadoutsForItem,
  sortLoadoutCategories,
  type GearItem,
  type GearSet,
  type GearReview,
  type Loadout
} from '../../utils/gearKitTransformers'

describe('Gear Ledger Data Specifications', () => {
  it('validates seasonal loadout kits structure', () => {
    expect(mockLoadoutKits.length).toBe(5)

    const seasons = mockLoadoutKits.map(k => k.season)
    expect(seasons).toEqual(['AUTUMN', 'WINTER', 'SPRING', 'SUMMER', 'AUTUMN'])

    for (const kit of mockLoadoutKits) {
      expect(kit.title).toBeDefined()
      expect(kit.baseWeightKg).toBeGreaterThan(0)
      expect(kit.categories.length).toBeGreaterThanOrEqual(2)

      for (const category of kit.categories) {
        expect(category.items.length).toBeGreaterThan(0)
        for (const item of category.items) {
          expect(item.name).toBeTruthy()
          expect(item.weightGrams).toBeGreaterThan(0)
          expect(item.spec).toBeTruthy()
          expect(['PACKED', 'ESSENTIAL', 'READY', 'WORN']).toContain(item.status)
        }
      }
    }
  })

  it('validates gear insights data structure and categories', () => {
    expect(mockGearInsights.length).toBeGreaterThanOrEqual(6)

    for (const insight of mockGearInsights) {
      expect(insight.id).toBeTruthy()
      expect(insight.title).toBeTruthy()
      expect(insight.tag).toBeTruthy()
      expect(insight.image).toBeTruthy()
      expect(insight.summary).toBeTruthy()
      expect(insight.equipmentTested).toBeTruthy()
      expect(insight.duration).toBeTruthy()
      expect(insight.date).toBeTruthy()
      expect(insight.readTime).toBeTruthy()
      expect(insight.observations.length).toBeGreaterThanOrEqual(3)
      expect(insight.verdict).toBeTruthy()
      expect(insight.telemetry.length).toBeGreaterThanOrEqual(3)
    }

    const categories = new Set(mockGearInsights.map(i => i.category))
    expect(categories.has('DURABILITY')).toBe(true)
    expect(categories.has('THERMAL')).toBe(true)
    expect(categories.has('MAINTENANCE')).toBe(true)
    expect(categories.has('PHILOSOPHY')).toBe(true)
  })

  it('verifies discrete season selector stops mapping', () => {
    const seasonStops = ['SPRING', 'SUMMER', 'AUTUMN', 'WINTER'] as const
    for (const stop of seasonStops) {
      const kit = mockLoadoutKits.find(k => k.id === stop || k.season === stop)
      expect(kit).toBeDefined()
      expect(kit?.label || kit?.title).toBeTruthy()
    }

    // Verify discrete station snapping (0 to 3) without continuous progressive fill
    const testRatios = [0.05, 0.24, 0.26, 0.49, 0.51, 0.74, 0.76, 0.99]
    const expectedIndices = [0, 0, 1, 1, 2, 2, 3, 3]
    testRatios.forEach((ratio, i) => {
      const index = Math.min(3, Math.floor(ratio * 4))
      expect(index).toBe(expectedIndices[i])
    })
  })

  it('validates normalized core gear models (mockGearItems, mockGearReviews, mockLoadouts)', () => {
    // 1. Master Gear Items Catalog
    expect(mockGearItems.length).toBeGreaterThanOrEqual(10)
    for (const item of mockGearItems) {
      expect(item.id).toBeTruthy()
      expect(item.name).toBeTruthy()
      expect(item.brand).toBeTruthy()
      expect(item.weightGrams).toBeGreaterThan(0)
      expect(item.category).toBeTruthy()
    }

    // 2. Simplified Gear Reviews (linking to gear items)
    expect(mockGearReviews.length).toBeGreaterThanOrEqual(6)
    for (const review of mockGearReviews) {
      expect(review.id).toBeTruthy()
      expect(review.title).toBeTruthy()
      expect(review.gearItem).toBeDefined()
      expect(review.keyTakeaways.length).toBeGreaterThanOrEqual(3)
      expect(review.verdict).toBeTruthy()
    }

    // 3. Loadouts (clean without terrain, computing weights dynamically)
    expect(mockLoadouts.length).toBe(5)
    for (const loadout of mockLoadouts) {
      expect(loadout.id).toBeTruthy()
      expect(loadout.title).toBeTruthy()
      expect(loadout.season).toBeTruthy()
      expect(loadout.items.length).toBeGreaterThan(0)
      for (const entry of loadout.items) {
        expect(entry.item).toBeDefined()
        expect(['packed', 'essential', 'worn', 'consumable']).toContain(entry.status)
      }
    }
  })
})

describe('Gear Sets Grouping & Deduplication Transformers', () => {
  const pot: GearItem = {
    id: '1',
    name: 'Toaks 750ml Pot',
    brand: 'Toaks',
    category: 'cook',
    weightGrams: 110,
    specNote: '750ml Titanium'
  }
  const burner: GearItem = {
    id: '2',
    name: 'Soto WindMaster Burner',
    brand: 'Soto',
    category: 'cook',
    weightGrams: 80,
    specNote: 'Micro-regulator'
  }
  const stand: GearItem = {
    id: '3',
    name: 'Primus Gas Stand',
    brand: 'Primus',
    category: 'cook',
    weightGrams: 40
  }
  const filter: GearItem = {
    id: '4',
    name: 'Katadyn BeFree',
    brand: 'Katadyn',
    category: 'water',
    weightGrams: 63
  }
  const tent: GearItem = {
    id: '5',
    name: 'Akto 1P',
    brand: 'Hilleberg',
    category: 'shelter',
    weightGrams: 1700
  }

  const cookingSet: GearSet = {
    id: '1', // Intentional numeric/string collision with pot.id ('1')
    slug: 'cooking-set',
    name: 'Cooking Set',
    category: 'cook',
    specNote: 'Complete backcountry boiling kit',
    description: 'Nested titanium pot with stove and stabilizer.',
    items: [pot, pot, burner, stand] // Intentional duplicate pot reference
  }

  const potReview: GearReview = {
    id: 'rev-pot',
    slug: 'toaks-pot-review',
    title: 'Toaks Titanium Longevity',
    gearItem: pot,
    topic: 'durability',
    publishedAt: '2026-10-01',
    durationTested: '20 nights',
    summary: 'Light and tough',
    verdict: 'Essential',
    keyTakeaways: ['No warping', 'Nests canister', 'Light']
  }

  it('builds gear kit rows with set- prefix while keeping all individual items visible in their categories', () => {
    const loadoutViaSet: Loadout = {
      id: 'autumn',
      slug: 'autumn',
      title: 'Autumn Solo',
      season: 'autumn',
      tempRange: '0°C',
      items: [{ item: tent, status: 'packed' }],
      gearSets: [{ gearSet: cookingSet, status: 'packed' }]
    }

    const emptySet: GearSet = {
      id: '99',
      slug: 'empty-set',
      name: 'Empty Set',
      category: 'pack',
      items: ['non-existent-id']
    }

    const kitRows = convertGearSetsToCategoryItems(
      [cookingSet, emptySet],
      [tent, pot, burner, stand, filter],
      [potReview],
      [loadoutViaSet]
    )

    // Empty set must be omitted
    expect(kitRows).toHaveLength(1)

    const setRow = kitRows[0]
    expect(setRow.id).toBe('set-1') // Mandatory 'set-' prefix prevents collision with item id '1'
    expect(setRow.isSet).toBe(true)
    expect(setRow.setId).toBe('1')
    expect(setRow.setSlug).toBe('cooking-set')
    expect(setRow.weightGrams).toBe(230) // 110 + 80 + 40 (duplicate pot deduplicated)
    expect(setRow.weight).toBe('230g')
    expect(setRow.totalSetItemsCount).toBe(3)
    expect(setRow.insightIds).toEqual([])
    expect(setRow.insightId).toBeUndefined()
    expect(setRow.status).toBe('PACKED')
    expect(setRow.loadouts).toHaveLength(1)
    expect(setRow.loadouts![0].slug).toBe('autumn')

    expect(setRow.members).toHaveLength(3)
    expect(setRow.members!.map(m => m.id)).toEqual(['1', '2', '3'])
    expect(setRow.members![0].insightId).toBe('rev-pot')
    expect(setRow.members![0].insightIds).toEqual(['rev-pot'])
    expect(setRow.members![0].loadouts).toHaveLength(1)
    expect(setRow.members![0].status).toBe('PACKED')

    // All individual items remain visible in their categories even when part of a gear kit
    const categories = convertGearItemsToCategories(
      [tent, pot, burner, stand, filter],
      [potReview],
      [loadoutViaSet],
      [cookingSet, emptySet]
    )
    const cookCat = categories.find(c => c.name === 'COOK')
    expect(cookCat?.items.map(i => i.id)).toEqual(['1', '2', '3'])
    expect(cookCat?.items[0].status).toBe('PACKED')
    expect(cookCat?.items[0].loadouts).toHaveLength(1)
    expect(cookCat?.items[0].gearSets).toEqual([{ id: '1', slug: 'cooking-set', name: 'Cooking Set' }])

    const waterCat = categories.find(c => c.name === 'WATER')
    expect(waterCat?.items.map(i => i.id)).toEqual(['4'])
    expect(waterCat?.items[0].gearSets).toEqual([])

    // getMatchingLoadoutsForItem detects gearSets membership
    const burnerLoadouts = getMatchingLoadoutsForItem(burner, [loadoutViaSet], [cookingSet])
    expect(burnerLoadouts).toHaveLength(1)
    expect(burnerLoadouts[0].slug).toBe('autumn')
  })

  it('keeps cross-category set members visible in their own categories while listing the kit separately', () => {
    const crossCatSet: GearSet = {
      id: 'hydrate-cook',
      slug: 'hydrate-cook',
      name: 'Boil & Filter Kit',
      category: 'cook',
      items: [pot, filter] // filter has category 'water'
    }

    const categories = convertGearItemsToCategories([pot, filter], [], [], [crossCatSet])
    expect(categories.find(c => c.name === 'COOK')?.items.map(i => i.id)).toEqual(['1'])
    expect(categories.find(c => c.name === 'WATER')?.items.map(i => i.id)).toEqual(['4'])

    const kitRows = convertGearSetsToCategoryItems([crossCatSet], [pot, filter], [], [])
    expect(kitRows).toHaveLength(1)
    expect(kitRows[0].members?.map(m => m.id)).toEqual(['1', '4'])
    expect(kitRows[0].members?.[1].categoryKey).toBe('water')
  })

  it('does not implicitly group standalone loadout.items into unattached gear sets, while deduplicating explicit gearSets', () => {
    // 1. Standalone loadout.items that happen to belong to an unattached gear set must remain standalone items
    const standaloneLoadout: Loadout = {
      id: 'lean-to-loadout-summer',
      slug: 'lean-to-loadout-summer',
      title: 'Lean-To Loadout (Summer)',
      season: 'summer',
      tempRange: '10°C',
      gearSets: [],
      items: [
        { item: pot, status: 'packed', customNote: 'Check lid' },
        { item: burner, status: 'essential' }
      ]
    }

    const standaloneKit = convertLoadoutToKit(standaloneLoadout, [potReview], [], [cookingSet])
    const cookCat = standaloneKit.categories.find(c => c.name === 'COOK')
    expect(cookCat?.items).toHaveLength(2)
    expect(cookCat?.items.some(i => i.isSet)).toBe(false)
    expect(cookCat?.items.map(i => i.id)).toEqual(['1', '2'])
    expect(cookCat?.items[0].note).toBe('Check lid')
    expect(cookCat?.items[0].status).toBe('PACKED')
    expect(cookCat?.items[1].status).toBe('ESSENTIAL')
    expect(standaloneKit.totalItemsCount).toBe(2)
    expect(standaloneKit.baseWeightKg).toBe(0.19)

    // 2. Overlap between gearSets and items deduplicates item and lets items override status
    const overlapLoadout: Loadout = {
      id: 'overlap',
      slug: 'overlap',
      title: 'Overlap Kit',
      season: 'autumn',
      tempRange: '2°C',
      gearSets: [
        { gearSet: 'cooking-set', status: 'packed' },
        { gearSet: null as any, status: 'packed' }
      ],
      items: [
        { item: pot, status: 'worn', customNote: 'Carried in pocket' }
      ]
    }
    const overlapKit = convertLoadoutToKit(overlapLoadout, [], [], [cookingSet])
    expect(overlapKit.totalItemsCount).toBe(3) // 3 unique items, not 4
    expect(overlapKit.baseWeightKg).toBe(0.12) // burner 80 + stand 40 (pot is worn)
    const overlapSet = overlapKit.categories.find(c => c.name === 'COOK')!.items[0]
    expect(overlapSet.members).toHaveLength(3)
    expect(overlapSet.hasMixedStatus).toBe(true)
    expect(overlapSet.members![0].status).toBe('WORN')
    expect(overlapSet.members![0].note).toBe('Carried in pocket')
  })

  it('deduplicates shared items across explicitly attached sets without duplicating items', () => {
    const setAlpha: GearSet = {
      id: 'alpha',
      slug: 'alpha-kit',
      name: 'Alpha Kit',
      category: 'cook',
      items: [pot, burner]
    }
    const setBeta: GearSet = {
      id: 'beta',
      slug: 'beta-kit',
      name: 'Beta Kit',
      category: 'cook',
      items: [pot, stand, filter]
    }

    // Both sets explicitly attached: pot belongs to the first set (setAlpha) only, never duplicated
    const kit = convertLoadoutToKit(
      {
        id: 'multi',
        slug: 'multi',
        title: 'Multi',
        season: 'spring',
        tempRange: '5°C',
        gearSets: [
          { gearSet: setAlpha, status: 'packed' },
          { gearSet: setBeta, status: 'packed' }
        ],
        items: []
      },
      [],
      [],
      [setAlpha, setBeta]
    )

    const cookItems = kit.categories.find(c => c.name === 'COOK')!.items
    expect(cookItems).toHaveLength(2)
    expect(cookItems[0].setId).toBe('alpha')
    expect(cookItems[0].members?.map(m => m.id)).toEqual(['1', '2'])
    expect(cookItems[1].setId).toBe('beta')
    expect(cookItems[1].members?.map(m => m.id)).toEqual(['3', '4'])
    expect(kit.totalItemsCount).toBe(4)

    // Without explicit gearSets, items remain standalone even when they belong to multiple sets
    const standaloneKit = convertLoadoutToKit(
      {
        id: 'standalone',
        slug: 'standalone',
        title: 'Standalone',
        season: 'spring',
        tempRange: '5°C',
        items: [{ item: pot, status: 'packed' }]
      },
      [],
      [],
      [setBeta, setAlpha]
    )
    const standaloneCookItems = standaloneKit.categories.find(c => c.name === 'COOK')!.items
    expect(standaloneCookItems).toHaveLength(1)
    expect(standaloneCookItems[0].isSet).toBeUndefined()
    expect(standaloneCookItems[0].id).toBe('1')
  })

  it('includes extraItems inside gear sets (mixed and extra-only sets) in Locker and Field Loadouts', () => {
    const pot: GearItem = { id: 'p1', name: 'Titanium Pot', brand: 'Toaks', category: 'cook', weightGrams: 100 }
    const cookSetWithLighter: GearSet = {
      id: 'cook-extra',
      slug: 'cook-extra',
      name: 'Cooking Set',
      category: 'cook',
      items: [pot],
      extraItems: [
        { id: 'l1', name: 'BIC Mini Lighter', weightGrams: 11, note: 'Backup fire' }
      ]
    }
    const utilityKitOnlyExtras: GearSet = {
      id: 'util-kit',
      slug: 'util-kit',
      name: 'Utility Cable Kit',
      category: 'electronics',
      items: [],
      extraItems: [
        { id: 'c1', name: 'USB-C Cable', weightGrams: 18, note: 'Headlamp charging' },
        { id: 'c2', name: 'USB-A Cable' }
      ]
    }

    const kitRows = convertGearSetsToCategoryItems([cookSetWithLighter, utilityKitOnlyExtras], [pot], [], [])
    const cookRow = kitRows.find(r => r.setId === 'cook-extra')!
    expect(cookRow.isSet).toBe(true)
    expect(cookRow.weightGrams).toBe(111)
    expect(cookRow.members?.map(m => m.name)).toEqual(['Titanium Pot', 'BIC Mini Lighter'])
    expect(cookRow.members?.[1].isExtraItem).toBe(true)
    expect(cookRow.members?.[1].spec).toBe('')
    expect(cookRow.members?.[1].weight).toBe('11g')

    const elecRow = kitRows.find(r => r.setId === 'util-kit')!
    expect(elecRow.isSet).toBe(true)
    expect(elecRow.name).toBe('Utility Cable Kit')
    expect(elecRow.weightGrams).toBe(18)
    expect(elecRow.members?.map(m => m.name)).toEqual(['USB-C Cable', 'USB-A Cable'])
    expect(elecRow.members?.[1].weight).toBe('—')

    const kit = convertLoadoutToKit(
      {
        id: 'ld-extra',
        slug: 'ld-extra',
        title: 'Extra Test Loadout',
        season: 'autumn',
        tempRange: '0°C',
        gearSets: [
          { gearSet: cookSetWithLighter, status: 'packed' },
          { gearSet: utilityKitOnlyExtras, status: 'essential' }
        ],
        items: []
      },
      [],
      [],
      [cookSetWithLighter, utilityKitOnlyExtras]
    )

    const kitCook = kit.categories.find(c => c.name === 'COOK')!.items[0]
    expect(kitCook.weightGrams).toBe(111)
    expect(kitCook.members?.some(m => m.name === 'BIC Mini Lighter' && m.isExtraItem)).toBe(true)

    const kitElec = kit.categories.find(c => c.name === 'ELECTRONICS')!.items[0]
    expect(kitElec.name).toBe('Utility Cable Kit')
    expect(kitElec.status).toBe('ESSENTIAL')
    expect(kitElec.members?.map(m => m.name)).toEqual(['USB-C Cable', 'USB-A Cable'])
    expect(kit.totalItemsCount).toBe(4)
    expect(kit.baseWeightKg).toBe(0.13)
  })

  it('keeps core hammock + tarp fixed while swapping underquilt vs summer foam pad by loadout season', () => {
    const hammock: GearItem = { id: 'hammock', name: 'Blackbird Hammock', brand: 'Warbonnet', category: 'shelter', weightGrams: 620 }
    const tarp: GearItem = { id: 'tarp', name: 'SuperLight Tarp', brand: 'DD', category: 'shelter', weightGrams: 460 }
    const underquilt: GearItem = { id: 'underquilt', name: 'Revolt Underquilt', brand: 'EE', category: 'sleep', weightGrams: 540 }
    const foamPad: GearItem = { id: 'foam-pad', name: 'Z Lite Foam Pad', brand: 'Therm-a-Rest', category: 'sleep', weightGrams: 410 }

    const hammockSet: GearSet = {
      id: 'hammock-set',
      slug: 'hammock-setup',
      name: 'Hammock Setup',
      category: 'shelter',
      items: [hammock, tarp],
      seasonalItems: [
        { seasons: ['spring', 'autumn', 'winter'], item: underquilt, note: 'Warm underside down' },
        { seasons: ['summer'], item: foamPad, note: 'Minimal summer pad' }
      ],
      extraItems: [
        { id: 'straps', name: 'Tree Straps', weightGrams: 48 },
        { id: 'bug-spray', name: 'Headnet Mesh', weightGrams: 22, seasons: ['summer'] }
      ]
    }

    const summerLoadout: Loadout = {
      id: 'summer-hang',
      slug: 'summer-hang',
      title: 'Summer Lake',
      season: 'summer',
      tempRange: '15°C',
      items: [],
      gearSets: [{ gearSet: hammockSet, status: 'packed' }]
    }

    const winterLoadout: Loadout = {
      id: 'winter-hang',
      slug: 'winter-hang',
      title: 'Winter Ridge',
      season: 'winter',
      tempRange: '-12°C',
      items: [],
      gearSets: [{ gearSet: hammockSet, status: 'packed' }]
    }

    // Gear Kits section shows all 6 unique members under Hammock Setup with seasonal metadata
    const kitRows = convertGearSetsToCategoryItems(
      [hammockSet],
      [hammock, tarp, underquilt, foamPad],
      [],
      [summerLoadout, winterLoadout]
    )
    expect(kitRows).toHaveLength(1)
    const lockerRow = kitRows[0]
    expect(lockerRow.isSet).toBe(true)
    expect(lockerRow.hasSeasonalItems).toBe(true)
    expect(lockerRow.members?.map(m => m.name)).toEqual([
      'Blackbird Hammock',
      'SuperLight Tarp',
      'Revolt Underquilt',
      'Z Lite Foam Pad',
      'Tree Straps',
      'Headnet Mesh'
    ])
    expect(lockerRow.members?.find(m => m.id === 'underquilt')?.seasons).toEqual(['spring', 'autumn', 'winter'])
    expect(lockerRow.members?.find(m => m.id === 'foam-pad')?.seasons).toEqual(['summer'])

    // Regular Locker categories still show both SHELTER and SLEEP items
    const lockerCats = convertGearItemsToCategories(
      [hammock, tarp, underquilt, foamPad],
      [],
      [summerLoadout, winterLoadout],
      [hammockSet]
    )
    expect(lockerCats.map(c => c.name)).toEqual(['SLEEP', 'SHELTER'])

    // getMatchingLoadoutsForItem scopes to matching seasonal loadouts only
    expect(getMatchingLoadoutsForItem(foamPad, [summerLoadout, winterLoadout], [hammockSet]).map(l => l.slug)).toEqual(['summer-hang'])
    expect(getMatchingLoadoutsForItem(underquilt, [summerLoadout, winterLoadout], [hammockSet]).map(l => l.slug)).toEqual(['winter-hang'])

    // Field Loadouts dynamically select summer vs winter seasonal variants
    const summerKit = convertLoadoutToKit(summerLoadout, [], [], [hammockSet])
    const summerSetRow = summerKit.categories[0].items[0]
    expect(summerSetRow.members?.map(m => m.name)).toEqual(['Blackbird Hammock', 'SuperLight Tarp', 'Z Lite Foam Pad', 'Tree Straps', 'Headnet Mesh'])
    expect(summerSetRow.weightGrams).toBe(620 + 460 + 410 + 48 + 22)

    const winterKit = convertLoadoutToKit(winterLoadout, [], [], [hammockSet])
    const winterSetRow = winterKit.categories[0].items[0]
    expect(winterSetRow.members?.map(m => m.name)).toEqual(['Blackbird Hammock', 'SuperLight Tarp', 'Revolt Underquilt', 'Tree Straps'])
    expect(winterSetRow.weightGrams).toBe(620 + 460 + 540 + 48)
    expect(winterSetRow.activeSeasonVariant).toBe('winter')

    // Explicit seasonVariant override: chilly summer loadout choosing autumn variant packs Underquilt
    const chillySummerOverride: Loadout = {
      id: 'chilly-summer',
      slug: 'chilly-summer',
      title: 'Highland Summer Frost Hang',
      season: 'summer',
      tempRange: '3°C to 15°C',
      items: [],
      gearSets: [{ gearSet: hammockSet, seasonVariant: 'autumn', status: 'packed' }]
    }
    const overrideKit = convertLoadoutToKit(chillySummerOverride, [], [], [hammockSet])
    const overrideSetRow = overrideKit.categories[0].items[0]
    expect(overrideSetRow.activeSeasonVariant).toBe('autumn')
    expect(overrideSetRow.members?.map(m => m.name)).toEqual(['Blackbird Hammock', 'SuperLight Tarp', 'Revolt Underquilt', 'Tree Straps'])
    expect(overrideSetRow.weightGrams).toBe(620 + 460 + 540 + 48)
  })

  it('propagates normalized image URLs and specNote onto items, sets, and set members', () => {
    const imagedPot: GearItem = {
      id: 'img-pot',
      name: 'Toaks 750ml Pot',
      brand: 'Toaks',
      category: 'cook',
      weightGrams: 110,
      specNote: '750ml Titanium',
      image: '/api/nitf_media/file/toaks-pot.jpg'
    }
    const imagedTent: GearItem = {
      id: 'img-tent',
      name: 'Akto 1P',
      brand: 'Hilleberg',
      category: 'shelter',
      weightGrams: 1700,
      specNote: 'Kerlon 1200',
      image: { url: 'https://cdn.example.com/akto.jpg' }
    }
    const imagedSet: GearSet = {
      id: 'img-set',
      slug: 'imaged-cook-set',
      name: 'Imaged Cook Set',
      category: 'cook',
      specNote: 'Compact titanium boiling kit',
      image: '/api/nitf_media/file/cook-set.jpg',
      items: [imagedPot]
    }
    const loadout: Loadout = {
      id: 'img-loadout',
      slug: 'img-loadout',
      title: 'Imaged Loadout',
      season: 'autumn',
      tempRange: '0°C',
      items: [{ item: imagedTent, status: 'packed' }],
      gearSets: [{ gearSet: imagedSet, status: 'packed' }]
    }

    const lockerCats = convertGearItemsToCategories([imagedPot, imagedTent], [], [loadout], [imagedSet])
    const lockerKitRows = convertGearSetsToCategoryItems([imagedSet], [imagedPot, imagedTent], [], [loadout])
    const lockerSet = lockerKitRows[0]
    const lockerPot = lockerCats.find(c => c.name === 'COOK')!.items[0]
    const lockerTent = lockerCats.find(c => c.name === 'SHELTER')!.items[0]

    expect(lockerSet.image).toBe('/api/cms/nitf_media/file/cook-set.jpg')
    expect(lockerSet.specNote).toBe('Compact titanium boiling kit')
    expect(lockerSet.members?.[0].image).toBe('/api/cms/nitf_media/file/toaks-pot.jpg')
    expect(lockerSet.members?.[0].specNote).toBe('750ml Titanium')
    expect(lockerPot.image).toBe('/api/cms/nitf_media/file/toaks-pot.jpg')
    expect(lockerTent.image).toBe('https://cdn.example.com/akto.jpg')
    expect(lockerTent.specNote).toBe('Kerlon 1200')

    const kit = convertLoadoutToKit(loadout, [], [], [imagedSet])
    const kitSet = kit.categories.find(c => c.name === 'COOK')!.items[0]
    const kitTent = kit.categories.find(c => c.name === 'SHELTER')!.items[0]

    expect(kitSet.image).toBe('/api/cms/nitf_media/file/cook-set.jpg')
    expect(kitSet.specNote).toBe('Compact titanium boiling kit')
    expect(kitSet.members?.[0].image).toBe('/api/cms/nitf_media/file/toaks-pot.jpg')
    expect(kitTent.image).toBe('https://cdn.example.com/akto.jpg')
    expect(kitTent.specNote).toBe('Kerlon 1200')
  })

  it('orders loadout and locker categories logically: Pack -> Sleep -> Shelter -> Cook -> etc.', () => {
    const mkItem = (id: string, category: GearItem['category']): GearItem => ({
      id,
      slug: id,
      name: id,
      brand: 'Nordic',
      category,
      weightGrams: 100
    })

    const scrambledItems: GearItem[] = [
      mkItem('repair', 'hygiene_repair'),
      mkItem('elec', 'electronics'),
      mkItem('nav', 'navigation_tools'),
      mkItem('apparel', 'apparel'),
      mkItem('water', 'water'),
      mkItem('cook', 'cook'),
      mkItem('shelter', 'shelter'),
      mkItem('sleep', 'sleep'),
      mkItem('pack', 'pack')
    ]

    const expectedOrder = [
      'PACK',
      'SLEEP',
      'SHELTER',
      'COOK',
      'WATER',
      'APPAREL',
      'NAVIGATION & TOOLS',
      'ELECTRONICS',
      'FIELD REPAIR & HYGIENE'
    ]

    const lockerCats = convertGearItemsToCategories(scrambledItems)
    expect(lockerCats.map(c => c.name)).toEqual(expectedOrder)

    const kit = convertLoadoutToKit({
      id: 'order-loadout',
      slug: 'order-loadout',
      title: 'Order Loadout',
      season: 'autumn',
      tempRange: '0°C',
      items: scrambledItems.map(item => ({ item, status: 'packed' }))
    })
    expect(kit.categories.map(c => c.name)).toEqual(expectedOrder)

    const withUnknown = sortLoadoutCategories([
      { name: 'ZEBRA', items: [] },
      { name: 'COOK', items: [] },
      { name: 'MISC', items: [] },
      { name: 'PACK', items: [] }
    ])
    expect(withUnknown.map(c => c.name)).toEqual(['PACK', 'COOK', 'MISC', 'ZEBRA'])
  })

  it('propagates normalized heroImage and gallery onto LoadoutKit', () => {
    const kit = convertLoadoutToKit({
      id: 'gallery-loadout',
      slug: 'gallery-loadout',
      title: 'Gallery Loadout',
      season: 'autumn',
      tempRange: '0°C',
      heroImage: '/api/nitf_media/file/hero.jpg',
      gallery: [
        { image: '/api/nitf_media/file/camp-1.jpg', caption: 'Camp setup' },
        { image: 'https://cdn.example.com/stove.jpg' }
      ],
      items: []
    })

    expect(kit.heroImage).toBe('/api/cms/nitf_media/file/hero.jpg')
    expect(kit.gallery).toEqual([
      { url: '/api/cms/nitf_media/file/camp-1.jpg', caption: 'Camp setup' },
      { url: 'https://cdn.example.com/stove.jpg' }
    ])
  })
})

