<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'

interface Props {
  insightsCount: number
  gearItemsCount: number
  loadoutsCount?: number
  showSubmodeBar?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  loadoutsCount: 0,
  showSubmodeBar: false
})

const route = useRoute()

const isInsightsActive = computed(() => {
  return route.path === '/gear' || route.path.startsWith('/gear/reviews')
})

const isMyGearActive = computed(() => {
  return (
    route.path.startsWith('/gear/locker') ||
    route.path.startsWith('/gear/loadouts') ||
    route.path.startsWith('/gear/items')
  )
})

const isLockerActive = computed(() => route.path.startsWith('/gear/locker'))
const isLoadoutsActive = computed(() => route.path.startsWith('/gear/loadouts'))
</script>

<template>
  <div class="gear-page">
    <div class="gear-container">
      <!-- Section Header -->
      <header class="gear-header">
        <h1 class="gear-title font-serif">Gear Ledger</h1>
        <p class="gear-intro font-serif">
          Surveyed backcountry equipment, seasonal kits, durability logs, and field reviews linked directly to every piece of gear carried.
        </p>
      </header>

      <!-- TWO PRIMARY LEDGER TABS -->
      <nav class="primary-ledger-tabs-shelf font-mono" aria-label="Gear Ledger Navigation">
        <NuxtLink
          to="/gear"
          :class="['primary-ledger-tab', { active: isInsightsActive }]"
        >
          <div class="tab-content-wrap">
            <span class="material-symbols-outlined tab-icon">insights</span>
            <span class="tab-label">GEAR INSIGHTS</span>
            <span class="tab-badge">{{ props.insightsCount }}</span>
          </div>
        </NuxtLink>

        <NuxtLink
          to="/gear/locker"
          :class="['primary-ledger-tab', { active: isMyGearActive }]"
        >
          <div class="tab-content-wrap">
            <span class="material-symbols-outlined tab-icon">backpack</span>
            <span class="tab-label">MY GEAR</span>
            <span class="tab-badge">{{ props.gearItemsCount }}</span>
          </div>
        </NuxtLink>
      </nav>

      <!-- SEPARATE PAGE CONTENT AREA -->
      <div class="ledger-page-content">
        <div
          v-if="props.showSubmodeBar"
          class="gear-submode-bar font-mono"
          role="navigation"
          aria-label="My Gear View Mode"
        >
          <NuxtLink
            to="/gear/locker"
            :class="['gear-submode-btn', { active: isLockerActive }]"
          >
            <span class="material-symbols-outlined text-[16px]">inventory_2</span>
            <span>EQUIPMENT LOCKER</span>
            <span class="submode-count">{{ props.gearItemsCount }}</span>
          </NuxtLink>

          <NuxtLink
            to="/gear/loadouts"
            :class="['gear-submode-btn', { active: isLoadoutsActive }]"
          >
            <span class="material-symbols-outlined text-[16px]">checklist_rtl</span>
            <span>FIELD LOADOUTS</span>
            <span class="submode-count">{{ props.loadoutsCount }}</span>
          </NuxtLink>
        </div>

        <slot />
      </div>
    </div>
  </div>
</template>

<style scoped>
.gear-page {
  min-height: 100vh;
  min-height: 100dvh;
  padding-top: 84px;
  padding-bottom: 96px;
  background-color: var(--color-surface);
}

.gear-container {
  max-width: 680px;
  margin: 0 auto;
  padding: 16px;
}

.gear-header {
  margin-bottom: 20px;
}

.gear-title {
  font-size: 32px;
  font-weight: 500;
  line-height: 1.15;
  color: var(--color-primary);
  margin-bottom: 6px;
}

.gear-intro {
  font-size: 14px;
  line-height: 1.5;
  color: var(--color-on-surface-variant);
  margin-bottom: 18px;
}

