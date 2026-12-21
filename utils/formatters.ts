import type { Location, Dispatch, Loadout, LocationCategory, LocationAmenity, GearItem, GearSet, GearSetExtraItem, LoadoutSeason, LoadoutItemStatus, ContentBlock, CmsMedia, CmsMediaSize, CmsMediaSizes } from '../types/models'

/**
 * Derives visit status and count for a location from linked dispatches.
 * Supports dispatches visiting multiple locations on the same outing.
 */
export function getLocationVisits(loc: Location, allDispatches: Dispatch[] = []) {
  const linked = allDispatches.filter(d => {
    if (!Array.isArray(d.locations)) return false
    return d.locations.some(l => {
      if (typeof l === 'object' && l !== null) {
        return l.id === loc.id || l.slug === loc.slug
      }
      return l === loc.id || l === loc.slug
    })
  })

  return {
    isVisited: linked.length > 0,
    visitCount: linked.length,
    dispatches: linked
  }
}

export interface LocationPhotoArchiveItem {
  url: string
  thumbnailUrl?: string
  media?: CmsMedia
  alt: string
  caption?: string
  dispatchTitle: string
  dispatchSlug: string
  publishedAt: string
}

/**
 * Extracts and aggregates all survey photos across all dispatches tagged with this location.
 */
export function getLocationMediaArchive(
  loc: Location,
  allDispatches: Dispatch[] = []
): LocationPhotoArchiveItem[] {
  const photos: LocationPhotoArchiveItem[] = []

  // Include cover image if available
  if (loc.coverImage?.url) {
    photos.push({
      url: selectCmsImageUrl(loc.coverImage, 'full') || loc.coverImage.url,
      thumbnailUrl: selectCmsImageUrl(loc.coverImage, 'card') || loc.coverImage.url,
      media: loc.coverImage,
      alt: loc.coverImage.alt || loc.name,
      caption: 'Initial survey waypoint reference photo',
      dispatchTitle: 'Survey Log',
      dispatchSlug: loc.slug,
      publishedAt: 'Field Survey'
    })
  }

  for (const dispatch of allDispatches) {
    if (!Array.isArray(dispatch.gallery)) continue

    for (const item of dispatch.gallery) {
      if (!item.location) continue

      const locRef = item.location
      const matches = typeof locRef === 'object' && locRef !== null
        ? (locRef.id === loc.id || locRef.slug === loc.slug)
        : (locRef === loc.id || locRef === loc.slug)

      if (matches) {
        const mediaObj = typeof item.image === 'object' && item.image !== null ? item.image : undefined
        const url = selectCmsImageUrl(item.image, 'full') || ''
        const thumbnailUrl = selectCmsImageUrl(item.image, 'card') || url

        if (url) {
          photos.push({
            url,
            thumbnailUrl,
            ...(mediaObj ? { media: mediaObj } : {}),
            alt: item.caption || `${loc.name} field survey`,
            caption: item.caption,
            dispatchTitle: dispatch.title,
            dispatchSlug: dispatch.slug,
            publishedAt: dispatch.publishedAt
          })
        }
      }
    }
  }

  return photos
}

/**
 * Calculates estimated reading time from text or content block array.
 */
export function calculateReadTime(content: string | ContentBlock[]): string {
  const fullText = Array.isArray(content)
    ? content.map(block => (typeof block === 'string' ? block : (block?.caption || ''))).join(' ')
    : (content || '')
  const words = fullText.trim().split(/\s+/).filter(Boolean).length
  const minutes = Math.max(1, Math.ceil(words / 200))
  return `${minutes} MIN READ`
}

/**
 * Formats a dispatch expedition date span (startDate .. endDate) cleanly.
 * Examples:
 * - Single day: "OCT 2–4, 2026" or "OCT 4, 2026"
 * - Cross-month: "SEP 29 – OCT 2, 2026"
 */
