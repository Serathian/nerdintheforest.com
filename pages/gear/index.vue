<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue'
import {
  type LoadoutKit,
  type GearInsight
} from '~/data/mockGearData'
import { useNitfCms } from '~/composables/useNitfCms'
import {
  LOCKER_CATEGORY_KEYWORDS,
  filterLockerCategories,
  getAvailableLockerGearTypes,
  computeLockerSummary,
  getCategoryUnderlyingItemCount,
  CATEGORY_SORT_OPTIONS,
  getCategorySortLabel,
  formatCategoryHeaderTitle,
  sortCategoryItems,
  type CategorySortOption,
  findParentSetForGearItem,
  getSetBadgeLabel,
  getGearItemSubtitle,
  getCompactSetSubtitle,
  getGearItemProductPath,
  getSetSectionLabel,
  GEAR_SET_SEASON_FILTERS,
  getSetConfiguredWeightFormatted,
  formatMemberSeasonLabel,
  getLockerSetSections,
  formatLoadoutManifestMarkdown
} from '~/utils/gearLedger'
import { resolveGearOutboundLink } from '~/utils/formatters'

const { gearItems, gearTypes, gearInsights, loadoutKits, gearCategories, lockerGearSets, error: cmsError, fetchGear } = useNitfCms()

await useAsyncData('nitf-gear-ledger', () => fetchGear())

useHead({
  title: 'Backcountry Gear Ledger — Nerd in the Forest',
  meta: [
    {
      name: 'description',
      content: 'Tested equipment inventory, seasonal Nordic kits, durability observations, and field survival gear insights.'
    },
    { property: 'og:title', content: 'Backcountry Gear Ledger — Nerd in the Forest' },
    { property: 'og:description', content: 'Surveyed equipment inventory, weights, and field gear reviews.' }
  ]
})

const route = useRoute()
const router = useRouter()

// Two Main Ledger Tabs: 'insights' (Reviews) vs 'loadouts' (My Gear)
type MainTab = 'insights' | 'loadouts'
const activeMainTab = ref<MainTab>(
  route.query.tab === 'gear' || Boolean(route.query.loadout) ? 'loadouts' : 'insights'
)

// INSIGHTS TAB STATE
const selectedInsightCategory = ref('ALL')
const insightSearchQuery = ref('')
const selectedGearItemFilter = ref<string | null>(null)
const highlightedGearItemId = ref<string | null>(null)
const DEFAULT_GEAR_HERO_IMAGE = 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&w=1000&q=80'

const GEAR_CATEGORY_FILTERS = [
  { id: 'SHELTER', label: 'Tents & Shelters' },
  { id: 'SLEEP', label: 'Bags, Quilts & Pads' },
  { id: 'COOK', label: 'Stoves & Cookware' },
  { id: 'WATER', label: 'Filters & Hydration' },
  { id: 'PACK', label: 'Packs & Carry' },
  { id: 'APPAREL', label: 'Apparel & Footwear' },
  { id: 'NAVIGATION & TOOLS', label: 'Tools & Navigation' },
  { id: 'ELECTRONICS', label: 'Power & Electronics' },
  { id: 'FIELD REPAIR & HYGIENE', label: 'Repair & Hygiene' }
]

const insightCategories = [
  { id: 'ALL', label: 'All Gear' },
  ...GEAR_CATEGORY_FILTERS
]

const CATEGORY_KEYWORDS = LOCKER_CATEGORY_KEYWORDS

function getInsightGearCategory(insight: GearInsight): string {
  if (insight.gearCategoryLabel) return insight.gearCategoryLabel
  const catTelemetry = insight.telemetry?.find(t => t.label === 'CATEGORY')
  return catTelemetry?.value || ''
}

const selectedGearItemFilterName = computed(() => {
  if (!selectedGearItemFilter.value) return null
  const foundItem = gearItems.value.find(i => String(i.id) === String(selectedGearItemFilter.value))
  if (foundItem) return `${foundItem.brand} ${foundItem.name}`.trim()
  const foundInsight = gearInsights.value.find(i => String(i.gearItemId) === String(selectedGearItemFilter.value))
  return foundInsight?.gearItemName || 'Selected Gear'
})

const filteredInsights = computed<GearInsight[]>(() => {
  const query = insightSearchQuery.value.trim().toLowerCase()
  return gearInsights.value.filter(i => {
    const itemCat = getInsightGearCategory(i)
    const matchesCategory =
      selectedInsightCategory.value === 'ALL' ||
      itemCat === selectedInsightCategory.value ||
      i.category === selectedInsightCategory.value
    const matchesGearItem = !selectedGearItemFilter.value || String(i.gearItemId) === String(selectedGearItemFilter.value)

    if (!matchesCategory || !matchesGearItem) return false
    if (!query) return true

    const keywords = CATEGORY_KEYWORDS[itemCat] || []
    const searchableText = [
      i.title,
      i.gearItemName,
      i.equipmentTested,
      i.summary,
      i.verdict,
      itemCat,
      i.category,
      ...(i.observations || []),
      ...keywords
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()

    return query.split(/\s+/).every(term => searchableText.includes(term))
  })
})

function resetInsightFilters() {
  selectedInsightCategory.value = 'ALL'
  insightSearchQuery.value = ''
  selectedGearItemFilter.value = null
}

const insightFilterRowRef = ref<HTMLElement | null>(null)
const loadoutCardsRowRef = ref<HTMLElement | null>(null)
const insightScrollPos = ref<'start' | 'mid' | 'end'>('start')
const loadoutScrollPos = ref<'start' | 'mid' | 'end'>('start')

function updateScrollPos(el: HTMLElement | null, target: 'insight' | 'loadout') {
  if (!el) return
  const maxScroll = el.scrollWidth - el.clientWidth
  let state: 'start' | 'mid' | 'end' = 'start'
  if (maxScroll <= 4) {
    state = 'end'
  } else if (el.scrollLeft <= 6) {
    state = 'start'
  } else if (el.scrollLeft >= maxScroll - 6) {
    state = 'end'
  } else {
    state = 'mid'
  }
  if (target === 'insight') insightScrollPos.value = state
  else loadoutScrollPos.value = state
}

function nudgeHorizontalScroll(el: HTMLElement | null, direction: 'left' | 'right' = 'right', target?: 'insight' | 'loadout') {
  if (!el || typeof el.scrollBy !== 'function') return
  const amount = direction === 'right' ? 200 : -200
  el.scrollBy({ left: amount, behavior: 'smooth' })
  if (target) {
    setTimeout(() => updateScrollPos(el, target), 220)
  }
}

// Full Review Reader Modal State
const selectedInsight = ref<GearInsight | null>(null)
const isInsightReaderOpen = ref(false)

function openInsight(insight: GearInsight) {
  selectedInsight.value = insight
  isInsightReaderOpen.value = true
  if (typeof window !== 'undefined') {
    router.replace({ query: { ...route.query, insight: insight.id } })
  }
}

function closeInsight() {
  isInsightReaderOpen.value = false
  selectedInsight.value = null
  if (typeof window !== 'undefined') {
    const q = { ...route.query }
    delete q.insight
    router.replace({ query: q })
  }
}

onMounted(async () => {
  if (typeof document !== 'undefined') {
    document.addEventListener('click', closeSortMenus)
    document.addEventListener('keydown', handleSortMenuKeydown)
  }
  await fetchGear()
  if (route.query.tab === 'gear') {
    activeMainTab.value = 'loadouts'
  }
  if (route.query.loadout) {
    activeMainTab.value = 'loadouts'
    gearSubMode.value = 'loadouts'
    selectLoadoutById(String(route.query.loadout))
  }
  if (route.query.insight) {
    const match = gearInsights.value.find(i => i.id === route.query.insight)
    if (match) {
      openInsight(match)
    }
  }
})

onUnmounted(() => {
  if (typeof document !== 'undefined') {
    document.removeEventListener('click', closeSortMenus)
    document.removeEventListener('keydown', handleSortMenuKeydown)
  }
})

/**
 * Returns ALL reviews linked to a given gear item (one item can have several reviews)
 */
function getInsightsForItem(item: any): GearInsight[] {
  if (!item || item.isSet) return []
  const itemIdStr = String(item.id)
  const byId = gearInsights.value.filter(i => {
    if (i.gearItemId && String(i.gearItemId) === itemIdStr) return true
    if (Array.isArray(item.insightIds) && item.insightIds.includes(i.id)) return true
    if (item.insightId && i.id === item.insightId) return true
    return false
  })
  if (byId.length > 0) return byId

  const lowerName = (item.name || '').toLowerCase()
  return gearInsights.value.filter(i => {
    const equip = (i.equipmentTested || '').toLowerCase()
    return (
      (lowerName.includes('akto') && equip.includes('akto')) ||
      (lowerName.includes('trangia') && equip.includes('trangia')) ||
      (lowerName.includes('xtherm') && equip.includes('xtherm')) ||
      (lowerName.includes('garberg') && equip.includes('garberg')) ||
      (lowerName.includes('vandra') && equip.includes('vandra')) ||
      (lowerName.includes('repair') && equip.includes('repair'))
    )
  })
}

function getRelatedInsights(insight: GearInsight | null): GearInsight[] {
  if (!insight || !insight.gearItemId) return []
  return gearInsights.value.filter(
    i => String(i.gearItemId) === String(insight.gearItemId) && i.id !== insight.id
  )
}

function openReviewForItem(item: any) {
  const insights = getInsightsForItem(item)
  if (insights.length === 1) {
    openInsight(insights[0])
  } else if (insights.length > 1) {
    selectedGearItemFilter.value = String(item.id)
    selectedInsightCategory.value = 'ALL'
    activeMainTab.value = 'insights'
  }
}

// =========================================================================
// MY GEAR TAB: DUAL-MODE (EQUIPMENT LOCKER vs FIELD LOADOUTS BROWSER)
// =========================================================================
type GearSubMode = 'locker' | 'loadouts'
const gearSubMode = ref<GearSubMode>('locker')

// 1. EQUIPMENT LOCKER STATE (Master Gear Catalog with Collapsible Type-Tag Filters & Search)
const lockerSearchQuery = ref('')
const isLockerFiltersOpen = ref(false)
const selectedLockerTypes = ref<string[]>([])
const lockerPackedOnly = ref(false)
const lockerReviewedOnly = ref(false)
const expandedItemLoadouts = ref<Record<string, boolean>>({})
const selectedSetSeasons = ref<Record<string, string>>({})
const categorySortOrders = ref<Record<string, CategorySortOption>>({})
const openSortMenuKey = ref<string | null>(null)

function getCategorySort(key: string): CategorySortOption {
  return categorySortOrders.value[key] || 'weight-asc'
}

function setCategorySort(key: string, value: string) {
  const valid = CATEGORY_SORT_OPTIONS.some(opt => opt.id === value)
  categorySortOrders.value[key] = valid ? (value as CategorySortOption) : 'weight-asc'
}

function toggleSortMenu(key: string) {
  openSortMenuKey.value = openSortMenuKey.value === key ? null : key
}

function selectCategorySort(key: string, value: CategorySortOption) {
  setCategorySort(key, value)
  openSortMenuKey.value = null
}

function closeSortMenus() {
  openSortMenuKey.value = null
}

function handleSortMenuKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && openSortMenuKey.value !== null) {
    openSortMenuKey.value = null
  }
}

const availableLockerTypes = computed(() =>
  getAvailableLockerGearTypes(gearCategories.value, gearTypes.value)
)

const activeLockerFilterCount = computed(
  () =>
    selectedLockerTypes.value.length +
    (lockerPackedOnly.value ? 1 : 0) +
    (lockerReviewedOnly.value ? 1 : 0)
)

function toggleLockerType(typeKey: string) {
  const idx = selectedLockerTypes.value.indexOf(typeKey)
  if (idx >= 0) {
    selectedLockerTypes.value = selectedLockerTypes.value.filter(k => k !== typeKey)
  } else {
    selectedLockerTypes.value = [...selectedLockerTypes.value, typeKey]
  }
}

function getLockerTypeLabel(typeKey: string): string {
  const found = availableLockerTypes.value.find(t => t.key === typeKey)
  if (found) return found.label
  const cmsFound = gearTypes.value.find(t => t.slug === typeKey)
  return cmsFound?.name || typeKey
}

function resetLockerFilters() {
  selectedLockerTypes.value = []
  lockerPackedOnly.value = false
  lockerReviewedOnly.value = false
  lockerSearchQuery.value = ''
}

function getSetSeasonSelection(setRowId: string | number): string {
  return selectedSetSeasons.value[String(setRowId)] || 'all'
}

function setSetSeasonSelection(setRowId: string | number, season: string) {
  selectedSetSeasons.value[String(setRowId)] = season
}

function toggleItemLoadouts(itemId: string | number) {
  const key = String(itemId)
  expandedItemLoadouts.value[key] = !expandedItemLoadouts.value[key]
}

function isItemLoadoutsExpanded(itemId: string | number): boolean {
  return Boolean(expandedItemLoadouts.value[String(itemId)])
}

function getCategoryWeightFormatted(items: any[]): string {
  const grams = (items || []).reduce((sum, item) => sum + (Number(item.weightGrams) || 0), 0)
  if (grams >= 1000) {
    return `${(grams / 1000).toFixed(2)} KG`
  }
  return `${Math.round(grams)} G`
}

const filteredLockerCategories = computed(() =>
  filterLockerCategories(
    gearCategories.value,
    'ALL',
    lockerSearchQuery.value,
    {
      selectedTypes: selectedLockerTypes.value,
      packedOnly: lockerPackedOnly.value,
      reviewedOnly: lockerReviewedOnly.value,
      isItemReviewed: (item) => getInsightsForItem(item).length > 0
    }
  )
)

const isGearKitsOpen = ref(false)

const filteredLockerGearKits = computed(() => {
  if (!lockerGearSets.value.length) return []
  const filtered = filterLockerCategories(
    [{ name: 'GEAR KITS', items: lockerGearSets.value }],
    'ALL',
    lockerSearchQuery.value,
    {
      selectedTypes: selectedLockerTypes.value,
      packedOnly: lockerPackedOnly.value,
      reviewedOnly: lockerReviewedOnly.value,
      isItemReviewed: (item) => getInsightsForItem(item).length > 0
    }
  )
  return filtered[0]?.items || []
})

const isGearKitsExpanded = computed(
  () =>
    isGearKitsOpen.value ||
    (filteredLockerCategories.value.length === 0 && filteredLockerGearKits.value.length > 0)
)

const lockerSummary = computed(() => computeLockerSummary(filteredLockerCategories.value))

const totalLockerItemsCount = computed(() => lockerSummary.value.itemCount)

