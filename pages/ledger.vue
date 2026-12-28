<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { buildCmsImageSrcset, calculateReadTime, formatDispatchDateRange, extractYouTubeId, getDispatchSortTimestamp, selectCmsImageUrl } from '~/utils/formatters'
import CategoryIcon from '~/components/atoms/CategoryIcon.vue'
import type { Dispatch } from '~/types/models'
import { useNitfCms, type LockedDispatchTeaser } from '~/composables/useNitfCms'
import { useFieldPass } from '~/composables/useFieldPass'
import { buildLedgerEntries } from '~/utils/tripNavigation'
import LedgerTripGroup from '~/components/molecules/LedgerTripGroup.vue'
import LoadingSpinner from '~/components/atoms/LoadingSpinner.vue'
import LedgerFilterModal, { type LedgerFilterState } from '~/components/organisms/LedgerFilterModal.vue'
import { buildCanonicalUrl } from '~/utils/seo'

const siteUrl =
  (typeof useRuntimeConfig === 'function' ? (useRuntimeConfig().public?.siteUrl as string) : '') ||
  'https://nerdintheforest.com'
const ledgerCanonicalUrl = buildCanonicalUrl(siteUrl, '/ledger')

useHead({
  title: 'Field Ledger & Dispatches — Pirkanmaa Hiking & Retkeily | Nerd in the Forest',
  link: [{ rel: 'canonical', href: ledgerCanonicalUrl }],
  meta: [
    {
      name: 'description',
      content: 'Chronological expedition field notes, Pirkanmaa laavu & backcountry shelter observations, and Finnish retkeily trail dispatches.'
    },
    { property: 'og:title', content: 'Field Ledger & Dispatches — Pirkanmaa Hiking & Retkeily | Nerd in the Forest' },
    { property: 'og:description', content: 'Surveyed expedition archives, Pirkanmaa hiking logs, and backcountry retkeily observations.' },
    { property: 'og:type', content: 'website' },
    { property: 'og:url', content: ledgerCanonicalUrl },
    { property: 'og:site_name', content: 'Nerd in the Forest' }
  ]
})

const router = useRouter()
const {
  dispatches,
  lockedDispatchTeasers,
  locations,
  areas,
  isLoading: isCmsLoading,
  error: cmsError,
  fetchAreas,
  fetchWaypoints,
  fetchPosts,
  fetchLockedDispatchTeasers
} = useNitfCms()
const { hasFieldPass, openAuthModal } = useFieldPass()

const { pending: isLedgerPending } = await useAsyncData('nitf-ledger-dispatches', async () => {
  await Promise.all([
    fetchAreas(),
    fetchWaypoints(),
    fetchPosts(),
    fetchLockedDispatchTeasers()
  ])
  return dispatches.value
})

const isLedgerLoading = computed(() => Boolean(isLedgerPending?.value || isCmsLoading.value))

onMounted(async () => {
  await Promise.all([
    fetchAreas(),
    fetchWaypoints(),
    fetchPosts(),
    fetchLockedDispatchTeasers()
  ])
})

watch(hasFieldPass, async () => {
  await Promise.all([
    fetchAreas(),
    fetchWaypoints(),
    fetchPosts(),
    fetchLockedDispatchTeasers()
  ])
})

const searchQuery = ref('')
const selectedCategory = ref('ALL')
const selectedArea = ref('ALL')
const isFilterOpen = ref(false)

const activeFilterCount = computed(() => {
  return (selectedCategory.value !== 'ALL' ? 1 : 0) + (selectedArea.value !== 'ALL' ? 1 : 0)
})

function handleApplyFilters(nextFilters: LedgerFilterState) {
  selectedCategory.value = nextFilters.category
  selectedArea.value = nextFilters.area
}

function handleResetFilters() {
  selectedCategory.value = 'ALL'
  selectedArea.value = 'ALL'
}

const defaultHeroImages = [
  'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1509316975850-ff9c5deb0cd9?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1200&q=80'
]