export function formatDispatchDateRange(startDate?: string, endDate?: string, fallbackDate?: string): string {
  const rawStart = startDate || fallbackDate
  if (!rawStart) return 'FIELD EXPEDITION'
  const start = new Date(rawStart)
  if (Number.isNaN(start.getTime())) return rawStart.toUpperCase()

  const sMonth = start.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }).toUpperCase()
  const sDay = start.getUTCDate()
  const sYear = start.getUTCFullYear()

  if (!endDate) {
    return `${sMonth} ${sDay}, ${sYear}`
  }

  const end = new Date(endDate)
  if (Number.isNaN(end.getTime())) {
    return `${sMonth} ${sDay}, ${sYear}`
  }

  const eMonth = end.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }).toUpperCase()
  const eDay = end.getUTCDate()
  const eYear = end.getUTCFullYear()

  if (sYear === eYear && sMonth === eMonth && sDay === eDay) {
    return `${sMonth} ${sDay}, ${sYear}`
  }
  if (sYear === eYear && sMonth === eMonth) {
    return `${sMonth} ${sDay}–${eDay}, ${sYear}`
  }
  if (sYear === eYear) {
    return `${sMonth} ${sDay} – ${eMonth} ${eDay}, ${sYear}`
  }
  return `${sMonth} ${sDay}, ${sYear} – ${eMonth} ${eDay}, ${eYear}`
}

export function doesExtraItemApplyToSeason(extra: GearSetExtraItem, season?: LoadoutSeason): boolean {
  if (!season || !Array.isArray(extra.seasons) || extra.seasons.length === 0) return true
  return extra.seasons.includes(season)
}

export function getMatchingSeasonalGearEntries(set: GearSet, season?: LoadoutSeason) {
  return (set.seasonalItems || []).filter(entry => {
    if (!entry || !entry.item || !Array.isArray(entry.seasons) || entry.seasons.length === 0) return false
    return season ? entry.seasons.includes(season) : true
  })
}

/**
 * Computes base weight (packed + essential) and total carried items for a loadout,
 * deduplicating items across `loadout.gearSets` and `loadout.items` by `gearItem.id`,
 * while resolving any seasonal conditional items inside attached sets for `loadout.season`.
 */
export function calculateLoadoutStats(loadout: Loadout, gearSets: GearSet[] = []) {
  const carriedByItemId = new Map<string, { item: GearItem; status: LoadoutItemStatus }>()

  for (const setEntry of loadout.gearSets || []) {
    if (!setEntry || !setEntry.gearSet) continue

    let resolvedSet: GearSet | null = null
    if (typeof setEntry.gearSet === 'object') {
      resolvedSet = setEntry.gearSet as GearSet
    } else {
      const refId = String(setEntry.gearSet)
      resolvedSet = gearSets.find(s => String(s.id) === refId || s.slug === refId) || null
    }
    if (!resolvedSet) continue

    const entryStatus = (setEntry.status || 'packed') as LoadoutItemStatus
    const effectiveSeason = setEntry.seasonVariant || loadout.season

    for (const memberRef of resolvedSet.items || []) {
      if (!memberRef || typeof memberRef !== 'object') continue
      const item = memberRef as GearItem
      const itemId = String(item.id)
      if (!carriedByItemId.has(itemId)) {
        carriedByItemId.set(itemId, { item, status: entryStatus })
      }
    }

    for (const seasonalEntry of getMatchingSeasonalGearEntries(resolvedSet, effectiveSeason)) {
      if (typeof seasonalEntry.item !== 'object') continue
      const item = seasonalEntry.item as GearItem
      const itemId = String(item.id)
      if (!carriedByItemId.has(itemId)) {
        carriedByItemId.set(itemId, { item, status: entryStatus })
      }
    }

    const extraList = Array.isArray(resolvedSet.extraItems) ? resolvedSet.extraItems : []
    extraList.forEach((extra, idx) => {
      if (!extra || typeof extra.name !== 'string' || !extra.name.trim()) return
      if (!doesExtraItemApplyToSeason(extra, effectiveSeason)) return
      const extraId = `extra-${resolvedSet!.id}-${extra.id || idx}`
      if (!carriedByItemId.has(extraId)) {
        carriedByItemId.set(extraId, {
          item: {
            id: extraId,
            name: extra.name.trim(),
            brand: '',
            category: resolvedSet!.category,
            weightGrams: Number(extra.weightGrams) || 0,
          },
          status: entryStatus
        })
      }
    })
  }

  for (const entry of loadout.items || []) {
    if (!entry || !entry.item || typeof entry.item !== 'object') continue
    const item = entry.item as GearItem
    const itemId = String(item.id)
    carriedByItemId.set(itemId, {
      item,
      status: (entry.status || 'packed') as LoadoutItemStatus
    })
  }

  let baseWeightGrams = 0
  let totalPackedGrams = 0

  carriedByItemId.forEach(({ item, status }) => {
    const weight = Number(item.weightGrams) || 0
    if (weight > 0) {
      if (status === 'packed' || status === 'essential') {
        baseWeightGrams += weight
      }
      totalPackedGrams += weight
    }
  })

  return {
    itemCount: carriedByItemId.size,
    baseWeightKg: (baseWeightGrams / 1000).toFixed(2),
    totalWeightKg: (totalPackedGrams / 1000).toFixed(2)
  }
}

