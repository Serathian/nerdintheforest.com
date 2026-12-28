<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  buildCmsImageSrcset,
  getLocationVisits,
  getLocationMediaArchive,
  getAmenityMeta,
  formatCoordinates,
  calculateReadTime,
  extractYouTubeId,
  selectCmsImageUrl
} from '~/utils/formatters'
import type { Location, Dispatch } from '~/types/models'
import ElevationProfile from '~/components/atoms/ElevationProfile.vue'
import YouTubeEmbed from '~/components/atoms/YouTubeEmbed.vue'
import FieldPassGateCard from '~/components/molecules/FieldPassGateCard.vue'
import LoadingSpinner from '~/components/atoms/LoadingSpinner.vue'
import { useTrailheadNav } from '~/composables/useTrailheadNav'
import { useNitfCms, captureSsrCookieHeader } from '~/composables/useNitfCms'
import { useFieldPass } from '~/composables/useFieldPass'
import { buildLocationSeo } from '~/utils/seo'
import { getLocationConditionUpdates } from '~/utils/locationUpdates'

const { openTrailheadModal } = useTrailheadNav()
const siteUrl =
  (typeof useRuntimeConfig === 'function' ? (useRuntimeConfig().public?.siteUrl as string) : '') ||
  'https://nerdintheforest.com'

const route = useRoute()
const router = useRouter()
const slug = computed(() => String(route.params.slug || ''))

// Capture SSR cookie header synchronously before any await (Nuxt 3 loses instance context after await).
// Kept strictly in closure memory — never stored in useState.
const ssrCookieHeader = typeof window === 'undefined' ? (captureSsrCookieHeader() ?? '') : undefined

const { locations, dispatches, areas, isLoading: isCmsLoading, fetchWaypoints, fetchPosts, fetchAreas, fetchLocationBySlug } = useNitfCms()
const { hasFieldPass } = useFieldPass()

