import type {
  GearItem as ModelGearItem,
  GearSet,
  GearReview,
  GearBuyLink,
  Loadout,
  LoadoutGearSetEntry,
  GearCategory,
  GearReviewTopic,
  LoadoutSeason,
  LoadoutItemStatus
} from '../types/models'
import { calculateReadTime, formatWeight, calculateLoadoutStats, doesExtraItemApplyToSeason, getMatchingSeasonalGearEntries } from '../utils/formatters'

// Re-export model types
export type {
  ModelGearItem as GearItem,
  GearSet,
  GearReview,
  Loadout,
  LoadoutGearSetEntry,
  GearCategory,
  GearReviewTopic,
  LoadoutSeason,
  LoadoutItemStatus
}

// =============================================================================
// MASTER GEAR ITEMS CATALOG (nitf_gear_items)
// =============================================================================
export const mockGearItems: ModelGearItem[] = [
  {
    id: 'hilleberg-akto',
    name: 'Akto 1P Tent',
    brand: 'Hilleberg',
    category: 'shelter',
    weightGrams: 1700,
    specNote: 'Kerlon 1200 • 4-Season Solo Tunnel',
    notes: 'Proven in gale-force winds on exposed Nordmarka crags. Bone dry inside.',
    image: 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&w=800&q=80'
  },
  {
    id: 'wm-antelope',
    name: 'Antelope MF Sleeping Bag',
    brand: 'Western Mountaineering',
    category: 'sleep',
    weightGrams: 1105,
    specNote: '850+ Fill Goose Down • -10°C Limit • Microfiber Shell',
    notes: 'Breathable microfiber shell sheds frost and gapahuk timber condensation effortlessly.'
  },
  {
    id: 'tar-xtherm',
    name: 'NeoAir XTherm NXT Sleeping Pad',
    brand: 'Therm-a-Rest',
    category: 'sleep',
    weightGrams: 439,
    specNote: 'R-Value 7.3 • 7.6cm Thickness • WingLock Valve',
    notes: 'Impervious to ground frost when sleeping directly on granite bedrock shelves.'
  },
  {
    id: 'trangia-27',
    name: 'Trangia 27-1 UL Hard Anodized',
    brand: 'Trangia',
    category: 'cook',
    weightGrams: 690,
    specNote: 'Spirit Burner Kit • Simmer Ring • 2x 1.0L Pots',
    notes: 'Dead-reliable in freezing autumn rain using clean denatured bio-ethanol.'
  },
  {
    id: 'katadyn-befree',
    name: 'Katadyn BeFree 1.0L Microfilter',
    brand: 'Katadyn',
    category: 'water',
    weightGrams: 63,
    specNote: '0.1 Micron EZ-Clean Membrane • Collapsible TPU Bladder',
    notes: 'Rapid flow rate from cold glacial tarns and peat-filtered forest springs.'
  },
  {
    id: 'lapland-kuksa',
    name: 'Hand-Carved Lapland Kuksa',
    brand: 'Kuksa Artisan',
    category: 'cook',
    weightGrams: 110,
    specNote: 'Salt-cured Birch Burl • Braided Leather Lanyard • 180ml',
    notes: 'Traditional morning coffee and boiling brook water drinking vessel.'
  },
  {
    id: 'silva-expedition',
    name: 'Silva Expedition S Compass',
    brand: 'Silva',
    category: 'navigation_tools',
    weightGrams: 86,
    specNote: 'Global Needle • Mirror Sight • Clinometer • 1:25k Romer',
    notes: 'Precision magnetic bearing navigation across unmarked forest ridges.'
  },
  {
    id: 'nordmarka-topo',
    name: 'Nordmarka 1:25,000 Topo Map',
    brand: 'Statens Kartverk',
    category: 'navigation_tools',
    weightGrams: 45,
    specNote: 'Tyvek Synthetic Waterproof Sheet • Annotated Waypoints',
    notes: 'Hand-annotated shelter waypoints, freshwater springs, and contour lines.'
  },
  {
    id: 'mora-garberg',
    name: 'Morakniv Garberg High-Carbon',
    brand: 'Morakniv',
    category: 'navigation_tools',
    weightGrams: 272,
    specNote: '3.2mm Swedish Carbon Steel • Full Tang • Multi-Mount',
    notes: 'Batoning firewood, carving tinder, and outdoor camp maintenance.'
  },
  {
    id: 'petzl-actik',
    name: 'Petzl Actik Core Headlamp',
    brand: 'Petzl',
    category: 'electronics',
    weightGrams: 75,
    specNote: '450 Lumens • Red Night Vision LED • USB Rechargeable',
    notes: 'Essential for pitch-black autumn trail navigation and timber camp chores.'
  },
  {
    id: 'lundhags-vandra',
    name: 'Lundhags Vandra High Shell Boots',
    brand: 'Lundhags',
    category: 'apparel',
    weightGrams: 1540,
    specNote: 'Unlined Full-Grain Leather • Certech Cellular Rubber Bottom',
    notes: 'Dries in 3 minutes after bog submersion; paired with dual wool sock system.'
  },
  {
    id: 'fjallraven-singi',
    name: 'Fjällräven Singi 48 Rucksack',
    brand: 'Fjällräven',
    category: 'pack',
    weightGrams: 2100,
    specNote: 'G-1000 HeavyDuty Eco • FSC Certified Birch Wood Frame',
    notes: 'Classic Scandinavian external rucksack hauling capacity.'
  },
  {
    id: 'field-repair-kit',
    name: 'Modular Backcountry Repair Kit',
    brand: 'Surveyor Field',
    category: 'hygiene_repair',
    weightGrams: 85,
    specNote: 'Tenacious Tape • Curved Sailmaker Needle • Kevlar Thread • Snare Wire',
    notes: 'Minimalist failure recovery kit for rucksacks, boots, and shelters.'
  },
  {
    id: 'alpacka-classic',
    name: 'Alpacka Raft Classic Packraft',
    brand: 'Alpacka Raft',
    category: 'pack',
    weightGrams: 2600,
    specNote: 'Urethane-Coated Nylon • Cargo Fly Zipper • Removable Seat',
    notes: 'Unlocks secluded island campsites and uncharted tarn fishing coves.'
  },
  {
    id: 'aquabound-paddle',
    name: 'Aqua-Bound Manta Ray Carbon Paddle',
    brand: 'Aqua-Bound',
    category: 'pack',
    weightGrams: 850,
    specNote: '4-Piece Breakdown • Carbon Shaft • Resilient Blades',
    notes: 'Packs flat against rucksack exterior for trail portages.'
  }
]

