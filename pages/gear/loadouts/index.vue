<script setup lang="ts">
import { ref, computed } from 'vue'
import type { LoadoutKit } from '~/utils/gearKitTransformers'
import { useNitfCms } from '~/composables/useNitfCms'
import { getLoadoutPath } from '~/utils/gearLedger'
import GearLedgerShell from '~/components/gear/GearLedgerShell.vue'
import LoadingSpinner from '~/components/atoms/LoadingSpinner.vue'

const { gearItems, gearInsights, loadoutKits, isLoading: isCmsLoading, error: cmsError, fetchGear } = useNitfCms()

const { pending: isGearPending } = await useAsyncData('nitf-gear-loadouts', () => fetchGear())
const isGearLoading = computed(() => Boolean(isGearPending?.value || isCmsLoading.value))

import { buildCanonicalUrl } from '~/utils/seo'

const siteUrl =
  (typeof useRuntimeConfig === 'function' ? (useRuntimeConfig().public?.siteUrl as string) : '') ||
  'https://nerdintheforest.com'
const loadoutsCanonicalUrl = buildCanonicalUrl(siteUrl, '/gear/loadouts')

useHead({
  title: 'Field Loadouts — Gear Ledger | Nerd in the Forest',
  link: [{ rel: 'canonical', href: loadoutsCanonicalUrl }],
  meta: [
    {
      name: 'description',
      content: 'Seasonal Pirkanmaa & Finnish hiking packing manifests (retkeilyvarusteet), base weights, and carried backcountry kits.'
    },
    { property: 'og:title', content: 'Field Loadouts — Gear Ledger | Nerd in the Forest' },
    { property: 'og:description', content: 'Seasonal backcountry packing manifests and base weights for Finland hiking.' },
    { property: 'og:type', content: 'website' },
    { property: 'og:url', content: loadoutsCanonicalUrl },
    { property: 'og:site_name', content: 'Nerd in the Forest' }
  ]
})

type LoadoutSeasonFilter = 'SPRING' | 'SUMMER' | 'AUTUMN' | 'WINTER'
interface SeasonFilterStop {
  id: LoadoutSeasonFilter
  name: string
  icon: string
}

const loadoutSeasonFilters: SeasonFilterStop[] = [
  { id: 'SPRING', name: 'Spring', icon: 'eco' },
  { id: 'SUMMER', name: 'Summer', icon: 'wb_sunny' },
  { id: 'AUTUMN', name: 'Autumn', icon: 'forest' },
  { id: 'WINTER', name: 'Winter', icon: 'ac_unit' }
]

const selectedLoadoutSeasons = ref<LoadoutSeasonFilter[]>([])

function isLoadoutSeasonSelected(season: LoadoutSeasonFilter): boolean {
  return selectedLoadoutSeasons.value.includes(season)
}

const filteredLoadoutKits = computed<LoadoutKit[]>(() => {
  if (selectedLoadoutSeasons.value.length === 0) {
    return loadoutKits.value
  }
  return loadoutKits.value.filter(k =>
    selectedLoadoutSeasons.value.includes(k.season as LoadoutSeasonFilter)
  )
})

function toggleLoadoutSeason(season: LoadoutSeasonFilter) {
  if (selectedLoadoutSeasons.value.includes(season)) {
    selectedLoadoutSeasons.value = selectedLoadoutSeasons.value.filter(s => s !== season)
  } else {
    selectedLoadoutSeasons.value = [...selectedLoadoutSeasons.value, season]
  }
}

function clearLoadoutSeasons() {
  selectedLoadoutSeasons.value = []
}

function getKitItemsCount(kit: LoadoutKit): number {
  if (kit.totalItemsCount != null) return kit.totalItemsCount
  let count = 0
  kit.categories.forEach(c => {
    count += c.items.length
  })
  return count
}
</script>

