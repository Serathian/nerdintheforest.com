import { ref, computed, type Ref } from 'vue'
import {
  buildCmsMedia,
  getCategoryIcon,
  getDispatchSortTimestamp,
  getLocationCategoryMeta,
  normalizeCmsMediaSizes,
  normalizeCmsMediaUrl,
  selectCmsImageUrl,
  slugifyKebab
} from '../utils/formatters'
import type {
  MockFieldNote,
  MockMapWaypoint,
  AmenityItem
} from '../data/mockNordicTrail'
import {
  convertGearItemsToCategories,
  convertGearSetsToCategoryItems,
  convertLoadoutToKit,
  convertReviewToInsight,
  type GearInsight,
  type LoadoutKit,
  type LoadoutCategory,
  type LoadoutCategoryItem
} from '../utils/gearKitTransformers'
import type {
  Location,
  LocationAccessTier,
  Dispatch,
  DispatchLocationUpdate,
  Relation,
  Trip,
  Area,
  LocationAmenity,
  LocationCategory,
  GearItem,
  GearType,
  GearSet,
  GearSetSeasonalItem,
  GearSetExtraItem,
  GearReview,
  Loadout,
  LoadoutGearSetEntry,
  GearCategory,
  GearReviewTopic,
  LoadoutSeason,
  LoadoutItemStatus,
  ContentBlock,
  ContentImageBlock,
  ContentHtmlBlock,
  ContentLocationUpdateBlock,
  NitfLegalSettings
} from '../types/models'
import { DEFAULT_LEGAL_SETTINGS, mapCmsLegalSettings } from '../utils/legalDefaults'
import { getLocationVisits, getAmenityMeta, calculateReadTime, getLocationMediaArchive, extractYouTubeId } from '../utils/formatters'
import { normalizeTrailGeometry } from '../utils/dispatchInspection'
import { getLocationActivityTimestamp, getLocationConditionUpdates } from '../utils/locationUpdates'

export type TransformedFieldNote = MockFieldNote
export type TransformedMapWaypoint = MockMapWaypoint

export interface LockedDispatchTeaser {
  id: string
  locked: true
  areaName: string | null
  heroImageUrl: string | null
  publishedAt: string | null
  startDate?: string | null
  endDate?: string | null
}

export interface LockedLocationTeaser {
  id: string
  locked: true
  areaName: string | null
  areaSlug: string | null
  updatedAt: string | null
}

function buildLexicalImageBlock(node: any): ContentImageBlock | null {
  if (!node || typeof node !== 'object') return null

  if (node.type === 'upload') {
    const val = node.value
    let rawUrl: string | undefined
    let alt: string | undefined
    let caption: string | undefined
    let width: number | undefined
    let height: number | undefined

    if (typeof val === 'string') {
      const trimmed = val.trim()
      if (trimmed.startsWith('/') || /^https?:\/\//i.test(trimmed)) {
        rawUrl = trimmed
      }
    } else if (val && typeof val === 'object') {
      const mime = val.mimeType || val.mime_type
      if (typeof mime === 'string' && mime && !mime.startsWith('image/')) {
        return null
      }
      if (typeof val.url === 'string' && val.url.trim()) {
        rawUrl = val.url.trim()
      } else if (typeof val.filename === 'string' && val.filename.trim()) {
        const rel = typeof node.relationTo === 'string' && node.relationTo.trim()
          ? node.relationTo.trim()
          : 'nitf_media'
        rawUrl = `/api/${rel}/file/${encodeURIComponent(val.filename.trim())}`
      }
      const rawAlt = node.fields?.alt ?? val.alt
      const rawCaption = node.fields?.caption ?? val.caption
      alt = typeof rawAlt === 'string' && rawAlt.trim() ? rawAlt.trim() : undefined
      caption = typeof rawCaption === 'string' && rawCaption.trim() ? rawCaption.trim() : undefined
      if (typeof val.width === 'number') width = val.width
      if (typeof val.height === 'number') height = val.height
    }

    const resolvedUrl = resolveCmsMediaUrl(rawUrl)
    if (!resolvedUrl) return null
    const sizes = val && typeof val === 'object' ? normalizeCmsMediaSizes(val.sizes) : undefined

    return {
      type: 'image',
      url: resolvedUrl,
      ...(alt ? { alt } : {}),
      ...(caption ? { caption } : {}),
      ...(width != null ? { width } : {}),
      ...(height != null ? { height } : {}),
      ...(sizes ? { sizes } : {})
    }
  }

  if (node.type === 'image') {
    const rawUrl = typeof node.src === 'string' ? node.src : node.url
    const resolvedUrl = resolveCmsMediaUrl(rawUrl)
    if (!resolvedUrl) return null

    const rawAlt = node.altText ?? node.alt
    const rawCaption = typeof node.caption === 'string' ? node.caption : undefined
    const alt = typeof rawAlt === 'string' && rawAlt.trim() ? rawAlt.trim() : undefined
    const caption = rawCaption && rawCaption.trim() ? rawCaption.trim() : undefined

    return {
      type: 'image',
      url: resolvedUrl,
      ...(alt ? { alt } : {}),
      ...(caption ? { caption } : {}),
      ...(typeof node.width === 'number' ? { width: node.width } : {}),
      ...(typeof node.height === 'number' ? { height: node.height } : {})
    }
  }

  return null
}

function resolveLocationUpdateRelation(loc: any): Relation<Location> | null {
  if (!loc) return null
  if (typeof loc === 'object') {
    const slug = loc.slug || (loc.id != null ? String(loc.id) : '')
    if (!slug) return null
    return {
      id: slug,
      slug,
      name: loc.name || loc.title || 'Waypoint',
      area: typeof loc.area === 'object' && loc.area !== null ? (loc.area.slug || String(loc.area.id)) : String(loc.area || ''),
      category: loc.category || 'lean_to',
      latitude: loc.latitude != null ? Number(loc.latitude) : 0,
      longitude: loc.longitude != null ? Number(loc.longitude) : 0,
      amenities: Array.isArray(loc.amenities) ? loc.amenities : []
    }
  }
  const str = String(loc).trim()
  return str || null
}

function buildLexicalLocationUpdateBlock(node: any): ContentLocationUpdateBlock | null {
  if (!node || typeof node !== 'object') return null
  if (node.type !== 'block' || node.fields?.blockType !== 'location_update') return null

  const resolvedLocation = resolveLocationUpdateRelation(node.fields.location)
  const conditionNote = String(node.fields.condition_note ?? node.fields.conditionNote ?? '').trim()
  if (!resolvedLocation || !conditionNote) return null

  const rawDate = typeof node.fields.date === 'string' && node.fields.date.trim()
    ? node.fields.date.trim()
    : undefined

  return {
    type: 'location_update',
    location: resolvedLocation,
    conditionNote,
    ...(rawDate ? { date: rawDate } : {})
  }
}

function buildHtmlBlock(html: unknown): ContentHtmlBlock | null {
  if (typeof html !== 'string' || !html.trim()) return null
  return { type: 'html', html: html.trim() }
}

function extractBlocksFromLexicalNode(node: any): ContentBlock[] {
  if (!node || typeof node !== 'object') return []

  const imageBlock = buildLexicalImageBlock(node)
  if (imageBlock) return [imageBlock]

  const locationUpdateBlock = buildLexicalLocationUpdateBlock(node)
  if (locationUpdateBlock) return [locationUpdateBlock]

  if (node.type === 'block' && node.fields?.blockType === 'html') {
    const htmlBlock = buildHtmlBlock(node.fields.html)
    return htmlBlock ? [htmlBlock] : []
  }

  if (typeof node.text === 'string') {
    return node.text ? [node.text] : []
  }

  if (!Array.isArray(node.children)) return []

  if (node.type === 'list') {
    return node.children.flatMap(extractBlocksFromLexicalNode)
  }

  const blocks: ContentBlock[] = []
  let textBuffer = ''

  for (const child of node.children) {
    const subBlocks = extractBlocksFromLexicalNode(child)
    for (const item of subBlocks) {
      if (typeof item === 'string') {
        textBuffer += item
      } else {
        if (textBuffer.trim()) {
          blocks.push(textBuffer.trim())
        }
        textBuffer = ''
        blocks.push(item)
      }
    }
  }

  if (textBuffer.trim()) {
    blocks.push(textBuffer.trim())
  }

  return blocks
}

