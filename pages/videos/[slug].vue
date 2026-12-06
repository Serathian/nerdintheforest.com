<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { resolveGearOutboundLink } from '~/utils/formatters'
import type { GearItem, Loadout, Location, VideoDossier } from '~/types/models'

const route = useRoute()
const slug = computed(() => String(route.params.slug || ''))
const { videos, fetchVideos, fetchVideoBySlug } = useNitfCms()

const { data: asyncVideo } = await useAsyncData(
  `video-dossier-${slug.value}`,
  async () => {
    await fetchVideos()
    return await fetchVideoBySlug(slug.value)
  },
  { watch: [slug] }
)

const currentVideo = computed<VideoDossier | null>(() => {
  return asyncVideo.value || videos.value.find(v => v.slug === slug.value || v.id === slug.value) || null
})

const linkedLocations = computed<Location[]>(() => {
  return (currentVideo.value?.locations || []).filter((l): l is Location => typeof l === 'object' && l !== null)
})

const linkedGearItems = computed<GearItem[]>(() => {
  return (currentVideo.value?.gearItems || []).filter((g): g is GearItem => typeof g === 'object' && g !== null)
})

const linkedLoadout = computed<Loadout | null>(() => {
  const ref = currentVideo.value?.loadout
  return ref && typeof ref === 'object' ? (ref as Loadout) : null
})

const hasRouteProfile = computed(() => {
  return Boolean(currentVideo.value?.trailGeometry && currentVideo.value.trailGeometry.length > 1)
})

const contentParagraphs = computed<string[]>(() => {
  const raw = currentVideo.value?.content
  if (!raw) return []
  return Array.isArray(raw) ? raw : raw.split('\n\n').filter(Boolean)
})

useHead(() => ({
  title: currentVideo.value ? `${currentVideo.value.title} — Field Film Dossier` : 'Field Film Dossier — Nerd in the Forest'
}))
</script>

<template>
  <main class="video-dossier-page">
    <nav class="dossier-breadcrumb font-mono">
      <NuxtLink to="/videos" class="back-link">
        <span class="material-symbols-outlined text-[15px]" aria-hidden="true">arrow_back</span>
        <span>ALL FIELD FILMS</span>
      </NuxtLink>
    </nav>

    <div v-if="!currentVideo" class="dossier-missing font-mono">
      Video dossier not found.
    </div>

    <article v-else class="dossier-article">
      <header class="dossier-header">
        <div class="dossier-kicker font-mono">YOUTUBE FIELD DOSSIER</div>
        <h1 class="dossier-title font-serif">{{ currentVideo.title }}</h1>
        <p class="dossier-summary">{{ currentVideo.summary }}</p>
      </header>

      <YouTubeEmbed
        :youtube-id="currentVideo.youtubeId"
        :youtube-url="currentVideo.youtubeUrl"
        :title="currentVideo.title"
        :poster-image="typeof currentVideo.heroImage === 'string' ? currentVideo.heroImage : currentVideo.heroImage?.url"
      />

      <!-- Trail Telemetry Strip -->
      <section
        v-if="currentVideo.distanceKm != null || currentVideo.elevationGainM != null || currentVideo.durationHours != null || currentVideo.gpxUrl"
        class="telemetry-strip font-mono"
      >
        <div v-if="currentVideo.distanceKm != null" class="telemetry-cell">
          <span class="t-label">DISTANCE</span>
          <span class="t-val">{{ currentVideo.distanceKm }} KM</span>
        </div>
        <div v-if="currentVideo.elevationGainM != null" class="telemetry-cell">
          <span class="t-label">ELEVATION GAIN</span>
          <span class="t-val">+{{ currentVideo.elevationGainM }} M</span>
        </div>
        <div v-if="currentVideo.elevationLossM != null" class="telemetry-cell">
          <span class="t-label">ELEVATION LOSS</span>
          <span class="t-val">-{{ currentVideo.elevationLossM }} M</span>
        </div>
        <div v-if="currentVideo.durationHours != null" class="telemetry-cell">
          <span class="t-label">DURATION</span>
          <span class="t-val">{{ currentVideo.durationHours }} HRS</span>
        </div>
        <a
          v-if="currentVideo.gpxUrl"
          :href="currentVideo.gpxUrl"
          download
          class="gpx-download-btn"
        >
          <span class="material-symbols-outlined text-[15px]" aria-hidden="true">download</span>
          <span>DOWNLOAD GPX</span>
        </a>
      </section>

      <!-- Elevation Profile when GPX trail geometry is present -->
      <section v-if="hasRouteProfile" class="dossier-section">
        <h2 class="section-heading font-mono">GPX ELEVATION PROFILE</h2>
        <ElevationProfile :coordinates="currentVideo.trailGeometry || []" />
      </section>

      <!-- Linked Locations -->
      <section v-if="linkedLocations.length > 0" class="dossier-section">
        <h2 class="section-heading font-mono">SURVEYED LOCATIONS</h2>
        <div class="linked-grid">
          <NuxtLink
            v-for="loc in linkedLocations"
            :key="loc.id"
            :to="`/locations/${loc.slug}`"
            class="linked-card font-mono"
          >
            <span class="linked-cat">{{ loc.category.toUpperCase() }}</span>
            <span class="linked-name font-serif">{{ loc.name }}</span>
          </NuxtLink>
        </div>
      </section>

      <!-- Featured Gear & Affiliate Links -->
      <section v-if="linkedGearItems.length > 0 || linkedLoadout" class="dossier-section">
        <h2 class="section-heading font-mono">FEATURED GEAR &amp; LOADOUT</h2>
        <div v-if="linkedLoadout" class="loadout-banner font-mono">
          <span>CARRIED LOADOUT: <strong>{{ linkedLoadout.title }}</strong> ({{ linkedLoadout.tempRange }})</span>
          <NuxtLink to="/gear" class="loadout-link">OPEN IN GEAR LEDGER →</NuxtLink>
        </div>
        <ul v-if="linkedGearItems.length > 0" class="gear-list">
          <li v-for="item in linkedGearItems" :key="item.id" class="gear-row">
            <div>
              <strong class="font-serif">{{ item.brand }} {{ item.name }}</strong>
              <div v-if="item.specNote" class="gear-spec font-mono">{{ item.specNote }}</div>
            </div>
            <a
              v-if="resolveGearOutboundLink(item)"
              :href="resolveGearOutboundLink(item)?.url"
              :rel="resolveGearOutboundLink(item)?.rel"
              target="_blank"
              class="gear-outbound font-mono"
            >
              {{ resolveGearOutboundLink(item)?.label }}
            </a>
          </li>
        </ul>
      </section>

      <!-- Field Notes -->
      <section v-if="contentParagraphs.length > 0" class="dossier-section">
        <h2 class="section-heading font-mono">FIELD NOTES</h2>
        <div class="notes-body">
          <p v-for="(p, idx) in contentParagraphs" :key="idx">{{ p }}</p>
        </div>
      </section>
    </article>
  </main>
