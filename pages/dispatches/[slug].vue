<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { buildCmsImageSrcset, calculateLoadoutStats, calculateReadTime, formatDispatchDateRange, extractYouTubeId, selectCmsImageUrl } from '~/utils/formatters'
import HtmlBlock from '~/components/atoms/HtmlBlock.vue'
import CategoryIcon from '~/components/atoms/CategoryIcon.vue'
import { haversineKm, formatDistance, polylineDistanceKm, splitRouteWithRemainder } from '~/utils/geo'
import type { Dispatch, Location, Loadout } from '~/types/models'
import { useFieldPass } from '~/composables/useFieldPass'
import { useNitfCms, captureSsrCookieHeader } from '~/composables/useNitfCms'
import { buildTripNavigation } from '~/utils/tripNavigation'
import DispatchTripNav from '~/components/DispatchTripNav.vue'
import FieldPassGateCard from '~/components/molecules/FieldPassGateCard.vue'
import LoadingSpinner from '~/components/atoms/LoadingSpinner.vue'
import { buildCanonicalUrl } from '~/utils/seo'

const route = useRoute()
const router = useRouter()
const slug = computed(() => String(route.params.slug || ''))
const dispatchSiteUrl =
  (typeof useRuntimeConfig === 'function' ? (useRuntimeConfig().public?.siteUrl as string) : '') ||
  'https://nerdintheforest.com'

// Capture SSR cookie header synchronously before any await (Nuxt 3 loses instance context after await).
// Kept strictly in closure memory — never stored in useState.
const ssrCookieHeader = typeof window === 'undefined' ? (captureSsrCookieHeader() ?? '') : undefined

const { dispatches, locations, loadouts, gearSets, isLoading: isCmsLoading, fetchLocationBySlug, fetchDispatchBySlug, fetchPosts, fetchWaypoints, fetchLoadouts, fetchGearSets } = useNitfCms()
const { hasFieldPass, openAuthModal } = useFieldPass()

async function checkGateStatus(
  targetSlug: string,
  cookieHeader: string | undefined = ssrCookieHeader
): Promise<{ exists: boolean; locked: boolean }> {
  if (!targetSlug) return { exists: false, locked: false }
  try {
    const url = `/api/field-pass/gate-status?type=dispatch&slug=${encodeURIComponent(targetSlug)}`
    const headers: Record<string, string> = {}
    if (typeof window === 'undefined') {
      const cookie = cookieHeader !== undefined ? cookieHeader : captureSsrCookieHeader()
      if (cookie) headers.cookie = cookie
    }
    if (typeof $fetch !== 'undefined') {
      return await $fetch<{ exists: boolean; locked: boolean }>(url, {
        headers: Object.keys(headers).length > 0 ? headers : undefined
      })
    }
    const res = await fetch(url, { headers })
    if (!res.ok) return { exists: false, locked: false }
    return await res.json()
  } catch {
    return { exists: false, locked: false }
  }
}

const { data: asyncDispatchPayload, pending: isDispatchPending, refresh: refreshDispatch } = await useAsyncData(
  `dispatch-article-${slug.value}`,
  async () => {
    await Promise.all([
      fetchPosts(),
      fetchWaypoints(),
      fetchLoadouts(),
      fetchGearSets?.()
    ])
    const found = await fetchDispatchBySlug(slug.value)
    if (found) {
      return { dispatch: found, gateLocked: false }
    }
    const gate = await checkGateStatus(slug.value)
    return { dispatch: null, gateLocked: Boolean(gate.locked) }
  },
  { watch: [slug] }
)

const asyncDispatch = computed<Dispatch | null>({
  get: () => asyncDispatchPayload.value?.dispatch || null,
  set: (val) => {
    asyncDispatchPayload.value = {
      dispatch: val,
      gateLocked: asyncDispatchPayload.value?.gateLocked ?? false
    }
  }
})

const isLoggingOut = ref(false)
const isRefreshingDispatch = ref(false)

const isDispatchLoading = computed(() =>
  Boolean(isDispatchPending?.value || isCmsLoading.value || isRefreshingDispatch.value || isLoggingOut.value)
)

const currentDispatch = computed<Dispatch | null>(() => {
  if (isLoggingOut.value) return null
  return asyncDispatch.value || dispatches.value.find(d => d.slug === slug.value || d.id === slug.value) || null
})

const isGateLocked = computed<boolean>(() => {
  if (currentDispatch.value) return false
  return Boolean(asyncDispatchPayload.value?.gateLocked)
})

watch(hasFieldPass, async (unlocked, prev) => {
  if (unlocked === prev) return
  isRefreshingDispatch.value = true
  try {
    if (unlocked) {
      isLoggingOut.value = false
      await refreshDispatch()
    } else {
      isLoggingOut.value = true
      asyncDispatch.value = null
      dispatches.value = dispatches.value.filter(d => d.slug !== slug.value && d.id !== slug.value)
      await refreshDispatch()
      isLoggingOut.value = false
    }
  } finally {
    isRefreshingDispatch.value = false
  }
})

const linkedLoadout = computed<Loadout | null>(() => {
  const lRef = currentDispatch.value?.loadout
  if (!lRef) return null
  if (typeof lRef === 'object' && lRef !== null) {
    return lRef as Loadout
  }
  const refStr = String(lRef)
  return (
    loadouts.value.find(l => l.slug === refStr || String(l.id) === refStr) ||
    null
  )
})

const linkedLoadoutStats = computed(() => {
  if (!linkedLoadout.value) return null
  return calculateLoadoutStats(linkedLoadout.value, gearSets?.value || [])
})

// Resolve linked locations visited on this outing
const linkedLocations = computed<Location[]>(() => {
  if (!currentDispatch.value || !Array.isArray(currentDispatch.value.locations)) return []
  const result: Location[] = []

  for (const locRef of currentDispatch.value.locations) {
    const locId = typeof locRef === 'object' && locRef !== null ? (locRef.slug || locRef.id) : String(locRef)
    const found = locations.value.find(
      l => l.slug === locId || l.id === locId || (locRef?.cmsId && l.id === locRef.cmsId)
    )
    if (found) {
      result.push(found)
    } else if (typeof locRef === 'object' && locRef !== null && (locRef.name || locRef.title)) {
      result.push({
        id: String(locRef.slug || locRef.id),
        slug: String(locRef.slug || locRef.id),
        name: locRef.name || locRef.title,
        area: locRef.area || 'pirkanmaa',
        category: (locRef.category || 'lean_to').toLowerCase() as any,
        latitude: locRef.latitude ?? 61.4,
        longitude: locRef.longitude ?? 23.9,
        elevation: locRef.elevation,
        accessTier: (locRef as any).accessTier || ((locRef as any).access_tier === 'field_pass' ? 'field_pass' : 'public'),
        summary: locRef.summary || '',
        amenities: []
      })
    }
  }

  return result
})

const isFieldPassDispatch = computed(() => {
  if (linkedLocations.value.some(l => l.accessTier === 'field_pass')) return true
  const rawLocs = currentDispatch.value?.locations
  return Array.isArray(rawLocs)
    ? rawLocs.some(
        (l: any) => typeof l === 'object' && l !== null && (l.accessTier === 'field_pass' || l.access_tier === 'field_pass')
      )
    : false
})

interface DispatchLegItem {
  index: number
  letter: string
  distanceKm: number
  distanceFormatted: string
}

const dispatchRouteSplit = computed(() => {
  const rawGeom: Array<[number, number]> | undefined =
    currentDispatch.value?.trailGeometry || (currentDispatch.value as any)?.trail_geometry
  const hasGpx = Array.isArray(rawGeom) && rawGeom.length >= 2
  const wpCoords = linkedLocations.value.map(l => ({ lng: l.longitude ?? 0, lat: l.latitude ?? 0 }))
  const split = splitRouteWithRemainder(hasGpx ? rawGeom : undefined, wpCoords)
  return { hasGpx, ...split }
})

const dispatchPrefixLeg = computed<DispatchLegItem | null>(() => {
  if (linkedLocations.value.length === 0) return null
  const { hasGpx, prefix } = dispatchRouteSplit.value
  if (!hasGpx || !prefix || prefix.length < 2) return null
  const distKm = polylineDistanceKm(prefix)
  if (distKm < 0.05) return null
  return {
    index: -1,
    letter: 'START',
    distanceKm: distKm,
    distanceFormatted: formatDistance(distKm)
  }
})