/**
 * Extracts structured content blocks (paragraphs and inline images) from Payload Lexical richText JSON,
 * block/string arrays, or plain strings.
 */
export function extractRichTextBlocks(rawContent: any, fallbackText?: string): ContentBlock[] {
  if (!rawContent) {
    return fallbackText ? [fallbackText] : []
  }
  if (Array.isArray(rawContent)) {
    const blocks: ContentBlock[] = []
    for (const item of rawContent) {
      if (typeof item === 'string') {
        if (item) blocks.push(item)
      } else if (item && typeof item === 'object') {
        if (item.type === 'image' && typeof item.url === 'string') {
          const url = resolveCmsMediaUrl(item.url)
          if (url) {
            blocks.push({ ...item, url })
          }
        } else if (item.type === 'html') {
          const htmlBlock = buildHtmlBlock(item.html)
          if (htmlBlock) blocks.push(htmlBlock)
        } else if (item.type === 'location_update') {
          const resolvedLocation = resolveLocationUpdateRelation(item.location)
          const conditionNote = String(item.conditionNote ?? item.condition_note ?? '').trim()
          if (resolvedLocation && conditionNote) {
            blocks.push({
              type: 'location_update',
              location: resolvedLocation,
              conditionNote,
              ...(item.date ? { date: String(item.date) } : {})
            })
          }
        } else if (typeof item.text === 'string' && item.text) {
          blocks.push(item.text)
        }
      }
    }
    return blocks.length > 0 ? blocks : (fallbackText ? [fallbackText] : [])
  }
  if (typeof rawContent === 'string') {
    return [rawContent]
  }
  if (typeof rawContent === 'object' && rawContent.root && Array.isArray(rawContent.root.children)) {
    const blocks = rawContent.root.children.flatMap(extractBlocksFromLexicalNode)
    if (blocks.length > 0) return blocks
  }
  return fallbackText ? [fallbackText] : []
}

/**
 * Extracts plain-text paragraphs from Payload Lexical richText JSON, string arrays, or strings
 */
export function extractRichTextParagraphs(rawContent: any, fallbackText?: string): string[] {
  const blocks = extractRichTextBlocks(rawContent, fallbackText)
  const paragraphs = blocks.filter((b): b is string => typeof b === 'string')
  if (paragraphs.length > 0) return paragraphs
  return fallbackText ? [fallbackText] : []
}

/**
 * Rewrites Payload-relative `/api/nitf_media/...` URLs (local disk fallback) through
 * the Nuxt CMS proxy (`/api/cms/nitf_media/...`) while leaving absolute CDN URLs untouched.
 */
export function resolveCmsMediaUrl(url?: string | null): string | undefined {
  if (!url || typeof url !== 'string') return undefined
  const trimmed = url.trim()
  if (!trimmed) return undefined
  if (trimmed.startsWith('/api/nitf_media/')) {
    return `/api/cms${trimmed.slice('/api'.length)}`
  }
  return trimmed
}

/**
 * Transforms a raw Payload CMS Area doc into the client Area interface
 */
export function transformCmsArea(doc: any): Area {
  const center: [number, number] = Array.isArray(doc.bounds?.center) && doc.bounds.center.length === 2
    ? [Number(doc.bounds.center[0]), Number(doc.bounds.center[1])]
    : (doc.center_longitude != null && doc.center_latitude != null)
      ? [Number(doc.center_longitude), Number(doc.center_latitude)]
      : [23.85, 61.85]

  return {
    id: doc.slug || String(doc.id),
    slug: doc.slug || String(doc.id),
    name: doc.name || 'Nordic Region',
    country: doc.country || 'Finland',
    description: doc.description || '',
    center,
    zoom: doc.default_zoom ?? doc.bounds?.zoom ?? 10,
    lockedCount: Number(doc.locked_count ?? doc.lockedCount ?? 0),
    heroImage: buildCmsMedia(doc.hero_image, 'hero', doc.name)
  }
}

/**
 * Transforms a raw Payload CMS Location doc into the client Location interface
 */
export function transformCmsLocation(doc: any): Location {
  const areaId = typeof doc.area === 'object' && doc.area !== null
    ? (doc.area.slug || String(doc.area.id))
    : String(doc.area || '')

  const resolvedTrailGeometry: Array<[number, number]> | undefined =
    doc.trail_geometry ||
    doc.trailGeometry ||
    doc.trailhead?.trail_geometry ||
    doc.trailhead?.trailGeometry

  const cat = (doc.category || 'lean_to') as LocationCategory
  const accessTier: LocationAccessTier =
    (doc.access_tier || doc.accessTier) === 'field_pass' ? 'field_pass' : 'public'
  const amenitiesArr: LocationAmenity[] = Array.isArray(doc.amenities) ? doc.amenities : []
  const hasParking = amenitiesArr.includes('parking') || Boolean(doc.has_parking || doc.hasParking)

  let trailheadLoc: Location | undefined = undefined
  if (doc.trailhead && typeof doc.trailhead === 'object') {
    trailheadLoc = {
      id: doc.trailhead.slug || String(doc.trailhead.id),
      slug: doc.trailhead.slug || `th-${doc.trailhead.id}`,
      name: doc.trailhead.name || 'Trailhead',
      area: areaId,
      category: 'trailhead',
      latitude: Number(doc.trailhead.latitude),
      longitude: Number(doc.trailhead.longitude),
      summary: doc.trailhead.summary || 'Trailhead access point',
      amenities: ['parking'],
      hasParking: true,
      elevationGain: doc.elevation_gain ?? doc.trailhead.elevation_gain,
      elevationLoss: doc.elevation_loss ?? doc.trailhead.elevation_loss,
      trailGeometry: resolvedTrailGeometry
    }
  } else if (!doc.trailhead && hasParking && cat !== 'trailhead') {
    // Location has parking amenity, so it acts as its own trailhead
    trailheadLoc = {
      id: doc.slug || String(doc.id),
      slug: doc.slug || String(doc.id),
      name: doc.name || 'Trailhead Parking',
      area: areaId,
      category: cat,
      latitude: Number(doc.latitude),
      longitude: Number(doc.longitude),
      summary: doc.summary || 'On-site parking / trailhead',
      amenities: amenitiesArr,
      hasParking: true,
      elevationGain: 0,
      elevationLoss: 0
    }
  }

  const coverImage = buildCmsMedia(doc.cover_image, String(doc.id || doc.slug || 'cover'), doc.name)

  const rawHeroVideo = doc.hero_video ?? doc.heroVideo
  const resolvedHeroVideoUrl = rawHeroVideo && typeof rawHeroVideo === 'object' && rawHeroVideo.url
    ? resolveCmsMediaUrl(String(rawHeroVideo.url))
    : typeof rawHeroVideo === 'string'
      ? resolveCmsMediaUrl(rawHeroVideo)
      : undefined
  const heroVideoMedia = resolvedHeroVideoUrl
    ? {
        id: String((typeof rawHeroVideo === 'object' && rawHeroVideo?.id) || `${doc.slug || doc.id}-video`),
        url: resolvedHeroVideoUrl,
        alt: String((typeof rawHeroVideo === 'object' && rawHeroVideo?.alt) || doc.name || 'Location Hero Video'),
        mimeType: typeof rawHeroVideo === 'object' ? (rawHeroVideo.mimeType || rawHeroVideo.mime_type || undefined) : undefined
      }
    : undefined

  const resolvedYoutubeUrl = (doc.youtube_url || doc.youtubeUrl || '').trim() || undefined
  const resolvedYoutubeId = (doc.youtube_id || doc.youtubeId || extractYouTubeId(resolvedYoutubeUrl) || '').trim() || undefined
  const rawLocalName = doc.local_name ?? doc.localName
  const localName = typeof rawLocalName === 'string' && rawLocalName.trim() ? rawLocalName.trim() : undefined

  return {
    id: doc.slug || String(doc.id),
    slug: doc.slug || String(doc.id),
    name: doc.name || 'Survey Waypoint',
    localName,
    area: areaId,
    category: cat,
    accessTier,
    latitude: Number(doc.latitude),
    longitude: Number(doc.longitude),
    elevation: doc.elevation != null ? Number(doc.elevation) : undefined,
    shelterCapacity:
      doc.shelter_capacity != null
        ? Number(doc.shelter_capacity)
        : doc.shelterCapacity != null
          ? Number(doc.shelterCapacity)
          : undefined,
    tentSpaces:
      doc.tent_spaces != null
        ? Number(doc.tent_spaces)
        : doc.tentSpaces != null
          ? Number(doc.tentSpaces)
          : undefined,
    hasParking,
    summary: doc.summary || '',
    amenities: amenitiesArr,
    trailhead: trailheadLoc || (doc.trailhead ? String(doc.trailhead) : undefined),
    trailGeometry: resolvedTrailGeometry,
    elevationGain: doc.elevation_gain != null ? Number(doc.elevation_gain) : undefined,
    elevationLoss: doc.elevation_loss != null ? Number(doc.elevation_loss) : undefined,
    hammockApproved: Boolean(doc.hammock_approved ?? doc.hammockApproved),
    heroVideo: heroVideoMedia,
    youtubeUrl: resolvedYoutubeUrl,
    youtubeId: resolvedYoutubeId,
    coverImage,
    updatedAt: doc.updatedAt || doc.updated_at || undefined,
    dispatches: []
  }
}

