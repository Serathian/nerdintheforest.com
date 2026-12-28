<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { GearInsight } from '~/utils/gearKitTransformers'
import { useNitfCms } from '~/composables/useNitfCms'
import {
  LOCKER_CATEGORY_KEYWORDS,
  getGearItemProductPath,
  getGearReviewPath,
  resolveLegacyGearRedirect
} from '~/utils/gearLedger'
import GearLedgerShell from '~/components/gear/GearLedgerShell.vue'
import LoadingSpinner from '~/components/atoms/LoadingSpinner.vue'

const route = useRoute()
const router = useRouter()

const { gearItems, gearInsights, loadoutKits, isLoading: isCmsLoading, error: cmsError, fetchGear } = useNitfCms()

const { pending: isGearPending } = await useAsyncData('nitf-gear-ledger', () => fetchGear())
const isGearLoading = computed(() => Boolean(isGearPending?.value || isCmsLoading.value))

const initialLegacyRedirect = resolveLegacyGearRedirect(route.query, {
  insights: gearInsights.value,
  loadouts: loadoutKits.value
})
if (initialLegacyRedirect) {
  await navigateTo(initialLegacyRedirect, { replace: true })
}

import { buildCanonicalUrl } from '~/utils/seo'

const siteUrl =
  (typeof useRuntimeConfig === 'function' ? (useRuntimeConfig().public?.siteUrl as string) : '') ||
  'https://nerdintheforest.com'
const gearCanonicalUrl = buildCanonicalUrl(siteUrl, '/gear')

useHead({
  title: 'Gear Reviews & Insights — Pirkanmaa Hiking & Retkeily | Nerd in the Forest',
  link: [{ rel: 'canonical', href: gearCanonicalUrl }],
  meta: [
    {
      name: 'description',
      content: 'Tested backcountry equipment inventory, durability observations, and Finnish retkeily & hiking gear reviews.'
    },
    { property: 'og:title', content: 'Gear Reviews & Insights — Nerd in the Forest' },
    { property: 'og:description', content: 'Surveyed backcountry equipment reviews and durability logs from Pirkanmaa & Finland.' },
    { property: 'og:type', content: 'website' },
    { property: 'og:url', content: gearCanonicalUrl },
    { property: 'og:site_name', content: 'Nerd in the Forest' }
  ]
})

const selectedInsightCategory = ref('ALL')
const insightSearchQuery = ref('')
const selectedGearItemFilter = ref<string | null>(
  route.query.gearItem ? String(route.query.gearItem) : null
)
const DEFAULT_GEAR_HERO_IMAGE = 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&w=1000&q=80'

const GEAR_CATEGORY_FILTERS = [
  { id: 'PACK', label: 'Packs & Carry' },
  { id: 'SLEEP', label: 'Bags, Quilts & Pads' },
  { id: 'SHELTER', label: 'Tents & Shelters' },
  { id: 'COOK', label: 'Stoves & Cookware' },
  { id: 'WATER', label: 'Filters & Hydration' },
  { id: 'APPAREL', label: 'Apparel & Footwear' },
  { id: 'NAVIGATION & TOOLS', label: 'Tools & Navigation' },
  { id: 'ELECTRONICS', label: 'Power & Electronics' },
  { id: 'FIELD REPAIR & HYGIENE', label: 'Repair & Hygiene' }
]

const insightCategories = [
  { id: 'ALL', label: 'All Gear' },
  ...GEAR_CATEGORY_FILTERS
]

const CATEGORY_KEYWORDS = LOCKER_CATEGORY_KEYWORDS

function getInsightGearCategory(insight: GearInsight): string {
  if (insight.gearCategoryLabel) return insight.gearCategoryLabel
  const catTelemetry = insight.telemetry?.find(t => t.label === 'CATEGORY')
  return catTelemetry?.value || ''
}

const selectedGearItemFilterName = computed(() => {
  if (!selectedGearItemFilter.value) return null
  const foundItem = gearItems.value.find(i => String(i.id) === String(selectedGearItemFilter.value))
  if (foundItem) return `${foundItem.brand} ${foundItem.name}`.trim()
  const foundInsight = gearInsights.value.find(i => String(i.gearItemId) === String(selectedGearItemFilter.value))
  return foundInsight?.gearItemName || 'Selected Gear'
})

