<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useNitfCms } from '~/composables/useNitfCms'
import {
  convertReviewToInsight,
  getMatchingGearSetsForItem,
  getMatchingLoadoutsForItem,
  getMatchingReviewsForItem,
  type GearInsight,
  type GearItemSetRef,
  type LoadoutKit
} from '~/utils/gearKitTransformers'
import LoadoutDetailView from '~/components/gear/LoadoutDetailView.vue'
import {
  getGearItemSubtitle,
  getLoadoutPath,
  getTripsForGearItem,
  resolveAllGearBuyLinks
} from '~/utils/gearLedger'
import { buildCmsImageSrcset, formatWeight, selectCmsImageUrl } from '~/utils/formatters'
import type { GearItem } from '~/types/models'
import LoadingSpinner from '~/components/atoms/LoadingSpinner.vue'

const route = useRoute()
const slug = computed(() => String(route.params.slug || '').trim())

const {
  gearItems,
  gearSets,
  gearReviews,
  gearInsights,
  loadouts,
  loadoutKits,
  dispatches,
  isLoading: isCmsLoading,
  fetchGear
} = useNitfCms()

const { pending: isGearPending } = await useAsyncData(
  `gear-product-${slug.value}`,
  () => fetchGear(),
  { watch: [slug] }
)

const isProductLoading = computed(() => Boolean(isGearPending?.value || isCmsLoading.value))

const resolvedItem = computed<GearItem | null>(() => {
  const key = slug.value
  if (!key) return null
  return (
    gearItems.value.find(
      item => (item.slug && item.slug === key) || String(item.id) === key
    ) || null
  )
})

const lastResolvedItem = ref<GearItem | null>(resolvedItem.value)
watch(resolvedItem, (val) => {
  if (val) {
    lastResolvedItem.value = val
  }
}, { immediate: true })

// Prevent brief "Gear Item Not Found" flash when navigating away from /gear/[slug]
// while route.params.slug clears just before the component unmounts.
const currentItem = computed<GearItem | null>(() => {
  if (!slug.value) return lastResolvedItem.value
  return resolvedItem.value
})

const resolvedLoadout = computed<LoadoutKit | null>(() => {
  if (resolvedItem.value) return null
  const key = slug.value
  if (!key) return null
  return (
    loadoutKits.value.find(
      kit => (kit.slug && kit.slug === key) || String(kit.id) === key
    ) || null
  )
})

const lastResolvedLoadout = ref<LoadoutKit | null>(resolvedLoadout.value)
watch(resolvedLoadout, (val) => {
  if (val) {
    lastResolvedLoadout.value = val
  }
}, { immediate: true })

const currentLoadout = computed<LoadoutKit | null>(() => {
  if (currentItem.value) return null
  if (!slug.value) return lastResolvedLoadout.value
  return resolvedLoadout.value
})

const itemSubtitle = computed(() => {
  if (!currentItem.value) return ''
  return getGearItemSubtitle({
    brand: currentItem.value.brand,
    gearType: currentItem.value.gearType
  })
})

const galleryImages = computed<Array<{ url: string; thumbnailUrl?: string; srcset?: string; caption?: string }>>(() => {
  if (!currentItem.value) return []
  const seen = new Set<string>()
  const list: Array<{ url: string; thumbnailUrl?: string; srcset?: string; caption?: string }> = []

  const hero = selectCmsImageUrl(currentItem.value.image, 'hero')
  if (hero) {
    seen.add(hero)
    list.push({
      url: hero,
      thumbnailUrl: selectCmsImageUrl(currentItem.value.image, 'thumbnail'),
      srcset: buildCmsImageSrcset(currentItem.value.image)
    })
  }

  for (const entry of currentItem.value.gallery || []) {
    const url = selectCmsImageUrl(entry?.image, 'hero')
    if (!url || seen.has(url)) continue
    seen.add(url)
    list.push({
      url,
      thumbnailUrl: selectCmsImageUrl(entry?.image, 'thumbnail'),
      srcset: buildCmsImageSrcset(entry?.image),
      caption: entry.caption
    })
  }

  return list
})

