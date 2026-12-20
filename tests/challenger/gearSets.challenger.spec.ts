import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { createSSRApp, defineComponent, h, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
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
  useNitfCms,
  transformCmsGearSet,
  transformCmsLoadout
} from '../../composables/useNitfCms'
import {
  filterLockerCategories,
  computeLockerSummary,
  findParentSetForGearItem,
  getSetBadgeLabel
} from '../../utils/gearLedger'
import { calculateLoadoutStats } from '../../utils/formatters'

const require = createRequire(import.meta.url)
const vueEntry = require.resolve('vue')
const vueRequire = createRequire(vueEntry)
const { parse, compileTemplate, compileScript } = vueRequire('@vue/compiler-sfc') as typeof import('@vue/compiler-sfc')

const pot: GearItem = {
  id: '101',
  name: 'Toaks Titanium 750ml Pot',
  brand: 'Toaks',
  category: 'cook',
  weightGrams: 110,
  specNote: '750ml Titanium',
  notes: 'Pot default note'
}

const burner: GearItem = {
  id: '102',
  name: 'Soto WindMaster Gas Burner',
  brand: 'Soto',
  category: 'cook',
  weightGrams: 80,
  specNote: 'Micro-regulator',
  notes: 'Burner default note'
}

const stand: GearItem = {
  id: '103',
  name: 'Primus Folding Gas Stand',
  brand: 'Primus',
  category: 'cook',
  weightGrams: 40,
  specNote: 'Tri-leg Stabilizer'
}

const filter: GearItem = {
  id: '104',
  name: 'Katadyn BeFree 1.0L',
  brand: 'Katadyn',
  category: 'water',
  weightGrams: 63,
  specNote: 'Collapsible TPU Bladder'
}

const headlamp: GearItem = {
  id: '105',
  name: 'Petzl Actik Core Headlamp',
  brand: 'Petzl',
  category: 'electronics',
  weightGrams: 75,
  specNote: '450 Lumens USB'
}

const tent: GearItem = {
  id: '106',
  name: 'Akto 1P Tent',
  brand: 'Hilleberg',
  category: 'shelter',
  weightGrams: 1700,
  specNote: 'Kerlon 1200'
}