function resolveDispatchLocations(dispatch: Dispatch): Array<{ id: string; slug: string; name: string; category: string; areaId: string; areaName: string; elevation?: number; accessTier: 'public' | 'field_pass' }> {
  if (!Array.isArray(dispatch.locations)) return []
  return dispatch.locations.map((locRef: any) => {
    const refId = typeof locRef === 'object' && locRef !== null ? (locRef.slug || locRef.id) : String(locRef)
    const found = locations.value.find(
      l => l.slug === refId || l.id === refId || (locRef?.cmsId && l.id === locRef.cmsId)
    )
    const name = found?.name || (typeof locRef === 'object' && locRef !== null ? (locRef.name || locRef.title) : refId) || 'Surveyed Waypoint'
    const category = (found?.category || (typeof locRef === 'object' && locRef !== null ? locRef.category : 'lean_to') || 'lean_to').toUpperCase()
    const rawArea = found?.area || (typeof locRef === 'object' && locRef !== null ? locRef.area : '')
    const areaKey = typeof rawArea === 'object' && rawArea !== null ? (rawArea.slug || rawArea.id) : String(rawArea || '')
    const areaObj = areas.value.find(a => a.slug === areaKey || a.id === areaKey)
    const areaId = areaObj?.slug || areaObj?.id || areaKey
    const areaName = areaObj?.name || (typeof rawArea === 'string' && rawArea ? rawArea : (areas.value[0]?.name || 'Pirkanmaa'))
    const elevation = found?.elevation ?? (typeof locRef === 'object' && locRef !== null ? locRef.elevation : undefined)
    const accessTier: 'public' | 'field_pass' =
      found?.accessTier === 'field_pass' ||
      (typeof locRef === 'object' && locRef !== null && (locRef.accessTier === 'field_pass' || locRef.access_tier === 'field_pass'))
        ? 'field_pass'
        : 'public'

    return {
      id: found?.id || refId,
      slug: found?.slug || refId,
      name,
      category,
      areaId,
      areaName,
      elevation,
      accessTier
    }
  })
}

const enrichedDispatches = computed(() => {
  return [...dispatches.value]
    .sort((a, b) => getDispatchSortTimestamp(b) - getDispatchSortTimestamp(a))
    .map((d) => {
      const resolvedLocs = resolveDispatchLocations(d)
      const youtubeId = d.youtubeId || extractYouTubeId(d.youtubeUrl) || undefined
      const isVideo = Boolean(youtubeId || d.youtubeUrl)
      const rawHero = selectCmsImageUrl(d.heroImage, 'card')
      const heroImage = rawHero || (youtubeId ? `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg` : '')
      const heroSrcset = buildCmsImageSrcset(d.heroImage)
      const primaryArea = resolvedLocs[0]?.areaName || areas.value[0]?.name || 'Pirkanmaa'
      const dateLabel = formatDispatchDateRange(d.startDate, d.endDate, d.publishedAt)
      const readTime = calculateReadTime(d.content?.length ? d.content : d.excerpt || '')
      const loadoutTitle = typeof d.loadout === 'object' && d.loadout !== null ? d.loadout.title : undefined
      const tripTitle = typeof d.trip === 'object' && d.trip !== null ? d.trip.title : undefined
      const isFieldPass = resolvedLocs.some(loc => loc.accessTier === 'field_pass')

      return {
        ...d,
        youtubeId,
        isVideo,
        resolvedLocs,
        heroImage,
        heroSrcset,
        primaryArea,
        dateLabel,
        readTime,
        loadoutTitle,
        tripTitle,
        isFieldPass
      }
    })
})