/**
 * Transforms a raw Payload CMS Dispatch doc into the client Dispatch interface
 */
export function transformCmsDispatch(doc: any): Dispatch {
  let locationsList: any[] = []
  if (Array.isArray(doc.locations)) {
    locationsList = doc.locations.map((l: any) => {
      if (typeof l === 'object' && l !== null) {
        const locSlug = l.slug || String(l.id)
        const locArea = typeof l.area === 'object' && l.area !== null
          ? (l.area.name || l.area.slug || String(l.area.id))
          : (l.area ? String(l.area) : undefined)
        return {
          id: locSlug,
          cmsId: String(l.id),
          slug: locSlug,
          name: l.name || l.title || 'Waypoint',
          title: l.name || l.title || 'Waypoint',
          area: locArea,
          latitude: l.latitude != null ? Number(l.latitude) : undefined,
          longitude: l.longitude != null ? Number(l.longitude) : undefined,
          elevation: l.elevation != null ? Number(l.elevation) : undefined,
          elevationGain: l.elevation_gain != null ? Number(l.elevation_gain) : undefined,
          elevationLoss: l.elevation_loss != null ? Number(l.elevation_loss) : undefined,
          category: l.category,
          accessTier: (l.access_tier || l.accessTier) === 'field_pass' ? 'field_pass' : 'public',
          summary: l.summary || ''
        }
      }
      return String(l)
    })
  } else if (doc.location) {
    const single = typeof doc.location === 'object' && doc.location !== null
      ? {
          id: doc.location.slug || String(doc.location.id),
          cmsId: String(doc.location.id),
          slug: doc.location.slug || String(doc.location.id),
          name: doc.location.name || doc.location.title || 'Waypoint',
          title: doc.location.name || doc.location.title || 'Waypoint',
          latitude: doc.location.latitude != null ? Number(doc.location.latitude) : undefined,
          longitude: doc.location.longitude != null ? Number(doc.location.longitude) : undefined,
          elevation: doc.location.elevation != null ? Number(doc.location.elevation) : undefined,
          category: doc.location.category,
          accessTier: (doc.location.access_tier || doc.location.accessTier) === 'field_pass' ? 'field_pass' : 'public',
          summary: doc.location.summary || ''
        }
      : String(doc.location)
    locationsList = [single]
  }

  const galleryList = Array.isArray(doc.gallery)
    ? doc.gallery.map((g: any) => {
        const locRef = typeof g.location === 'object' && g.location !== null
          ? (g.location.slug || String(g.location.id))
          : (g.location ? String(g.location) : undefined)
        return {
          id: g.id ? String(g.id) : undefined,
          image: buildCmsMedia(g.image, g.id ? String(g.id) : 'gallery', g.caption || doc.title) || g.image,
          location: locRef,
          caption: g.caption || g.image?.caption || g.image?.alt || ''
        }
      })
    : []

  const contentList = extractRichTextBlocks(doc.content, doc.excerpt)

  const slugStr = doc.slug || String(doc.id)

  let resolvedLoadout: any = undefined
  if (typeof doc.loadout === 'object' && doc.loadout !== null) {
    resolvedLoadout = transformCmsLoadout(doc.loadout)
  } else if (doc.loadout != null) {
    resolvedLoadout = String(doc.loadout)
  }

  const resolvedTrailGeometry: Array<[number, number]> | undefined =
    normalizeTrailGeometry(doc.trail_geometry || doc.trailGeometry)

  const resolvedYoutubeUrl = (doc.youtube_url || doc.youtubeUrl || '').trim() || undefined
  const resolvedYoutubeId = (doc.youtube_id || doc.youtubeId || extractYouTubeId(resolvedYoutubeUrl) || '').trim() || undefined

  const rawGpx = doc.gpx_file ?? doc.gpxFile
  let resolvedGpxFile: Dispatch['gpxFile'] = undefined
  if (rawGpx && typeof rawGpx === 'object') {
    resolvedGpxFile = {
      id: String(rawGpx.id || 'gpx'),
      url: String(rawGpx.url || ''),
      alt: String(rawGpx.alt || rawGpx.filename || 'GPX Track'),
      mimeType: rawGpx.mimeType || rawGpx.mime_type || 'application/gpx+xml'
    }
  } else if (typeof rawGpx === 'string' && rawGpx) {
    resolvedGpxFile = rawGpx
  } else if (typeof rawGpx === 'number') {
    resolvedGpxFile = String(rawGpx)
  }

  const hasGpxFile = Boolean(doc.has_gpx_file ?? doc.hasGpxFile ?? rawGpx)

  let resolvedTrip: Dispatch['trip'] = undefined
  if (typeof doc.trip === 'object' && doc.trip !== null) {
    const rawTotalDays = doc.trip.total_days ?? doc.trip.totalDays
    resolvedTrip = {
      id: String(doc.trip.id ?? doc.trip.slug ?? ''),
      slug: String(doc.trip.slug ?? doc.trip.id ?? ''),
      title: String(doc.trip.title || 'Expedition'),
      summary: doc.trip.summary ? String(doc.trip.summary) : undefined,
      totalDays: rawTotalDays != null ? Number(rawTotalDays) : 1,
      startDate: doc.trip.start_date || doc.trip.startDate || undefined,
      endDate: doc.trip.end_date || doc.trip.endDate || undefined
    }
  } else if (doc.trip != null) {
    resolvedTrip = String(doc.trip)
  }

  const rawDayNumber = doc.day_number ?? doc.dayNumber
  const resolvedDayNumber = rawDayNumber != null ? Number(rawDayNumber) : undefined

  const rawLocationUpdates = Array.isArray(doc.location_updates)
    ? doc.location_updates
    : Array.isArray(doc.locationUpdates)
      ? doc.locationUpdates
      : []
  const locationUpdates: DispatchLocationUpdate[] = rawLocationUpdates
    .map((entry: any): DispatchLocationUpdate | null => {
      if (!entry || !entry.location) return null
      const conditionNote = String(entry.condition_note ?? entry.conditionNote ?? '').trim()
      if (!conditionNote) return null
      const resolvedLocation = resolveLocationUpdateRelation(entry.location)
      if (!resolvedLocation) return null
      return {
        id: entry.id != null ? String(entry.id) : undefined,
        location: resolvedLocation,
        conditionNote,
        date: entry.date ? String(entry.date) : undefined
      }
    })
    .filter((entry): entry is DispatchLocationUpdate => entry !== null)

  return {
    id: slugStr,
    slug: slugStr,
    title: doc.title || 'Field Dispatch',
    publishedAt: doc.published_at || doc.createdAt || new Date().toISOString(),
    startDate: doc.start_date || doc.startDate || doc.published_at || doc.createdAt,
    endDate: doc.end_date || doc.endDate,
    status: doc.status || 'published',
    trip: resolvedTrip,
    dayNumber: resolvedDayNumber,
    locations: locationsList,
    ...(locationUpdates.length > 0 ? { locationUpdates } : {}),
    loadout: resolvedLoadout,
    gallery: galleryList,
    excerpt: doc.excerpt || '',
    weather: doc.weather || '4°C • MIST',
    heroImage: buildCmsMedia(doc.hero_image, slugStr, doc.title) || (typeof doc.hero_image === 'string' ? normalizeCmsMediaUrl(doc.hero_image) : undefined),
    content: contentList,
    hasGpxFile,
    gpxFile: resolvedGpxFile,
    trailGeometry: resolvedTrailGeometry,
    distanceKm: doc.distance_km != null ? Number(doc.distance_km) : (doc.distanceKm != null ? Number(doc.distanceKm) : undefined),
    elevationGainM: doc.elevation_gain_m != null ? Number(doc.elevation_gain_m) : (doc.elevationGainM != null ? Number(doc.elevationGainM) : undefined),
    elevationLossM: doc.elevation_loss_m != null ? Number(doc.elevation_loss_m) : (doc.elevationLossM != null ? Number(doc.elevationLossM) : undefined),
    durationHours: doc.duration_hours != null ? Number(doc.duration_hours) : (doc.durationHours != null ? Number(doc.durationHours) : undefined),
    youtubeUrl: resolvedYoutubeUrl,
    youtubeId: resolvedYoutubeId
  }
}