const activeImageIndex = ref(0)
watch(slug, () => {
  activeImageIndex.value = 0
})

const activeImage = computed(() => galleryImages.value[activeImageIndex.value] || galleryImages.value[0] || null)

const itemReviews = computed<GearInsight[]>(() => {
  if (!currentItem.value) return []
  return getMatchingReviewsForItem(currentItem.value, gearReviews.value).map(convertReviewToInsight)
})

const itemLoadouts = computed(() => {
  if (!currentItem.value) return []
  return getMatchingLoadoutsForItem(currentItem.value, loadouts.value, gearSets.value)
})

const itemTrips = computed(() => {
  if (!currentItem.value) return []
  return getTripsForGearItem(currentItem.value, loadouts.value, gearSets.value, dispatches.value)
})

const parentSets = computed<GearItemSetRef[]>(() => {
  if (!currentItem.value) return []
  return getMatchingGearSetsForItem(currentItem.value, gearSets.value)
})

const buyLinks = computed(() => {
  if (!currentItem.value) return []
  return resolveAllGearBuyLinks(currentItem.value)
})

const hasAffiliateLink = computed(() => buyLinks.value.some(link => link.isAffiliate))

const selectedInsight = ref<GearInsight | null>(null)
const isInsightReaderOpen = ref(false)

function openInsight(insight: GearInsight) {
  selectedInsight.value = insight
  isInsightReaderOpen.value = true
}

function closeInsight() {
  isInsightReaderOpen.value = false
  selectedInsight.value = null
}

function formatTripDate(raw?: string): string {
  if (!raw) return ''
  const parsed = new Date(raw)
  if (Number.isNaN(parsed.getTime())) return raw
  return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase()
}

useHead(() => {
  const item = currentItem.value
  if (item) {
    const fullName = `${item.brand} ${item.name}`.trim()
    return {
      title: `${fullName} — Gear Ledger | Nerd in the Forest`,
      meta: [
        {
          name: 'description',
          content: item.notes || item.specNote || `${fullName} (${formatWeight(item.weightGrams)}) field specifications, trips, and kit history.`
        }
      ]
    }
  }

  const kit = currentLoadout.value
  if (kit) {
    return {
      title: `${kit.title} — Field Loadout | Nerd in the Forest`,
      meta: [
        {
          name: 'description',
          content: kit.subtitle || `${kit.season} backcountry packing manifest (${kit.baseWeightKg.toFixed(2)} kg base weight).`
        }
      ]
    }
  }

  return {
    title: 'Gear Entry Not Found — Gear Ledger | Nerd in the Forest'
  }
})
</script>

