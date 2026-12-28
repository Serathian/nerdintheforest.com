import type { Location } from '../types/models'
import { getAmenityMeta } from './formatters'

export interface BilingualCategoryLabel {
  en: string
  fi: string
  combined: string
}

export const BILINGUAL_CATEGORY_LABELS: Record<string, BilingualCategoryLabel> = {
  SHELTER: { en: 'Lean-to Shelter', fi: 'Laavu', combined: 'Lean-to Shelter / Laavu' },
  LEAN_TO: { en: 'Lean-to Shelter', fi: 'Laavu', combined: 'Lean-to Shelter / Laavu' },
  DOUBLE_LEAN_TO: { en: 'Double Lean-to Shelter', fi: 'Tuplalaavu', combined: 'Double Lean-to Shelter / Tuplalaavu' },
  ENCLOSED_LEAN_TO: { en: 'Enclosed Lean-to', fi: 'Katos', combined: 'Enclosed Lean-to / Katos' },
  LAPPISH_HUT: { en: 'Lappish Hut', fi: 'Kota', combined: 'Lappish Hut / Kota' },
  COOKING_SHELTER: { en: 'Cooking Shelter', fi: 'Keittokatos', combined: 'Cooking Shelter / Keittokatos' },
  CAMP_SITE: { en: 'Camp Site', fi: 'Leiripaikka', combined: 'Camp Site / Leiripaikka' },
  FIRE_PIT: { en: 'Campfire Site', fi: 'Nuotiopaikka', combined: 'Campfire Site / Nuotiopaikka' },
  CAMPING: { en: 'Wild Camp', fi: 'Telttailualue', combined: 'Wild Camp / Telttailualue' },
  WILD_CAMP: { en: 'Wild Camp', fi: 'Telttailualue', combined: 'Wild Camp / Telttailualue' },
  WATER_SOURCE: { en: 'Spring & Water', fi: 'Lähde', combined: 'Spring & Water / Lähde' },
  VIEWPOINT: { en: 'Scenic Viewpoint', fi: 'Näköalapaikka', combined: 'Scenic Viewpoint / Näköalapaikka' },
  TRAILHEAD: { en: 'Trailhead Parking', fi: 'Pysäköintialue', combined: 'Trailhead Parking / Pysäköintialue' },
  HUT: { en: 'Wilderness Hut', fi: 'Autiotupa', combined: 'Wilderness Hut / Autiotupa' }
}

export function getBilingualCategoryLabel(category?: string): BilingualCategoryLabel {
  const key = (category || '').trim().toUpperCase()
  return (
    BILINGUAL_CATEGORY_LABELS[key] || {
      en: 'Backcountry Waypoint',
      fi: 'Retkeilykohde',
      combined: 'Backcountry Waypoint / Retkeilykohde'
    }
  )
}

export function buildCanonicalUrl(siteUrl: string, path: string): string {
  const cleanOrigin = (siteUrl || 'https://nerdintheforest.com').trim().replace(/\/+$/, '')
  const rawPath = (path || '/').trim()
  const cleanPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`
  return `${cleanOrigin}${cleanPath}`
}

export interface LocationSeoPhoto {
  url: string
  alt?: string
  caption?: string
}

export interface LocationSeoResult {
  title: string
  description: string
  canonicalUrl: string
  keywords: string
  hasDistinctLocalName: boolean
  jsonLd: Record<string, any> | null
}

export function buildLocationSeo(
  location: Location | null | undefined,
  areaName: string,
  photoArchive: LocationSeoPhoto[],
  siteUrl: string,
  isGateLocked: boolean,
  fallbackPath: string = '/locations'
): LocationSeoResult {
  const cleanArea = (areaName || 'Pirkanmaa').trim()

  if (!location) {
    const title = isGateLocked
      ? 'Quiet Location Dossier — Field Pass Required | Nerd in the Forest'
      : 'Survey Waypoint — Nerd in the Forest'
    const description =
      'Tactile Scandinavian topographical survey notes and backcountry waypoint dossier in Pirkanmaa, Finland (retkeily & luonto).'
    return {
      title,
      description,
      canonicalUrl: buildCanonicalUrl(siteUrl, fallbackPath),
      keywords: 'Pirkanmaa, Finland, hiking, retkeily, laavu, nuotiopaikka, Nerd in the Forest',
      hasDistinctLocalName: false,
      jsonLd: null
    }
  }

  const trimmedName = location.name.trim()
  const trimmedLocalName = (location.localName || '').trim()
  const hasDistinctLocalName = Boolean(
    trimmedLocalName && trimmedLocalName.toLowerCase() !== trimmedName.toLowerCase()
  )

  const catLabel = getBilingualCategoryLabel(location.category)
  const canonicalUrl = buildCanonicalUrl(siteUrl, `/locations/${location.slug}`)

  const titleName = hasDistinctLocalName ? `${trimmedName} (${trimmedLocalName})` : trimmedName
  const title = `${titleName} — ${cleanArea} Hiking & ${catLabel.fi} | Nerd in the Forest`

  const elevPhrase = location.elevation != null ? ` at ${location.elevation}m elevation` : ''
  const summaryText =
    (location.summary || '').trim() ||
    'Backcountry surveyed waypoint, amenities, coordinates, and seasonal retkeily field photos.'
  const description = `${titleName} — ${catLabel.combined} in ${cleanArea}, Finland${elevPhrase}. ${summaryText}`

  const keywordParts = [
    trimmedName,
    hasDistinctLocalName ? trimmedLocalName : null,
    cleanArea,
    'Pirkanmaa',
    'Finland',
    'hiking',
    'retkeily',
    catLabel.en,
    catLabel.fi,
    'Nerd in the Forest'
  ].filter((v): v is string => Boolean(v))
  const keywords = Array.from(new Set(keywordParts)).join(', ')

  const jsonLd: Record<string, any> = {
    '@context': 'https://schema.org',
    '@type': 'Place',
    name: trimmedName,
    ...(hasDistinctLocalName ? { alternateName: trimmedLocalName } : {}),
    description: (location.summary || '').trim() || description,
    url: canonicalUrl,
    address: {
      '@type': 'PostalAddress',
      addressRegion: cleanArea,
      addressCountry: 'FI'
    },
    geo: {
      '@type': 'GeoCoordinates',
      latitude: location.latitude,
      longitude: location.longitude,
      ...(location.elevation != null ? { elevation: location.elevation } : {})
    },
    amenityFeature: (location.amenities || []).map((amenity) => ({
      '@type': 'LocationFeatureSpecification',
      name: getAmenityMeta(amenity).label,
      value: true
    })),
    photo: (photoArchive || []).map((photo) => ({
      '@type': 'ImageObject',
      contentUrl: photo.url,
      caption: photo.caption || photo.alt || trimmedName
    }))
  }

  return {
    title,
    description,
    canonicalUrl,
    keywords,
    hasDistinctLocalName,
    jsonLd
  }
}

export function buildSiteWebSiteJsonLd(siteUrl: string): Record<string, any> {
  const url = buildCanonicalUrl(siteUrl, '/')
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Nerd in the Forest',
    url,
    inLanguage: ['en', 'fi'],
    description:
      'Bilingual English and Finnish backcountry atlas, hiking and retkeily field notes, laavu shelters, nuotiopaikat, and trail surveys in Pirkanmaa and Finland.'
  }
}
