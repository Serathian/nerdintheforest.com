<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useNitfCms } from '~/composables/useNitfCms'
import type { GearInsight } from '~/utils/gearKitTransformers'
import { getGearItemProductPath } from '~/utils/gearLedger'
import LoadingSpinner from '~/components/atoms/LoadingSpinner.vue'

const route = useRoute()
const slug = computed(() => String(route.params.slug || '').trim())

const {
  gearItems,
  gearInsights,
  isLoading: isCmsLoading,
  fetchGear
} = useNitfCms()

const { pending: isReviewPending } = await useAsyncData(
  `gear-review-${slug.value}`,
  () => fetchGear(),
  { watch: [slug] }
)

const isReviewLoading = computed(() => Boolean(isReviewPending?.value || isCmsLoading.value))

const resolvedInsight = computed<GearInsight | null>(() => {
  const key = slug.value
  if (!key) return null
  return (
    gearInsights.value.find(
      insight => (insight.slug && insight.slug === key) || String(insight.id) === key
    ) || null
  )
})

const lastResolvedInsight = ref<GearInsight | null>(resolvedInsight.value)
watch(resolvedInsight, (val) => {
  if (val) {
    lastResolvedInsight.value = val
  }
}, { immediate: true })

const currentInsight = computed<GearInsight | null>(() => {
  if (!slug.value) return lastResolvedInsight.value
  return resolvedInsight.value
})

const gearItemPath = computed(() => {
  const insight = currentInsight.value
  if (!insight?.gearItemId) return ''
  const item = gearItems.value.find(i => String(i.id) === String(insight.gearItemId))
  return getGearItemProductPath(item || { id: insight.gearItemId })
})

const relatedInsights = computed<GearInsight[]>(() => {
  const insight = currentInsight.value
  if (!insight || !insight.gearItemId) return []
  return gearInsights.value.filter(
    i => String(i.gearItemId) === String(insight.gearItemId) && i.id !== insight.id
  )
})

import { buildCanonicalUrl } from '~/utils/seo'

const gearReviewSiteUrl =
  (typeof useRuntimeConfig === 'function' ? (useRuntimeConfig().public?.siteUrl as string) : '') ||
  'https://nerdintheforest.com'

useHead(() => {
  const insight = currentInsight.value
  const canonicalUrl = buildCanonicalUrl(gearReviewSiteUrl, `/gear/reviews/${insight?.slug || route.params.slug || ''}`)
  if (insight) {
    const desc = insight.summary || `${insight.equipmentTested} field review and durability log.`
    return {
      title: `${insight.title} — Gear Review | Nerd in the Forest`,
      link: [{ rel: 'canonical', href: canonicalUrl }],
      meta: [
        { name: 'description', content: desc },
        { property: 'og:title', content: `${insight.title} — Gear Review | Nerd in the Forest` },
        { property: 'og:description', content: desc },
        { property: 'og:type', content: 'article' },
        { property: 'og:url', content: canonicalUrl },
        { property: 'og:site_name', content: 'Nerd in the Forest' }
      ]
    }
  }
  return {
    title: 'Gear Review Not Found — Gear Ledger | Nerd in the Forest',
    link: [{ rel: 'canonical', href: canonicalUrl }],
    meta: [
      { property: 'og:url', content: canonicalUrl },
      { property: 'og:site_name', content: 'Nerd in the Forest' }
    ]
  }
})
</script>

<template>
  <div class="gear-review-page">
    <InsightReader
      v-if="currentInsight"
      :insight="currentInsight"
      :is-open="true"
      :standalone="true"
      :related-insights="relatedInsights"
      :gear-item-path="gearItemPath"
    />

    <div v-else-if="isReviewLoading" class="review-empty-wrap">
      <main class="review-empty-card font-mono">
        <LoadingSpinner size="lg" tone="pine" label="LOADING GEAR REVIEW..." />
      </main>
    </div>

    <div v-else class="review-empty-wrap">
      <main class="review-empty-card font-mono">
        <span class="material-symbols-outlined empty-icon" aria-hidden="true">rate_review</span>
        <h1 class="empty-title font-serif">Gear Review Not Found</h1>
        <p class="empty-copy font-serif">
          This field review could not be found or has not been published yet.
        </p>
        <NuxtLink to="/gear" class="empty-cta font-mono">
          RETURN TO GEAR REVIEWS
        </NuxtLink>
      </main>
    </div>
  </div>
</template>

<style scoped>
.gear-review-page {
  min-height: 100vh;
  min-height: 100dvh;
  background-color: var(--color-surface, #f4ecda);
}

.review-empty-wrap {
  max-width: 680px;
  margin: 0 auto;
  padding: 96px 16px 96px;
}

.review-empty-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 12px;
  padding: 40px 24px;
  border-radius: 10px;
  background-color: #ffffff;
  border: 1px solid rgba(27, 46, 36, 0.2);
}

.empty-icon {
  font-size: 36px;
  color: rgba(27, 46, 36, 0.45);
}

.empty-title {
  font-size: 24px;
  color: #1b2e24;
}

.empty-copy {
  font-size: 14px;
  color: #526056;
  max-width: 360px;
}

.empty-cta {
  margin-top: 8px;
  padding: 10px 18px;
  border-radius: 6px;
  background-color: #1b2e24;
  color: #ffffff;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-decoration: none;
}
</style>