<template>
  <div class="gear-product-page">
    <div class="gear-product-container">
      <!-- Dedicated Field Loadout View -->
      <main v-if="currentLoadout">
        <LoadoutDetailView
          :loadout="currentLoadout"
          :gear-insights="gearInsights"
          @open-insight="openInsight"
        />
      </main>

      <!-- Loading State -->
      <main v-if="!currentItem && isProductLoading" class="product-empty-card font-mono">
        <LoadingSpinner size="lg" tone="pine" label="LOADING GEAR SPECIFICATIONS..." />
      </main>

      <!-- Not Found State -->
      <main v-else-if="!currentItem" class="product-empty-card font-mono">
        <span class="material-symbols-outlined empty-icon" aria-hidden="true">inventory_2</span>
        <h1 class="empty-title font-serif">Gear Entry Not Found</h1>
        <p class="empty-copy font-serif">
          This piece of equipment or field loadout is not in the active catalog or has been retired.
        </p>
        <NuxtLink to="/gear?tab=gear" class="empty-cta font-mono">
          RETURN TO GEAR LEDGER
        </NuxtLink>
      </main>

      <!-- Gear Item Product Page -->
      <main v-else class="product-dossier">
        <!-- Hero & Media Card -->
        <section class="product-hero-card">
          <div v-if="activeImage" class="product-gallery-block">
            <div class="product-hero-frame">
              <img
                :src="activeImage.url"
                :srcset="activeImage.srcset"
                sizes="(max-width: 768px) 100vw, 800px"
                :alt="activeImage.caption || currentItem.name"
                class="product-hero-image"
                fetchpriority="high"
                decoding="async"
              />
              <p v-if="activeImage.caption" class="product-hero-caption font-serif">
                {{ activeImage.caption }}
              </p>
            </div>

            <div
              v-if="galleryImages.length > 1"
              class="product-thumb-strip"
              role="list"
              aria-label="Product photo gallery"
            >
              <button
                v-for="(img, idx) in galleryImages"
                :key="img.url"
                type="button"
                :class="['product-thumb-btn', { active: idx === activeImageIndex }]"
                :aria-label="`Show photo ${idx + 1} of ${galleryImages.length}`"
                @click="activeImageIndex = idx"
              >
                <img
                  :src="img.thumbnailUrl || img.url"
                  :alt="img.caption || `${currentItem.name} photo ${idx + 1}`"
                  class="product-thumb-img"
                  width="64"
                  height="64"
                  loading="lazy"
                  decoding="async"
                />
              </button>
            </div>
          </div>

          <div class="product-header-body">
            <div class="product-title-row">
              <h1 class="product-title font-serif">{{ currentItem.name }}</h1>
              <span
                v-if="itemLoadouts.length > 0"
                class="status-icon-badge packed"
                title="Packed in a loadout"
                aria-label="Packed in a loadout"
              >
                <span class="material-symbols-outlined" aria-hidden="true">backpack</span>
              </span>
              <span
                v-if="parentSets.length > 0"
                class="status-icon-badge in-kit"
                :title="`In kit: ${parentSets.map(s => s.name).join(', ')}`"
                aria-label="In kit"
              >
                <span class="material-symbols-outlined" aria-hidden="true">layers</span>
              </span>
              <span
                v-if="itemReviews.length > 0"
                class="status-icon-badge reviewed"
                title="Field reviewed"
                aria-label="Field reviewed"
              >
                <span class="material-symbols-outlined" aria-hidden="true">check_circle</span>
              </span>
            </div>

            <p v-if="itemSubtitle" class="product-subtitle font-mono">
              {{ itemSubtitle }}
            </p>

            <div v-if="parentSets.length > 0" class="parent-sets-row font-mono">
              <span class="meta-label">IN KITS:</span>
              <span
                v-for="set in parentSets"
                :key="set.id"
                class="parent-set-chip"
              >
                <span class="material-symbols-outlined icon-xs" aria-hidden="true">layers</span>
                <span>{{ set.name }}</span>
              </span>
            </div>
          </div>

          <!-- High-Contrast Dark Pine Field Telemetry Strip -->
          <div class="product-telemetry-strip font-mono">
            <div class="telemetry-stat">
              <span class="telemetry-label">WEIGHT</span>
              <span class="telemetry-value">{{ formatWeight(currentItem.weightGrams) }}</span>
            </div>
            <div class="telemetry-sep" />
            <div class="telemetry-stat">
              <span class="telemetry-label">TRIPS LOGGED</span>
              <span class="telemetry-value accent">{{ itemTrips.length }}</span>
            </div>
            <div class="telemetry-sep" />
            <div class="telemetry-stat">
              <span class="telemetry-label">IN KITS</span>
              <span class="telemetry-value">{{ parentSets.length }}</span>
            </div>
            <div class="telemetry-sep" />
            <div class="telemetry-stat">
              <span class="telemetry-label">REVIEWS</span>
              <span class="telemetry-value">{{ itemReviews.length }}</span>
            </div>
          </div>
        </section>

        <!-- Technical Specs & Field Notes -->
        <section
          v-if="currentItem.specNote || currentItem.notes"
          class="product-section"
        >
          <h2 class="section-heading font-mono">SPECIFICATIONS &amp; FIELD NOTES</h2>
          <p v-if="currentItem.specNote" class="product-spec-text font-mono">
            {{ currentItem.specNote }}
          </p>
          <p v-if="currentItem.notes" class="product-notes-text font-serif">
            {{ currentItem.notes }}
          </p>
        </section>

        <!-- Where to Buy Links -->
        <section v-if="buyLinks.length > 0" class="product-section">
          <h2 class="section-heading font-mono">WHERE TO BUY</h2>
          <div class="buy-links-list">
            <a
              v-for="link in buyLinks"
              :key="link.url"
              :href="link.url"
              :rel="link.rel"
              target="_blank"
              class="buy-link-card font-mono"
            >
              <span class="buy-link-left">
                <span class="material-symbols-outlined icon-sm" aria-hidden="true">shopping_bag</span>
                <span class="buy-link-label">{{ link.label }}</span>
                <span v-if="link.isAffiliate" class="affiliate-tag">AFFILIATE</span>
              </span>
              <span class="material-symbols-outlined icon-sm" aria-hidden="true">open_in_new</span>
            </a>
          </div>
          <p v-if="hasAffiliateLink" class="affiliate-disclosure font-serif">
            Links marked Affiliate may earn a small commission at no extra cost to you, helping support this independent field atlas.
          </p>
        </section>

        <!-- Field Reviews -->
        <section v-if="itemReviews.length > 0" class="product-section">
          <h2 class="section-heading font-mono">FIELD REVIEWS ({{ itemReviews.length }})</h2>
          <div class="reviews-list">
            <article
              v-for="rev in itemReviews"
              :key="rev.id"
              class="review-summary-card"
            >
              <div class="review-card-meta font-mono">
                <span class="review-topic-tag">{{ rev.category }}</span>
                <span v-if="rev.duration" class="review-duration">{{ rev.duration }}</span>
              </div>
              <h3 class="review-card-title font-serif">{{ rev.title }}</h3>
              <p v-if="rev.summary" class="review-card-summary font-serif">{{ rev.summary }}</p>
              <p v-if="rev.verdict" class="review-card-verdict font-mono">{{ rev.verdict }}</p>
              <button
                type="button"
                class="read-review-btn font-mono"
                @click="openInsight(rev)"
              >
                <span>READ FULL REVIEW</span>
                <span class="material-symbols-outlined icon-xs" aria-hidden="true">arrow_outward</span>
              </button>
            </article>
          </div>
        </section>

        <!-- Trips Carried On -->
        <section class="product-section">
          <h2 class="section-heading font-mono">TRIPS CARRIED ON ({{ itemTrips.length }})</h2>
          <div v-if="itemTrips.length > 0" class="trips-list">
            <NuxtLink
              v-for="trip in itemTrips"
              :key="trip.slug"
              :to="`/dispatches/${trip.slug}`"
              class="trip-row-link"
            >
              <div class="trip-row-info">
                <span class="trip-row-title font-serif">{{ trip.title }}</span>
                <span class="trip-row-meta font-mono">
                  <span v-if="trip.startDate || trip.publishedAt">{{ formatTripDate(trip.startDate || trip.publishedAt) }}</span>
                  <span v-if="trip.distanceKm"> • {{ trip.distanceKm.toFixed(1) }} KM</span>
                </span>
              </div>
              <span class="material-symbols-outlined icon-sm trip-arrow" aria-hidden="true">arrow_forward</span>
            </NuxtLink>
          </div>
          <p v-else class="section-empty font-serif">
            Not yet logged on a published field dispatch.
          </p>
        </section>

        <!-- Packed In Loadouts -->
        <section class="product-section">
          <h2 class="section-heading font-mono">PACKED IN LOADOUTS ({{ itemLoadouts.length }})</h2>
          <div v-if="itemLoadouts.length > 0" class="kits-chip-list">
            <NuxtLink
              v-for="ld in itemLoadouts"
              :key="ld.id"
              :to="getLoadoutPath(ld)"
              class="kit-link-chip font-mono"
            >
              <span class="kit-season">{{ ld.season }}</span>
              <span class="kit-sep">·</span>
              <span class="kit-title">{{ ld.title }}</span>
              <span class="material-symbols-outlined icon-xs" aria-hidden="true">arrow_forward</span>
            </NuxtLink>
          </div>
          <p v-else class="section-empty font-serif">
            Stored in the Equipment Locker — not currently assigned to a field loadout.
          </p>
        </section>
      </main>
    </div>

    <InsightReader
      :insight="selectedInsight"
      :is-open="isInsightReaderOpen"
      :related-insights="itemReviews.filter(r => r.id !== selectedInsight?.id)"
      @close="closeInsight"
      @select-insight="openInsight"
    />
  </div>
