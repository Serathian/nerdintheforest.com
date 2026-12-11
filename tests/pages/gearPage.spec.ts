import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect } from 'vitest'
import {
  convertGearItemsToCategories,
  convertLoadoutToKit,
  type GearItem,
  type GearSet,
  type GearReview,
  type Loadout
} from '../../data/mockGearData'
import {
  filterLockerCategories,
  computeLockerSummary,
  getCategoryUnderlyingItemCount,
  findParentSetForGearItem,
  getSetBadgeLabel,
  getSetSectionLabel,
  formatLoadoutManifestMarkdown
} from '../../utils/gearLedger'

const pot: GearItem = {
  id: '10',
  name: 'Toaks Titanium 750ml Pot',
  brand: 'Toaks',
  category: 'cook',
  weightGrams: 110,
  specNote: '750ml Titanium Bail Handle',
  notes: 'Nests gas canister inside.'
}

const burner: GearItem = {
  id: '11',
  name: 'Soto WindMaster Gas Burner',
  brand: 'Soto',
  category: 'cook',
  weightGrams: 80,
  specNote: 'Micro-regulator 4-Flex'
}

const stand: GearItem = {
  id: '12',
  name: 'Primus Folding Gas Stand',
  brand: 'Primus',
  category: 'cook',
  weightGrams: 40,
  specNote: 'Tri-leg Stabilizer'
}

const filter: GearItem = {
  id: '13',
  name: 'Katadyn BeFree 1.0L',
  brand: 'Katadyn',
  category: 'water',
  weightGrams: 63,
  specNote: '0.1 Micron Hollow Fiber'
}

const tent: GearItem = {
  id: '14',
  name: 'Akto 1P Tent',
  brand: 'Hilleberg',
  category: 'shelter',
  weightGrams: 1700,
  specNote: 'Kerlon 1200'
}

const cookingSet: GearSet = {
  id: '1',
  slug: 'cooking-set',
  name: 'Cooking Set',
  category: 'cook',
  specNote: 'Backcountry stove & titanium pot kit',
  description: 'Complete nested boiling system for alpine bivouacs.',
  items: [pot, burner, stand]
}

const potReview: GearReview = {
  id: 'rev-pot',
  slug: 'toaks-750-review',
  title: 'Toaks 750ml Field Durability',
  gearItem: pot,
  topic: 'durability',
  publishedAt: '2026-10-12',
  durationTested: '30 nights',
  summary: 'Zero warping on open birch fires.',
  verdict: 'Bombproof minimalist pot.',
  keyTakeaways: ['Featherweight', 'Bail handle pours cleanly', 'Soot cleans easily']
}

const autumnLoadout: Loadout = {
  id: 'autumn-solo',
  slug: 'autumn-solo',
  title: 'Autumn Taiga Solo',
  season: 'autumn',
  tempRange: '-2°C to 8°C',
  description: 'Solo gapahuk overnighter',
  items: [
    { item: tent, status: 'packed' },
    { item: filter, status: 'essential' }
  ],
  gearSets: [{ gearSet: cookingSet, status: 'packed' }]
}