/**
 * Transforms a normalized client Location into the rich MockFieldNote structure for cards/drawers
 */
export function transformLocationToFieldNote(
  loc: Location,
  areaName: string = '',
  index: number = 0,
  dispatches: Dispatch[] = []
): TransformedFieldNote {
  const { visitCount, dispatches: linked } = getLocationVisits(loc, dispatches)
  const categoryUpper = (loc.category || 'lean_to').toUpperCase() as any
  const categoryMeta = getLocationCategoryMeta(loc.category)
  const elevationText = loc.elevation ? `${loc.elevation}m` : '—'

  const amenitiesList: AmenityItem[] = (loc.amenities || []).map(a => getAmenityMeta(a))
  if (amenitiesList.length === 0) {
    amenitiesList.push({ icon: 'park', label: 'Nordic Wilderness' })
  }

  const latestDispatch = linked[0]
  const conditionUpdates = getLocationConditionUpdates(loc, dispatches)
  const activityMs = getLocationActivityTimestamp(loc, dispatches)
  const lastUpdatedAt = activityMs > 0 ? new Date(activityMs).toISOString() : undefined
  const formattedActivityDate = lastUpdatedAt
    ? new Date(lastUpdatedAt).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC'
      })
    : 'Unvisited'
  const mediaArchive = getLocationMediaArchive(loc, dispatches)
  const resolvedYoutubeId = loc.youtubeId || extractYouTubeId(loc.youtubeUrl) || undefined
  const resolvedHeroImage =
    selectCmsImageUrl(loc.coverImage, 'card') ||
    mediaArchive[0]?.thumbnailUrl ||
    mediaArchive[0]?.url ||
    (resolvedYoutubeId ? `https://i.ytimg.com/vi/${resolvedYoutubeId}/hqdefault.jpg` : '')
  const areaId = (typeof loc.area === 'object' && loc.area !== null
    ? (loc.area.id || loc.area.slug)
    : String(loc.area || '')) || 'nordic'

  return {
    id: loc.id,
    numberTag: `#${String(index + 1).padStart(2, '0')} ${categoryMeta.label.toUpperCase()}`,
    title: loc.name,
    localName: loc.localName,
    areaId,
    area: areaName || 'Wilderness Area',
    description: loc.summary || 'Tactile backcountry survey note from the Nordic field.',
    timeAgo: formattedActivityDate,
    updatedAt: lastUpdatedAt,
    visitedCount: visitCount,
    amenities: amenitiesList,
    footerFeature: loc.trailhead ? 'Trailhead linked' : 'Wilderness location',
    footerIcon: getCategoryIcon(loc.category),
    metrics: `${elevationText} • GPS`,
    latitude: loc.latitude,
    longitude: loc.longitude,
    elevation: loc.elevation || 0,
    shelterCapacity: loc.shelterCapacity,
    tentSpaces: loc.tentSpaces,
    hasParking: Boolean(loc.hasParking || loc.amenities?.includes('parking')),
    elevationGain: loc.elevationGain,
    elevationLoss: loc.elevationLoss,
    distanceKm: 1.5,
    category: categoryUpper,
    accessTier: loc.accessTier || 'public',
    isFieldPass: loc.accessTier === 'field_pass',
    hammockApproved: Boolean(loc.hammockApproved),
    heroVideo: loc.heroVideo?.url,
    youtubeUrl: loc.youtubeUrl,
    youtubeId: resolvedYoutubeId,
    slug: loc.slug,
    date: lastUpdatedAt || latestDispatch?.publishedAt || 'OCT 03, 2026 // UNVISITED',
    readTime: latestDispatch ? calculateReadTime(latestDispatch.content) : 'NO LOG',
    weather: latestDispatch?.weather || 'UNSURVEYED',
    heroImage: resolvedHeroImage,
    content: loc.summary ? [loc.summary] : ['Surveyed backcountry location.'],
    gallery: mediaArchive.map(m => ({ url: m.thumbnailUrl || m.url, caption: m.caption || m.alt })),
    ...(conditionUpdates[0] ? { latestConditionUpdate: conditionUpdates[0] } : {}),
    dispatches: linked.map(d => ({
      id: d.id,
      slug: d.slug,
      title: d.title,
      date: d.publishedAt,
      readTime: calculateReadTime(d.content),
      excerpt: d.excerpt || '',
      weather: d.weather,
      heroImage: selectCmsImageUrl(d.heroImage, 'card'),
      content: Array.isArray(d.content) ? d.content : [d.content],
      hasGpxFile: d.hasGpxFile,
      isFieldPass:
        loc.accessTier === 'field_pass' ||
        (Array.isArray(d.locations) &&
          d.locations.some(
            (l: any) => typeof l === 'object' && l !== null && (l.accessTier === 'field_pass' || l.access_tier === 'field_pass')
          ))
    })),
    trailhead: loc.trailhead && typeof loc.trailhead === 'object' ? {
      name: loc.trailhead.name,
      latitude: loc.trailhead.latitude,
      longitude: loc.trailhead.longitude,
      elevationGain: loc.elevationGain,
      elevationLoss: loc.elevationLoss,
      trailGeometry: loc.trailGeometry
    } : (loc.hasParking || loc.amenities?.includes('parking')) ? {
      name: loc.name,
      latitude: loc.latitude,
      longitude: loc.longitude,
      elevationGain: 0,
      elevationLoss: 0
    } : undefined
  }
}

/**
 * Normalizes a raw Payload CMS GearType doc into the client GearType interface
 */
export function transformCmsGearType(doc: any): GearType | undefined {
  if (!doc || typeof doc !== 'object') return undefined
  const name = typeof doc.name === 'string' ? doc.name.trim() : ''
  if (!name) return undefined
  const rawSlug = typeof doc.slug === 'string' && doc.slug.trim()
    ? doc.slug.trim()
    : slugifyKebab(name)
  return {
    id: String(doc.id ?? rawSlug),
    name,
    slug: rawSlug || String(doc.id ?? name.toLowerCase())
  }
}

/**
 * Transforms a raw Payload CMS GearItem doc into the client GearItem interface
 */