<template>
  <GearLedgerShell
    :insights-count="gearInsights.length"
    :gear-items-count="gearItems.length"
    :loadouts-count="loadoutKits.length"
    :show-submode-bar="true"
  >
    <main class="loadouts-view">
      <div class="season-selector-widget">
        <!-- Single-Row Multi-Select Season Toggle Pills -->
        <div class="season-pills-bar font-mono" role="group" aria-label="Filter loadouts by season">
          <button
            v-for="s in loadoutSeasonFilters"
            :key="s.id"
            :class="['season-pill-btn', { active: isLoadoutSeasonSelected(s.id) }]"
            type="button"
            :aria-pressed="isLoadoutSeasonSelected(s.id)"
            @click="toggleLoadoutSeason(s.id)"
          >
            <span class="material-symbols-outlined season-pill-icon">{{ s.icon }}</span>
            <span>{{ s.name }}</span>
          </button>
        </div>

        <!-- Responsive Loadout Cards Grid -->
        <div v-if="filteredLoadoutKits.length > 0" class="loadout-listing-grid">
          <NuxtLink
            v-for="kit in filteredLoadoutKits"
            :key="kit.id"
            :to="getLoadoutPath(kit)"
            class="loadout-browser-card"
          >
            <div v-if="kit.cardImage || kit.heroImage || kit.gallery?.[0]?.thumbnailUrl || kit.gallery?.[0]?.url" class="loadout-card-media">
              <img
                :src="kit.cardImage || kit.heroImage || kit.gallery?.[0]?.thumbnailUrl || kit.gallery?.[0]?.url"
                :srcset="kit.heroSrcset || kit.gallery?.[0]?.srcset"
                sizes="(max-width: 640px) 100vw, 420px"
                :alt="kit.title"
                class="loadout-card-img"
                loading="lazy"
                decoding="async"
              />
            </div>
            <div class="loadout-card-content">
              <div class="loadout-card-body">
                <div class="loadout-card-top font-mono">
                  <span class="loadout-card-season">{{ kit.season }}</span>
                  <span v-if="kit.tempRange" class="loadout-card-temp">{{ kit.tempRange }}</span>
                </div>
                <div class="loadout-card-title font-serif">{{ kit.title }}</div>
                <p v-if="kit.subtitle" class="loadout-card-subtitle font-serif">
                  {{ kit.subtitle }}
                </p>
              </div>
              <div class="loadout-card-footer font-mono">
                <div class="loadout-card-meta">
                  <strong>{{ kit.baseWeightKg.toFixed(2) }} KG</strong>
                  <span>•</span>
                  <span>{{ getKitItemsCount(kit) }} {{ getKitItemsCount(kit) === 1 ? 'ITEM' : 'ITEMS' }}</span>
                </div>
                <span class="loadout-card-inspect">
                  <span>INSPECT</span>
                  <span class="material-symbols-outlined text-[13px]" aria-hidden="true">arrow_forward</span>
                </span>
              </div>
            </div>
          </NuxtLink>
        </div>

        <div v-else-if="isGearLoading" class="insights-empty-state font-mono">
          <LoadingSpinner size="lg" tone="pine" label="LOADING FIELD LOADOUTS..." />
        </div>

        <div v-else class="insights-empty-state font-mono">
          <span class="material-symbols-outlined empty-icon">backpack</span>
          <p class="empty-title">
            {{
              loadoutKits.length === 0
                ? (cmsError ? 'UNABLE TO REACH BASECAMP CMS' : 'NO FIELD LOADOUTS PUBLISHED YET')
                : 'NO LOADOUTS MATCH SELECTED SEASONS'
            }}
          </p>
          <p class="empty-sub font-serif">
            {{
              loadoutKits.length === 0
                ? (cmsError
                    ? 'Expedition packing manifests will sync once CMS connectivity returns.'
                    : 'Seasonal packing manifests will appear here once published.')
                : 'Clear season filters to view all available packing manifests.'
            }}
          </p>
          <button
            v-if="loadoutKits.length > 0"
            type="button"
            class="reset-filter-btn font-mono"
            @click="clearLoadoutSeasons"
          >
            SHOW ALL SEASONS
          </button>
        </div>
      </div>
    </main>
  </GearLedgerShell>
</template>

