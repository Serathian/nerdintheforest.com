<script setup lang="ts">
import { computed, watch } from 'vue'
import { useFieldPass } from '~/composables/useFieldPass'

export interface ActiveInspection {
  dispatchId: string
  slug: string
  title: string
  locationsCount?: number
}

const route = useRoute()
const config = useRuntimeConfig()
const siteUrl = ((config.public?.siteUrl as string) || 'https://nerdintheforest.com').replace(/\/$/, '')

const { hasFieldPass, fetchSession, openAuthModal } = useFieldPass()

await useAsyncData('nitf-field-pass-session', () => fetchSession())

const showHeaderPassPill = computed(() => {
  return (
    !route.path.startsWith('/dispatches/') &&
    !route.path.startsWith('/locations/') &&
    !route.path.startsWith('/field-pass')
  )
})

useHead(() => {
  const canonical = `${siteUrl}${route.path}`
  return {
    link: [{ rel: 'canonical', href: canonical }],
    meta: [
      { property: 'og:site_name', content: 'Nerd in the Forest' },
      { property: 'og:url', content: canonical },
    ],
  }
})

const activeInspection = useState<ActiveInspection | null>('activeDispatchInspection', () => null)

watch(
  () => route.fullPath,
  () => {
    if (route.path !== '/' || (!route.query.dispatch && !route.query.story)) {
      activeInspection.value = null
    }
  }
)
</script>

<template>
  <div class="nordic-mobile-viewport">
    <!-- Top Center Brand Notch (Apple-style attached notch) -->
    <ClientOnly>
      <div v-if="activeInspection && route.path === '/'" class="brand-notch inspection font-mono">
        <BrandLogo variant="symbol-small" :decorative="true" class="notch-symbol" />
        <span class="notch-title inspection-label">DISPATCH INSPECTION</span>
      </div>
      <NuxtLink v-else to="/" class="brand-notch font-mono" aria-label="Nerd in the Forest — Adventure Atlas">
        <BrandLogo variant="symbol-small" :decorative="true" class="notch-symbol" />
        <span class="notch-title">Nerd in the Forest</span>
        <span class="notch-sep">//</span>
        <span class="notch-subtitle">Adventure Atlas</span>
      </NuxtLink>
      <template #fallback>
        <NuxtLink to="/" class="brand-notch font-mono" aria-label="Nerd in the Forest — Adventure Atlas">
          <BrandLogo variant="symbol-small" :decorative="true" class="notch-symbol" />
          <span class="notch-title">Nerd in the Forest</span>
          <span class="notch-sep">//</span>
          <span class="notch-subtitle">Adventure Atlas</span>
        </NuxtLink>
      </template>
    </ClientOnly>

    <!-- Global Field Pass Status Pill (non-overlapping subtle nav access) -->
    <button
      v-if="showHeaderPassPill"
      type="button"
      :class="['global-pass-pill font-mono', { active: hasFieldPass, 'hide-mobile-atlas': route.path === '/' }]"
      :aria-label="hasFieldPass ? 'Field Pass Active' : 'Field Pass'"
      @click="openAuthModal({ returnTo: route.fullPath })"
    >
      <span class="material-symbols-outlined global-pass-icon" aria-hidden="true">
        {{ hasFieldPass ? 'verified' : 'lock' }}
      </span>
      <span>{{ hasFieldPass ? 'PASS ACTIVE' : 'FIELD PASS' }}</span>
    </button>

    <!-- Routed View -->
    <NuxtPage />

    <!-- Global Trailhead Navigation Modal -->
    <NavigateModal />

    <!-- Global Field Pass Membership Modal -->
    <FieldPassModal />

    <!-- Persistent Bottom Tab Navigation (fixed at bottom: 0) -->
    <BottomNav />
  </div>
</template>

<style scoped>
.nordic-mobile-viewport {
  position: relative;
  min-height: 100vh;
  min-height: 100dvh;
  width: 100%;
  background-color: var(--color-surface);
}

/* TOP CENTER BRAND NOTCH (Apple-style attached notch) */
.brand-notch {
  position: fixed;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  z-index: 30;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 6px 20px 8px;
  border-top-left-radius: 0;
  border-top-right-radius: 0;
  border-bottom-left-radius: 16px;
  border-bottom-right-radius: 16px;
  background-color: rgba(250, 244, 232, 0.98);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border-top: none;
  border-left: 1px solid rgba(115, 120, 116, 0.4);
  border-right: 1px solid rgba(115, 120, 116, 0.4);
  border-bottom: 1.5px solid rgba(115, 120, 116, 0.4);
  box-shadow: 0 4px 16px rgba(27, 46, 36, 0.16);
  white-space: nowrap;
  pointer-events: auto;
  text-decoration: none;
}

.notch-symbol {
  width: 18px;
  height: 18px;
}

.notch-title {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--color-primary);
  line-height: 1;
}

.notch-sep {
  font-family: var(--font-mono);
  font-size: 10px;
  color: rgba(115, 120, 116, 0.5);
  font-weight: 400;
  line-height: 1;
}

.notch-subtitle {
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--color-on-surface-variant);
  line-height: 1;
}

.brand-notch.inspection {
  background-color: rgba(254, 249, 237, 0.98);
}

.inspection-label {
  color: var(--color-secondary) !important;
}

.global-pass-pill {
  position: fixed;
  top: 8px;
  right: 12px;
  z-index: 35;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: 9999px;
  background-color: rgba(250, 244, 232, 0.96);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border: 1px solid rgba(217, 83, 30, 0.42);
  color: var(--color-primary);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  box-shadow: 0 2px 10px rgba(27, 46, 36, 0.14);
  cursor: pointer;
  transition: all 0.16s ease;
}

.global-pass-pill:hover {
  border-color: var(--color-secondary);
  background-color: #ffffff;
}

.global-pass-pill.active {
  background-color: var(--color-primary);
  border-color: var(--color-primary);
  color: #faf4e8;
}

.global-pass-icon {
  font-size: 13px;
  color: var(--color-secondary);
}

.global-pass-pill.active .global-pass-icon {
  color: #ffdbcf;
}

@media (max-width: 767px) {
  .global-pass-pill.hide-mobile-atlas {
    display: none;
  }
}
</style>