const lockerReviewedCount = computed(() => {
  const reviewedIds = new Set<string>()
  filteredLockerCategories.value.forEach(cat => {
    cat.items.forEach(item => {
      if (item.isSet && item.members) {
        item.members.forEach(member => {
          if (getInsightsForItem(member).length > 0) reviewedIds.add(String(member.id))
        })
      } else if (getInsightsForItem(item).length > 0) {
        reviewedIds.add(String(item.id))
      }
    })
  })
  return reviewedIds.size
})

const lockerTotalWeightKg = computed(() => lockerSummary.value.totalWeightKg)

async function navigateToGearItem(gearItemId?: string) {
  if (!gearItemId) return
  closeInsight()
  activeMainTab.value = 'loadouts'
  gearSubMode.value = 'locker'
  resetLockerFilters()

  const targetId = String(gearItemId)
  expandedItemLoadouts.value[targetId] = true
  highlightedGearItemId.value = targetId

  await nextTick()
  if (typeof document !== 'undefined') {
    const el = document.getElementById(`gear-item-${targetId}`)
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }
  setTimeout(() => {
    if (highlightedGearItemId.value === targetId) {
      highlightedGearItemId.value = null
    }
  }, 2600)
}

// 2. FIELD LOADOUTS BROWSER STATE (Multi-Loadout per Season)
type LoadoutSeasonFilter = 'ALL' | 'SPRING' | 'SUMMER' | 'AUTUMN' | 'WINTER'
interface SeasonFilterStop {
  id: LoadoutSeasonFilter
  name: string
  icon: string
}

const loadoutSeasonFilters: SeasonFilterStop[] = [
  { id: 'ALL', name: 'All Seasons', icon: 'layers' },
  { id: 'SPRING', name: 'Spring', icon: 'eco' },
  { id: 'SUMMER', name: 'Summer', icon: 'wb_sunny' },
  { id: 'AUTUMN', name: 'Autumn', icon: 'forest' },
  { id: 'WINTER', name: 'Winter', icon: 'ac_unit' }
]

const selectedLoadoutSeason = ref<LoadoutSeasonFilter>('ALL')
const selectedLoadoutId = ref<string>('')

function getLoadoutCountBySeason(season: LoadoutSeasonFilter): number {
  if (season === 'ALL') return loadoutKits.value.length
  return loadoutKits.value.filter(k => k.season === season).length
}

const filteredLoadoutKits = computed<LoadoutKit[]>(() => {
  if (selectedLoadoutSeason.value === 'ALL') {
    return loadoutKits.value
  }
  return loadoutKits.value.filter(k => k.season === selectedLoadoutSeason.value)
})

function selectLoadoutSeason(season: LoadoutSeasonFilter) {
  selectedLoadoutSeason.value = season
  const matches = season === 'ALL'
    ? loadoutKits.value
    : loadoutKits.value.filter(k => k.season === season)
  if (matches.length > 0 && !matches.some(k => k.id === selectedLoadoutId.value)) {
    selectedLoadoutId.value = matches[0].id
  }
}

function selectLoadoutById(loadoutIdOrSlug: string) {
  gearSubMode.value = 'loadouts'
  const match = loadoutKits.value.find(
    k => k.id === loadoutIdOrSlug || k.slug === loadoutIdOrSlug
  )
  if (match) {
    selectedLoadoutSeason.value = 'ALL'
    selectedLoadoutId.value = match.id
    if (typeof window !== 'undefined') {
      router.replace({ query: { ...route.query, tab: 'gear', loadout: match.slug || match.id } })
    }
  }
}

const activeLoadout = computed<LoadoutKit | null>(() => {
  const list = filteredLoadoutKits.value.length > 0 ? filteredLoadoutKits.value : loadoutKits.value
  if (list.length === 0) return null
  return list.find(k => k.id === selectedLoadoutId.value || k.slug === selectedLoadoutId.value) || list[0]
})

function getKitItemsCount(kit: LoadoutKit): number {
  if (kit.totalItemsCount != null) return kit.totalItemsCount
  let count = 0
  kit.categories.forEach(c => {
    count += c.items.length
  })
  return count
}

const totalPackedItems = computed(() => {
  if (!activeLoadout.value) return 0
  return getKitItemsCount(activeLoadout.value)
})

const computedTotalWeightKg = computed(() => {
  if (!activeLoadout.value) return '0.00'
  let grams = 0
  activeLoadout.value.categories.forEach(cat => {
    cat.items.forEach(item => {
      grams += item.weightGrams
    })
  })
  return (grams / 1000).toFixed(2)
})

const copyNotification = ref(false)
async function copyLoadoutManifest() {
  if (typeof window === 'undefined' || !activeLoadout.value) return
  const markdown = formatLoadoutManifestMarkdown(activeLoadout.value)

  try {
    if (navigator && navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(markdown)
    }
  } catch (_) {
    // Graceful fallback for environments without clipboard permissions
  }

  copyNotification.value = true
  setTimeout(() => {
    copyNotification.value = false
  }, 2400)
}
</script>

