import type { ContentBlock } from './models'
export * from './models'

export interface AmenityItem {
  icon: string
  label: string
}

export interface Trailhead {
  name: string
  latitude: number
  longitude: number
  trailGeometry?: Array<[number, number]>
  elevationGain?: number
  elevationLoss?: number
}

export interface LinkedDispatch {
  id: string
  slug: string
  title: string
  date: string
  readTime: string
  excerpt?: string
  weather?: string
  heroImage?: string
  content?: ContentBlock[]
  hasGpxFile?: boolean
  isFieldPass?: boolean
}

export interface LocationConditionUpdate {
  id: string
  dispatchSlug: string
  dispatchTitle: string
  conditionNote: string
  date: string
}

export interface FieldNote {
  id: string
  numberTag: string
  title: string
  localName?: string
  areaId?: string
  area?: string
  description?: string
  timeAgo?: string
  visitedCount?: number
  amenities: AmenityItem[]
  footerFeature?: string
  footerIcon?: string
  metrics?: string
  latitude?: number
  longitude?: number
  elevation?: number
  shelterCapacity?: number
  tentSpaces?: number
  hasParking?: boolean
  hammockApproved?: boolean
  elevationGain?: number
  elevationLoss?: number
  distanceKm?: number
  category?:
    | 'LEAN_TO'
    | 'DOUBLE_LEAN_TO'
    | 'ENCLOSED_LEAN_TO'
    | 'LAPPISH_HUT'
    | 'COOKING_SHELTER'
    | 'CAMP_SITE'
    | 'FIRE_PIT'
    | 'WILD_CAMP'
    | 'TRAILHEAD'
    | string
  accessTier?: 'public' | 'field_pass'
  isFieldPass?: boolean
  slug?: string
  updatedAt?: string
  date?: string
  readTime?: string
  weather?: string
  heroImage?: string
  content?: string[]
  dispatches?: LinkedDispatch[]
  latestConditionUpdate?: LocationConditionUpdate
  trailhead?: Trailhead
}
