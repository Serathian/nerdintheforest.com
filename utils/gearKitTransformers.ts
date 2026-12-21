import type {
  GearItem as ModelGearItem,
  GearSet,
  GearReview,
  Loadout,
  LoadoutGearSetEntry,
  GearCategory,
  GearReviewTopic,
  LoadoutSeason,
  LoadoutItemStatus
} from '../types/models'
import type {
  GearInsight,
  GearItemLoadoutRef,
  GearItemSetRef,
  LoadoutDispatchRef,
  GearItemViewFields,
  GearSetMemberView,
  LoadoutCategoryItem,
  LoadoutCategory,
  LoadoutKit
} from '../types/gear'
import {
  buildCmsImageSrcset,
  calculateReadTime,
  formatWeight,
  calculateLoadoutStats,
  doesExtraItemApplyToSeason,
  getMatchingSeasonalGearEntries,
  selectCmsImageUrl
} from './formatters'

export type {
  ModelGearItem as GearItem,
  GearSet,
  GearReview,
  Loadout,
  LoadoutGearSetEntry,
  GearCategory,
  GearReviewTopic,
  LoadoutSeason,
  LoadoutItemStatus,
  GearInsight,
  GearItemLoadoutRef,
  GearItemSetRef,
  LoadoutDispatchRef,
  GearItemViewFields,
  GearSetMemberView,
  LoadoutCategoryItem,
  LoadoutCategory,
  LoadoutKit
}

export const CATEGORY_NAMES: Record<GearCategory, string> = {
  pack: 'PACK',
  sleep: 'SLEEP',
  shelter: 'SHELTER',
  cook: 'COOK',
  water: 'WATER',
  apparel: 'APPAREL',
  navigation_tools: 'NAVIGATION & TOOLS',
  electronics: 'ELECTRONICS',
  hygiene_repair: 'FIELD REPAIR & HYGIENE'
}