export function transformCmsGearItem(doc: any, knownGearTypes: GearType[] = []): GearItem {
  const rawGallery = Array.isArray(doc.gallery) ? doc.gallery : []
  const gallery = rawGallery
    .map((entry: any) => {
      if (!entry) return null
      const resolvedImage = buildCmsMedia(entry.image, entry.id != null ? String(entry.id) : 'gear-gallery', entry.caption || doc.name)
        || normalizeCmsMediaUrl(entry.image)
      if (!resolvedImage) return null
      return {
        id: entry.id != null ? String(entry.id) : undefined,
        image: resolvedImage,
        caption: typeof entry.caption === 'string' && entry.caption.trim() ? entry.caption.trim() : undefined
      }
    })
    .filter((entry: any): entry is NonNullable<typeof entry> => entry !== null)

  const rawBuyLinks = Array.isArray(doc.buy_links)
    ? doc.buy_links
    : Array.isArray(doc.buyLinks)
      ? doc.buyLinks
      : []
  const buyLinks = rawBuyLinks
    .map((entry: any) => {
      if (!entry || typeof entry.url !== 'string' || !entry.url.trim()) return null
      const label = typeof entry.label === 'string' && entry.label.trim() ? entry.label.trim() : 'View Product'
      return {
        id: entry.id != null ? String(entry.id) : undefined,
        label,
        url: entry.url.trim(),
        isAffiliate: Boolean(entry.is_affiliate ?? entry.isAffiliate)
      }
    })
    .filter((entry: any): entry is NonNullable<typeof entry> => entry !== null)

  const rawGearType = doc.gear_type ?? doc.gearType
  let resolvedGearType: GearType | undefined
  if (rawGearType && typeof rawGearType === 'object') {
    resolvedGearType = transformCmsGearType(rawGearType)
  } else if (rawGearType != null && rawGearType !== '') {
    const rawKey = String(rawGearType)
    resolvedGearType = knownGearTypes.find(t => String(t.id) === rawKey || t.slug === rawKey)
  }

  return {
    id: String(doc.id || doc.slug || ''),
    slug: typeof doc.slug === 'string' && doc.slug.trim() ? doc.slug.trim() : undefined,
    name: doc.name || 'Backcountry Equipment',
    brand: doc.brand || 'Field Gear',
    ...(resolvedGearType ? { gearType: resolvedGearType } : {}),
    category: (doc.category || 'shelter') as GearCategory,
    weightGrams: Number(doc.weight_grams ?? doc.weightGrams ?? 0),
    specNote: doc.spec_note || doc.specNote || undefined,
    notes: doc.notes || undefined,
    image: buildCmsMedia(doc.image, String(doc.id || doc.slug || 'gear'), doc.name)
      || (typeof doc.image === 'string' ? normalizeCmsMediaUrl(doc.image) : undefined),
    ...(gallery.length > 0 ? { gallery } : {}),
    productUrl: doc.product_url || doc.productUrl || undefined,
    affiliateUrl: doc.affiliate_url || doc.affiliateUrl || undefined,
    merchantName: doc.merchant_name || doc.merchantName || undefined,
    isAffiliate: Boolean(doc.is_affiliate ?? doc.isAffiliate),
    ...(buyLinks.length > 0 ? { buyLinks } : {})
  }
}

const VALID_SEASONS = new Set<LoadoutSeason>(['spring', 'summer', 'autumn', 'winter'])

function normalizeSeasonList(raw: unknown): LoadoutSeason[] {
  if (!Array.isArray(raw)) return []
  const out: LoadoutSeason[] = []
  for (const val of raw) {
    if (typeof val !== 'string') continue
    const normalized = val.trim().toLowerCase() as LoadoutSeason
    if (VALID_SEASONS.has(normalized) && !out.includes(normalized)) {
      out.push(normalized)
    }
  }
  return out
}

/**
 * Transforms a raw Payload CMS GearSet doc into the client GearSet interface
 */
export function transformCmsGearSet(doc: any, knownItems: GearItem[] = []): GearSet {
  const resolveGearItemRef = (el: any): GearItem | string | null => {
    if (el == null || el === '') return null
    if (typeof el === 'object') {
      return transformCmsGearItem(el)
    }
    const rawId = String(el)
    return knownItems.find(i => String(i.id) === rawId) || rawId
  }

  const rawItems = Array.isArray(doc.items) ? doc.items : []
  const resolvedItems = rawItems
    .map(resolveGearItemRef)
    .filter((item): item is GearItem | string => item !== null)

  const rawSeasonalItems = Array.isArray(doc.seasonal_items)
    ? doc.seasonal_items
    : Array.isArray(doc.seasonalItems)
      ? doc.seasonalItems
      : []

  const seasonalItems: GearSetSeasonalItem[] = rawSeasonalItems
    .map((entry: any): GearSetSeasonalItem | null => {
      if (!entry) return null
      const seasons = normalizeSeasonList(entry.seasons)
      const resolved = resolveGearItemRef(entry.item)
      if (!resolved || seasons.length === 0) return null
      return {
        id: entry.id != null ? String(entry.id) : undefined,
        seasons,
        item: resolved,
        note: typeof entry.note === 'string' && entry.note.trim() ? entry.note.trim() : undefined
      }
    })
    .filter((entry): entry is GearSetSeasonalItem => entry !== null)

  const rawExtraItems = Array.isArray(doc.extra_items)
    ? doc.extra_items
    : Array.isArray(doc.extraItems)
      ? doc.extraItems
      : []

  const extraItems: GearSetExtraItem[] = rawExtraItems
    .filter((entry: any) => entry && typeof entry.name === 'string' && entry.name.trim().length > 0)
    .map((entry: any) => {
      const rawWeight = entry.weight_grams ?? entry.weightGrams
      const parsedWeight = rawWeight != null && rawWeight !== '' && !Number.isNaN(Number(rawWeight))
        ? Number(rawWeight)
        : undefined
      const seasons = normalizeSeasonList(entry.seasons)
      return {
        id: entry.id != null ? String(entry.id) : undefined,
        name: entry.name.trim(),
        weightGrams: parsedWeight,
        note: typeof entry.note === 'string' && entry.note.trim() ? entry.note.trim() : undefined,
        ...(seasons.length > 0 ? { seasons } : {})
      }
    })

  return {
    id: String(doc.id || doc.slug || ''),
    slug: doc.slug || String(doc.id || ''),
    name: doc.name || 'Gear Set',
    category: (doc.category || 'cook') as GearCategory,
    specNote: doc.spec_note || doc.specNote || undefined,
    description: doc.description || doc.notes || undefined,
    image: buildCmsMedia(doc.image, String(doc.id || doc.slug || 'set'), doc.name)
      || (typeof doc.image === 'string' ? normalizeCmsMediaUrl(doc.image) : undefined),
    items: resolvedItems,
    ...(seasonalItems.length > 0 ? { seasonalItems } : {}),
    ...(extraItems.length > 0 ? { extraItems } : {})
  }
}

/**
 * Transforms a raw Payload CMS GearReview doc into the client GearReview interface
 */
export function transformCmsGearReview(doc: any, knownItems: GearItem[] = []): GearReview {
  let resolvedItem: GearItem | string = ''
  if (typeof doc.gear_item === 'object' && doc.gear_item !== null) {
    resolvedItem = transformCmsGearItem(doc.gear_item)
  } else if (typeof doc.gearItem === 'object' && doc.gearItem !== null) {
    resolvedItem = transformCmsGearItem(doc.gearItem)
  } else {
    const rawId = String(doc.gear_item || doc.gearItem || '')
    resolvedItem = knownItems.find(i => i.id === rawId) || rawId
  }

  const takeaways: string[] = Array.isArray(doc.key_takeaways)
    ? doc.key_takeaways.map((t: any) => typeof t === 'string' ? t : (t?.takeaway || '')).filter(Boolean)
    : Array.isArray(doc.keyTakeaways)
      ? doc.keyTakeaways
      : []

  const contentList = extractRichTextBlocks(doc.content, doc.summary)

  const slugStr = doc.slug || String(doc.id)
  return {
    id: slugStr,
    slug: slugStr,
    title: doc.title || 'Field Gear Review',
    gearItem: resolvedItem,
    topic: (doc.topic || 'durability') as GearReviewTopic,
    publishedAt: doc.published_at || doc.publishedAt || doc.createdAt || new Date().toISOString().slice(0, 10),
    durationTested: doc.duration_tested || doc.durationTested || 'Field Tested',
    summary: doc.summary || '',
    verdict: doc.verdict || '',
    keyTakeaways: takeaways,
    heroImage: buildCmsMedia(doc.hero_image ?? doc.heroImage, slugStr, doc.title)
      || (typeof (doc.hero_image ?? doc.heroImage) === 'string' ? normalizeCmsMediaUrl(doc.hero_image ?? doc.heroImage) : undefined),
    content: contentList
  }
}

/**
 * Transforms a raw Payload CMS Loadout doc into the client Loadout interface
 */