const filteredInsights = computed<GearInsight[]>(() => {
  const query = insightSearchQuery.value.trim().toLowerCase()
  return gearInsights.value.filter(i => {
    const itemCat = getInsightGearCategory(i)
    const matchesCategory =
      selectedInsightCategory.value === 'ALL' ||
      itemCat === selectedInsightCategory.value ||
      i.category === selectedInsightCategory.value
    const matchesGearItem = !selectedGearItemFilter.value || String(i.gearItemId) === String(selectedGearItemFilter.value)

    if (!matchesCategory || !matchesGearItem) return false
    if (!query) return true

    const keywords = CATEGORY_KEYWORDS[itemCat] || []
    const searchableText = [
      i.title,
      i.gearItemName,
      i.equipmentTested,
      i.summary,
      i.verdict,
      itemCat,
      i.category,
      ...(i.observations || []),
      ...keywords
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()

    return query.split(/\s+/).every(term => searchableText.includes(term))
  })
})

function resetInsightFilters() {
  selectedInsightCategory.value = 'ALL'
  insightSearchQuery.value = ''
  selectedGearItemFilter.value = null
}

const insightFilterRowRef = ref<HTMLElement | null>(null)
const insightScrollPos = ref<'start' | 'mid' | 'end'>('start')

function updateScrollPos(el: HTMLElement | null) {
  if (!el) return
  const maxScroll = el.scrollWidth - el.clientWidth
  let state: 'start' | 'mid' | 'end' = 'start'
  if (maxScroll <= 4) {
    state = 'end'
  } else if (el.scrollLeft <= 6) {
    state = 'start'
  } else if (el.scrollLeft >= maxScroll - 6) {
    state = 'end'
  } else {
    state = 'mid'
  }
  insightScrollPos.value = state
}

function nudgeHorizontalScroll(el: HTMLElement | null, direction: 'left' | 'right' = 'right') {
  if (!el || typeof el.scrollBy !== 'function') return
  const amount = direction === 'right' ? 200 : -200
  el.scrollBy({ left: amount, behavior: 'smooth' })
  setTimeout(() => updateScrollPos(el), 220)
}

function getGearItemPath(gearItemId?: string): string {
  if (!gearItemId) return '/gear/locker'
  const found = gearItems.value.find(i => String(i.id) === String(gearItemId))
  return getGearItemProductPath(found || { id: gearItemId })
}

onMounted(async () => {
  await fetchGear()
  const redirectTarget = resolveLegacyGearRedirect(route.query, {
    insights: gearInsights.value,
    loadouts: loadoutKits.value
  })
  if (redirectTarget) {
    await navigateTo(redirectTarget, { replace: true })
  }
})
</script>

<template>
  <GearLedgerShell
    :insights-count="gearInsights.length"
    :gear-items-count="gearItems.length"
  >
    <main class="insights-view">
      <!-- Insights Header Card (Flush with tab shelf) -->
      <div class="insights-header-card">
        <!-- Telemetry Summary Banner -->
        <div class="insights-telemetry-banner">
          <div class="banner-stat">
            <span class="banner-stat-value font-mono">{{ gearInsights.length }}</span>
            <span class="banner-stat-label font-mono">REVIEWS LOGGED</span>
          </div>
          <div class="banner-divider" />
          <div class="banner-stat">
            <span class="banner-stat-value font-mono">{{ gearItems.length }}</span>
            <span class="banner-stat-label font-mono">GEAR ITEMS</span>
          </div>
        </div>

        <div class="header-card-divider" />

        <!-- Search Bar for Gear Reviews -->
        <div class="insight-search-bar">
          <span class="material-symbols-outlined search-icon">search</span>
          <input
            v-model="insightSearchQuery"
            type="search"
            class="insight-search-input font-mono"
            placeholder="Search tents, sleeping bags, stoves, packs, tools, or brands..."
            aria-label="Search gear reviews"
          />
          <button
            v-if="insightSearchQuery"
            type="button"
            class="insight-search-clear"
            aria-label="Clear search"
            @click="insightSearchQuery = ''"
          >
            <span class="material-symbols-outlined text-[15px]">close</span>
          </button>
        </div>

        <!-- Equipment Category Filter Chips -->
        <div class="filter-scroll-shell">
          <button
            v-if="insightScrollPos !== 'start'"
            type="button"
            class="filter-edge-hint left"
            aria-label="Scroll filters left"
            @click="nudgeHorizontalScroll(insightFilterRowRef, 'left')"
          >
            <span class="material-symbols-outlined">chevron_left</span>
          </button>
          <div
            ref="insightFilterRowRef"
            :class="[
              'insight-filter-chips-row scroll-hint-x',
              {
                'scrolled-mid': insightScrollPos === 'mid',
                'scrolled-end': insightScrollPos === 'end'
              }
            ]"
            @scroll="updateScrollPos(insightFilterRowRef)"
          >
            <button
              v-for="cat in insightCategories"
              :key="cat.id"
              :class="['insight-filter-chip font-mono', { active: selectedInsightCategory === cat.id }]"
              @click="selectedInsightCategory = cat.id"
            >
              {{ cat.label }}
            </button>
          </div>
          <button
            v-if="insightScrollPos !== 'end'"
            type="button"
            class="filter-edge-hint right"
            aria-label="Scroll filters right"
            @click="nudgeHorizontalScroll(insightFilterRowRef, 'right')"
          >
            <span class="material-symbols-outlined">chevron_right</span>
          </button>
        </div>

        <div v-if="selectedGearItemFilter" class="active-gear-filter-banner font-mono">
          <span>Showing reviews for <strong>{{ selectedGearItemFilterName }}</strong></span>
          <button
            type="button"
            class="clear-gear-filter-btn"
            @click="selectedGearItemFilter = null"
          >
            <span>SHOW ALL REVIEWS</span>
            <span class="material-symbols-outlined text-[13px]">close</span>
          </button>
        </div>
      </div>

      <!-- Empty State when no reviews match search/filter -->
      <div v-if="filteredInsights.length === 0 && isGearLoading" class="insights-empty-state font-mono">
        <LoadingSpinner size="lg" tone="pine" label="LOADING GEAR REVIEWS..." />
      </div>

      <div v-else-if="filteredInsights.length === 0" class="insights-empty-state font-mono">
        <span class="material-symbols-outlined empty-icon">manage_search</span>
        <p class="empty-title">
          {{
            gearInsights.length === 0
              ? (cmsError ? 'UNABLE TO REACH BASECAMP CMS' : 'NO GEAR REVIEWS PUBLISHED YET')
              : 'NO GEAR REVIEWS MATCH CURRENT FILTER'
          }}
        </p>
        <p class="empty-sub font-serif">
          {{
            gearInsights.length === 0
              ? (cmsError
                  ? 'Long-term gear reports will load once CMS connectivity is restored.'
                  : 'Long-term equipment field reports will appear here once published.')
              : 'Try searching for another item type (e.g. tent, stove, knife, pack) or reset the equipment filter.'
          }}
        </p>
        <button
          type="button"
          class="reset-filter-btn font-mono"
          @click="resetInsightFilters"
        >
          RESET SEARCH &amp; FILTERS
        </button>
      </div>

      <!-- Insights Stream List -->
      <div v-else class="insights-stream">
        <article
          v-for="insight in filteredInsights"
          :key="insight.id"
          class="ledger-card"
        >
          <!-- Card Thumbnail Hero -->
          <div class="card-hero-wrap">
            <img
              :src="insight.image || DEFAULT_GEAR_HERO_IMAGE"
              :srcset="insight.image ? insight.imageSrcset : undefined"
              sizes="(max-width: 640px) 100vw, 420px"
              :alt="insight.title"
              class="card-hero-img"
              loading="lazy"
              decoding="async"
            />
            <div class="hero-overlay-tag font-mono">
              {{ insight.tag }}
            </div>
          </div>

          <!-- Card Body -->
          <div class="card-content">
            <div class="meta-row font-mono">
              <span class="meta-date">{{ insight.date }}</span>
              <span class="meta-sep">•</span>
              <span class="meta-read">{{ insight.readTime }}</span>
              <span class="meta-sep">•</span>
              <span class="meta-category">{{ insight.category }}</span>
            </div>

            <h2 class="card-headline font-serif">
              <NuxtLink :to="getGearReviewPath(insight)" class="card-stretched-link">
                {{ insight.title }}
              </NuxtLink>
            </h2>

            <p class="card-excerpt font-serif">
              {{ insight.summary }}
            </p>

            <!-- Surveyor Tags / Key Telemetry Widgets -->
            <div class="card-tags-row">
              <span
                v-for="t in insight.telemetry.slice(0, 2)"
                :key="t.label"
                class="tag-pill font-mono"
              >
                <span class="material-symbols-outlined tag-icon">analytics</span>
                <span>{{ t.label }}: <strong>{{ t.value }}</strong></span>
              </span>
              <span class="tag-pill font-mono">
                <span class="material-symbols-outlined tag-icon">timer</span>
                <span>{{ insight.duration }}</span>
              </span>
            </div>

            <!-- Footer Action: Linked Gear Item + Read Review -->
            <div class="card-footer">
              <NuxtLink
                v-if="insight.gearItemId"
                :to="getGearItemPath(insight.gearItemId)"
                class="coord-tag gear-link-chip font-mono"
                title="View this item in My Gear"
              >
                <span class="material-symbols-outlined text-[13px]">backpack</span>
                <span>{{ insight.gearItemName || insight.equipmentTested.split('(')[0].trim() }}</span>
              </NuxtLink>
              <span class="read-action font-mono">
                READ REVIEW <span class="material-symbols-outlined" style="font-size: 14px;">arrow_forward</span>
              </span>
            </div>
          </div>
        </article>
      </div>
    </main>
  </GearLedgerShell>
