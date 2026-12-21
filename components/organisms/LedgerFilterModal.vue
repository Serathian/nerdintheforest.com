<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import { useNitfCms } from '~/composables/useNitfCms'
import { LOCATION_CATEGORY_LIST } from '~/utils/formatters'
import CategoryIcon from '~/components/atoms/CategoryIcon.vue'

export interface LedgerFilterState {
  category: string
  area: string
}

export interface LedgerFilterDispatch {
  isVideo: boolean
  primaryArea: string
  resolvedLocs: Array<{
    category: string
    areaId?: string
    areaName: string
  }>
}

interface Props {
  isOpen: boolean
  activeFilters: LedgerFilterState
  matchingCount: number
  dispatches?: LedgerFilterDispatch[]
}

const props = withDefaults(defineProps<Props>(), {
  dispatches: () => []
})

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'apply', filters: LedgerFilterState): void
  (e: 'reset'): void
}>()

const localCategory = ref(props.activeFilters.category)
const localArea = ref(props.activeFilters.area || 'ALL')

watch(
  () => props.isOpen,
  (open) => {
    if (open) {
      localCategory.value = props.activeFilters.category
      localArea.value = props.activeFilters.area || 'ALL'
    }
  }
)

const categories = [
  { id: 'ALL', value: 'ALL', label: 'All Dispatches', icon: 'explore' },
  { id: 'VIDEO', value: 'VIDEO', label: 'Field Films', icon: 'videocam' },
  ...LOCATION_CATEGORY_LIST
    .filter(c => c.value !== 'trailhead')
    .map(c => ({ id: c.id, value: c.value, label: c.label, icon: c.icon }))
]

const { areas: cmsAreas } = useNitfCms()

const areas = computed(() => {
  return [
    { id: 'ALL', label: 'All Areas', country: '', icon: 'public' },
    ...cmsAreas.value.map(a => ({
      id: a.slug || a.id,
      label: a.name,
      country: a.country,
      icon: a.country === 'Finland' ? 'terrain' : 'forest'
    }))
  ]
})

const liveMatchingCount = computed(() => {
  if (!props.dispatches.length) return props.matchingCount
  return props.dispatches.filter((d) => {
    if (localCategory.value === 'VIDEO') {
      if (!d.isVideo) return false
    } else if (localCategory.value !== 'ALL') {
      const matchesCat = d.resolvedLocs.some(loc => loc.category === localCategory.value)
      if (!matchesCat) return false
    }
    if (localArea.value !== 'ALL') {
      const matchesArea = d.resolvedLocs.some(
        loc => loc.areaId === localArea.value || loc.areaName.toLowerCase() === localArea.value.toLowerCase()
      ) || d.primaryArea.toLowerCase() === localArea.value.toLowerCase()
      if (!matchesArea) return false
    }
    return true
  }).length
})

const hasActiveFilters = computed(() => {
  return localCategory.value !== 'ALL' || localArea.value !== 'ALL'
})

function handleReset() {
  localCategory.value = 'ALL'
  localArea.value = 'ALL'
  emit('reset')
}

function handleApply() {
  emit('apply', {
    category: localCategory.value,
    area: localArea.value
  })
  emit('close')
}
</script>