<template>
  <div class="gear-page">
    <div class="gear-container">
      <!-- Section Header -->
      <header class="gear-header">
        <h1 class="gear-title font-serif">Gear Ledger</h1>
        <p class="gear-intro font-serif">
          Surveyed backcountry equipment, seasonal kits, durability logs, and field reviews linked directly to every piece of gear carried.
        </p>

      </header>

      <!-- TWO PRIMARY LEDGER TABS (Grown to take up full screen viewport) -->
      <nav class="primary-ledger-tabs-shelf font-mono" aria-label="Gear Ledger Navigation">
        <button
          :class="['primary-ledger-tab', { active: activeMainTab === 'insights' }]"
          type="button"
          @click="activeMainTab = 'insights'"
        >
          <div class="tab-content-wrap">
            <span class="material-symbols-outlined tab-icon">insights</span>
            <span class="tab-label">GEAR INSIGHTS</span>
            <span class="tab-badge">{{ gearInsights.length }}</span>
          </div>
        </button>

        <button
          :class="['primary-ledger-tab', { active: activeMainTab === 'loadouts' }]"
          type="button"
          @click="activeMainTab = 'loadouts'"
        >
          <div class="tab-content-wrap">
            <span class="material-symbols-outlined tab-icon">backpack</span>
            <span class="tab-label">MY GEAR</span>
            <span class="tab-badge">{{ gearItems.length }}</span>
          </div>
        </button>
      </nav>

      <!-- SEPARATE PAGE CONTENT AREA (Top border edge defining the page) -->
      <div class="ledger-page-content">
        <!-- ===================================================================== -->
        <!-- TAB 1: GEAR INSIGHTS VIEW (REVIEWS)                                   -->
        <!-- ===================================================================== -->
        <main v-if="activeMainTab === 'insights'" class="insights-view">
        <!-- Insights Header Card (Flush with tab shelf) -->
        <div class="insights-header-card">
          <!-- Telemetry Summary Banner -->
          <div class="insights-telemetry-banner">
            <div class="banner-stat">
              <span class="banner-stat-value font-mono">{{ gearInsights.length }}</span>
              <span class="banner-stat-label font-mono">REVIEWS LOGGED</span>
            </div>
            <div class="banner-divider" />
            <div class="banner-stat">
              <span class="banner-stat-value font-mono">{{ gearItems.length }}</span>
              <span class="banner-stat-label font-mono">GEAR ITEMS</span>
            </div>
          </div>

          <div class="header-card-divider" />

          <!-- Search Bar for Gear Reviews -->
          <div class="insight-search-bar">
            <span class="material-symbols-outlined search-icon">search</span>
            <input
              v-model="insightSearchQuery"
              type="search"
              class="insight-search-input font-mono"
              placeholder="Search tents, sleeping bags, stoves, packs, tools, or brands..."
              aria-label="Search gear reviews"
            />
            <button
              v-if="insightSearchQuery"
              type="button"
              class="insight-search-clear"
              aria-label="Clear search"
              @click="insightSearchQuery = ''"
            >
              <span class="material-symbols-outlined text-[15px]">close</span>
            </button>
          </div>

          <!-- Equipment Category Filter Chips with Subtle Edge Fade & Whisper Chevron -->
          <div class="filter-scroll-shell">
            <button
              v-if="insightScrollPos !== 'start'"
              type="button"
              class="filter-edge-hint left"
              aria-label="Scroll filters left"
              @click="nudgeHorizontalScroll(insightFilterRowRef, 'left', 'insight')"
            >
              <span class="material-symbols-outlined">chevron_left</span>
            </button>
            <div
              ref="insightFilterRowRef"
              :class="[
                'insight-filter-chips-row scroll-hint-x',
                {
                  'scrolled-mid': insightScrollPos === 'mid',
                  'scrolled-end': insightScrollPos === 'end'
                }
              ]"
              @scroll="updateScrollPos(insightFilterRowRef, 'insight')"
            >
              <button
                v-for="cat in insightCategories"
                :key="cat.id"
                :class="['insight-filter-chip font-mono', { active: selectedInsightCategory === cat.id }]"
                type="button"
                @click="selectedInsightCategory = cat.id"
              >
                {{ cat.label }}
              </button>
            </div>
            <button
              v-if="insightScrollPos !== 'end'"
              type="button"
              class="filter-edge-hint right"
              aria-label="Scroll filters right"
              @click="nudgeHorizontalScroll(insightFilterRowRef, 'right', 'insight')"
            >
              <span class="material-symbols-outlined">chevron_right</span>
            </button>
          </div>

          <!-- Active Gear Item Filter Banner (when viewing all reviews for a specific gear item) -->
          <div
            v-if="selectedGearItemFilter"
            class="active-gear-filter-banner font-mono"
          >
            <div class="filter-banner-left">
              <span class="material-symbols-outlined text-[14px] text-secondary">filter_alt</span>
              <span>SHOWING REVIEWS FOR: <strong>{{ selectedGearItemFilterName }}</strong></span>
            </div>
            <button
              type="button"
              class="clear-gear-filter-btn font-mono"
              @click="selectedGearItemFilter = null"
            >
              <span>SHOW ALL REVIEWS</span>
              <span class="material-symbols-outlined text-[13px]">close</span>
            </button>
          </div>
        </div>

        <!-- Empty State when no reviews match search/filter -->
        <div v-if="filteredInsights.length === 0" class="insights-empty-state font-mono">
          <span class="material-symbols-outlined empty-icon">manage_search</span>
          <p class="empty-title">
            {{
              gearInsights.length === 0
                ? (cmsError ? 'UNABLE TO REACH BASECAMP CMS' : 'NO GEAR REVIEWS PUBLISHED YET')
                : 'NO GEAR REVIEWS MATCH CURRENT FILTER'
            }}
          </p>
          <p class="empty-sub font-serif">
            {{
              gearInsights.length === 0
                ? (cmsError
                    ? 'Long-term gear reports will load once CMS connectivity is restored.'
                    : 'Long-term equipment field reports will appear here once published.')
                : 'Try searching for another item type (e.g. tent, stove, knife, pack) or reset the equipment filter.'
            }}
          </p>
          <button
            type="button"
            class="reset-filter-btn font-mono"
            @click="resetInsightFilters"
          >
            RESET SEARCH & FILTERS
          </button>
        </div>

        <!-- Insights Stream List (Minimal Ledger Cards) -->
        <div v-else class="insights-stream">
          <article
            v-for="insight in filteredInsights"
            :key="insight.id"
            class="ledger-card"
            @click="openInsight(insight)"
          >
            <!-- Card Thumbnail Hero -->
            <div class="card-hero-wrap">
              <img :src="insight.image || DEFAULT_GEAR_HERO_IMAGE" :alt="insight.title" class="card-hero-img" loading="lazy" />
              <div class="hero-overlay-tag font-mono">
                {{ insight.tag }}
              </div>
            </div>

            <!-- Card Body -->
            <div class="card-content">
              <div class="meta-row font-mono">
                <span class="meta-date">{{ insight.date }}</span>
                <span class="meta-sep">•</span>
                <span class="meta-read">{{ insight.readTime }}</span>
                <span class="meta-sep">•</span>
                <span class="meta-category">{{ insight.category }}</span>
              </div>

              <h2 class="card-headline font-serif">{{ insight.title }}</h2>

              <p class="card-excerpt font-serif">
                {{ insight.summary }}
              </p>

              <!-- Surveyor Tags / Key Telemetry Widgets -->
              <div class="card-tags-row">
                <span
                  v-for="t in insight.telemetry.slice(0, 2)"
                  :key="t.label"
                  class="tag-pill font-mono"
                >
                  <span class="material-symbols-outlined tag-icon">analytics</span>
                  <span>{{ t.label }}: <strong>{{ t.value }}</strong></span>
                </span>
                <span class="tag-pill font-mono">
                  <span class="material-symbols-outlined tag-icon">timer</span>
                  <span>{{ insight.duration }}</span>
                </span>
              </div>

              <!-- Footer Action: Linked Gear Item + Read Review -->
              <div class="card-footer">
                <button
                  type="button"
                  class="coord-tag gear-link-chip font-mono"
                  title="View this item in My Gear"
                  @click.stop="navigateToGearItem(insight.gearItemId)"
                >
                  <span class="material-symbols-outlined text-[13px]">backpack</span>
                  <span>{{ insight.gearItemName || insight.equipmentTested.split('(')[0].trim() }}</span>
                </button>
                <span class="read-action font-mono">
                  READ REVIEW <span class="material-symbols-outlined" style="font-size: 14px;">arrow_forward</span>
                </span>
              </div>
            </div>
          </article>
        </div>
      </main>

      <!-- ===================================================================== -->
      <!-- TAB 2: MY GEAR VIEW (EQUIPMENT LOCKER & MULTI-LOADOUT BROWSER)        -->
      <!-- ===================================================================== -->
      <main v-else-if="activeMainTab === 'loadouts'" class="loadouts-view">
        <!-- Dual-Mode Segmented Switcher: Equipment Locker vs Field Loadouts -->
        <div class="gear-submode-bar font-mono" role="tablist" aria-label="My Gear View Mode">
          <button
            type="button"
            role="tab"
            :aria-selected="gearSubMode === 'locker'"
            :class="['gear-submode-btn', { active: gearSubMode === 'locker' }]"
            @click="gearSubMode = 'locker'"
          >
            <span class="material-symbols-outlined text-[16px]">inventory_2</span>
            <span>EQUIPMENT LOCKER</span>
            <span class="submode-count">{{ gearItems.length }}</span>
          </button>

          <button
            type="button"
            role="tab"
            :aria-selected="gearSubMode === 'loadouts'"
            :class="['gear-submode-btn', { active: gearSubMode === 'loadouts' }]"
            @click="gearSubMode = 'loadouts'"
          >
            <span class="material-symbols-outlined text-[16px]">checklist_rtl</span>
            <span>FIELD LOADOUTS</span>
            <span class="submode-count">{{ loadoutKits.length }}</span>
          </button>
        </div>

        <!-- =============================================================== -->
        <!-- SUB-MODE A: EQUIPMENT LOCKER (MASTER CATALOG & CATEGORY FILTER) -->
        <!-- =============================================================== -->
        <template v-if="gearSubMode === 'locker'">
          <div class="locker-controls-card">
            <!-- Minimal Top Row: Search Bar + Filters Toggle + Item Count -->
            <div class="locker-search-row">
              <div class="insight-search-bar locker-search-bar">
                <span class="material-symbols-outlined search-icon">search</span>
                <input
                  v-model="lockerSearchQuery"
                  type="search"
                  class="insight-search-input font-mono"
                  placeholder="Search gear by name, brand, or type..."
                  aria-label="Search equipment locker"
                />
                <button
                  v-if="lockerSearchQuery"
                  type="button"
                  class="insight-search-clear"
                  aria-label="Clear locker search"
                  @click="lockerSearchQuery = ''"
                >
                  <span class="material-symbols-outlined text-[15px]">close</span>
                </button>
              </div>

              <div class="locker-search-actions">
                <button
                  type="button"
                  :class="['locker-filter-toggle-btn font-mono', { active: isLockerFiltersOpen || activeLockerFilterCount > 0 }]"
                  :aria-expanded="isLockerFiltersOpen"
                  aria-controls="locker-filter-panel"
                  @click="isLockerFiltersOpen = !isLockerFiltersOpen"
                >
                  <span class="material-symbols-outlined text-[15px]" aria-hidden="true">tune</span>
                  <span>FILTERS</span>
                  <span v-if="activeLockerFilterCount > 0" class="locker-filter-badge">{{ activeLockerFilterCount }}</span>
                </button>

                <div class="locker-summary-pill font-mono">
                  <strong>{{ totalLockerItemsCount }}</strong> {{ totalLockerItemsCount === 1 ? 'ITEM' : 'ITEMS' }}
                </div>
              </div>
            </div>

            <!-- Compact Active Filter Summary (when panel is collapsed) -->
            <div
              v-if="!isLockerFiltersOpen && activeLockerFilterCount > 0"
              class="locker-active-filters font-mono"
            >
              <button
                v-if="lockerPackedOnly"
                type="button"
                class="locker-active-chip"
                @click="lockerPackedOnly = false"
              >
                <span>Packed in a kit</span>
                <span class="material-symbols-outlined text-[13px]" aria-hidden="true">close</span>
              </button>
              <button
                v-if="lockerReviewedOnly"
                type="button"
                class="locker-active-chip"
                @click="lockerReviewedOnly = false"
              >
                <span>Reviewed</span>
                <span class="material-symbols-outlined text-[13px]" aria-hidden="true">close</span>
              </button>
              <button
                v-for="typeKey in selectedLockerTypes"
                :key="typeKey"
                type="button"
                class="locker-active-chip"
                @click="toggleLockerType(typeKey)"
              >
                <span>{{ getLockerTypeLabel(typeKey) }}</span>
                <span class="material-symbols-outlined text-[13px]" aria-hidden="true">close</span>
              </button>
              <button
                type="button"
                class="locker-clear-inline"
                @click="resetLockerFilters"
              >
                Clear
              </button>
            </div>

            <!-- Collapsible Filter Drawer: Quick Status + Gear Type Tags -->
            <div
              v-if="isLockerFiltersOpen"
              id="locker-filter-panel"
              role="region"
              aria-label="Equipment locker filters"
              class="locker-filter-panel"
            >
              <div class="locker-filter-panel-head font-mono">
                <span class="locker-filter-panel-title">FILTER EQUIPMENT</span>
                <button
                  v-if="activeLockerFilterCount > 0 || lockerSearchQuery"
                  type="button"
                  class="locker-clear-inline"
                  @click="resetLockerFilters"
                >
                  Clear filters
                </button>
              </div>

              <div class="locker-filter-group">
                <span class="locker-filter-group-label font-mono">STATUS</span>
                <div class="locker-filter-chips-wrap">
                  <button
                    type="button"
                    :aria-pressed="lockerPackedOnly"
                    :class="['locker-type-chip font-mono', { active: lockerPackedOnly }]"
                    @click="lockerPackedOnly = !lockerPackedOnly"
                  >
                    <span class="material-symbols-outlined text-[14px]" aria-hidden="true">backpack</span>
                    <span>Packed in a kit</span>
                  </button>
                  <button
                    type="button"
                    :aria-pressed="lockerReviewedOnly"
                    :class="['locker-type-chip font-mono', { active: lockerReviewedOnly }]"
                    @click="lockerReviewedOnly = !lockerReviewedOnly"
                  >
                    <span class="material-symbols-outlined text-[14px]" aria-hidden="true">check_circle</span>
                    <span>Reviewed</span>
                  </button>
                </div>
              </div>

              <div class="locker-filter-group">
                <span class="locker-filter-group-label font-mono">GEAR TYPE</span>
                <div v-if="availableLockerTypes.length > 0" class="locker-filter-chips-wrap">
                  <button
                    v-for="gearType in availableLockerTypes"
                    :key="gearType.key"
                    type="button"
                    :aria-pressed="selectedLockerTypes.includes(gearType.key)"
                    :class="['locker-type-chip font-mono', { active: selectedLockerTypes.includes(gearType.key) }]"
                    @click="toggleLockerType(gearType.key)"
                  >
                    <span>{{ gearType.label }}</span>
                    <span class="locker-type-count">{{ gearType.count }}</span>
                  </button>
                </div>
                <p v-else class="locker-filter-empty-hint font-serif">
                  No gear types assigned in Basecamp CMS yet. Tag items with a Gear Type (e.g. Tent, Tarp, Knife) to filter here.
                </p>
              </div>
            </div>
          </div>

          <!-- Minimal Status Badge Legend -->
          <div class="gear-badge-legend font-mono" aria-label="Gear status badge legend">
            <span class="gear-legend-item">
              <span class="row-icon-badge packed" aria-hidden="true">
                <span class="material-symbols-outlined">backpack</span>
              </span>
              <span>Packed in a kit</span>
            </span>
            <span class="gear-legend-sep" aria-hidden="true">·</span>
            <span class="gear-legend-item">
              <span class="row-icon-badge reviewed" aria-hidden="true">
                <span class="material-symbols-outlined">check_circle</span>
              </span>
              <span>Reviewed</span>
            </span>
          </div>

          <!-- Categorized Master Equipment Inventory -->
          <div v-if="filteredLockerCategories.length === 0 && filteredLockerGearKits.length === 0" class="insights-empty-state font-mono">
            <span class="material-symbols-outlined empty-icon">inventory_2</span>
            <p class="empty-title">
              {{
                gearItems.length === 0
                  ? (cmsError ? 'UNABLE TO REACH BASECAMP CMS' : 'NO EQUIPMENT ITEMS CATALOGED YET')
                  : 'NO GEAR MATCHES CURRENT FILTER'
              }}
            </p>
            <p class="empty-sub font-serif">
              {{
                gearItems.length === 0
                  ? (cmsError
                      ? 'Master locker inventory will sync when Basecamp CMS is online.'
                      : 'Master locker equipment items will appear here once published.')
                  : 'Try clearing your search or active locker filters.'
              }}
            </p>
            <button
              v-if="gearItems.length > 0"
              type="button"
              class="reset-filter-btn font-mono"
              @click="resetLockerFilters"
            >
              RESET LOCKER FILTERS
            </button>
          </div>
          <div v-else class="kits-list">
            <!-- Dedicated Collapsible Gear Kits Section -->
            <section
              v-if="filteredLockerGearKits.length > 0"
              :class="[
                'kit-category-section',
                'gear-kits-section',
                {
                  'is-collapsed': !isGearKitsExpanded,
                  'sort-menu-open': openSortMenuKey === 'locker-gear-kits'
                }
              ]"
            >
              <div class="category-header font-mono">
                <button
                  type="button"
                  class="category-collapse-trigger font-mono"
                  :aria-expanded="isGearKitsExpanded"
                  aria-controls="locker-gear-kits-panel"
                  @click="isGearKitsOpen = !isGearKitsOpen"
                >
                  <span class="material-symbols-outlined gear-kits-icon" aria-hidden="true">layers</span>
                  <h3 class="category-title">Gear Kits</h3>
                  <span class="category-header-sep" aria-hidden="true">-</span>
                  <span class="category-item-count">
                    {{ filteredLockerGearKits.length }} {{ filteredLockerGearKits.length === 1 ? 'Kit' : 'Kits' }}
                  </span>
                </button>

                <div class="category-header-right">
                  <div v-if="isGearKitsExpanded" class="category-sort-control" @click.stop>
                    <button
                      type="button"
                      :class="['category-sort-btn font-mono', { open: openSortMenuKey === 'locker-gear-kits' }]"
                      aria-haspopup="listbox"
                      :aria-expanded="openSortMenuKey === 'locker-gear-kits'"
                      aria-label="Sort Gear Kits"
                      @click="toggleSortMenu('locker-gear-kits')"
                    >
                      <span class="material-symbols-outlined category-sort-icon" aria-hidden="true">swap_vert</span>
                      <span class="category-sort-label">{{ getCategorySortLabel(getCategorySort('locker-gear-kits')) }}</span>
                      <span :class="['material-symbols-outlined category-sort-chevron', { rotated: openSortMenuKey === 'locker-gear-kits' }]" aria-hidden="true">expand_more</span>
                    </button>

                    <Transition name="sort-menu">
                      <div
                        v-if="openSortMenuKey === 'locker-gear-kits'"
                        class="category-sort-menu font-mono"
                        role="listbox"
                        aria-label="Sort Gear Kits options"
                      >
                        <button
                          v-for="opt in CATEGORY_SORT_OPTIONS"
                          :key="opt.id"
                          type="button"
                          role="option"
                          :aria-selected="getCategorySort('locker-gear-kits') === opt.id"
                          :class="['category-sort-option', { active: getCategorySort('locker-gear-kits') === opt.id }]"
                          @click="selectCategorySort('locker-gear-kits', opt.id)"
                        >
                          <span>{{ opt.label }}</span>
                          <span v-if="getCategorySort('locker-gear-kits') === opt.id" class="material-symbols-outlined category-sort-check" aria-hidden="true">check</span>
                        </button>
                      </div>
                    </Transition>
                  </div>

                  <button
                    type="button"
                    class="category-collapse-icon-btn"
                    :aria-expanded="isGearKitsExpanded"
                    aria-controls="locker-gear-kits-panel"
                    :aria-label="isGearKitsExpanded ? 'Collapse Gear Kits' : 'Expand Gear Kits'"
                    @click="isGearKitsOpen = !isGearKitsOpen"
                  >
                    <span :class="['material-symbols-outlined category-collapse-chevron', { rotated: isGearKitsExpanded }]" aria-hidden="true">expand_more</span>
                  </button>
                </div>
              </div>

              <div v-if="isGearKitsExpanded" id="locker-gear-kits-panel" class="items-table">
                <div
                  v-for="item in sortCategoryItems(filteredLockerGearKits, getCategorySort('locker-gear-kits'))"
                  :id="`gear-item-${item.id}`"
                  :key="item.id"
                  :class="[
                    'gear-item-row',
                    'is-set',
                    {
                      'gear-item-highlighted': highlightedGearItemId === String(item.id),
                      'is-expanded': isItemLoadoutsExpanded(item.id)
                    }
                  ]"
                >
                  <div class="gear-row-main">
                    <button
                      :id="`locker-trigger-${item.id}`"
                      type="button"
                      class="gear-row-trigger"
                      :aria-expanded="isItemLoadoutsExpanded(item.id)"
                      :aria-controls="`locker-drawer-${item.id}`"
                      @click="toggleItemLoadouts(item.id)"
                    >
                      <div class="item-primary">
                        <div class="item-name-row">
                          <span class="material-symbols-outlined set-layers-icon" aria-hidden="true">layers</span>
                          <span class="item-name font-serif">{{ item.name }}</span>
                          <span
                            v-if="item.loadouts && item.loadouts.length > 0"
                            class="row-icon-badge packed"
                            title="Packed in a kit"
                            aria-label="Packed in a kit"
                          >
                            <span class="material-symbols-outlined" aria-hidden="true">backpack</span>
                          </span>
                        </div>
                        <div class="item-subtitle-row">
                          <span class="set-subtitle-badge font-mono">{{ getCompactSetSubtitle(item) }}</span>
                          <span
                            v-if="item.hasSeasonalItems"
                            class="seasonal-set-badge font-mono"
                            title="Contains seasonal conditional items"
                          >
                            SEASONAL
                          </span>
                        </div>
                      </div>

                      <div class="item-side">
                        <div class="item-weight font-mono">
                          {{ item.hasSeasonalItems ? getSetConfiguredWeightFormatted(item, getSetSeasonSelection(item.id)) : item.weight }}
                        </div>
                        <span
                          :class="['material-symbols-outlined row-expand-chevron', { rotated: isItemLoadoutsExpanded(item.id) }]"
                          aria-hidden="true"
                        >
                          expand_more
                        </span>
                      </div>
                    </button>
                  </div>

                  <div
                    v-if="isItemLoadoutsExpanded(item.id)"
                    :id="`locker-drawer-${item.id}`"
                    role="region"
                    :aria-labelledby="`locker-trigger-${item.id}`"
                    class="item-expanded-drawer"
                  >
                    <p v-if="item.note" class="item-note font-serif">
                      {{ item.note }}
                    </p>
                    <template
                      v-for="section in getLockerSetSections(item, getSetSeasonSelection(item.id))"
                      :key="section.id"
                    >
                      <div v-if="item.hasSeasonalItems && section.isSeasonal" class="set-season-toolbar font-mono">
                        <div class="set-season-toggle-group" role="group" aria-label="Filter seasonal items by season">
                          <button
                            v-for="s in GEAR_SET_SEASON_FILTERS"
                            :key="s.id"
                            type="button"
                            :aria-pressed="getSetSeasonSelection(item.id) === s.id"
                            :class="['set-season-btn', { active: getSetSeasonSelection(item.id) === s.id }]"
                            @click="setSetSeasonSelection(item.id, s.id)"
                          >
                            {{ s.label }}
                          </button>
                        </div>
                        <span class="set-season-weight-readout">
                          KIT WEIGHT: <strong>{{ getSetConfiguredWeightFormatted(item, getSetSeasonSelection(item.id)) }}</strong>
                        </span>
                      </div>

                      <div class="set-drawer-section">
                        <div :class="['set-drawer-label font-mono', { 'is-seasonal-label': section.isSeasonal }]">
                          <span class="material-symbols-outlined icon-xs text-secondary" aria-hidden="true">{{ section.icon }}</span>
                          <span>{{ section.label }}</span>
                        </div>
                        <ul :class="['set-members-list', { 'is-seasonal-list': section.isSeasonal }]" role="list">
                          <li
                            v-for="member in section.members"
                            :id="`kit-member-${item.id}-${member.id}`"
                            :key="member.id"
                            :class="[
                              'set-member-row',
                              {
                                'is-seasonal-member': section.isSeasonal
                              }
                            ]"
                          >
                            <div class="set-member-main">
                              <img
                                v-if="member.image"
                                :src="member.image"
                                :alt="member.name"
                                class="set-member-thumb"
                                width="36"
                                height="36"
                                loading="lazy"
                                decoding="async"
                              />
                              <div class="set-member-info">
                                <div class="set-member-name-row">
                                  <span class="set-member-name font-serif">{{ member.name }}</span>
                                  <span v-if="member.category" class="set-member-cat font-mono">{{ member.category }}</span>
                                  <span
                                    v-for="seasonKey in member.seasons || []"
                                    :key="seasonKey"
                                    :class="['season-member-pill font-mono', `season-${seasonKey}`]"
                                  >
                                    {{ formatMemberSeasonLabel(seasonKey) }}
                                  </span>
                                </div>
                                <div v-if="member.spec" class="set-member-spec font-mono">{{ member.spec }}</div>
                                <p v-if="member.note" class="set-member-note font-serif">{{ member.note }}</p>
                              </div>
                              <div class="set-member-weight font-mono">{{ member.weight }}</div>
                            </div>

                            <div
                              v-if="getInsightsForItem(member).length > 0 || resolveGearOutboundLink(member)"
                              class="set-member-actions"
                            >
                              <button
                                v-for="rev in getInsightsForItem(member)"
                                :key="rev.id"
                                type="button"
                                class="linked-review-pill font-mono"
                                @click="openInsight(rev)"
                              >
                                <span class="material-symbols-outlined icon-xs text-secondary" aria-hidden="true">rate_review</span>
                                <span class="pill-topic">REVIEW</span>
                                <span class="pill-sep">·</span>
                                <span class="pill-title">{{ rev.title }}</span>
                                <span class="material-symbols-outlined icon-xs" aria-hidden="true">arrow_outward</span>
                              </button>
                              <a
                                v-if="resolveGearOutboundLink(member)"
                                :href="resolveGearOutboundLink(member)?.url"
                                :rel="resolveGearOutboundLink(member)?.rel"
                                target="_blank"
                                class="affiliate-link-pill font-mono"
                              >
                                <span class="material-symbols-outlined icon-xs" aria-hidden="true">shopping_bag</span>
                                <span>{{ resolveGearOutboundLink(member)?.label }}</span>
                                <span v-if="resolveGearOutboundLink(member)?.isAffiliate" class="affiliate-tag">AFFILIATE</span>
                                <span class="material-symbols-outlined icon-xs" aria-hidden="true">open_in_new</span>
                              </a>
                            </div>
                          </li>
                        </ul>
                      </div>
                    </template>

                    <template
                      v-if="item.hasSeasonalItems && getSetSeasonSelection(item.id) !== 'all' && getLockerSetSections(item, getSetSeasonSelection(item.id)).every(s => !s.isSeasonal)"
                    >
                      <div class="set-season-toolbar font-mono">
                        <div class="set-season-toggle-group" role="group" aria-label="Filter seasonal items by season">
                          <button
                            v-for="s in GEAR_SET_SEASON_FILTERS"
                            :key="s.id"
                            type="button"
                            :aria-pressed="getSetSeasonSelection(item.id) === s.id"
                            :class="['set-season-btn', { active: getSetSeasonSelection(item.id) === s.id }]"
                            @click="setSetSeasonSelection(item.id, s.id)"
                          >
                            {{ s.label }}
                          </button>
                        </div>
                        <span class="set-season-weight-readout">
                          KIT WEIGHT: <strong>{{ getSetConfiguredWeightFormatted(item, getSetSeasonSelection(item.id)) }}</strong>
                        </span>
                      </div>
                      <p class="set-season-empty-note font-mono">
                        No seasonal additions for {{ formatMemberSeasonLabel(getSetSeasonSelection(item.id)) }} — core kit only.
                      </p>
                    </template>

                    <div v-if="item.loadouts && item.loadouts.length > 0" class="expanded-actions-row">
                      <span class="expanded-meta-label font-mono">PACKED IN:</span>
                      <button
                        v-for="ld in item.loadouts"
                        :key="ld.id"
                        type="button"
                        class="linked-loadout-chip font-mono"
                        :title="`Open ${ld.title} loadout`"
                        @click="selectLoadoutById(ld.id)"
                      >
                        <span class="pill-topic">{{ ld.season }}</span>
                        <span class="pill-sep">·</span>
                        <span class="pill-title">{{ ld.title }}</span>
                        <span class="material-symbols-outlined icon-xs" aria-hidden="true">arrow_forward</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <!-- Regular Equipment Categories (All Individual Items) -->
            <section
              v-for="cat in filteredLockerCategories"
              :key="cat.name"
              :class="['kit-category-section', { 'sort-menu-open': openSortMenuKey === `locker-${cat.name}` }]"
            >
              <div class="category-header font-mono">
                <div class="category-header-left">
                  <h3 class="category-title">{{ formatCategoryHeaderTitle(cat.name) }}</h3>
                  <span class="category-header-sep" aria-hidden="true">-</span>
                  <span class="category-item-count">
                    {{ getCategoryUnderlyingItemCount(cat.items) }} {{ getCategoryUnderlyingItemCount(cat.items) === 1 ? 'Item' : 'Items' }}
                  </span>
                </div>
                <div class="category-header-right">
                  <div class="category-sort-control" @click.stop>
                    <button
                      type="button"
                      :class="['category-sort-btn font-mono', { open: openSortMenuKey === `locker-${cat.name}` }]"
                      aria-haspopup="listbox"
                      :aria-expanded="openSortMenuKey === `locker-${cat.name}`"
                      :aria-label="`Sort ${formatCategoryHeaderTitle(cat.name)} items`"
                      @click="toggleSortMenu(`locker-${cat.name}`)"
                    >
                      <span class="material-symbols-outlined category-sort-icon" aria-hidden="true">swap_vert</span>
                      <span class="category-sort-label">{{ getCategorySortLabel(getCategorySort(`locker-${cat.name}`)) }}</span>
                      <span :class="['material-symbols-outlined category-sort-chevron', { rotated: openSortMenuKey === `locker-${cat.name}` }]" aria-hidden="true">expand_more</span>
                    </button>

                    <Transition name="sort-menu">
                      <div
                        v-if="openSortMenuKey === `locker-${cat.name}`"
                        class="category-sort-menu font-mono"
                        role="listbox"
                        :aria-label="`Sort ${formatCategoryHeaderTitle(cat.name)} options`"
                      >
                        <button
                          v-for="opt in CATEGORY_SORT_OPTIONS"
                          :key="opt.id"
                          type="button"
                          role="option"
                          :aria-selected="getCategorySort(`locker-${cat.name}`) === opt.id"
                          :class="['category-sort-option', { active: getCategorySort(`locker-${cat.name}`) === opt.id }]"
                          @click="selectCategorySort(`locker-${cat.name}`, opt.id)"
                        >
                          <span>{{ opt.label }}</span>
                          <span v-if="getCategorySort(`locker-${cat.name}`) === opt.id" class="material-symbols-outlined category-sort-check" aria-hidden="true">check</span>
                        </button>
                      </div>
                    </Transition>
                  </div>
                </div>
              </div>

              <div class="items-table">
                <div
                  v-for="item in sortCategoryItems(cat.items, getCategorySort(`locker-${cat.name}`))"
                  :id="`gear-item-${item.id}`"
                  :key="item.id"
                  :class="[
                    'gear-item-row',
                    {
                      'gear-item-highlighted': highlightedGearItemId === String(item.id),
                      'is-expanded': isItemLoadoutsExpanded(item.id)
                    }
                  ]"
                >
                  <div class="gear-row-main">
                    <button
                      :id="`locker-trigger-${item.id}`"
                      type="button"
                      class="gear-row-trigger"
                      :aria-expanded="isItemLoadoutsExpanded(item.id)"
                      :aria-controls="`locker-drawer-${item.id}`"
                      @click="toggleItemLoadouts(item.id)"
                    >
                      <div class="item-primary">
                        <div class="item-name-row">
                          <span class="item-name font-serif">{{ item.name }}</span>
                          <span
                            v-if="item.loadouts && item.loadouts.length > 0"
                            class="row-icon-badge packed"
                            title="Packed in a kit"
                            aria-label="Packed in a kit"
                          >
                            <span class="material-symbols-outlined" aria-hidden="true">backpack</span>
                          </span>
                          <span
                            v-if="getInsightsForItem(item).length > 0"
                            class="row-icon-badge reviewed"
                            title="Field reviewed"
                            aria-label="Field reviewed"
                          >
                            <span class="material-symbols-outlined" aria-hidden="true">check_circle</span>
                          </span>
                        </div>
                        <div v-if="getGearItemSubtitle(item)" class="item-subtitle font-mono">
                          {{ getGearItemSubtitle(item) }}
                        </div>
                      </div>

                      <div class="item-side">
                        <div class="item-weight font-mono">
                          {{ item.weight }}
                        </div>

                        <span
                          :class="['material-symbols-outlined row-expand-chevron', { rotated: isItemLoadoutsExpanded(item.id) }]"
                          aria-hidden="true"
                        >
                          expand_more
                        </span>
                      </div>
                    </button>
                  </div>

                  <div
                    v-if="isItemLoadoutsExpanded(item.id)"
                    :id="`locker-drawer-${item.id}`"
                    role="region"
                    :aria-labelledby="`locker-trigger-${item.id}`"
                    class="item-expanded-drawer"
                  >
                    <div :class="['item-drawer-overview', { 'has-media': Boolean(item.image) }]">
                      <img
                        v-if="item.image"
                        :src="item.image"
                        :alt="item.name"
                        class="item-drawer-image"
                        width="156"
                        height="156"
                        loading="lazy"
                        decoding="async"
                      />
                      <div class="item-drawer-details">
                        <div v-if="item.loadouts && item.loadouts.length > 0" class="expanded-actions-row">
                          <span class="expanded-meta-label font-mono">PACKED IN:</span>
                          <button
                            v-for="ld in item.loadouts"
                            :key="ld.id"
                            type="button"
                            class="linked-loadout-chip font-mono"
                            :title="`Open ${ld.title} loadout`"
                            @click="selectLoadoutById(ld.id)"
                          >
                            <span class="pill-topic">{{ ld.season }}</span>
                            <span class="pill-sep">·</span>
                            <span class="pill-title">{{ ld.title }}</span>
                            <span class="material-symbols-outlined icon-xs" aria-hidden="true">arrow_forward</span>
                          </button>
                        </div>

                        <div v-if="getInsightsForItem(item).length > 0" class="expanded-actions-row">
                          <button
                            v-for="rev in getInsightsForItem(item)"
                            :key="rev.id"
                            type="button"
                            class="linked-review-pill font-mono"
                            @click="openInsight(rev)"
                          >
                            <span class="material-symbols-outlined icon-xs text-secondary" aria-hidden="true">rate_review</span>
                            <span class="pill-topic">{{ rev.category }}</span>
                            <span class="pill-sep">·</span>
                            <span class="pill-title">{{ rev.title }}</span>
                            <span class="material-symbols-outlined icon-xs" aria-hidden="true">arrow_outward</span>
                          </button>
                        </div>

                        <div class="expanded-product-row">
                          <NuxtLink
                            :to="getGearItemProductPath(item)"
                            class="product-page-btn font-mono"
                          >
                            <span>PRODUCT PAGE</span>
                            <span class="material-symbols-outlined icon-xs" aria-hidden="true">arrow_forward</span>
                          </NuxtLink>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </template>

        <!-- =============================================================== -->
        <!-- SUB-MODE B: FIELD LOADOUTS BROWSER (MULTIPLE KITS PER SEASON)   -->
        <!-- =============================================================== -->
        <template v-else>
          <!-- Streamlined Season Filter + Kit Selector Card -->
          <div class="season-selector-widget">
            <!-- Compact Inline Season Pills -->
            <div class="season-pills-bar font-mono" role="radiogroup" aria-label="Filter loadouts by season">
              <button
                v-for="s in loadoutSeasonFilters"
                :key="s.id"
                :class="['season-pill-btn', { active: selectedLoadoutSeason === s.id }]"
                type="button"
                role="radio"
                :aria-checked="selectedLoadoutSeason === s.id"
                @click="selectLoadoutSeason(s.id)"
              >
                <span class="material-symbols-outlined season-pill-icon">{{ s.icon }}</span>
                <span>{{ s.name }}</span>
                <span class="season-pill-count">{{ getLoadoutCountBySeason(s.id) }}</span>
              </button>
            </div>

            <!-- Selectable Loadout Cards Single-Row Horizontal Strip -->
            <div v-if="filteredLoadoutKits.length > 0" class="loadout-cards-scroll-shell">
              <button
                v-if="loadoutScrollPos !== 'start'"
                type="button"
                class="filter-edge-hint left"
                aria-label="Scroll loadouts left"
                @click="nudgeHorizontalScroll(loadoutCardsRowRef, 'left', 'loadout')"
              >
                <span class="material-symbols-outlined">chevron_left</span>
              </button>
              <div
                ref="loadoutCardsRowRef"
                :class="[
                  'loadout-browser-cards scroll-hint-x',
                  {
                    'scrolled-mid': loadoutScrollPos === 'mid',
                    'scrolled-end': loadoutScrollPos === 'end'
                  }
                ]"
                @scroll="updateScrollPos(loadoutCardsRowRef, 'loadout')"
              >
                <button
                  v-for="kit in filteredLoadoutKits"
                  :key="kit.id"
                  type="button"
                  :class="['loadout-browser-card', { active: activeLoadout?.id === kit.id }]"
                  @click="selectLoadoutById(kit.id)"
                >
                  <div class="loadout-card-top font-mono">
                    <span class="loadout-card-season">{{ kit.season }}</span>
                    <span class="loadout-card-temp">{{ kit.tempRange }}</span>
                  </div>
                  <div class="loadout-card-title font-serif">{{ kit.title }}</div>
                  <div class="loadout-card-meta font-mono">
                    <strong>{{ kit.baseWeightKg.toFixed(2) }} KG</strong>
                    <span>•</span>
                    <span>{{ getKitItemsCount(kit) }} {{ getKitItemsCount(kit) === 1 ? 'ITEM' : 'ITEMS' }}</span>
                  </div>
                </button>
              </div>
              <button
                v-if="loadoutScrollPos !== 'end' && filteredLoadoutKits.length > 2"
                type="button"
                class="filter-edge-hint right"
                aria-label="Scroll loadouts right"
                @click="nudgeHorizontalScroll(loadoutCardsRowRef, 'right', 'loadout')"
              >
                <span class="material-symbols-outlined">chevron_right</span>
              </button>
            </div>
            <div v-else class="insights-empty-state font-mono">
              <span class="material-symbols-outlined empty-icon">backpack</span>
              <p class="empty-title">
                {{
                  loadoutKits.length === 0
                    ? (cmsError ? 'UNABLE TO REACH BASECAMP CMS' : 'NO FIELD LOADOUTS PUBLISHED YET')
                    : 'NO LOADOUTS MATCH SELECTED SEASON'
                }}
              </p>
              <p class="empty-sub font-serif">
                {{
                  loadoutKits.length === 0
                    ? (cmsError
                        ? 'Expedition packing manifests will sync once CMS connectivity returns.'
                        : 'Seasonal packing manifests will appear here once published.')
                    : 'Select All Seasons to view available packing manifests.'
                }}
              </p>
              <button
                v-if="loadoutKits.length > 0"
                type="button"
                class="reset-filter-btn font-mono"
                @click="selectLoadoutSeason('ALL')"
              >
                SHOW ALL SEASONS
              </button>
            </div>
          </div>

          <!-- High-Contrast Dark Pine Active Loadout Hero Banner -->
          <div v-if="activeLoadout" class="manifest-hero-card">
            <div class="manifest-top-meta">
              <div class="manifest-title-block">
                <div class="manifest-kicker font-mono">
                  <span class="kicker-season-badge">{{ activeLoadout.season }}</span>
                  <span v-if="activeLoadout.tempRange" class="kicker-temp">{{ activeLoadout.tempRange }}</span>
                </div>
                <h2 class="manifest-title font-serif">{{ activeLoadout.title }}</h2>
                <p v-if="activeLoadout.subtitle" class="manifest-subtitle font-serif">{{ activeLoadout.subtitle }}</p>
              </div>
              <button
                class="copy-manifest-btn font-mono"
                type="button"
                title="Copy markdown packing manifest to clipboard"
                @click="copyLoadoutManifest"
              >
                <span class="material-symbols-outlined text-[14px]">content_copy</span>
                <span>{{ copyNotification ? 'COPIED!' : 'EXPORT' }}</span>
              </button>
            </div>

            <div class="manifest-stats-strip font-mono">
              <div class="manifest-stat-item">
                <span class="stat-label">BASE WEIGHT</span>
                <span class="stat-value">{{ activeLoadout.baseWeightKg.toFixed(2) }} <small>KG</small></span>
              </div>
              <div class="manifest-stat-sep" />
              <div class="manifest-stat-item">
                <span class="stat-label">PACKED ITEMS</span>
                <span class="stat-value">{{ totalPackedItems }} <small>PCS</small></span>
              </div>
              <div class="manifest-stat-sep" />
              <div class="manifest-stat-item">
                <span class="stat-label">TEMP RATING</span>
                <span class="stat-value accent">{{ activeLoadout.tempRange }}</span>
              </div>
            </div>

            <!-- Field Dispatches Where This Loadout Was Carried -->
            <div
              v-if="activeLoadout.dispatches && activeLoadout.dispatches.length > 0"
              class="manifest-dispatches-row font-mono"
            >
              <span class="dispatches-row-label">
                <span class="material-symbols-outlined text-[13px]">hiking</span>
                <span>FIELD TESTED ON:</span>
              </span>
              <div class="loadout-dispatches-links">
                <NuxtLink
                  v-for="disp in activeLoadout.dispatches"
                  :key="disp.slug"
                  :to="`/dispatches/${disp.slug}`"
                  class="loadout-dispatch-link"
                >
                  <span class="font-serif">{{ disp.title }}</span>
                  <span class="material-symbols-outlined text-[12px]">arrow_forward</span>
                </NuxtLink>
              </div>
            </div>
          </div>

          <!-- Categorized Equipment Inventory Sections for Selected Loadout -->
          <div v-if="activeLoadout" class="kits-list">
            <section
              v-for="cat in activeLoadout.categories"
              :key="cat.name"
              :class="['kit-category-section', { 'sort-menu-open': openSortMenuKey === `loadout-${activeLoadout.id}-${cat.name}` }]"
            >
              <div class="category-header font-mono">
                <div class="category-header-left">
                  <h3 class="category-title">{{ formatCategoryHeaderTitle(cat.name) }}</h3>
                  <span class="category-header-sep" aria-hidden="true">-</span>
                  <span class="category-item-count">
                    {{ getCategoryUnderlyingItemCount(cat.items) }} {{ getCategoryUnderlyingItemCount(cat.items) === 1 ? 'Item' : 'Items' }}
                  </span>
                </div>
                <div class="category-header-right">
                  <div class="category-sort-control" @click.stop>
                    <button
                      type="button"
                      :class="['category-sort-btn font-mono', { open: openSortMenuKey === `loadout-${activeLoadout.id}-${cat.name}` }]"
                      aria-haspopup="listbox"
                      :aria-expanded="openSortMenuKey === `loadout-${activeLoadout.id}-${cat.name}`"
                      :aria-label="`Sort ${formatCategoryHeaderTitle(cat.name)} items`"
                      @click="toggleSortMenu(`loadout-${activeLoadout.id}-${cat.name}`)"
                    >
                      <span class="material-symbols-outlined category-sort-icon" aria-hidden="true">swap_vert</span>
                      <span class="category-sort-label">{{ getCategorySortLabel(getCategorySort(`loadout-${activeLoadout.id}-${cat.name}`)) }}</span>
                      <span :class="['material-symbols-outlined category-sort-chevron', { rotated: openSortMenuKey === `loadout-${activeLoadout.id}-${cat.name}` }]" aria-hidden="true">expand_more</span>
                    </button>

                    <Transition name="sort-menu">
                      <div
                        v-if="openSortMenuKey === `loadout-${activeLoadout.id}-${cat.name}`"
                        class="category-sort-menu font-mono"
                        role="listbox"
                        :aria-label="`Sort ${formatCategoryHeaderTitle(cat.name)} options`"
                      >
                        <button
                          v-for="opt in CATEGORY_SORT_OPTIONS"
                          :key="opt.id"
                          type="button"
                          role="option"
                          :aria-selected="getCategorySort(`loadout-${activeLoadout.id}-${cat.name}`) === opt.id"
                          :class="['category-sort-option', { active: getCategorySort(`loadout-${activeLoadout.id}-${cat.name}`) === opt.id }]"
                          @click="selectCategorySort(`loadout-${activeLoadout.id}-${cat.name}`, opt.id)"
                        >
                          <span>{{ opt.label }}</span>
                          <span v-if="getCategorySort(`loadout-${activeLoadout.id}-${cat.name}`) === opt.id" class="material-symbols-outlined category-sort-check" aria-hidden="true">check</span>
                        </button>
                      </div>
                    </Transition>
                  </div>
                </div>
              </div>

              <div class="items-table">
                <div
                  v-for="item in sortCategoryItems(cat.items, getCategorySort(`loadout-${activeLoadout.id}-${cat.name}`))"
                  :key="item.id"
                  :class="[
                    'gear-item-row',
                    {
                      'is-set': item.isSet,
                      'is-expanded': isItemLoadoutsExpanded(`kit-${activeLoadout.id}-${item.id}`)
                    }
                  ]"
                >
                  <div class="gear-row-main">
                    <button
                      :id="`kit-${activeLoadout.id}-trigger-${item.id}`"
                      type="button"
                      class="gear-row-trigger"
                      :aria-expanded="isItemLoadoutsExpanded(`kit-${activeLoadout.id}-${item.id}`)"
                      :aria-controls="`kit-${activeLoadout.id}-drawer-${item.id}`"
                      @click="toggleItemLoadouts(`kit-${activeLoadout.id}-${item.id}`)"
                    >
                      <div class="item-primary">
                        <div class="item-name-row">
                          <span
                            v-if="item.isSet"
                            class="material-symbols-outlined set-layers-icon"
                            aria-hidden="true"
                          >
                            layers
                          </span>
                          <span class="item-name font-serif">{{ item.name }}</span>
                          <span
                            class="row-icon-badge packed"
                            title="Packed in this kit"
                            aria-label="Packed in this kit"
                          >
                            <span class="material-symbols-outlined" aria-hidden="true">backpack</span>
                          </span>
                          <span
                            v-if="!item.isSet && getInsightsForItem(item).length > 0"
                            class="row-icon-badge reviewed"
                            title="Field reviewed"
                            aria-label="Field reviewed"
                          >
                            <span class="material-symbols-outlined" aria-hidden="true">check_circle</span>
                          </span>
                          <span
                            v-if="item.isSet && item.hasMixedStatus"
                            class="status-chip font-mono mixed"
                          >
                            MIXED
                          </span>
                          <span
                            v-else-if="item.status && item.status !== 'PACKED'"
                            :class="['status-chip font-mono', item.status.toLowerCase()]"
                          >
                            {{ item.status }}
                          </span>
                        </div>
                        <div v-if="item.isSet" class="item-subtitle-row">
                          <span class="set-subtitle-badge font-mono">{{ getCompactSetSubtitle(item) }}</span>
                          <span
                            v-if="item.hasSeasonalItems"
                            :class="['seasonal-set-badge font-mono', item.activeSeasonVariant ? `season-${item.activeSeasonVariant}` : '']"
                            :title="item.activeSeasonVariant ? `Packing ${item.activeSeasonVariant} variant of this set` : 'Filtered automatically for loadout season'"
                          >
                            {{ item.activeSeasonVariant ? `${formatMemberSeasonLabel(item.activeSeasonVariant)} VARIANT` : 'SEASONAL' }}
                          </span>
                        </div>
                        <div v-else-if="getGearItemSubtitle(item)" class="item-subtitle font-mono">
                          {{ getGearItemSubtitle(item) }}
                        </div>
                      </div>

                      <div class="item-side">
                        <div class="item-weight font-mono">
                          {{ item.weight }}
                        </div>

                        <span
                          :class="['material-symbols-outlined row-expand-chevron', { rotated: isItemLoadoutsExpanded(`kit-${activeLoadout.id}-${item.id}`) }]"
                          aria-hidden="true"
                        >
                          expand_more
                        </span>
                      </div>
                    </button>
                  </div>

                  <!-- Progressive Disclosure: Note, Set Members, Review Pills, & Product Page -->
                  <div
                    v-if="isItemLoadoutsExpanded(`kit-${activeLoadout.id}-${item.id}`)"
                    :id="`kit-${activeLoadout.id}-drawer-${item.id}`"
                    role="region"
                    :aria-labelledby="`kit-${activeLoadout.id}-trigger-${item.id}`"
                    class="item-expanded-drawer"
                  >
                    <div v-if="item.isSet && item.members?.length" class="set-drawer-section">
                      <p v-if="item.note" class="item-note font-serif">
                        {{ item.note }}
                      </p>
                      <div class="set-drawer-label font-mono">
                        <span class="material-symbols-outlined icon-xs text-secondary" aria-hidden="true">layers</span>
                        <span>{{ getSetSectionLabel(item) }}</span>
                      </div>
                      <ul class="set-members-list" role="list">
                        <li
                          v-for="member in item.members"
                          :key="member.id"
                          class="set-member-row"
                        >
                          <div class="set-member-main">
                            <img
                              v-if="member.image"
                              :src="member.image"
                              :alt="member.name"
                              class="set-member-thumb"
                              width="36"
                              height="36"
                              loading="lazy"
                              decoding="async"
                            />
                            <div class="set-member-info">
                              <div class="set-member-name-row">
                                <span class="set-member-name font-serif">{{ member.name }}</span>
                                <span
                                  v-for="seasonKey in member.seasons || []"
                                  :key="seasonKey"
                                  :class="['season-member-pill font-mono', `season-${seasonKey}`]"
                                >
                                  {{ formatMemberSeasonLabel(seasonKey) }}
                                </span>
                                <span
                                  v-if="member.status && (member.status !== 'PACKED' || item.hasMixedStatus)"
                                  :class="['status-chip font-mono', member.status.toLowerCase()]"
                                >
                                  {{ member.status }}
                                </span>
                              </div>
                              <div v-if="member.spec" class="set-member-spec font-mono">{{ member.spec }}</div>
                              <p v-if="member.note" class="set-member-note font-serif">{{ member.note }}</p>
                            </div>
                            <div class="set-member-weight font-mono">{{ member.weight }}</div>
                          </div>

                          <div v-if="getInsightsForItem(member).length > 0 || resolveGearOutboundLink(member)" class="set-member-actions">
                            <button
                              v-for="rev in getInsightsForItem(member)"
                              :key="rev.id"
                              type="button"
                              class="linked-review-pill font-mono"
                              @click="openInsight(rev)"
                            >
                              <span class="material-symbols-outlined icon-xs text-secondary" aria-hidden="true">rate_review</span>
                              <span class="pill-topic">REVIEW</span>
                              <span class="pill-sep">·</span>
                              <span class="pill-title">{{ rev.title }}</span>
                              <span class="material-symbols-outlined icon-xs" aria-hidden="true">arrow_outward</span>
                            </button>
                            <a
                              v-if="resolveGearOutboundLink(member)"
                              :href="resolveGearOutboundLink(member)?.url"
                              :rel="resolveGearOutboundLink(member)?.rel"
                              target="_blank"
                              class="affiliate-link-pill font-mono"
                            >
                              <span class="material-symbols-outlined icon-xs" aria-hidden="true">shopping_bag</span>
                              <span>{{ resolveGearOutboundLink(member)?.label }}</span>
                              <span v-if="resolveGearOutboundLink(member)?.isAffiliate" class="affiliate-tag">AFFILIATE</span>
                              <span class="material-symbols-outlined icon-xs" aria-hidden="true">open_in_new</span>
                            </a>
                          </div>
                        </li>
                      </ul>
                    </div>

                    <div v-else :class="['item-drawer-overview', { 'has-media': Boolean(item.image) }]">
                      <img
                        v-if="item.image"
                        :src="item.image"
                        :alt="item.name"
                        class="item-drawer-image"
                        width="156"
                        height="156"
                        loading="lazy"
                        decoding="async"
                      />
                      <div class="item-drawer-details">
                        <div v-if="getInsightsForItem(item).length > 0" class="expanded-actions-row">
                          <button
                            v-for="rev in getInsightsForItem(item)"
                            :key="rev.id"
                            type="button"
                            class="linked-review-pill font-mono"
                            @click="openInsight(rev)"
                          >
                            <span class="material-symbols-outlined icon-xs text-secondary" aria-hidden="true">rate_review</span>
                            <span class="pill-topic">{{ rev.category }}</span>
                            <span class="pill-sep">·</span>
                            <span class="pill-title">{{ rev.title }}</span>
                            <span class="material-symbols-outlined icon-xs" aria-hidden="true">arrow_outward</span>
                          </button>
                        </div>

                        <div class="expanded-product-row">
                          <NuxtLink
                            :to="getGearItemProductPath(item)"
                            class="product-page-btn font-mono"
                          >
                            <span>PRODUCT PAGE</span>
                            <span class="material-symbols-outlined icon-xs" aria-hidden="true">arrow_forward</span>
                          </NuxtLink>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </template>
      </main>
    </div>
  </div>

  <!-- Insight Full Item Review Modal -->
  <InsightReader
    :insight="selectedInsight"
    :is-open="isInsightReaderOpen"
    :related-insights="getRelatedInsights(selectedInsight)"
    @close="closeInsight"
    @view-gear="navigateToGearItem"
    @select-insight="openInsight"
  />