</template>

<style scoped>
.gear-product-page {
  min-height: 100vh;
  min-height: 100dvh;
  padding-top: 66px;
  padding-bottom: 96px;
  background-color: var(--color-surface, #f4ecda);
  color: var(--color-on-surface, #1d1c14);
}

.gear-product-container {
  max-width: 680px;
  margin: 0 auto;
  padding: 8px 16px 16px;
}

.product-empty-card {
  background-color: #ffffff;
  border: 1.5px solid rgba(27, 46, 36, 0.24);
  border-radius: 10px;
  padding: 36px 24px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.empty-icon {
  font-size: 32px;
  color: #526056;
}

.empty-title {
  font-size: 24px;
  color: #1b2e24;
  margin: 0;
}

.empty-copy {
  font-size: 14.5px;
  color: #46534b;
  margin: 0 0 8px;
}

.empty-cta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 40px;
  padding: 0 16px;
  border-radius: 6px;
  background-color: #1b2e24;
  color: #faf4e8;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-decoration: none;
}

.empty-cta:hover {
  background-color: #d9531e;
}

.product-dossier {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.product-hero-card {
  background-color: #ffffff;
  border: 1.5px solid rgba(27, 46, 36, 0.24);
  border-radius: 10px;
  overflow: hidden;
  box-shadow: 0 3px 12px rgba(27, 46, 36, 0.07);
}

.product-gallery-block {
  background-color: #f4eee1;
  border-bottom: 1px solid rgba(27, 46, 36, 0.14);
}

.product-hero-frame {
  position: relative;
}

.product-hero-image {
  display: block;
  width: 100%;
  max-height: 360px;
  object-fit: cover;
}

.product-hero-caption {
  margin: 0;
  padding: 8px 16px;
  font-size: 12.5px;
  font-style: italic;
  color: #46534b;
  background-color: #faf6ee;
  border-top: 1px solid rgba(27, 46, 36, 0.1);
}

.product-thumb-strip {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  overflow-x: auto;
  background-color: #faf6ee;
  border-top: 1px solid rgba(27, 46, 36, 0.1);
}

.product-thumb-btn {
  padding: 0;
  border: 2px solid transparent;
  border-radius: 6px;
  overflow: hidden;
  cursor: pointer;
  flex-shrink: 0;
  background: transparent;
}

.product-thumb-btn.active {
  border-color: #d9531e;
}

.product-thumb-img {
  display: block;
  width: 56px;
  height: 56px;
  object-fit: cover;
}

.product-header-body {
  padding: 18px 20px 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.product-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.product-title {
  font-size: 26px;
  font-weight: 600;
  line-height: 1.2;
  color: #111f18;
  margin: 0;
}

.status-icon-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 9999px;
}

.status-icon-badge .material-symbols-outlined {
  font-size: 15px;
}

.status-icon-badge.packed {
  background-color: rgba(4, 120, 87, 0.12);
  color: #046c4e;
  border: 1px solid rgba(4, 120, 87, 0.28);
}

.status-icon-badge.in-kit {
  background-color: rgba(180, 118, 22, 0.14);
  color: #92570a;
  border: 1px solid rgba(180, 118, 22, 0.34);
}

.status-icon-badge.reviewed {
  background-color: rgba(217, 83, 30, 0.12);
  color: #c24414;
  border: 1px solid rgba(217, 83, 30, 0.3);
}

.product-subtitle {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: #526056;
}

.parent-sets-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 4px;
}

.meta-label {
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #526056;
}

.parent-set-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 4px;
  background-color: #eedfc5;
  color: #1b2e24;
  border: 1px solid rgba(27, 46, 36, 0.24);
  font-size: 10px;
  font-weight: 700;
}

.product-telemetry-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 20px;
  background-color: #1b2e24;
  color: #ffffff;
  border-top: 2px solid #d9531e;
  font-variant-numeric: tabular-nums;
}