const dispatchLegs = computed<DispatchLegItem[]>(() => {
  const list: DispatchLegItem[] = []
  if (linkedLocations.value.length < 2) return list

  const { hasGpx, legs: splitLegs } = dispatchRouteSplit.value

  for (let i = 0; i < linkedLocations.value.length - 1; i++) {
    const from = linkedLocations.value[i]
    const to = linkedLocations.value[i + 1]
    let distKm = 0
    if (hasGpx && splitLegs[i] && splitLegs[i].length >= 2) {
      distKm = polylineDistanceKm(splitLegs[i])
    } else if (from.longitude != null && from.latitude != null && to.longitude != null && to.latitude != null) {
      distKm = haversineKm([from.longitude, from.latitude], [to.longitude, to.latitude])
    }
    list.push({
      index: i,
      letter: String.fromCharCode(65 + i),
      distanceKm: distKm,
      distanceFormatted: formatDistance(distKm)
    })
  }
  return list
})

const dispatchSuffixLeg = computed<DispatchLegItem | null>(() => {
  if (linkedLocations.value.length === 0) return null
  const { hasGpx, suffix } = dispatchRouteSplit.value
  if (!hasGpx || !suffix || suffix.length < 2) return null
  const distKm = polylineDistanceKm(suffix)
  if (distKm < 0.05) return null
  const lastIdx = linkedLocations.value.length - 1
  return {
    index: lastIdx,
    letter: String.fromCharCode(65 + lastIdx),
    distanceKm: distKm,
    distanceFormatted: formatDistance(distKm)
  }
})

const readTime = computed(() => {
  if (!currentDispatch.value) return '3 MIN READ'
  return calculateReadTime(currentDispatch.value.content)
})

const tripNavigation = computed(() => {
  if (!currentDispatch.value) return null
  return buildTripNavigation(currentDispatch.value, dispatches.value)
})

const publishedDateFormatted = computed(() => {
  if (!currentDispatch.value?.publishedAt) return 'RECENT'
  return new Date(currentDispatch.value.publishedAt).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  })
})

const expeditionDateSpanFormatted = computed(() => {
  if (!currentDispatch.value) return ''
  return formatDispatchDateRange(
    currentDispatch.value.startDate,
    currentDispatch.value.endDate,
    currentDispatch.value.publishedAt
  )
})

const resolvedYoutubeId = computed(() => {
  if (!currentDispatch.value) return ''
  return currentDispatch.value.youtubeId || extractYouTubeId(currentDispatch.value.youtubeUrl) || ''
})

const isVideoDispatch = computed(() => {
  return Boolean(resolvedYoutubeId.value || currentDispatch.value?.youtubeUrl)
})

const heroImageUrl = computed(() => {
  if (!currentDispatch.value) return ''
  const selected = selectCmsImageUrl(currentDispatch.value.heroImage, 'hero')
  if (selected) return selected
  if (resolvedYoutubeId.value) {
    return `https://i.ytimg.com/vi/${resolvedYoutubeId.value}/hqdefault.jpg`
  }
  return 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&w=1200&q=80'
})

const heroImageSrcset = computed(() => {
  if (!currentDispatch.value) return undefined
  return buildCmsImageSrcset(currentDispatch.value.heroImage)
})

const shareNotification = ref<string | null>(null)
const activePhotoIndex = ref<number | null>(null)
const activeContentPhoto = ref<{ url: string; caption: string; alt: string } | null>(null)
const dispatchGalleryRef = ref<HTMLElement | null>(null)

interface ActiveLightboxPhoto {
  url: string
  alt: string
  caption: string
  locationName?: string
  index?: number
  total?: number
}

const activeLightboxPhoto = computed<ActiveLightboxPhoto | null>(() => {
  if (activeContentPhoto.value) {
    return {
      url: activeContentPhoto.value.url,
      alt: activeContentPhoto.value.alt || activeContentPhoto.value.caption || currentDispatch.value?.title || 'Field Photo',
      caption: activeContentPhoto.value.caption
    }
  }
  const gallery = currentDispatch.value?.gallery
  if (activePhotoIndex.value === null || !gallery || !gallery[activePhotoIndex.value]) {
    return null
  }
  const item = gallery[activePhotoIndex.value]
  const mediaObj = typeof item.image === 'object' && item.image !== null ? item.image : null
  const caption = (item.caption || mediaObj?.caption || mediaObj?.alt || '').trim()
  const locationName = item.location
    ? (typeof item.location === 'object' ? (item.location as any).name : String(item.location))
    : undefined
  return {
    url: selectCmsImageUrl(item.image, 'full') || '',
    alt: caption || mediaObj?.alt || 'Field Photo',
    caption,
    locationName,
    index: activePhotoIndex.value,
    total: gallery.length
  }
})

function openGalleryLightbox(index: number) {
  activeContentPhoto.value = null
  activePhotoIndex.value = index
}

function openContentLightbox(block: { url: string; caption?: string; alt?: string }) {
  const fullUrl = selectCmsImageUrl(block as any, 'full') || block.url
  if (!fullUrl) return
  activePhotoIndex.value = null
  activeContentPhoto.value = {
    url: fullUrl,
    caption: (block.caption || block.alt || '').trim(),
    alt: (block.alt || block.caption || currentDispatch.value?.title || 'Field Photo').trim()
  }
}

function closeLightbox() {
  activePhotoIndex.value = null
  activeContentPhoto.value = null
}

function handleLightboxKeydown(e: KeyboardEvent) {
  if (!activeLightboxPhoto.value) return
  if (e.key === 'Escape') {
    e.preventDefault()
    closeLightbox()
  } else if (e.key === 'ArrowLeft' && activePhotoIndex.value !== null) {
    e.preventDefault()
    stepLightboxPhoto('prev')
  } else if (e.key === 'ArrowRight' && activePhotoIndex.value !== null) {
    e.preventDefault()
    stepLightboxPhoto('next')
  }
}

onMounted(() => {
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', handleLightboxKeydown)
  }
})

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', handleLightboxKeydown)
  }
})

function scrollDispatchGallery(direction: 'prev' | 'next') {
  const el = dispatchGalleryRef.value
  if (!el) return
  const cardWidth = el.querySelector('.gallery-item')?.clientWidth || 320
  const scrollAmount = (cardWidth + 16) * (direction === 'next' ? 1 : -1)
  el.scrollBy({ left: scrollAmount, behavior: 'smooth' })
}

function stepLightboxPhoto(direction: 'prev' | 'next') {
  const gallery = currentDispatch.value?.gallery
  if (activePhotoIndex.value === null || !gallery || gallery.length === 0) return
  const total = gallery.length
  if (direction === 'next') {
    activePhotoIndex.value = (activePhotoIndex.value + 1) % total
  } else {
    activePhotoIndex.value = (activePhotoIndex.value - 1 + total) % total
  }
}

function copyShareUrl() {
  if (typeof window !== 'undefined') {
    navigator.clipboard.writeText(window.location.href)
    shareNotification.value = 'Dispatch link copied to clipboard'
    setTimeout(() => {
      shareNotification.value = null
    }, 2500)
  }
}

function goToFieldLedger() {
  router.push('/ledger')
}

function openInAtlas() {
  if (currentDispatch.value) {
    const key = currentDispatch.value.slug || currentDispatch.value.id
    router.push(`/atlas/dispatch/${encodeURIComponent(String(key))}`)
  } else {
    router.push('/')
  }
}

// SEO & Structured Data (JSON-LD)
const pageTitle = computed(() => {
  if (!currentDispatch.value) {
    return isGateLocked.value
      ? 'Private Field Dispatch — Field Pass Required | Nerd in the Forest'
      : 'Field Dispatch — Nerd in the Forest'
  }
  return `${currentDispatch.value.title} — Backcountry Field Dispatch | Nerd in the Forest`
})

const pageDescription = computed(() => {
  if (!currentDispatch.value) return 'Nordic backcountry survey notes and field expedition dispatches.'
  return currentDispatch.value.excerpt || 'Backcountry field note written during Nordic wilderness survey.'
})

const safeHeroMetaImage = computed(() => {
  if (!currentDispatch.value) return ''
  return heroImageUrl.value
})

const dispatchCanonicalUrl = computed(() =>
  buildCanonicalUrl(dispatchSiteUrl, `/dispatches/${currentDispatch.value?.slug || slug.value}`)
)

