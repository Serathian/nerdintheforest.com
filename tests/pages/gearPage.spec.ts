import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect } from 'vitest'
import {
  convertGearItemsToCategories,
  convertGearSetsToCategoryItems,
  convertLoadoutToKit,
  type GearItem,
  type GearSet,
  type GearReview,
  type Loadout
} from '../../utils/gearKitTransformers'
import {
  filterLockerCategories,
  getAvailableLockerGearTypes,
  computeLockerSummary,
  getCategoryUnderlyingItemCount,
  CATEGORY_SORT_OPTIONS,
  formatCategoryHeaderTitle,
  sortCategoryItems,
  findParentSetForGearItem,
  getSetBadgeLabel,
  getGearItemSubtitle,
  getCompactSetSubtitle,
  getGearItemProductPath,
  getTripsForGearItem,
  resolveAllGearBuyLinks,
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
    expect(packedOnly.find(c => c.name === 'COOK')?.items.map(i => i.id)).toEqual(['10', '11', '12'])

    // Cross-category kit discovery: filtering Gear Kits by WATER finds Boil & Purify System containing filter
    const crossKitsCategory = [{
      name: 'GEAR KITS',
      items: convertGearSetsToCategoryItems([crossCategorySet], [tent, pot, filter], [], [])
    }]
    const waterMatches = filterLockerCategories(crossKitsCategory, 'WATER', '')
    expect(waterMatches).toHaveLength(1)
    expect(waterMatches[0].name).toBe('GEAR KITS')
    expect(waterMatches[0].items[0].id).toBe('set-2')

    // Filtering by categoryKey ('water') also works
    const waterKeyMatches = filterLockerCategories(crossKitsCategory, 'water', '')
    expect(waterKeyMatches).toHaveLength(1)
    expect(waterKeyMatches[0].items[0].id).toBe('set-2')
  })

  it('matches search queries across set fields and nested member fields in Gear Kits', () => {
    const kitsCategory = [{
      name: 'GEAR KITS',
      items: convertGearSetsToCategoryItems([cookingSet], [tent, pot, burner, stand, filter], [], [autumnLoadout])
    }]

    // Match by set name
    const bySetName = filterLockerCategories(kitsCategory, 'ALL', 'Cooking Set')
    expect(bySetName).toHaveLength(1)
    expect(bySetName[0].items[0].id).toBe('set-1')

    // Match by member brand/name inside collapsed set
    const byMemberBrand = filterLockerCategories(kitsCategory, 'ALL', 'Soto WindMaster')
    expect(byMemberBrand).toHaveLength(1)
    expect(byMemberBrand[0].items[0].id).toBe('set-1')

    // Match by member specNote
    const byMemberSpec = filterLockerCategories(kitsCategory, 'ALL', 'Stabilizer')
    expect(byMemberSpec).toHaveLength(1)
    expect(byMemberSpec[0].items[0].id).toBe('set-1')

    // Match combined category + search query
    const byCatAndMember = filterLockerCategories(kitsCategory, 'COOK', 'Toaks')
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

    // Regular category holds all 3 cook items directly
    const cookCat = categories.find(c => c.name === 'COOK')!
    expect(getCategoryUnderlyingItemCount(cookCat.items)).toBe(3)

    // Gear Kits rows deduplicate shared items when passed to computeLockerSummary
    const kitRows = convertGearSetsToCategoryItems([setA, setB], [tent, pot, burner, stand], [], [])
    expect(getCategoryUnderlyingItemCount(kitRows)).toBe(4) // 2 + 2 across both sets
    expect(computeLockerSummary([{ name: 'GEAR KITS', items: kitRows }])).toEqual({
      itemCount: 3,
      totalWeightKg: '0.23'
    })
  })

  it('resolves parent set for deep-linking from reviews or loadouts', () => {
    const kitRows = convertGearSetsToCategoryItems([cookingSet], [tent, pot, burner, stand], [potReview], [autumnLoadout])
    const categories = [{ name: 'GEAR KITS', items: kitRows }]

    const parent = findParentSetForGearItem(categories, '11')
    expect(parent).not.toBeNull()
    expect(parent?.id).toBe('set-1')
    expect(parent?.setId).toBe('1')

    // Standalone item has no parent set
    expect(findParentSetForGearItem(categories, '14')).toBeNull()
    expect(findParentSetForGearItem(categories, 'unknown')).toBeNull()
  })

  it('formats set badges, drawer section labels, and markdown manifests', () => {
    const partialSetEntry = {
      id: 'set-1',
      setId: '1',
      isSet: true,
      name: 'Cooking Set',
      spec: '2-piece kit',
      status: 'PACKED' as const,
      weight: '190g',
      weightGrams: 190,
      note: '',
      category: 'COOK',
      insightIds: [],
      members: [
        { id: '1', name: 'Toaks Titanium 750ml Pot', spec: '110g', status: 'PACKED' as const, weight: '110g', weightGrams: 110, note: '', category: 'COOK' },
        { id: '2', name: 'Soto WindMaster Gas Burner', spec: '80g', status: 'ESSENTIAL' as const, weight: '80g', weightGrams: 80, note: '', category: 'COOK' }
      ],
      totalSetItemsCount: 3
    }

    expect(getSetBadgeLabel(partialSetEntry)).toBe('SET • 2/3 ITEMS')
    expect(getSetSectionLabel(partialSetEntry)).toBe('PACKED FROM SET (2 OF 3)')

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

  it('formats compact item/set subtitles, product paths, trips carried on, and consolidated buy links', () => {
    expect(getGearItemSubtitle({ brand: 'Helle', gearType: 'Knife' })).toBe('Helle - Knife')
    expect(getGearItemSubtitle({ brand: 'Helle', gearType: { name: 'Knife' } })).toBe('Helle - Knife')
    expect(getGearItemSubtitle({ brand: 'Helle' })).toBe('Helle')
    expect(getGearItemProductPath({ id: '42', slug: 'helle-jegermester' })).toBe('/gear/items/helle-jegermester')
    expect(getGearItemProductPath({ id: '42' })).toBe('/gear/items/42')

    const fullKit = convertLoadoutToKit(autumnLoadout, [potReview], [], [cookingSet])
    const fullSetEntry = fullKit.categories.find(c => c.name === 'COOK')!.items[0]
    expect(getCompactSetSubtitle(fullSetEntry)).toBe('Set - 3 items')

    const trips = getTripsForGearItem(
      pot,
      [autumnLoadout],
      [cookingSet],
      [
        {
          id: 'd1',
          slug: 'autumn-ridge',
          title: 'Autumn Ridge',
          publishedAt: '2026-10-15T08:00:00.000Z',
          status: 'published',
          locations: [],
          loadout: autumnLoadout,
          excerpt: 'Carried cooking set',
          content: 'Trip body'
        },
        {
          id: 'd2',
          slug: 'draft-trip',
          title: 'Draft Trip',
          publishedAt: '2026-11-01T08:00:00.000Z',
          status: 'draft',
          locations: [],
          loadout: autumnLoadout,
          excerpt: 'Draft',
          content: 'Draft'
        }
      ]
    )
    expect(trips.map(t => t.slug)).toEqual(['autumn-ridge'])

    const links = resolveAllGearBuyLinks({
      buyLinks: [
        { label: 'Varuste.net', url: 'https://varuste.net/toaks', isAffiliate: true },
        { label: 'Bad JS', url: 'javascript:alert(1)', isAffiliate: false }
      ],
      productUrl: 'https://toaksoutdoor.com/pot-750'
    })
    expect(links).toHaveLength(2)
    expect(links[0]).toMatchObject({ label: 'Varuste.net', isAffiliate: true, rel: 'sponsored noopener noreferrer' })
    expect(links[1]).toMatchObject({ label: 'PRODUCT SPEC', isAffiliate: false, rel: 'noopener noreferrer' })
  })

  it('extracts deduplicated gear-type filter tags and filters locker items by gear type, packed, and reviewed status', () => {
    const typedTent: GearItem = { ...tent, gearType: { id: 'gt-1', name: 'Tent', slug: 'tent' } }
    const typedPot: GearItem = { ...pot, gearType: { id: 'gt-2', name: 'Pot', slug: 'pot' } }
    const typedBurner: GearItem = { ...burner, gearType: { id: 'gt-3', name: 'Stove', slug: 'stove' } }
    const typedSet: GearSet = { ...cookingSet, items: [typedPot, typedBurner, stand] }

    const categories = convertGearItemsToCategories(
      [typedTent, typedPot, typedBurner, stand, filter],
      [potReview],
      [autumnLoadout],
      [typedSet]
    )

    const availableTypes = getAvailableLockerGearTypes(categories, [
      { name: 'Tent', slug: 'tent' },
      { name: 'Pot', slug: 'pot' },
      { name: 'Stove', slug: 'stove' },
      { name: 'Unused', slug: 'unused' }
    ])
    expect(availableTypes).toEqual([
      { key: 'pot', label: 'Pot', count: 1 },
      { key: 'stove', label: 'Stove', count: 1 },
      { key: 'tent', label: 'Tent', count: 1 }
    ])

    // Filter by standalone gear type tag
    const tentOnly = filterLockerCategories(categories, 'ALL', '', { selectedTypes: ['tent'] })
    expect(tentOnly).toHaveLength(1)
    expect(tentOnly[0].items.map(i => i.id)).toEqual(['14'])

    // Filter by gear type tag on an item that also belongs to a kit
    const stoveOnly = filterLockerCategories(categories, 'ALL', '', { selectedTypes: ['stove'] })
    expect(stoveOnly).toHaveLength(1)
    expect(stoveOnly[0].items.map(i => i.id)).toEqual(['11'])

    // Filter by reviewed status
    const reviewedOnly = filterLockerCategories(categories, 'ALL', '', { reviewedOnly: true })
    expect(reviewedOnly).toHaveLength(1)
    expect(reviewedOnly[0].items.map(i => i.id)).toEqual(['10'])

    // Search matches gearType label
    const byTypeSearch = filterLockerCategories(categories, 'ALL', 'stove')
    expect(byTypeSearch).toHaveLength(1)
    expect(byTypeSearch[0].items.some(i => i.id === '11')).toBe(true)
  })

  it('formats category headers in title case and sorts category items by weight or name without mutating input', () => {
    expect(formatCategoryHeaderTitle('ELECTRONICS')).toBe('Electronics')
    expect(formatCategoryHeaderTitle('FIELD REPAIR & HYGIENE')).toBe('Field Repair & Hygiene')
    expect(formatCategoryHeaderTitle('NAVIGATION & TOOLS')).toBe('Navigation & Tools')
    expect(CATEGORY_SORT_OPTIONS.map(o => o.id)).toEqual([
      'weight-asc',
      'weight-desc',
      'name-asc',
      'name-desc'
    ])

    const categories = convertGearItemsToCategories([tent, pot, burner, stand], [], [], [])
    const cookItems = categories.find(c => c.name === 'COOK')!.items
    const originalIds = cookItems.map(i => i.id)

    // Default: weight-asc (40g stand, 80g burner, 110g pot)
    expect(sortCategoryItems(cookItems).map(i => i.id)).toEqual(['12', '11', '10'])
    // weight-desc (110g pot, 80g burner, 40g stand)
    expect(sortCategoryItems(cookItems, 'weight-desc').map(i => i.id)).toEqual(['10', '11', '12'])
    // name-asc (Primus, Soto, Toaks)
    expect(sortCategoryItems(cookItems, 'name-asc').map(i => i.id)).toEqual(['12', '11', '10'])
    // name-desc (Toaks, Soto, Primus)
    expect(sortCategoryItems(cookItems, 'name-desc').map(i => i.id)).toEqual(['10', '11', '12'])
    // Non-mutating
    expect(cookItems.map(i => i.id)).toEqual(originalIds)
  })
})

