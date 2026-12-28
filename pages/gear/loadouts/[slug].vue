<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useNitfCms } from '~/composables/useNitfCms'
import type { GearInsight, LoadoutKit } from '~/utils/gearKitTransformers'
import { getGearReviewPath } from '~/utils/gearLedger'
import LoadoutDetailView from '~/components/gear/LoadoutDetailView.vue'
import LoadingSpinner from '~/components/atoms/LoadingSpinner.vue'

const route = useRoute()
const router = useRouter()
const slug = computed(() => String(route.params.slug || '').trim())

const {
  gearInsights,
  loadoutKits,
  isLoading: isCmsLoading,
  fetchGear
} = useNitfCms()

const { pending: isLoadoutPending } = await useAsyncData(
  `gear-loadout-${slug.value}`,
  () => fetchGear(),
  { watch: [slug] }
)

const isLoadoutLoading = computed(() => Boolean(isLoadoutPending?.value || isCmsLoading.value))

const resolvedLoadout = computed<LoadoutKit | null>(() => {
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
  if (!slug.value) return lastResolvedLoadout.value
  return resolvedLoadout.value
})

function handleOpenInsight(insight: GearInsight) {
  router.push(getGearReviewPath(insight))
}

import { buildCanonicalUrl } from '~/utils/seo'

const gearLoadoutSiteUrl =
  (typeof useRuntimeConfig === 'function' ? (useRuntimeConfig().public?.siteUrl as string) : '') ||
  'https://nerdintheforest.com'

useHead(() => {
  const kit = currentLoadout.value
  const canonicalUrl = buildCanonicalUrl(gearLoadoutSiteUrl, `/gear/loadouts/${kit?.slug || route.params.slug || ''}`)
  if (kit) {
    const desc = kit.description || `${kit.title} (${kit.season} loadout, ${kit.baseWeight}) packing manifest and carried gear.`
    return {
      title: `${kit.title} — Field Loadout | Nerd in the Forest`,
      link: [{ rel: 'canonical', href: canonicalUrl }],
      meta: [
        { name: 'description', content: desc },
        { property: 'og:title', content: `${kit.title} — Field Loadout | Nerd in the Forest` },
        { property: 'og:description', content: desc },
        { property: 'og:type', content: 'website' },
        { property: 'og:url', content: canonicalUrl },
        { property: 'og:site_name', content: 'Nerd in the Forest' }
      ]
    }
  }
  return {
    title: 'Loadout Not Found — Gear Ledger | Nerd in the Forest',
    link: [{ rel: 'canonical', href: canonicalUrl }],
    meta: [
      { property: 'og:url', content: canonicalUrl },
      { property: 'og:site_name', content: 'Nerd in the Forest' }
    ]
  }
})
</script>

<template>
  <div class="gear-loadout-page">
    <div class="gear-loadout-container">
      <main v-if="currentLoadout">
        <LoadoutDetailView
          :loadout="currentLoadout"
          :gear-insights="gearInsights"
          @open-insight="handleOpenInsight"
        />
      </main>

      <main v-else-if="isLoadoutLoading" class="loadout-empty-card font-mono">
        <LoadingSpinner size="lg" tone="pine" label="LOADING FIELD LOADOUT..." />
      </main>

      <main v-else class="loadout-empty-card font-mono">
        <span class="material-symbols-outlined empty-icon" aria-hidden="true">checklist_rtl</span>
        <h1 class="empty-title font-serif">Field Loadout Not Found</h1>
        <p class="empty-copy font-serif">
          This seasonal loadout is not in the active catalog or has been retired.
        </p>
        <NuxtLink to="/gear/loadouts" class="empty-cta font-mono">
          RETURN TO FIELD LOADOUTS
        </NuxtLink>
      </main>
    </div>
  </div>
</template>

<style scoped>
.gear-loadout-page {
  min-height: 100vh;
  min-height: 100dvh;
  padding-top: 66px;
  padding-bottom: 96px;
  background-color: var(--color-surface, #f4ecda);
  color: var(--color-on-surface, #1d1c14);
}

.gear-loadout-container {
  max-width: 680px;
  margin: 0 auto;
  padding: 16px;
}

.loadout-empty-card {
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