// =============================================================================
// GEAR REVIEWS (nitf_gear_reviews)
// =============================================================================
export const mockGearReviews: GearReview[] = [
  {
    id: 'insight-1',
    slug: 'hilleberg-akto-durability',
    title: 'Hilleberg Kerlon 1200: 4 Years of Sub-Arctic Pine & Sleet Abrasion',
    gearItem: mockGearItems.find(i => i.id === 'hilleberg-akto')!,
    topic: 'durability',
    publishedAt: 'OCT 2026 // FIELD LOG',
    durationTested: '48 Backcountry Nights Across 4 Seasons',
    summary: 'An exhaustive assessment of siliconized nylon durability under severe northern exposure, constant sap exposure, and gale-force ridge winds.',
    keyTakeaways: [
      '12 kg tear strength prevents punctures from sharp granite erratics from expanding into catastrophic tears.',
      '100% silicone coating (3 layers per side) retains hydrophobic water beading with zero fluorocarbon DWR breakdown.',
      'Unlike polyurethane (PU) coated fabrics, Kerlon has shown zero sticky hydrolysis or seam tape delamination after repeated damp storage.',
      'Resinous Scots pine sap spots were safely cleaned using pure isopropanol without degrading fabric elasticity.'
    ],
    verdict: 'MECHANICAL INTEGRITY 100% // ZERO SEAM LEAKAGE OR TENSILE DEGRADATION AFTER 4 YEARS OF HARD FIELD USE.',
    heroImage: 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&w=800&q=80',
    content: 'Longform field review of the Hilleberg Akto under Arctic conditions.'
  },
  {
    id: 'insight-2',
    slug: 'trangia-subzero-physics',
    title: 'Vapor Pressure Physics: Why Trangia Bio-Ethanol Defeats Canister Gas Below -5°C',
    gearItem: mockGearItems.find(i => i.id === 'trangia-27')!,
    topic: 'thermal',
    publishedAt: 'SEP 2026 // LAB & FIELD',
    durationTested: 'Sub-Zero Tests from -3°C down to -22°C',
    summary: 'Analyzing boiling telemetry and vaporization thermodynamics in freezing environments.',
    keyTakeaways: [
      'Isobutane/propane canisters suffer severe pressure collapse when the canister wall temperature drops below the fuel boiling point.',
      'Denatured bio-ethanol burns by passive liquid wicking; pairing with a Trangia winter preheat pad maintains steady boil times even at -20°C.',
      'Zero moving valves, O-rings, or pressurized hose junctions to freeze, crack, or leak in sub-zero frost.',
      'Fuel availability is universal across rural Scandinavian grocery stores and timber outposts as "Rødsprit".'
    ],
    verdict: 'LIQUID SPIRIT FUELS RETAIN 100% OPERATIONAL RELIABILITY WHERE GAS CANISTERS SUFFER SYSTEMIC PRESSURE COLLAPSE.',
    heroImage: 'https://images.unsplash.com/photo-1504280390367-361c6d9f38f4?auto=format&fit=crop&w=800&q=80',
    content: 'Full review of Trangia spirit stove efficiency in deep frost.'
  },
  {
    id: 'insight-3',
    slug: 'lundhags-shell-boots',
    title: 'The Lundhags Shell Boot System vs Gore-Tex in Norwegian Sphagnum Bogs',
    gearItem: mockGearItems.find(i => i.id === 'lundhags-vandra')!,
    topic: 'philosophy',
    publishedAt: 'AUG 2026 // TAIGA SURVEY',
    durationTested: '350+ Kilometers Across Wetland Taiga',
    summary: 'Why unlined leather shell boots with dual merino wool liners outperform membrane-lined footwear in boreal wetlands.',
    keyTakeaways: [
      'Gore-Tex membrane hiking boots inevitably flood over the ankle collar in deep bog defiles and take 72+ hours to dry in damp cold air.',
      'Unlined shell boots possess zero foam insulation to hold water; simply wring out the wool socks, wipe the cellular rubber base with a bandanna, and put on dry spare socks to be 100% dry in 3 minutes.',
      'Certech cellular rubber footbed provides complete barrier against peat acids, standing mire, and sharp dwarf birch roots.',
      'Full leather upper breathes freely through high collar without moisture trap buildup.'
    ],
    verdict: 'MEMBRANES RETAIN MOISTURE INTERNALLY IN DENSE BOGS. A MODULAR UNLINED SHELL BOOT DRIES INSTANTLY AT THE GAPAHUK.',
    heroImage: 'https://images.unsplash.com/photo-1473448912268-2022ce9509d8?auto=format&fit=crop&w=800&q=80',
    content: 'Full comparison of unlined shell boots vs waterproof membranes.'
  },
  {
    id: 'insight-4',
    slug: 'neoair-xtherm-thermal',
    title: 'Sub-Arctic Sleep Conduction: Why Pad R-Value Outranks Sleeping Bag Loft',
    gearItem: mockGearItems.find(i => i.id === 'tar-xtherm')!,
    topic: 'thermal',
    publishedAt: 'JUL 2026 // FIELD LOG',
    durationTested: '18 Frozen Ground Nights (0°C to -15°C)',
    summary: 'Quantitative heat transfer analysis demonstrating that ground conductive cooling accounts for up to 60% of sleep heat loss.',
    keyTakeaways: [
      'Under body weight, sleeping bag insulation compresses to ~3mm underneath the sleeper, dropping thermal resistance below R-0.5.',
      'Without an R-6.0+ thermal barrier, core body heat conductively bleeds directly into the heat sink of frozen bedrock or permafrost.',
      'Reflective ThermaCapture triangular core matrix reflects infrared radiant heat back to the body while trapping convective air pockets.',
      'A 7.6cm loft prevents hip bone contact with uneven granite erratics, maintaining continuous insulation.'
    ],
    verdict: 'NEVER UPGRADE A SLEEPING BAG BEFORE SECURING AN R-7.0+ THERMAL PAD BARRIER ON BOREAL ROCK.',
    heroImage: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=800&q=80',
    content: 'Thermal analysis of ground insulation in cold environments.'
  },
  {
    id: 'insight-5',
    slug: 'morakniv-garberg-patina',
    title: 'Carbon Steel in Humid Taiga: The Forced Birch Vinegar Patina Protocol',
    gearItem: mockGearItems.find(i => i.id === 'mora-garberg')!,
    topic: 'maintenance',
    publishedAt: 'JUN 2026 // FORGE & FIELD',
    durationTested: '24 Months Continuous Taiga Field Use',
    summary: 'Chemical surface passivation technique to prevent destructive red rust in high-humidity boreal moss stands.',
    keyTakeaways: [
      'Polished high-carbon steel rusts within 3 hours when exposed to acidic bilberry juices and damp sphagnum moss.',
      'Immersion in heated apple cider vinegar and crushed birch polypore mushroom liquor converts the active iron surface into dark magnetite (Fe3O4 black oxide).',
      'Black oxide patina holds mineral oil film 4x longer than bare ground steel, allowing heavy log splitting with zero flaking.',
      'Scandi-grind edge is maintained on an Arkansas fine oil stone in under 2 minutes.'
    ],
    verdict: 'FORCED MAGNETITE PATINA NEUTRALIZES OXIDATION WHILE MAINTAINING SURGICAL SCANDI-GRIND BARK SHAVING EDGES.',
    heroImage: 'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=800&q=80',
    content: 'Chemical passivation and sharpening protocol for Swedish carbon steel.'
  },
  {
    id: 'insight-6',
    slug: 'field-repair-manifest',
    title: 'The 85-Gram Field Repair Manifest: Equipment Self-Sufficiency',
    gearItem: mockGearItems.find(i => i.id === 'field-repair-kit')!,
    topic: 'maintenance',
    publishedAt: 'MAY 2026 // PACK REVIEW',
    durationTested: 'Deployed on 7 Multi-Day Expeditions',
    summary: 'Minimalist failure recovery kit capable of repairing tents, pulks, ski bindings, and pack harnesses in isolated wilderness sectors.',
    keyTakeaways: [
      '1 meter of Tenacious Tape rolled around a Bic lighter seals torn silnylon, cracked water bladders, and punctured sleeping pads instantly.',
      'A #4 curved sailmaker’s needle + 5m Kevlar thread repairs torn pack suspension webbing under 40kg dynamic load.',
      '1.5m copper snare wire fixes broken snowshoe hinges, stove pot supports, or ski poles when screws shear in extreme cold.',
      'Small tube of Seam Grip + alcohol prep pads handles vulcanized rubber boot repairs overnight beside the hearth.'
    ],
    verdict: 'SELF-RESCUE REQUIRES MECHANICAL HARDWARE, NOT SPARE ELECTRONICS. WEIGHT COST IS NEGLIGIBLE AT 85 GRAMS.',
    heroImage: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=800&q=80',
    content: 'Field equipment repair kit breakdown and instructions.'
  }
]

