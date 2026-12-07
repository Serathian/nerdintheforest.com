<script setup lang="ts">
import { computed } from 'vue'
import { useFieldPass } from '~/composables/useFieldPass'
import { useNitfCms } from '~/composables/useNitfCms'

interface Props {
  selectedArea?: string
}

const props = withDefaults(defineProps<Props>(), {
  selectedArea: 'ALL'
})

const emit = defineEmits<{
  (e: 'unlock'): void
}>()

const { hasFieldPass, openAuthModal } = useFieldPass()
const { areas, totalLockedCount } = useNitfCms()

const bannerInfo = computed<{ count: number; areaName?: string; headline: string; subline: string } | null>(() => {
  if (hasFieldPass.value) return null

  const areaFilter = (props.selectedArea || 'ALL').trim()
  if (areaFilter && areaFilter !== 'ALL') {
    const target = areaFilter.toLowerCase()
    const matched = areas.value.find(
      (a) =>
        (a.slug || '').toLowerCase() === target ||
        (a.id || '').toLowerCase() === target ||
        (a.name || '').toLowerCase() === target
    )
    const count = matched?.lockedCount ?? 0
    if (!matched || count <= 0) return null
    const noun = count === 1 ? 'location' : 'locations'
    return {
      count,
      areaName: matched.name,
      headline: `+${count} quiet ${noun} in ${matched.name}`,
      subline: 'Unlock with Field Pass'
    }
  }

  const total = totalLockedCount.value
  if (total <= 0) return null
  const areaCount = areas.value.filter((a) => (a.lockedCount ?? 0) > 0).length
  const locNoun = total === 1 ? 'location' : 'locations'
  const areaNoun = areaCount === 1 ? 'area' : 'areas'
  return {
    count: total,
    headline:
      areaCount > 0
        ? `+${total} quiet ${locNoun} across ${areaCount} ${areaNoun}`
        : `+${total} quiet ${locNoun}`,
    subline: 'Unlock with Field Pass'
  }
})

function handleUnlock() {
  if (!bannerInfo.value) return
  openAuthModal({
    reason: 'quiet_locations',
    areaName: bannerInfo.value.areaName,
    returnTo: '/'
  })
  emit('unlock')
}
</script>

<template>
  <button
    v-if="bannerInfo"
    type="button"
    class="quiet-locations-banner"
    @click="handleUnlock"
  >
    <span class="banner-left">
      <span class="material-symbols-outlined banner-lock-icon" aria-hidden="true">lock</span>
      <span class="banner-copy font-mono">
        <span class="banner-headline">{{ bannerInfo.headline }}</span>
        <span class="banner-subline">{{ bannerInfo.subline }}</span>
      </span>
    </span>
    <span class="banner-cta font-mono">UNLOCK</span>
  </button>
</template>

<style scoped>
.quiet-locations-banner {
  width: calc(100% - 32px);
  margin: 4px 16px 6px;
  padding: 7px 10px;
  border-radius: 8px;
  background-color: rgba(238, 223, 197, 0.72);
  border: 1px dashed rgba(217, 83, 30, 0.45);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  cursor: pointer;
  text-align: left;
  transition: background-color 0.16s ease, border-color 0.16s ease;
  box-sizing: border-box;
}

.quiet-locations-banner:hover {
  background-color: rgba(238, 223, 197, 0.96);
  border-color: var(--color-secondary, #d9531e);
}

.banner-left {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  flex: 1 1 auto;
}

.banner-lock-icon {
  font-size: 14px;
  color: var(--color-secondary, #d9531e);
  flex-shrink: 0;
}

.banner-copy {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
  font-size: 10px;
  line-height: 1.3;
  letter-spacing: 0.02em;
  color: var(--color-primary, #1b2e24);
}

.banner-headline {
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.banner-subline {
  font-size: 9.5px;
  font-weight: 500;
  color: var(--color-on-surface-variant, #424844);
  white-space: nowrap;
}

.banner-cta {
  flex-shrink: 0;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  padding: 3px 8px;
  border-radius: 9999px;
  background-color: var(--color-primary, #1b2e24);
  color: #faf4e8;
}

.quiet-locations-banner:hover .banner-cta {
  background-color: var(--color-secondary, #d9531e);
}
</style>