useHead({
  title: pageTitle,
  link: computed(() => [{ rel: 'canonical', href: dispatchCanonicalUrl.value }]),
  meta: computed(() => {
    const baseMeta: Array<Record<string, any>> = [
      { name: 'description', content: pageDescription.value },
      { property: 'og:title', content: pageTitle.value },
      { property: 'og:description', content: pageDescription.value },
      { property: 'og:type', content: 'article' },
      { property: 'og:url', content: dispatchCanonicalUrl.value },
      { property: 'og:site_name', content: 'Nerd in the Forest' },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: pageTitle.value },
      { name: 'twitter:description', content: pageDescription.value }
    ]
    if (safeHeroMetaImage.value) {
      baseMeta.push(
        { property: 'og:image', content: safeHeroMetaImage.value },
        { name: 'twitter:image', content: safeHeroMetaImage.value }
      )
    }
    return baseMeta
  }),
  script: computed(() => {
    if (!currentDispatch.value) return []
    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      'headline': currentDispatch.value.title,
      'description': currentDispatch.value.excerpt || pageDescription.value,
      'image': heroImageUrl.value,
      'datePublished': currentDispatch.value.publishedAt,
      'author': {
        '@type': 'Person',
        'name': 'Jake Reddy'
      },
      'publisher': {
        '@type': 'Organization',
        'name': 'Nerd in the Forest',
        'url': 'https://nerdintheforest.com'
      }
    }
    return [
      {
        type: 'application/ld+json',
        children: JSON.stringify(jsonLd)
      }
    ]
  })
})
</script>