</template>

<style scoped>
.insights-header-card {
  background-color: var(--color-surface-container-lowest);
  border: 1px solid rgba(115, 120, 116, 0.35);
  border-radius: 8px;
  padding: 16px;
  margin-bottom: 20px;
  box-shadow: 0 2px 8px rgba(27, 46, 36, 0.05);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.header-card-divider {
  width: 100%;
  height: 1px;
  background-color: rgba(115, 120, 116, 0.18);
}

.insights-telemetry-banner {
  display: flex;
  align-items: center;
  justify-content: space-around;
  background-color: var(--color-surface-container-low);
  border: 1px solid rgba(115, 120, 116, 0.2);
  border-radius: 6px;
  padding: 10px 4px;
}

.banner-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}

.banner-stat-value {
  font-size: 16px;
  font-weight: 700;
  color: var(--color-primary);
  letter-spacing: -0.02em;
}

.banner-stat-label {
  font-size: 8px;
  font-weight: 600;
  color: var(--color-on-surface-variant);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.banner-divider {
  width: 1px;
  height: 24px;
  background-color: rgba(115, 120, 116, 0.2);
}

.insight-search-bar {
  position: relative;
  display: flex;
  align-items: center;
  background-color: var(--color-surface-container-low);
  border: 1px solid rgba(115, 120, 116, 0.35);
  border-radius: 6px;
  padding: 0 10px;
  height: 36px;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.insight-search-bar:focus-within {
  border-color: var(--color-primary);
  box-shadow: 0 0 0 2px rgba(27, 46, 36, 0.08);
  background-color: #ffffff;
}

.insight-search-bar .search-icon {
  font-size: 16px;
  color: var(--color-on-surface-variant);
  margin-right: 8px;
  flex-shrink: 0;
}

.insight-search-input {
  width: 100%;
  border: none;
  background: transparent;
  font-size: 11px;
  color: var(--color-primary);
  outline: none;
}

.insight-search-input::placeholder {
  color: var(--color-on-surface-variant);
  opacity: 0.75;
}

.insight-search-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 9999px;
  border: none;
  background: rgba(27, 46, 36, 0.08);
  color: var(--color-primary);
  cursor: pointer;
  flex-shrink: 0;
  margin-left: 6px;
}

.insight-search-clear:hover {
  background: rgba(217, 83, 30, 0.15);
  color: var(--color-secondary);
}

.insights-empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 36px 20px;
  background-color: var(--color-surface-container-lowest);
  border: 1px dashed rgba(115, 120, 116, 0.4);
  border-radius: 8px;
  gap: 8px;
}