.telemetry-stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.telemetry-label {
  font-size: 8.5px;
  font-weight: 600;
  letter-spacing: 0.07em;
  color: #c6d1c9;
}

.telemetry-value {
  font-size: 14px;
  font-weight: 700;
  color: #ffffff;
}

.telemetry-value.accent {
  color: #ff8552;
}

.telemetry-sep {
  width: 1px;
  height: 24px;
  background-color: rgba(255, 255, 255, 0.16);
}

.product-section {
  background-color: #ffffff;
  border: 1.5px solid rgba(27, 46, 36, 0.2);
  border-radius: 10px;
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.section-heading {
  margin: 0;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #1b2e24;
  padding-bottom: 8px;
  border-bottom: 1px dashed rgba(27, 46, 36, 0.18);
}

.product-spec-text {
  margin: 0;
  font-size: 12px;
  line-height: 1.55;
  color: #3d4a42;
}

.product-notes-text {
  margin: 0;
  font-size: 15px;
  line-height: 1.6;
  color: #1d1c14;
}

.buy-links-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.buy-link-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 44px;
  padding: 8px 14px;
  border-radius: 6px;
  border: 1px solid rgba(27, 46, 36, 0.26);
  background-color: #faf6ee;
  color: #1b2e24;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-decoration: none;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.buy-link-card:hover {
  background-color: rgba(217, 83, 30, 0.08);
  border-color: #d9531e;
  color: #c24414;
}