<template>
  <div class="dispatch-page">
    <!-- Top Sticky Surveyor Navigation Bar -->
    <header class="dispatch-nav">
      <div class="nav-container">
        <button
          class="nav-back-btn font-mono"
          type="button"
          @click="goToFieldLedger"
        >
          <span class="material-symbols-outlined text-[16px]">arrow_back</span>
          <span>FIELD LEDGER</span>
        </button>

        <div class="nav-breadcrumbs font-mono">
          <span class="crumb-dim">FIELD LEDGER</span>
          <span class="crumb-sep">/</span>
          <span class="crumb-active">{{ isVideoDispatch ? 'FIELD FILM' : 'DISPATCH' }}</span>
        </div>

        <div class="nav-actions">
          <button
            class="nav-map-btn font-mono"
            type="button"
            title="Explore on Interactive Map"
            @click="openInAtlas"
          >
            <span class="material-symbols-outlined text-[15px]">explore</span>
            <span class="action-text">VIEW ON MAP</span>
          </button>

          <button
            class="nav-share-btn font-mono"
            type="button"
            title="Share Dispatch"
            @click="copyShareUrl"
          >
            <span class="material-symbols-outlined text-[15px]">share</span>
            <span class="action-text">SHARE</span>
          </button>
        </div>
      </div>
    </header>

    <!-- Main Content Stream -->
    <main v-if="currentDispatch" class="dispatch-body">
      <article :class="['dispatch-article', { 'field-pass-edition': isFieldPassDispatch }]">
        <!-- Video Player (when YouTube URL is present) or Hero Image Banner -->
        <div v-if="isVideoDispatch" class="dispatch-video-hero">
          <YouTubeEmbed
            :youtube-id="resolvedYoutubeId || undefined"
            :youtube-url="currentDispatch.youtubeUrl"
            :title="currentDispatch.title"
            :poster-image="heroImageUrl || undefined"
          />
        </div>
        <div v-else-if="heroImageUrl" class="dispatch-hero">
          <img
            :src="heroImageUrl"
            :srcset="heroImageSrcset"
            sizes="100vw"
            :alt="currentDispatch.title"
            class="hero-img"
            decoding="async"
          />
          <div class="hero-overlay" />
          <div v-if="isFieldPassDispatch" class="dispatch-quiet-seal font-mono">
            <span class="material-symbols-outlined text-[13px]" aria-hidden="true">verified</span>
            <span>QUIET EXPEDITION // FIELD PASS</span>
          </div>
        </div>

        <!-- Article Header -->
        <header :class="['article-header', { 'field-pass-header': isFieldPassDispatch }]">
          <div v-if="isFieldPassDispatch" class="field-pass-edition-strip font-mono">
            <span class="material-symbols-outlined text-[14px]" aria-hidden="true">verified</span>
            <span>FIELD PASS EDITION // SUBSCRIBER QUIET ROUTE REPORT</span>
          </div>

          <!-- Article Publication Metadata (Publish Date & Read Time) -->
          <div class="article-meta-bar font-mono">
            <span class="meta-item">
              <span class="material-symbols-outlined meta-icon">calendar_today</span>
              <span>PUBLISHED {{ publishedDateFormatted.toUpperCase() }}</span>
            </span>
            <span class="meta-dot">•</span>
            <span class="meta-item">
              <span class="material-symbols-outlined meta-icon">schedule</span>
              <span>{{ readTime }}</span>
            </span>
          </div>

          <h1 class="article-title font-serif">
            {{ currentDispatch.title }}
          </h1>

          <!-- Dispatch Entry Field Telemetry (Trip Day, Expedition Date Span & Weather) -->
          <div v-if="tripNavigation || expeditionDateSpanFormatted || currentDispatch.weather" class="dispatch-entry-badges font-mono">
            <span
              v-if="tripNavigation"
              class="entry-badge trip-day-badge"
              :title="`${tripNavigation.trip.title} — Day ${tripNavigation.currentDay} of ${tripNavigation.totalDays}`"
            >
              <span class="material-symbols-outlined badge-icon">hiking</span>
              <span>{{ tripNavigation.trip.title.toUpperCase() }} · DAY {{ tripNavigation.currentDay }} OF {{ tripNavigation.totalDays }}</span>
            </span>
            <span v-if="expeditionDateSpanFormatted" class="entry-badge expedition-dates" title="Expedition Date Span">
              <span class="material-symbols-outlined badge-icon">date_range</span>
              <span>EXPEDITION: {{ expeditionDateSpanFormatted }}</span>
            </span>
            <span v-if="currentDispatch.weather" class="entry-badge weather-cond" title="Field Weather Conditions">
              <span class="material-symbols-outlined badge-icon">partly_cloudy_day</span>
              <span>{{ currentDispatch.weather }}</span>
            </span>
          </div>

          <p v-if="currentDispatch.excerpt" class="article-lead font-serif">
            {{ currentDispatch.excerpt }}
          </p>

          <!-- Carried Loadout CTA Card -->
          <NuxtLink
            v-if="linkedLoadout"
            :to="`/gear/${encodeURIComponent(linkedLoadout.slug || linkedLoadout.id)}`"
            class="loadout-cta-card"
            :title="`Inspect ${linkedLoadout.title} loadout in Gear Ledger`"
          >
            <div class="loadout-cta-icon-wrap" aria-hidden="true">
              <span class="material-symbols-outlined">backpack</span>
            </div>
            <div class="loadout-cta-body">
              <span class="loadout-cta-kicker font-mono">
                FIELD LOADOUT // CHECK OUT WHAT GEAR I WAS CARRYING
              </span>
              <span class="loadout-cta-title font-serif">
                {{ linkedLoadout.title }}
              </span>
              <div
                v-if="
                  (linkedLoadoutStats && (Number(linkedLoadoutStats.baseWeightKg) > 0 || linkedLoadoutStats.itemCount > 0)) ||
                  linkedLoadout.season ||
                  linkedLoadout.tempRange
                "
                class="loadout-cta-stats font-mono"
              >
                <span v-if="linkedLoadoutStats && Number(linkedLoadoutStats.baseWeightKg) > 0" class="loadout-stat-pill">
                  <span class="material-symbols-outlined stat-pill-icon" aria-hidden="true">scale</span>
                  <span>{{ linkedLoadoutStats.baseWeightKg }} KG BASE</span>
                </span>
                <span v-if="linkedLoadoutStats && linkedLoadoutStats.itemCount > 0" class="loadout-stat-pill">
                  <span class="material-symbols-outlined stat-pill-icon" aria-hidden="true">inventory_2</span>
                  <span>{{ linkedLoadoutStats.itemCount }} ITEMS</span>
                </span>
                <span v-if="linkedLoadout.season" class="loadout-stat-pill">
                  <span class="material-symbols-outlined stat-pill-icon" aria-hidden="true">eco</span>
                  <span>{{ linkedLoadout.season.toUpperCase() }}</span>
                </span>
                <span v-if="linkedLoadout.tempRange" class="loadout-stat-pill">
                  <span class="material-symbols-outlined stat-pill-icon" aria-hidden="true">thermostat</span>
                  <span>{{ linkedLoadout.tempRange }}</span>
                </span>
              </div>
            </div>
            <span class="loadout-cta-action font-mono">
              <span>VIEW GEAR</span>
              <span class="material-symbols-outlined text-[16px]" aria-hidden="true">arrow_forward</span>
            </span>
          </NuxtLink>

          <!-- GPX Track Coverage & Download (Field Pass Gated) -->
          <div v-if="currentDispatch.hasGpxFile" class="gpx-track-card font-mono">
            <div class="gpx-track-header">
              <div class="gpx-track-title-group">
                <span class="material-symbols-outlined gpx-track-icon" aria-hidden="true">gps_fixed</span>
                <span class="gpx-track-kicker">POINT-BY-POINT GPX COVERAGE</span>
              </div>
              <span v-if="!hasFieldPass" class="gpx-tier-pill">FIELD PASS</span>
            </div>

            <p class="gpx-track-copy font-serif">
              <template v-if="hasFieldPass">
                Point-by-point GPS track recorded for this expedition. Inspect elevation and waypoints on the map or download the .GPX file.
              </template>
              <template v-else>
                Point-by-point GPS track recorded for this expedition. Preview the route on the atlas map, or unlock Field Pass to download the .GPX file.
              </template>
            </p>

            <div class="gpx-action-row">
              <button
                type="button"
                class="gpx-map-btn"
                title="Inspect GPX route on the Atlas Map"
                @click="openInAtlas"
              >
                <span class="material-symbols-outlined text-[15px]" aria-hidden="true">map</span>
                <span>CHECK ON ATLAS MAP</span>
              </button>

              <a
                v-if="hasFieldPass"
                :href="`/api/dispatches/${currentDispatch.slug || currentDispatch.id}/gpx`"
                download
                class="gpx-download-btn"
              >
                <span class="material-symbols-outlined text-[16px]" aria-hidden="true">download</span>
                <span>DOWNLOAD GPX TRACK</span>
              </a>
              <button
                v-else
                type="button"
                class="gpx-locked-btn"
                @click="openAuthModal({ reason: 'gpx_download', returnTo: `/dispatches/${currentDispatch.slug || currentDispatch.id}` })"
              >
                <span class="material-symbols-outlined text-[16px]" aria-hidden="true">lock</span>
                <span>DOWNLOAD .GPX — FIELD PASS</span>
              </button>
            </div>
          </div>

          <!-- Surveyed Locations Visited on this Outing (Dispatch Route Inspection Timeline) -->
          <div v-if="linkedLocations.length > 0" class="visited-locations-panel font-mono">
            <div class="locations-header">
              <div class="locations-title-group">
                <span class="material-symbols-outlined text-[15px] text-secondary">route</span>
                <span class="locations-label">VISITED LOCATIONS</span>
              </div>

              <button
                class="inspect-route-btn font-mono"
                type="button"
                title="Open Dispatch Route Inspection mode on the Atlas Map"
                @click="openInAtlas"
              >
                <span class="material-symbols-outlined text-[13px]">explore</span>
                <span>INSPECT ROUTE</span>
              </button>
            </div>

            <!-- Sequential Timeline Stepper Track (matches MobileDispatchInspectionPeek) -->
            <div class="timeline-stepper-track scrollbar-none">
              <div class="timeline-row">
                <template v-if="dispatchPrefixLeg">
                  <div
                    class="timeline-start-flag font-mono"
                    role="button"
                    tabindex="0"
                    :title="`Trailhead / Start (${dispatchPrefixLeg.distanceFormatted} to first visited location) — Inspect on Atlas Map`"
                    :aria-label="`Trailhead / Start, ${dispatchPrefixLeg.distanceFormatted} to first visited location`"
                    @click="openInAtlas"
                    @keydown.enter.prevent="openInAtlas"
                    @keydown.space.prevent="openInAtlas"
                  >
                    <div class="start-flag-top">
                      <span class="start-flag-badge">
                        <span class="material-symbols-outlined start-flag-icon" aria-hidden="true">flag</span>
                      </span>
                      <span class="start-flag-kicker">START</span>
                    </div>
                    <span class="start-flag-label font-serif">Trailhead / Start</span>
                  </div>

                  <div
                    class="timeline-leg-connector is-prefix font-mono"
                    role="button"
                    tabindex="0"
                    :title="`Inspect Start Leg (${dispatchPrefixLeg.distanceFormatted}) on Atlas Map`"
                    @click="openInAtlas"
                    @keydown.enter.prevent="openInAtlas"
                    @keydown.space.prevent="openInAtlas"
                  >
                    <span class="leg-connector-line" />
                    <span class="leg-dist-pill">
                      <span class="leg-dist-text">{{ dispatchPrefixLeg.distanceFormatted }}</span>
                    </span>
                  </div>
                </template>

                <template v-for="(loc, idx) in linkedLocations" :key="loc.id">
                  <!-- Waypoint Chip -->
                  <NuxtLink
                    :to="`/locations/${loc.slug || loc.id}`"
                    :class="['timeline-step-chip font-mono', { 'is-quiet-stop': loc.accessTier === 'field_pass' }]"
                    :title="`Open ${loc.name} survey dossier`"
                  >
                    <div class="step-chip-top">
                      <div class="step-chip-meta">
                        <span class="step-order-badge">{{ idx + 1 }}</span>
                        <CategoryIcon :category="loc.category" :size="13" class="step-cat-icon" />
                        <span
                          v-if="loc.accessTier === 'field_pass'"
                          class="material-symbols-outlined step-quiet-icon"
                          title="Quiet Field Pass waypoint"
                        >
                          verified
                        </span>
                      </div>
                      <span v-if="loc.elevation" class="step-elev" title="Elevation">
                        <span class="material-symbols-outlined step-elev-icon">terrain</span>
                        <span>{{ loc.elevation }}m</span>
                      </span>
                    </div>

                    <span class="step-title font-serif">
                      {{ loc.name }}
                    </span>
                  </NuxtLink>

                  <!-- Minimal Leg Connector Line between waypoints -->
                  <div
                    v-if="idx < linkedLocations.length - 1 && dispatchLegs[idx]"
                    class="timeline-leg-connector font-mono"
                    role="button"
                    tabindex="0"
                    :title="`Inspect Leg ${dispatchLegs[idx].letter} (${dispatchLegs[idx].distanceFormatted}) on Atlas Map`"
                    @click="openInAtlas"
                    @keydown.enter.prevent="openInAtlas"
                    @keydown.space.prevent="openInAtlas"
                  >
                    <span class="leg-connector-line" />
                    <span class="leg-dist-pill">
                      <span class="leg-dist-text">{{ dispatchLegs[idx].distanceFormatted }}</span>
                    </span>
                  </div>
                </template>

                <div
                  v-if="dispatchSuffixLeg"
                  class="timeline-leg-connector is-suffix font-mono"
                  role="button"
                  tabindex="0"
                  :title="`Inspect Finish Leg (${dispatchSuffixLeg.distanceFormatted}) on Atlas Map`"
                  @click="openInAtlas"
                  @keydown.enter.prevent="openInAtlas"
                  @keydown.space.prevent="openInAtlas"
                >
                  <span class="leg-connector-line" />
                  <span class="leg-dist-pill">
                    <span class="leg-dist-text">{{ dispatchSuffixLeg.distanceFormatted }}</span>
                  </span>
                  <span class="leg-terminal-dot end" />
                </div>
              </div>
            </div>
          </div>

          <div class="article-divider" />
        </header>

        <!-- Rich Narrative Body -->
        <div class="article-content font-serif">
          <template v-if="Array.isArray(currentDispatch.content)">
            <template
              v-for="(block, pIdx) in currentDispatch.content"
              :key="pIdx"
            >
              <figure
                v-if="typeof block === 'object' && block !== null && block.type === 'image'"
                class="content-figure"
              >
                <button
                  type="button"
                  class="content-figure-trigger"
                  :aria-label="`View full-size image: ${block.caption || block.alt || currentDispatch.title}`"
                  @click="openContentLightbox(block)"
                >
                  <img
                    :src="selectCmsImageUrl(block, 'tablet') || block.url"
                    :srcset="buildCmsImageSrcset(block)"
                    sizes="(max-width: 768px) 100vw, 760px"
                    :alt="block.alt || block.caption || currentDispatch.title"
                    :width="block.width"
                    :height="block.height"
                    loading="lazy"
                    decoding="async"
                    class="content-image"
                  >
                  <span class="content-figure-zoom-badge" aria-hidden="true">
                    <span class="material-symbols-outlined text-[18px]">zoom_in</span>
                  </span>
                </button>
                <figcaption
                  v-if="block.caption || block.alt"
                  class="content-figcaption font-mono"
                >
                  {{ block.caption || block.alt }}
                </figcaption>
              </figure>
              <aside
                v-else-if="typeof block === 'object' && block !== null && block.type === 'location_update'"
                class="inline-location-update-card"
                data-testid="inline-location-update"
              >
                <div class="inline-lu-header font-mono">
                  <span class="inline-lu-badge">
                    <span class="material-symbols-outlined inline-lu-icon" aria-hidden="true">fact_check</span>
                    <span>FIELD CONDITION NOTE</span>
                  </span>
                  <span v-if="block.date" class="inline-lu-date">
                    {{ new Date(block.date).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                      timeZone: 'UTC'
                    }) }}
                  </span>
                </div>
                <NuxtLink
                  v-if="typeof block.location === 'object' && block.location !== null && (block.location.slug || block.location.id)"
                  :to="`/locations/${block.location.slug || block.location.id}`"
                  class="inline-lu-location font-mono"
                >
                  <span class="material-symbols-outlined inline-lu-pin" aria-hidden="true">location_on</span>
                  <span>{{ block.location.name || block.location.slug || block.location.id }}</span>
                </NuxtLink>
                <span v-else-if="typeof block.location === 'string' && block.location" class="inline-lu-location font-mono">
                  <span class="material-symbols-outlined inline-lu-pin" aria-hidden="true">location_on</span>
                  <span>{{ block.location }}</span>
                </span>
                <p class="inline-lu-note font-serif">
                  {{ block.conditionNote }}
                </p>
              </aside>
              <HtmlBlock
                v-else-if="typeof block === 'object' && block !== null && block.type === 'html'"
                :html="block.html"
              />
              <p
                v-else-if="typeof block === 'string'"
                class="content-paragraph"
              >
                {{ block }}
              </p>
            </template>
          </template>
          <template v-else-if="typeof currentDispatch.content === 'string'">
            <p class="content-paragraph">{{ currentDispatch.content }}</p>
          </template>
        </div>

        <!-- Trip Gallery & Survey Captures (if available) -->
        <section
          v-if="currentDispatch.gallery && currentDispatch.gallery.length > 0"
          class="dispatch-gallery-section"
        >
          <div class="gallery-title-row font-mono">
            <div class="flex items-center gap-2">
              <span class="material-symbols-outlined text-secondary">photo_camera</span>
              <h2>EXPEDITION FIELD CAPTURES ({{ currentDispatch.gallery.length }})</h2>
            </div>

            <div v-if="currentDispatch.gallery.length > 1" class="gallery-controls">
              <button
                class="gallery-nav-btn"
                type="button"
                aria-label="Scroll photos left"
                @click="scrollDispatchGallery('prev')"
              >
                <span class="material-symbols-outlined text-[16px]">chevron_left</span>
              </button>
              <button
                class="gallery-nav-btn"
                type="button"
                aria-label="Scroll photos right"
                @click="scrollDispatchGallery('next')"
              >
                <span class="material-symbols-outlined text-[16px]">chevron_right</span>
              </button>
            </div>
          </div>

          <div ref="dispatchGalleryRef" class="gallery-track">
            <figure
              v-for="(item, gIdx) in currentDispatch.gallery"
              :key="gIdx"
              class="gallery-item"
              @click="openGalleryLightbox(gIdx)"
            >
              <div class="gallery-img-wrap">
                <img
                  :src="selectCmsImageUrl(item.image, 'card') || ''"
                  :srcset="buildCmsImageSrcset(item.image)"
                  sizes="(max-width: 640px) 80vw, 320px"
                  :alt="item.caption || 'Field Survey Photo'"
                  loading="lazy"
                  decoding="async"
                  class="gallery-img"
                />
                <div class="gallery-overlay">
                  <span class="material-symbols-outlined zoom-icon">zoom_in</span>
                </div>
              </div>
              <figcaption class="gallery-caption font-mono">
                <span class="caption-text">{{ item.caption }}</span>
                <span v-if="item.location" class="caption-loc">
                  📍 {{ typeof item.location === 'object' ? (item.location as any).name : item.location }}
                </span>
              </figcaption>
            </figure>
          </div>
        </section>

        <!-- Multi-Day Expedition Navigation -->
        <DispatchTripNav
          v-if="tripNavigation"
          :navigation="tripNavigation"
        />

        <!-- Bottom Action Direct Banner -->
        <div class="bottom-action-banner font-mono">
          <div class="banner-inner">
            <span class="banner-tag">EXPEDITION COMPLETE</span>
            <h3 class="banner-title font-serif">Track this route in the interactive surveyor atlas</h3>
            <button
              class="banner-btn font-mono"
              type="button"
              @click="openInAtlas"
            >
              <span class="material-symbols-outlined">explore</span>
              <span>LAUNCH ATLAS MAP</span>
            </button>
          </div>
        </div>
      </article>
    </main>

    <!-- Loading State -->
    <div v-else-if="isDispatchLoading" class="not-found-state font-mono">
      <LoadingSpinner size="lg" tone="pine" label="LOADING FIELD DISPATCH..." />
    </div>

    <!-- Gated State (Quiet Location Linked Dispatch) -->
    <main v-else-if="isGateLocked" class="dispatch-body">
      <FieldPassGateCard kind="dispatch" :slug="slug" />
    </main>

    <!-- Not Found State -->
    <div v-else class="not-found-state font-mono">
      <span class="material-symbols-outlined text-[48px] text-secondary">menu_book</span>
      <h1 class="font-serif text-2xl mt-3 text-on-surface">Dispatch Not Found</h1>
      <p class="text-sm text-on-surface-variant max-w-md mt-2">
        The expedition dispatch with slug "{{ slug }}" could not be retrieved from the field archives.
      </p>
      <NuxtLink to="/ledger" class="primary-action-btn font-mono mt-6 inline-flex">
        <span class="material-symbols-outlined text-[16px]">arrow_back</span>
        <span>RETURN TO FIELD LEDGER</span>
      </NuxtLink>
    </div>

    <!-- Toast Notification -->
    <Transition name="fade">
      <div v-if="shareNotification" class="toast-notification font-mono">
        {{ shareNotification }}
      </div>
    </Transition>

    <!-- Photo Lightbox Modal -->
    <Teleport to="body">
      <div
        v-if="activeLightboxPhoto"
        class="lightbox-overlay"
        role="dialog"
        aria-modal="true"
        :aria-label="activeLightboxPhoto.caption || 'Full-size dispatch photo'"
        @click="closeLightbox"
      >
        <button
          class="lightbox-close font-mono"
          type="button"
          aria-label="Close photo"
          @click.stop="closeLightbox"
        >
          <span class="material-symbols-outlined">close</span>
        </button>

        <button
          v-if="activePhotoIndex !== null && currentDispatch?.gallery && currentDispatch.gallery.length > 1"
          class="lightbox-nav-btn prev"
          type="button"
          aria-label="Previous photo"
          @click.stop="stepLightboxPhoto('prev')"
        >
          <span class="material-symbols-outlined">chevron_left</span>
        </button>

        <div class="lightbox-content" @click.stop>
          <img
            :src="activeLightboxPhoto.url"
            :alt="activeLightboxPhoto.alt"
            class="lightbox-image"
            decoding="async"
          />
          <div class="lightbox-caption font-mono">
            <p v-if="activeLightboxPhoto.caption" class="caption-text font-serif">{{ activeLightboxPhoto.caption }}</p>
            <div class="caption-sub-row">
              <span class="caption-sub">{{ activeLightboxPhoto.locationName || currentDispatch?.title }}</span>
              <span v-if="activeLightboxPhoto.total && activeLightboxPhoto.index !== undefined" class="caption-sub">
                {{ activeLightboxPhoto.index + 1 }} / {{ activeLightboxPhoto.total }}
              </span>
            </div>
          </div>
        </div>

        <button
          v-if="activePhotoIndex !== null && currentDispatch?.gallery && currentDispatch.gallery.length > 1"
          class="lightbox-nav-btn next"
          type="button"
          aria-label="Next photo"
          @click.stop="stepLightboxPhoto('next')"
        >
          <span class="material-symbols-outlined">chevron_right</span>
        </button>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.dispatch-page {
  min-height: 100vh;
  background-color: var(--color-surface, #fef9ed);
  color: var(--color-on-surface, #1d1c14);
  padding-bottom: 80px;
}

/* TOP NAV */
.dispatch-nav {
  position: sticky;
  top: 0;
  z-index: 50;
  background-color: rgba(254, 249, 237, 0.95);
  backdrop-filter: blur(8px);
  border-bottom: 1px solid var(--color-outline-variant, #c2c8c2);
}

.nav-container {
  max-width: 800px;
  margin: 0 auto;
  padding: 12px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.nav-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.nav-back-btn,
.nav-map-btn,
.nav-share-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: transparent;
  border: 1px solid var(--color-outline-variant, #c2c8c2);
  border-radius: 4px;
  padding: 6px 12px;
  font-size: 11px;
  font-weight: 500;
  color: var(--color-on-surface, #1d1c14);
  cursor: pointer;
  transition: all 0.2s ease;
}

.nav-back-btn:hover,
.nav-map-btn:hover,
.nav-share-btn:hover {
  background-color: var(--color-surface-container, #f3ede1);
  border-color: var(--color-secondary, #d9531e);
  color: var(--color-secondary, #d9531e);
}

.nav-breadcrumbs {
  font-size: 11px;
  font-weight: 500;
  display: none;
}

@media (min-width: 640px) {
  .nav-breadcrumbs {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
}

.crumb-dim {
  color: var(--color-tertiary, #526056);
}

.crumb-sep {
  color: var(--color-outline-variant, #c2c8c2);
}

.crumb-active {
  color: var(--color-secondary, #d9531e);
  font-weight: 600;
}

/* BODY & HERO */
.dispatch-body {
  max-width: 800px;
  margin: 0 auto;
  padding: 24px 20px;
}

.dispatch-article {
  background-color: var(--color-surface-container-lowest, #ffffff);
  border: 1px solid var(--color-outline-variant, #c2c8c2);
  border-radius: 6px;
  overflow: hidden;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.04);
}

.dispatch-video-hero {
  width: 100%;
  background-color: #1b2e24;
}

.dispatch-video-hero :deep(.yt-frame-wrapper) {
  border: 0;
  border-radius: 0;
}

.dispatch-article.field-pass-edition {
  border-color: rgba(212, 163, 56, 0.72);
  border-top: 4px solid #d4a338;
  box-shadow: 0 12px 34px rgba(140, 102, 20, 0.14);
}

.dispatch-hero {
  position: relative;
  width: 100%;
  height: 320px;
  background-color: #1b2e24;
}

.dispatch-quiet-seal {
  position: absolute;
  top: 16px;
  left: 16px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 11px;
  border-radius: 9999px;
  background-color: rgba(27, 46, 36, 0.92);
  border: 1.5px solid #d4a338;
  color: #f5d27a;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  box-shadow: 0 4px 14px rgba(6, 25, 16, 0.35);
}

@media (min-width: 640px) {
  .dispatch-hero {
    height: 400px;
  }
}

.hero-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.hero-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(27, 46, 36, 0.15) 0%, rgba(27, 46, 36, 0.75) 100%);
}

/* ARTICLE HEADER */
.article-header {
  padding: 28px 24px 12px;
}

.article-header.field-pass-header {
  background: linear-gradient(180deg, rgba(212, 163, 56, 0.11) 0%, transparent 100%);
}

.field-pass-edition-strip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  margin-bottom: 12px;
  border-radius: 4px;
  background-color: #1b2e24;
  border: 1px solid #d4a338;
  color: #f5d27a;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.07em;
}

.timeline-step-chip.is-quiet-stop {
  border-color: rgba(212, 163, 56, 0.72);
  background-color: #fff9eb;
}

.step-quiet-icon {
  font-size: 12px;
  color: #b4831a;
  flex-shrink: 0;
}

@media (min-width: 640px) {
  .article-header {
    padding: 36px 36px 16px;
  }
}

.article-meta-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.04em;
  color: var(--color-tertiary, #526056);
  margin-bottom: 10px;
}

.meta-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.meta-icon {
  font-size: 13px;
  opacity: 0.75;
}

.meta-dot {
  color: var(--color-outline-variant, #c2c8c2);
}

.article-title {
  font-size: 28px;
  line-height: 1.2;
  color: var(--color-on-surface, #1d1c14);
  margin-bottom: 14px;
}

@media (min-width: 640px) {
  .article-title {
    font-size: 38px;
  }
}

.dispatch-entry-badges {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 18px;
}

.entry-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 4px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.05em;
}

.entry-badge.expedition-dates {
  background-color: var(--color-surface-container, #f3ede1);
  border: 1px solid var(--color-outline-variant, #c2c8c2);
  color: var(--color-primary, #1b2e24);
}

.entry-badge.trip-day-badge {
  background-color: var(--color-primary, #1b2e24);
  border: 1px solid var(--color-primary, #1b2e24);
  color: #faf4e8;
}

.entry-badge.trip-day-badge .badge-icon {
  color: #e69d7e;
}

.entry-badge.expedition-dates .badge-icon {
  color: var(--color-secondary, #d9531e);
}

.entry-badge.weather-cond {
  background-color: rgba(217, 83, 30, 0.1);
  border: 1px solid rgba(217, 83, 30, 0.35);
  color: var(--color-secondary, #d9531e);
}

.badge-icon {
  font-size: 14px;
}

.article-lead {
  font-size: 17px;
  line-height: 1.55;
  color: var(--color-on-surface-variant, #424844);
  margin-bottom: 24px;
}

/* LOADOUT CTA CARD */
.loadout-cta-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px 16px;
  margin-bottom: 18px;
  border-radius: 6px;
  background: linear-gradient(135deg, rgba(217, 83, 30, 0.1) 0%, rgba(243, 237, 225, 0.95) 100%);
  border: 1.5px solid rgba(217, 83, 30, 0.45);
  text-decoration: none;
  color: var(--color-on-surface, #1d1c14);
  transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease, background-color 0.16s ease;
}

@media (min-width: 640px) {
  .loadout-cta-card {
    flex-direction: row;
    align-items: center;
    gap: 14px;
    padding: 15px 18px;
  }
}

.loadout-cta-card:hover {
  border-color: var(--color-secondary, #d9531e);
  transform: translateY(-1px);
  box-shadow: 0 6px 18px rgba(217, 83, 30, 0.16);
}

.loadout-cta-card:focus-visible {
  outline: 2px solid var(--color-secondary, #d9531e);
  outline-offset: 2px;
}

.loadout-cta-icon-wrap {
  width: 40px;
  height: 40px;
  border-radius: 6px;
  background-color: var(--color-secondary, #d9531e);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  box-shadow: 0 2px 6px rgba(217, 83, 30, 0.25);
}

.loadout-cta-body {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1 1 auto;
}

.loadout-cta-kicker {
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--color-secondary, #d9531e);
}

.loadout-cta-title {
  font-size: 17px;
  font-weight: 600;
  line-height: 1.25;
  color: var(--color-primary, #1b2e24);
}

.loadout-cta-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 4px;
}

.loadout-stat-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 4px;
  background-color: rgba(255, 255, 255, 0.78);
  border: 1px solid rgba(27, 46, 36, 0.16);
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--color-primary, #1b2e24);
}

.stat-pill-icon {
  font-size: 12px;
  color: var(--color-secondary, #d9531e);
}

.loadout-cta-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 12px;
  border-radius: 5px;
  background-color: var(--color-secondary, #d9531e);
  color: #ffffff;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  white-space: nowrap;
  flex-shrink: 0;
  align-self: flex-start;
  transition: background-color 0.16s ease;
}

@media (min-width: 640px) {
  .loadout-cta-action {
    align-self: center;
  }
}

.loadout-cta-card:hover .loadout-cta-action {
  background-color: #bf4414;
}

/* GPX TRACK COVERAGE & FIELD PASS CARD */
.gpx-track-card {
  background-color: #ffffff;
  border: 1px solid rgba(27, 46, 36, 0.16);
  border-left: 3px solid var(--color-secondary, #d9531e);
  border-radius: 8px;
  padding: 14px 16px;
  margin-bottom: 20px;
  box-shadow: 0 2px 8px rgba(27, 46, 36, 0.05);
}

.gpx-track-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}

.gpx-track-title-group {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--color-primary, #1b2e24);
}

.gpx-track-icon {
  font-size: 16px;
  color: var(--color-secondary, #d9531e);
}

.gpx-track-kicker {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.07em;
}

.gpx-tier-pill {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.08em;
  padding: 2px 7px;
  border-radius: 9999px;
  background-color: rgba(217, 83, 30, 0.14);
  border: 1px solid rgba(217, 83, 30, 0.35);
  color: var(--color-secondary, #d9531e);
}

.gpx-track-copy {
  font-size: 14px;
  line-height: 1.5;
  color: var(--color-on-surface-variant, #424844);
  margin: 0 0 12px;
}

.gpx-action-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.gpx-map-btn,
.gpx-download-btn,
.gpx-locked-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 9px 14px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-decoration: none;
  cursor: pointer;
  transition: all 0.16s ease;
}

.gpx-map-btn {
  background-color: rgba(255, 255, 255, 0.72);
  border: 1px solid var(--color-outline-variant, #c2c8c2);
  color: var(--color-primary, #1b2e24);
}

.gpx-map-btn:hover {
  background-color: #ffffff;
  border-color: var(--color-primary, #1b2e24);
}

.gpx-download-btn {
  background-color: var(--color-primary, #1b2e24);
  border: 1px solid var(--color-primary, #1b2e24);
  color: #faf4e8;
}

.gpx-download-btn:hover {
  background-color: var(--color-secondary, #d9531e);
  border-color: var(--color-secondary, #d9531e);
}

.gpx-locked-btn {
  background-color: rgba(238, 223, 197, 0.85);
  border: 1px dashed rgba(217, 83, 30, 0.6);
  color: var(--color-primary, #1b2e24);
}

.gpx-locked-btn:hover {
  background-color: #ffffff;
  border-color: var(--color-secondary, #d9531e);
  color: var(--color-secondary, #d9531e);
}

/* VISITED LOCATIONS PANEL */
.visited-locations-panel {
  background-color: var(--color-surface-container, #f3ede1);
  border: 1px solid var(--color-outline-variant, #c2c8c2);
  border-radius: 4px;
  padding: 12px;
  margin-bottom: 24px;
}

@media (min-width: 640px) {
  .visited-locations-panel {
    padding: 14px;
  }
}

.locations-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: nowrap;
  gap: 6px;
  margin-bottom: 10px;
}

.locations-title-group {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  flex: 1 1 auto;
}

.locations-label {
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: var(--color-primary, #1b2e24);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.inspect-route-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background-color: rgba(217, 83, 30, 0.12);
  border: 1px solid rgba(217, 83, 30, 0.4);
  color: var(--color-secondary, #d9531e);
  border-radius: 4px;
  padding: 3px 6px;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.02em;
  white-space: nowrap;
  flex-shrink: 0;
  cursor: pointer;
  transition: all 0.15s ease;
}

@media (min-width: 640px) {
  .locations-label {
    font-size: 10px;
    letter-spacing: 0.04em;
  }

  .inspect-route-btn {
    padding: 3px 7px;
    font-size: 9.5px;
    letter-spacing: 0.04em;
  }
}

.inspect-route-btn:hover {
  background-color: var(--color-secondary, #d9531e);
  color: #ffffff;
  border-color: var(--color-secondary, #d9531e);
}

/* TIMELINE STEPPER (matches MobileDispatchInspectionPeek) */
.timeline-stepper-track {
  width: 100%;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  padding: 4px 0 6px;
}

.timeline-row {
  display: flex;
  align-items: center;
  gap: 0;
  min-width: min-content;
}

.timeline-step-chip {
  position: relative;
  background-color: var(--color-surface-container-low, #f8f3e7);
  border: 1px solid var(--color-outline-variant, #c2c8c2);
  border-radius: 6px;
  padding: 5px 8px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  cursor: pointer;
  transition: all 0.16s ease;
  user-select: none;
  box-sizing: border-box;
  width: 132px;
  min-width: 120px;
  max-width: 148px;
  flex-shrink: 0;
  text-decoration: none;
}

.timeline-step-chip:hover {
  background-color: #fef9ed;
  border-color: var(--color-secondary, #d9531e);
  transform: translateY(-1px);
  box-shadow: 0 3px 10px rgba(217, 83, 30, 0.14);
}

.step-chip-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  gap: 4px;
}

.step-chip-meta {
  display: flex;
  align-items: center;
  gap: 4px;
}

.step-order-badge {
  background-color: var(--color-secondary, #d9531e);
  color: #ffffff;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 9px;
  flex-shrink: 0;
}

.step-cat-icon {
  font-size: 13px;
  color: var(--color-primary, #1b2e24);
  flex-shrink: 0;
}

.step-elev {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 9px;
  font-weight: 700;
  color: var(--color-tertiary, #526056);
  flex-shrink: 0;
  background-color: rgba(82, 96, 86, 0.08);
  padding: 1px 4px;
  border-radius: 3px;
  line-height: 1;
}

.step-elev-icon {
  font-size: 11px;
  line-height: 1;
  color: var(--color-secondary, #d9531e);
}

.step-title {
  font-size: 11.5px;
  line-height: 1.25;
  color: var(--color-on-surface, #1d1c14);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  width: 100%;
  text-align: left;
}

.timeline-leg-connector {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  height: 44px;
  padding: 0 5px;
  cursor: pointer;
  user-select: none;
  flex-shrink: 0;
}

.leg-connector-line {
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  transform: translateY(-50%);
  height: 0;
  border-top: 1.5px dashed var(--color-outline-variant, #c2c8c2);
  transition: all 0.16s ease;
}

.timeline-leg-connector:hover .leg-connector-line {
  border-top-color: var(--color-secondary, #d9531e);
}

.leg-dist-pill {
  position: relative;
  z-index: 4;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 5px;
  border-radius: 9999px;
  background-color: var(--color-surface-container-low, #f8f3e7);
  border: 1px solid var(--color-outline-variant, #c2c8c2);
  box-shadow: 0 1px 2px rgba(27, 46, 36, 0.08);
  transition: all 0.16s ease;
}

.timeline-leg-connector:hover .leg-dist-pill {
  background-color: #fef9ed;
  border-color: var(--color-secondary, #d9531e);
  transform: translateY(-1px);
  box-shadow: 0 2px 5px rgba(217, 83, 30, 0.16);
}

.leg-dist-text {
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
  line-height: 1;
  color: var(--color-tertiary, #526056);
  white-space: nowrap;
  transition: color 0.15s ease;
}

.timeline-leg-connector:hover .leg-dist-text {
  color: var(--color-secondary, #d9531e);
}

.timeline-start-flag {
  position: relative;
  background-color: rgba(27, 46, 36, 0.06);
  border: 1px dashed rgba(27, 46, 36, 0.35);
  border-radius: 6px;
  padding: 5px 8px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  cursor: pointer;
  transition: all 0.16s ease;
  user-select: none;
  box-sizing: border-box;
  min-width: 108px;
  max-width: 132px;
  flex-shrink: 0;
}

.timeline-start-flag:hover,
.timeline-start-flag:focus-visible {
  background-color: #fef9ed;
  border-color: var(--color-secondary, #d9531e);
  transform: translateY(-1px);
  box-shadow: 0 3px 10px rgba(217, 83, 30, 0.14);
  outline: none;
}

.start-flag-top {
  display: flex;
  align-items: center;
  gap: 5px;
}

.start-flag-badge {
  background-color: var(--color-primary, #1b2e24);
  color: #faf4e8;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.start-flag-icon {
  font-size: 11px;
  line-height: 1;
}

.start-flag-kicker {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.05em;
  color: var(--color-primary, #1b2e24);
}

.start-flag-label {
  font-size: 11.5px;
  line-height: 1.25;
  color: var(--color-on-surface, #1d1c14);
  white-space: nowrap;
}

.timeline-leg-connector.is-prefix {
  padding-left: 5px;
}

.timeline-leg-connector.is-suffix {
  padding-right: 10px;
}

.leg-terminal-dot {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background-color: var(--color-outline-variant, #c2c8c2);
  border: 1.5px solid var(--color-surface-container-low, #f8f3e7);
  z-index: 4;
  transition: all 0.16s ease;
}

.leg-terminal-dot.start {
  left: 0;
}

.leg-terminal-dot.end {
  right: 0;
}

.timeline-leg-connector:hover .leg-terminal-dot {
  background-color: var(--color-secondary, #d9531e);
  transform: translateY(-50%) scale(1.15);
}

.article-divider {
  width: 100%;
  height: 1px;
  background-color: var(--color-outline-variant, #c2c8c2);
  margin-top: 20px;
}

/* CONTENT BODY */
.article-content {
  padding: 12px 24px 28px;
}

@media (min-width: 640px) {
  .article-content {
    padding: 16px 36px 36px;
  }
}

.content-paragraph {
  font-size: 17px;
  line-height: 1.75;
  color: var(--color-on-surface, #1d1c14);
  margin-bottom: 20px;
}

.content-paragraph:first-of-type::first-letter {
  font-size: 44px;
  line-height: 1;
  float: left;
  margin-right: 8px;
  font-weight: 500;
  color: var(--color-secondary, #d9531e);
}

.content-figure {
  margin: 24px 0;
  border: 1px solid var(--color-outline-variant, #c2c8c2);
  border-radius: 4px;
  overflow: hidden;
  background-color: var(--color-surface-container-low, #f4f1ea);
}

.content-figure-trigger {
  position: relative;
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: zoom-in;
  text-align: left;
}

.content-figure-trigger:focus-visible {
  outline: 2px solid var(--color-secondary, #d9531e);
  outline-offset: -2px;
}

.content-figure-zoom-badge {
  position: absolute;
  right: 12px;
  bottom: 12px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: rgba(27, 46, 36, 0.78);
  color: #fef9ed;
  opacity: 0.75;
  transition: opacity 0.15s ease, transform 0.15s ease;
  pointer-events: none;
}

.content-figure-trigger:hover .content-figure-zoom-badge,
.content-figure-trigger:focus-visible .content-figure-zoom-badge {
  opacity: 1;
  transform: scale(1.06);
}

.content-image {
  display: block;
  width: 100%;
  height: auto;
  max-height: 540px;
  object-fit: cover;
}

.content-figcaption {
  padding: 8px 12px;
  font-size: 11px;
  line-height: 1.45;
  letter-spacing: 0.04em;
  color: var(--color-lichen-slate, #5f6660);
  border-top: 1px solid var(--color-outline-variant, #c2c8c2);
}

/* GALLERY */
.dispatch-gallery-section {
  padding: 0 24px 32px;
}

@media (min-width: 640px) {
  .dispatch-gallery-section {
    padding: 0 36px 36px;
  }
}

.gallery-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border-bottom: 1px solid var(--color-outline-variant, #c2c8c2);
  padding-bottom: 10px;
  margin-bottom: 18px;
}

.gallery-title-row h2 {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--color-primary, #1b2e24);
}

.gallery-controls {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.gallery-nav-btn {
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background-color: var(--color-surface-container-low, #f8f3e7);
  border: 1px solid var(--color-outline-variant, #c2c8c2);
  border-radius: 4px;
  color: var(--color-primary, #1b2e24);
  cursor: pointer;
  transition: all 0.15s ease;
}

.gallery-nav-btn:hover {
  background-color: var(--color-surface-container, #f3ede1);
  border-color: var(--color-secondary, #d9531e);
  color: var(--color-secondary, #d9531e);
}

.gallery-track {
  display: flex;
  gap: 16px;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scroll-snap-type: x mandatory;
  -webkit-overflow-scrolling: touch;
  padding-bottom: 12px;
  scrollbar-width: thin;
  scrollbar-color: var(--color-outline-variant, #c2c8c2) transparent;
}

.gallery-track::-webkit-scrollbar {
  height: 6px;
}

.gallery-track::-webkit-scrollbar-track {
  background: transparent;
}

.gallery-track::-webkit-scrollbar-thumb {
  background-color: var(--color-outline-variant, #c2c8c2);
  border-radius: 999px;
}

.gallery-item {
  flex: 0 0 82%;
  max-width: 340px;
  scroll-snap-align: start;
  display: flex;
  flex-direction: column;
  background-color: var(--color-surface-container, #f3ede1);
  border: 1px solid var(--color-outline-variant, #c2c8c2);
  border-radius: 4px;
  overflow: hidden;
  cursor: pointer;
  margin: 0;
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.gallery-item:hover {
  transform: translateY(-2px);
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.08);
}

@media (min-width: 640px) {
  .gallery-item {
    flex: 0 0 300px;
  }
}

@media (min-width: 1024px) {
  .gallery-item {
    flex: 0 0 320px;
  }
}

.zoom-icon {
  color: #ffffff;
  font-size: 28px;
}

.gallery-img-wrap {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 10;
  overflow: hidden;
  background-color: #1b2e24;
}

.gallery-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.3s ease;
}

.gallery-item:hover .gallery-img {
  transform: scale(1.03);
}

.gallery-overlay {
  position: absolute;
  inset: 0;
  background-color: rgba(27, 46, 36, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  color: #ffffff;
  transition: opacity 0.2s ease;
}

.gallery-item:hover .gallery-overlay {
  opacity: 1;
}

.gallery-caption {
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.caption-text {
  font-size: 12px;
  color: var(--color-on-surface, #1d1c14);
}

.caption-loc {
  font-size: 10px;
  color: var(--color-secondary, #d9531e);
  font-weight: 600;
}

/* BOTTOM ACTION BANNER */
.bottom-action-banner {
  background-color: var(--color-primary, #1b2e24);
  color: #fef9ed;
  padding: 32px 24px;
  text-align: center;
  border-top: 1px solid var(--color-outline-variant, #c2c8c2);
}

.banner-inner {
  max-width: 500px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.banner-tag {
  font-size: 10px;
  letter-spacing: 0.1em;
  color: var(--color-secondary, #d9531e);
  font-weight: 600;
}

.banner-title {
  font-size: 22px;
  color: #ffffff;
  line-height: 1.25;
}

.banner-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background-color: var(--color-secondary, #d9531e);
  color: #ffffff;
  border: none;
  border-radius: 4px;
  padding: 10px 20px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  margin-top: 8px;
  transition: background-color 0.2s ease;
}

.banner-btn:hover {
  background-color: #fef9ed;
  color: #1b2e24;
}

/* NOT FOUND */
.not-found-state {
  max-width: 600px;
  margin: 120px auto;
  text-align: center;
  padding: 40px 20px;
}

.primary-action-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background-color: var(--color-primary, #1b2e24);
  color: #fef9ed;
  padding: 10px 18px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 600;
  text-decoration: none;
}

/* LIGHTBOX */
.lightbox-overlay {
  position: fixed;
  inset: 0;
  z-index: 100;
  background-color: rgba(27, 46, 36, 0.95);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.lightbox-close {
  position: absolute;
  top: 24px;
  right: 24px;
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.3);
  color: #ffffff;
  border-radius: 50%;
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.lightbox-content {
  max-width: 900px;
  max-height: 85vh;
  display: flex;
  flex-direction: column;
}

.lightbox-image {
  max-width: 100%;
  max-height: 70vh;
  object-fit: contain;
  border-radius: 4px;
}

.lightbox-caption {
  margin-top: 12px;
  color: #fef9ed;
}

.lightbox-caption .caption-text {
  margin: 0;
  font-size: 15px;
  line-height: 1.5;
  color: #fef9ed;
}

.caption-sub-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 4px;
}

.caption-sub {
  font-size: 11px;
  opacity: 0.7;
}

.lightbox-nav-btn {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  background: rgba(254, 249, 237, 0.12);
  border: 1px solid rgba(255, 255, 255, 0.3);
  color: #ffffff;
  border-radius: 50%;
  width: 42px;
  height: 42px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.lightbox-nav-btn:hover {
  background: rgba(217, 83, 30, 0.85);
  border-color: #d9531e;
}

.lightbox-nav-btn.prev {
  left: 20px;
}

.lightbox-nav-btn.next {
  right: 20px;
}

/* TOAST */
.toast-notification {
  position: fixed;
  top: 76px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 90;
  background-color: rgba(27, 46, 36, 0.95);
  color: #fef9ed;
  padding: 8px 16px;
  border-radius: 4px;
  font-size: 12px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
  border: 1px solid rgba(217, 83, 30, 0.4);
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.inline-location-update-card {
  margin: 22px 0;
  padding: 14px 18px;
  border-radius: 6px;
  background-color: var(--color-surface-container-low, #f7f0e2);
  border: 1px solid var(--color-card-border, rgba(27, 46, 36, 0.16));
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.inline-lu-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.inline-lu-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--color-secondary, #d9531e);
}

.inline-lu-icon {
  font-size: 13px;
}

.inline-lu-date {
  color: var(--color-tertiary, #526056);
}

.inline-lu-location {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  font-weight: 600;
  color: var(--color-primary, #1b2e24);
  text-decoration: none;
  width: 100%;
  padding-bottom: 6px;
  border-bottom: 1px dashed rgba(27, 46, 36, 0.14);
}

a.inline-lu-location:hover {
  color: var(--color-secondary, #d9531e);
  text-decoration: underline;
}

.inline-lu-pin {
  font-size: 13px;
  color: var(--color-secondary, #d9531e);
}

.inline-lu-note {
  margin: 0;
  font-size: 15px;
  line-height: 1.65;
  color: var(--color-on-surface, #1d1c14);
  background-image: linear-gradient(
    to bottom,
    transparent calc(1.65em - 1px),
    rgba(27, 46, 36, 0.08) 1.65em
  );
  background-size: 100% 1.65em;
}
</style>