// =============================================================================
// LOADOUTS (nitf_loadouts - Terrain removed, weights dynamically computed)
// =============================================================================
export const mockLoadouts: Loadout[] = [
  {
    id: 'AUTUMN',
    slug: 'autumn-taiga',
    title: 'Autumn Taiga & Lake Bivouac',
    season: 'autumn',
    tempRange: '-2°C to 10°C',
    description: 'Solo gapahuk bivouac, cold mist, peat wetlands, and frost nights',
    items: [
      { item: mockGearItems.find(i => i.id === 'hilleberg-akto')!, status: 'packed' },
      { item: mockGearItems.find(i => i.id === 'wm-antelope')!, status: 'packed' },
      { item: mockGearItems.find(i => i.id === 'tar-xtherm')!, status: 'packed' },
      { item: mockGearItems.find(i => i.id === 'trangia-27')!, status: 'packed' },
      { item: mockGearItems.find(i => i.id === 'katadyn-befree')!, status: 'packed' },
      { item: mockGearItems.find(i => i.id === 'lapland-kuksa')!, status: 'packed' },
      { item: mockGearItems.find(i => i.id === 'silva-expedition')!, status: 'essential' },
      { item: mockGearItems.find(i => i.id === 'nordmarka-topo')!, status: 'essential' },
      { item: mockGearItems.find(i => i.id === 'mora-garberg')!, status: 'essential' },
      { item: mockGearItems.find(i => i.id === 'petzl-actik')!, status: 'essential' },
      { item: mockGearItems.find(i => i.id === 'lundhags-vandra')!, status: 'worn' },
      { item: mockGearItems.find(i => i.id === 'fjallraven-singi')!, status: 'packed' },
      { item: mockGearItems.find(i => i.id === 'field-repair-kit')!, status: 'essential' }
    ]
  },
  {
    id: 'WINTER',
    slug: 'winter-subzero',
    title: 'Sub-Zero Ski & Pulk Expedition',
    season: 'winter',
    tempRange: '-22°C to -4°C',
    description: 'Frozen lakes, ski traverse, gapahuk fires, and heavy frost line',
    items: [
      { item: mockGearItems.find(i => i.id === 'hilleberg-akto')!, status: 'packed' },
      { item: mockGearItems.find(i => i.id === 'wm-antelope')!, status: 'packed' },
      { item: mockGearItems.find(i => i.id === 'tar-xtherm')!, status: 'packed' },
      { item: mockGearItems.find(i => i.id === 'trangia-27')!, status: 'packed' },
      { item: mockGearItems.find(i => i.id === 'silva-expedition')!, status: 'essential' },
      { item: mockGearItems.find(i => i.id === 'mora-garberg')!, status: 'essential' },
      { item: mockGearItems.find(i => i.id === 'field-repair-kit')!, status: 'essential' }
    ]
  },
  {
    id: 'SPRING',
    slug: 'spring-thaw',
    title: 'Spring Thaw & Fastpacking Traverse',
    season: 'spring',
    tempRange: '1°C to 14°C',
    description: 'Snowmelt tarns, rushing brooks, granite ridges, and early daylight',
    items: [
      { item: mockGearItems.find(i => i.id === 'hilleberg-akto')!, status: 'packed' },
      { item: mockGearItems.find(i => i.id === 'tar-xtherm')!, status: 'packed' },
      { item: mockGearItems.find(i => i.id === 'katadyn-befree')!, status: 'packed' },
      { item: mockGearItems.find(i => i.id === 'silva-expedition')!, status: 'essential' },
      { item: mockGearItems.find(i => i.id === 'field-repair-kit')!, status: 'essential' }
    ]
  },
  {
    id: 'SUMMER',
    slug: 'summer-packraft',
    title: 'Summer Lake Archipelago & Packraft Loop',
    season: 'summer',
    tempRange: '12°C to 24°C',
    description: 'Midnight sun, calm boreal waterways, swimming coves, and island bivouacs',
    items: [
      { item: mockGearItems.find(i => i.id === 'alpacka-classic')!, status: 'packed' },
      { item: mockGearItems.find(i => i.id === 'aquabound-paddle')!, status: 'packed' },
      { item: mockGearItems.find(i => i.id === 'katadyn-befree')!, status: 'packed' },
      { item: mockGearItems.find(i => i.id === 'lapland-kuksa')!, status: 'packed' },
      { item: mockGearItems.find(i => i.id === 'silva-expedition')!, status: 'essential' }
    ]
  },
  {
    id: 'autumn-packraft-recon',
    slug: 'autumn-packraft-recon',
    title: 'Autumn Lake Traverse & Packraft Kit',
    season: 'autumn',
    tempRange: '0°C to 8°C',
    description: 'Amphibious lake-hopping and pine peninsula bivouacs in late October',
    items: [
      { item: mockGearItems.find(i => i.id === 'hilleberg-akto')!, status: 'packed' },
      { item: mockGearItems.find(i => i.id === 'alpacka-classic')!, status: 'packed' },
      { item: mockGearItems.find(i => i.id === 'aquabound-paddle')!, status: 'packed' },
      { item: mockGearItems.find(i => i.id === 'trangia-27')!, status: 'packed' },
      { item: mockGearItems.find(i => i.id === 'silva-expedition')!, status: 'essential' }
    ]
  }
]