const searchFilteredDispatches = computed(() => {
  if (!searchQuery.value.trim()) return enrichedDispatches.value
  const q = searchQuery.value.toLowerCase().trim()
  return enrichedDispatches.value.filter(d => {
    const searchable = [
      d.title,
      d.excerpt,
      d.weather,
      d.primaryArea,
      d.loadoutTitle,
      ...(d.content || []).map(block => (typeof block === 'string' ? block : [block.alt, block.caption].filter(Boolean).join(' '))),
      ...d.resolvedLocs.map(l => `${l.name} ${l.localName || ''} ${l.category} ${l.areaName}`)
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    return q.split(/\s+/).every(term => searchable.includes(term))
  })
})

const filteredDispatches = computed(() => {
  return searchFilteredDispatches.value.filter(d => {
    if (selectedCategory.value === 'VIDEO') {
      if (!d.isVideo) return false
    } else if (selectedCategory.value !== 'ALL') {
      const matchesCat = d.resolvedLocs.some(loc => loc.category === selectedCategory.value)
      if (!matchesCat) return false
    }
    if (selectedArea.value !== 'ALL') {
      const matchesArea = d.resolvedLocs.some(
        loc => loc.areaId === selectedArea.value || loc.areaName.toLowerCase() === selectedArea.value.toLowerCase()
      ) || d.primaryArea.toLowerCase() === selectedArea.value.toLowerCase()
      if (!matchesArea) return false
    }
    if (searchQuery.value.trim()) {
      const q = searchQuery.value.toLowerCase().trim()
      const searchable = [
        d.title,
        d.excerpt,
        d.weather,
        d.primaryArea,
        d.loadoutTitle,
        d.tripTitle,
        ...(d.content || []).map(block => (typeof block === 'string' ? block : [block.alt, block.caption].filter(Boolean).join(' '))),
        ...d.resolvedLocs.map(l => `${l.name} ${l.localName || ''} ${l.category} ${l.areaName}`)
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      if (!q.split(/\s+/).every(term => searchable.includes(term))) return false
    }
    return true
  })
})

const ledgerEntries = computed(() => {
  const showLockedTeasers = !hasFieldPass.value && selectedCategory.value === 'ALL' && selectedArea.value === 'ALL' && !searchQuery.value.trim()
  const teasers = showLockedTeasers ? lockedDispatchTeasers.value : []
  return buildLedgerEntries(filteredDispatches.value, teasers)
})

function openDispatch(dispatch: { slug: string; id: string }) {
  router.push(`/dispatches/${dispatch.slug || dispatch.id}`)
}

function unlockQuietDispatch(teaser: LockedDispatchTeaser) {
  openAuthModal({
    reason: 'quiet_dispatch',
    areaName: teaser.areaName || undefined,
    returnTo: '/ledger'
  })
}
</script>

<template>
  <div class="ledger-page">
    <div class="ledger-container">
      <!-- Section Header -->
      <header class="ledger-header">
        <h1 class="ledger-title font-serif">Field Ledger</h1>
        <p class="ledger-intro font-serif">
          Notes from my trips out in the woods — the trails I walked, the shelters I stayed in, and what the conditions were like when I got there.
        </p>

        <!-- Search & Filter Row -->
        <div class="ledger-search-row">
          <div class="ledger-search-bar">
            <span class="material-symbols-outlined search-icon">search</span>
            <input
              v-model="searchQuery"
              type="text"
              placeholder="Search dispatches, locations, weather, or gear..."
              class="ledger-search-input font-mono"
            />
            <button
              v-if="searchQuery"
              class="clear-btn"
              type="button"
              aria-label="Clear search"
              @click="searchQuery = ''"
            >
              <span class="material-symbols-outlined" style="font-size: 14px;">close</span>
            </button>
          </div>

          <button
            type="button"
            :class="['ledger-filter-btn', { active: activeFilterCount > 0 }]"
            data-testid="ledger-filter-btn"
            aria-label="Open dispatch filters"
            :aria-expanded="isFilterOpen"
            @click="isFilterOpen = true"
          >
            <span class="material-symbols-outlined" style="font-size: 15px; color: var(--color-secondary);" aria-hidden="true">tune</span>
            <span class="ledger-filter-btn-text font-mono">Filter</span>
            <span
              v-if="activeFilterCount > 0"
              class="ledger-filter-badge font-mono"
              data-testid="ledger-filter-badge"
            >
              {{ activeFilterCount }}
            </span>
          </button>
        </div>
      </header>

      <!-- Entries Stream -->
      <main class="entries-stream">
        <div v-if="isLedgerLoading && ledgerEntries.length > 0" class="ledger-sync-banner font-mono">
          <LoadingSpinner size="xs" tone="pine" inline label="SYNCING FIELD LEDGER..." />
        </div>

        <div v-if="ledgerEntries.length === 0 && isLedgerLoading" class="empty-state font-mono">
          <LoadingSpinner size="lg" tone="pine" label="LOADING FIELD DISPATCHES..." />
        </div>

        <div v-else-if="ledgerEntries.length === 0" class="empty-state font-mono">
          <span class="material-symbols-outlined" style="font-size: 28px; color: var(--color-outline);">travel_explore</span>
          <p>
            {{
              dispatches.length === 0 && lockedDispatchTeasers.length === 0
                ? (cmsError
                    ? 'Unable to load field dispatches while Basecamp CMS is unreachable.'
                    : 'No field dispatches published yet.')
                : 'No field dispatches match current query.'
            }}
          </p>
        </div>

        <template v-for="(entry, idx) in ledgerEntries" :key="entry.id">
          <!-- Multi-Day Expedition Group Container -->
          <LedgerTripGroup
            v-if="entry.kind === 'trip_group'"
            :trip="entry.trip"
            :days="entry.days"
            :published-count="entry.publishedCount"
          >
            <template #day="{ day, index: tIdx }">
              <article
                :class="['ledger-card', { 'ledger-card--video': day.dispatch.isVideo, 'field-pass-card': day.dispatch.isFieldPass }]"
                @click="openDispatch(day.dispatch)"
              >
                <!-- Card Thumbnail Hero -->
                <div class="card-hero-wrap">
                  <img
                    :src="day.dispatch.heroImage || defaultHeroImages[(idx + tIdx) % defaultHeroImages.length]"
                    :srcset="day.dispatch.heroImage ? day.dispatch.heroSrcset : undefined"
                    sizes="(max-width: 640px) 100vw, 420px"
                    :alt="day.dispatch.title"
                    class="card-hero-img"
                    loading="lazy"
                    decoding="async"
                  />
                  <div v-if="day.dispatch.primaryArea" class="hero-overlay-tag font-mono">
                    {{ day.dispatch.primaryArea }}
                  </div>
                  <div v-if="day.dispatch.isVideo" class="hero-video-badge font-mono">
                    <span class="material-symbols-outlined" style="font-size: 13px;">videocam</span>
                    <span>FIELD FILM</span>
                  </div>
                  <div v-if="day.dispatch.isVideo" class="hero-play-emblem" aria-hidden="true">
                    <span class="material-symbols-outlined" style="font-size: 24px;">play_arrow</span>
                  </div>
                  <div v-if="day.dispatch.isFieldPass" class="hero-field-pass-seal font-mono">
                    <span class="material-symbols-outlined seal-icon" aria-hidden="true">verified</span>
                    <span>FIELD PASS // QUIET</span>
                  </div>
                </div>

                <!-- Card Body -->
                <div class="card-content">
                  <div class="meta-row font-mono">
                    <span v-if="day.dispatch.isVideo" class="meta-film-tag">VIDEO DOSSIER</span>
                    <span v-if="day.dispatch.isVideo" class="meta-sep">•</span>
                    <span class="meta-date">{{ day.dispatch.dateLabel }}</span>
                    <span class="meta-sep">•</span>
                    <span class="meta-read">{{ day.dispatch.readTime }}</span>
                    <template v-if="day.dispatch.weather">
                      <span class="meta-sep">•</span>
                      <span class="meta-weather">{{ day.dispatch.weather }}</span>
                    </template>
                  </div>

                  <h2 class="card-headline font-serif">{{ day.dispatch.title }}</h2>

                  <p v-if="day.dispatch.excerpt" class="card-excerpt font-serif">
                    {{ day.dispatch.excerpt }}
                  </p>

                  <!-- Visited Locations & Loadout Tags -->
                  <div class="card-tags-row">
                    <span
                      v-for="loc in day.dispatch.resolvedLocs.slice(0, 4)"
                      :key="loc.id"
                      :class="['tag-pill font-mono', { 'quiet-pill': loc.accessTier === 'field_pass' }]"
                    >
                      <CategoryIcon :category="loc.category" :size="12" class="tag-icon" />
                      {{ loc.name }}
                    </span>
                    <span
                      v-if="day.dispatch.resolvedLocs.length > 4"
                      class="tag-pill font-mono"
                    >
                      +{{ day.dispatch.resolvedLocs.length - 4 }} MORE
                    </span>
                    <span
                      v-if="day.dispatch.loadoutTitle"
                      class="tag-pill font-mono"
                    >
                      <span class="material-symbols-outlined tag-icon">backpack</span>
                      {{ day.dispatch.loadoutTitle }}
                    </span>
                  </div>

                  <!-- Footer Action -->
                  <div class="card-footer">
                    <span class="coord-tag font-mono">
                      {{ day.dispatch.resolvedLocs.length }} {{ day.dispatch.resolvedLocs.length === 1 ? 'WAYPOINT' : 'WAYPOINTS' }}
                    </span>
                    <span class="read-action font-mono">
                      {{ day.dispatch.isVideo ? 'WATCH FILM' : 'READ DISPATCH' }}
                      <span class="material-symbols-outlined" style="font-size: 14px;">{{ day.dispatch.isVideo ? 'play_arrow' : 'arrow_forward' }}</span>
                    </span>
                  </div>
                </div>
              </article>
            </template>
          </LedgerTripGroup>

          <!-- Standalone Dispatch Card -->
          <article
            v-else-if="entry.kind === 'dispatch'"
            :class="['ledger-card', { 'ledger-card--video': entry.dispatch.isVideo, 'field-pass-card': entry.dispatch.isFieldPass }]"
            @click="openDispatch(entry.dispatch)"
          >
            <!-- Card Thumbnail Hero -->
            <div class="card-hero-wrap">
              <img
                :src="entry.dispatch.heroImage || defaultHeroImages[idx % defaultHeroImages.length]"
                :srcset="entry.dispatch.heroImage ? entry.dispatch.heroSrcset : undefined"
                sizes="(max-width: 640px) 100vw, 420px"
                :alt="entry.dispatch.title"
                class="card-hero-img"
                loading="lazy"
                decoding="async"
              />
              <div v-if="entry.dispatch.primaryArea" class="hero-overlay-tag font-mono">
                {{ entry.dispatch.primaryArea }}
              </div>
              <div v-if="entry.dispatch.isVideo" class="hero-video-badge font-mono">
                <span class="material-symbols-outlined" style="font-size: 13px;">videocam</span>
                <span>FIELD FILM</span>
              </div>
              <div v-if="entry.dispatch.isVideo" class="hero-play-emblem" aria-hidden="true">
                <span class="material-symbols-outlined" style="font-size: 24px;">play_arrow</span>
              </div>
              <div v-if="entry.dispatch.isFieldPass" class="hero-field-pass-seal font-mono">
                <span class="material-symbols-outlined seal-icon" aria-hidden="true">verified</span>
                <span>FIELD PASS // QUIET</span>
              </div>
            </div>

            <!-- Card Body -->
            <div class="card-content">
              <div class="meta-row font-mono">
                <span v-if="entry.dispatch.isVideo" class="meta-film-tag">VIDEO DOSSIER</span>
                <span v-if="entry.dispatch.isVideo" class="meta-sep">•</span>
                <span class="meta-date">{{ entry.dispatch.dateLabel }}</span>
                <span class="meta-sep">•</span>
                <span class="meta-read">{{ entry.dispatch.readTime }}</span>
                <template v-if="entry.dispatch.weather">
                  <span class="meta-sep">•</span>
                  <span class="meta-weather">{{ entry.dispatch.weather }}</span>
                </template>
              </div>

              <h2 class="card-headline font-serif">{{ entry.dispatch.title }}</h2>

              <p v-if="entry.dispatch.excerpt" class="card-excerpt font-serif">
                {{ entry.dispatch.excerpt }}
              </p>

              <!-- Visited Locations & Loadout Tags -->
              <div class="card-tags-row">
                <span
                  v-for="loc in entry.dispatch.resolvedLocs.slice(0, 4)"
                  :key="loc.id"
                  :class="['tag-pill font-mono', { 'quiet-pill': loc.accessTier === 'field_pass' }]"
                >
                  <CategoryIcon :category="loc.category" :size="12" class="tag-icon" />
                  {{ loc.name }}
                </span>
                <span
                  v-if="entry.dispatch.resolvedLocs.length > 4"
                  class="tag-pill font-mono"
                >
                  +{{ entry.dispatch.resolvedLocs.length - 4 }} MORE
                </span>
                <span
                  v-if="entry.dispatch.loadoutTitle"
                  class="tag-pill font-mono"
                >
                  <span class="material-symbols-outlined tag-icon">backpack</span>
                  {{ entry.dispatch.loadoutTitle }}
                </span>
              </div>

              <!-- Footer Action -->
              <div class="card-footer">
                <span class="coord-tag font-mono">
                  {{ entry.dispatch.resolvedLocs.length }} {{ entry.dispatch.resolvedLocs.length === 1 ? 'WAYPOINT' : 'WAYPOINTS' }}
                </span>
                <span class="read-action font-mono">
                  {{ entry.dispatch.isVideo ? 'WATCH FILM' : 'READ DISPATCH' }}
                  <span class="material-symbols-outlined" style="font-size: 14px;">{{ entry.dispatch.isVideo ? 'play_arrow' : 'arrow_forward' }}</span>
                </span>
              </div>
            </div>
          </article>

          <!-- Locked Quiet Dispatch Teaser Card (zero-leak blurred filler + unlock banner) -->
          <article
            v-else
            class="ledger-card field-pass-card locked-teaser-card"
            data-testid="locked-dispatch-teaser"
            @click="unlockQuietDispatch(entry.teaser)"
          >
            <!-- Unblurred Hero Image + Visible Area Tag -->
            <div class="card-hero-wrap">
              <img
                :src="entry.teaser.heroImageUrl || defaultHeroImages[idx % defaultHeroImages.length]"
                :alt="`Quiet backcountry dispatch in ${entry.teaser.areaName || 'Finland'}`"
                class="card-hero-img"
                loading="lazy"
                decoding="async"
              />
              <div class="hero-overlay-tag font-mono">
                {{ entry.teaser.areaName || areas[0]?.name || 'Pirkanmaa' }}
              </div>
              <div class="hero-field-pass-seal font-mono">
                <span class="material-symbols-outlined seal-icon" aria-hidden="true">lock</span>
                <span>FIELD PASS // QUIET</span>
              </div>
            </div>

            <!-- Blurred Filler Body + Centered Unlock Banner -->
            <div class="locked-body-stage">
              <div class="card-content locked-filler-blur" aria-hidden="true">
                <div class="meta-row font-mono">
                  <span class="meta-date">FIELD LOG</span>
                  <span class="meta-sep">•</span>
                  <span class="meta-read">6 MIN READ</span>
                  <span class="meta-sep">•</span>
                  <span class="meta-weather">QUIET ARCHIVE</span>
                </div>

                <h2 class="card-headline font-serif">
                  Backcountry Ridge Bivouac &amp; Seasonal Shelter Survey
                </h2>

                <p class="card-excerpt font-serif">
                  Field notes documenting approach bearings, shelter condition, fresh water access, and overnight camp observations recorded for the quiet backcountry ledger.
                </p>

                <div class="card-tags-row">
                  <span class="tag-pill quiet-pill font-mono">
                    <span class="material-symbols-outlined tag-icon">cabin</span>
                    QUIET WAYPOINT
                  </span>
                  <span class="tag-pill font-mono">
                    <span class="material-symbols-outlined tag-icon">landscape</span>
                    BACKCOUNTRY ROUTE
                  </span>
                  <span class="tag-pill font-mono">
                    <span class="material-symbols-outlined tag-icon">backpack</span>
                    SEASONAL LOADOUT
                  </span>
                </div>

                <div class="card-footer">
                  <span class="coord-tag font-mono">QUIET WAYPOINTS</span>
                  <span class="read-action font-mono">READ DISPATCH</span>
                </div>
              </div>

              <div class="locked-banner-overlay">
                <div class="locked-banner-card">
                  <div class="locked-banner-eyebrow font-mono">
                    <span class="material-symbols-outlined locked-banner-icon" aria-hidden="true">lock</span>
                    <span>QUIET EXPEDITION DISPATCH</span>
                  </div>
                  <p class="locked-banner-copy font-serif">
                    Full route notes, waypoints, and telemetry for this
                    {{ entry.teaser.areaName ? `${entry.teaser.areaName} ` : '' }}dispatch are reserved for Field Pass members.
                  </p>
                  <button
                    type="button"
                    class="locked-unlock-btn font-mono"
                    @click.stop="unlockQuietDispatch(entry.teaser)"
                  >
                    <span class="material-symbols-outlined" style="font-size: 14px;" aria-hidden="true">vpn_key</span>
                    <span>UNLOCK WITH FIELD PASS</span>
                  </button>
                </div>
              </div>
            </div>
          </article>
        </template>
      </main>
    </div>

    <LedgerFilterModal
      :is-open="isFilterOpen"
      :active-filters="{ category: selectedCategory, area: selectedArea }"
      :matching-count="filteredDispatches.length"
      :dispatches="searchFilteredDispatches"
      @close="isFilterOpen = false"
      @apply="handleApplyFilters"
      @reset="handleResetFilters"
    />
  </div>
</template>

<style scoped>
.ledger-page {
  min-height: 100vh;
  min-height: 100dvh;
  padding-top: 56px;
  padding-bottom: 96px;
  background-color: var(--color-surface);
}

.ledger-container {
  max-width: 600px;
  margin: 0 auto;
  padding: 16px;
}

.ledger-header {
  margin-bottom: 24px;
}

.ledger-title {
  font-size: 32px;
  font-weight: 500;
  line-height: 1.15;
  color: var(--color-primary);
  margin-bottom: 6px;
}

.ledger-intro {
  font-size: 14px;
  line-height: 1.5;
  color: var(--color-on-surface-variant);
  margin-bottom: 16px;
}

.ledger-search-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.ledger-search-bar {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  background-color: var(--color-card-bg);
  border: 1px solid rgba(115, 120, 116, 0.4);
  border-radius: 9999px;
  padding: 8px 14px;
  box-shadow: 0 1px 4px rgba(27, 46, 36, 0.08);
}

.search-icon {
  font-size: 18px;
  color: var(--color-secondary);
}

.ledger-search-input {
  flex: 1;
  min-width: 0;
  background: transparent;
  border: none;
  outline: none;
  font-size: 12px;
  color: var(--color-primary);
}

.clear-btn {
  background: none;
  border: none;
  color: var(--color-on-surface-variant);
  cursor: pointer;
  padding: 2px;
  display: flex;
  align-items: center;
}

.ledger-filter-btn {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 9999px;
  background-color: var(--color-card-bg);
  border: 1px solid rgba(115, 120, 116, 0.4);
  color: var(--color-primary);
  box-shadow: 0 1px 4px rgba(27, 46, 36, 0.08);
  cursor: pointer;
  transition: all 0.2s ease;
}

.ledger-filter-btn:hover,
.ledger-filter-btn.active {
  border-color: var(--color-secondary);
}

.ledger-filter-btn-text {
  font-size: 11px;
  text-transform: uppercase;
  font-weight: 600;
  letter-spacing: 0.05em;
  white-space: nowrap;
}

.ledger-filter-badge {
  width: 16px;
  height: 16px;
  border-radius: 9999px;
  background-color: var(--color-secondary);
  color: #ffffff;
  font-size: 9px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.entries-stream {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.ledger-sync-banner {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 8px 12px;
  border-radius: 6px;
  background-color: var(--color-surface-container-low, #f7f0e2);
  border: 1px solid rgba(27, 46, 36, 0.14);
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 48px 16px;
  text-align: center;
  color: var(--color-on-surface-variant);
  font-size: 12px;
}

.ledger-card {
  background-color: var(--color-card-bg);
  border: 1px solid var(--color-card-border);
  border-radius: 8px;
  overflow: hidden;
  box-shadow: var(--color-card-shadow);
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;
}

.ledger-card:hover {
  transform: translateY(-2px);
  border-color: var(--color-secondary);
  box-shadow: 0 8px 24px rgba(27, 46, 36, 0.14);
}

.ledger-card.field-pass-card {
  background-color: #fffbf0;
  border-color: rgba(212, 163, 56, 0.62);
  border-top: 3px solid #d4a338;
  box-shadow: 0 6px 20px rgba(140, 102, 20, 0.12);
}

.hero-field-pass-seal {
  position: absolute;
  top: 10px;
  right: 10px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background-color: rgba(27, 46, 36, 0.92);
  border: 1px solid #d4a338;
  color: #f5d27a;
  padding: 3px 8px;
  border-radius: 9999px;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.hero-field-pass-seal .seal-icon {
  font-size: 12px;
}

.tag-pill.quiet-pill {
  background-color: rgba(212, 163, 56, 0.16);
  border-color: rgba(212, 163, 56, 0.55);
}

.card-hero-wrap {
  position: relative;
  width: 100%;
  height: 160px;
  overflow: hidden;
  background-color: var(--color-surface-container);
}

.card-hero-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.3s ease;
}

.ledger-card:hover .card-hero-img {
  transform: scale(1.03);
}

.hero-overlay-tag {
  position: absolute;
  top: 10px;
  left: 10px;
  background-color: rgba(27, 46, 36, 0.88);
  backdrop-filter: blur(6px);
  color: #ffffff;
  padding: 3px 8px;
  border-radius: 4px;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.card-content {
  padding: 16px;
}

.meta-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 10px;
  color: var(--color-on-surface-variant);
  margin-bottom: 6px;
  flex-wrap: wrap;
}

.meta-date {
  color: var(--color-secondary);
  font-weight: 600;
}

.meta-sep {
  opacity: 0.5;
}

.card-headline {
  font-size: 20px;
  font-weight: 500;
  line-height: 1.25;
  color: var(--color-primary);
  margin-bottom: 8px;
}

.card-excerpt {
  font-size: 13px;
  line-height: 1.5;
  color: var(--color-on-surface-variant);
  margin-bottom: 12px;
}

.card-tags-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 14px;
}

.tag-pill {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  background-color: rgba(231, 226, 214, 0.7);
  border: 1px solid rgba(194, 200, 194, 0.4);
  border-radius: 4px;
  font-size: 9px;
  text-transform: uppercase;
  color: var(--color-primary);
}

.tag-icon {
  font-size: 12px;
  color: var(--color-secondary);
}

.card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border-top: 1px solid rgba(115, 120, 116, 0.15);
  padding-top: 10px;
  margin-top: 6px;
}

.read-action {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  white-space: nowrap;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--color-secondary);
  transition: transform 0.15s ease;
}

.ledger-card:hover .read-action {
  transform: translateX(2px);
}

.coord-tag {
  font-size: 9px;
  color: rgba(115, 120, 116, 0.7);
  letter-spacing: 0.05em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ledger-card--video {
  border-color: rgba(217, 83, 30, 0.35);
  border-left: 4px solid var(--color-secondary);
}

.hero-video-badge {
  position: absolute;
  top: 10px;
  right: 10px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 4px;
  background-color: rgba(217, 83, 30, 0.94);
  color: #fef9ed;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.hero-play-emblem {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 44px;
  height: 44px;
  border-radius: 9999px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: rgba(254, 249, 237, 0.92);
  color: var(--color-primary);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.28);
  transition: transform 0.15s ease, background-color 0.15s ease, color 0.15s ease;
}

.ledger-card--video:hover .hero-play-emblem {
  transform: translate(-50%, -50%) scale(1.08);
  background-color: var(--color-secondary);
  color: #fef9ed;
}

.meta-film-tag {
  color: var(--color-secondary);
  font-weight: 700;
  letter-spacing: 0.06em;
}

/* Locked Quiet Dispatch Teaser Card */
.locked-teaser-card {
  position: relative;
}

.locked-body-stage {
  position: relative;
  overflow: hidden;
}

.locked-filler-blur {
  filter: blur(5.5px);
  -webkit-user-select: none;
  user-select: none;
  pointer-events: none;
  opacity: 0.68;
}

.locked-banner-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: linear-gradient(
    180deg,
    rgba(248, 244, 232, 0.35) 0%,
    rgba(248, 244, 232, 0.72) 50%,
    rgba(248, 244, 232, 0.85) 100%
  );
}

.locked-banner-card {
  width: 100%;
  max-width: 390px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 8px;
  padding: 16px 18px;
  border-radius: 10px;
  background: rgba(24, 42, 33, 0.94);
  border: 1px solid rgba(212, 163, 56, 0.72);
  box-shadow: 0 10px 26px rgba(17, 30, 23, 0.28);
  color: #f8f4e8;
}

.locked-banner-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: #f3d078;
}

.locked-banner-icon {
  font-size: 13px;
}

.locked-banner-copy {
  margin: 0;
  font-size: 13px;
  line-height: 1.45;
  color: rgba(248, 244, 232, 0.9);
}

.locked-unlock-btn {
  margin-top: 2px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 9999px;
  border: 1px solid rgba(243, 208, 120, 0.85);
  background: linear-gradient(135deg, #d4a338 0%, #b88522 100%);
  color: #16241c;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  cursor: pointer;
  transition: transform 0.15s ease, filter 0.15s ease;
}

.locked-unlock-btn:hover {
  transform: translateY(-1px);
  filter: brightness(1.06);
}
</style>