</div>
</template>

<style scoped>
.gear-page {
  min-height: 100vh;
  min-height: 100dvh;
  padding-top: 84px;
  padding-bottom: 96px;
  background-color: var(--color-surface);
}

.gear-container {
  max-width: 680px;
  margin: 0 auto;
  padding: 16px;
}

.gear-header {
  margin-bottom: 20px;
}

.gear-title {
  font-size: 32px;
  font-weight: 500;
  line-height: 1.15;
  color: var(--color-primary);
  margin-bottom: 6px;
}

.gear-intro {
  font-size: 14px;
  line-height: 1.5;
  color: var(--color-on-surface-variant);
  margin-bottom: 18px;
}

/* ========================================================================= */
/* TWO PRIMARY LEDGER TABS (GEAR INSIGHTS vs MY LOADOUTS)                     */
/* Full-viewport tactile archival ledger tabs spanning the top edge          */
/* ========================================================================= */
.primary-ledger-tabs-shelf {
  display: flex;
  align-items: flex-end;
  height: 48px;
  margin: 0 -16px;
  padding: 0;
  gap: 0;
  position: relative;
  overflow: visible;
}

.primary-ledger-tab {
  position: relative;
  flex: 1 1 0;
  min-width: 0;
  height: 42px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  text-decoration: none;
  border-top-left-radius: 10px;
  border-top-right-radius: 10px;
  border-bottom-left-radius: 0;
  border-bottom-right-radius: 0;
  border: 1px solid rgba(115, 120, 116, 0.45);
  border-bottom: none;
  background: linear-gradient(180deg, #d8c8a8 0%, #cdbe9e 100%);
  color: #48524a;
  box-shadow: 0 -2px 6px rgba(27, 46, 36, 0.08);
  cursor: pointer;
  user-select: none;
  transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), background 0.2s ease, box-shadow 0.2s ease, color 0.15s ease, height 0.2s ease;
  z-index: 1;
  padding: 0 8px;
}