.primary-ledger-tabs-shelf {
  display: flex;
  align-items: flex-end;
  height: 48px;
  margin: 0 -16px;
  padding: 0;
  gap: 0;
  position: relative;
  overflow: visible;
}

.primary-ledger-tab {
  position: relative;
  flex: 1 1 0;
  min-width: 0;
  height: 42px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  text-decoration: none;
  border-top-left-radius: 10px;
  border-top-right-radius: 10px;
  border-bottom-left-radius: 0;
  border-bottom-right-radius: 0;
  border: 1px solid rgba(115, 120, 116, 0.45);
  border-bottom: none;
  background: linear-gradient(180deg, #d8c8a8 0%, #cdbe9e 100%);
  color: #48524a;
  box-shadow: 0 -2px 6px rgba(27, 46, 36, 0.08);
  cursor: pointer;
  user-select: none;
  transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), background 0.2s ease, box-shadow 0.2s ease, color 0.15s ease, height 0.2s ease;
  z-index: 1;
  padding: 0 8px;
}

.primary-ledger-tab:hover:not(.active) {
  height: 45px;
  background: linear-gradient(180deg, #e0d0b0 0%, #d4c4a4 100%);
  color: var(--color-primary);
  z-index: 3;
}

.primary-ledger-tab.active {
  height: 48px;
  transform: translateY(0);
  background: linear-gradient(180deg, #faf4e8 0%, #f4ebd8 100%);
  border: 1.5px solid rgba(115, 120, 116, 0.55);
  border-bottom: none;
  color: var(--color-primary);
  box-shadow: 0 -3px 10px rgba(27, 46, 36, 0.1);
  z-index: 10;
}

.primary-ledger-tab.active::after {
  content: '';
  position: absolute;
  left: -1px;
  right: -1px;
  bottom: -2px;
  height: 3px;
  background: #f4ebd8;
  z-index: 10;
}

.tab-content-wrap {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
}

.primary-ledger-tab .tab-icon {
  font-size: 16px;
  color: var(--color-secondary);
  transition: transform 0.2s ease;
}

.primary-ledger-tab .tab-label {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: inherit;
  white-space: nowrap;
}

.primary-ledger-tab .tab-badge {
  font-size: 9px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 9999px;
  background-color: rgba(27, 46, 36, 0.08);
  border: 1px solid rgba(115, 120, 116, 0.3);
  color: var(--color-primary);
  line-height: 1.2;
}

.primary-ledger-tab.active .tab-badge {
  background-color: rgba(217, 83, 30, 0.12);
  border-color: rgba(217, 83, 30, 0.3);
  color: var(--color-secondary);
}

.ledger-page-content {
  position: relative;
  border-top: 1.5px solid rgba(115, 120, 116, 0.45);
  margin: 0 -16px;
  padding: 20px 16px 0;
}

.gear-submode-bar {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  padding: 5px;
  margin-bottom: 16px;
  border-radius: 8px;
  background-color: #dfd7c5;
  border: 1px solid rgba(27, 46, 36, 0.22);
}

.gear-submode-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 10px 12px;
  border-radius: 6px;
  border: 1px solid transparent;
  background-color: transparent;
  color: #35443b;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-decoration: none;
  cursor: pointer;
  transition: all 0.16s ease;
}

.gear-submode-btn:hover:not(.active) {
  background-color: rgba(255, 255, 255, 0.55);
  color: #111f18;
}

.gear-submode-btn.active {
  background-color: #1b2e24;
  color: #ffffff;
  border-color: #1b2e24;
  box-shadow: 0 2px 8px rgba(27, 46, 36, 0.22);
}

.submode-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 18px;
  padding: 0 6px;
  border-radius: 9999px;
  font-size: 9.5px;
  font-weight: 700;
  background-color: rgba(27, 46, 36, 0.12);
  color: inherit;
}

.gear-submode-btn.active .submode-count {
  background-color: #d9531e;
  color: #ffffff;
}
</style>