describe('Gear Ledger UI Helpers (utils/gearLedger.ts)', () => {
  it('filters locker categories by ALL, PACKED, specific category, and cross-category set members', () => {
    const crossCategorySet: GearSet = {
      id: '2',
      slug: 'boil-and-purify',
      name: 'Boil & Purify System',
      category: 'cook',
      specNote: 'Stove + filter combo',
      items: [pot, filter]
    }

    const categories = convertGearItemsToCategories(
      [tent, pot, burner, stand, filter],
      [potReview],
      [autumnLoadout],
      [cookingSet]
    )

    // ALL returns all categories untouched
    expect(filterLockerCategories(categories, 'ALL', '')).toHaveLength(3)

    // PACKED matches sets/items carried in loadouts; omit unpacked items
    const unpackedTent: GearItem = {
      id: '15',
      name: 'Summer Tarp',
      brand: 'Rab',
      category: 'shelter',
      weightGrams: 350
    }
    const mixedCategories = convertGearItemsToCategories(
      [tent, unpackedTent, pot, burner, stand],
      [],
      [autumnLoadout],
      [cookingSet]
    )
    const packedOnly = filterLockerCategories(mixedCategories, 'PACKED', '')
    expect(packedOnly.find(c => c.name === 'SHELTER')?.items.map(i => i.id)).toEqual(['14'])
    expect(packedOnly.find(c => c.name === 'COOK')?.items.map(i => i.id)).toEqual(['set-1'])

    // Cross-category member discovery: filtering by WATER scans all categories and finds COOK set containing filter
    const crossCategories = convertGearItemsToCategories(
      [tent, pot, filter],
      [],
      [],
      [crossCategorySet]
    )
    const waterMatches = filterLockerCategories(crossCategories, 'WATER', '')
    expect(waterMatches).toHaveLength(1)
    expect(waterMatches[0].name).toBe('COOK')
    expect(waterMatches[0].items[0].id).toBe('set-2')

    // Filtering by categoryKey ('water') also works
    const waterKeyMatches = filterLockerCategories(crossCategories, 'water', '')
    expect(waterKeyMatches).toHaveLength(1)
    expect(waterKeyMatches[0].items[0].id).toBe('set-2')
  })

  it('matches search queries across set fields and nested member fields', () => {
    const categories = convertGearItemsToCategories(
      [tent, pot, burner, stand, filter],
      [],
      [autumnLoadout],
      [cookingSet]
    )

    // Match by set name
    const bySetName = filterLockerCategories(categories, 'ALL', 'Cooking Set')
    expect(bySetName).toHaveLength(1)
    expect(bySetName[0].items[0].id).toBe('set-1')

    // Match by member brand/name inside collapsed set
    const byMemberBrand = filterLockerCategories(categories, 'ALL', 'Soto WindMaster')
    expect(byMemberBrand).toHaveLength(1)
    expect(byMemberBrand[0].items[0].id).toBe('set-1')

    // Match by member specNote
    const byMemberSpec = filterLockerCategories(categories, 'ALL', 'Stabilizer')
    expect(byMemberSpec).toHaveLength(1)
    expect(byMemberSpec[0].items[0].id).toBe('set-1')

    // Match combined category + search query
    const byCatAndMember = filterLockerCategories(categories, 'COOK', 'Toaks')
    expect(byCatAndMember).toHaveLength(1)
    expect(byCatAndMember[0].items[0].id).toBe('set-1')
  })

  it('computes deduplicated locker summary totals across shared set items', () => {
    const setA: GearSet = {
      id: 'a',
      slug: 'set-a',
      name: 'Set A',
      category: 'cook',
      items: [pot, burner] // 110 + 80 = 190g
    }
    const setB: GearSet = {
      id: 'b',
      slug: 'set-b',
      name: 'Set B',
      category: 'cook',
      items: [pot, stand] // pot duplicated across sets; stand = 40g
    }

    const categories = convertGearItemsToCategories(
      [tent, pot, burner, stand],
      [],
      [],
      [setA, setB]
    )

    // Underlying unique items: tent (1700) + pot (110) + burner (80) + stand (40) = 1930g = 1.93 KG, 4 items
    const summary = computeLockerSummary(categories)
    expect(summary).toEqual({
      itemCount: 4,
      totalWeightKg: '1.93'
    })

    // Category underlying count counts members for sets + 1 for standalone
    const cookCat = categories.find(c => c.name === 'COOK')!
    expect(getCategoryUnderlyingItemCount(cookCat.items)).toBe(4) // 2 + 2 in raw category rows
  })

  it('resolves parent set for deep-linking from reviews or loadouts', () => {
    const categories = convertGearItemsToCategories(
      [tent, pot, burner, stand],
      [potReview],
      [autumnLoadout],
      [cookingSet]
    )

    const parent = findParentSetForGearItem(categories, '11')
    expect(parent).not.toBeNull()
    expect(parent?.id).toBe('set-1')
    expect(parent?.setId).toBe('1')

    // Standalone item has no parent set
    expect(findParentSetForGearItem(categories, '14')).toBeNull()
    expect(findParentSetForGearItem(categories, 'unknown')).toBeNull()
  })

  it('formats set badges, drawer section labels, and markdown manifests', () => {
    const partialLoadout: Loadout = {
      id: 'fast-boil',
      slug: 'fast-boil',
      title: 'Fast Boil Kit',
      season: 'summer',
      tempRange: '10°C to 22°C',
      description: 'Minimalist ridge kit',
      items: [
        { item: tent, status: 'packed' },
        { item: pot, status: 'packed' },
        { item: burner, status: 'essential' }
      ]
    }

    const kit = convertLoadoutToKit(partialLoadout, [potReview], [], [cookingSet])
    const cookSetEntry = kit.categories.find(c => c.name === 'COOK')!.items[0]

    expect(getSetBadgeLabel(cookSetEntry)).toBe('SET • 2/3 ITEMS')
    expect(getSetSectionLabel(cookSetEntry)).toBe('PACKED FROM SET (2 OF 3)')

    const fullKit = convertLoadoutToKit(autumnLoadout, [potReview], [], [cookingSet])
    const fullSetEntry = fullKit.categories.find(c => c.name === 'COOK')!.items[0]
    expect(getSetBadgeLabel(fullSetEntry)).toBe('SET • 3 ITEMS')
    expect(getSetSectionLabel(fullSetEntry)).toBe('SET CONTENTS (3 ITEMS)')

    const markdown = formatLoadoutManifestMarkdown(fullKit)
    expect(markdown).toContain('# NERD IN THE FOREST — LOADOUT MANIFEST: Autumn Taiga Solo')
    expect(markdown).toContain('- [PACKED] Cooking Set (230g • 3 items)')
    expect(markdown).toContain('  - Toaks Titanium 750ml Pot (110g) — 750ml Titanium Bail Handle')
    expect(markdown).toContain('  - Soto WindMaster Gas Burner (80g) — Micro-regulator 4-Flex')
    expect(markdown).toContain('  - Primus Folding Gas Stand (40g) — Tri-leg Stabilizer')
    expect(markdown).toContain('- [PACKED] Akto 1P Tent (1.7 kg) — Kerlon 1200')
    expect(markdown).toContain('- [ESSENTIAL] Katadyn BeFree 1.0L (63g) — 0.1 Micron Hollow Fiber')

    const setWithExtra: GearSet = {
      id: 'extra-only',
      slug: 'hygiene-kit',
      name: 'Hygiene Kit',
      category: 'hygiene_repair',
      items: [],
      extraItems: [{ id: 'tp', name: 'Toilet paper' }]
    }
    const extraKit = convertLoadoutToKit(
      {
        id: 'extra-ld',
        slug: 'extra-ld',
        title: 'Extra Loadout',
        season: 'summer',
        tempRange: '12°C',
        items: [],
        gearSets: [{ gearSet: setWithExtra, status: 'packed' }]
      },
      [],
      [],
      [setWithExtra]
    )
    const extraMd = formatLoadoutManifestMarkdown(extraKit)
    expect(extraMd).toContain('  - Toilet paper (—)')
    expect(extraMd).not.toContain('  - Toilet paper (—) —')
  })
})