.primary-ledger-tab:hover:not(.active) {
  height: 45px;
  background: linear-gradient(180deg, #e0d0b0 0%, #d4c4a4 100%);
  color: var(--color-primary);
  z-index: 3;
}

.primary-ledger-tab.active {
  height: 48px;
  transform: translateY(0);
  background: linear-gradient(180deg, #faf4e8 0%, #f4ebd8 100%);
  border: 1.5px solid rgba(115, 120, 116, 0.55);
  border-bottom: none;
  color: var(--color-primary);
  box-shadow: 0 -3px 10px rgba(27, 46, 36, 0.1);
  z-index: 10;
}

/* Continuous skirt covering shelf baseline under active tab and anchoring onto page border */
.primary-ledger-tab.active::after {
  content: '';
  position: absolute;
  left: -1px;
  right: -1px;
  bottom: -2px;
  height: 3px;
  background: #f4ebd8;
  z-index: 10;
}

.tab-content-wrap {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
}

.primary-ledger-tab .tab-icon {
  font-size: 16px;
  color: var(--color-secondary);
  transition: transform 0.2s ease;
}

.primary-ledger-tab .tab-label {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: inherit;
  white-space: nowrap;
}

.primary-ledger-tab .tab-badge {
  font-size: 9px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 9999px;
  background-color: rgba(27, 46, 36, 0.08);
  border: 1px solid rgba(115, 120, 116, 0.3);
  color: var(--color-primary);
  line-height: 1.2;
}

.primary-ledger-tab.active .tab-badge {
  background-color: rgba(217, 83, 30, 0.12);
  border-color: rgba(217, 83, 30, 0.3);
  color: var(--color-secondary);
}

/* ========================================================================= */
/* SEPARATE PAGE CONTENT AREA (Distinct top border edge across viewport)     */
/* ========================================================================= */
.ledger-page-content {
  position: relative;
  border-top: 1.5px solid rgba(115, 120, 116, 0.45);
  margin: 0 -16px;
  padding: 20px 16px 0;
}

/* ========================================================================= */
/* CARDS LIVING ON THE PAGE (INSIGHTS HEADER & LOADOUT MANIFEST)             */
/* Full standalone borders and corner radius, distinct from the page border   */
/* ========================================================================= */
.insights-header-card,
.manifest-card {
  background-color: var(--color-surface-container-lowest);
  border: 1px solid rgba(115, 120, 116, 0.35);
  border-radius: 8px;
  padding: 16px;
  margin-bottom: 20px;
  box-shadow: 0 2px 8px rgba(27, 46, 36, 0.05);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.header-card-divider {
  width: 100%;
  height: 1px;
  background-color: rgba(115, 120, 116, 0.18);
}

/* ========================================================================= */
/* TAB 1: GEAR INSIGHTS STYLES                                               */
/* ========================================================================= */
.insights-telemetry-banner {
  display: flex;
  align-items: center;
  justify-content: space-around;
  background-color: var(--color-surface-container-low);
  border: 1px solid rgba(115, 120, 116, 0.2);
  border-radius: 6px;
  padding: 10px 4px;
}

.banner-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}

.banner-stat-value {
  font-size: 16px;
  font-weight: 700;
  color: var(--color-primary);
  letter-spacing: -0.02em;
}

.banner-stat-label {
  font-size: 8px;
  font-weight: 600;
  color: var(--color-on-surface-variant);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.banner-divider {
  width: 1px;
  height: 24px;
  background-color: rgba(115, 120, 116, 0.2);
}

.insight-search-bar {
  position: relative;
  display: flex;
  align-items: center;
  background-color: var(--color-surface-container-low);
  border: 1px solid rgba(115, 120, 116, 0.35);
  border-radius: 6px;
  padding: 0 10px;
  height: 36px;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.insight-search-bar:focus-within {
  border-color: var(--color-primary);
  box-shadow: 0 0 0 2px rgba(27, 46, 36, 0.08);
  background-color: #ffffff;
}

.insight-search-bar .search-icon {
  font-size: 16px;
  color: var(--color-on-surface-variant);
  margin-right: 8px;
  flex-shrink: 0;
}

.insight-search-input {
  width: 100%;
  border: none;
  background: transparent;
  font-size: 11px;
  color: var(--color-primary);
  outline: none;
}

.insight-search-input::placeholder {
  color: var(--color-on-surface-variant);
  opacity: 0.75;
}

.insight-search-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 9999px;
  border: none;
  background: rgba(27, 46, 36, 0.08);
  color: var(--color-primary);
  cursor: pointer;
  flex-shrink: 0;
  margin-left: 6px;
}

.insight-search-clear:hover {
  background: rgba(217, 83, 30, 0.15);
  color: var(--color-secondary);
}

.insights-empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 36px 20px;
  background-color: var(--color-surface-container-lowest);
  border: 1px dashed rgba(115, 120, 116, 0.4);
  border-radius: 8px;
  gap: 8px;
}

.insights-empty-state .empty-icon {
  font-size: 28px;
  color: var(--color-secondary);
}

.insights-empty-state .empty-title {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--color-primary);
}

.insights-empty-state .empty-sub {
  font-size: 13px;
  color: var(--color-on-surface-variant);
  max-width: 380px;
}

.reset-filter-btn {
  margin-top: 6px;
  padding: 6px 14px;
  border-radius: 9999px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  background-color: var(--color-primary);
  color: #ffffff;
  border: none;
  cursor: pointer;
}

.filter-scroll-shell {
  position: relative;
  display: flex;
  align-items: center;
}

.insight-filter-chips-row {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  gap: 6px;
  overflow-x: auto;
  padding: 2px 20px 2px 0;
  scroll-behavior: smooth;
}

.filter-edge-hint {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 28px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--color-primary);
  opacity: 0.55;
  cursor: pointer;
  transition: opacity 0.15s ease, color 0.15s ease, transform 0.15s ease;
}