</template>

<style scoped>
.video-dossier-page {
  max-width: 920px;
  margin: 0 auto;
  padding: 4.25rem 1.25rem 5rem;
}

.dossier-breadcrumb {
  margin-bottom: 1.25rem;
}

.back-link {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.75rem;
  color: var(--color-primary);
  text-decoration: none;
}

.dossier-header {
  margin-bottom: 1.5rem;
}

.dossier-kicker {
  font-size: 0.72rem;
  letter-spacing: 0.08em;
  color: var(--color-secondary);
  margin-bottom: 0.35rem;
}

.dossier-title {
  font-size: clamp(1.75rem, 3vw, 2.4rem);
  color: var(--color-primary);
  margin: 0 0 0.5rem;
}

.dossier-summary {
  color: var(--color-outline);
  margin: 0;
}

.telemetry-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem;
  margin: 1.25rem 0;
  padding: 0.85rem 1rem;
  border: 1px dashed rgba(27, 46, 36, 0.25);
  border-radius: 4px;
  background: rgba(254, 249, 237, 0.75);
}

.telemetry-cell {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.t-label {
  font-size: 0.62rem;
  color: var(--color-outline);
}

.t-val {
  font-size: 0.82rem;
  font-weight: 700;
  color: var(--color-primary);
}

.gpx-download-btn {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.45rem 0.75rem;
  border-radius: 3px;
  background: var(--color-primary);
  color: #fef9ed;
  font-size: 0.72rem;
  font-weight: 700;
  text-decoration: none;
}

.dossier-section {
  margin-top: 2rem;
}

.section-heading {
  font-size: 0.75rem;
  letter-spacing: 0.08em;
  color: var(--color-secondary);
  margin: 0 0 0.75rem;
}

.linked-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 0.75rem;
}

.linked-card {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  padding: 0.75rem;
  border: 1px solid rgba(27, 46, 36, 0.2);
  border-radius: 4px;
  text-decoration: none;
  color: inherit;
}

.linked-cat {
  font-size: 0.65rem;
  color: var(--color-secondary);
}

.linked-name {
  font-size: 1rem;
  color: var(--color-primary);
}

.loadout-banner {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  margin-bottom: 0.75rem;
  border: 1px solid rgba(27, 46, 36, 0.2);
  border-radius: 4px;
  font-size: 0.75rem;
}

.loadout-link {
  color: var(--color-secondary);
  text-decoration: none;
  font-weight: 700;
}

.gear-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.gear-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.75rem;
  border: 1px solid rgba(27, 46, 36, 0.16);
  border-radius: 4px;
}

.gear-spec {
  font-size: 0.72rem;
  color: var(--color-outline);
}

.gear-outbound {
  padding: 0.35rem 0.65rem;
  border: 1px solid rgba(27, 46, 36, 0.28);
  border-radius: 3px;
  font-size: 0.7rem;
  font-weight: 700;
  color: var(--color-primary);
  text-decoration: none;
  white-space: nowrap;
}

.notes-body {
  line-height: 1.7;
  color: var(--color-primary);
}
</style>