// =============================================================================
// BACKWARDS-COMPATIBILITY ADAPTERS FOR EXISTING COMPONENTS & TESTS
// =============================================================================

export interface GearInsight {
  id: string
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

export interface GearSetMemberView {
  id: string
  slug?: string
  name: string
  brand?: string
  gearType?: string
  gearTypeSlug?: string
  spec: string
  specNote?: string
  image?: string
  gallery?: Array<{ url: string; caption?: string }>
  status: 'PACKED' | 'ESSENTIAL' | 'READY' | 'WORN' | 'CONSUMABLE' | ''
  weight: string
  weightGrams: number
  note: string
  category: string
  categoryKey?: GearCategory
  insightId?: string
  insightIds?: string[]
  loadouts?: GearItemLoadoutRef[]
  isExtraItem?: boolean
  seasons?: LoadoutSeason[]
  productUrl?: string
  affiliateUrl?: string
  merchantName?: string
  isAffiliate?: boolean
  buyLinks?: GearBuyLink[]
}

export interface LoadoutCategoryItem {
  id: string
  slug?: string
  name: string
  brand?: string
  gearType?: string
  gearTypeSlug?: string
  spec: string
  specNote?: string
  image?: string
  gallery?: Array<{ url: string; caption?: string }>
  status: 'PACKED' | 'ESSENTIAL' | 'READY' | 'WORN' | 'CONSUMABLE' | ''
  weight: string
  weightGrams: number
  note: string
  category: string
  categoryKey?: GearCategory
  insightId?: string
  insightIds?: string[]
  loadouts?: GearItemLoadoutRef[]
  gearSets?: GearItemSetRef[]
  productUrl?: string
  affiliateUrl?: string
  merchantName?: string
  isAffiliate?: boolean
  buyLinks?: GearBuyLink[]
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
  baseWeightKg: number
  totalItemsCount?: number
  categories: LoadoutCategory[]
  dispatches?: LoadoutDispatchRef[]
}

export const CATEGORY_NAMES: Record<GearCategory, string> = {
  shelter: 'SHELTER',
  sleep: 'SLEEP',
  cook: 'COOK',
  water: 'WATER',
  pack: 'PACK',
  apparel: 'APPAREL',
  navigation_tools: 'NAVIGATION & TOOLS',
  electronics: 'ELECTRONICS',
  hygiene_repair: 'FIELD REPAIR & HYGIENE'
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

function resolveGearImageUrl(image: ModelGearItem['image'] | GearSet['image']): string | undefined {
  const raw = typeof image === 'string' ? image.trim() : image?.url?.trim()
  if (!raw) return undefined
  if (raw.startsWith('/api/nitf_media/')) {
    return `/api/cms${raw.slice('/api'.length)}`
  }
  return raw
}

function resolveGearGallery(item: ModelGearItem): Array<{ url: string; caption?: string }> | undefined {
  if (!Array.isArray(item.gallery) || item.gallery.length === 0) return undefined
  const entries = item.gallery
    .map(g => {
      const url = resolveGearImageUrl(g.image)
      if (!url) return null
      return { url, ...(g.caption ? { caption: g.caption } : {}) }
    })
    .filter((g): g is { url: string; caption?: string } => g !== null)
  return entries.length > 0 ? entries : undefined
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

function getDeduplicatedSetDefinitionIds(set: GearSet, season?: LoadoutSeason): string[] {
  return getScopedSetMemberEntries(set, season).map(e => e.id)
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

export function getMatchingLoadoutsForItem(
  item: ModelGearItem,
  loadouts: Loadout[] = [],
  gearSets: GearSet[] = []
): GearItemLoadoutRef[] {
  const matches: GearItemLoadoutRef[] = []
  const itemIdStr = String(item.id)
  const itemNameLower = item.name?.toLowerCase()

  loadouts.forEach(loadout => {
    const hasInItems = (loadout.items || []).some(entry => {
      if (!entry || !entry.item) return false
      const entryItem = entry.item as ModelGearItem
      if (entryItem && typeof entryItem === 'object') {
        return String(entryItem.id) === itemIdStr || (!!itemNameLower && entryItem.name?.toLowerCase() === itemNameLower)
      }
      return String(entry.item) === itemIdStr
    })

    const hasInSets = (loadout.gearSets || []).some(setEntry => {
      if (!setEntry || !setEntry.gearSet) return false
      const resolvedSet = resolveGearSetRef(setEntry.gearSet, gearSets)
      if (!resolvedSet) return false
      const effectiveSeason = setEntry.seasonVariant || loadout.season
      return getScopedSetMemberEntries(resolvedSet, effectiveSeason).some(entry => {
        const memberRef = entry.ref
        if (typeof memberRef === 'object') {
          const m = memberRef as ModelGearItem
          return String(m.id) === itemIdStr || (!!itemNameLower && m.name?.toLowerCase() === itemNameLower)
        }
        return String(memberRef) === itemIdStr
      })
    })

    if (hasInItems || hasInSets) {
      matches.push({
        id: loadout.slug || String(loadout.id),
        slug: loadout.slug || String(loadout.id),
        title: loadout.title,
        season: (loadout.season || 'autumn').toUpperCase()
      })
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
    const hasMember = getScopedSetMemberEntries(set).some(entry => {
      const memberRef = entry.ref
      if (typeof memberRef === 'object' && memberRef !== null) {
        const m = memberRef as ModelGearItem
        return String(m.id) === itemIdStr || (!!itemNameLower && m.name?.toLowerCase() === itemNameLower)
      }
      return String(memberRef) === itemIdStr
    })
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
      const matchingReviews = getMatchingReviewsForItem(member, reviews)
      const matchingLoadouts = getMatchingLoadoutsForItem(member, loadouts, gearSets)
      const seasonalMeta = metaByItemId.get(String(member.id))
      const seasonalNote = seasonalMeta?.note
      const combinedNote = seasonalNote
        ? (member.notes ? `${seasonalNote} — ${member.notes}` : seasonalNote)
        : (member.notes || '')
      return {
        id: String(member.id),
        slug: member.slug,
        name: member.name,
        brand: member.brand,
        gearType: member.gearType?.name,
        gearTypeSlug: member.gearType?.slug,
        spec: member.specNote ? `${member.brand} • ${member.specNote}` : `${member.brand} • ${formatWeight(member.weightGrams)}`,
        specNote: member.specNote,
        image: resolveGearImageUrl(member.image),
        gallery: resolveGearGallery(member),
        status: matchingLoadouts.length > 0 ? 'PACKED' : '',
        weight: formatWeight(member.weightGrams),
        weightGrams: member.weightGrams,
        note: combinedNote,
        category: CATEGORY_NAMES[member.category] || 'MISC',
        categoryKey: member.category,
        insightId: matchingReviews[0]?.id,
        insightIds: matchingReviews.map(r => r.id),
        loadouts: matchingLoadouts,
        ...(seasonalMeta?.seasons && seasonalMeta.seasons.length > 0 ? { seasons: seasonalMeta.seasons } : {}),
        ...pickGearLinkFields(member)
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
      image: resolveGearImageUrl(set.image),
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
    const itemId = String(item.id)
    const catName = CATEGORY_NAMES[item.category] || 'MISC'
    const matchingReviews = getMatchingReviewsForItem(item, reviews)
    const matchingLoadouts = getMatchingLoadoutsForItem(item, loadouts, gearSets)
    const matchingGearSets = getMatchingGearSetsForItem(item, gearSets)
    pushToCategory(catName, {
      id: itemId,
      slug: item.slug,
      name: item.name,
      brand: item.brand,
      gearType: item.gearType?.name,
      gearTypeSlug: item.gearType?.slug,
      spec: item.specNote ? `${item.brand} • ${item.specNote}` : `${item.brand} • ${formatWeight(item.weightGrams)}`,
      specNote: item.specNote,
      image: resolveGearImageUrl(item.image),
      gallery: resolveGearGallery(item),
      status: matchingLoadouts.length > 0 ? 'PACKED' : '',
      weight: formatWeight(item.weightGrams),
      weightGrams: item.weightGrams,
      note: item.notes || '',
      category: catName,
      categoryKey: item.category,
      insightId: matchingReviews[0]?.id,
      insightIds: matchingReviews.map(r => r.id),
      loadouts: matchingLoadouts,
      gearSets: matchingGearSets,
      ...pickGearLinkFields(item)
    })
  })

  return Array.from(catMap.entries()).map(([name, catItems]) => ({ name, items: catItems }))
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
  const orderedSets: GearSet[] = []
  const registerSet = (s: GearSet) => {
    const id = String(s.id)
    if (!availableSetsById.has(id)) {
      availableSetsById.set(id, s)
      orderedSets.push(s)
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

  for (const setEntry of loadout.gearSets || []) {
    if (!setEntry || !setEntry.gearSet) continue
    const resolvedSet = resolveGearSetRef(setEntry.gearSet, gearSets)
    if (!resolvedSet) continue
    registerSet(resolvedSet)

    const setId = String(resolvedSet.id)
    const effectiveSeason = setEntry.seasonVariant || loadout.season
    explicitSetStatusById.set(setId, (setEntry.status || 'packed') as LoadoutItemStatus)
    explicitSetSeasonById.set(setId, effectiveSeason)
    for (const scoped of getScopedSetMemberEntries(resolvedSet, effectiveSeason)) {
      if (!scoped.ref || typeof scoped.ref !== 'object') continue
      const item = scoped.ref as ModelGearItem
      const itemId = String(item.id)
      if (!carriedByItemId.has(itemId)) {
        carriedByItemId.set(itemId, {
          item,
          status: (setEntry.status || 'packed') as LoadoutItemStatus,
          customNote: setEntry.customNote || scoped.note,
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
    carriedByItemId.set(itemId, {
      item,
      status: (entry.status || 'packed') as LoadoutItemStatus,
      customNote: entry.customNote !== undefined ? entry.customNote : existing?.customNote,
      explicitSetId: existing?.explicitSetId,
      ...(existing?.seasons ? { seasons: existing.seasons } : {})
    })
  }

  // Precompute set membership metadata for deterministic multi-set resolution (scoped to effective set season)
  const setMeta = orderedSets.map(set => {
    const effectiveSeason = explicitSetSeasonById.get(String(set.id)) || loadout.season
    const defIds = getDeduplicatedSetDefinitionIds(set, effectiveSeason)
    const defIdSet = new Set(defIds)
    let carriedCount = 0
    carriedByItemId.forEach((_, itemId) => {
      if (defIdSet.has(itemId)) carriedCount += 1
    })
    const totalCount = defIds.length
    const completeness = totalCount > 0 ? carriedCount / totalCount : 0
    return {
      set,
      id: String(set.id),
      defIds,
      defIdSet,
      carriedCount,
      completeness
    }
  })

  // Step 2: Assign each carried item to at most one set (or standalone)
  const itemToSetId = new Map<string, string | null>()
  const carriedMembersBySetId = new Map<string, Map<string, CarriedItemEntry>>()

  carriedByItemId.forEach((entry, itemId) => {
    let assignedSetId: string | null = null

    if (entry.explicitSetId && availableSetsById.has(entry.explicitSetId)) {
      assignedSetId = entry.explicitSetId
    } else {
      const candidates = setMeta.filter(m => m.defIdSet.has(itemId))
      if (candidates.length === 1) {
        assignedSetId = candidates[0].id
      } else if (candidates.length > 1) {
        candidates.sort((a, b) => {
          if (b.carriedCount !== a.carriedCount) return b.carriedCount - a.carriedCount
          if (b.completeness !== a.completeness) return b.completeness - a.completeness
          const aKey = (a.set.slug || a.set.name || '').toLowerCase()
          const bKey = (b.set.slug || b.set.name || '').toLowerCase()
          return aKey.localeCompare(bKey)
        })
        assignedSetId = candidates[0].id
      }
    }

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

    const trackedMemberViews: GearSetMemberView[] = []
    defIds.forEach(defId => {
      const mEntry = carriedMap.get(defId)
      if (!mEntry) return
      const mItem = mEntry.item
      const matchingReviews = getMatchingReviewsForItem(mItem, reviews)
      const seasonalInfo = seasonalById.get(defId)
      const seasons = mEntry.seasons || seasonalInfo?.seasons
      trackedMemberViews.push({
        id: String(mItem.id),
        slug: mItem.slug,
        name: mItem.name,
        brand: mItem.brand,
        gearType: mItem.gearType?.name,
        gearTypeSlug: mItem.gearType?.slug,
        spec: mItem.specNote || `${mItem.brand} • ${formatWeight(mItem.weightGrams)}`,
        specNote: mItem.specNote,
        image: resolveGearImageUrl(mItem.image),
        gallery: resolveGearGallery(mItem),
        status: (mEntry.status || 'packed').toUpperCase() as GearSetMemberView['status'],
        weight: formatWeight(mItem.weightGrams),
        weightGrams: mItem.weightGrams,
        note: mEntry.customNote || seasonalInfo?.note || mItem.notes || '',
        category: CATEGORY_NAMES[mItem.category] || 'MISC',
        categoryKey: mItem.category,
        insightId: matchingReviews[0]?.id,
        insightIds: matchingReviews.map(r => r.id),
        ...(seasons && seasons.length > 0 ? { seasons } : {}),
        ...pickGearLinkFields(mItem)
      })
    })

    // Include any carried item explicitly assigned to this set even if not listed in defIds (defensive)
    carriedMap.forEach((mEntry, mId) => {
      if (trackedMemberViews.some(m => m.id === mId)) return
      const mItem = mEntry.item
      const matchingReviews = getMatchingReviewsForItem(mItem, reviews)
      trackedMemberViews.push({
        id: String(mItem.id),
        slug: mItem.slug,
        name: mItem.name,
        brand: mItem.brand,
        gearType: mItem.gearType?.name,
        gearTypeSlug: mItem.gearType?.slug,
        spec: mItem.specNote || `${mItem.brand} • ${formatWeight(mItem.weightGrams)}`,
        specNote: mItem.specNote,
        image: resolveGearImageUrl(mItem.image),
        gallery: resolveGearGallery(mItem),
        status: (mEntry.status || 'packed').toUpperCase() as GearSetMemberView['status'],
        weight: formatWeight(mItem.weightGrams),
        weightGrams: mItem.weightGrams,
        note: mEntry.customNote || mItem.notes || '',
        category: CATEGORY_NAMES[mItem.category] || 'MISC',
        categoryKey: mItem.category,
        insightId: matchingReviews[0]?.id,
        insightIds: matchingReviews.map(r => r.id),
        ...(mEntry.seasons && mEntry.seasons.length > 0 ? { seasons: mEntry.seasons } : {}),
        ...pickGearLinkFields(mItem)
      })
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
      image: resolveGearImageUrl(resolvedSet.image),
      status: setStatus,
      hasMixedStatus,
      weight: formatWeight(carriedWeightGrams),
      weightGrams: carriedWeightGrams,
      note: resolvedSet.description || '',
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
      const matchingReviews = getMatchingReviewsForItem(item, reviews)
      pushToCategory(catName, {
        id: itemId,
        slug: item.slug,
        name: item.name,
        brand: item.brand,
        gearType: item.gearType?.name,
        gearTypeSlug: item.gearType?.slug,
        spec: item.specNote || `${item.brand} • ${formatWeight(item.weightGrams)}`,
        specNote: item.specNote,
        image: resolveGearImageUrl(item.image),
        gallery: resolveGearGallery(item),
        status: (entry.status || 'packed').toUpperCase() as LoadoutCategoryItem['status'],
        weight: formatWeight(item.weightGrams),
        weightGrams: item.weightGrams,
        note: entry.customNote || item.notes || '',
        category: catName,
        categoryKey: item.category,
        insightId: matchingReviews[0]?.id,
        insightIds: matchingReviews.map(r => r.id),
        ...pickGearLinkFields(item)
      })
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

  return {
    id: loadoutSlug,
    slug: loadoutSlug,
    season: seasonUpper,
    label: labels[seasonUpper] || loadout.title,
    title: loadout.title,
    subtitle: loadout.description || '',
    tempRange: loadout.tempRange,
    terrain: loadout.description || 'Nordic Wilderness',
    baseWeightKg: Number(stats.baseWeightKg),
    totalItemsCount: stats.itemCount,
    categories: Array.from(catMap.entries()).map(([name, items]) => ({ name, items })),
    dispatches: Array.from(dispatchesMap.values())
  }
}

export function convertReviewToInsight(r: GearReview): GearInsight {
  const item = (typeof r.gearItem === 'object' && r.gearItem !== null
    ? r.gearItem
    : { id: String(r.gearItem || ''), name: r.title, brand: 'Field Tested', category: 'shelter' as GearCategory, weightGrams: 0 }) as ModelGearItem
  const categoryUpper = (r.topic || 'durability').toUpperCase() as 'DURABILITY' | 'THERMAL' | 'MAINTENANCE' | 'PHILOSOPHY'
  const rawImage = typeof r.heroImage === 'string'
    ? r.heroImage
    : r.heroImage?.url || (typeof item.image === 'string' ? item.image : item.image?.url) || ''
  const image = rawImage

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

// Convert mockLoadouts into LoadoutKit format expected by gear.vue
export const mockLoadoutKits: LoadoutKit[] = mockLoadouts.map(l => convertLoadoutToKit(l, mockGearReviews))

// Convert mockGearReviews into GearInsight format expected by InsightReader.vue
export const mockGearInsights: GearInsight[] = mockGearReviews.map(convertReviewToInsight)
