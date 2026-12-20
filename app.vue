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

const { hasFieldPass, fetchSession, openAuthModal, mapQuietOnly } = useFieldPass()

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
const mapQuietPinsCount = useState<number>('nitf-map-quiet-pins-count', () => 0)
const showMapQuietPins = computed(() => (route.path === '/' || route.path.startsWith('/atlas/')) && hasFieldPass.value && mapQuietPinsCount.value > 0)
const isMapQuietFilterActive = computed(() => (route.path === '/' || route.path.startsWith('/atlas/')) && hasFieldPass.value && mapQuietOnly.value)

watch(
  () => route.fullPath,
  () => {
    if (!route.path.startsWith('/atlas/dispatch/') && !route.query.dispatch && !route.query.story) {
      activeInspection.value = null
    }
  }
)
</script>

<template>
  <div class="nordic-mobile-viewport">
    <!-- Top Center Brand Notch + Attached Field Pass Sub-Tab -->
    <div class="top-notch-shell">
      <ClientOnly>
        <div v-if="activeInspection && (route.path === '/' || route.path.startsWith('/atlas/'))" class="brand-notch inspection font-mono">
          <BrandLogo variant="symbol-small" :decorative="true" class="notch-symbol" />
          <span class="notch-title inspection-label">DISPATCH INSPECTION</span>
        </div>
        <NuxtLink v-else to="/" class="brand-notch font-mono" aria-label="Nerd in the Forest — Adventure Atlas">
          <span class="notch-title">Nerd in the Forest</span>
          <BrandLogo variant="symbol-small" :decorative="true" class="notch-symbol" />
          <span class="notch-subtitle">Adventure Atlas</span>
        </NuxtLink>
        <template #fallback>
          <NuxtLink to="/" class="brand-notch font-mono" aria-label="Nerd in the Forest — Adventure Atlas">
            <span class="notch-title">Nerd in the Forest</span>
            <BrandLogo variant="symbol-small" :decorative="true" class="notch-symbol" />
            <span class="notch-subtitle">Adventure Atlas</span>
          </NuxtLink>
        </template>
      </ClientOnly>

      <!-- Universal Field Pass Sub-Tab directly below the notch (mobile & desktop) -->
      <button
        v-if="showHeaderPassPill"
        type="button"
        :class="['notch-pass-tab font-mono', { active: hasFieldPass }]"
        :aria-label="hasFieldPass ? 'Field Pass Active' : 'Field Pass'"
        @click="openAuthModal({ returnTo: route.fullPath })"
      >
        <span class="material-symbols-outlined global-pass-icon" aria-hidden="true">
          {{ hasFieldPass ? 'verified' : 'lock' }}
        </span>
        <span>{{ hasFieldPass ? 'PASS ACTIVE' : 'FIELD PASS' }}</span>
        <ClientOnly>
          <template v-if="showMapQuietPins">
            <span class="global-pass-divider" aria-hidden="true" />
            <span
              class="global-pass-quiet-count"
              title="Pins and clusters ringed in burnished brass with a checkmark mark quiet Field Pass locations"
            >
              {{ mapQuietPinsCount }} QUIET {{ mapQuietPinsCount === 1 ? 'PIN' : 'PINS' }}
            </span>
          </template>
          <template v-if="isMapQuietFilterActive">
            <span class="global-pass-divider" aria-hidden="true" />
            <span class="global-pass-filter-pill">QUIET ONLY</span>
          </template>
        </ClientOnly>
      </button>
    </div>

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

/* TOP CENTER BRAND NOTCH + ATTACHED FIELD PASS SUB-TAB */
.top-notch-shell {
  position: fixed;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  z-index: 35;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  pointer-events: none;
}

.brand-notch {
  position: relative;
  z-index: 2;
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

/* Attached Field Pass Sub-Tab below the notch */
.notch-pass-tab {
  position: relative;
  z-index: 1;
  margin-top: -1px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 4px 12px 5px;
  border-top-left-radius: 0;
  border-top-right-radius: 0;
  border-bottom-left-radius: 12px;
  border-bottom-right-radius: 12px;
  background-color: rgba(250, 244, 232, 0.96);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border-top: none;
  border-left: 1px solid rgba(217, 83, 30, 0.42);
  border-right: 1px solid rgba(217, 83, 30, 0.42);
  border-bottom: 1.5px solid rgba(217, 83, 30, 0.42);
  color: var(--color-primary);
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  box-shadow: 0 3px 10px rgba(27, 46, 36, 0.14);
  cursor: pointer;
  white-space: nowrap;
  pointer-events: auto;
  transition: background-color 0.18s ease, border-color 0.18s ease, padding 0.18s ease;
}

.notch-pass-tab:hover {
  border-color: var(--color-secondary);
  background-color: #ffffff;
}

.notch-pass-tab.active {
  background-color: var(--color-primary);
  border-color: rgba(212, 163, 56, 0.8);
  color: #faf4e8;
}

.notch-pass-tab.active:hover {
  background-color: #233a2e;
  border-color: #d4a338;
}

.global-pass-icon {
  font-size: 12.5px;
  color: var(--color-secondary);
  flex-shrink: 0;
}

.notch-pass-tab.active .global-pass-icon {
  color: #f3d078;
}

.global-pass-divider {
  width: 1px;
  height: 10px;
  background-color: rgba(212, 163, 56, 0.45);
  margin: 0 1px;
  flex-shrink: 0;
}

.global-pass-quiet-count {
  color: #f5d27a;
  font-weight: 700;
  letter-spacing: 0.06em;
}

.global-pass-filter-pill {
  color: #1b2e24;
  background-color: #f5d27a;
  padding: 1px 5px;
  border-radius: 4px;
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
}
</style>