<template>
  <Teleport to="body">
    <Transition name="modal-slide">
      <div
        v-if="isOpen"
        class="filter-modal-overlay"
        data-testid="ledger-filter-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Dispatch Filters"
      >
        <div
          class="filter-backdrop"
          @click="emit('close')"
        />

        <div class="filter-modal-sheet">
          <div class="sheet-drag-handle-wrapper">
            <div class="sheet-drag-handle" />
          </div>

          <div class="sheet-header">
            <div class="flex items-center gap-2.5">
              <span class="header-badge-icon">
                <span class="material-symbols-outlined text-[16px]">tune</span>
              </span>
              <div>
                <h2 class="font-serif text-[18px] font-normal text-primary tracking-tight leading-tight">
                  Dispatch Filters
                </h2>
                <p class="font-mono text-[9px] uppercase tracking-wider text-lichen-slate">
                  Field Ledger Archive
                </p>
              </div>
            </div>

            <button
              aria-label="Close Filters"
              class="close-btn"
              type="button"
              @click="emit('close')"
            >
              <span class="material-symbols-outlined text-[16px]">close</span>
            </button>
          </div>

          <div class="sheet-body scrollbar-none">
            <section class="filter-section">
              <div class="section-header font-mono">
                <span class="section-title">Dispatch &amp; Waypoint Category</span>
                <span class="section-line" />
              </div>

              <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <button
                  v-for="cat in categories"
                  :key="cat.id"
                  :class="[
                    'category-pill font-mono',
                    localCategory === cat.id ? 'active' : ''
                  ]"
                  :data-testid="`ledger-filter-category-${cat.id}`"
                  type="button"
                  @click="localCategory = cat.id"
                >
                  <span
                    v-if="cat.id === 'ALL' || cat.id === 'VIDEO'"
                    class="material-symbols-outlined text-[14px] leading-none"
                    :class="localCategory === cat.id ? 'text-secondary' : 'text-lichen-slate'"
                  >
                    {{ cat.icon }}
                  </span>
                  <CategoryIcon
                    v-else
                    :category="cat.value"
                    :size="14"
                    :class="localCategory === cat.id ? 'text-secondary' : 'text-lichen-slate'"
                  />
                  <span>{{ cat.label }}</span>
                </button>
              </div>
            </section>

            <section v-if="areas.length > 1" class="filter-section">
              <div class="section-header font-mono">
                <span class="section-title">Expedition Area</span>
                <span class="section-line" />
              </div>

              <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <button
                  v-for="area in areas"
                  :key="area.id"
                  :class="[
                    'category-pill font-mono',
                    localArea === area.id ? 'active' : ''
                  ]"
                  :data-testid="`ledger-filter-area-${area.id}`"
                  type="button"
                  @click="localArea = area.id"
                >
                  <span
                    class="material-symbols-outlined text-[14px]"
                    :class="localArea === area.id ? 'text-secondary' : 'text-lichen-slate'"
                  >
                    {{ area.icon }}
                  </span>
                  <span>{{ area.label }}</span>
                  <span
                    v-if="area.country"
                    class="area-badge-chip"
                  >
                    {{ area.country }}
                  </span>
                </button>
              </div>
            </section>
          </div>

          <div class="sheet-footer">
            <button
              class="reset-btn font-mono"
              type="button"
              :disabled="!hasActiveFilters"
              title="Reset all filters to default"
              data-testid="ledger-filter-reset"
              @click="handleReset"
            >
              <span class="material-symbols-outlined text-[15px]">restart_alt</span>
              <span>RESET</span>
            </button>

            <button
              class="apply-btn font-mono"
              type="button"
              data-testid="ledger-filter-apply"
              @click="handleApply"
            >
              <span class="material-symbols-outlined text-[16px] text-secondary">explore</span>
              <span>APPLY // {{ liveMatchingCount }} FOUND</span>
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.filter-modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  pointer-events: none;
}

.filter-backdrop {
  position: fixed;
  inset: 0;
  background-color: rgba(18, 30, 24, 0.45);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  pointer-events: auto;
}

.filter-modal-sheet {
  position: relative;
  width: 100%;
  max-width: 540px;
  max-height: 85vh;
  background-color: #faf4e8;
  border-top-left-radius: 20px;
  border-top-right-radius: 20px;
  border-top: 1.5px solid rgba(115, 120, 116, 0.4);
  border-left: 1px solid rgba(115, 120, 116, 0.3);
  border-right: 1px solid rgba(115, 120, 116, 0.3);
  box-shadow: 0 -16px 40px rgba(18, 30, 24, 0.28);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  pointer-events: auto;
  z-index: 1;
}

.sheet-drag-handle-wrapper {
  width: 100%;
  display: flex;
  justify-content: center;
  padding-top: 8px;
  padding-bottom: 2px;
  background-color: #faf4e8;
}

.sheet-drag-handle {
  width: 36px;
  height: 4px;
  border-radius: 9999px;
  background-color: rgba(115, 120, 116, 0.35);
}

.sheet-header {
  width: 100%;
  padding: 8px 18px 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid rgba(115, 120, 116, 0.22);
  background-color: #faf4e8;
  flex-shrink: 0;
}