describe('Gear Page Accordion UI Contracts (pages/gear.vue)', () => {
  const gearVueSource = readFileSync(
    resolve(__dirname, '../../pages/gear.vue'),
    'utf-8'
  )

  it('uses native accessible accordion triggers without nested buttons and sibling region drawers', () => {
    expect(gearVueSource).toContain('class="gear-row-trigger"')
    expect(gearVueSource).toContain(':aria-expanded="isItemLoadoutsExpanded')
    expect(gearVueSource).toContain(':aria-controls="`locker-drawer-${item.id}`"')
    expect(gearVueSource).toContain('role="region"')
    expect(gearVueSource).toContain('class="set-members-list"')
    expect(gearVueSource).toContain('class="set-member-row"')
    expect(gearVueSource).not.toContain('VIEW IN EQUIPMENT LOCKER')

    // Ensure trigger button closes before review-quick-btn and expanded drawer (no nested <button>s)
    const triggerBlocks = gearVueSource
      .split('<button')
      .slice(1)
      .map(chunk => `<button${chunk}`)
      .filter(chunk => chunk.slice(0, chunk.indexOf('>')).includes('class="gear-row-trigger"'))
      .map(chunk => chunk.slice(0, chunk.indexOf('</button>') + '</button>'.length))

    expect(triggerBlocks).toHaveLength(2)
    for (const block of triggerBlocks) {
      expect(block).not.toContain('review-quick-btn')
      expect(block).not.toContain('item-expanded-drawer')
      expect(block).not.toContain('item.spec')
      expect(block).not.toContain('item-spec')
      expect(block.match(/<button\b/g)).toHaveLength(1)
    }

    // Details & optional images live inside the expanded drawer, and empty member specs are hidden
    expect(gearVueSource).toContain('class="item-drawer-spec font-mono"')
    expect(gearVueSource).toContain('class="item-drawer-image"')
    expect(gearVueSource).toContain('loading="lazy"')
    expect(gearVueSource).toContain('v-if="member.spec" class="set-member-spec font-mono"')

    // READ REVIEW button sits to the left of .item-side so weights stay aligned in one column
    const rowMainBlocks = gearVueSource.split('<div class="gear-row-main">').slice(1)
    expect(rowMainBlocks).toHaveLength(2)
    for (const block of rowMainBlocks) {
      const reviewIdx = block.indexOf('class="review-quick-btn font-mono"')
      const sideIdx = block.indexOf('class="item-side"')
      expect(reviewIdx).toBeGreaterThan(-1)
      expect(sideIdx).toBeGreaterThan(reviewIdx)
    }
  })

  it('guards set-level review triggers and keeps MY GEAR badge equal to gearItems.length', () => {
    expect(gearVueSource).toContain('if (!item || item.isSet) return []')
    expect(gearVueSource).toContain('v-if="!item.isSet && getInsightsForItem(item).length > 0"')
    expect(gearVueSource).toContain('<span class="tab-badge">{{ gearItems.length }}</span>')
    expect(gearVueSource).toContain('<span class="submode-count">{{ gearItems.length }}</span>')
    expect(gearVueSource).toContain("selectedLockerCategory.value = 'ALL'")
    expect(gearVueSource).toContain("lockerSearchQuery.value = ''")
    expect(gearVueSource).toContain('findParentSetForGearItem(gearCategories.value, targetId)')
  })
})
