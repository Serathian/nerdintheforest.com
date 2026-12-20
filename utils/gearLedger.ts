import {
  getMatchingLoadoutsForItem,
  type GearItem,
  type GearSet,
  type GearSetMemberView,
  type Loadout,
  type LoadoutCategory,
  type LoadoutCategoryItem,
  type LoadoutKit
} from './gearKitTransformers'
import type { Dispatch } from '../types/models'
import { formatWeight, resolveGearOutboundLink, slugifyKebab } from './formatters'

export const LOCKER_CATEGORY_KEYWORDS: Record<string, string[]> = {
  PACK: ['pack', 'packs', 'backpack', 'rucksack', 'drybag', 'stuff sack', 'packraft', 'paddle'],
  SLEEP: ['bag', 'bags', 'sleeping', 'quilt', 'pad', 'mat', 'mattress', 'pillow', 'liner', 'down'],
  SHELTER: ['tent', 'tents', 'shelter', 'bivy', 'tarp', 'stake', 'peg', 'poles', 'footprint'],
  COOK: ['stove', 'stoves', 'burner', 'cook', 'cooking', 'pot', 'kettle', 'fuel', 'mug', 'kuksa', 'spork'],
  WATER: ['water', 'filter', 'purifier', 'bottle', 'flask', 'bladder', 'hydration', 'tablets'],
  APPAREL: ['jacket', 'shell', 'coat', 'pants', 'trousers', 'boots', 'gloves', 'hat', 'layer', 'wool', 'apparel', 'clothing', 'socks'],
  'NAVIGATION & TOOLS': ['tool', 'tools', 'knife', 'knives', 'blade', 'saw', 'axe', 'compass', 'navigation', 'map'],
  ELECTRONICS: ['electronics', 'headlamp', 'flashlight', 'light', 'lantern', 'gps', 'inreach', 'satellite', 'powerbank', 'battery', 'solar', 'cable', 'camera', 'watch'],
  'FIELD REPAIR & HYGIENE': ['repair', 'patch', 'tape', 'glue', 'seam', 'kit', 'first aid', 'medical', 'hygiene', 'trowel', 'soap', 'multi-tool']
}

export interface LockerFilterOptions {
  selectedTypes?: string[]
  packedOnly?: boolean
  reviewedOnly?: boolean
  isItemReviewed?: (item: LoadoutCategoryItem | GearSetMemberView) => boolean
}

export interface LockerGearTypeOption {
  key: string
  label: string
  count: number
}

function normalizeGearTypeKey(slug?: string, name?: string): string {
  return slugifyKebab(slug || name || '')
}

function defaultIsItemReviewed(item: LoadoutCategoryItem | GearSetMemberView): boolean {
  return Boolean(item.insightId) || (item.insightIds?.length || 0) > 0
}

/**
 * Filters Equipment Locker categories by category/PACKED selection, gear-type tags,
 * packed/reviewed toggles, and search query.
 * Scans all categories so cross-category set members remain discoverable under their member filters.
 */