export const LOADOUT_CATEGORY_ORDER: readonly string[] = [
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

/**
 * Sorts loadout/locker categories into logical packing order:
 * Pack -> Sleep -> Shelter -> Cook -> Water -> Apparel -> Navigation & Tools -> Electronics -> Field Repair & Hygiene.
 * Any unrecognized categories are placed at the end alphabetically.
 */
export function sortLoadoutCategories(categories: LoadoutCategory[] = []): LoadoutCategory[] {
  return [...categories].sort((a, b) => {
    const aName = (a.name || '').trim().toUpperCase()
    const bName = (b.name || '').trim().toUpperCase()
    const aIdx = LOADOUT_CATEGORY_ORDER.indexOf(aName)
    const bIdx = LOADOUT_CATEGORY_ORDER.indexOf(bName)

    if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx
    if (aIdx !== -1) return -1
    if (bIdx !== -1) return 1
    return aName.localeCompare(bName)
  })
}

function pickGearLinkFields(item: ModelGearItem) {
  return {
    productUrl: item.productUrl,
    affiliateUrl: item.affiliateUrl,
    merchantName: item.merchantName,
    isAffiliate: item.isAffiliate,
    ...(item.buyLinks && item.buyLinks.length > 0 ? { buyLinks: item.buyLinks } : {})
  }
}

function resolveGearGallery(
  item: { gallery?: Array<{ image: any; caption?: string }> }
): Array<{ url: string; thumbnailUrl?: string; srcset?: string; caption?: string }> | undefined {
  if (!Array.isArray(item.gallery) || item.gallery.length === 0) return undefined
  const entries = item.gallery
    .map(g => {
      const url = selectCmsImageUrl(g.image, 'hero')
      if (!url) return null
      const thumbnailUrl = selectCmsImageUrl(g.image, 'thumbnail')
      const srcset = buildCmsImageSrcset(g.image)
      return {
        url,
        ...(thumbnailUrl && thumbnailUrl !== url ? { thumbnailUrl } : {}),
        ...(srcset ? { srcset } : {}),
        ...(g.caption ? { caption: g.caption } : {})
      }
    })
    .filter((g): g is { url: string; thumbnailUrl?: string; srcset?: string; caption?: string } => g !== null)
  return entries.length > 0 ? entries : undefined
}

function formatGearItemSpec(item: ModelGearItem): string {
  return item.specNote ? `${item.brand} • ${item.specNote}` : `${item.brand} • ${formatWeight(item.weightGrams)}`
}

function buildGearItemViewFields(
  item: ModelGearItem,
  reviews: GearReview[],
  options: {
    status: GearItemViewFields['status']
    note: string
    spec?: string
    category?: string
    loadouts?: GearItemLoadoutRef[]
  }
): GearItemViewFields {
  const matchingReviews = getMatchingReviewsForItem(item, reviews)
  return {
    id: String(item.id),
    slug: item.slug,
    name: item.name,
    brand: item.brand,
    gearType: item.gearType?.name,
    gearTypeSlug: item.gearType?.slug,
    spec: options.spec ?? (item.specNote || `${item.brand} • ${formatWeight(item.weightGrams)}`),
    specNote: item.specNote,
    image: selectCmsImageUrl(item.image, 'thumbnail'),
    imageSrcset: buildCmsImageSrcset(item.image),
    gallery: resolveGearGallery(item),
    status: options.status,
    weight: formatWeight(item.weightGrams),
    weightGrams: item.weightGrams,
    note: options.note,
    category: options.category ?? (CATEGORY_NAMES[item.category] || 'MISC'),
    categoryKey: item.category,
    insightId: matchingReviews[0]?.id,
    insightIds: matchingReviews.map(r => r.id),
    ...(options.loadouts ? { loadouts: options.loadouts } : {}),
    ...pickGearLinkFields(item)
  }
}

export function getMatchingReviewsForItem(item: ModelGearItem, reviews: GearReview[] = []): GearReview[] {
  return reviews.filter(r => {
    const rItem = r.gearItem as ModelGearItem
    if (rItem && typeof rItem === 'object') {
      return String(rItem.id) === String(item.id) || rItem.name?.toLowerCase() === item.name?.toLowerCase()
    }
    return String(r.gearItem) === String(item.id)
  })
}

function resolveGearSetRef(ref: GearSet | string | null | undefined, gearSets: GearSet[] = []): GearSet | null {
  if (!ref) return null
  if (typeof ref === 'object') return ref
  const refStr = String(ref)
  return gearSets.find(s => String(s.id) === refStr || s.slug === refStr) || null
}

function getSetMemberId(ref: ModelGearItem | string | null | undefined): string | null {
  if (!ref) return null
  if (typeof ref === 'object') {
    return ref.id != null ? String(ref.id) : null
  }
  const str = String(ref)
  return str || null
}

interface ScopedSetMemberEntry {
  id: string
  ref: ModelGearItem | string
  seasons?: LoadoutSeason[]
  note?: string
}

function getScopedSetMemberEntries(set: GearSet, season?: LoadoutSeason): ScopedSetMemberEntry[] {
  const byId = new Map<string, ScopedSetMemberEntry>()
  const coreIds = new Set<string>()
  const orderedIds: string[] = []

  for (const ref of set.items || []) {
    const id = getSetMemberId(ref)
    if (!id || coreIds.has(id)) continue
    coreIds.add(id)
    orderedIds.push(id)
    byId.set(id, { id, ref })
  }

  for (const seasonalEntry of getMatchingSeasonalGearEntries(set, season)) {
    const id = getSetMemberId(seasonalEntry.item)
    if (!id || coreIds.has(id)) continue

    const existing = byId.get(id)
    if (existing) {
      const mergedSeasons = [...(existing.seasons || [])]
      for (const s of seasonalEntry.seasons) {
        if (!mergedSeasons.includes(s)) mergedSeasons.push(s)
      }
      existing.seasons = mergedSeasons
      if (!existing.note && seasonalEntry.note) {
        existing.note = seasonalEntry.note
      }
      continue
    }

    orderedIds.push(id)
    byId.set(id, {
      id,
      ref: seasonalEntry.item,
      seasons: [...seasonalEntry.seasons],
      note: seasonalEntry.note
    })
  }

  return orderedIds.map(id => byId.get(id)!)
}

function getValidExtraItems(set: GearSet, season?: LoadoutSeason) {
  return (set.extraItems || []).filter(
    e => e && typeof e.name === 'string' && e.name.trim().length > 0 && doesExtraItemApplyToSeason(e, season)
  )
}

function buildExtraMemberViews(
  set: GearSet,
  status: GearSetMemberView['status'],
  season?: LoadoutSeason
): GearSetMemberView[] {
  return getValidExtraItems(set, season).map((extra, idx) => {
    const grams = Number(extra.weightGrams) || 0
    return {
      id: `extra-${set.id}-${extra.id || idx}`,
      name: extra.name.trim(),
      spec: '',
      status,
      weight: grams > 0 ? formatWeight(grams) : '—',
      weightGrams: grams,
      note: extra.note || '',
      category: 'ACCESSORY',
      isExtraItem: true,
      ...(Array.isArray(extra.seasons) && extra.seasons.length > 0 ? { seasons: extra.seasons } : {})
    }
  })
}

function matchesGearItemRef(
  ref: ModelGearItem | string | null | undefined,
  itemIdStr: string,
  itemNameLower?: string
): boolean {
  if (!ref) return false
  if (typeof ref === 'object') {
    const m = ref as ModelGearItem
    return String(m.id) === itemIdStr || (!!itemNameLower && m.name?.toLowerCase() === itemNameLower)
  }
  return String(ref) === itemIdStr
}

export function getMatchingLoadoutsForItem(
  item: ModelGearItem,
  loadouts: Loadout[] = [],
  gearSets: GearSet[] = []
): GearItemLoadoutRef[] {
  const matches: GearItemLoadoutRef[] = []
  const itemIdStr = String(item.id)
  const itemNameLower = item.name?.toLowerCase()

  loadouts.forEach(loadout => {
    const hasInItems = (loadout.items || []).some(
      entry => Boolean(entry && matchesGearItemRef(entry.item, itemIdStr, itemNameLower))
    )

    const hasInSets = (loadout.gearSets || []).some(setEntry => {
      if (!setEntry || !setEntry.gearSet) return false
      const resolvedSet = resolveGearSetRef(setEntry.gearSet, gearSets)
      if (!resolvedSet) return false
      const effectiveSeason = setEntry.seasonVariant || loadout.season
      return getScopedSetMemberEntries(resolvedSet, effectiveSeason).some(
        entry => matchesGearItemRef(entry.ref, itemIdStr, itemNameLower)
      )
    })

    if (hasInItems || hasInSets) {
      matches.push(toLoadoutRef(loadout))
    }
  })
  return matches
}

export function getMatchingGearSetsForItem(
  item: ModelGearItem,
  gearSets: GearSet[] = []
): GearItemSetRef[] {
  const matches: GearItemSetRef[] = []
  const seen = new Set<string>()
  const itemIdStr = String(item.id)
  const itemNameLower = item.name?.toLowerCase()

  gearSets.forEach(set => {
    if (!set) return
    const setKey = String(set.id || set.slug)
    if (seen.has(setKey)) return
    const hasMember = getScopedSetMemberEntries(set).some(
      entry => matchesGearItemRef(entry.ref, itemIdStr, itemNameLower)
    )
    if (hasMember) {
      seen.add(setKey)
      matches.push({
        id: String(set.id),
        slug: set.slug || String(set.id),
        name: set.name
      })
    }
  })

  return matches
}

function toLoadoutRef(loadout: Loadout): GearItemLoadoutRef {
  return {
    id: loadout.slug || String(loadout.id),
    slug: loadout.slug || String(loadout.id),
    title: loadout.title,
    season: (loadout.season || 'autumn').toUpperCase()
  }
}

/**
 * Converts all non-empty Gear Sets into standalone Locker rows for the dedicated collapsible Gear Kits section.
 */
export function convertGearSetsToCategoryItems(
  gearSets: GearSet[] = [],
  items: ModelGearItem[] = [],
  reviews: GearReview[] = [],
  loadouts: Loadout[] = []
): LoadoutCategoryItem[] {
  const itemsById = new Map<string, ModelGearItem>()
  items.forEach(item => {
    itemsById.set(String(item.id), item)
  })

  const setRows: LoadoutCategoryItem[] = []

  gearSets.forEach(set => {
    if (!set) return
    const resolvedMembers: ModelGearItem[] = []
    const metaByItemId = new Map<string, { seasons?: LoadoutSeason[]; note?: string }>()

    for (const scoped of getScopedSetMemberEntries(set)) {
      let resolved: ModelGearItem | undefined
      if (typeof scoped.ref === 'object') {
        resolved = itemsById.get(String(scoped.ref.id)) || (scoped.ref as ModelGearItem)
      } else {
        resolved = itemsById.get(String(scoped.ref))
      }
      if (!resolved) continue
      const memberId = String(resolved.id)
      resolvedMembers.push(resolved)
      metaByItemId.set(memberId, {
        seasons: scoped.seasons,
        note: scoped.note
      })
    }

    if (resolvedMembers.length === 0 && getValidExtraItems(set).length === 0) return

    const catName = CATEGORY_NAMES[set.category] || 'MISC'
    const trackedMemberViews: GearSetMemberView[] = resolvedMembers.map(member => {
      const matchingLoadouts = getMatchingLoadoutsForItem(member, loadouts, gearSets)
      const seasonalMeta = metaByItemId.get(String(member.id))
      const seasonalNote = seasonalMeta?.note
      const combinedNote = seasonalNote
        ? (member.notes ? `${seasonalNote} — ${member.notes}` : seasonalNote)
        : (member.notes || '')
      return {
        ...buildGearItemViewFields(member, reviews, {
          status: matchingLoadouts.length > 0 ? 'PACKED' : '',
          note: combinedNote,
          spec: formatGearItemSpec(member),
          loadouts: matchingLoadouts
        }),
        ...(seasonalMeta?.seasons && seasonalMeta.seasons.length > 0 ? { seasons: seasonalMeta.seasons } : {})
      }
    })

    const loadoutsByKey = new Map<string, GearItemLoadoutRef>()
    loadouts.forEach(loadout => {
      const referencesSet = (loadout.gearSets || []).some(setEntry => {
        if (!setEntry || !setEntry.gearSet) return false
        if (typeof setEntry.gearSet === 'object') {
          return String(setEntry.gearSet.id) === String(set.id) || setEntry.gearSet.slug === set.slug
        }
        const refStr = String(setEntry.gearSet)
        return refStr === String(set.id) || refStr === set.slug
      })
      if (referencesSet) {
        const ref = toLoadoutRef(loadout)
        loadoutsByKey.set(ref.slug || ref.id, ref)
      }
    })
    trackedMemberViews.forEach(m => {
      (m.loadouts || []).forEach(ref => {
        loadoutsByKey.set(ref.slug || ref.id, ref)
      })
    })
    const setLoadouts = Array.from(loadoutsByKey.values())
    const extraMemberViews = buildExtraMemberViews(set, setLoadouts.length > 0 ? 'PACKED' : '')
    const memberViews = [...trackedMemberViews, ...extraMemberViews]
    const totalWeightGrams = memberViews.reduce((sum, m) => sum + (Number(m.weightGrams) || 0), 0)
    const hasSeasonalItems = memberViews.some(m => Array.isArray(m.seasons) && m.seasons.length > 0)

    setRows.push({
      id: `set-${set.id}`,
      setId: String(set.id),
      setSlug: set.slug,
      isSet: true,
      hasSeasonalItems,
      name: set.name,
      spec: set.specNote || `${memberViews.length}-piece kit • ${memberViews.map(m => m.name).join(', ')}`,
      specNote: set.specNote,
      image: selectCmsImageUrl(set.image, 'thumbnail'),
      status: setLoadouts.length > 0 ? 'PACKED' : '',
      weight: formatWeight(totalWeightGrams),
      weightGrams: totalWeightGrams,
      note: set.description || '',
      category: catName,
      categoryKey: set.category,
      insightIds: [],
      loadouts: setLoadouts,
      members: memberViews,
      totalSetItemsCount: memberViews.length
    })
  })

  return setRows
}

/**
 * Groups ALL Gear Items into their respective Locker categories regardless of whether they also appear in a Gear Kit.
 */
export function convertGearItemsToCategories(
  items: ModelGearItem[] = [],
  reviews: GearReview[] = [],
  loadouts: Loadout[] = [],
  gearSets: GearSet[] = []
): LoadoutCategory[] {
  const catMap = new Map<string, LoadoutCategoryItem[]>()

  const pushToCategory = (catName: string, entry: LoadoutCategoryItem) => {
    if (!catMap.has(catName)) {
      catMap.set(catName, [])
    }
    catMap.get(catName)!.push(entry)
  }

  items.forEach(item => {
    const catName = CATEGORY_NAMES[item.category] || 'MISC'
    const matchingLoadouts = getMatchingLoadoutsForItem(item, loadouts, gearSets)
    const matchingGearSets = getMatchingGearSetsForItem(item, gearSets)
    pushToCategory(catName, {
      ...buildGearItemViewFields(item, reviews, {
        status: matchingLoadouts.length > 0 ? 'PACKED' : '',
        note: item.notes || '',
        spec: formatGearItemSpec(item),
        category: catName,
        loadouts: matchingLoadouts
      }),
      gearSets: matchingGearSets
    })
  })

  return sortLoadoutCategories(
    Array.from(catMap.entries()).map(([name, catItems]) => ({ name, items: catItems }))
  )
}

export function convertLoadoutToKit(
  loadout: Loadout,
  reviews: GearReview[] = [],
  allDispatches: Array<{ id: string; slug: string; title: string; publishedAt?: string; loadout?: any }> = [],
  gearSets: GearSet[] = []
): LoadoutKit {
  const stats = calculateLoadoutStats(loadout, gearSets)

  // Collect available set definitions (explicitly passed gearSets + any embedded in loadout.gearSets)
  const availableSetsById = new Map<string, GearSet>()
  const registerSet = (s: GearSet) => {
    const id = String(s.id)
    if (!availableSetsById.has(id)) {
      availableSetsById.set(id, s)
    }
  }
  gearSets.forEach(s => { if (s) registerSet(s) })

  // Step 1: Collect deduplicated carried item instances across loadout.gearSets and loadout.items
  type CarriedItemEntry = {
    item: ModelGearItem
    status: LoadoutItemStatus
    customNote?: string
    explicitSetId?: string
    seasons?: LoadoutSeason[]
  }
  const carriedByItemId = new Map<string, CarriedItemEntry>()
  const explicitSetStatusById = new Map<string, LoadoutItemStatus>()
  const explicitSetSeasonById = new Map<string, LoadoutSeason>()
  const explicitSetCustomNoteById = new Map<string, string>()

  for (const setEntry of loadout.gearSets || []) {
    if (!setEntry || !setEntry.gearSet) continue
    const resolvedSet = resolveGearSetRef(setEntry.gearSet, gearSets)
    if (!resolvedSet) continue
    registerSet(resolvedSet)

    const setId = String(resolvedSet.id)
    const effectiveSeason = setEntry.seasonVariant || loadout.season
    const entryCustomNote = setEntry.customNote ?? (setEntry as { custom_note?: string }).custom_note
    explicitSetStatusById.set(setId, (setEntry.status || 'packed') as LoadoutItemStatus)
    explicitSetSeasonById.set(setId, effectiveSeason)
    if (entryCustomNote) {
      explicitSetCustomNoteById.set(setId, entryCustomNote)
    }
    for (const scoped of getScopedSetMemberEntries(resolvedSet, effectiveSeason)) {
      if (!scoped.ref || typeof scoped.ref !== 'object') continue
      const item = scoped.ref as ModelGearItem
      const itemId = String(item.id)
      if (!carriedByItemId.has(itemId)) {
        carriedByItemId.set(itemId, {
          item,
          status: (setEntry.status || 'packed') as LoadoutItemStatus,
          customNote: entryCustomNote || scoped.note,
          explicitSetId: setId,
          ...(scoped.seasons ? { seasons: scoped.seasons } : {})
        })
      }
    }
  }

  for (const entry of loadout.items || []) {
    if (!entry || !entry.item || typeof entry.item !== 'object') continue
    const item = entry.item as ModelGearItem
    const itemId = String(item.id)
    const existing = carriedByItemId.get(itemId)
    const entryCustomNote = entry.customNote !== undefined
      ? entry.customNote
      : (entry as { custom_note?: string }).custom_note
    carriedByItemId.set(itemId, {
      item,
      status: (entry.status || 'packed') as LoadoutItemStatus,
      customNote: entryCustomNote !== undefined ? entryCustomNote : existing?.customNote,
      explicitSetId: existing?.explicitSetId,
      ...(existing?.seasons ? { seasons: existing.seasons } : {})
    })
  }

  // Step 2: Assign each carried item only to its explicitly attached set (or standalone).
  // Standalone loadout.items must not be implicitly grouped into unattached gear sets.
  const itemToSetId = new Map<string, string | null>()
  const carriedMembersBySetId = new Map<string, Map<string, CarriedItemEntry>>()

  carriedByItemId.forEach((entry, itemId) => {
    const assignedSetId =
      entry.explicitSetId && availableSetsById.has(entry.explicitSetId)
        ? entry.explicitSetId
        : null

    itemToSetId.set(itemId, assignedSetId)
    if (assignedSetId) {
      if (!carriedMembersBySetId.has(assignedSetId)) {
        carriedMembersBySetId.set(assignedSetId, new Map())
      }
      carriedMembersBySetId.get(assignedSetId)!.set(itemId, entry)
    }
  })

  // Ensure explicitly attached sets that contain only seasonal/extraItems for this season still render
  explicitSetStatusById.forEach((_, setId) => {
    const resolvedSet = availableSetsById.get(setId)
    const effectiveSeason = explicitSetSeasonById.get(setId) || loadout.season
    if (resolvedSet && getValidExtraItems(resolvedSet, effectiveSeason).length > 0 && !carriedMembersBySetId.has(setId)) {
      carriedMembersBySetId.set(setId, new Map())
    }
  })

  // Step 3: Build categories with single set rows and standalone items
  const catMap = new Map<string, LoadoutCategoryItem[]>()
  const emittedSetIds = new Set<string>()

  const pushToCategory = (catName: string, entry: LoadoutCategoryItem) => {
    if (!catMap.has(catName)) {
      catMap.set(catName, [])
    }
    catMap.get(catName)!.push(entry)
  }

  const emitLoadoutSetRow = (setId: string) => {
    if (emittedSetIds.has(setId)) return
    emittedSetIds.add(setId)

    const resolvedSet = availableSetsById.get(setId)!
    const effectiveSeason = explicitSetSeasonById.get(setId) || loadout.season
    const scopedEntries = getScopedSetMemberEntries(resolvedSet, effectiveSeason)
    const defIds = scopedEntries.map(e => e.id)
    const seasonalById = new Map(scopedEntries.map(e => [e.id, e]))
    const carriedMap = carriedMembersBySetId.get(setId) || new Map<string, CarriedItemEntry>()

    const toMemberView = (
      mItem: ModelGearItem,
      status: LoadoutItemStatus,
      note: string,
      seasons?: LoadoutSeason[]
    ): GearSetMemberView => ({
      ...buildGearItemViewFields(mItem, reviews, {
        status: (status || 'packed').toUpperCase() as GearSetMemberView['status'],
        note
      }),
      ...(seasons && seasons.length > 0 ? { seasons } : {})
    })

    const trackedMemberViews: GearSetMemberView[] = []
    defIds.forEach(defId => {
      const mEntry = carriedMap.get(defId)
      if (!mEntry) return
      const mItem = mEntry.item
      const seasonalInfo = seasonalById.get(defId)
      trackedMemberViews.push(
        toMemberView(
          mItem,
          mEntry.status,
          mEntry.customNote || seasonalInfo?.note || mItem.notes || '',
          mEntry.seasons || seasonalInfo?.seasons
        )
      )
    })

    // Include any carried item explicitly assigned to this set even if not listed in defIds (defensive)
    carriedMap.forEach((mEntry, mId) => {
      if (trackedMemberViews.some(m => m.id === mId)) return
      const mItem = mEntry.item
      trackedMemberViews.push(
        toMemberView(mItem, mEntry.status, mEntry.customNote || mItem.notes || '', mEntry.seasons)
      )
    })

    const explicitStatus = explicitSetStatusById.get(setId)
    const fallbackStatus = (explicitStatus || 'packed').toUpperCase() as GearSetMemberView['status']
    const uniqueTrackedStatuses = new Set(trackedMemberViews.map(m => m.status))
    const hasMixedStatus = uniqueTrackedStatuses.size > 1
    const setStatus: LoadoutCategoryItem['status'] = hasMixedStatus
      ? 'PACKED'
      : (trackedMemberViews[0]?.status || fallbackStatus)

    const extraMemberViews = buildExtraMemberViews(resolvedSet, setStatus, effectiveSeason)
    const memberViews = [...trackedMemberViews, ...extraMemberViews]
    const carriedWeightGrams = memberViews.reduce((sum, m) => sum + (Number(m.weightGrams) || 0), 0)
    const setCatName = CATEGORY_NAMES[resolvedSet.category] || 'MISC'
    const hasSeasonalItems =
      Boolean(resolvedSet.seasonalItems && resolvedSet.seasonalItems.length > 0) ||
      Boolean(resolvedSet.extraItems?.some(e => Array.isArray(e.seasons) && e.seasons.length > 0))

    pushToCategory(setCatName, {
      id: `set-${resolvedSet.id}`,
      setId: String(resolvedSet.id),
      setSlug: resolvedSet.slug,
      isSet: true,
      hasSeasonalItems,
      ...(hasSeasonalItems ? { activeSeasonVariant: effectiveSeason } : {}),
      name: resolvedSet.name,
      spec: resolvedSet.specNote || `${memberViews.length}-piece kit • ${memberViews.map(m => m.name).join(', ')}`,
      specNote: resolvedSet.specNote,
      image: selectCmsImageUrl(resolvedSet.image, 'thumbnail'),
      status: setStatus,
      hasMixedStatus,
      weight: formatWeight(carriedWeightGrams),
      weightGrams: carriedWeightGrams,
      note: explicitSetCustomNoteById.get(setId) || resolvedSet.description || '',
      category: setCatName,
      categoryKey: resolvedSet.category,
      insightIds: [],
      members: memberViews,
      totalSetItemsCount: (defIds.length + extraMemberViews.length) || memberViews.length
    })
  }

  carriedByItemId.forEach((entry, itemId) => {
    const assignedSetId = itemToSetId.get(itemId)
    if (!assignedSetId) {
      const item = entry.item
      const catName = CATEGORY_NAMES[item.category] || 'MISC'
      pushToCategory(catName, buildGearItemViewFields(item, reviews, {
        status: (entry.status || 'packed').toUpperCase() as LoadoutCategoryItem['status'],
        note: entry.customNote || item.notes || '',
        category: catName
      }))
      return
    }

    emitLoadoutSetRow(assignedSetId)
  })

  // Emit any remaining sets that had only extraItems and no tracked items
  carriedMembersBySetId.forEach((_, setId) => {
    emitLoadoutSetRow(setId)
  })

  const seasonUpper = (loadout.season || 'autumn').toUpperCase() as 'AUTUMN' | 'WINTER' | 'SPRING' | 'SUMMER'
  const labels: Record<string, string> = {
    AUTUMN: 'Autumn / Taiga',
    WINTER: 'Winter / Sub-Zero',
    SPRING: 'Spring / Thaw',
    SUMMER: 'Summer / Boreal'
  }

  const loadoutSlug = loadout.slug || String(loadout.id)
  const dispatchesMap = new Map<string, LoadoutDispatchRef>()

  if (Array.isArray(loadout.dispatches)) {
    loadout.dispatches.forEach((d: any) => {
      if (d && typeof d === 'object') {
        const dSlug = d.slug || String(d.id)
        dispatchesMap.set(dSlug, {
          id: String(d.id || dSlug),
          slug: dSlug,
          title: d.title || 'Field Dispatch',
          date: d.publishedAt || d.published_at
        })
      }
    })
  }

  allDispatches.forEach(d => {
    if (!d.loadout) return
    const lRef = typeof d.loadout === 'object' ? (d.loadout.slug || String(d.loadout.id)) : String(d.loadout)
    if (lRef === loadoutSlug || lRef === String(loadout.id)) {
      const dSlug = d.slug || String(d.id)
      dispatchesMap.set(dSlug, {
        id: String(d.id || dSlug),
        slug: dSlug,
        title: d.title,
        date: d.publishedAt
      })
    }
  })

  const heroImage = selectCmsImageUrl(loadout.heroImage, 'hero')
  const cardImage = selectCmsImageUrl(loadout.heroImage, 'card')
  const heroSrcset = buildCmsImageSrcset(loadout.heroImage)
  const gallery = resolveGearGallery({ gallery: loadout.gallery })

  return {
    id: loadoutSlug,
    slug: loadoutSlug,
    season: seasonUpper,
    label: labels[seasonUpper] || loadout.title,
    title: loadout.title,
    subtitle: loadout.description || '',
    tempRange: loadout.tempRange,
    terrain: loadout.description || 'Nordic Wilderness',
    ...(heroImage ? { heroImage } : {}),
    ...(cardImage ? { cardImage } : {}),
    ...(heroSrcset ? { heroSrcset } : {}),
    ...(gallery ? { gallery } : {}),
    baseWeightKg: Number(stats.baseWeightKg),
    totalItemsCount: stats.itemCount,
    categories: sortLoadoutCategories(
      Array.from(catMap.entries()).map(([name, items]) => ({ name, items }))
    ),
    dispatches: Array.from(dispatchesMap.values())
  }
}

export function convertReviewToInsight(r: GearReview): GearInsight {
  const item = (typeof r.gearItem === 'object' && r.gearItem !== null
    ? r.gearItem
    : { id: String(r.gearItem || ''), name: r.title, brand: 'Field Tested', category: 'shelter' as GearCategory, weightGrams: 0 }) as ModelGearItem
  const categoryUpper = (r.topic || 'durability').toUpperCase() as 'DURABILITY' | 'THERMAL' | 'MAINTENANCE' | 'PHILOSOPHY'
  const mediaSource = r.heroImage || item.image
  const image = selectCmsImageUrl(mediaSource, 'card') || ''
  const imageSrcset = buildCmsImageSrcset(mediaSource)

  let formattedDate = r.publishedAt
  if (r.publishedAt && /^\d{4}-\d{2}-\d{2}/.test(r.publishedAt) && r.publishedAt.includes('T')) {
    const parsed = new Date(r.publishedAt)
    if (!Number.isNaN(parsed.getTime())) {
      formattedDate = parsed.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }).toUpperCase()
    }
  }

  const gearCategoryLabel = (CATEGORY_NAMES[item.category] || item.category || 'SHELTER').toUpperCase()

  return {
    id: r.id,
    slug: (r.slug || '').trim() || String(r.id),
    gearItemId: String(item.id),
    gearItemName: `${item.brand} ${item.name}`.trim(),
    gearCategory: item.category,
    gearCategoryLabel,
    tag: `${categoryUpper} LOG`,
    category: categoryUpper,
    title: r.title,
    date: formattedDate,
    readTime: calculateReadTime(r.keyTakeaways?.length ? r.keyTakeaways : r.content),
    image,
    ...(imageSrcset ? { imageSrcset } : {}),
    equipmentTested: item.specNote ? `${item.brand} ${item.name} (${item.specNote})` : `${item.brand} ${item.name}`,
    duration: r.durationTested,
    summary: r.summary,
    observations: r.keyTakeaways || [],
    verdict: r.verdict,
    telemetry: [
      { label: 'ITEM WEIGHT', value: formatWeight(item.weightGrams || 0).toUpperCase() },
      { label: 'CATEGORY', value: gearCategoryLabel },
      { label: 'BRAND', value: (item.brand || 'FIELD').toUpperCase() }
    ],
    ...pickGearLinkFields(item)
  }
}
