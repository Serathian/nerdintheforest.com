/**
 * Core Data Models for Nerd in the Forest (nitf_*)
 * Standardized for Payload CMS v3 integration and client consumption.
 */

// =============================================================================
// SHARED / CMS PRIMITIVES
// =============================================================================

export interface FilterState {
  category: string
  area: string
  visitStatus: 'ALL' | 'VISITED' | 'UNVISITED'
  maxDistanceKm: number
  amenities: string[]
}

export interface CmsMediaSize {
  url?: string | null
  width?: number | null
  height?: number | null
  mimeType?: string | null
  filesize?: number | null
  filename?: string | null
}

export interface CmsMediaSizes {
  thumbnail?: CmsMediaSize | null
  card?: CmsMediaSize | null
  tablet?: CmsMediaSize | null
  hero?: CmsMediaSize | null
}

export interface CmsMedia {
  id: string
  url: string
  alt: string
  width?: number
  height?: number
  mimeType?: string
  sizes?: CmsMediaSizes
}

/** Standard Payload CMS relation: string ID or populated document */
export type Relation<T> = string | T

// =============================================================================
// 1. AREA (nitf_areas)
// =============================================================================

export interface Area {
  id: string
  slug?: string
  name: string
  country: string
  description?: string
  center: [number, number] // [lng, lat] for MapLibre / OpenLayers
  defaultZoom?: number     // e.g. 11.5
  zoom?: number            // alias for map camera
  heroImage?: CmsMedia
  lockedCount?: number
}

// =============================================================================
// 2. LOCATION (nitf_locations)
// =============================================================================

export type LocationAccessTier = 'public' | 'field_pass'

export type LocationCategory =
  | 'lean_to'
  | 'double_lean_to'
  | 'enclosed_lean_to'
  | 'lappish_hut'
  | 'cooking_shelter'
  | 'camp_site'
  | 'fire_pit'
  | 'wild_camp'
  | 'trailhead'

export type LocationAmenity =
  | 'timber_shelter'
  | 'stone_hearth'
  | 'potable_water'
  | 'lake_view'
  | 'lake_water'
  | 'tent_pitch'
  | 'large_tent_pitch'
  | 'outhouse'
  | 'parking'
  | 'picnic_table'
  | 'forest_kitchen'

export interface Location {
  id: string
  slug: string
  name: string
  localName?: string
  area: Relation<Area>
  category: LocationCategory
  accessTier?: LocationAccessTier
  latitude: number
  longitude: number
  elevation?: number       // in meters (e.g. 501)
  shelterCapacity?: number // number of people who fit inside the shelter (0 if none)
  tentSpaces?: number      // number of tent pitching spaces available
  hasParking?: boolean     // true when this location has parking and acts as a trailhead
  summary?: string         // brief 2-sentence description for cards/drawers
  amenities: LocationAmenity[]
  /**
   * Self-referencing link to a Location with parking (a trailhead)
   */
  trailhead?: Relation<Location>
  coverImage?: CmsMedia
  heroVideo?: CmsMedia
  hammockApproved?: boolean
  youtubeUrl?: string
  youtubeId?: string

  // Trail geometry connecting trailhead to location (if surveyed)
  trailGeometry?: Array<[number, number]>
  elevationGain?: number
  elevationLoss?: number
  updatedAt?: string

  // Client-populated / Virtual relations:
  dispatches?: Dispatch[]
}

// =============================================================================
// 3. DISPATCH (nitf_dispatches)
// =============================================================================

export interface ContentImageBlock {
  type: 'image'
  url: string
  alt?: string
  caption?: string
  width?: number
  height?: number
  sizes?: CmsMediaSizes
}

export interface ContentLocationUpdateBlock {
  type: 'location_update'
  location: Relation<Location>
  conditionNote: string
  date?: string
}

export interface ContentHtmlBlock {
  type: 'html'
  html: string // trusted markup authored in the CMS, e.g. an embed iframe
}

export type ContentBlock = string | ContentImageBlock | ContentLocationUpdateBlock | ContentHtmlBlock

export interface DispatchGalleryItem {
  id?: string
  image: Relation<CmsMedia> | string
  location?: Relation<Location>
  caption?: string
}

export interface DispatchLocationUpdate {
  id?: string
  location: Relation<Location>
  conditionNote: string
  date?: string
}

export interface Trip {
  id: string
  slug: string
  title: string
  summary?: string
  totalDays: number
  startDate?: string
  endDate?: string
}

export interface Dispatch {
  id: string
  slug: string
  title: string
  publishedAt: string      // ISO Date or human string when article was published
  startDate?: string       // ISO Date of expedition start
  endDate?: string         // ISO Date of expedition end (optional / multi-day)
  status: 'draft' | 'published'
  trip?: Relation<Trip>
  dayNumber?: number
  locations: Relation<Location>[]
  locationUpdates?: DispatchLocationUpdate[]
  loadout?: Relation<Loadout>
  gallery?: DispatchGalleryItem[]
  excerpt?: string         // summary for ledger cards
  weather?: string         // e.g. "4°C • MIST • 1018 HPA"
  heroImage?: CmsMedia | string
  content: string | ContentBlock[] // RichText / paragraphs & inline media
  hasGpxFile?: boolean
  gpxFile?: Relation<CmsMedia>
  trailGeometry?: Array<[number, number]> // [lng, lat] coordinate points traversed
  distanceKm?: number
  elevationGainM?: number
  elevationLossM?: number
  durationHours?: number
  youtubeUrl?: string
  youtubeId?: string
}