export function filterLockerCategories(
  categories: LoadoutCategory[] = [],
  selectedCategory: string = 'ALL',
  searchQuery: string = '',
  options?: LockerFilterOptions
): LoadoutCategory[] {
  const selected = (selectedCategory || 'ALL').trim()
  const query = (searchQuery || '').trim().toLowerCase()
  const terms = query ? query.split(/\s+/).filter(Boolean) : []
  const selectedTypeKeys = new Set(
    (options?.selectedTypes || [])
      .map(t => normalizeGearTypeKey(t))
      .filter(Boolean)
  )
  const packedOnly = Boolean(options?.packedOnly) || selected === 'PACKED'
  const reviewedOnly = Boolean(options?.reviewedOnly)
  const checkReviewed = options?.isItemReviewed || defaultIsItemReviewed

  if (
    (selected === 'ALL' || selected === 'PACKED') &&
    !packedOnly &&
    !reviewedOnly &&
    selectedTypeKeys.size === 0 &&
    terms.length === 0
  ) {
    return categories
  }

  return categories
    .map(cat => {
      const catKeywords = LOCKER_CATEGORY_KEYWORDS[cat.name] || []
      const matchedItems = (cat.items || []).filter(entry => {
        if (packedOnly) {
          const entryPacked = (entry.loadouts?.length || 0) > 0 || entry.status === 'PACKED'
          const memberPacked = entry.members?.some(
            m => (m.loadouts?.length || 0) > 0 || m.status === 'PACKED'
          ) ?? false
          if (!entryPacked && !memberPacked) return false
        }

        if (reviewedOnly) {
          const entryReviewed = checkReviewed(entry)
          const memberReviewed = entry.members?.some(m => checkReviewed(m)) ?? false
          if (!entryReviewed && !memberReviewed) return false
        }

        if (selected !== 'ALL' && selected !== 'PACKED') {
          const matchesEntry = entry.category === selected || entry.categoryKey === selected
          const matchesMember = entry.members?.some(
            m => m.category === selected || m.categoryKey === selected
          ) ?? false
          if (!matchesEntry && !matchesMember) return false
        }

        if (selectedTypeKeys.size > 0) {
          const entryTypeKey = normalizeGearTypeKey(entry.gearTypeSlug, entry.gearType)
          const matchesEntryType = Boolean(entryTypeKey && selectedTypeKeys.has(entryTypeKey))
          const matchesMemberType = entry.members?.some(m => {
            const memberTypeKey = normalizeGearTypeKey(m.gearTypeSlug, m.gearType)
            return Boolean(memberTypeKey && selectedTypeKeys.has(memberTypeKey))
          }) ?? false
          if (!matchesEntryType && !matchesMemberType) return false
        }

        if (terms.length === 0) return true

        const entryKeywords = entry.category ? (LOCKER_CATEGORY_KEYWORDS[entry.category] || []) : []
        const memberTokens = (entry.members || []).flatMap(m => [
          m.name,
          m.brand,
          m.gearType,
          m.spec,
          m.note,
          m.category,
          m.categoryKey,
          m.status,
          ...(m.seasons || []),
          ...(m.category ? (LOCKER_CATEGORY_KEYWORDS[m.category] || []) : [])
        ])

        const searchableText = [
          entry.name,
          entry.brand,
          entry.gearType,
          entry.spec,
          entry.note,
          entry.status,
          entry.category,
          entry.categoryKey,
          cat.name,
          ...catKeywords,
          ...entryKeywords,
          ...memberTokens
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()

        return terms.every(term => searchableText.includes(term))
      })

      return { ...cat, items: matchedItems }
    })
    .filter(cat => cat.items.length > 0)
}

/**
 * Extracts available Gear Type tag filters from the locker catalog with deduplicated item counts.
 */
export function getAvailableLockerGearTypes(
  categories: LoadoutCategory[] = [],
  cmsGearTypes: Array<{ name: string; slug: string }> = []
): LockerGearTypeOption[] {
  const labelByKey = new Map<string, string>()
  for (const t of cmsGearTypes || []) {
    const key = normalizeGearTypeKey(t.slug, t.name)
    if (key && t.name?.trim()) {
      labelByKey.set(key, t.name.trim())
    }
  }

  const itemIdsByType = new Map<string, Set<string>>()
  const register = (itemId: string, slug?: string, name?: string) => {
    const key = normalizeGearTypeKey(slug, name)
    if (!key) return
    if (!labelByKey.has(key) && name?.trim()) {
      labelByKey.set(key, name.trim())
    }
    if (!itemIdsByType.has(key)) {
      itemIdsByType.set(key, new Set())
    }
    itemIdsByType.get(key)!.add(itemId)
  }

  for (const cat of categories || []) {
    for (const entry of cat.items || []) {
      if (entry.isSet && Array.isArray(entry.members)) {
        for (const m of entry.members) {
          register(String(m.id), m.gearTypeSlug, m.gearType)
        }
      } else {
        register(String(entry.id), entry.gearTypeSlug, entry.gearType)
      }
    }
  }

  return Array.from(itemIdsByType.entries())
    .map(([key, ids]) => ({
      key,
      label: labelByKey.get(key) || key,
      count: ids.size
    }))
    .sort((a, b) => a.label.localeCompare(b.label))
}

/**
 * Computes total unique item count and total weight (kg) across visible locker categories,
 * deduplicating by underlying gearItem.id so items shared across >1 set are never double-counted.
 */
export function computeLockerSummary(categories: LoadoutCategory[] = []): {
  itemCount: number
  totalWeightKg: string
} {
  const seenIds = new Set<string>()
  let totalGrams = 0

  for (const cat of categories || []) {
    for (const entry of cat.items || []) {
      if (entry.isSet && Array.isArray(entry.members)) {
        for (const member of entry.members) {
          const memberId = String(member.id)
          if (!seenIds.has(memberId)) {
            seenIds.add(memberId)
            totalGrams += Number(member.weightGrams) || 0
          }
        }
      } else {
        const entryId = String(entry.id)
        if (!seenIds.has(entryId)) {
          seenIds.add(entryId)
          totalGrams += Number(entry.weightGrams) || 0
        }
      }
    }
  }

  return {
    itemCount: seenIds.size,
    totalWeightKg: (totalGrams / 1000).toFixed(2)
  }
}

/**
 * Counts underlying gear items represented by a category's rows (counting members for set rows).
 */
export function getCategoryUnderlyingItemCount(items: LoadoutCategoryItem[] = []): number {
  return (items || []).reduce(
    (sum, entry) => sum + (entry.isSet && Array.isArray(entry.members) ? entry.members.length : 1),
    0
  )
}

export type CategorySortOption = 'weight-asc' | 'weight-desc' | 'name-asc' | 'name-desc'

export const CATEGORY_SORT_OPTIONS: ReadonlyArray<{ id: CategorySortOption; label: string }> = [
  { id: 'weight-asc', label: 'Weight ↑' },
  { id: 'weight-desc', label: 'Weight ↓' },
  { id: 'name-asc', label: 'Name A–Z' },
  { id: 'name-desc', label: 'Name Z–A' }
]

export function getCategorySortLabel(sortBy: CategorySortOption = 'weight-asc'): string {
  return CATEGORY_SORT_OPTIONS.find(opt => opt.id === sortBy)?.label || 'Weight ↑'
}

/**
 * Formats an uppercase category header name into clean Title Case while preserving '&'.
 * e.g. "ELECTRONICS" -> "Electronics", "FIELD REPAIR & HYGIENE" -> "Field Repair & Hygiene".
 */
export function formatCategoryHeaderTitle(name: string): string {
  const trimmed = (name || '').trim()
  if (!trimmed) return ''
  return trimmed
    .toLowerCase()
    .split(/\s+/)
    .map(word => (word === '&' ? '&' : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(' ')
}

/**
 * Returns a new array of category items sorted by weight or name (default: weight ascending).
 */
export function sortCategoryItems(
  items: LoadoutCategoryItem[] = [],
  sortBy: CategorySortOption = 'weight-asc'
): LoadoutCategoryItem[] {
  const copy = [...(items || [])]
  return copy.sort((a, b) => {
    const aName = (a.name || '').trim()
    const bName = (b.name || '').trim()
    const nameAsc = aName.localeCompare(bName, undefined, { sensitivity: 'base' })

    if (sortBy === 'name-asc') return nameAsc
    if (sortBy === 'name-desc') return -nameAsc

    const aWeight = Number(a.weightGrams) || 0
    const bWeight = Number(b.weightGrams) || 0
    const weightDiff = sortBy === 'weight-desc' ? bWeight - aWeight : aWeight - bWeight
    return weightDiff !== 0 ? weightDiff : nameAsc
  })
}

/**
 * Finds the parent GearSet row containing a given gear item ID in unfiltered locker categories.
 */
export function findParentSetForGearItem(
  categories: LoadoutCategory[] = [],
  gearItemId: string | number
): LoadoutCategoryItem | null {
  const targetId = String(gearItemId)
  for (const cat of categories || []) {
    for (const entry of cat.items || []) {
      if (entry.isSet && entry.members?.some(m => String(m.id) === targetId)) {
        return entry
      }
    }
  }
  return null
}

/**
 * Formats the monospaced set badge shown on collapsed set rows.
 */
export function getSetBadgeLabel(item: LoadoutCategoryItem): string {
  if (!item.isSet || !item.members) return ''
  const packedCount = item.members.length
  const totalCount = item.totalSetItemsCount ?? packedCount
  if (totalCount > packedCount) {
    return `SET • ${packedCount}/${totalCount} ITEMS`
  }
  return `SET • ${packedCount} ${packedCount === 1 ? 'ITEM' : 'ITEMS'}`
}

/**
 * Formats the compact subtitle shown under a collapsed gear item row:
 * e.g. "Helle - Knife" (or just "Helle" when gearType is unset).
 */
export function getGearItemSubtitle(item: {
  brand?: string
  gearType?: string | { name?: string }
}): string {
  const brand = (item.brand || '').trim()
  const rawType = typeof item.gearType === 'string' ? item.gearType : item.gearType?.name
  const typeLabel = (rawType || '').trim()
  return [brand, typeLabel].filter(Boolean).join(' - ')
}

/**
 * Formats the compact subtitle badge shown under a collapsed gear set row:
 * e.g. "Set - 4 items" or "Set - 2/4 items".
 */
export function getCompactSetSubtitle(item: LoadoutCategoryItem): string {
  if (!item.isSet || !item.members) return ''
  const packedCount = item.members.length
  const totalCount = item.totalSetItemsCount ?? packedCount
  if (totalCount > packedCount) {
    return `Set - ${packedCount}/${totalCount} items`
  }
  return `Set - ${packedCount} ${packedCount === 1 ? 'item' : 'items'}`
}

/**
 * Builds the product page route path for a gear item, preferring its slug with ID fallback.
 */
export function getGearItemProductPath(item: { slug?: string; id: string | number }): string {
  const key = (item.slug || '').trim() || String(item.id)
  return `/gear/items/${encodeURIComponent(key)}`
}

/**
 * Builds the dedicated page route path for a field loadout, preferring its slug with ID fallback.
 */
export function getLoadoutPath(loadout: { slug?: string; id: string | number }): string {
  const key = (loadout.slug || '').trim() || String(loadout.id)
  return `/gear/loadouts/${encodeURIComponent(key)}`
}

/**
 * Builds the dedicated page route path for a gear review, preferring its slug with ID fallback.
 */
export function getGearReviewPath(review: { slug?: string; id: string | number }): string {
  const key = (review.slug || '').trim() || String(review.id)
  return `/gear/reviews/${encodeURIComponent(key)}`
}

/**
 * Resolves legacy `/gear?...` query-param URLs to their dedicated path-based routes.
 */
export function resolveLegacyGearRedirect(
  query: Record<string, any>,
  options?: {
    insights?: Array<{ id: string | number; slug?: string }>
    loadouts?: Array<{ id: string | number; slug?: string }>
  }
): string | null {
  const insightParam = query?.insight ? String(query.insight).trim() : ''
  if (insightParam) {
    const match = options?.insights?.find(
      i => String(i.id) === insightParam || (i.slug && i.slug === insightParam)
    )
    return getGearReviewPath(match || { id: insightParam, slug: insightParam })
  }

  const loadoutParam = query?.loadout ? String(query.loadout).trim() : ''
  if (loadoutParam) {
    const match = options?.loadouts?.find(
      k => String(k.id) === loadoutParam || (k.slug && k.slug === loadoutParam)
    )
    return getLoadoutPath(match || { id: loadoutParam, slug: loadoutParam })
  }

  if (query?.submode === 'loadouts') {
    return '/gear/loadouts'
  }

  if (query?.tab === 'gear') {
    return '/gear/locker'
  }

  return null
}

/**
 * Resolves legacy `/?dispatch=...`, `/?story=...`, and `/?location=...` query-param URLs
 * to their dedicated `/atlas/...` routes.
 */
export function resolveLegacyAtlasRedirect(query: Record<string, any>): string | null {
  const dispatchParam = query?.dispatch || query?.story
  if (dispatchParam && String(dispatchParam).trim()) {
    return `/atlas/dispatch/${encodeURIComponent(String(dispatchParam).trim())}`
  }

  const locationParam = query?.location
  if (locationParam && String(locationParam).trim()) {
    return `/atlas/location/${encodeURIComponent(String(locationParam).trim())}`
  }

  return null
}

/**
 * Derives published field trips (dispatches) where this gear item was carried via a linked loadout or gear set.
 */
export function getTripsForGearItem(
  item: GearItem,
  loadouts: Loadout[] = [],
  gearSets: GearSet[] = [],
  dispatches: Dispatch[] = []
): Dispatch[] {
  const matchingLoadouts = getMatchingLoadoutsForItem(item, loadouts, gearSets)
  if (matchingLoadouts.length === 0) return []

  const loadoutKeys = new Set<string>()
  for (const ref of matchingLoadouts) {
    if (ref.id) loadoutKeys.add(String(ref.id))
    if (ref.slug) loadoutKeys.add(ref.slug)
  }
  for (const ld of loadouts) {
    if (loadoutKeys.has(String(ld.id)) || (ld.slug && loadoutKeys.has(ld.slug))) {
      loadoutKeys.add(String(ld.id))
      if (ld.slug) loadoutKeys.add(ld.slug)
    }
  }

  const seenSlugs = new Set<string>()
  const matched: Dispatch[] = []
  for (const d of dispatches) {
    if (!d || d.status !== 'published' || !d.loadout) continue
    const refs: string[] = []
    if (typeof d.loadout === 'object' && d.loadout !== null) {
      if (d.loadout.id != null) refs.push(String(d.loadout.id))
      if (d.loadout.slug) refs.push(d.loadout.slug)
    } else {
      refs.push(String(d.loadout))
    }
    if (!refs.some(r => loadoutKeys.has(r))) continue
    const key = d.slug || String(d.id)
    if (seenSlugs.has(key)) continue
    seenSlugs.add(key)
    matched.push(d)
  }

  return matched.sort((a, b) => {
    const aTime = Date.parse(a.startDate || a.publishedAt || '') || 0
    const bTime = Date.parse(b.startDate || b.publishedAt || '') || 0
    return bTime - aTime
  })
}

/**
 * Resolves all safe http(s) purchase/affiliate links for a gear item's Product Page,
 * combining structured buyLinks with the legacy affiliateUrl/productUrl fields.
 */
export function resolveAllGearBuyLinks(item: {
  buyLinks?: Array<{ label: string; url: string; isAffiliate?: boolean }>
  affiliateUrl?: string
  productUrl?: string
  merchantName?: string
  isAffiliate?: boolean
}): Array<{ label: string; url: string; isAffiliate: boolean; rel: string }> {
  const out: Array<{ label: string; url: string; isAffiliate: boolean; rel: string }> = []
  const seenUrls = new Set<string>()

  const pushIfValid = (rawUrl: string, label: string, isAffiliate: boolean) => {
    try {
      const parsed = new URL(rawUrl.trim())
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return
      const href = parsed.toString()
      if (seenUrls.has(href)) return
      seenUrls.add(href)
      out.push({
        label: label.trim() || 'View Product',
        url: href,
        isAffiliate,
        rel: isAffiliate ? 'sponsored noopener noreferrer' : 'noopener noreferrer'
      })
    } catch {
      // Ignore invalid URLs
    }
  }

  for (const link of item.buyLinks || []) {
    if (link?.url) {
      pushIfValid(link.url, link.label || 'View Product', Boolean(link.isAffiliate))
    }
  }

  const legacy = resolveGearOutboundLink(item)
  if (legacy) {
    pushIfValid(legacy.url, legacy.label, legacy.isAffiliate)
  }

  return out
}

/**
 * Formats the section heading label inside an expanded gear set drawer.
 */
export function getSetSectionLabel(item: LoadoutCategoryItem): string {
  if (!item.isSet || !item.members) return ''
  const packedCount = item.members.length
  const totalCount = item.totalSetItemsCount ?? packedCount
  if (totalCount > packedCount) {
    return `PACKED FROM SET (${packedCount} OF ${totalCount})`
  }
  return `SET CONTENTS (${packedCount} ${packedCount === 1 ? 'ITEM' : 'ITEMS'})`
}

export const GEAR_SET_SEASON_FILTERS = [
  { id: 'all', label: 'All Seasons' },
  { id: 'spring', label: 'Spring' },
  { id: 'summer', label: 'Summer' },
  { id: 'autumn', label: 'Autumn' },
  { id: 'winter', label: 'Winter' }
] as const

/**
 * Returns core items belonging to a gear set regardless of season.
 */
export function getCoreSetMembers(item: LoadoutCategoryItem): GearSetMemberView[] {
  return (item.members || []).filter(m => !Array.isArray(m.seasons) || m.seasons.length === 0)
}

/**
 * Returns seasonal conditional members belonging to a gear set, filtered optionally to one active season.
 */
export function getSeasonalSetMembers(
  item: LoadoutCategoryItem,
  activeSeason: string = 'all'
): GearSetMemberView[] {
  const normalized = (activeSeason || 'all').toLowerCase()
  return (item.members || []).filter(m => {
    if (!Array.isArray(m.seasons) || m.seasons.length === 0) return false
    if (normalized === 'all') return true
    return m.seasons.some(s => s.toLowerCase() === normalized)
  })
}

/**
 * Calculates formatted set weight for either all seasonal variants or one active preview season.
 */
export function getSetConfiguredWeightFormatted(
  item: LoadoutCategoryItem,
  activeSeason: string = 'all'
): string {
  const normalized = (activeSeason || 'all').toLowerCase()
  if (normalized === 'all') {
    return item.weight
  }
  const activeMembers = [
    ...getCoreSetMembers(item),
    ...getSeasonalSetMembers(item, normalized)
  ]
  const totalGrams = activeMembers.reduce((sum, m) => sum + (Number(m.weightGrams) || 0), 0)
  return formatWeight(totalGrams)
}

/**
 * Formats a member season key into an uppercase display pill label.
 */
export function formatMemberSeasonLabel(season: string): string {
  return (season || '').trim().toUpperCase()
}

export interface LockerSetSection {
  id: string
  label: string
  icon: string
  isSeasonal: boolean
  members: GearSetMemberView[]
}

/**
 * Groups set members into core (all-season) and seasonal-variation sections for Equipment Locker accordions.
 */
export function getLockerSetSections(
  item: LoadoutCategoryItem,
  activeSeason: string = 'all'
): LockerSetSection[] {
  if (!item?.isSet || !Array.isArray(item.members) || item.members.length === 0) {
    return []
  }
  if (!item.hasSeasonalItems) {
    return [
      {
        id: 'all',
        label: getSetSectionLabel(item),
        icon: 'layers',
        isSeasonal: false,
        members: item.members
      }
    ]
  }

  const normalized = (activeSeason || 'all').toLowerCase()
  const core = getCoreSetMembers(item)
  const seasonal = getSeasonalSetMembers(item, normalized)
  const sections: LockerSetSection[] = []

  if (core.length > 0) {
    sections.push({
      id: 'core',
      label: `CORE KIT (ALL SEASONS • ${core.length})`,
      icon: 'layers',
      isSeasonal: false,
      members: core
    })
  }

  if (seasonal.length > 0) {
    const seasonSuffix = normalized === 'all' ? 'ALL VARIATIONS' : normalized.toUpperCase()
    sections.push({
      id: 'seasonal',
      label: `SEASONAL VARIATIONS (${seasonSuffix} • ${seasonal.length})`,
      icon: 'calendar_month',
      isSeasonal: true,
      members: seasonal
    })
  }

  return sections
}

/**
 * Formats a LoadoutKit into a Markdown packing manifest with indented sub-bullets for set members.
 */
export function formatLoadoutManifestMarkdown(loadoutKit: LoadoutKit): string {
  const baseWeight = (Number(loadoutKit.baseWeightKg) || 0).toFixed(2)
  const itemCount =
    loadoutKit.totalItemsCount ??
    (loadoutKit.categories || []).reduce(
      (sum, cat) => sum + getCategoryUnderlyingItemCount(cat.items),
      0
    )

  const lines = [
    `# NERD IN THE FOREST — LOADOUT MANIFEST: ${loadoutKit.title}`,
    `Season: ${loadoutKit.label} // Temp: ${loadoutKit.tempRange}`,
    `Terrain: ${loadoutKit.terrain || 'Nordic Wilderness'}`,
    `Base Weight: ${baseWeight} KG // Total Items: ${itemCount}`,
    ''
  ]

  for (const cat of loadoutKit.categories || []) {
    lines.push(`## ${cat.name}`)
    for (const item of cat.items || []) {
      if (item.isSet && item.members?.length) {
        lines.push(`- [${item.status}] ${item.name} (${item.weight} • ${item.members.length} items)`)
        for (const m of item.members) {
          lines.push(m.spec ? `  - ${m.name} (${m.weight}) — ${m.spec}` : `  - ${m.name} (${m.weight})`)
        }
      } else {
        lines.push(item.spec ? `- [${item.status}] ${item.name} (${item.weight}) — ${item.spec}` : `- [${item.status}] ${item.name} (${item.weight})`)
      }
    }
    lines.push('')
  }

  return lines.join('\n')
}