/**
 * Formats coordinates into standard surveyor stamp: [60°16'N • 10°43'E]
 */
export function formatCoordinates(lat: number, lng: number): string {
  const latStr = `${Math.abs(lat).toFixed(4)}°${lat >= 0 ? 'N' : 'S'}`
  const lngStr = `${Math.abs(lng).toFixed(4)}°${lng >= 0 ? 'E' : 'W'}`
  return `[${latStr} • ${lngStr}]`
}

/**
 * Formats grams to readable string, e.g. 1700 -> "1,700g" or "1.7 kg"
 */
export function formatWeight(grams: number): string {
  if (grams >= 1000) {
    return `${(grams / 1000).toFixed(1)} kg`
  }
  return `${grams.toLocaleString()}g`
}

export interface LocationCategoryMeta {
  value: LocationCategory
  id: string
  label: string
  icon: string
}

export const LOCATION_CATEGORY_LIST: LocationCategoryMeta[] = [
  { value: 'lean_to', id: 'LEAN_TO', label: 'Lean-to', icon: 'roofing' },
  { value: 'double_lean_to', id: 'DOUBLE_LEAN_TO', label: 'Double Lean-to', icon: 'holiday_village' },
  { value: 'enclosed_lean_to', id: 'ENCLOSED_LEAN_TO', label: 'Enclosed Lean-to', icon: 'cabin' },
  { value: 'lappish_hut', id: 'LAPPISH_HUT', label: 'Lappish Hut', icon: 'fort' },
  { value: 'cooking_shelter', id: 'COOKING_SHELTER', label: 'Cooking Shelter', icon: 'soup_kitchen' },
  { value: 'camp_site', id: 'CAMP_SITE', label: 'Camp Site', icon: 'camping' },
  { value: 'fire_pit', id: 'FIRE_PIT', label: 'Fire Pit', icon: 'local_fire_department' },
  { value: 'wild_camp', id: 'WILD_CAMP', label: 'Wild Camp', icon: 'forest' },
  { value: 'trailhead', id: 'TRAILHEAD', label: 'Trail Head', icon: 'directions_car' },
]

const CATEGORY_META_BY_VALUE: Record<string, LocationCategoryMeta> = Object.fromEntries(
  LOCATION_CATEGORY_LIST.map(item => [item.value, item])
)

export function getLocationCategoryMeta(category?: string): LocationCategoryMeta {
  const normalized = (category || '').trim().toLowerCase()
  return (
    CATEGORY_META_BY_VALUE[normalized] || {
      value: 'lean_to',
      id: normalized ? normalized.toUpperCase() : 'LEAN_TO',
      label: normalized ? normalized.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : 'Location',
      icon: 'explore',
    }
  )
}

export function getCategoryIcon(category?: string): string {
  const normalized = (category || '').trim().toLowerCase()
  if (CATEGORY_META_BY_VALUE[normalized]) {
    return CATEGORY_META_BY_VALUE[normalized].icon
  }
  return 'explore'
}

const AMENITY_MAP: Record<LocationAmenity, { label: string; icon: string }> = {
  timber_shelter: { label: 'Wood Shed', icon: 'cabin' },
  stone_hearth: { label: 'Fire Pit', icon: 'local_fire_department' },
  potable_water: { label: 'Potable Spring', icon: 'water_drop' },
  lake_view: { label: 'Lake View', icon: 'visibility' },
  lake_water: { label: 'Lake Water', icon: 'water_drop' },
  tent_pitch: { label: 'Tent Pitch', icon: 'camping' },
  large_tent_pitch: { label: 'Large Tent Pitch', icon: 'camping' },
  outhouse: { label: 'Outhouse', icon: 'wc' },
  parking: { label: 'Parking / Trailhead', icon: 'directions_car' },
  picnic_table: { label: 'Picnic Table', icon: 'deck' },
  forest_kitchen: { label: 'Forest Kitchen', icon: 'skillet' }
}

