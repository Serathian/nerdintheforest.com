import type { GearSetMemberView, LoadoutCategory, LoadoutCategoryItem, LoadoutKit } from '../data/mockGearData'
import { formatWeight } from './formatters'

export const LOCKER_CATEGORY_KEYWORDS: Record<string, string[]> = {
  SHELTER: ['tent', 'tents', 'shelter', 'bivy', 'tarp', 'stake', 'peg', 'poles', 'footprint'],
  SLEEP: ['bag', 'bags', 'sleeping', 'quilt', 'pad', 'mat', 'mattress', 'pillow', 'liner', 'down'],
  COOK: ['stove', 'stoves', 'burner', 'cook', 'cooking', 'pot', 'kettle', 'fuel', 'mug', 'kuksa', 'spork'],
  WATER: ['water', 'filter', 'purifier', 'bottle', 'flask', 'bladder', 'hydration', 'tablets'],
  PACK: ['pack', 'packs', 'backpack', 'rucksack', 'drybag', 'stuff sack', 'packraft', 'paddle'],
  APPAREL: ['jacket', 'shell', 'coat', 'pants', 'trousers', 'boots', 'gloves', 'hat', 'layer', 'wool', 'apparel', 'clothing', 'socks'],
  'NAVIGATION & TOOLS': ['tool', 'tools', 'knife', 'knives', 'blade', 'saw', 'axe', 'compass', 'navigation', 'map'],
  ELECTRONICS: ['electronics', 'headlamp', 'flashlight', 'light', 'lantern', 'gps', 'inreach', 'satellite', 'powerbank', 'battery', 'solar', 'cable', 'camera', 'watch'],
  'FIELD REPAIR & HYGIENE': ['repair', 'patch', 'tape', 'glue', 'seam', 'kit', 'first aid', 'medical', 'hygiene', 'trowel', 'soap', 'multi-tool']
}

/**
 * Filters Equipment Locker categories by category/PACKED selection and search query.
 * Scans all categories so cross-category set members remain discoverable under their member category filter.
 */
export function filterLockerCategories(
  categories: LoadoutCategory[] = [],
  selectedCategory: string = 'ALL',
  searchQuery: string = ''
): LoadoutCategory[] {
  const selected = (selectedCategory || 'ALL').trim()
  const query = (searchQuery || '').trim().toLowerCase()
  const terms = query ? query.split(/\s+/).filter(Boolean) : []

  if (selected === 'ALL' && terms.length === 0) {
    return categories
  }

  return categories
    .map(cat => {
      const catKeywords = LOCKER_CATEGORY_KEYWORDS[cat.name] || []
      const matchedItems = (cat.items || []).filter(entry => {
        if (selected === 'PACKED') {
          const entryPacked = (entry.loadouts?.length || 0) > 0 || entry.status === 'PACKED'
          const memberPacked = entry.members?.some(
            m => (m.loadouts?.length || 0) > 0 || m.status === 'PACKED'
          ) ?? false
          if (!entryPacked && !memberPacked) return false
        } else if (selected !== 'ALL') {
          const matchesEntry = entry.category === selected || entry.categoryKey === selected
          const matchesMember = entry.members?.some(
            m => m.category === selected || m.categoryKey === selected
          ) ?? false
          if (!matchesEntry && !matchesMember) return false
        }

        if (terms.length === 0) return true

        const entryKeywords = entry.category ? (LOCKER_CATEGORY_KEYWORDS[entry.category] || []) : []
        const memberTokens = (entry.members || []).flatMap(m => [
          m.name,
          m.brand,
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