.filter-edge-hint .material-symbols-outlined {
  font-size: 16px;
}

.filter-edge-hint.right {
  right: -2px;
}

.filter-edge-hint.left {
  left: -4px;
}

.filter-edge-hint:hover {
  opacity: 1;
  color: var(--color-secondary);
}

.insight-filter-chip {
  flex-shrink: 0;
  height: 30px;
  padding: 0 12px;
  border-radius: 9999px;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  background-color: var(--color-surface-container);
  color: var(--color-on-surface-variant);
  border: 1px solid rgba(115, 120, 116, 0.35);
  cursor: pointer;
  transition: all 0.15s ease;
}

.insight-filter-chip.active {
  background-color: var(--color-primary);
  color: #ffffff;
  border-color: var(--color-primary);
}

.insights-stream {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* ========================================================================= */
/* MINIMAL INSIGHT LEDGER CARDS (MATCHING PAGES/LEDGER.VUE ARCHITECTURE)     */
/* ========================================================================= */
.ledger-card {
  background-color: var(--color-card-bg);
  border: 1px solid var(--color-card-border);
  border-radius: 8px;
  overflow: hidden;
  box-shadow: var(--color-card-shadow);
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;
}

.ledger-card:hover {
  transform: translateY(-2px);
  border-color: var(--color-secondary);
  box-shadow: 0 8px 24px rgba(27, 46, 36, 0.14);
}

.card-hero-wrap {
  position: relative;
  width: 100%;
  height: 160px;
  overflow: hidden;
  background-color: var(--color-surface-container);
}

.card-hero-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.3s ease;
}

.ledger-card:hover .card-hero-img {
  transform: scale(1.03);
}

.hero-overlay-tag {
  position: absolute;
  top: 10px;
  left: 10px;
  background-color: rgba(27, 46, 36, 0.88);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  color: #ffffff;
  padding: 3px 8px;
  border-radius: 4px;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.card-content {
  padding: 16px;
}

.meta-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 10px;
  color: var(--color-on-surface-variant);
  margin-bottom: 6px;
  flex-wrap: wrap;
}

.meta-date {
  color: var(--color-secondary);
  font-weight: 600;
}

.meta-category {
  color: var(--color-primary);
  font-weight: 600;
  text-transform: uppercase;
}

.meta-sep {
  opacity: 0.5;
}

.card-headline {
  font-size: 19px;
  font-weight: 500;
  line-height: 1.25;
  color: var(--color-primary);
  margin-bottom: 8px;
}

.card-excerpt {
  font-size: 13px;
  line-height: 1.5;
  color: var(--color-on-surface-variant);
  margin-bottom: 12px;
}

.card-tags-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 14px;
}

.tag-pill {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  background-color: rgba(231, 226, 214, 0.7);
  border: 1px solid rgba(194, 200, 194, 0.4);
  border-radius: 4px;
  font-size: 9px;
  text-transform: uppercase;
  color: var(--color-primary);
}

.tag-icon {
  font-size: 12px;
  color: var(--color-secondary);
}

.card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border-top: 1px solid rgba(115, 120, 116, 0.15);
  padding-top: 10px;
  margin-top: 6px;
}

.read-action {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  white-space: nowrap;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--color-secondary);
  background: transparent;
  border: none;
  cursor: pointer;
  padding: 0;
  transition: transform 0.15s ease, color 0.15s ease;
  line-height: 1.2;
}

.ledger-card:hover .read-action,
.gear-item-row:hover .read-action {
  transform: translateX(2px);
}

.read-action:hover {
  transform: translateX(3px) !important;
  color: #b84314;
}

.coord-tag {
  font-size: 9px;
  color: var(--color-lichen-slate);
  letter-spacing: 0.05em;
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gear-link-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  background: rgba(238, 223, 197, 0.35);
  border: 1px solid rgba(115, 120, 116, 0.3);
  border-radius: 4px;
  padding: 3px 8px;
  cursor: pointer;
  color: var(--color-primary);
  font-weight: 600;
  transition: all 0.15s ease;
}

.gear-link-chip:hover {
  border-color: var(--color-secondary);
  color: var(--color-secondary);
  background: rgba(217, 83, 30, 0.08);
}

.active-gear-filter-banner {
  margin-top: 10px;
  padding: 8px 12px;
  border-radius: 6px;
  background-color: rgba(217, 83, 30, 0.08);
  border: 1px solid rgba(217, 83, 30, 0.3);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 10px;
  color: var(--color-primary);
}

.filter-banner-left {
  display: flex;
  align-items: center;
  gap: 6px;
}

.clear-gear-filter-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: #ffffff;
  border: 1px solid rgba(115, 120, 116, 0.35);
  border-radius: 4px;
  padding: 3px 8px;
  font-size: 9px;
  font-weight: 700;
  color: var(--color-primary);
  cursor: pointer;
  transition: all 0.15s ease;
}

.clear-gear-filter-btn:hover {
  border-color: var(--color-secondary);
  color: var(--color-secondary);
}

/* ========================================================================= */
/* TAB 2: MY GEAR — STREAMLINED HIGH-CONTRAST LOCKER & LOADOUT ARCHITECTURE  */
/* ========================================================================= */
.gear-submode-bar {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  padding: 5px;
  margin-bottom: 16px;
  border-radius: 8px;
  background-color: #dfd7c5;
  border: 1px solid rgba(27, 46, 36, 0.22);
}