.header-badge-icon {
  width: 28px;
  height: 28px;
  border-radius: 6px;
  background-color: rgba(217, 83, 30, 0.1);
  color: var(--color-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(217, 83, 30, 0.25);
  flex-shrink: 0;
}

.close-btn {
  width: 28px;
  height: 28px;
  border-radius: 9999px;
  background-color: rgba(237, 228, 210, 0.6);
  border: 1px solid rgba(115, 120, 116, 0.3);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--color-lichen-slate);
  cursor: pointer;
  transition: all 0.15s ease;
}

.close-btn:hover {
  background-color: #ede4d2;
  color: var(--color-primary);
  border-color: rgba(115, 120, 116, 0.5);
}

.close-btn:active {
  transform: scale(0.95);
}

.sheet-body {
  overflow-y: auto;
  padding: 16px 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  flex: 1;
}

.filter-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.section-header {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 10px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--color-lichen-slate);
  font-weight: 600;
}

.section-line {
  flex: 1;
  height: 1px;
  background-color: rgba(115, 120, 116, 0.2);
}

.category-pill {
  width: 100%;
  height: 32px;
  padding: 0 8px;
  border-radius: 9999px;
  font-size: 10px;
  line-height: 1;
  font-weight: 500;
  letter-spacing: 0.02em;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  background-color: #f4ecda;
  border: 1px solid rgba(115, 120, 116, 0.3);
  color: var(--color-on-surface-variant);
  cursor: pointer;
  transition: all 0.15s ease;
  user-select: none;
}

.category-pill:hover:not(.active) {
  background-color: #ede2cd;
  border-color: rgba(115, 120, 116, 0.5);
  color: var(--color-primary);
}

.category-pill.active {
  background-color: var(--color-primary);
  color: #fef9ed;
  border-color: var(--color-primary);
  box-shadow: 0 2px 6px rgba(27, 46, 36, 0.18);
  font-weight: 600;
}

.area-badge-chip {
  font-size: 8.5px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 1px 4px;
  border-radius: 3px;
  background-color: rgba(115, 120, 116, 0.15);
  margin-left: 2px;
}

.category-pill.active .area-badge-chip {
  background-color: rgba(255, 255, 255, 0.2);
  color: #fef9ed;
}

.sheet-footer {
  padding: 12px 18px;
  padding-bottom: max(16px, env(safe-area-inset-bottom));
  border-top: 1px solid rgba(115, 120, 116, 0.22);
  background: rgba(250, 244, 232, 0.98);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.reset-btn {
  flex: 1 1 0;
  height: 42px;
  border-radius: 8px;
  border: 1px solid rgba(115, 120, 116, 0.35);
  background-color: #f4ecda;
  color: var(--color-primary);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  cursor: pointer;
  transition: all 0.15s ease;
  user-select: none;
}

.reset-btn:hover:not(:disabled) {
  background-color: #ede2cd;
  border-color: rgba(115, 120, 116, 0.5);
  color: var(--color-secondary);
}

.reset-btn:active:not(:disabled) {
  transform: scale(0.98);
}

.reset-btn:disabled {
  background-color: rgba(115, 120, 116, 0.08);
  border-color: rgba(115, 120, 116, 0.18);
  color: rgba(115, 120, 116, 0.4);
  cursor: not-allowed;
  opacity: 0.6;
}

.apply-btn {
  flex: 3 1 0;
  height: 42px;
  border-radius: 8px;
  background-color: var(--color-primary);
  color: #faf4e8;
  border: 1px solid rgba(27, 46, 36, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  box-shadow: 0 2px 8px rgba(27, 46, 36, 0.16);
  cursor: pointer;
  transition: all 0.15s ease;
  white-space: nowrap;
}

.apply-btn:hover {
  background-color: #264032;
  box-shadow: 0 4px 12px rgba(27, 46, 36, 0.22);
}

.apply-btn:active {
  transform: scale(0.99);
}

.modal-slide-enter-active,
.modal-slide-leave-active {
  transition: transform 0.28s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.22s ease;
}

.modal-slide-enter-from,
.modal-slide-leave-to {
  transform: translateY(100%);
  opacity: 0;
}
</style>