export function transformCmsLoadout(
  doc: any,
  knownItems: GearItem[] = [],
  knownSets: GearSet[] = []
): Loadout {
  const entries = Array.isArray(doc.items)
    ? doc.items
        .filter((entry: any) => entry != null && entry.item != null && entry.item !== '')
        .map((entry: any) => {
          let resolvedItem: GearItem | string = ''
          if (typeof entry.item === 'object') {
            resolvedItem = transformCmsGearItem(entry.item)
          } else {
            const rawId = String(entry.item)
            resolvedItem = knownItems.find(i => String(i.id) === rawId) || rawId
          }
          return {
            item: resolvedItem,
            status: (entry.status || 'packed') as LoadoutItemStatus,
            customNote: entry.custom_note || entry.customNote || undefined
          }
        })
    : []

  const rawGearSets = Array.isArray(doc.gear_sets)
    ? doc.gear_sets
    : Array.isArray(doc.gearSets)
      ? doc.gearSets
      : []

  const gearSetEntries: LoadoutGearSetEntry[] = rawGearSets
    .map((entry: any): LoadoutGearSetEntry | null => {
      if (!entry) return null
      const rawSetRef = entry.gear_set ?? entry.gearSet
      if (rawSetRef == null || rawSetRef === '') return null

      let resolvedSet: GearSet | undefined
      if (typeof rawSetRef === 'object') {
        resolvedSet = transformCmsGearSet(rawSetRef, knownItems)
      } else {
        const rawId = String(rawSetRef)
        resolvedSet = knownSets.find(s => String(s.id) === rawId || s.slug === rawId)
      }

      if (!resolvedSet) return null

      const rawVariant = entry.season_variant ?? entry.seasonVariant
      const normalizedVariant =
        typeof rawVariant === 'string' && VALID_SEASONS.has(rawVariant.trim().toLowerCase() as LoadoutSeason)
          ? (rawVariant.trim().toLowerCase() as LoadoutSeason)
          : undefined

      return {
        gearSet: resolvedSet,
        ...(normalizedVariant ? { seasonVariant: normalizedVariant } : {}),
        status: (entry.status || 'packed') as LoadoutItemStatus,
        customNote: entry.custom_note || entry.customNote || undefined
      }
    })
    .filter((entry: LoadoutGearSetEntry | null): entry is LoadoutGearSetEntry => entry !== null)

  const rawDispatches = Array.isArray(doc.dispatches?.docs)
    ? doc.dispatches.docs
    : Array.isArray(doc.dispatches)
      ? doc.dispatches
      : []

  const dispatchesList = rawDispatches.map((d: any) => {
    if (typeof d === 'object' && d !== null) {
      return {
        id: String(d.id || d.slug),
        slug: d.slug || String(d.id),
        title: d.title || 'Field Dispatch',
        publishedAt: d.published_at || d.publishedAt || d.createdAt,
        status: d.status || 'published',
        locations: [],
        excerpt: d.excerpt || '',
        content: []
      }
    }
    return String(d)
  })

  const rawGallery = Array.isArray(doc.gallery)
    ? doc.gallery
        .filter((g: any) => g && g.image)
        .map((g: any) => ({
          image: buildCmsMedia(g.image, undefined, g.caption || doc.title) || g.image,
          ...(g.caption ? { caption: g.caption } : {})
        }))
    : undefined

  const slugStr = doc.slug || String(doc.id)
  const rawLoadoutHero = doc.hero_image ?? doc.heroImage
  return {
    id: slugStr,
    slug: slugStr,
    title: doc.title || 'Seasonal Loadout',
    season: (doc.season || 'autumn') as LoadoutSeason,
    tempRange: doc.temp_range || doc.tempRange || '0°C',
    description: doc.description || '',
    heroImage: buildCmsMedia(rawLoadoutHero, slugStr, doc.title)
      || (typeof rawLoadoutHero === 'string' ? normalizeCmsMediaUrl(rawLoadoutHero) : undefined),
    ...(rawGallery && rawGallery.length > 0 ? { gallery: rawGallery } : {}),
    items: entries,
    gearSets: gearSetEntries,
    dispatches: dispatchesList
  }
}

function parseCookieValue(cookieHeader: string, cookieName: string): string | undefined {
  if (!cookieHeader) return undefined
  for (const part of cookieHeader.split(';')) {
    const trimmed = part.trim()
    if (!trimmed) continue
    const eqIdx = trimmed.indexOf('=')
    if (eqIdx === -1) continue
    const name = trimmed.slice(0, eqIdx).trim()
    if (name !== cookieName) continue
    const rawVal = trimmed.slice(eqIdx + 1).trim()
    try {
      return decodeURIComponent(rawVal)
    } catch {
      return rawVal
    }
  }
  return undefined
}

export function captureSsrCookieHeader(): string | undefined {
  if (typeof window !== 'undefined') return undefined
  try {
    if (typeof useRequestHeaders === 'function') {
      const reqHeaders = useRequestHeaders(['cookie'])
      return reqHeaders?.cookie || undefined
    }
  } catch {
    // Outside Nuxt SSR context (e.g., unit tests or post-await boundary)
  }
  return undefined
}

export function getFetchHeaders(cookieHeader?: string): Record<string, string> {
  if (typeof window !== 'undefined') return {}
  const resolvedCookie = cookieHeader !== undefined ? cookieHeader : captureSsrCookieHeader()
  if (resolvedCookie) {
    const token = parseCookieValue(resolvedCookie, 'nitf_field_pass')
    if (token) {
      return { 'x-field-pass-session': token }
    }
  }
  return {}
}

/**
 * Universal safe API fetcher working across Nuxt SSR, Browser, and Vitest test environments
 */