.gear-badge-legend {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 10px;
  margin: -8px 0 14px;
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.03em;
  color: #526056;
}

.gear-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.gear-badge-legend .row-icon-badge {
  width: 18px;
  height: 18px;
}

.gear-badge-legend .row-icon-badge .material-symbols-outlined {
  font-size: 12px;
}

.gear-legend-sep {
  color: rgba(82, 96, 86, 0.45);
}

.gear-submode-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 10px 12px;
  border-radius: 6px;
  border: 1px solid transparent;
  background-color: transparent;
  color: #35443b;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  cursor: pointer;
  transition: all 0.16s ease;
}

.gear-submode-btn:hover:not(.active) {
  background-color: rgba(255, 255, 255, 0.55);
  color: #111f18;
}

.gear-submode-btn.active {
  background-color: #1b2e24;
  color: #ffffff;
  border-color: #1b2e24;
  box-shadow: 0 2px 8px rgba(27, 46, 36, 0.22);
}

.submode-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 18px;
  padding: 0 6px;
  border-radius: 9999px;
  font-size: 9.5px;
  font-weight: 700;
  background-color: rgba(27, 46, 36, 0.12);
  color: inherit;
}

.gear-submode-btn.active .submode-count {
  background-color: #d9531e;
  color: #ffffff;
}

/* LOCKER COMPACT CONTROLS CARD */
.locker-controls-card {
  background-color: #ffffff;
  border: 1.5px solid rgba(27, 46, 36, 0.2);
  border-radius: 8px;
  padding: 12px 14px;
  margin-bottom: 18px;
  box-shadow: 0 2px 8px rgba(27, 46, 36, 0.06);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.locker-search-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.locker-search-bar {
  flex: 1 1 auto;
  background-color: #f6f2e9;
  border-color: rgba(27, 46, 36, 0.24);
}

.locker-search-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.locker-filter-toggle-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 36px;
  padding: 0 11px;
  border-radius: 6px;
  border: 1px solid rgba(27, 46, 36, 0.28);
  background-color: #f6f2e9;
  color: #1b2e24;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.05em;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.locker-filter-toggle-btn:hover {
  background-color: #ebe3d2;
  border-color: rgba(27, 46, 36, 0.45);
}

.locker-filter-toggle-btn.active {
  background-color: #1b2e24;
  border-color: #1b2e24;
  color: #ffffff;
}

.locker-filter-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  border-radius: 9999px;
  background-color: #d9531e;
  color: #ffffff;
  font-size: 9px;
  font-weight: 700;
  line-height: 1;
}

.locker-active-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding-top: 2px;
}

.locker-active-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 9px;
  border-radius: 9999px;
  border: 1px solid rgba(27, 46, 36, 0.24);
  background-color: #eedfc5;
  color: #1b2e24;
  font-size: 10px;
  font-weight: 600;
  cursor: pointer;
}

.locker-active-chip:hover {
  border-color: #d9531e;
  color: #c24414;
}

.locker-clear-inline {
  background: transparent;
  border: none;
  padding: 2px 6px;
  color: #c24414;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  cursor: pointer;
}

.locker-clear-inline:hover {
  text-decoration: underline;
}

.locker-filter-panel {
  border-top: 1px solid rgba(27, 46, 36, 0.12);
  padding-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.locker-filter-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.locker-filter-panel-title {
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #4a5950;
}

.locker-filter-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.locker-filter-group-label {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.07em;
  color: #5c6a61;
}

.locker-filter-chips-wrap {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.locker-type-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 30px;
  padding: 0 10px;
  border-radius: 9999px;
  border: 1px solid rgba(27, 46, 36, 0.24);
  background-color: #f6f2e9;
  color: #1b2e24;
  font-size: 10.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.locker-type-chip:hover:not(.active) {
  background-color: #ebe3d2;
  border-color: rgba(27, 46, 36, 0.45);
}

.locker-type-chip.active {
  background-color: #1b2e24;
  border-color: #1b2e24;
  color: #ffffff;
}

.locker-type-count {
  font-size: 9px;
  padding: 1px 5px;
  border-radius: 9999px;
  background-color: rgba(27, 46, 36, 0.1);
  color: inherit;
}

.locker-type-chip.active .locker-type-count {
  background-color: rgba(255, 255, 255, 0.18);
  color: #ffffff;
}

.locker-filter-empty-hint {
  margin: 0;
  font-size: 12.5px;
  color: #5c6a61;
  line-height: 1.45;
}

.locker-summary-pill {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 36px;
  padding: 0 11px;
  border-radius: 6px;
  background-color: #1b2e24;
  color: #e8e2d5;
  font-size: 10px;
  letter-spacing: 0.04em;
  white-space: nowrap;
}

.locker-summary-pill strong {
  color: #ffffff;
  font-weight: 700;
}

.locker-summary-pill .pill-dot {
  color: #d9531e;
}

@media (max-width: 480px) {
  .locker-search-row {
    flex-direction: column;
    align-items: stretch;
  }
  .locker-search-actions {
    display: flex;
    justify-content: space-between;
  }
  .locker-filter-toggle-btn {
    flex: 1 1 auto;
    justify-content: center;
    height: 34px;
  }
  .locker-summary-pill {
    justify-content: center;
    height: 34px;
  }
}

/* STREAMLINED SEASON FILTER + LOADOUT SELECTOR */
.season-selector-widget {
  background-color: #ffffff;
  border: 1.5px solid rgba(27, 46, 36, 0.2);
  border-radius: 8px;
  padding: 12px 14px;
  margin-bottom: 16px;
  box-shadow: 0 2px 8px rgba(27, 46, 36, 0.06);
}

.season-pills-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 2px;
}

.season-pill-btn {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 32px;
  padding: 0 11px;
  border-radius: 9999px;
  border: 1px solid rgba(27, 46, 36, 0.22);
  background-color: #f5f0e5;
  color: #2f3e35;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  cursor: pointer;
  transition: all 0.15s ease;
}

.season-pill-btn:hover:not(.active) {
  background-color: #ebe3d2;
  border-color: rgba(27, 46, 36, 0.45);
  color: #111f18;
}

.season-pill-btn.active {
  background-color: #1b2e24;
  border-color: #1b2e24;
  color: #ffffff;
}

.season-pill-icon {
  font-size: 14px;
  color: #d9531e;
}

.season-pill-btn.active .season-pill-icon {
  color: #ff7a45;
}

.season-pill-count {
  font-size: 9px;
  padding: 1px 5px;
  border-radius: 9999px;
  background-color: rgba(27, 46, 36, 0.1);
  color: inherit;
}

.season-pill-btn.active .season-pill-count {
  background-color: rgba(255, 255, 255, 0.18);
  color: #ffffff;
}

.loadout-cards-scroll-shell {
  position: relative;
  display: flex;
  align-items: center;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid rgba(27, 46, 36, 0.12);
}

.loadout-browser-cards {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-wrap: nowrap;
  gap: 8px;
  overflow-x: auto;
  padding: 2px 20px 2px 2px;
  scroll-behavior: smooth;
  scroll-snap-type: x proximity;
}

.loadout-browser-card {
  flex: 0 0 210px;
  width: 210px;
  scroll-snap-align: start;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  text-align: left;
  padding: 10px 12px;
  border-radius: 6px;
  border: 1.5px solid rgba(27, 46, 36, 0.18);
  background-color: #f8f4ec;
  cursor: pointer;
  transition: all 0.16s ease;
}

.loadout-browser-card:hover:not(.active) {
  background-color: #ffffff;
  border-color: rgba(27, 46, 36, 0.45);
}

.loadout-browser-card.active {
  background-color: #fffaf2;
  border-color: #d9531e;
  box-shadow: 0 2px 8px rgba(217, 83, 30, 0.15);
}

.loadout-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  font-size: 9px;
}

.loadout-card-season {
  font-weight: 700;
  color: #d9531e;
  letter-spacing: 0.06em;
}

.loadout-card-temp {
  color: #3f4d44;
  font-weight: 700;
}

.loadout-card-title {
  font-size: 14px;
  font-weight: 600;
  color: #111f18;
  line-height: 1.2;
  width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.loadout-card-meta {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 9.5px;
  color: #3f4d44;
}

.loadout-card-meta strong {
  color: #111f18;
}

/* HIGH-CONTRAST DARK PINE ACTIVE LOADOUT HERO BANNER */
.manifest-hero-card {
  background: linear-gradient(145deg, #1b2e24 0%, #13221a 100%);
  color: #ffffff;
  border: 1.5px solid #0f1c15;
  border-radius: 8px;
  padding: 16px 18px;
  margin-bottom: 18px;
  box-shadow: 0 6px 18px rgba(19, 34, 26, 0.18);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.manifest-top-meta {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.manifest-title-block {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.manifest-kicker {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 9.5px;
  color: #c6d1c9;
  letter-spacing: 0.05em;
}

.kicker-season-badge {
  background-color: #d9531e;
  color: #ffffff;
  padding: 2px 6px;
  border-radius: 3px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.kicker-temp {
  color: #c6d1c9;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.manifest-title {
  font-size: 21px;
  font-weight: 600;
  color: #ffffff;
  line-height: 1.2;
  margin: 0;
}

.manifest-subtitle {
  font-size: 13px;
  line-height: 1.45;
  color: #d6dfd8;
  margin: 2px 0 0;
}

.copy-manifest-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 11px;
  border-radius: 5px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  background-color: rgba(255, 255, 255, 0.12);
  border: 1px solid rgba(255, 255, 255, 0.28);
  color: #ffffff;
  cursor: pointer;
  transition: all 0.15s ease;
  flex-shrink: 0;
}

.copy-manifest-btn:hover {
  background-color: #d9531e;
  border-color: #d9531e;
  color: #ffffff;
}

.manifest-stats-strip {
  display: flex;
  align-items: center;
  justify-content: space-around;
  background-color: rgba(0, 0, 0, 0.24);
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 6px;
  padding: 10px 8px;
}

.manifest-stat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}

.manifest-stat-item .stat-label {
  font-size: 8.5px;
  color: #b4c2b8;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.manifest-stat-item .stat-value {
  font-size: 14px;
  font-weight: 700;
  color: #ffffff;
}

.manifest-stat-item .stat-value small {
  font-size: 9px;
  color: #ff8552;
  margin-left: 2px;
}

.manifest-stat-item .stat-value.accent {
  color: #ff8552;
}

.manifest-stat-sep {
  width: 1px;
  height: 24px;
  background-color: rgba(255, 255, 255, 0.16);
}

.manifest-dispatches-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 10px;
  border-top: 1px solid rgba(255, 255, 255, 0.14);
}

.dispatches-row-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #c6d1c9;
}

.loadout-dispatches-links {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.loadout-dispatch-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 4px;
  background-color: rgba(255, 255, 255, 0.12);
  border: 1px solid rgba(255, 255, 255, 0.25);
  color: #ffffff;
  font-size: 11.5px;
  font-weight: 500;
  text-decoration: none;
  transition: all 0.15s ease;
}

.loadout-dispatch-link:hover {
  background-color: #d9531e;
  border-color: #d9531e;
  color: #ffffff;
}

/* ========================================================================= */
/* HIGH-CONTRAST CATEGORY SECTIONS & SCANNABLE GEAR ITEM ROWS                */
/* ========================================================================= */
.kits-list {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.kit-category-section {
  background-color: #ffffff;
  border: 1.5px solid rgba(27, 46, 36, 0.24);
  border-radius: 8px;
  overflow: visible;
  box-shadow: 0 3px 12px rgba(27, 46, 36, 0.07);
}

.kit-category-section.sort-menu-open {
  position: relative;
  z-index: 25;
}

.gear-kits-section.is-collapsed .category-header {
  border-radius: 6.5px;
  border-bottom-color: transparent;
}

.category-collapse-trigger {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  flex: 1 1 auto;
  min-width: 0;
  padding: 2px 0;
  border: none;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.gear-kits-icon {
  font-size: 15px;
  line-height: 1;
  color: #ff8552;
  flex-shrink: 0;
}

.category-collapse-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: #c6d1c9;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.category-collapse-icon-btn:hover {
  background-color: rgba(255, 255, 255, 0.12);
  color: #ffffff;
}

.category-collapse-chevron {
  font-size: 18px;
  line-height: 1;
  transition: transform 0.16s ease;
}

.category-collapse-chevron.rotated {
  transform: rotate(180deg);
}

.category-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 14px;
  background-color: #1b2e24;
  color: #ffffff;
  border-radius: 6.5px 6.5px 0 0;
  border-bottom: 2px solid #d9531e;
}

.category-header-left {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
}

.category-title {
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.03em;
  color: #ffffff;
  margin: 0;
}

.category-header-sep {
  font-size: 11px;
  color: rgba(198, 209, 201, 0.65);
}

.category-header-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.category-sort-control {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.category-sort-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 7px 0 8px;
  border-radius: 5px;
  background-color: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.22);
  color: #ffffff;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.category-sort-btn:hover {
  background-color: rgba(255, 255, 255, 0.16);
  border-color: rgba(255, 255, 255, 0.4);
}

.category-sort-btn.open {
  background-color: rgba(255, 255, 255, 0.18);
  border-color: #ff8552;
}

.category-sort-icon {
  font-size: 13px;
  line-height: 1;
  color: #ff8552;
  flex-shrink: 0;
}

.category-sort-label {
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.03em;
  line-height: 1;
  color: #ffffff;
  white-space: nowrap;
}

.category-sort-chevron {
  font-size: 14px;
  line-height: 1;
  color: #c6d1c9;
  flex-shrink: 0;
  transition: transform 0.15s ease;
}

.category-sort-chevron.rotated {
  transform: rotate(180deg);
}

.category-sort-menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 40;
  min-width: 116px;
  padding: 4px;
  border-radius: 7px;
  background-color: #26392f;
  border: 1px solid rgba(255, 255, 255, 0.22);
  box-shadow: 0 10px 24px rgba(10, 20, 15, 0.35);
  transform-origin: top right;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.category-sort-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 7px 9px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: #dde6df;
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.02em;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.12s ease, color 0.12s ease;
}

.category-sort-option:hover {
  background-color: rgba(255, 255, 255, 0.1);
  color: #ffffff;
}

.category-sort-option.active {
  background-color: rgba(255, 255, 255, 0.16);
  color: #ffffff;
  font-weight: 700;
}

.category-sort-check {
  font-size: 14px;
  line-height: 1;
  color: #ff8552;
  flex-shrink: 0;
}

.sort-menu-enter-active,
.sort-menu-leave-active {
  transition: opacity 0.14s ease, transform 0.16s cubic-bezier(0.16, 1, 0.3, 1);
}