.buy-link-left {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.affiliate-tag {
  font-size: 8.5px;
  padding: 2px 5px;
  border-radius: 3px;
  background-color: rgba(217, 83, 30, 0.14);
  color: #c24414;
}

.affiliate-disclosure {
  margin: 0;
  font-size: 12px;
  color: #526056;
  line-height: 1.45;
}

.reviews-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.review-summary-card {
  padding: 14px;
  border-radius: 8px;
  background-color: #faf6ee;
  border: 1px solid rgba(27, 46, 36, 0.16);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.review-card-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
}

.review-topic-tag {
  color: #d9531e;
}

.review-duration {
  color: #526056;
}

.review-card-title {
  margin: 0;
  font-size: 17px;
  font-weight: 600;
  color: #111f18;
  line-height: 1.3;
}

.review-card-summary {
  margin: 0;
  font-size: 14px;
  line-height: 1.5;
  color: #26332b;
}

.review-card-verdict {
  margin: 0;
  font-size: 10.5px;
  font-weight: 700;
  color: #1b2e24;
  letter-spacing: 0.03em;
}

.read-review-btn {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 34px;
  padding: 0 12px;
  border-radius: 5px;
  border: 1px solid #1b2e24;
  background-color: #1b2e24;
  color: #faf4e8;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  cursor: pointer;
}

.read-review-btn:hover {
  background-color: #d9531e;
  border-color: #d9531e;
}

.trips-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.trip-row-link {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 6px;
  background-color: #faf6ee;
  border: 1px solid rgba(27, 46, 36, 0.16);
  text-decoration: none;
  color: #111f18;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.trip-row-link:hover {
  border-color: #d9531e;
  background-color: rgba(217, 83, 30, 0.06);
}

.trip-row-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.trip-row-title {
  font-size: 15px;
  font-weight: 600;
  color: #111f18;
}

.trip-row-meta {
  font-size: 10px;
  color: #526056;
  letter-spacing: 0.04em;
}

.trip-arrow {
  color: #526056;
  flex-shrink: 0;
}

.kits-chip-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.kit-link-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 10px;
  border-radius: 5px;
  background-color: #faf6ee;
  border: 1px solid rgba(27, 46, 36, 0.24);
  color: #111f18;
  font-size: 10.5px;
  font-weight: 600;
  text-decoration: none;
}

.kit-link-chip:hover {
  border-color: #d9531e;
  color: #c24414;
}

.kit-season {
  color: #d9531e;
  font-weight: 700;
}

.kit-sep {
  opacity: 0.45;
}

.section-empty {
  margin: 0;
  font-size: 14px;
  color: #526056;
}

.icon-xs {
  font-size: 13px;
  line-height: 1;
}

.icon-sm {
  font-size: 16px;
  line-height: 1;
}
</style>