export function getAmenityMeta(amenity: LocationAmenity): { label: string; icon: string } {
  return AMENITY_MAP[amenity] || { label: amenity, icon: 'park' }
}

export interface GearOutboundLink {
  url: string
  label: string
  rel: string
  isAffiliate: boolean
}

/** Resolve the outbound product/affiliate link for a gear item, prioritizing affiliateUrl. */
export function resolveGearOutboundLink(item: {
  affiliateUrl?: string
  productUrl?: string
  merchantName?: string
  isAffiliate?: boolean
}): GearOutboundLink | null {
  const url = (item.affiliateUrl || item.productUrl || '').trim()
  if (!url) return null
  const isAffiliate = Boolean(item.isAffiliate || item.affiliateUrl)
  const label = item.merchantName
    ? `VIEW AT ${item.merchantName.toUpperCase()}`
    : isAffiliate
      ? 'CHECK GEAR'
      : 'PRODUCT SPEC'
  return {
    url,
    label,
    rel: isAffiliate ? 'sponsored noopener noreferrer' : 'noopener noreferrer',
    isAffiliate,
  }
}

/** Extract an 11-char YouTube video ID from watch, youtu.be, shorts, live, or embed URLs. */
export function extractYouTubeId(input?: string | null): string | null {
  if (!input || typeof input !== 'string') return null
  const trimmed = input.trim()
  if (!trimmed) return null
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed

  try {
    const parsed = new URL(trimmed)
    const host = parsed.hostname.replace(/^www\./, '')
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0]
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null
    }
    if (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'm.youtube.com') {
      const vParam = parsed.searchParams.get('v')
      if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) return vParam
      const segments = parsed.pathname.split('/').filter(Boolean)
      if ((segments[0] === 'embed' || segments[0] === 'shorts' || segments[0] === 'live') && segments[1]) {
        return /^[a-zA-Z0-9_-]{11}$/.test(segments[1]) ? segments[1] : null
      }
    }
  } catch {
    return null
  }
  return null
}

/**
 * Normalizes a string into lowercase kebab-case for slug/tag matching.
 */