.sort-menu-enter-from,
.sort-menu-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.98);
}

@media (prefers-reduced-motion: reduce) {
  .sort-menu-enter-active,
  .sort-menu-leave-active {
    transition: none;
  }
}

.category-weight-badge {
  font-size: 9.5px;
  font-weight: 700;
  color: #ffffff;
  background-color: rgba(255, 255, 255, 0.15);
  border: 1px solid rgba(255, 255, 255, 0.24);
  padding: 2px 7px;
  border-radius: 4px;
}

.category-item-count {
  font-size: 10.5px;
  font-weight: 500;
  color: #c6d1c9;
  white-space: nowrap;
}

.items-table {
  display: flex;
  flex-direction: column;
  background-color: #ffffff;
  border-radius: 0 0 6.5px 6.5px;
  overflow: hidden;
}

.gear-item-row {
  display: flex;
  flex-direction: column;
  padding: 9px 14px;
  border-bottom: 1px solid rgba(27, 46, 36, 0.12);
  background-color: #ffffff;
  transition: background-color 0.15s ease, box-shadow 0.15s ease;
}

.gear-item-row:last-child {
  border-bottom: none;
}

.gear-item-row:hover {
  background-color: #faf6ee;
}

.gear-item-row.is-set {
  background-color: #fdfbf6;
}

.gear-item-row.is-expanded {
  background-color: #faf5e8;
  border-top: 1px solid rgba(217, 83, 30, 0.24);
  border-bottom-color: rgba(217, 83, 30, 0.24);
}

.gear-item-row.gear-item-highlighted {
  background-color: rgba(217, 83, 30, 0.1);
  border-top: 1px solid rgba(217, 83, 30, 0.45);
  border-bottom-color: rgba(217, 83, 30, 0.45);
}

.gear-row-main {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
}

.gear-row-trigger {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 36px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0;
  margin: 0;
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.gear-row-trigger:focus-visible {
  outline: 2px solid #d9531e;
  outline-offset: 4px;
  border-radius: 4px;
}

.set-layers-icon {
  font-size: 16px;
  color: #d9531e;
  flex-shrink: 0;
}

.set-count-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 6px;
  border-radius: 3px;
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  background-color: #eedfc5;
  color: #1b2e24;
  border: 1px solid rgba(27, 46, 36, 0.28);
}

.item-primary {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.item-name-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.item-name {
  font-size: 15px;
  font-weight: 600;
  color: #111f18;
  line-height: 1.25;
}

.row-icon-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 9999px;
  flex-shrink: 0;
}

.row-icon-badge .material-symbols-outlined {
  font-size: 13px;
  line-height: 1;
}

.row-icon-badge.packed {
  background-color: rgba(4, 120, 87, 0.12);
  color: #046c4e;
  border: 1px solid rgba(4, 120, 87, 0.28);
}

.row-icon-badge.reviewed {
  background-color: rgba(217, 83, 30, 0.12);
  color: #c24414;
  border: 1px solid rgba(217, 83, 30, 0.3);
}

.item-subtitle-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.item-subtitle {
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.02em;
  color: #526056;
  line-height: 1.3;
}

.set-subtitle-badge {
  display: inline-flex;
  align-items: center;
  padding: 1.5px 6px;
  border-radius: 3px;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.04em;
  background-color: #eedfc5;
  color: #1b2e24;
  border: 1px solid rgba(27, 46, 36, 0.24);
}

.item-side {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.review-quick-btn {
  position: relative;
  z-index: 2;
  flex-shrink: 0;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 8px;
  border-radius: 4px;
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.05em;
  background-color: rgba(217, 83, 30, 0.1);
  border: 1px solid rgba(217, 83, 30, 0.35);
  color: #c24414;
  cursor: pointer;
  transition: all 0.15s ease;
}

.review-quick-btn:hover {
  background-color: #d9531e;
  border-color: #d9531e;
  color: #ffffff;
}

.item-weight {
  font-size: 11.5px;
  font-weight: 700;
  color: #111f18;
  white-space: nowrap;
  background-color: #eef1ee;
  border: 1px solid rgba(27, 46, 36, 0.22);
  padding: 4px 8px;
  border-radius: 4px;
  min-width: 68px;
  text-align: center;
}

@media (max-width: 480px) {
  .review-quick-btn {
    padding: 0 6px;
    font-size: 9px;
  }

  .item-weight {
    min-width: 60px;
  }
}

.row-expand-chevron {
  font-size: 18px;
  color: #5c6960;
}

@media (prefers-reduced-motion: no-preference) {
  .row-expand-chevron {
    transition: transform 0.18s ease, color 0.15s ease;
  }
}

.gear-item-row:hover .row-expand-chevron {
  color: #111f18;
}

.row-expand-chevron.rotated {
  transform: rotate(180deg);
  color: #d9531e;
}

/* PROGRESSIVE DISCLOSURE DRAWER INSIDE EXPANDED ROW */
.item-expanded-drawer {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px dashed rgba(27, 46, 36, 0.18);
  display: flex;
  flex-direction: column;
  gap: 12px;
  cursor: default;
}

.item-drawer-overview {
  display: flex;
  align-items: flex-start;
  gap: 16px;
}

.item-drawer-image {
  width: 156px;
  height: 156px;
  border-radius: 8px;
  object-fit: cover;
  flex-shrink: 0;
  border: 1px solid rgba(27, 46, 36, 0.18);
  background-color: #f4eee1;
}

@media (max-width: 480px) {
  .item-drawer-overview.has-media {
    gap: 12px;
  }

  .item-drawer-image {
    width: 112px;
    height: 112px;
  }
}

.item-drawer-details {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.expanded-product-row {
  display: flex;
  align-items: center;
}

.product-page-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 36px;
  padding: 0 14px;
  border-radius: 6px;
  background-color: #1b2e24;
  color: #faf4e8;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-decoration: none;
  transition: background-color 0.15s ease, transform 0.15s ease;
}

.product-page-btn:hover {
  background-color: #d9531e;
  color: #ffffff;
}

.product-page-btn:focus-visible {
  outline: 2px solid #d9531e;
  outline-offset: 2px;
}

.item-note {
  font-size: 13px;
  color: #26332b;
  line-height: 1.45;
  margin: 0;
  padding-left: 10px;
  border-left: 2.5px solid rgba(27, 46, 36, 0.3);
}

.expanded-actions-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.expanded-meta-label {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #46534b;
  margin-right: 2px;
}

.status-chip {
  padding: 2px 6px;
  border-radius: 3px;
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.status-chip.packed {
  background-color: rgba(4, 120, 87, 0.12);
  color: #046c4e;
  border: 1px solid rgba(4, 120, 87, 0.32);
}

.status-chip.essential {
  background-color: rgba(217, 83, 30, 0.14);
  color: #c24414;
  border: 1px solid rgba(217, 83, 30, 0.38);
}

.status-chip.worn,
.status-chip.ready {
  background-color: rgba(27, 46, 36, 0.1);
  color: #1b2e24;
  border: 1px solid rgba(27, 46, 36, 0.28);
}

.status-chip.consumable,
.status-chip.mixed {
  background-color: rgba(217, 83, 30, 0.1);
  color: #9b370f;
  border: 1px solid rgba(217, 83, 30, 0.3);
}

/* GEAR SET EXPANDED MEMBER LIST */
.seasonal-set-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 6px;
  border-radius: 3px;
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  background-color: rgba(212, 163, 56, 0.16);
  color: #7c580e;
  border: 1px solid rgba(212, 163, 56, 0.55);
}

.seasonal-set-badge.season-spring {
  background-color: #dcfce7;
  color: #166534;
  border-color: rgba(22, 101, 52, 0.35);
}

.seasonal-set-badge.season-summer {
  background-color: #fef3c7;
  color: #92400e;
  border-color: rgba(146, 64, 14, 0.35);
}

.seasonal-set-badge.season-autumn {
  background-color: #ffedd5;
  color: #9a3412;
  border-color: rgba(154, 52, 18, 0.35);
}

.seasonal-set-badge.season-winter {
  background-color: #dbeafe;
  color: #1e3a5f;
  border-color: rgba(30, 58, 95, 0.35);
}

.set-season-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding: 8px 10px;
  border-radius: 6px;
  background-color: #f4eee1;
  border: 1px solid rgba(27, 46, 36, 0.16);
}

.set-season-toggle-group {
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 6px;
  overflow-x: auto;
  max-width: 100%;
  padding-bottom: 1px;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
}

.set-season-toggle-group::-webkit-scrollbar {
  display: none;
}

.set-season-btn {
  flex-shrink: 0;
  min-height: 32px;
  padding: 0 11px;
  border-radius: 9999px;
  border: 1px solid rgba(27, 46, 36, 0.22);
  background-color: #ffffff;
  color: #2f3e35;
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.set-season-btn:hover:not(.active) {
  border-color: #d9531e;
  color: #d9531e;
}

.set-season-btn.active {
  background-color: #1b2e24;
  border-color: #1b2e24;
  color: #ffffff;
}

.set-season-btn:focus-visible,
.gear-submode-btn:focus-visible,
.season-pill-btn:focus-visible,
.loadout-browser-card:focus-visible,
.copy-manifest-btn:focus-visible,
.linked-loadout-chip:focus-visible,
.linked-review-pill:focus-visible,
.affiliate-link-pill:focus-visible,
.review-quick-btn:focus-visible,
.insight-filter-chip:focus-visible,
.primary-ledger-tab:focus-visible,
.reset-filter-btn:focus-visible {
  outline: 2px solid #d9531e;
  outline-offset: 2px;
}

.set-season-weight-readout {
  font-size: 9.5px;
  color: #46534b;
  letter-spacing: 0.05em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.item-weight,
.set-member-weight,
.locker-summary-pill,
.manifest-stat-item .stat-value,
.loadout-card-meta,
.category-weight-badge,
.category-item-count {
  font-variant-numeric: tabular-nums;
}

.set-season-weight-readout strong {
  color: #111f18;
}

.set-season-empty-note {
  margin: 0;
  padding: 8px 10px;
  border-radius: 5px;
  background-color: #f4eee1;
  border: 1px dashed rgba(27, 46, 36, 0.22);
  color: #46534b;
  font-size: 9.5px;
  letter-spacing: 0.04em;
}

.set-members-list.is-seasonal-list {
  background-color: #fffbf2;
  border-color: rgba(212, 163, 56, 0.42);
}

.set-member-row.is-seasonal-member {
  background-color: rgba(212, 163, 56, 0.05);
}

.season-member-pill {
  display: inline-flex;
  align-items: center;
  padding: 1.5px 6px;
  border-radius: 3px;
  font-size: 8px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  border: 1px solid rgba(27, 46, 36, 0.2);
  background-color: #ebe4d5;
  color: #1b2e24;
}

.season-member-pill.season-spring {
  background-color: #dcfce7;
  color: #166534;
  border-color: rgba(22, 101, 52, 0.35);
}

.season-member-pill.season-summer {
  background-color: #fef3c7;
  color: #92400e;
  border-color: rgba(146, 64, 14, 0.35);
}

.season-member-pill.season-autumn {
  background-color: #ffedd5;
  color: #9a3412;
  border-color: rgba(154, 52, 18, 0.35);
}

.season-member-pill.season-winter {
  background-color: #dbeafe;
  color: #1e3a5f;
  border-color: rgba(30, 58, 95, 0.35);
}

.set-drawer-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.set-drawer-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #46534b;
  text-transform: uppercase;
}

.set-members-list {
  list-style: none;
  margin: 0;
  padding: 0;
  background-color: #faf6ee;
  border: 1px solid rgba(27, 46, 36, 0.16);
  border-radius: 6px;
  overflow: hidden;
}

.set-member-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 9px 12px;
  border-bottom: 1px dashed rgba(27, 46, 36, 0.16);
  transition: background-color 0.15s ease;
}

.set-member-row:last-child {
  border-bottom: none;
}

.set-member-row.gear-item-highlighted {
  background-color: rgba(217, 83, 30, 0.12);
}

.set-member-main {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.set-member-thumb {
  width: 36px;
  height: 36px;
  border-radius: 5px;
  object-fit: cover;
  flex-shrink: 0;
  border: 1px solid rgba(27, 46, 36, 0.16);
  background-color: #ffffff;
  margin-top: 1px;
}

.set-member-info {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.set-member-name-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.set-member-name {
  font-size: 14px;
  font-weight: 600;
  color: #111f18;
  line-height: 1.25;
}

.set-member-cat {
  font-size: 8.5px;
  font-weight: 600;
  color: #5c6960;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.set-member-spec {
  font-size: 10.5px;
  color: #46534b;
  line-height: 1.35;
}

.set-member-note {
  font-size: 12.5px;
  color: #26332b;
  font-style: italic;
  margin: 2px 0 0;
}

.set-member-weight {
  flex-shrink: 0;
  font-size: 10.5px;
  font-weight: 700;
  color: #1b2e24;
  background-color: #ffffff;
  border: 1px solid rgba(27, 46, 36, 0.2);
  padding: 2px 7px;
  border-radius: 4px;
  white-space: nowrap;
}

.set-member-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.linked-review-pill,
.linked-loadout-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  width: fit-content;
  max-width: 100%;
  background: #ffffff;
  border: 1px solid rgba(27, 46, 36, 0.28);
  border-radius: 4px;
  padding: 4px 8px;
  font-size: 9.5px;
  line-height: 1.2;
  color: #111f18;
  cursor: pointer;
  text-align: left;
  transition: all 0.15s ease;
}

.linked-review-pill:hover,
.linked-loadout-chip:hover {
  border-color: #d9531e;
  background: rgba(217, 83, 30, 0.08);
  color: #c24414;
}

.pill-topic {
  font-weight: 700;
  color: #d9531e;
  flex-shrink: 0;
}

.pill-sep {
  opacity: 0.45;
  flex-shrink: 0;
}

.pill-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}

.icon-xs {
  font-size: 12px;
  line-height: 1;
}

.text-success {
  color: #047857;
}

.text-secondary {
  color: var(--color-secondary);
}

.affiliate-link-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.25rem 0.6rem;
  border: 1px solid rgba(27, 46, 36, 0.25);
  border-radius: 3px;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--color-primary);
  background: rgba(254, 249, 237, 0.85);
  text-decoration: none;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.affiliate-link-pill:hover {
  background: rgba(217, 83, 30, 0.08);
  border-color: var(--color-secondary);
  color: var(--color-secondary);
}

.affiliate-tag {
  font-size: 0.58rem;
  padding: 0.08rem 0.3rem;
  border-radius: 2px;
  background: rgba(217, 83, 30, 0.12);
  color: var(--color-secondary);
}
</style>