async function checkGateStatus(
  targetSlug: string,
  cookieHeader: string | undefined = ssrCookieHeader
): Promise<{ exists: boolean; locked: boolean }> {
  if (!targetSlug) return { exists: false, locked: false }
  try {
    const url = `/api/field-pass/gate-status?type=location&slug=${encodeURIComponent(targetSlug)}`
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

const { data: asyncLocationPayload, pending: isLocationPending, refresh: refreshLocation } = await useAsyncData(
  `location-dossier-${slug.value}`,
  async () => {
    await Promise.all([
      fetchAreas(),
      fetchPosts(),
      fetchWaypoints()
    ])
    const found = await fetchLocationBySlug(slug.value)
    if (found) {
      return { location: found, gateLocked: false }
    }
    const gate = await checkGateStatus(slug.value)
    return { location: null, gateLocked: Boolean(gate.locked) }
  },
  { watch: [slug] }
)

const asyncLocation = computed<Location | null>({
  get: () => asyncLocationPayload.value?.location || null,
  set: (val) => {
    asyncLocationPayload.value = {
      location: val,
      gateLocked: asyncLocationPayload.value?.gateLocked ?? false
    }
  }
})

const isLoggingOut = ref(false)
const isRefreshingLocation = ref(false)

const isLocationLoading = computed(() =>
  Boolean(isLocationPending?.value || isCmsLoading.value || isRefreshingLocation.value || isLoggingOut.value)
)

const currentLocation = computed<Location | null>(() => {
  if (isLoggingOut.value) return null
  return asyncLocation.value || locations.value.find(l => l.slug === slug.value || l.id === slug.value) || null
})

const isFieldPassLocation = computed(() => currentLocation.value?.accessTier === 'field_pass')

const isGateLocked = computed<boolean>(() => {
  if (currentLocation.value) return false
  return Boolean(asyncLocationPayload.value?.gateLocked)
})

watch(hasFieldPass, async (unlocked, prev) => {
  if (unlocked === prev) return
  isRefreshingLocation.value = true
  try {
    if (unlocked) {
      isLoggingOut.value = false
      await refreshLocation()
    } else {
      isLoggingOut.value = true
      asyncLocation.value = null
      locations.value = locations.value.filter(l => l.slug !== slug.value && l.id !== slug.value)
      await refreshLocation()
      isLoggingOut.value = false
    }
  } finally {
    isRefreshingLocation.value = false
  }
})

const areaName = computed(() => {
  if (!currentLocation.value) return 'Nordic Wilderness'
  const areaKey = typeof currentLocation.value.area === 'object' && currentLocation.value.area !== null
    ? (currentLocation.value.area.id || currentLocation.value.area.slug)
    : String(currentLocation.value.area || '')
  const found = areas.value.find(a => a.id === areaKey || a.slug === areaKey)
  return found?.name || areaKey || 'Nordic Region'
})

const visitData = computed(() => {
  if (!currentLocation.value) return { isVisited: false, visitCount: 0, dispatches: [] }
  return getLocationVisits(currentLocation.value, dispatches.value)
})

const conditionUpdates = computed(() => {
  if (!currentLocation.value) return []
  return getLocationConditionUpdates(currentLocation.value, dispatches.value)
})

const photoArchive = computed(() => {
  if (!currentLocation.value) return []
  return getLocationMediaArchive(currentLocation.value, dispatches.value)
})

const activePhotoIndex = ref<number | null>(null)
const photoGalleryRef = ref<HTMLElement | null>(null)
const shareNotification = ref<string | null>(null)

function scrollPhotoGallery(direction: 'prev' | 'next') {
  const el = photoGalleryRef.value
  if (!el) return
  const cardWidth = el.querySelector('.photo-card')?.clientWidth || 320
  const scrollAmount = (cardWidth + 16) * (direction === 'next' ? 1 : -1)
  el.scrollBy({ left: scrollAmount, behavior: 'smooth' })
}

function stepLightboxPhoto(direction: 'prev' | 'next') {
  if (activePhotoIndex.value === null || photoArchive.value.length === 0) return
  const total = photoArchive.value.length
  if (direction === 'next') {
    activePhotoIndex.value = (activePhotoIndex.value + 1) % total
  } else {
    activePhotoIndex.value = (activePhotoIndex.value - 1 + total) % total
  }
}

function copyShareUrl() {
  if (typeof window !== 'undefined') {
    navigator.clipboard.writeText(window.location.href)
    shareNotification.value = 'URL copied to clipboard'
    setTimeout(() => {
      shareNotification.value = null
    }, 2500)
  }
}

function handleNavigateTrailhead() {
  const loc = currentLocation.value
  if (!loc) return
  const th = loc.trailhead
  const hasOwnParking = Boolean(loc.hasParking || loc.amenities?.includes('parking') || loc.category === 'trailhead')
  const lat = th && typeof th === 'object' ? th.latitude : (hasOwnParking ? loc.latitude : null)
  const lng = th && typeof th === 'object' ? th.longitude : (hasOwnParking ? loc.longitude : null)
  if (lat == null || lng == null) return

  openTrailheadModal({
    trailheadName: (th && typeof th === 'object' && th.name) ? th.name : `${loc.name || 'Waypoint'} Parking`,
    locationName: loc.name,
    lat,
    lng
  })
}

function goToAtlasMap() {
  router.push('/')
}

function openInAtlasMap() {
  router.push(`/atlas/location/${encodeURIComponent(slug.value)}`)
}

// SEO & Structured Data (JSON-LD)
const locationSeo = computed(() =>
  buildLocationSeo(
    currentLocation.value,
    areaName.value,
    photoArchive.value,
    siteUrl,
    isGateLocked.value,
    `/locations/${slug.value}`
  )
)

const pageTitle = computed(() => locationSeo.value.title)
const pageDescription = computed(() => locationSeo.value.description)

const coverImageUrl = computed(() => {
  if (!currentLocation.value) return ''
  return selectCmsImageUrl(currentLocation.value.coverImage, 'hero') ||
    (photoArchive.value.length > 0 ? photoArchive.value[0].url : 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&w=1200&q=80')
})

const coverImageSrcset = computed(() => {
  if (!currentLocation.value) return undefined
  return buildCmsImageSrcset(currentLocation.value.coverImage)
})

const heroVideoUrl = computed(() => currentLocation.value?.heroVideo?.url || '')

const resolvedYoutubeId = computed(() => {
  if (!currentLocation.value) return ''
  return currentLocation.value.youtubeId || extractYouTubeId(currentLocation.value.youtubeUrl) || ''
})

const hasHeroVideo = computed(() => Boolean(heroVideoUrl.value || resolvedYoutubeId.value))

useHead({
  title: pageTitle,
  link: computed(() => [
    { rel: 'canonical', href: locationSeo.value.canonicalUrl }
  ]),
  meta: computed(() => {
    const baseMeta: Array<Record<string, any>> = [
      { name: 'description', content: pageDescription.value },
      { name: 'keywords', content: locationSeo.value.keywords },
      { property: 'og:title', content: pageTitle.value },
      { property: 'og:description', content: pageDescription.value },
      { property: 'og:type', content: 'place' },
      { property: 'og:url', content: locationSeo.value.canonicalUrl },
      { property: 'og:site_name', content: 'Nerd in the Forest' },
      { property: 'og:locale', content: 'en_US' },
      { property: 'og:locale:alternate', content: 'fi_FI' },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: pageTitle.value },
      { name: 'twitter:description', content: pageDescription.value }
    ]
    if (coverImageUrl.value) {
      baseMeta.push(
        { property: 'og:image', content: coverImageUrl.value },
        { name: 'twitter:image', content: coverImageUrl.value }
      )
    }
    return baseMeta
  }),
  script: computed(() => {
    if (!locationSeo.value.jsonLd) return []
    return [
      {
        type: 'application/ld+json',
        children: JSON.stringify(locationSeo.value.jsonLd)
      }
    ]
  })
})
</script>

<template>
  <div class="location-page">
    <!-- Top Sticky Surveyor Navigation Bar -->
    <header class="location-nav">
      <div class="nav-container">
        <button class="nav-back-btn font-mono" type="button" @click="goToAtlasMap">
          <span class="material-symbols-outlined text-[16px]">arrow_back</span>
          <span>ATLAS MAP</span>
        </button>

        <div class="nav-breadcrumbs font-mono">
          <span class="crumb-dim">EXPEDITION</span>
          <span class="crumb-sep">/</span>
          <span class="crumb-dim">{{ areaName.toUpperCase() }}</span>
          <span class="crumb-sep">/</span>
          <span class="crumb-active">{{ currentLocation?.name || 'SURVEY' }}</span>
        </div>

        <button class="nav-share-btn font-mono" type="button" title="Share Location" @click="copyShareUrl">
          <span class="material-symbols-outlined text-[15px]">share</span>
          <span class="share-text">SHARE</span>
        </button>
      </div>
    </header>

    <!-- Main Content Container -->
    <main v-if="currentLocation" :class="['location-body', { 'field-pass-dossier-body': isFieldPassLocation }]">
      <!-- Hero Topographic Banner -->
      <section :class="['hero-section', { 'field-pass-dossier': isFieldPassLocation }]">
        <div :class="['hero-media-wrapper', { 'has-video': hasHeroVideo }]">
          <video
            v-if="heroVideoUrl"
            :src="heroVideoUrl"
            :poster="coverImageUrl || undefined"
            class="hero-video"
            autoplay
            muted
            loop
            playsinline
            preload="metadata"
            :aria-label="`${currentLocation.name} field video`"
            data-testid="location-hero-video"
          />
          <YouTubeEmbed
            v-else-if="resolvedYoutubeId"
            :youtube-id="resolvedYoutubeId"
            :youtube-url="currentLocation.youtubeUrl"
            :title="currentLocation.name"
            :poster-image="currentLocation.coverImage?.url || undefined"
            :eager="true"
            class="hero-youtube-embed"
            data-testid="location-hero-youtube"
          />
          <template v-else>
            <img
              :src="coverImageUrl"
              :srcset="coverImageSrcset"
              sizes="100vw"
              :alt="currentLocation.name"
              class="hero-image"
              fetchpriority="high"
              decoding="async"
            />
            <div class="hero-overlay" />
          </template>
          <div v-if="isFieldPassLocation" class="quiet-corner-seal font-mono">
            <span class="material-symbols-outlined text-[13px]" aria-hidden="true">verified</span>
            <span>QUIET ACCESS // FIELD PASS</span>
          </div>
        </div>

        <!-- Hero Header Card -->
        <div class="hero-content-card">
          <div class="tag-row font-mono">
            <span v-if="isFieldPassLocation" class="field-pass-edition-tag">
              <span class="material-symbols-outlined text-[13px]" aria-hidden="true">verified</span>
              <span>FIELD PASS // QUIET DOSSIER</span>
            </span>
            <span v-if="currentLocation.hammockApproved" class="hammock-stamp-tag" data-testid="hammock-approved-stamp">
              <span class="material-symbols-outlined text-[13px]" aria-hidden="true">forest</span>
              <span>HAMMOCK APPROVED</span>
            </span>
            <span class="area-tag">
              <span class="material-symbols-outlined text-[13px]">public</span>
              {{ areaName.toUpperCase() }}
            </span>
            <span v-if="currentLocation.elevation" class="elev-tag">
              <span class="material-symbols-outlined text-[13px] text-secondary">terrain</span>
              {{ currentLocation.elevation }}m
            </span>
            <span v-if="visitData.isVisited" class="visit-tag visited">
              <span class="material-symbols-outlined text-[13px]">check_circle</span>
              VISITED {{ visitData.visitCount }}X
            </span>
            <span v-else class="visit-tag unvisited">
              <span class="material-symbols-outlined text-[13px]">radio_button_unchecked</span>
              PENDING FIELD VISIT
            </span>
          </div>

          <h1 class="location-title font-serif">
            {{ currentLocation.name }}
          </h1>
          <p v-if="locationSeo.hasDistinctLocalName" class="location-local-name font-mono" data-testid="location-local-name">
            {{ currentLocation.localName }}
          </p>

          <p class="location-summary font-serif">
            {{ currentLocation.summary || 'Tactile surveyed backcountry waypoint with field amenities and trail access.'
            }}
          </p>

          <!-- Action Bar: View on Map + Navigate to Trailhead -->
          <div class="actions-bar">
            <button class="primary-action-btn font-mono" type="button" @click="openInAtlasMap">
              <span class="material-symbols-outlined text-[16px]">map</span>
              <span>VIEW ON ATLAS MAP</span>
            </button>

            <button v-if="currentLocation.trailhead || currentLocation.hasParking || currentLocation.amenities?.includes('parking') || currentLocation.category === 'trailhead'" class="secondary-action-btn font-mono" type="button"
              @click="handleNavigateTrailhead">
              <span class="material-symbols-outlined text-[16px]">directions</span>
              <span>NAVIGATE TO TRAILHEAD</span>
            </button>
          </div>
        </div>
      </section>

      <!-- Grid: Telemetry Specs & Verified Amenities -->
      <section class="dossier-grid">
        <!-- Verified Amenities & Capacity Panel -->
        <div class="dossier-panel amenities-panel">
          <div class="panel-header font-mono">
            <span class="material-symbols-outlined panel-icon">verified</span>
            <h2>SITE CAPACITY & VERIFIED AMENITIES</h2>
          </div>

          <!-- Bivouac & Shelter Capacity Readout -->
          <div class="capacity-stats-grid font-mono">
            <div class="capacity-stat-box">
              <div class="capacity-icon-wrap">
                <span class="material-symbols-outlined">cabin</span>
              </div>
              <div class="capacity-stat-info">
                <span class="capacity-label">SHELTER CAPACITY</span>
                <span
                  class="capacity-value"
                  :class="{ 'capacity-value--unknown': currentLocation.shelterCapacity == null }"
                  :title="currentLocation.shelterCapacity == null ? 'Unsurveyed — pending field survey' : undefined"
                >
                  {{ currentLocation.shelterCapacity != null
                    ? (currentLocation.shelterCapacity > 0
                      ? `${currentLocation.shelterCapacity} ${currentLocation.shelterCapacity === 1 ? 'PERSON' : 'PEOPLE'}`
                      : 'NO SHELTER')
                    : 'TBD' }}
                </span>
              </div>
            </div>

            <div class="capacity-stat-box">
              <div class="capacity-icon-wrap">
                <span class="material-symbols-outlined">camping</span>
              </div>
              <div class="capacity-stat-info">
                <span class="capacity-label">TENT SPACES</span>
                <span
                  class="capacity-value"
                  :class="{ 'capacity-value--unknown': currentLocation.tentSpaces == null }"
                  :title="currentLocation.tentSpaces == null ? 'Unsurveyed — pending field survey' : undefined"
                >
                  {{ currentLocation.tentSpaces != null
                    ? (currentLocation.tentSpaces > 0
                      ? `${currentLocation.tentSpaces} ${currentLocation.tentSpaces === 1 ? 'TENT' : 'TENTS'}`
                      : 'NONE')
                    : 'TBD' }}
                </span>
              </div>
            </div>
          </div>

          <div v-if="currentLocation.amenities && currentLocation.amenities.length > 0" class="amenities-list">
            <div v-for="(amenity, idx) in currentLocation.amenities" :key="idx" class="amenity-item">
              <div class="amenity-icon-wrapper">
                <span class="material-symbols-outlined">{{ getAmenityMeta(amenity).icon }}</span>
              </div>
              <div class="amenity-details">
                <span class="amenity-name font-mono">{{ getAmenityMeta(amenity).label }}</span>
              </div>
            </div>
          </div>
          <div v-else class="amenities-empty font-mono">
            <span class="material-symbols-outlined">info</span>
            <span>UNVERIFIED AMENITIES — PENDING PHYSICAL FIELD SURVEY</span>
          </div>
        </div>

        <!-- Trailhead Access & Elevation Profile -->
        <div class="dossier-panel access-panel">
          <div class="panel-header font-mono">
            <span class="material-symbols-outlined panel-icon">hiking</span>
            <h2>TRAILHEAD ACCESS & TOPOGRAPHY</h2>
          </div>

          <div v-if="currentLocation.trailhead && typeof currentLocation.trailhead === 'object'"
            class="trailhead-box font-mono" data-testid="trailhead-details-box">
            <div class="th-row">
              <span class="th-label">STARTING TRAILHEAD:</span>
              <span class="th-val">{{ currentLocation.trailhead.name }}</span>
            </div>
            <div class="th-row">
              <span class="th-label">COORDINATES:</span>
              <span class="th-val">{{ formatCoordinates(currentLocation.trailhead.latitude,
                currentLocation.trailhead.longitude) }}</span>
            </div>
            <div v-if="currentLocation.elevationGain" class="th-row">
              <span class="th-label">ASCENT / DESCENT:</span>
              <span class="th-val">+{{ currentLocation.elevationGain }}m / -{{ currentLocation.elevationLoss || 0
              }}m</span>
            </div>
          </div>
          <div
            v-else-if="currentLocation.category === 'trailhead' || currentLocation.hasParking || currentLocation.amenities?.includes('parking')"
            class="trailhead-box font-mono"
            data-testid="trailhead-direct-parking-box"
          >
            <div class="th-row">
              <span class="th-label">STARTING TRAILHEAD:</span>
              <span class="th-val">{{ currentLocation.name }}</span>
            </div>
            <div class="th-row">
              <span class="th-label">COORDINATES:</span>
              <span class="th-val">{{ formatCoordinates(currentLocation.latitude, currentLocation.longitude) }}</span>
            </div>
            <div class="th-row">
              <span class="th-label">ACCESS TYPE:</span>
              <span class="th-val">DIRECT TRAILHEAD PARKING</span>
            </div>
          </div>
          <div v-else class="trailhead-hint font-mono" data-testid="trailhead-empty-hint">
            <span class="material-symbols-outlined">info</span>
            <span>NO LINKED TRAILHEAD — REMOTE BACKCOUNTRY ACCESS OR PENDING FIELD SURVEY</span>
          </div>

          <!-- Topographic Elevation Profile Graph -->
          <div
            v-if="currentLocation.trailhead && typeof currentLocation.trailhead === 'object' && currentLocation.elevationGain"
            class="elevation-profile-container">
            <ElevationProfile
              :start-elevation="currentLocation.trailhead.elevationGain ? (currentLocation.elevation || 300) - currentLocation.elevationGain : 240"
              :destination-elevation="currentLocation.elevation || 340"
              :elevation-gain="currentLocation.elevationGain || 0" :elevation-loss="currentLocation.elevationLoss || 0"
              :distance-km="2.0" :trailhead-name="currentLocation.trailhead.name"
              :destination-name="currentLocation.name" />
          </div>
        </div>
      </section>

      <!-- Field Condition Updates (Chronological feed from linked published dispatches) -->
      <section
        v-if="conditionUpdates.length > 0"
        class="condition-updates-section"
        data-testid="location-condition-updates"
      >
        <div class="section-title-row font-mono">
          <div class="flex items-center gap-2">
            <span class="material-symbols-outlined text-secondary">fact_check</span>
            <h2>FIELD CONDITION UPDATES ({{ conditionUpdates.length }})</h2>
          </div>
        </div>

        <ol class="condition-updates-list">
          <li v-for="update in conditionUpdates" :key="update.id" class="condition-update-card">
            <div class="condition-update-meta font-mono">
              <span class="condition-update-date">
                {{ update.date ? new Date(update.date).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                  timeZone: 'UTC'
                }) : 'RECENT SURVEY' }}
              </span>
              <NuxtLink :to="`/dispatches/${update.dispatchSlug}`" class="condition-update-dispatch">
                <span class="dispatch-link-label">{{ update.dispatchTitle }}</span>
                <span class="material-symbols-outlined dispatch-link-arrow text-[13px]" aria-hidden="true">arrow_forward</span>
              </NuxtLink>
            </div>
            <p class="condition-update-note font-serif">
              {{ update.conditionNote }}
            </p>
          </li>
        </ol>
      </section>

      <!-- Living Photo Archive (Seasonal Photographic Record) -->
      <section class="photo-archive-section">
        <div class="section-title-row font-mono">
          <div class="flex items-center gap-2">
            <span class="material-symbols-outlined text-secondary">photo_camera</span>
            <h2>SURVEY PHOTO ARCHIVE ({{ photoArchive.length }})</h2>
          </div>

          <div v-if="photoArchive.length > 1" class="gallery-controls">
            <button
              class="gallery-nav-btn"
              type="button"
              aria-label="Scroll photos left"
              @click="scrollPhotoGallery('prev')"
            >
              <span class="material-symbols-outlined text-[16px]">chevron_left</span>
            </button>
            <button
              class="gallery-nav-btn"
              type="button"
              aria-label="Scroll photos right"
              @click="scrollPhotoGallery('next')"
            >
              <span class="material-symbols-outlined text-[16px]">chevron_right</span>
            </button>
          </div>
        </div>

        <div v-if="photoArchive.length > 0" ref="photoGalleryRef" class="photo-gallery-track">
          <div v-for="(photo, idx) in photoArchive" :key="idx" class="photo-card" @click="activePhotoIndex = idx">
            <div class="photo-img-wrapper">
              <img
                :src="photo.thumbnailUrl || photo.url"
                :srcset="buildCmsImageSrcset(photo.media)"
                sizes="(max-width: 640px) 80vw, 320px"
                :alt="photo.alt"
                loading="lazy"
                decoding="async"
                class="photo-img"
              />
              <div class="photo-card-overlay">
                <span class="material-symbols-outlined zoom-icon">zoom_in</span>
              </div>
            </div>

            <div class="photo-caption-block font-mono">
              <p class="photo-caption">{{ photo.caption || photo.alt }}</p>
              <div class="photo-meta">
                <span class="meta-trip">{{ photo.dispatchTitle }}</span>
                <span class="meta-date">{{ photo.publishedAt ? new Date(photo.publishedAt).toLocaleDateString('en-US', {
                  month: 'short', year: 'numeric'
                }) : 'Field Survey' }}</span>
              </div>
            </div>
          </div>
        </div>
        <div v-else class="photo-empty font-mono">
          <span class="material-symbols-outlined">image_not_supported</span>
          <p>No field photos cataloged for this location yet. New photos automatically appear when linked in dispatches.
          </p>
        </div>
      </section>

      <!-- Field Dispatches & Expedition History -->
      <section class="dispatches-history-section">
        <div class="section-title-row font-mono">
          <div class="flex items-center gap-2">
            <span class="material-symbols-outlined text-secondary">menu_book</span>
            <h2>FIELD DISPATCH LOG ({{ visitData.dispatches.length }})</h2>
          </div>
        </div>

        <div v-if="visitData.dispatches.length > 0" class="dispatches-grid">
          <article v-for="dispatch in visitData.dispatches" :key="dispatch.id" class="dispatch-entry-card">
            <div class="dispatch-header font-mono">
              <span class="dispatch-date">{{ new Date(dispatch.publishedAt).toLocaleDateString('en-US', {
                month:
                  'short', day: 'numeric', year: 'numeric'
              }) }}</span>
              <span class="dispatch-weather">{{ dispatch.weather || '4°C • MIST' }}</span>
            </div>

            <h3 class="dispatch-title font-serif">
              <NuxtLink :to="`/dispatches/${dispatch.slug}`">
                {{ dispatch.title }}
              </NuxtLink>
            </h3>

            <p v-if="dispatch.excerpt" class="dispatch-excerpt font-serif">
              {{ dispatch.excerpt }}
            </p>

            <div class="dispatch-footer font-mono">
              <NuxtLink :to="`/dispatches/${dispatch.slug}`" class="read-link">
                <span>READ DISPATCH</span>
                <span class="material-symbols-outlined text-[14px]">arrow_forward</span>
              </NuxtLink>
            </div>
          </article>
        </div>
        <div v-else class="dispatch-empty font-mono">
          <span class="material-symbols-outlined">history_edu</span>
          <p>No written dispatches recorded for this location yet.</p>
        </div>
      </section>

      <!-- Bottom Direct CTA -->
      <section class="bottom-cta-banner">
        <div class="cta-inner font-mono">
          <span class="cta-stamp">READY FOR BACKCOUNTRY EXPLORATION?</span>
          <h2 class="cta-headline font-serif">Open {{ currentLocation.name }} in the Interactive Atlas</h2>
          <button class="cta-btn font-mono" type="button" @click="openInAtlasMap">
            <span class="material-symbols-outlined">explore</span>
            <span>LAUNCH ATLAS MAP CANVAS</span>
          </button>
        </div>
      </section>
    </main>

    <!-- Loading State -->
    <div v-else-if="isLocationLoading" class="not-found-state font-mono">
      <LoadingSpinner size="lg" tone="pine" label="LOADING WAYPOINT DOSSIER..." />
    </div>

    <!-- Gated State (Quiet Location) -->
    <main v-else-if="isGateLocked" class="location-body">
      <FieldPassGateCard kind="location" :slug="slug" />
    </main>

    <!-- Fallback if location not found -->
    <div v-else class="not-found-state font-mono">
      <span class="material-symbols-outlined text-[48px] text-secondary">explore_off</span>
      <h1 class="font-serif text-2xl mt-3 text-on-surface">Waypoint Survey Not Found</h1>
      <p class="text-sm text-on-surface-variant max-w-md mt-2">
        The coordinates or location slug "{{ slug }}" could not be retrieved from the cartographic registry.
      </p>
      <NuxtLink to="/" class="primary-action-btn font-mono mt-6 inline-flex">
        <span class="material-symbols-outlined text-[16px]">arrow_back</span>
        <span>RETURN TO ATLAS MAP</span>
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
      <div v-if="activePhotoIndex !== null && photoArchive[activePhotoIndex]" class="lightbox-overlay"
        @click="activePhotoIndex = null">
        <button class="lightbox-close font-mono" type="button" aria-label="Close photo"
          @click.stop="activePhotoIndex = null">
          <span class="material-symbols-outlined">close</span>
        </button>

        <button
          v-if="photoArchive.length > 1"
          class="lightbox-nav-btn prev"
          type="button"
          aria-label="Previous photo"
          @click.stop="stepLightboxPhoto('prev')"
        >
          <span class="material-symbols-outlined">chevron_left</span>
        </button>

        <div class="lightbox-content" @click.stop>
          <img :src="photoArchive[activePhotoIndex].url" :alt="photoArchive[activePhotoIndex].alt"
            class="lightbox-image" />
          <div class="lightbox-caption font-mono">
            <p class="caption-text font-serif">{{ photoArchive[activePhotoIndex].caption ||
              photoArchive[activePhotoIndex].alt }}</p>
            <div class="caption-sub-row">
              <span class="caption-sub">{{ photoArchive[activePhotoIndex].dispatchTitle }} • {{
                photoArchive[activePhotoIndex].publishedAt ? new
                  Date(photoArchive[activePhotoIndex].publishedAt).toLocaleDateString('en-US', {
                    month: 'short', year:
                      'numeric'
                  }) : 'Field Survey' }}</span>
              <span class="caption-sub">{{ activePhotoIndex + 1 }} / {{ photoArchive.length }}</span>
            </div>
          </div>
        </div>

        <button
          v-if="photoArchive.length > 1"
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
.location-page {
  min-height: 100vh;
  background-color: var(--color-surface, #fef9ed);
  color: var(--color-on-surface, #1d1c14);
  padding-bottom: 80px;
}

/* TOP NAV */
.location-nav {
  position: sticky;
  top: 0;
  z-index: 50;
  background-color: rgba(254, 249, 237, 0.95);
  backdrop-filter: blur(8px);
  border-bottom: 1px solid var(--color-outline-variant, #c2c8c2);
}

.nav-container {
  max-width: 1080px;
  margin: 0 auto;
  padding: 12px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.nav-back-btn,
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
.location-body {
  max-width: 1080px;
  margin: 0 auto;
  padding: 24px 20px;
}

.hero-section {
  display: flex;
  flex-direction: column;
  background-color: var(--color-surface-container-low, #f8f3e7);
  border: 1px solid var(--color-outline-variant, #c2c8c2);
  border-radius: 6px;
  overflow: hidden;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.04);
  margin-bottom: 32px;
}

@media (min-width: 768px) {
  .hero-section {
    flex-direction: row;
  }
}

.hero-media-wrapper {
  position: relative;
  width: 100%;
  height: 280px;
  background-color: #1b2e24;
}

@media (min-width: 768px) {
  .hero-media-wrapper {
    width: 48%;
    height: auto;
    min-height: 380px;
  }
}

.hero-image,
.hero-video {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.hero-media-wrapper.has-video {
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: #111f18;
}

.hero-youtube-embed {
  width: 100%;
  height: 100%;
  border-radius: 0;
  border: none;
}

.hero-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(180deg, rgba(27, 46, 36, 0.2) 0%, rgba(27, 46, 36, 0.7) 100%);
}

.hero-telemetry-stamp {
  position: absolute;
  bottom: 16px;
  left: 16px;
  right: 16px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.stamp-pill {
  background-color: rgba(27, 46, 36, 0.85);
  color: #fef9ed;
  font-size: 10px;
  font-weight: 500;
  padding: 4px 8px;
  border-radius: 3px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  letter-spacing: 0.05em;
}

.hero-content-card {
  padding: 28px 24px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  flex: 1;
}

.hero-section.field-pass-dossier {
  border-color: rgba(212, 163, 56, 0.72);
  border-top: 4px solid #d4a338;
  box-shadow: 0 10px 30px rgba(140, 102, 20, 0.14);
}

.hero-section.field-pass-dossier .hero-content-card {
  background: linear-gradient(135deg, #fffdf6 0%, #f8efd7 100%);
}

.quiet-corner-seal {
  position: absolute;
  top: 14px;
  left: 14px;
  z-index: 2;
  pointer-events: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: 9999px;
  background-color: rgba(27, 46, 36, 0.92);
  border: 1.5px solid #d4a338;
  color: #f5d27a;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  box-shadow: 0 4px 14px rgba(6, 25, 16, 0.35);
}

.field-pass-edition-tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 10px;
  font-weight: 700;
  padding: 2px 9px;
  border-radius: 3px;
  background-color: #1b2e24;
  color: #f5d27a;
  border: 1px solid #d4a338;
  letter-spacing: 0.06em;
}

.hammock-stamp-tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 10px;
  font-weight: 700;
  padding: 2px 9px;
  border-radius: 3px;
  background-color: rgba(45, 90, 63, 0.12);
  color: #1f4b33;
  border: 1.5px solid #2d5a3f;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.field-pass-dossier-body .dossier-panel {
  border-color: rgba(212, 163, 56, 0.45);
  border-top: 2.5px solid #d4a338;
  background-color: #fffdf8;
}

.tag-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}

.area-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 10px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 3px;
  background-color: rgba(217, 83, 30, 0.1);
  color: var(--color-secondary, #d9531e);
  border: 1px solid rgba(217, 83, 30, 0.3);
  letter-spacing: 0.05em;
}

.elev-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 10px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 3px;
  background-color: var(--color-surface-container, #eedfc5);
  color: var(--color-primary, #1b2e24);
  border: 1px solid rgba(115, 120, 116, 0.35);
  letter-spacing: 0.04em;
}

.visit-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 10px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 3px;
}

.visit-tag.visited {
  background-color: rgba(27, 46, 36, 0.1);
  color: #1b2e24;
  border: 1px solid rgba(27, 46, 36, 0.3);
}

.visit-tag.unvisited {
  background-color: rgba(82, 96, 86, 0.1);
  color: #526056;
  border: 1px solid rgba(82, 96, 86, 0.3);
}

.location-title {
  font-size: 32px;
  line-height: 1.15;
  color: var(--color-on-surface, #1d1c14);
  margin-bottom: 12px;
}

@media (min-width: 640px) {
  .location-title {
    font-size: 40px;
  }
}

.location-local-name {
  font-size: 13px;
  letter-spacing: 0.06em;
  color: var(--color-on-surface-variant, #5b625c);
  margin-top: -6px;
  margin-bottom: 14px;
}

.location-summary {
  font-size: 16px;
  line-height: 1.5;
  color: var(--color-on-surface-variant, #424844);
  margin-bottom: 24px;
}

.actions-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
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
  border: none;
  cursor: pointer;
  transition: background-color 0.2s ease;
}

.primary-action-btn:hover {
  background-color: var(--color-secondary, #d9531e);
}

.secondary-action-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background-color: transparent;
  color: var(--color-on-surface, #1d1c14);
  padding: 10px 18px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 600;
  border: 1px solid var(--color-outline, #737874);
  cursor: pointer;
  transition: all 0.2s ease;
}

.secondary-action-btn:hover {
  background-color: var(--color-surface-container, #f3ede1);
  border-color: var(--color-primary, #1b2e24);
}

/* DOSSIER GRID */
.dossier-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 24px;
  margin-bottom: 36px;
}

@media (min-width: 768px) {
  .dossier-grid {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
}

.dossier-panel {
  min-width: 0;
  background-color: var(--color-surface-container-lowest, #ffffff);
  border: 1px solid var(--color-outline-variant, #c2c8c2);
  border-radius: 6px;
  padding: 20px;
}

.panel-header {
  display: flex;
  align-items: center;
  gap: 8px;
  border-bottom: 1px dashed var(--color-outline-variant, #c2c8c2);
  padding-bottom: 12px;
  margin-bottom: 16px;
}

.panel-header h2 {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--color-primary, #1b2e24);
}

.panel-icon {
  font-size: 18px;
  color: var(--color-secondary, #d9531e);
}

.capacity-stats-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 10px;
  margin-bottom: 16px;
  padding-bottom: 16px;
  border-bottom: 1px dashed var(--color-outline-variant, #c2c8c2);
}

.capacity-stat-box {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  padding: 10px 12px;
  border-radius: 6px;
  background-color: var(--color-surface-container-low, #f7f0e2);
  border: 1px solid rgba(115, 120, 116, 0.28);
}

.capacity-icon-wrap {
  width: 34px;
  height: 34px;
  border-radius: 6px;
  background-color: rgba(217, 83, 30, 0.12);
  color: var(--color-secondary, #d9531e);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.capacity-icon-wrap .material-symbols-outlined {
  font-size: 18px;
}

.capacity-stat-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.capacity-label {
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--color-tertiary, #526056);
}

.capacity-value {
  font-size: 12.5px;
  font-weight: 700;
  letter-spacing: 0.03em;
  color: var(--color-primary, #1b2e24);
  overflow-wrap: break-word;
}

.capacity-value--unknown {
  color: var(--color-tertiary, #526056);
  font-weight: 600;
}

.amenities-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.amenity-item {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.amenity-icon-wrapper {
  width: 32px;
  height: 32px;
  border-radius: 4px;
  background-color: var(--color-surface-container, #f3ede1);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--color-primary, #1b2e24);
  flex-shrink: 0;
}

.amenity-details {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.amenity-name {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-on-surface, #1d1c14);
  overflow-wrap: break-word;
}

.amenities-empty,
.trailhead-hint {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 16px;
  background-color: var(--color-surface-container, #f3ede1);
  border-radius: 4px;
  font-size: 11px;
  color: var(--color-on-surface-variant, #424844);
}

.trailhead-box {
  background-color: var(--color-surface-container, #f3ede1);
  border-radius: 4px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 16px;
}

.trailhead-box:last-child {
  margin-bottom: 0;
}

.th-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 11px;
}

.th-label {
  color: var(--color-tertiary, #526056);
}

.th-val {
  font-weight: 600;
  color: var(--color-on-surface, #1d1c14);
}

/* FIELD CONDITION UPDATES */
.condition-updates-section {
  margin-bottom: 40px;
}

.condition-updates-list {
  list-style: none;
  margin: 0;
  padding: 0;
  background-color: var(--color-card-bg, #ffffff);
  border: 1px solid var(--color-card-border, rgba(27, 46, 36, 0.16));
  border-radius: 6px;
  overflow: hidden;
}

.condition-update-card {
  padding: 14px 18px;
  border-bottom: 1px solid rgba(27, 46, 36, 0.14);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.condition-update-card:last-child {
  border-bottom: none;
}

.condition-update-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 11px;
  letter-spacing: 0.04em;
  padding-bottom: 6px;
  border-bottom: 1px dashed rgba(27, 46, 36, 0.12);
}

.condition-update-date {
  font-weight: 700;
  color: var(--color-tertiary, #526056);
  text-transform: uppercase;
}

.condition-update-dispatch {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-weight: 600;
  color: var(--color-secondary, #d9531e);
  text-decoration: none;
}

.condition-update-dispatch:hover,
.condition-update-dispatch:focus-visible {
  text-decoration: none;
}

.condition-update-dispatch:hover .dispatch-link-label,
.condition-update-dispatch:focus-visible .dispatch-link-label {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.dispatch-link-arrow {
  transition: transform 0.15s ease;
}

.condition-update-dispatch:hover .dispatch-link-arrow,
.condition-update-dispatch:focus-visible .dispatch-link-arrow {
  transform: translateX(2px);
}

.condition-update-note {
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

/* PHOTO ARCHIVE */
.photo-archive-section,
.dispatches-history-section {
  margin-bottom: 40px;
}

.section-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid var(--color-outline-variant, #c2c8c2);
  padding-bottom: 8px;
  margin-bottom: 20px;
}

.section-title-row h2 {
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.05em;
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

.photo-gallery-track {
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

.photo-gallery-track::-webkit-scrollbar {
  height: 6px;
}

.photo-gallery-track::-webkit-scrollbar-track {
  background: transparent;
}

.photo-gallery-track::-webkit-scrollbar-thumb {
  background-color: var(--color-outline-variant, #c2c8c2);
  border-radius: 999px;
}

.photo-card {
  flex: 0 0 82%;
  max-width: 340px;
  scroll-snap-align: start;
  display: flex;
  flex-direction: column;
  background-color: var(--color-surface-container-lowest, #ffffff);
  border: 1px solid var(--color-outline-variant, #c2c8c2);
  border-radius: 4px;
  overflow: hidden;
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

@media (min-width: 640px) {
  .photo-card {
    flex: 0 0 310px;
  }
}

@media (min-width: 1024px) {
  .photo-card {
    flex: 0 0 330px;
  }
}

.photo-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.08);
}

.photo-img-wrapper {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 10;
  background-color: #1b2e24;
  overflow: hidden;
}

.photo-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.3s ease;
}

.photo-card:hover .photo-img {
  transform: scale(1.03);
}

.photo-card-overlay {
  position: absolute;
  inset: 0;
  background-color: rgba(27, 46, 36, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transition: opacity 0.2s ease;
}

.photo-card:hover .photo-card-overlay {
  opacity: 1;
}

.zoom-icon {
  color: #ffffff;
  font-size: 28px;
}

.photo-caption-block {
  padding: 12px;
}

.photo-caption {
  font-size: 12px;
  line-height: 1.4;
  color: var(--color-on-surface, #1d1c14);
  margin-bottom: 6px;
}

.photo-meta {
  display: flex;
  justify-content: space-between;
  font-size: 10px;
  color: var(--color-tertiary, #526056);
}

.photo-empty,
.dispatch-empty {
  display: flex;
  align-items: center;
  gap: 12px;
  background-color: var(--color-surface-container-low, #f8f3e7);
  border: 1px dashed var(--color-outline-variant, #c2c8c2);
  border-radius: 4px;
  padding: 24px;
  font-size: 12px;
  color: var(--color-tertiary, #526056);
}

/* DISPATCHES GRID */
.dispatches-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 16px;
}

@media (min-width: 768px) {
  .dispatches-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

.dispatch-entry-card {
  background-color: var(--color-surface-container-lowest, #ffffff);
  border: 1px solid var(--color-outline-variant, #c2c8c2);
  border-radius: 4px;
  padding: 20px;
  display: flex;
  flex-direction: column;
}

.dispatch-header {
  display: flex;
  justify-content: space-between;
  font-size: 10px;
  color: var(--color-secondary, #d9531e);
  margin-bottom: 8px;
}

.dispatch-title {
  font-size: 20px;
  line-height: 1.25;
  margin-bottom: 10px;
}

.dispatch-title a {
  color: var(--color-primary, #1b2e24);
  text-decoration: none;
}

.dispatch-title a:hover {
  color: var(--color-secondary, #d9531e);
}

.dispatch-excerpt {
  font-size: 14px;
  line-height: 1.5;
  color: var(--color-on-surface-variant, #424844);
  margin-bottom: 16px;
  flex: 1;
}

.dispatch-footer {
  display: flex;
  justify-content: flex-end;
  border-top: 1px dashed var(--color-outline-variant, #c2c8c2);
  padding-top: 10px;
}

.read-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  font-weight: 600;
  color: var(--color-secondary, #d9531e);
  text-decoration: none;
}

.read-link:hover {
  text-decoration: underline;
}

/* BOTTOM CTA */
.bottom-cta-banner {
  background-color: var(--color-primary, #1b2e24);
  color: #fef9ed;
  border-radius: 6px;
  padding: 36px 24px;
  text-align: center;
  margin-top: 24px;
}

.cta-inner {
  max-width: 600px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.cta-stamp {
  font-size: 10px;
  letter-spacing: 0.1em;
  color: #d9531e;
  font-weight: 600;
}

.cta-headline {
  font-size: 28px;
  color: #ffffff;
  line-height: 1.2;
}

.cta-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background-color: var(--color-secondary, #d9531e);
  color: #ffffff;
  border: none;
  border-radius: 4px;
  padding: 12px 24px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  margin-top: 8px;
  transition: background-color 0.2s ease;
}

.cta-btn:hover {
  background-color: #fef9ed;
  color: #1b2e24;
}

/* NOT FOUND STATE */
.not-found-state {
  max-width: 600px;
  margin: 120px auto;
  text-align: center;
  padding: 40px 20px;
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

.caption-text {
  font-size: 15px;
  margin-bottom: 4px;
}

.caption-sub-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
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
</style>