.insights-empty-state .empty-icon {
  font-size: 28px;
  color: var(--color-secondary);
}

.insights-empty-state .empty-title {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--color-primary);
}

.insights-empty-state .empty-sub {
  font-size: 13px;
  color: var(--color-on-surface-variant);
  max-width: 380px;
}

.reset-filter-btn {
  margin-top: 6px;
  padding: 6px 14px;
  border-radius: 9999px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  background-color: var(--color-primary);
  color: #ffffff;
  border: none;
  cursor: pointer;
}

.filter-scroll-shell {
  position: relative;
  display: flex;
  align-items: center;
}

.insight-filter-chips-row {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  gap: 6px;
  overflow-x: auto;
  padding: 2px 20px 2px 0;
  scroll-behavior: smooth;
}

.filter-edge-hint {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 28px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--color-primary);
  opacity: 0.55;
  cursor: pointer;
  transition: opacity 0.15s ease, color 0.15s ease, transform 0.15s ease;
}

.filter-edge-hint .material-symbols-outlined {
  font-size: 16px;
}

.filter-edge-hint.right {
  right: -2px;
}

.filter-edge-hint.left {
  left: -4px;
}

.filter-edge-hint:hover {
  opacity: 1;
  color: var(--color-secondary);
}

.insight-filter-chip {
  flex-shrink: 0;
  height: 30px;
  padding: 0 12px;
  border-radius: 9999px;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  background-color: var(--color-surface-container);
  color: var(--color-on-surface-variant);
  border: 1px solid rgba(115, 120, 116, 0.35);
  cursor: pointer;
  transition: all 0.15s ease;
}