export function slugifyKebab(value: string): string {
  const trimmed = value.trim().toLowerCase()
  if (!trimmed) return ''
  return trimmed.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

export type CmsImageSizeVariant = 'thumbnail' | 'card' | 'tablet' | 'hero' | 'full'

export type CmsImageInput =
  | string
  | CmsMedia
  | { url?: string | null; width?: number | null; sizes?: CmsMediaSizes | null }
  | null
  | undefined

const SIZE_FALLBACK_ORDER: Record<Exclude<CmsImageSizeVariant, 'full'>, Array<keyof CmsMediaSizes>> = {
  thumbnail: ['thumbnail', 'card', 'tablet', 'hero'],
  card: ['card', 'tablet', 'thumbnail', 'hero'],
  tablet: ['tablet', 'hero', 'card', 'thumbnail'],
  hero: ['hero', 'tablet', 'card', 'thumbnail']
}

/**
 * Rewrites direct Payload `/api/nitf_media/` paths to the Nuxt `/api/cms/` proxy.
 */
export function normalizeCmsMediaUrl(image?: string | { url?: string | null } | null): string | undefined {
  const raw = typeof image === 'string' ? image.trim() : image?.url?.trim()
  if (!raw) return undefined
  if (raw.startsWith('/api/nitf_media/')) {
    return `/api/cms${raw.slice('/api'.length)}`
  }
  return raw
}

/**
 * Normalizes Payload `sizes` URLs through the Nuxt `/api/cms/` proxy while preserving dimensions.
 */
export function normalizeCmsMediaSizes(rawSizes?: Record<string, any> | null): CmsMediaSizes | undefined {
  if (!rawSizes || typeof rawSizes !== 'object') return undefined
  const keys: Array<keyof CmsMediaSizes> = ['thumbnail', 'card', 'tablet', 'hero']
  const normalized: CmsMediaSizes = {}
  let hasAny = false

  for (const key of keys) {
    const entry = rawSizes[key]
    if (!entry || typeof entry !== 'object') continue
    const url = normalizeCmsMediaUrl(entry.url)
    if (!url) continue
    const sizeEntry: CmsMediaSize = {
      url,
      ...(typeof entry.width === 'number' ? { width: entry.width } : {}),
      ...(typeof entry.height === 'number' ? { height: entry.height } : {}),
      ...(typeof entry.mimeType === 'string' ? { mimeType: entry.mimeType } : {}),
      ...(typeof entry.filesize === 'number' ? { filesize: entry.filesize } : {}),
      ...(typeof entry.filename === 'string' ? { filename: entry.filename } : {})
    }
    normalized[key] = sizeEntry
    hasAny = true
  }

  return hasAny ? normalized : undefined
}

/**
 * Builds a normalized CmsMedia object from a raw Payload media document, preserving `sizes`.
 */
export function buildCmsMedia(raw: any, fallbackId = 'media', fallbackAlt = ''): CmsMedia | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const url = normalizeCmsMediaUrl(raw.url)
  if (!url) return undefined
  const sizes = normalizeCmsMediaSizes(raw.sizes)
  return {
    id: String(raw.id || fallbackId),
    url,
    alt: String(raw.alt || fallbackAlt || ''),
    ...(typeof raw.width === 'number' ? { width: raw.width } : {}),
    ...(typeof raw.height === 'number' ? { height: raw.height } : {}),
    ...(typeof raw.mimeType === 'string' ? { mimeType: raw.mimeType } : {}),
    ...(sizes ? { sizes } : {})
  }
}

/**
 * Selects the most appropriate CMS image variant URL with graceful fallback to the original URL.
 */
export function selectCmsImageUrl(
  image: CmsImageInput,
  preferredSize: CmsImageSizeVariant = 'card'
): string | undefined {
  if (!image) return undefined
  if (typeof image === 'string') return normalizeCmsMediaUrl(image)

  if (preferredSize !== 'full' && image.sizes) {
    for (const key of SIZE_FALLBACK_ORDER[preferredSize]) {
      const candidate = normalizeCmsMediaUrl(image.sizes[key]?.url)
      if (candidate) return candidate
    }
  }

  return normalizeCmsMediaUrl(image.url)
}

/**
 * Builds a responsive `srcset` string from available CMS image variants and original width.
 */
export function buildCmsImageSrcset(image: CmsImageInput): string | undefined {
  if (!image || typeof image === 'string') return undefined
  const candidates: Array<{ url: string; width: number }> = []
  const seenUrls = new Set<string>()

  const addCandidate = (rawUrl?: string | null, width?: number | null) => {
    const url = normalizeCmsMediaUrl(rawUrl)
    if (!url || typeof width !== 'number' || width <= 0 || seenUrls.has(url)) return
    seenUrls.add(url)
    candidates.push({ url, width })
  }

  if (image.sizes) {
    const keys: Array<keyof CmsMediaSizes> = ['thumbnail', 'card', 'tablet', 'hero']
    for (const key of keys) {
      const entry = image.sizes[key]
      if (entry) addCandidate(entry.url, entry.width)
    }
  }

  addCandidate(image.url, image.width)

  if (candidates.length === 0) return undefined
  candidates.sort((a, b) => a.width - b.width)
  return candidates.map(c => `${c.url} ${c.width}w`).join(', ')
}

/**
 * Parses a date/timestamp string into milliseconds since epoch (0 if missing or invalid).
 */
export function parseSortTimestamp(raw?: string | null): number {
  if (!raw) return 0
  const ms = new Date(raw).getTime()
  return Number.isNaN(ms) ? 0 : ms
}

/**
 * Returns the expedition sort timestamp for a dispatch (startDate -> endDate -> publishedAt).
 */
export function getDispatchSortTimestamp(dispatch: {
  startDate?: string | null
  endDate?: string | null
  publishedAt?: string | null
}): number {
  return parseSortTimestamp(dispatch.startDate || dispatch.endDate || dispatch.publishedAt)
}