describe('Gear Page Accordion UI Contracts (pages/gear/locker.vue, pages/gear/loadouts/, & pages/gear/items/[slug].vue)', () => {
  const gearVueSource = readFileSync(
    resolve(__dirname, '../../pages/gear/locker.vue'),
    'utf-8'
  )
  const gearShellVueSource = readFileSync(
    resolve(__dirname, '../../components/gear/GearLedgerShell.vue'),
    'utf-8'
  )
  const gearLoadoutsVueSource = readFileSync(
    resolve(__dirname, '../../pages/gear/loadouts/index.vue'),
    'utf-8'
  )
  const gearLoadoutDetailVueSource = readFileSync(
    resolve(__dirname, '../../pages/gear/loadouts/[slug].vue'),
    'utf-8'
  )
  const gearProductVueSource = readFileSync(
    resolve(__dirname, '../../pages/gear/items/[slug].vue'),
    'utf-8'
  )
  const loadoutDetailVueSource = readFileSync(
    resolve(__dirname, '../../components/gear/LoadoutDetailView.vue'),
    'utf-8'
  )

  it('uses native accessible accordion triggers without nested buttons and renders compact rows with icon badges', () => {
    expect(gearVueSource).toContain('class="gear-row-trigger"')
    expect(gearVueSource).toContain(':aria-expanded="isItemLoadoutsExpanded')
    expect(gearVueSource).toContain(':aria-controls="`locker-drawer-${item.id}`"')
    expect(gearVueSource).toContain('role="region"')
    expect(loadoutDetailVueSource).toContain('class="set-members-list"')
    expect(loadoutDetailVueSource).toContain('class="set-member-row"')
    expect(gearVueSource).not.toContain('VIEW IN EQUIPMENT LOCKER')

    const extractTriggerBlocks = (src: string) =>
      src
        .split('<button')
        .slice(1)
        .map(chunk => `<button${chunk}`)
        .filter(chunk => chunk.slice(0, chunk.indexOf('>')).includes('class="gear-row-trigger"'))
        .map(chunk => chunk.slice(0, chunk.indexOf('</button>') + '</button>'.length))

    const gearTriggers = extractTriggerBlocks(gearVueSource)
    const loadoutTriggers = extractTriggerBlocks(loadoutDetailVueSource)
    expect(gearTriggers).toHaveLength(2)
    expect(loadoutTriggers).toHaveLength(1)
    const triggerBlocks = [...gearTriggers, ...loadoutTriggers]
    for (const block of triggerBlocks) {
      expect(block).not.toContain('item-expanded-drawer')
      expect(block).not.toContain('item.spec')
      expect(block).not.toContain('item-spec')
      expect(block).toContain('row-icon-badge packed')
      expect(block.match(/<button\b/g)).toHaveLength(1)
    }
    expect(gearVueSource).toContain('row-icon-badge reviewed')
    expect(gearVueSource).toContain('getGearItemSubtitle(item)')
    expect(loadoutDetailVueSource).toContain('getCompactSetSubtitle(item)')
    expect(gearVueSource).toContain('gear-kits-section')
    expect(gearVueSource).toContain('id="locker-gear-kits-panel"')

    // Expanded standalone drawer holds optional large image + Product Page link; empty member specs stay hidden
    expect(gearVueSource).toContain('class="item-drawer-image"')
    expect(gearVueSource).toContain('class="product-page-btn font-mono"')
    expect(gearVueSource).toContain('class="member-product-btn font-mono"')
    expect(gearVueSource).toContain('getGearItemProductPath(item)')
    expect(gearVueSource).toContain('loading="lazy"')
    expect(gearVueSource).toContain('getGearItemSubtitle(member)')
    expect(gearVueSource).toContain('IN KITS:')

    // Dedicated product page renders trips, loadouts, reviews, gallery, and where-to-buy sections
    expect(gearProductVueSource).toContain('TRIPS CARRIED ON')
    expect(gearProductVueSource).toContain('PACKED IN LOADOUTS')
    expect(gearProductVueSource).toContain('WHERE TO BUY')
    expect(gearProductVueSource).toContain('FIELD REVIEWS')
    expect(gearProductVueSource).toContain('product-thumb-strip')
  })

  it('guards set-level review triggers and keeps MY GEAR badge equal to gearItems.length', () => {
    expect(gearVueSource).toContain('if (!item || item.isSet) return []')
    expect(loadoutDetailVueSource).toContain('v-if="!item.isSet && getInsightsForItem(item).length > 0"')
    expect(gearShellVueSource).toContain('<span class="tab-badge">{{ props.gearItemsCount }}</span>')
    expect(gearShellVueSource).toContain('<span class="submode-count">{{ props.gearItemsCount }}</span>')
    expect(gearVueSource).toContain('class="gear-badge-legend font-mono"')
    expect(gearVueSource).toContain('row-icon-badge in-kit')
    expect(gearVueSource).toContain('<span>Packed</span>')
    expect(gearVueSource).toContain('<span>In kit</span>')
    expect(gearVueSource).toContain('<span>Reviewed</span>')
    expect(gearVueSource).toContain('formatCategoryHeaderTitle(cat.name)')
    const sortDropdownVueSource = readFileSync(
      resolve(__dirname, '../../components/gear/CategorySortDropdown.vue'),
      'utf-8'
    )
    expect(gearVueSource).toContain('CategorySortDropdown')
    expect(sortDropdownVueSource).toContain('CATEGORY_SORT_OPTIONS')
    expect(sortDropdownVueSource).toContain('category-sort-btn')
    expect(sortDropdownVueSource).toContain('category-sort-menu')
    expect(gearVueSource).toContain('sortCategoryItems(')
    expect(gearVueSource).toContain('resetLockerFilters()')
    expect(gearVueSource).toContain('aria-controls="locker-filter-panel"')
    expect(gearVueSource).toContain('id="locker-filter-panel"')
    expect(gearVueSource).not.toContain('lockerCategoryFilters')
    expect(gearVueSource).toContain('expandedItemLoadouts.value[targetId] = true')
    expect(gearLoadoutsVueSource).toContain('class="loadout-listing-grid"')
    expect(gearLoadoutsVueSource).toContain('getLoadoutPath(kit)')
    expect(gearShellVueSource).toContain('to="/gear/locker"')
    expect(gearShellVueSource).toContain('to="/gear/loadouts"')
    expect(loadoutDetailVueSource).toContain('class="loadout-detail-view"')
    expect(loadoutDetailVueSource).toContain('class="back-to-loadouts-btn"')
    expect(gearLoadoutDetailVueSource).toContain('LoadoutDetailView')
    expect(gearProductVueSource).toContain('lastResolvedItem')
  })
})
