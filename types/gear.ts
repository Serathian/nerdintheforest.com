import type {
  GearBuyLink,
  GearCategory,
  LoadoutSeason
} from './models'

export interface GearInsight {
  id: string
  slug: string
  gearItemId?: string
  gearItemName?: string
  gearCategory?: GearCategory
  gearCategoryLabel?: string
  tag: string
  category: 'DURABILITY' | 'THERMAL' | 'MAINTENANCE' | 'PHILOSOPHY'
  title: string
  date: string
  readTime: string
  image: string
  imageSrcset?: string
  equipmentTested: string
  duration: string
  summary: string
  observations: string[]
  verdict: string
  telemetry: { label: string; value: string }[]
  productUrl?: string
  affiliateUrl?: string
  merchantName?: string
  isAffiliate?: boolean
}

export interface GearItemLoadoutRef {
  id: string
  slug: string
  title: string
  season: string
}

export interface GearItemSetRef {
  id: string
  slug: string
  name: string
}

export interface LoadoutDispatchRef {
  id: string
  slug: string
  title: string
  date?: string
}

export interface GearItemViewFields {
  id: string
  slug?: string
  name: string
  brand?: string
  gearType?: string
  gearTypeSlug?: string
  spec: string
  specNote?: string
  image?: string
  imageSrcset?: string
  gallery?: Array<{ url: string; thumbnailUrl?: string; srcset?: string; caption?: string }>
  status: 'PACKED' | 'ESSENTIAL' | 'READY' | 'WORN' | 'CONSUMABLE' | ''
  weight: string
  weightGrams: number
  note: string
  category: string
  categoryKey?: GearCategory
  insightId?: string
  insightIds?: string[]
  loadouts?: GearItemLoadoutRef[]
  productUrl?: string
  affiliateUrl?: string
  merchantName?: string
  isAffiliate?: boolean
  buyLinks?: GearBuyLink[]
}

export interface GearSetMemberView extends GearItemViewFields {
  isExtraItem?: boolean
  seasons?: LoadoutSeason[]
}

export interface LoadoutCategoryItem extends GearItemViewFields {
  gearSets?: GearItemSetRef[]
  // Gear Set fields (absent or false on standalone items)
  isSet?: boolean
  setId?: string
  setSlug?: string
  members?: GearSetMemberView[]
  totalSetItemsCount?: number
  hasMixedStatus?: boolean
  hasSeasonalItems?: boolean
  activeSeasonVariant?: LoadoutSeason
}

export interface LoadoutCategory {
  name: string
  items: LoadoutCategoryItem[]
}

export interface LoadoutKit {
  id: string
  slug?: string
  season: 'AUTUMN' | 'WINTER' | 'SPRING' | 'SUMMER'
  label: string
  title: string
  subtitle: string
  tempRange: string
  terrain?: string
  heroImage?: string
  cardImage?: string
  heroSrcset?: string
  gallery?: Array<{ url: string; thumbnailUrl?: string; srcset?: string; caption?: string }>
  baseWeightKg: number
  totalItemsCount?: number
  categories: LoadoutCategory[]
  dispatches?: LoadoutDispatchRef[]
}