describe('Gate 2 Challenger: Edge Cases, Concurrency & SFC Accordion Rendering', () => {
  beforeEach(() => {
    vi.unstubAllGlobals()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('handles duplicate item IDs, empty/null sets, and unresolved item references cleanly', () => {
    const rawSet = transformCmsGearSet(
      {
        id: 77,
        name: 'Sparse Set',
        slug: 'sparse-set',
        category: 'cook',
        items: [null, '', 101, '101', { id: 101, name: 'Toaks Titanium 750ml Pot', brand: 'Toaks', category: 'cook', weight_grams: 110 }, 'missing-id']
      },
      [pot]
    )

    const emptyItemsSet = transformCmsGearSet({
      id: 78,
      name: 'Null Items Set',
      slug: 'null-items-set',
      category: 'pack',
      items: null
    })
    expect(emptyItemsSet.items).toEqual([])

    const unresolvedOnlySet: GearSet = {
      id: '79',
      slug: 'unresolved-only',
      name: 'Unresolved Only',
      category: 'water',
      items: ['does-not-exist']
    }

    const categories = convertGearItemsToCategories(
      [pot, tent],
      [],
      [],
      [rawSet, emptyItemsSet, unresolvedOnlySet]
    )
    const kitRows = convertGearSetsToCategoryItems(
      [rawSet, emptyItemsSet, unresolvedOnlySet],
      [pot, tent],
      [],
      []
    )

    // Regular categories keep both pot and tent; only the non-empty deduplicated 1-item Sparse Set appears in kitRows
    expect(categories.map(c => c.name)).toEqual(['SHELTER', 'COOK'])
    expect(kitRows).toHaveLength(1)
    const sparseRow = kitRows[0]
    expect(sparseRow.id).toBe('set-77')
    expect(sparseRow.members).toHaveLength(1)
    expect(sparseRow.totalSetItemsCount).toBe(1)
    expect(sparseRow.weightGrams).toBe(110)
    expect(getSetBadgeLabel(sparseRow)).toBe('SET • 1 ITEM')

    // Loadout referencing empty/null/missing sets & duplicate set entries
    const loadout = transformCmsLoadout(
      {
        id: 500,
        slug: 'resilient-loadout',
        title: 'Resilient Loadout',
        season: 'autumn',
        temp_range: '0°C',
        items: [
          { item: null, status: 'packed' },
          { item: '', status: 'packed' }
        ],
        gear_sets: [
          { gear_set: null, status: 'packed' },
          { gear_set: '', status: 'packed' },
          { gear_set: '78', status: 'packed' }, // empty items set
          { gear_set: '77', status: 'essential', custom_note: 'Keep dry' },
          { gear_set: '77', status: 'packed' } // duplicate reference to same set
        ]
      },
      [pot, tent],
      [rawSet, emptyItemsSet]
    )

    const kit = convertLoadoutToKit(loadout, [], [], [rawSet, emptyItemsSet])
    expect(kit.totalItemsCount).toBe(1)
    expect(kit.baseWeightKg).toBe(0.11)
    expect(kit.categories).toHaveLength(1)
    expect(kit.categories[0].items).toHaveLength(1)
    expect(kit.categories[0].items[0].status).toBe('ESSENTIAL')
    expect(kit.categories[0].items[0].members?.[0].note).toBe('Keep dry')

    const stats = calculateLoadoutStats(loadout, [rawSet, emptyItemsSet])
    expect(stats).toEqual({
      itemCount: 1,
      baseWeightKg: '0.11',
      totalWeightKg: '0.11'
    })
  })

  it('deduplicates multi-set items in Locker summary and resolves Loadout ties deterministically regardless of set input order', () => {
    const setZebra: GearSet = {
      id: 'z',
      slug: 'zebra-kit',
      name: 'Zebra Kit',
      category: 'cook',
      items: [pot, burner] // 2 items
    }
    const setAlpha: GearSet = {
      id: 'a',
      slug: 'alpha-kit',
      name: 'Alpha Kit',
      category: 'cook',
      items: [pot, stand] // 2 items
    }
    const setMiddle: GearSet = {
      id: 'm',
      slug: 'middle-kit',
      name: 'Middle Kit',
      category: 'cook',
      items: [pot, filter, headlamp] // 3 items
    }

    // Locker summary must count pot (110g) ONCE even though it belongs to all 3 sets
    const lockerCategories = convertGearItemsToCategories(
      [pot, burner, stand, filter, headlamp],
      [],
      [],
      [setZebra, setAlpha, setMiddle]
    )
    expect(computeLockerSummary(lockerCategories)).toEqual({
      itemCount: 5,
      totalWeightKg: '0.37' // (110 + 80 + 40 + 63 + 75) = 368g -> 0.37 KG
    })

    // Loadout carrying only `pot` in loadout.items (no explicit gearSets): must remain standalone, never implicitly grouped
    const standaloneLoadout: Loadout = {
      id: 'standalone-check',
      slug: 'standalone-check',
      title: 'Standalone Check',
      season: 'spring',
      tempRange: '5°C',
      items: [{ item: pot, status: 'packed' }]
    }
    const kit = convertLoadoutToKit(standaloneLoadout, [], [], [setMiddle, setZebra, setAlpha])
    expect(kit.categories).toHaveLength(1)
    expect(kit.categories[0].items).toHaveLength(1)
    expect(kit.categories[0].items[0].isSet).toBeUndefined()
    expect(kit.categories[0].items[0].id).toBe('101')
    expect(kit.totalItemsCount).toBe(1)

    // Explicit gearSets entry for setZebra + shared pot in setAlpha: pot belongs to setZebra only, never duplicated
    const dualExplicitLoadout: Loadout = {
      id: 'dual-explicit',
      slug: 'dual-explicit',
      title: 'Dual Explicit',
      season: 'autumn',
      tempRange: '0°C',
      items: [],
      gearSets: [
        { gearSet: setZebra, status: 'packed' },
        { gearSet: setAlpha, status: 'essential' }
      ]
    }
    const dualKit = convertLoadoutToKit(dualExplicitLoadout, [], [], [setZebra, setAlpha])
    // pot (110) + burner (80) in setZebra; stand (40) in setAlpha; pot NOT duplicated
    expect(dualKit.totalItemsCount).toBe(3)
    expect(dualKit.baseWeightKg).toBe(0.23)
    const cookRows = dualKit.categories.find(c => c.name === 'COOK')!.items
    expect(cookRows).toHaveLength(2)
    expect(cookRows[0].members?.map(m => m.id)).toEqual(['101', '102'])
    expect(cookRows[1].members?.map(m => m.id)).toEqual(['103'])
  })

  it('preserves partial set customNote inheritance and item-level overrides in Field Loadouts', () => {
    const cookSet: GearSet = {
      id: 'cook-1',
      slug: 'cooking-set',
      name: 'Cooking Set',
      category: 'cook',
      items: [pot, burner, stand]
    }

    const loadout: Loadout = {
      id: 'notes-override',
      slug: 'notes-override',
      title: 'Notes Override',
      season: 'autumn',
      tempRange: '-5°C',
      gearSets: [
        { gearSet: cookSet, status: 'essential', customNote: 'Set-level cold weather note' }
      ],
      items: [
        // Override pot status without customNote -> inherits set customNote
        { item: pot, status: 'worn' },
        // Override burner customNote without changing status from essential -> keeps burner override
        { item: burner, status: 'essential', customNote: 'Burner piezo checked' }
      ]
    }

    const kit = convertLoadoutToKit(loadout, [], [], [cookSet])
    const setRow = kit.categories.find(c => c.name === 'COOK')!.items[0]

    expect(setRow.hasMixedStatus).toBe(true) // worn + essential
    expect(setRow.status).toBe('PACKED')
    expect(setRow.members![0].status).toBe('WORN')
    expect(setRow.members![0].note).toBe('Set-level cold weather note')
    expect(setRow.members![1].status).toBe('ESSENTIAL')
    expect(setRow.members![1].note).toBe('Burner piezo checked')
    expect(setRow.members![2].status).toBe('ESSENTIAL')
    expect(setRow.members![2].note).toBe('Set-level cold weather note')

    // Base weight excludes WORN pot (110g), includes ESSENTIAL burner (80g) + stand (40g) = 0.12 kg
    expect(kit.baseWeightKg).toBe(0.12)
    expect(kit.totalItemsCount).toBe(3)
  })

  it('supports cross-category filtering and multi-term member search across non-matching set categories', () => {
    const expeditionPackSet: GearSet = {
      id: 'exp-pack',
      slug: 'expedition-pack-kit',
      name: 'Expedition Utility Kit',
      category: 'pack',
      specNote: 'Water + Lighting + Shelter combo',
      items: [tent, filter, headlamp]
    }

    const categories = convertGearItemsToCategories(
      [tent, filter, headlamp, pot],
      [],
      [],
      [expeditionPackSet]
    )
    // All individual items remain in their own categories regardless of kit membership
    expect(categories.map(c => c.name).sort()).toEqual(['COOK', 'ELECTRONICS', 'SHELTER', 'WATER'])

    const kitsCategory = [{
      name: 'GEAR KITS',
      items: convertGearSetsToCategoryItems([expeditionPackSet], [tent, filter, headlamp, pot], [], [])
    }]

    // Filtering Gear Kits by ELECTRONICS, WATER, or SHELTER surfaces the cross-category kit
    expect(filterLockerCategories(kitsCategory, 'ELECTRONICS', '').map(c => c.items[0].id)).toEqual(['set-exp-pack'])
    expect(filterLockerCategories(kitsCategory, 'WATER', '').map(c => c.items[0].id)).toEqual(['set-exp-pack'])
    expect(filterLockerCategories(kitsCategory, 'SHELTER', '').map(c => c.items[0].id)).toEqual(['set-exp-pack'])

    // Multi-term search spanning set name + member brand + member category keyword
    expect(filterLockerCategories(kitsCategory, 'ALL', 'Expedition Katadyn').map(c => c.items[0].id)).toEqual(['set-exp-pack'])
    expect(filterLockerCategories(kitsCategory, 'WATER', 'headlamp').map(c => c.items[0].id)).toEqual(['set-exp-pack'])
    expect(filterLockerCategories(kitsCategory, 'COOK', 'headlamp')).toEqual([])

    expect(findParentSetForGearItem(kitsCategory, '105')?.id).toBe('set-exp-pack')
  })

  it('handles out-of-order fetchLoadouts() and fetchGearSets() resolution in fetchGear()', async () => {
    let resolveGearSets!: (val: any) => void
    const gearSetsPromise = new Promise(res => {
      resolveGearSets = res
    })

    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/nitf_gear_items')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            docs: [
              { id: 101, name: 'Pot', brand: 'Toaks', category: 'cook', weight_grams: 110 },
              { id: 102, name: 'Burner', brand: 'Soto', category: 'cook', weight_grams: 80 }
            ]
          })
        })
      }
      if (url.includes('/nitf_loadouts')) {
        // Loadouts resolves immediately with string gear_set ID BEFORE fetchGearSets resolves
        return Promise.resolve({
          ok: true,
          json: async () => ({
            docs: [
              {
                id: 1,
                slug: 'race-test',
                title: 'Race Test',
                season: 'autumn',
                temp_range: '0°C',
                items: [],
                gear_sets: [{ gear_set: 55, status: 'packed' }]
              }
            ]
          })
        })
      }
      if (url.includes('/nitf_gear_sets')) {
        return gearSetsPromise
      }
      return Promise.resolve({ ok: true, json: async () => ({ docs: [] }) })
    })
    vi.stubGlobal('fetch', fetchMock)

    const { gearCategories, lockerGearSets, loadoutKits, fetchGear } = useNitfCms()
    const pending = fetchGear()

    // Let microtasks flush so fetchLoadouts finishes before fetchGearSets
    await new Promise(r => setTimeout(r, 20))
    resolveGearSets({
      ok: true,
      json: async () => ({
        docs: [
          {
            id: 55,
            name: 'Cooking Set',
            slug: 'cooking-set',
            category: 'cook',
            items: [101, 102]
          }
        ]
      })
    })
    await pending

    expect(gearCategories.value[0].items.map(i => i.id)).toEqual(['101', '102'])
    expect(lockerGearSets.value[0].id).toBe('set-55')
    expect(loadoutKits.value[0].totalItemsCount).toBe(2)
    expect(loadoutKits.value[0].categories[0].items[0].id).toBe('set-55')
    expect(loadoutKits.value[0].categories[0].items[0].members).toHaveLength(2)
  })

  it('compiles pages/gear.vue with @vue/compiler-sfc and renders collapsed & expanded accordion DOM for Locker and Field Loadouts', async () => {
    const gearVuePath = resolve(__dirname, '../../pages/gear/locker.vue')
    const source = readFileSync(gearVuePath, 'utf-8')
    const { descriptor, errors } = parse(source, { filename: 'gear.vue' })
    expect(errors).toEqual([])
    expect(descriptor.template).not.toBeNull()
    expect(descriptor.scriptSetup).not.toBeNull()

    const templateResult = compileTemplate({
      source: descriptor.template!.content,
      filename: 'gear.vue',
      id: 'gear-challenger',
      compilerOptions: {
        mode: 'function',
        prefixIdentifiers: true
      }
    })
    expect(templateResult.errors).toEqual([])

    const scriptResult = compileScript(descriptor, { id: 'gear-challenger' })
    expect(scriptResult.content).toBeTruthy()

    const cookSet: GearSet = {
      id: '1',
      slug: 'cooking-set',
      name: 'Cooking Set',
      category: 'cook',
      specNote: '3-piece ultralight cooking system',
      description: 'Nested pot, burner & stand.',
      items: [pot, burner, stand]
    }
    const review: GearReview = {
      id: 'rev-burner',
      slug: 'soto-review',
      title: 'Soto WindMaster Review',
      gearItem: burner,
      topic: 'thermal',
      publishedAt: '2026-10-01',
      durationTested: '25 nights',
      summary: 'Reliable flame.',
      verdict: 'Great.',
      keyTakeaways: ['Windproof', 'Light', 'Compact']
    }
    const loadout: Loadout = {
      id: 'autumn-solo',
      slug: 'autumn-solo',
      title: 'Autumn Solo',
      season: 'autumn',
      tempRange: '0°C',
      items: [
        { item: tent, status: 'packed' },
        { item: pot, status: 'packed', customNote: 'Pot note' },
        { item: burner, status: 'essential', customNote: 'Essential piezo' }
      ]
    }

    const categories = convertGearItemsToCategories(
      [tent, pot, burner, stand],
      [review],
      [loadout],
      [cookSet]
    )
    const kitRows = convertGearSetsToCategoryItems(
      [cookSet],
      [tent, pot, burner, stand],
      [review],
      [loadout]
    )
    const kit = convertLoadoutToKit(loadout, [review], [], [cookSet])
    const isGearKitsOpen = ref(false)

    // Render using the compiled template render function against real reactive state matching gear.vue's bindings
    const vueRuntime = await import('vue')
    const renderFn = new Function('Vue', templateResult.code)(vueRuntime) as any

    const expanded = ref<Record<string, boolean>>({})
    const selectedSetSeasons = ref<Record<string, string>>({})
    const activeMainTab = ref<'insights' | 'loadouts'>('loadouts')
    const gearSubMode = ref<'locker' | 'loadouts'>('locker')

    const {
      LOCKER_CATEGORY_KEYWORDS,
      filterLockerCategories: filterCats,
      computeLockerSummary: compSummary,
      getCategoryUnderlyingItemCount,
      CATEGORY_SORT_OPTIONS,
      getCategorySortLabel,
      formatCategoryHeaderTitle,
      sortCategoryItems,
      getSetBadgeLabel: badgeLabel,
      getGearItemSubtitle,
      getCompactSetSubtitle,
      getGearItemProductPath,
      getLoadoutPath,
      getSetSectionLabel: sectionLabel,
      GEAR_SET_SEASON_FILTERS,
      getSetConfiguredWeightFormatted,
      formatMemberSeasonLabel,
      getLockerSetSections
    } = await import('../../utils/gearLedger')
    const { resolveGearOutboundLink } = await import('../../utils/formatters')

    const TestGearHarness = defineComponent({
      components: {
        NuxtLink: defineComponent({
          props: ['to'],
          setup(props, { slots }) {
            return () => h('a', { href: props.to }, slots.default?.())
          }
        }),
        InsightReader: defineComponent({
          props: ['insight', 'isOpen', 'relatedInsights'],
          setup: () => () => null
        })
      },
      setup() {
        const gearInsights = ref([])
        const gearItems = ref([tent, pot, burner, stand])
        const loadoutKits = ref([kit])
        const gearCategories = ref(categories)
        const selectedLockerCategory = ref('ALL')
        const lockerSearchQuery = ref('')
        const filteredLockerCategories = ref(filterCats(categories, 'ALL', ''))
        const lockerSummary = compSummary(filteredLockerCategories.value)
        const totalLockerItemsCount = ref(lockerSummary.itemCount)
        const lockerTotalWeightKg = ref(lockerSummary.totalWeightKg)

        return {
          activeMainTab,
          gearSubMode,
          gearInsights,
          gearItems,
          loadoutKits,
          gearCategories,
          cmsError: ref(null),
          resolveGearOutboundLink,
          selectedInsightCategory: ref('ALL'),
          insightSearchQuery: ref(''),
          selectedGearItemFilter: ref(null),
          selectedGearItemFilterName: ref(null),
          highlightedGearItemId: ref(null),
          DEFAULT_GEAR_HERO_IMAGE: '',
          insightCategories: [],
          CATEGORY_KEYWORDS: LOCKER_CATEGORY_KEYWORDS,
          filteredInsights: ref([]),
          resetInsightFilters: () => {},
          insightFilterRowRef: ref(null),
          lockerFilterRowRef: ref(null),
          loadoutCardsRowRef: ref(null),
          insightScrollPos: ref('start'),
          lockerScrollPos: ref('start'),
          loadoutScrollPos: ref('start'),
          updateScrollPos: () => {},
          nudgeHorizontalScroll: () => {},
          selectedInsight: ref(null),
          isInsightReaderOpen: ref(false),
          openInsight: () => {},
          closeInsight: () => {},
          getRelatedInsights: () => [],
          getInsightsForItem: (item: any) => {
            if (!item || item.isSet) return []
            return item.insightIds?.length
              ? [{ id: 'rev-burner', title: 'Soto WindMaster Review', category: 'THERMAL' }]
              : []
          },
          openReviewForItem: () => {},
          selectedLockerCategory,
          lockerSearchQuery,
          isLockerFiltersOpen: ref(false),
          activeLockerFilterCount: ref(0),
          selectedLockerTypes: ref([]),
          lockerPackedOnly: ref(false),
          lockerReviewedOnly: ref(false),
          availableLockerTypes: ref([]),
          toggleLockerType: () => {},
          getLockerTypeLabel: (k: string) => k,
          resetLockerFilters: () => {},
          expandedItemLoadouts: expanded,
          toggleItemLoadouts: (id: string | number) => {
            const k = String(id)
            expanded.value[k] = !expanded.value[k]
          },
          isItemLoadoutsExpanded: (id: string | number) => Boolean(expanded.value[String(id)]),
          getSetSeasonSelection: (id: string | number) => selectedSetSeasons.value[String(id)] || 'all',
          setSetSeasonSelection: (id: string | number, season: string) => {
            selectedSetSeasons.value[String(id)] = season
          },
          GEAR_SET_SEASON_FILTERS,
          getSetConfiguredWeightFormatted,
          formatMemberSeasonLabel,
          getLockerSetSections,
          getCategoryWeightFormatted: (items: any[]) => `${items.reduce((s, i) => s + i.weightGrams, 0)} G`,
          lockerCategoryFilters: [],
          filteredLockerCategories,
          lockerGearSets: ref(kitRows),
          filteredLockerGearKits: ref(kitRows),
          isGearKitsOpen,
          isGearKitsExpanded: isGearKitsOpen,
          totalLockerItemsCount,
          lockerTotalWeightKg,
          navigateToGearItem: () => {},
          loadoutSeasonFilters: [{ id: 'SPRING', name: 'Spring', icon: 'eco' }],
          isLoadoutSeasonSelected: () => false,
          toggleLoadoutSeason: () => {},
          clearLoadoutSeasons: () => {},
          filteredLoadoutKits: ref([kit]),
          selectLoadoutById: () => {},
          clearSelectedLoadout: () => {},
          switchGearSubMode: () => {},
          activeLoadout: ref(kit),
          getKitItemsCount: (k: any) => k.totalItemsCount,
          totalPackedItems: ref(kit.totalItemsCount),
          copyNotification: ref(false),
          copyLoadoutManifest: () => {},
          getCategoryUnderlyingItemCount,
          CATEGORY_SORT_OPTIONS,
          getCategorySortLabel,
          formatCategoryHeaderTitle,
          sortCategoryItems,
          getCategorySort: () => 'weight-asc',
          setCategorySort: () => {},
          onCategorySortChange: () => {},
          openSortMenuKey: ref(null),
          toggleSortMenu: () => {},
          selectCategorySort: () => {},
          getSetBadgeLabel: badgeLabel,
          getGearItemSubtitle,
          getCompactSetSubtitle,
          getGearItemProductPath,
          getLoadoutPath,
          getSetSectionLabel: sectionLabel
        }
      },
      render: renderFn
    })

    // 1. Locker: Gear Kits section collapsed by default while all individual items (101/102/103) appear in their categories
    const collapsedLockerHtml = await renderToString(createSSRApp(TestGearHarness))
    expect(collapsedLockerHtml).toContain('Gear Kits')
    expect(collapsedLockerHtml).toContain('1 Kit')
    expect(collapsedLockerHtml).toContain('id="gear-item-101"')
    expect(collapsedLockerHtml).toContain('id="gear-item-102"')
    expect(collapsedLockerHtml).toContain('id="gear-item-103"')
    expect(collapsedLockerHtml).not.toContain('id="locker-gear-kits-panel"')
    expect(collapsedLockerHtml).not.toContain('set-members-list')

    // 2. Expanding Gear Kits section reveals Cooking Set collapsed row; expanding Cooking Set reveals its members
    isGearKitsOpen.value = true
    const kitsOpenCollapsedSetHtml = await renderToString(createSSRApp(TestGearHarness))
    expect(kitsOpenCollapsedSetHtml).toContain('id="locker-gear-kits-panel"')
    expect(kitsOpenCollapsedSetHtml).toContain('Cooking Set')
    expect(kitsOpenCollapsedSetHtml).toContain('Nested pot, burner')
    expect(kitsOpenCollapsedSetHtml).toContain('aria-controls="locker-drawer-set-1"')
    expect(kitsOpenCollapsedSetHtml).not.toContain('set-members-list')

    expanded.value['set-1'] = true
    const expandedLockerHtml = await renderToString(createSSRApp(TestGearHarness))
    expect(expandedLockerHtml).toContain('aria-expanded="true"')
    expect(expandedLockerHtml).toContain('id="locker-drawer-set-1"')
    expect(expandedLockerHtml).toContain('SET CONTENTS (3 ITEMS)')
    expect(expandedLockerHtml).toContain('class="set-members-list"')
    expect(expandedLockerHtml).toContain('id="kit-member-set-1-101"')
    expect(expandedLockerHtml).toContain('id="kit-member-set-1-102"')
    expect(expandedLockerHtml).toContain('id="kit-member-set-1-103"')
    expect(expandedLockerHtml).toContain('Soto')
    expect(expandedLockerHtml).toContain('member-product-btn')
    expect(expandedLockerHtml).toContain('href="/gear/items/102"')
    expect(expandedLockerHtml).not.toContain('linked-review-pill')

    // 3. Field Loadouts collapsed & expanded partial set with mixed status (in LoadoutDetailView.vue)
    const loadoutDetailPath = resolve(__dirname, '../../components/gear/LoadoutDetailView.vue')
    const loadoutDetailSource = readFileSync(loadoutDetailPath, 'utf-8')
    const { descriptor: detailDesc, errors: detailParseErrors } = parse(loadoutDetailSource, { filename: 'LoadoutDetailView.vue' })
    expect(detailParseErrors).toEqual([])
    const detailTemplateResult = compileTemplate({
      source: detailDesc.template!.content,
      filename: 'LoadoutDetailView.vue',
      id: 'loadout-detail-challenger',
      compilerOptions: {
        mode: 'function',
        prefixIdentifiers: true
      }
    })
    expect(detailTemplateResult.errors).toEqual([])
    const detailRenderFn = new Function('Vue', detailTemplateResult.code)(vueRuntime) as any

    const LoadoutDetailHarness = defineComponent({
      components: {
        NuxtLink: defineComponent({
          props: ['to'],
          setup: (p, { slots }) => () => h('a', { href: p.to }, slots.default?.())
        })
      },
      setup() {
        return {
          loadout: kit,
          totalPackedItems: kit.totalItemsCount,
          copyNotification: ref(false),
          copyLoadoutManifest: () => {},
          formatCategoryHeaderTitle,
          getCategoryUnderlyingItemCount,
          getCategoryWeightFormatted: (items: any[]) => `${items.reduce((s, i) => s + i.weightGrams, 0)} G`,
          getCategorySort: () => 'weight-asc',
          openSortMenuKey: ref(null),
          toggleSortMenu: () => {},
          selectCategorySort: () => {},
          sortCategoryItems,
          isItemLoadoutsExpanded: (id: string | number) => Boolean(expanded.value[String(id)]),
          toggleItemLoadouts: (id: string | number) => {
            const k = String(id)
            expanded.value[k] = !expanded.value[k]
          },
          getInsightsForItem: (item: any) => {
            if (!item || item.isSet) return []
            return item.insightIds?.length
              ? [{ id: 'rev-burner', title: 'Soto WindMaster Review', category: 'THERMAL' }]
              : []
          },
          getCompactSetSubtitle,
          formatMemberSeasonLabel,
          getGearItemSubtitle,
          getGearItemProductPath,
          getLoadoutPath,
          getSetSectionLabel: sectionLabel,
          emit: () => {}
        }
      },
      render: detailRenderFn
    })

    const collapsedLoadoutHtml = await renderToString(createSSRApp(LoadoutDetailHarness))
    expect(collapsedLoadoutHtml).toContain('Cooking Set')
    expect(collapsedLoadoutHtml).toContain('Set - 2/3 items')
    expect(collapsedLoadoutHtml).toContain('MIXED')
    expect(collapsedLoadoutHtml).toContain('aria-expanded="false"')
    expect(collapsedLoadoutHtml).not.toContain('PACKED FROM SET (2 OF 3)')

    expanded.value[`kit-${kit.id}-set-1`] = true
    const expandedLoadoutHtml = await renderToString(createSSRApp(LoadoutDetailHarness))
    expect(expandedLoadoutHtml).toContain('aria-expanded="true"')
    expect(expandedLoadoutHtml).toContain('PACKED FROM SET (2 OF 3)')
    expect(expandedLoadoutHtml).not.toContain('VIEW IN EQUIPMENT LOCKER')
    expect(expandedLoadoutHtml).toContain('Soto')
    expect(expandedLoadoutHtml).toContain('ESSENTIAL')
    expect(expandedLoadoutHtml).toContain('loadout-detail-view')
    expect(expandedLoadoutHtml).toContain('back-to-loadouts-btn')
    expect(expandedLoadoutHtml).toContain('href="/gear/loadouts"')
    expect(expandedLoadoutHtml).not.toContain('loadout-listing-grid')
  })

  it('separates Field Loadouts listing view (pages/gear/loadouts/index.vue) from dedicated loadout page (LoadoutDetailView.vue)', async () => {
    const gearVuePath = resolve(__dirname, '../../pages/gear/loadouts/index.vue')
    const source = readFileSync(gearVuePath, 'utf-8')
    const { descriptor } = parse(source, { filename: 'gear.vue' })
    const templateResult = compileTemplate({
      source: descriptor.template!.content,
      filename: 'gear.vue',
      id: 'gear-loadout-separation',
      compilerOptions: {
        mode: 'function',
        prefixIdentifiers: true
      }
    })
    const vueRuntime = await import('vue')
    const renderFn = new Function('Vue', templateResult.code)(vueRuntime) as any

    const loadout: Loadout = {
      id: 'autumn-solo',
      slug: 'autumn-solo',
      title: 'Autumn Solo',
      season: 'autumn',
      tempRange: '0°C',
      description: 'Solo gapahuk overnighter',
      items: [{ item: tent, status: 'packed' }]
    }
    const kit = convertLoadoutToKit(loadout, [], [], [])

    const {
      LOCKER_CATEGORY_KEYWORDS,
      CATEGORY_SORT_OPTIONS,
      getCategorySortLabel,
      formatCategoryHeaderTitle,
      sortCategoryItems,
      getCategoryUnderlyingItemCount,
      getSetBadgeLabel: badgeLabel,
      getGearItemSubtitle,
      getCompactSetSubtitle,
      getGearItemProductPath,
      getLoadoutPath,
      getSetSectionLabel: sectionLabel,
      GEAR_SET_SEASON_FILTERS,
      getSetConfiguredWeightFormatted,
      formatMemberSeasonLabel,
      getLockerSetSections
    } = await import('../../utils/gearLedger')
    const { resolveGearOutboundLink } = await import('../../utils/formatters')

    const ListingHarness = defineComponent({
      components: {
        NuxtLink: defineComponent({
          props: ['to'],
          setup: (p, { slots }) => () => h('a', { href: p.to }, slots.default?.())
        }),
        InsightReader: defineComponent({ setup: () => () => null }),
        CategorySortDropdown: defineComponent({ setup: () => () => null })
      },
      setup() {
        return {
          activeMainTab: ref('loadouts'),
          gearSubMode: ref('loadouts'),
          gearInsights: ref([]),
          gearItems: ref([tent]),
          loadoutKits: ref([kit]),
          gearCategories: ref([]),
          cmsError: ref(null),
          resolveGearOutboundLink,
          selectedInsightCategory: ref('ALL'),
          insightSearchQuery: ref(''),
          selectedGearItemFilter: ref(null),
          selectedGearItemFilterName: ref(null),
          highlightedGearItemId: ref(null),
          DEFAULT_GEAR_HERO_IMAGE: '',
          insightCategories: [],
          CATEGORY_KEYWORDS: LOCKER_CATEGORY_KEYWORDS,
          filteredInsights: ref([]),
          resetInsightFilters: () => {},
          insightFilterRowRef: ref(null),
          lockerFilterRowRef: ref(null),
          insightScrollPos: ref('start'),
          lockerScrollPos: ref('start'),
          updateScrollPos: () => {},
          nudgeHorizontalScroll: () => {},
          selectedInsight: ref(null),
          isInsightReaderOpen: ref(false),
          openInsight: () => {},
          closeInsight: () => {},
          getRelatedInsights: () => [],
          getInsightsForItem: () => [],
          openReviewForItem: () => {},
          selectedLockerCategory: ref('ALL'),
          lockerSearchQuery: ref(''),
          isLockerFiltersOpen: ref(false),
          activeLockerFilterCount: ref(0),
          selectedLockerTypes: ref([]),
          lockerPackedOnly: ref(false),
          lockerReviewedOnly: ref(false),
          availableLockerTypes: ref([]),
          toggleLockerType: () => {},
          getLockerTypeLabel: (k: string) => k,
          resetLockerFilters: () => {},
          expandedItemLoadouts: ref({}),
          toggleItemLoadouts: () => {},
          isItemLoadoutsExpanded: () => false,
          getSetSeasonSelection: () => 'all',
          setSetSeasonSelection: () => {},
          GEAR_SET_SEASON_FILTERS,
          getSetConfiguredWeightFormatted,
          formatMemberSeasonLabel,
          getLockerSetSections,
          getCategoryWeightFormatted: () => '0 G',
          filteredLockerCategories: ref([]),
          lockerGearSets: ref([]),
          filteredLockerGearKits: ref([]),
          isGearKitsOpen: ref(false),
          totalLockerItemsCount: ref(1),
          lockerTotalWeightKg: ref('1.70'),
          navigateToGearItem: () => {},
          loadoutSeasonFilters: [
            { id: 'SPRING', name: 'Spring', icon: 'eco' },
            { id: 'SUMMER', name: 'Summer', icon: 'wb_sunny' },
            { id: 'AUTUMN', name: 'Autumn', icon: 'forest' },
            { id: 'WINTER', name: 'Winter', icon: 'ac_unit' }
          ],
          isLoadoutSeasonSelected: () => false,
          toggleLoadoutSeason: () => {},
          clearLoadoutSeasons: () => {},
          filteredLoadoutKits: ref([kit]),
          switchGearSubMode: () => {},
          getKitItemsCount: (k: any) => k.totalItemsCount,
          getCategoryUnderlyingItemCount,
          CATEGORY_SORT_OPTIONS,
          getCategorySortLabel,
          formatCategoryHeaderTitle,
          sortCategoryItems,
          getCategorySort: () => 'weight-asc',
          openSortMenuKey: ref(null),
          toggleSortMenu: () => {},
          selectCategorySort: () => {},
          getSetBadgeLabel: badgeLabel,
          getGearItemSubtitle,
          getCompactSetSubtitle,
          getGearItemProductPath,
          getLoadoutPath,
          getSetSectionLabel: sectionLabel
        }
      },
      render: renderFn
    })

    // Listing view: shows season selector + loadout grid cards linking to /gear/<slug>, hides detail view
    const listingHtml = await renderToString(createSSRApp(ListingHarness))
    expect(listingHtml).toContain('season-selector-widget')
    expect(listingHtml).toContain('loadout-listing-grid')
    expect(listingHtml).toContain('Autumn Solo')
    expect(listingHtml).toContain('href="/gear/loadouts/autumn-solo"')
    expect(listingHtml).toContain('INSPECT')
    expect(listingHtml).not.toContain('loadout-detail-view')
    expect(listingHtml).not.toContain('manifest-hero-card')
    expect(listingHtml).not.toContain('kits-list')
  })

  it('renders seasonal hammock set variations with season switcher and season-scoped loadouts', async () => {
    const { createSSRApp, defineComponent, h, ref } = await import('vue')
    const { renderToString } = await import('vue/server-renderer')

    const gearVuePath = resolve(__dirname, '../../pages/gear/locker.vue')
    const source = readFileSync(gearVuePath, 'utf-8')
    const { descriptor, errors } = parse(source, { filename: 'gear.vue' })
    expect(errors).toEqual([])
    const templateResult = compileTemplate({
      source: descriptor.template!.content,
      filename: 'gear.vue',
      id: 'gear-seasonal-ssr-test',
      compilerOptions: {
        mode: 'function',
        prefixIdentifiers: true
      }
    })
    expect(templateResult.errors).toEqual([])
    const vueRuntime = await import('vue')
    const renderFn = new Function('Vue', templateResult.code)(vueRuntime) as any

    const hammock: GearItem = { id: 'h1', name: 'Blackbird Hammock', brand: 'Warbonnet', category: 'shelter', weightGrams: 620 }
    const tarp: GearItem = { id: 'h2', name: 'SuperLight Tarp', brand: 'DD', category: 'shelter', weightGrams: 460 }
    const underquilt: GearItem = { id: 'h3', name: 'Revolt Underquilt', brand: 'EE', category: 'sleep', weightGrams: 540 }
    const foamPad: GearItem = { id: 'h4', name: 'Z Lite Foam Pad', brand: 'Therm-a-Rest', category: 'sleep', weightGrams: 410 }

    const hammockSet: GearSet = {
      id: 'hammock',
      slug: 'hammock-setup',
      name: 'Hammock Setup',
      category: 'shelter',
      specNote: 'Modular tree shelter with seasonal underside insulation',
      items: [hammock, tarp],
      seasonalItems: [
        { seasons: ['spring', 'autumn', 'winter'], item: underquilt, note: 'Cold-weather down quilt' },
        { seasons: ['summer'], item: foamPad, note: 'Summer bottom pad' }
      ]
    }

    const summerLoadout: Loadout = {
      id: 'summer-hammock',
      slug: 'summer-hammock',
      title: 'Summer Lake Hang',
      season: 'summer',
      tempRange: '12°C',
      items: [],
      gearSets: [{ gearSet: hammockSet, status: 'packed' }]
    }

    const autumnLoadout: Loadout = {
      id: 'autumn-hammock',
      slug: 'autumn-hammock',
      title: 'Autumn Ridge Hang',
      season: 'autumn',
      tempRange: '1°C',
      items: [],
      gearSets: [{ gearSet: hammockSet, status: 'packed' }]
    }

    const categories = convertGearItemsToCategories(
      [hammock, tarp, underquilt, foamPad],
      [],
      [summerLoadout, autumnLoadout],
      [hammockSet]
    )
    const hammockKitRows = convertGearSetsToCategoryItems(
      [hammockSet],
      [hammock, tarp, underquilt, foamPad],
      [],
      [summerLoadout, autumnLoadout]
    )
    const summerKit = convertLoadoutToKit(summerLoadout, [], [], [hammockSet])
    const autumnKit = convertLoadoutToKit(autumnLoadout, [], [], [hammockSet])

    const expanded = ref<Record<string, boolean>>({ 'set-hammock': true })
    const isHammockKitsOpen = ref(true)
    const selectedSetSeasons = ref<Record<string, string>>({})
    const gearSubMode = ref<'locker' | 'loadouts'>('locker')
    const activeLoadout = ref(summerKit)

    const {
      LOCKER_CATEGORY_KEYWORDS,
      filterLockerCategories: filterCats,
      computeLockerSummary: compSummary,
      getCategoryUnderlyingItemCount,
      CATEGORY_SORT_OPTIONS,
      getCategorySortLabel,
      formatCategoryHeaderTitle,
      sortCategoryItems,
      getSetBadgeLabel: badgeLabel,
      getGearItemSubtitle,
      getCompactSetSubtitle,
      getGearItemProductPath,
      getLoadoutPath,
      getSetSectionLabel: sectionLabel,
      GEAR_SET_SEASON_FILTERS,
      getSetConfiguredWeightFormatted,
      formatMemberSeasonLabel,
      getLockerSetSections
    } = await import('../../utils/gearLedger')
    const { resolveGearOutboundLink } = await import('../../utils/formatters')

    const SeasonalGearHarness = defineComponent({
      components: {
        NuxtLink: defineComponent({
          props: ['to'],
          setup: (_p, { slots }) => () => h('a', slots.default?.())
        }),
        InsightReader: defineComponent({ setup: () => () => null })
      },
      setup() {
        const filteredLockerCategories = ref(filterCats(categories, 'ALL', ''))
        const lockerSummary = compSummary(filteredLockerCategories.value)
        return {
          activeMainTab: ref('loadouts'),
          gearSubMode,
          gearInsights: ref([]),
          gearItems: ref([hammock, tarp, underquilt, foamPad]),
          loadoutKits: ref([summerKit, autumnKit]),
          gearCategories: ref(categories),
          cmsError: ref(null),
          resolveGearOutboundLink,
          selectedInsightCategory: ref('ALL'),
          insightSearchQuery: ref(''),
          selectedGearItemFilter: ref(null),
          selectedGearItemFilterName: ref(null),
          highlightedGearItemId: ref(null),
          DEFAULT_GEAR_HERO_IMAGE: '',
          insightCategories: [],
          CATEGORY_KEYWORDS: LOCKER_CATEGORY_KEYWORDS,
          filteredInsights: ref([]),
          resetInsightFilters: () => {},
          insightFilterRowRef: ref(null),
          lockerFilterRowRef: ref(null),
          loadoutCardsRowRef: ref(null),
          insightScrollPos: ref('start'),
          lockerScrollPos: ref('start'),
          loadoutScrollPos: ref('start'),
          updateScrollPos: () => {},
          nudgeHorizontalScroll: () => {},
          selectedInsight: ref(null),
          isInsightReaderOpen: ref(false),
          openInsight: () => {},
          closeInsight: () => {},
          getRelatedInsights: () => [],
          getInsightsForItem: () => [],
          openReviewForItem: () => {},
          selectedLockerCategory: ref('ALL'),
          lockerSearchQuery: ref(''),
          isLockerFiltersOpen: ref(false),
          activeLockerFilterCount: ref(0),
          selectedLockerTypes: ref([]),
          lockerPackedOnly: ref(false),
          lockerReviewedOnly: ref(false),
          availableLockerTypes: ref([]),
          toggleLockerType: () => {},
          getLockerTypeLabel: (k: string) => k,
          resetLockerFilters: () => {},
          expandedItemLoadouts: expanded,
          toggleItemLoadouts: (id: string | number) => {
            const k = String(id)
            expanded.value[k] = !expanded.value[k]
          },
          isItemLoadoutsExpanded: (id: string | number) => Boolean(expanded.value[String(id)]),
          getSetSeasonSelection: (id: string | number) => selectedSetSeasons.value[String(id)] || 'all',
          setSetSeasonSelection: (id: string | number, season: string) => {
            selectedSetSeasons.value[String(id)] = season
          },
          GEAR_SET_SEASON_FILTERS,
          getSetConfiguredWeightFormatted,
          formatMemberSeasonLabel,
          getLockerSetSections,
          getCategoryWeightFormatted: () => '2.03 KG',
          lockerCategoryFilters: [],
          filteredLockerCategories,
          lockerGearSets: ref(hammockKitRows),
          filteredLockerGearKits: ref(hammockKitRows),
          isGearKitsOpen: isHammockKitsOpen,
          isGearKitsExpanded: isHammockKitsOpen,
          totalLockerItemsCount: ref(lockerSummary.itemCount),
          lockerTotalWeightKg: ref(lockerSummary.totalWeightKg),
          navigateToGearItem: () => {},
          loadoutSeasonFilters: [],
          isLoadoutSeasonSelected: () => false,
          toggleLoadoutSeason: () => {},
          clearLoadoutSeasons: () => {},
          filteredLoadoutKits: ref([summerKit, autumnKit]),
          selectLoadoutById: () => {},
          activeLoadout,
          getKitItemsCount: (k: any) => k.totalItemsCount,
          totalPackedItems: ref(3),
          copyNotification: ref(false),
          copyLoadoutManifest: () => {},
          getCategoryUnderlyingItemCount,
          CATEGORY_SORT_OPTIONS,
          getCategorySortLabel,
          formatCategoryHeaderTitle,
          sortCategoryItems,
          getCategorySort: () => 'weight-asc',
          setCategorySort: () => {},
          onCategorySortChange: () => {},
          openSortMenuKey: ref(null),
          toggleSortMenu: () => {},
          selectCategorySort: () => {},
          getSetBadgeLabel: badgeLabel,
          getGearItemSubtitle,
          getCompactSetSubtitle,
          getGearItemProductPath,
          getLoadoutPath,
          getSetSectionLabel: sectionLabel
        }
      },
      render: renderFn
    })

    // 1. Locker default ('all'): displays both Core Kit and Seasonal Variations with seasonal pills
    const allSeasonsHtml = await renderToString(createSSRApp(SeasonalGearHarness))
    expect(allSeasonsHtml).toContain('Hammock Setup')
    expect(allSeasonsHtml).toContain('SEASONAL')
    expect(allSeasonsHtml).toContain('CORE KIT (ALL SEASONS • 2)')
    expect(allSeasonsHtml).toContain('SEASONAL VARIATIONS (ALL VARIATIONS • 2)')
    expect(allSeasonsHtml).toContain('Revolt Underquilt')
    expect(allSeasonsHtml).toContain('Z Lite Foam Pad')
    expect(allSeasonsHtml).toContain('SPRING')
    expect(allSeasonsHtml).toContain('AUTUMN')
    expect(allSeasonsHtml).toContain('WINTER')
    expect(allSeasonsHtml).toContain('SUMMER')

    // 2. Locker seasonal toggle ('summer'): Hammock Setup shows Foam Pad (h4, 1.5 kg) and hides Underquilt (h3) inside its kit drawer
    selectedSetSeasons.value['set-hammock'] = 'summer'
    const summerPreviewHtml = await renderToString(createSSRApp(SeasonalGearHarness))
    expect(summerPreviewHtml).toContain('SEASONAL VARIATIONS (SUMMER • 1)')
    expect(summerPreviewHtml).toContain('id="kit-member-set-hammock-h4"')
    expect(summerPreviewHtml).not.toContain('id="kit-member-set-hammock-h3"')
    expect(summerPreviewHtml).toContain('1.5 kg')

    // 3. Field Loadouts auto-scope Hammock Setup to the active loadout's season (in LoadoutDetailView.vue)
    const loadoutDetailPath = resolve(__dirname, '../../components/gear/LoadoutDetailView.vue')
    const loadoutDetailSource = readFileSync(loadoutDetailPath, 'utf-8')
    const { descriptor: detailDesc } = parse(loadoutDetailSource, { filename: 'LoadoutDetailView.vue' })
    const detailTemplateResult = compileTemplate({
      source: detailDesc.template!.content,
      filename: 'LoadoutDetailView.vue',
      id: 'loadout-seasonal-detail-test',
      compilerOptions: {
        mode: 'function',
        prefixIdentifiers: true
      }
    })
    const detailRenderFn = new Function('Vue', detailTemplateResult.code)(vueRuntime) as any

    const SeasonalLoadoutHarness = defineComponent({
      components: {
        NuxtLink: defineComponent({
          props: ['to'],
          setup: (p, { slots }) => () => h('a', { href: p.to }, slots.default?.())
        })
      },
      setup() {
        return {
          loadout: activeLoadout,
          totalPackedItems: 1,
          copyNotification: ref(false),
          copyLoadoutManifest: () => {},
          formatCategoryHeaderTitle,
          getCategoryUnderlyingItemCount,
          getCategoryWeightFormatted: (items: any[]) => `${items.reduce((s, i) => s + i.weightGrams, 0)} G`,
          getCategorySort: () => 'weight-asc',
          openSortMenuKey: ref(null),
          toggleSortMenu: () => {},
          selectCategorySort: () => {},
          sortCategoryItems,
          isItemLoadoutsExpanded: (id: string | number) => Boolean(expanded.value[String(id)]),
          toggleItemLoadouts: () => {},
          getInsightsForItem: () => [],
          getCompactSetSubtitle,
          formatMemberSeasonLabel,
          getGearItemSubtitle,
          getGearItemProductPath,
          getLoadoutPath,
          getSetSectionLabel: sectionLabel,
          emit: () => {}
        }
      },
      render: detailRenderFn
    })

    expanded.value[`kit-${summerKit.id}-set-hammock`] = true
    const summerKitHtml = await renderToString(createSSRApp(SeasonalLoadoutHarness))
    expect(summerKitHtml).toContain('Z Lite Foam Pad')
    expect(summerKitHtml).not.toContain('Revolt Underquilt')

    activeLoadout.value = autumnKit
    expanded.value[`kit-${autumnKit.id}-set-hammock`] = true
    const autumnKitHtml = await renderToString(createSSRApp(SeasonalLoadoutHarness))
    expect(autumnKitHtml).toContain('Revolt Underquilt')
    expect(autumnKitHtml).not.toContain('Z Lite Foam Pad')
  })
})