<style scoped>
.season-selector-widget {
  background-color: #ffffff;
  border: 1.5px solid rgba(27, 46, 36, 0.2);
  border-radius: 8px;
  padding: 12px 14px;
  margin-bottom: 16px;
  box-shadow: 0 2px 8px rgba(27, 46, 36, 0.06);
}

.season-pills-bar {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}

.season-pill-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-width: 0;
  height: 32px;
  padding: 0 8px;
  border-radius: 9999px;
  border: 1px solid rgba(27, 46, 36, 0.22);
  background-color: #f5f0e5;
  color: #2f3e35;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  white-space: nowrap;
  cursor: pointer;
  transition: all 0.15s ease;
}

@media (max-width: 480px) {
  .season-pills-bar {
    gap: 5px;
  }

  .season-pill-btn {
    height: 30px;
    padding: 0 5px;
    gap: 3px;
    font-size: 9px;
    letter-spacing: 0.03em;
  }
}

.season-pill-btn:hover:not(.active) {
  background-color: #ebe3d2;
  border-color: rgba(27, 46, 36, 0.45);
  color: #111f18;
}

.season-pill-btn.active {
  background-color: #1b2e24;
  border-color: #1b2e24;
  color: #ffffff;
}

.season-pill-icon {
  font-size: 14px;
  color: #d9531e;
}

.season-pill-btn.active .season-pill-icon {
  color: #ff7a45;
}

.loadout-listing-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 12px;
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid rgba(27, 46, 36, 0.12);
}

.loadout-browser-card {
  width: 100%;
  min-height: 120px;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  text-align: left;
  text-decoration: none;
  padding: 0;
  overflow: hidden;
  border-radius: 6px;
  border: 1.5px solid rgba(27, 46, 36, 0.18);
  background-color: #f8f4ec;
  cursor: pointer;
  transition: all 0.16s ease;
}

.loadout-card-media {
  width: 100%;
  height: 112px;
  background-color: #13221a;
  overflow: hidden;
  border-bottom: 1px solid rgba(27, 46, 36, 0.14);
}

.loadout-card-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.25s ease;
}

.loadout-browser-card:hover .loadout-card-img {
  transform: scale(1.03);
}

.loadout-card-content {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px 14px;
}

.loadout-browser-card:hover {
  background-color: #ffffff;
  border-color: #d9531e;
  box-shadow: 0 4px 12px rgba(27, 46, 36, 0.08);
  transform: translateY(-1px);
}

.loadout-card-body {
  display: flex;
  flex-direction: column;
  gap: 5px;
  width: 100%;
}

.loadout-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  font-size: 9.5px;
}

.loadout-card-season {
  font-weight: 700;
  color: #d9531e;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.loadout-card-temp {
  color: #3f4d44;
  font-weight: 700;
}

.loadout-card-title {
  font-size: 16px;
  font-weight: 600;
  color: #111f18;
  line-height: 1.25;
  width: 100%;
}

.loadout-card-subtitle {
  margin: 0;
  font-size: 13px;
  line-height: 1.4;
  color: #3f4d44;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.loadout-card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px dashed rgba(27, 46, 36, 0.14);
}

.loadout-card-meta {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 10px;
  color: #3f4d44;
}

.loadout-card-meta strong {
  color: #111f18;
}

.loadout-card-inspect {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #1b2e24;
  transition: color 0.15s ease, transform 0.15s ease;
}

.loadout-browser-card:hover .loadout-card-inspect {
  color: #d9531e;
  transform: translateX(2px);
}

.insights-empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 10px;
  padding: 36px 20px;
  margin-top: 14px;
  border-radius: 6px;
  background-color: #f8f4ec;
  border: 1px dashed rgba(27, 46, 36, 0.2);
}

.empty-icon {
  font-size: 32px;
  color: rgba(27, 46, 36, 0.45);
}

.empty-title {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #1b2e24;
}

.empty-sub {
  font-size: 13px;
  color: #526056;
  max-width: 340px;
}

.reset-filter-btn {
  margin-top: 6px;
  padding: 8px 16px;
  border-radius: 6px;
  background-color: #1b2e24;
  color: #ffffff;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  cursor: pointer;
}
</style>
