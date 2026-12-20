<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useNitfCms } from '~/composables/useNitfCms'
import { getGearItemProductPath, getLoadoutPath } from '~/utils/gearLedger'

const route = useRoute()
const slug = computed(() => String(route.params.slug || '').trim())

const { gearItems, loadoutKits, fetchGear } = useNitfCms()

await useAsyncData(
  `gear-legacy-${slug.value}`,
  () => fetchGear(),
  { watch: [slug] }
)

const key = slug.value
if (key) {
  const matchedItem = gearItems.value.find(
    item => (item.slug && item.slug === key) || String(item.id) === key
  )
  if (matchedItem) {
    await navigateTo(getGearItemProductPath(matchedItem), { replace: true })
  } else {
    const matchedLoadout = loadoutKits.value.find(
      kit => (kit.slug && kit.slug === key) || String(kit.id) === key
    )
    if (matchedLoadout) {
      await navigateTo(getLoadoutPath(matchedLoadout), { replace: true })
    }
  }
}
</script>

<template>
  <div class="gear-legacy-page">
    <main class="legacy-empty-card font-mono">
      <span class="material-symbols-outlined empty-icon" aria-hidden="true">inventory_2</span>
      <h1 class="empty-title font-serif">Gear Entry Not Found</h1>
      <p class="empty-copy font-serif">
        This piece of equipment or field loadout is not in the active catalog or has been retired.
      </p>
      <NuxtLink to="/gear/locker" class="empty-cta font-mono">
        RETURN TO EQUIPMENT LOCKER
      </NuxtLink>
    </main>
  </div>
</template>

<style scoped>
.gear-legacy-page {
  min-height: 100vh;
  min-height: 100dvh;
  padding: 96px 16px;
  background-color: var(--color-surface, #f4ecda);
  max-width: 680px;
  margin: 0 auto;
}

.legacy-empty-card {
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