async function fetchFromCms<T>(
  endpoint: string,
  base: string = '/api/cms',
  cookieHeader?: string
): Promise<T> {
  const normalizedBase = base.replace(/\/+$/, '')
  const normalizedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`
  const fullUrl = `${normalizedBase}${normalizedEndpoint}`
  const headers = getFetchHeaders(cookieHeader)
  const hasHeaders = Object.keys(headers).length > 0

  if (typeof $fetch !== 'undefined') {
    return (hasHeaders ? $fetch<T>(fullUrl, { headers }) : $fetch<T>(fullUrl)) as Promise<T>
  }

  if (typeof fetch !== 'undefined') {
    const res = hasHeaders ? await fetch(fullUrl, { headers }) : await fetch(fullUrl)
    if (!res.ok) {
      throw new Error(`HTTP error ${res.status} from ${fullUrl}`)
    }
    return res.json() as Promise<T>
  }

  throw new Error('No fetch implementation available')
}

function sharedRef<T>(key: string, init: () => T): Ref<T> {
  try {
    if (typeof useState === 'function') {
      return useState<T>(key, init)
    }
  } catch {
    // Outside Nuxt context (e.g. unit tests)
  }
  return ref<T>(init()) as Ref<T>
}

export function useNitfCms(options?: { cookieHeader?: string; apiBase?: string }) {
  const fieldNotes = sharedRef<TransformedFieldNote[]>('nitf-field-notes', () => [])
  const mapWaypoints = sharedRef<TransformedMapWaypoint[]>('nitf-map-waypoints', () => [])
  const locations = sharedRef<Location[]>('nitf-locations', () => [])
  const dispatches = sharedRef<Dispatch[]>('nitf-dispatches', () => [])
  const lockedDispatchTeasers = sharedRef<LockedDispatchTeaser[]>('nitf-locked-dispatch-teasers', () => [])
  const lockedLocationTeasers = sharedRef<LockedLocationTeaser[]>('nitf-locked-location-teasers', () => [])
  const areas = sharedRef<Area[]>('nitf-areas', () => [])
  const gearItems = sharedRef<GearItem[]>('nitf-gear-items', () => [])
  const gearTypes = sharedRef<GearType[]>('nitf-gear-types', () => [])
  const gearSets = sharedRef<GearSet[]>('nitf-gear-sets', () => [])
  const gearReviews = sharedRef<GearReview[]>('nitf-gear-reviews', () => [])
  const loadouts = sharedRef<Loadout[]>('nitf-loadouts', () => [])
  const gearInsights = sharedRef<GearInsight[]>('nitf-gear-insights', () => [])
  const loadoutKits = sharedRef<LoadoutKit[]>('nitf-loadout-kits', () => [])
  const gearCategories = sharedRef<LoadoutCategory[]>('nitf-gear-categories', () => [])
  const lockerGearSets = sharedRef<LoadoutCategoryItem[]>('nitf-locker-gear-sets', () => [])
  const legalSettings = sharedRef<NitfLegalSettings>('nitf-legal-settings', () => ({ ...DEFAULT_LEGAL_SETTINGS }))
  let rawLoadoutDocs: any[] = []
  const pendingRequests = ref(0)
  const isLoading = computed(() => pendingRequests.value > 0)
  const error = ref<string | null>(null)

  function beginRequest() {
    pendingRequests.value += 1
  }

  function endRequest() {
    pendingRequests.value = Math.max(0, pendingRequests.value - 1)
  }
  const totalLockedCount = computed(() =>
    areas.value.reduce((sum, a) => sum + (a.lockedCount || 0), 0)
  )

  function getApiBase(): string {
    try {
      // In Nuxt runtime
      const config = useRuntimeConfig()
      if (typeof window === 'undefined' && config?.cmsApiInternal) {
        return config.cmsApiInternal
      }
      return config?.public?.cmsApiBase || '/api/cms'
    } catch {
      return '/api/cms'
    }
  }

  // Capture SSR cookie header and runtime API base synchronously before any await
  // (Nuxt 3 loses active instance context after await inside useAsyncData/composables).
  // Kept strictly in closure memory — never stored in useState (never serialized to __NUXT_DATA__).
  const ssrCookieHeader =
    options?.cookieHeader !== undefined
      ? options.cookieHeader
      : typeof window === 'undefined'
        ? (captureSsrCookieHeader() ?? '')
        : undefined
  const ssrApiBase = options?.apiBase ?? getApiBase()

  function getCapturedCookieArg(): string | undefined {
    return typeof window === 'undefined' ? (ssrCookieHeader ?? '') : undefined
  }

  function getResolvedApiBase(): string {
    return ssrApiBase || getApiBase()
  }

  function rebuildDerivedViews() {
    const areaNameMap = new Map<string, string>()
    areas.value.forEach(a => {
      areaNameMap.set(a.id, a.name)
      if (a.slug) areaNameMap.set(a.slug, a.name)
    })

    // Exclude stand-alone trailhead entries from both field note cards and map waypoints
    const cardLocations = locations.value.filter(l => (l.category || '').toLowerCase() !== 'trailhead')

    fieldNotes.value = cardLocations.map((loc, idx) => {
      const areaKey = (typeof loc.area === 'object' && loc.area !== null
        ? (loc.area.id || loc.area.slug)
        : String(loc.area || '')) || 'nordic'
      const areaName = areaNameMap.get(areaKey) || 'Nordic Region'
      return transformLocationToFieldNote(loc, areaName, idx, dispatches.value)
    })

    mapWaypoints.value = cardLocations.map(loc => {
      const areaKey = (typeof loc.area === 'object' && loc.area !== null
        ? (loc.area.id || loc.area.slug)
        : String(loc.area || '')) || 'nordic'
      const areaName = areaNameMap.get(areaKey) || 'Nordic Region'
      return {
        id: loc.id,
        title: loc.name,
        lat: loc.latitude,
        lng: loc.longitude,
        type: (loc.category || 'LEAN_TO').toUpperCase(),
        areaId: areaKey,
        area: areaName,
        isFieldPass: loc.accessTier === 'field_pass'
      }
    })
  }

  async function fetchAreas(): Promise<{ docs: Area[] }> {
    beginRequest()
    try {
      const base = getResolvedApiBase()
      const data = await fetchFromCms<{ docs: any[] }>('/nitf_areas?limit=100', base, getCapturedCookieArg())
      if (data && Array.isArray(data.docs)) {
        areas.value = data.docs.map(transformCmsArea)
        return { docs: areas.value }
      }
    } catch (e: any) {
      error.value = e?.message || 'Could not fetch areas from CMS'
    } finally {
      endRequest()
    }
    return { docs: areas.value }
  }

  async function fetchPosts(): Promise<{ docs: Dispatch[] }> {
    beginRequest()
    error.value = null
    try {
      const base = getResolvedApiBase()
      const data = await fetchFromCms<{ docs: any[] }>('/nitf_dispatches?depth=2&limit=100', base, getCapturedCookieArg())
      if (data && Array.isArray(data.docs)) {
        dispatches.value = data.docs
          .map(transformCmsDispatch)
          .sort((a, b) => getDispatchSortTimestamp(b) - getDispatchSortTimestamp(a))
        rebuildDerivedViews()
        return { docs: dispatches.value }
      }
    } catch (e: any) {
      error.value = e?.message || 'Could not fetch dispatches from CMS'
    } finally {
      endRequest()
    }
    return { docs: dispatches.value }
  }

  async function fetchLockedDispatchTeasers(): Promise<{ docs: LockedDispatchTeaser[] }> {
    beginRequest()
    try {
      const isServer = typeof window === 'undefined'
      const base = isServer ? getResolvedApiBase() : '/api'
      const data = await fetchFromCms<{ docs?: Array<Record<string, unknown>> }>(
        '/field-pass/dispatch-teasers',
        base,
        isServer ? getCapturedCookieArg() : undefined
      )
      if (data && Array.isArray(data.docs)) {
        lockedDispatchTeasers.value = data.docs.map((doc, idx) => {
          const rawHero = typeof doc.heroImageUrl === 'string' && doc.heroImageUrl.trim()
            ? doc.heroImageUrl.trim()
            : null
          const heroImageUrl = rawHero && rawHero.startsWith('/api/nitf_media/')
            ? `/api/cms${rawHero.slice('/api'.length)}`
            : rawHero
          return {
            id: typeof doc.id === 'string' && doc.id.trim() ? doc.id.trim() : `locked-dispatch-${idx + 1}`,
            locked: true as const,
            areaName: typeof doc.areaName === 'string' && doc.areaName.trim() ? doc.areaName.trim() : null,
            heroImageUrl,
            publishedAt: typeof doc.publishedAt === 'string' && doc.publishedAt.trim() ? doc.publishedAt.trim() : null,
            startDate: typeof (doc.startDate ?? doc.start_date) === 'string' && String(doc.startDate ?? doc.start_date).trim()
              ? String(doc.startDate ?? doc.start_date).trim()
              : null,
            endDate: typeof (doc.endDate ?? doc.end_date) === 'string' && String(doc.endDate ?? doc.end_date).trim()
              ? String(doc.endDate ?? doc.end_date).trim()
              : null
          }
        })
        return { docs: lockedDispatchTeasers.value }
      }
    } catch {
      // Non-critical teaser feed; fail closed with empty list
    } finally {
      endRequest()
    }
    return { docs: lockedDispatchTeasers.value }
  }

  async function fetchLockedLocationTeasers(): Promise<{ docs: LockedLocationTeaser[] }> {
    beginRequest()
    try {
      const isServer = typeof window === 'undefined'
      const base = isServer ? getResolvedApiBase() : '/api'
      const data = await fetchFromCms<{ docs?: Array<Record<string, unknown>> }>(
        '/field-pass/location-teasers',
        base,
        isServer ? getCapturedCookieArg() : undefined
      )
      if (data && Array.isArray(data.docs)) {
        lockedLocationTeasers.value = data.docs.map((doc, idx) => ({
          id: typeof doc.id === 'string' && doc.id.trim() ? doc.id.trim() : `locked-location-${idx + 1}`,
          locked: true as const,
          areaName: typeof doc.areaName === 'string' && doc.areaName.trim() ? doc.areaName.trim() : null,
          areaSlug: typeof doc.areaSlug === 'string' && doc.areaSlug.trim() ? doc.areaSlug.trim() : null,
          updatedAt: typeof doc.updatedAt === 'string' && doc.updatedAt.trim() ? doc.updatedAt.trim() : null
        }))
        return { docs: lockedLocationTeasers.value }
      }
    } catch {
      // Non-critical teaser feed; fail closed with empty list
    } finally {
      endRequest()
    }
    return { docs: lockedLocationTeasers.value }
  }

  async function fetchWaypoints(): Promise<{ docs: TransformedMapWaypoint[] }> {
    beginRequest()
    error.value = null
    try {
      const base = getResolvedApiBase()
      // First fetch areas to resolve area names
      await fetchAreas()

      // Fetch locations with populated relationships (depth=2 for trailhead and area)
      const data = await fetchFromCms<{ docs: any[] }>('/nitf_locations?depth=2&limit=100', base, getCapturedCookieArg())
      if (data && Array.isArray(data.docs)) {
        locations.value = data.docs.map(transformCmsLocation)
        rebuildDerivedViews()
        return { docs: mapWaypoints.value }
      }
    } catch (e: any) {
      error.value = e?.message || 'Could not fetch locations from CMS'
    } finally {
      endRequest()
    }
    return { docs: mapWaypoints.value }
  }

  async function fetchLocationBySlug(slug: string): Promise<Location | null> {
    beginRequest()
    try {
      // 1. Try querying CMS for this specific slug first
      try {
        const base = getResolvedApiBase()
        const data = await fetchFromCms<{ docs: any[] }>(`/nitf_locations?where[slug][equals]=${encodeURIComponent(slug)}&depth=2&limit=1`, base, getCapturedCookieArg())
        if (data && Array.isArray(data.docs) && data.docs.length > 0) {
          const transformed = transformCmsLocation(data.docs[0])
          const existingIdx = locations.value.findIndex(l => l.slug === slug || l.id === slug)
          if (existingIdx >= 0) {
            locations.value[existingIdx] = transformed
          } else {
            locations.value.push(transformed)
          }
          await fetchPosts()
          return transformed
        }
      } catch {
        // CMS offline or error, continue to fallback
      }

      // 2. Try fetching all waypoints from CMS
      try {
        await fetchWaypoints()
        await fetchPosts()
        const foundInCms = locations.value.find(l => l.slug === slug || l.id === slug)
        if (foundInCms) return foundInCms
      } catch (e: any) {
        error.value = e?.message || 'Could not fetch locations from CMS'
      }

      // 3. Return previously fetched location if present, otherwise null
      return locations.value.find(l => l.slug === slug || l.id === slug) || null
    } finally {
      endRequest()
    }
  }

  async function fetchDispatchBySlug(slug: string): Promise<Dispatch | null> {
    beginRequest()
    try {
      // 1. Try querying CMS for this specific slug
      try {
        const base = getResolvedApiBase()
        const data = await fetchFromCms<{ docs: any[] }>(`/nitf_dispatches?where[slug][equals]=${encodeURIComponent(slug)}&depth=2&limit=1`, base, getCapturedCookieArg())
        if (data && Array.isArray(data.docs) && data.docs.length > 0) {
          const transformed = transformCmsDispatch(data.docs[0])
          const existingIdx = dispatches.value.findIndex(d => d.slug === slug || d.id === slug)
          if (existingIdx >= 0) {
            dispatches.value[existingIdx] = transformed
          } else {
            dispatches.value.push(transformed)
          }
          return transformed
        }
      } catch {
        // Specific slug query failed; try loading dispatches list
      }

      // 2. Fetch all dispatches from CMS
      try {
        await fetchPosts()
        const found = dispatches.value.find(d => d.slug === slug || d.id === slug)
        if (found) return found
      } catch (e: any) {
        error.value = e?.message || 'Could not fetch dispatches from CMS'
      }

      // 3. Return previously fetched dispatch if present, otherwise null
      return dispatches.value.find(d => d.slug === slug || d.id === slug) || null
    } finally {
      endRequest()
    }
  }

  function rebuildGearViews() {
    gearInsights.value = gearReviews.value.map(convertReviewToInsight)
    loadoutKits.value = loadouts.value.map(l => convertLoadoutToKit(l, gearReviews.value, dispatches.value, gearSets.value))
    gearCategories.value = convertGearItemsToCategories(gearItems.value, gearReviews.value, loadouts.value, gearSets.value)
    lockerGearSets.value = convertGearSetsToCategoryItems(gearSets.value, gearItems.value, gearReviews.value, loadouts.value)
  }

  async function fetchGearTypes(): Promise<{ docs: GearType[] }> {
    try {
      const base = getResolvedApiBase()
      const data = await fetchFromCms<{ docs: any[] }>('/nitf_gear_types?limit=200', base, getCapturedCookieArg())
      if (data && Array.isArray(data.docs)) {
        gearTypes.value = data.docs
          .map(transformCmsGearType)
          .filter((t): t is GearType => Boolean(t))
        return { docs: gearTypes.value }
      }
    } catch {
      // Graceful degradation (e.g., 404 on older CMS): keep gearTypes empty
      gearTypes.value = []
    }
    return { docs: gearTypes.value }
  }

  async function fetchGearItems(): Promise<{ docs: GearItem[] }> {
    try {
      const base = getResolvedApiBase()
      const data = await fetchFromCms<{ docs: any[] }>('/nitf_gear_items?depth=2&limit=200', base, getCapturedCookieArg())
      if (data && Array.isArray(data.docs)) {
        gearItems.value = data.docs.map(doc => transformCmsGearItem(doc, gearTypes.value))
        rebuildGearViews()
        return { docs: gearItems.value }
      }
    } catch (e: any) {
      error.value = e?.message || 'Could not fetch gear items from CMS'
    }
    return { docs: gearItems.value }
  }

  async function fetchGearSets(): Promise<{ docs: GearSet[] }> {
    try {
      const base = getResolvedApiBase()
      const data = await fetchFromCms<{ docs: any[] }>('/nitf_gear_sets?depth=2&limit=100', base, getCapturedCookieArg())
      if (data && Array.isArray(data.docs)) {
        gearSets.value = data.docs.map(doc => transformCmsGearSet(doc, gearItems.value))
        if (rawLoadoutDocs.length > 0) {
          loadouts.value = rawLoadoutDocs.map(doc => transformCmsLoadout(doc, gearItems.value, gearSets.value))
        }
        rebuildGearViews()
        return { docs: gearSets.value }
      }
    } catch {
      // Graceful degradation (e.g., 404 on older CMS): keep gearSets empty without breaking gearItems/loadouts
      gearSets.value = []
    }
    return { docs: gearSets.value }
  }

  async function fetchGearReviews(): Promise<{ docs: GearReview[] }> {
    try {
      const base = getResolvedApiBase()
      const data = await fetchFromCms<{ docs: any[] }>('/nitf_gear_reviews?depth=2&limit=100', base, getCapturedCookieArg())
      if (data && Array.isArray(data.docs)) {
        gearReviews.value = data.docs.map(doc => transformCmsGearReview(doc, gearItems.value))
        rebuildGearViews()
        return { docs: gearReviews.value }
      }
    } catch (e: any) {
      error.value = e?.message || 'Could not fetch gear reviews from CMS'
    }
    return { docs: gearReviews.value }
  }

  async function fetchLoadouts(): Promise<{ docs: Loadout[] }> {
    try {
      const base = getResolvedApiBase()
      const data = await fetchFromCms<{ docs: any[] }>('/nitf_loadouts?depth=2&limit=50', base, getCapturedCookieArg())
      if (data && Array.isArray(data.docs)) {
        rawLoadoutDocs = data.docs
        loadouts.value = data.docs.map(doc => transformCmsLoadout(doc, gearItems.value, gearSets.value))
        rebuildGearViews()
        return { docs: loadouts.value }
      }
    } catch (e: any) {
      error.value = e?.message || 'Could not fetch loadouts from CMS'
    }
    return { docs: loadouts.value }
  }

  async function fetchGear() {
    beginRequest()
    error.value = null
    try {
      await fetchGearTypes()
      await fetchGearItems()
      await Promise.all([fetchGearSets(), fetchGearReviews(), fetchLoadouts(), fetchPosts()])
      rebuildGearViews()
    } catch (e: any) {
      error.value = e?.message || 'Could not fetch gear ledger from CMS'
    } finally {
      endRequest()
    }
    return {
      gearItems: gearItems.value,
      gearTypes: gearTypes.value,
      gearSets: gearSets.value,
      gearReviews: gearReviews.value,
      loadouts: loadouts.value,
      gearInsights: gearInsights.value,
      loadoutKits: loadoutKits.value,
      gearCategories: gearCategories.value,
      lockerGearSets: lockerGearSets.value
    }
  }

  async function fetchLegalSettings(): Promise<NitfLegalSettings> {
    beginRequest()
    try {
      const base = getResolvedApiBase()
      const data = await fetchFromCms<Record<string, unknown>>('/globals/nitf_legal_settings', base, getCapturedCookieArg())
      if (data) {
        legalSettings.value = mapCmsLegalSettings(data)
      }
    } catch {
      // Keep built-in fallback copy when CMS is offline or global is unconfigured
    } finally {
      endRequest()
    }
    return legalSettings.value
  }

  return {
    fieldNotes,
    mapWaypoints,
    locations,
    dispatches,
    lockedDispatchTeasers,
    lockedLocationTeasers,
    areas,
    gearItems,
    gearTypes,
    gearSets,
    gearReviews,
    loadouts,
    gearInsights,
    loadoutKits,
    gearCategories,
    lockerGearSets,
    legalSettings,
    totalLockedCount,
    isLoading,
    error,
    fetchAreas,
    fetchPosts,
    fetchLockedDispatchTeasers,
    fetchLockedLocationTeasers,
    fetchWaypoints,
    fetchLocationBySlug,
    fetchDispatchBySlug,
    fetchGearTypes,
    fetchGearItems,
    fetchGearSets,
    fetchGearReviews,
    fetchLoadouts,
    fetchGear,
    fetchLegalSettings
  }
}