.insight-filter-chip.active {
  background-color: var(--color-primary);
  color: #ffffff;
  border-color: var(--color-primary);
}

.insights-stream {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.ledger-card {
  position: relative;
  display: block;
  text-decoration: none;
  color: inherit;
  background-color: var(--color-card-bg);
  border: 1px solid var(--color-card-border);
  border-radius: 8px;
  overflow: hidden;
  box-shadow: var(--color-card-shadow);
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease;
}

.card-stretched-link {
  color: inherit;
  text-decoration: none;
}

.card-stretched-link::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 1;
}

.ledger-card:hover {
  transform: translateY(-2px);
  border-color: var(--color-secondary);
  box-shadow: 0 8px 24px rgba(27, 46, 36, 0.14);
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
  -webkit-backdrop-filter: blur(6px);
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

.meta-category {
  color: var(--color-primary);
  font-weight: 600;
  text-transform: uppercase;
}

.meta-sep {
  opacity: 0.5;
}

.card-headline {
  font-size: 19px;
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
  background: transparent;
  border: none;
  cursor: pointer;
  padding: 0;
  transition: transform 0.15s ease, color 0.15s ease;
  line-height: 1.2;
}

.ledger-card:hover .read-action {
  transform: translateX(2px);
}

.coord-tag {
  font-size: 9px;
  color: var(--color-lichen-slate);
  letter-spacing: 0.05em;
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.gear-link-chip {
  position: relative;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  text-decoration: none;
  background: rgba(238, 223, 197, 0.35);
  border: 1px solid rgba(115, 120, 116, 0.3);
  border-radius: 4px;
  padding: 3px 8px;
  cursor: pointer;
  color: var(--color-primary);
  font-weight: 600;
  transition: all 0.15s ease;
}

.gear-link-chip:hover {
  border-color: var(--color-secondary);
  color: var(--color-secondary);
  background: rgba(217, 83, 30, 0.08);
}

.active-gear-filter-banner {
  margin-top: 10px;
  padding: 8px 12px;
  border-radius: 6px;
  background-color: rgba(217, 83, 30, 0.08);
  border: 1px solid rgba(217, 83, 30, 0.3);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 10px;
  color: var(--color-primary);
}

.clear-gear-filter-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: #ffffff;
  border: 1px solid rgba(115, 120, 116, 0.35);
  border-radius: 4px;
  padding: 3px 8px;
  font-size: 9px;
  font-weight: 700;
  color: var(--color-primary);
  cursor: pointer;
  transition: all 0.15s ease;
}

.clear-gear-filter-btn:hover {
  border-color: var(--color-secondary);
  color: var(--color-secondary);
}
</style>