// =============================================================================
// 4. GEAR ITEM (nitf_gear_items)
// =============================================================================

export type GearCategory =
  | 'shelter'
  | 'sleep'
  | 'cook'
  | 'water'
  | 'pack'
  | 'apparel'
  | 'navigation_tools'
  | 'electronics'
  | 'hygiene_repair'

export interface GearItemGalleryEntry {
  id?: string
  image: Relation<CmsMedia> | string
  caption?: string
}

export interface GearBuyLink {
  id?: string
  label: string
  url: string
  isAffiliate?: boolean
}

export interface GearType {
  id: string
  name: string
  slug: string
}

export interface GearItem {
  id: string
  slug?: string           // e.g. "hilleberg-akto-1p-tent"
  name: string            // e.g. "Akto 1P"
  brand: string           // e.g. "Hilleberg"
  gearType?: GearType     // e.g. { id, name: "Tent", slug: "tent" }
  category: GearCategory
  weightGrams: number     // single source of truth (e.g. 1700)
  specNote?: string       // e.g. "Kerlon 1200 • 4-Season Solo Tunnel"
  notes?: string          // e.g. "Proven in gale-force winds on exposed crags."
  image?: CmsMedia | string
  gallery?: GearItemGalleryEntry[]
  productUrl?: string
  affiliateUrl?: string
  merchantName?: string
  isAffiliate?: boolean
  buyLinks?: GearBuyLink[]
  reviews?: Relation<GearReview>[] // One item can have several linked reviews
}

export type LoadoutSeason = 'spring' | 'summer' | 'autumn' | 'winter'

export interface GearSetSeasonalItem {
  id?: string
  seasons: LoadoutSeason[]
  item: Relation<GearItem>
  note?: string
}

export interface GearSetExtraItem {
  id?: string
  name: string
  weightGrams?: number
  note?: string
  seasons?: LoadoutSeason[]
}

export interface GearSet {
  id: string
  slug: string
  name: string
  category: GearCategory
  specNote?: string
  description?: string
  image?: CmsMedia | string
  items: Relation<GearItem>[]
  seasonalItems?: GearSetSeasonalItem[]
  extraItems?: GearSetExtraItem[]
}

// =============================================================================
// 5. GEAR REVIEW (nitf_gear_reviews)
// =============================================================================

export type GearReviewTopic =
  | 'durability'
  | 'thermal'
  | 'maintenance'
  | 'philosophy'

export interface GearReview {
  id: string
  slug: string
  title: string
  gearItem: Relation<GearItem>
  topic: GearReviewTopic
  publishedAt: string     // ISO Date or display date
  durationTested: string  // e.g. "48 Backcountry Nights Across 4 Seasons"
  summary: string         // lead overview
  verdict: string         // decisive surveyor callout
  keyTakeaways: string[]  // concise bullet points
  heroImage?: CmsMedia | string
  content: string | ContentBlock[] // full article body / observations
}

// =============================================================================
// 6. LOADOUT (nitf_loadouts)
// =============================================================================

export type LoadoutItemStatus =
  | 'packed'     // carried in rucksack (counts toward base weight)
  | 'essential'  // vital safety/nav gear (counts toward base weight)
  | 'worn'       // clothes/boots worn on body (excluded from base weight)
  | 'consumable' // food/fuel/water (excluded from base weight)

export interface LoadoutItemEntry {
  item: Relation<GearItem>
  status: LoadoutItemStatus
  customNote?: string    // optional trip-specific note
}

export interface LoadoutGearSetEntry {
  gearSet: Relation<GearSet>
  seasonVariant?: LoadoutSeason
  status: LoadoutItemStatus
  customNote?: string
}

export interface Loadout {
  id: string
  slug: string
  title: string          // e.g. "Autumn Taiga & Lake Bivouac"
  season: LoadoutSeason
  tempRange: string      // e.g. "-2°C to 10°C"
  description?: string   // e.g. "Solo gapahuk bivouac, cold mist, peat wetlands"
  heroImage?: CmsMedia | string
  gallery?: Array<{ image: CmsMedia | string; caption?: string }>
  items: LoadoutItemEntry[]
  gearSets?: LoadoutGearSetEntry[]
  dispatches?: Relation<Dispatch>[]
}

// =============================================================================
// 7. FIELD PASS MEMBERSHIP & SESSION
// =============================================================================

export interface FieldPassMember {
  email: string
  status: string
  purchasedAt?: string
}

export interface FieldPassDevCapabilities {
  mockCheckout: boolean
  devOutbox: boolean
}

export interface FieldPassSessionState {
  authenticated: boolean
  member: FieldPassMember | null
  devCapabilities: FieldPassDevCapabilities
}

export interface FieldPassAuthModalContext {
  reason?: string
  areaName?: string
  returnTo?: string
}

export interface FieldPassGateStatus {
  exists: boolean
  locked: boolean
}

export interface NitfLegalSettings {
  operatorName: string
  contactEmail: string
  locationCountry: string
  postalAddress?: string | null
  businessId?: string | null
  lastUpdated?: string | null
  termsMarkdown: string
  privacyMarkdown: string
  refundMarkdown: string
}
