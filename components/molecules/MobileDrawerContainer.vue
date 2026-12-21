<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { usePullableSheet } from '~/composables/usePullableSheet'

interface Props {
  isOpen: boolean
  isExpanded?: boolean
  tabTitle: string
  tabIcon: string
  tabCount?: number
  drawerHeight?: string
  expandedHeight?: string
  expandable?: boolean
  backdrop?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  isExpanded: false,
  tabCount: undefined,
  drawerHeight: '388px',
  expandedHeight: '540px',
  expandable: true,
  backdrop: true
})

const emit = defineEmits<{
  (e: 'update:isOpen', value: boolean): void
  (e: 'update:isExpanded', value: boolean): void
  (e: 'toggle'): void
}>()

const internalExpanded = ref(props.isExpanded)
watch(() => props.isExpanded, (val) => {
  internalExpanded.value = val
})

const parsedDrawerHeight = computed(() => {
  const n = Number.parseInt(props.drawerHeight, 10)
  return Number.isFinite(n) && n > 94 ? n : 388
})

const parsedExpandedHeight = computed(() => {
  const n = Number.parseInt(props.expandedHeight, 10)
  const fallback = Math.max(parsedDrawerHeight.value + 140, 520)
  return Number.isFinite(n) && n > parsedDrawerHeight.value ? n : fallback
})

const sheetOpenModel = computed({
  get: () => props.isOpen,
  set: (val: boolean) => {
    emit('update:isOpen', val)
    if (!val && internalExpanded.value) {
      internalExpanded.value = false
      emit('update:isExpanded', false)
    }
  }
})

const {
  isDragging,
  isSpringing,
  didDrag,
  dragHeightPx,
  overshootPx,
  sheetStyle,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel
} = usePullableSheet({
  isExpanded: sheetOpenModel,
  collapsedHeight: 94,
  expandedHeight: () => (internalExpanded.value ? parsedExpandedHeight.value : parsedDrawerHeight.value),
  onExpandedChange: (open) => {
    if (!open && internalExpanded.value) {
      internalExpanded.value = false
      emit('update:isExpanded', false)
    }
  }
})

function handlePointerUp(event: PointerEvent) {
  const wasOpen = props.isOpen
  const draggedHeight = dragHeightPx.value
  const wasDrag = didDrag.value
  onPointerUp(event)

  // If already open and user pulled noticeably past drawerHeight, promote to full vertical expansion
  if (props.expandable && wasDrag && wasOpen && draggedHeight !== null) {
    if (draggedHeight > parsedDrawerHeight.value + 48 && !internalExpanded.value) {
      internalExpanded.value = true
      emit('update:isExpanded', true)
      emit('update:isOpen', true)
    } else if (draggedHeight < parsedDrawerHeight.value - 48 && internalExpanded.value) {
      internalExpanded.value = false
      emit('update:isExpanded', false)
      emit('update:isOpen', true)
    }
  }
}

function toggle() {
  if (didDrag.value) return
  const next = !props.isOpen
  emit('update:isOpen', next)
  if (!next && internalExpanded.value) {
    internalExpanded.value = false
    emit('update:isExpanded', false)
  }
  emit('toggle')
}

function toggleVerticalExpand() {
  if (!props.expandable || didDrag.value) return
  if (!props.isOpen) {
    emit('update:isOpen', true)
    internalExpanded.value = true
    emit('update:isExpanded', true)
    return
  }
  const next = !internalExpanded.value
  internalExpanded.value = next
  emit('update:isExpanded', next)
}

function close() {
  if (props.isOpen) {
    emit('update:isOpen', false)
  }
  if (internalExpanded.value) {
    internalExpanded.value = false
    emit('update:isExpanded', false)
  }
}

const computedSheetStyle = computed(() => {
  const base: Record<string, string> = {
    '--drawer-height': internalExpanded.value ? `${parsedExpandedHeight.value}px` : props.drawerHeight
  }
  if (sheetStyle.value.height) {
    base.height = String(sheetStyle.value.height)
    base.transition = 'none'
  } else if (isOpenOrExpandedHeight.value) {
    base.height = isOpenOrExpandedHeight.value
  }
  return base
})

const isOpenOrExpandedHeight = computed(() => {
  if (!props.isOpen) return undefined
  if (internalExpanded.value) return `min(76dvh, ${parsedExpandedHeight.value}px)`
  return undefined
})
</script>

<template>
  <div class="mobile-drawer-shell">
    <!-- Viewport Backdrop: Smooth fade dismiss catcher on map click -->
    <Transition name="fade-backdrop">
      <div v-if="backdrop && isOpen" class="drawer-backdrop" aria-label="Collapse drawer" @click="close" />
    </Transition>

    <div class="drawer-dock-container mobile-map-bottom-container">
      <!-- ===================================================================== -->
      <!-- SECTION 1: MAIN SECTION (Always visible at rest, sitting above tab)   -->
      <!-- ===================================================================== -->
      <div class="main-section-card mobile-drawer-main-card">
        <slot name="main" />
      </div>

      <!-- ===================================================================== -->
      <!-- SECTION 2: COLLAPSIBLE PULLABLE DRAWER SHEET (Tier 2 in stack)        -->
      <!-- ===================================================================== -->
      <div
        :class="[
          'collapsible-drawer-sheet',
          {
            'is-open': isOpen,
            'is-expanded': isOpen && internalExpanded,
            'is-dragging': isDragging,
            'is-springing': isSpringing
          }
        ]"
        :style="computedSheetStyle"
        :data-overshoot="overshootPx"
      >
        <!-- Asymmetric 2/3 Ledger Tab Row (Tier 2 in stack) + Pull Handle -->
        <div
          class="tab-shelf-row"
          data-testid="drawer-pull-handle"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="handlePointerUp"
          @pointercancel="onPointerCancel"
        >
          <button
            class="ledger-tab-btn font-mono"
            type="button"
            :aria-expanded="isOpen"
            :aria-label="isOpen ? `Collapse ${tabTitle}` : `Open ${tabTitle}`"
            @click.stop="toggle"
          >
            <span class="drawer-drag-pill" aria-hidden="true" />
            <div class="tab-main-info">
              <span class="material-symbols-outlined tab-icon">{{ tabIcon }}</span>
              <span class="tab-text">{{ tabTitle }}</span>
              <span v-if="tabCount != null && tabCount >= 0" class="tab-badge" data-testid="drawer-tab-count">
                {{ tabCount }}
              </span>
            </div>
            <div class="tab-arrow-wrap">
              <span class="material-symbols-outlined tab-chevron">
                {{ isOpen ? 'keyboard_arrow_down' : 'keyboard_arrow_up' }}
              </span>
            </div>
          </button>

          <!-- Right 1/3 shoulder: Expand-to-list control when open, transparent tap target otherwise -->
          <div class="tab-right-shoulder" @click.stop="toggle">
            <button
              v-if="expandable && isOpen"
              type="button"
              class="shoulder-expand-btn font-mono"
              :aria-pressed="internalExpanded"
              :aria-label="internalExpanded ? `Switch ${tabTitle} to compact strip` : `Expand ${tabTitle} to full list`"
              data-testid="drawer-expand-list-btn"
              @click.stop="toggleVerticalExpand"
            >
              <span class="material-symbols-outlined shoulder-expand-icon" aria-hidden="true">
                {{ internalExpanded ? 'view_carousel' : 'view_agenda' }}
              </span>
              <span>{{ internalExpanded ? 'STRIP' : 'LIST ALL' }}</span>
            </button>
          </div>
        </div>

        <!-- Drawer Content Body: solid Kraft backing extending to bottom: 0 behind nav -->
        <div class="drawer-content-body">
          <div :class="['drawer-slot-wrapper', { 'is-visible': isOpen || isDragging }]">
            <slot name="drawer" :is-expanded="internalExpanded" />
          </div>
        </div>
      </div>

      <!-- Dock tabs spacer: Height of all tabs below main section card (Tier 1 + Tier 2 = 94px) -->
      <div class="dock-tabs-spacer" />
    </div>
  </div>
</template>

<style scoped>
.mobile-drawer-shell {
  position: static;
  --tier1-nav-height: 60px;
  --tier2-tab-height: 38px;
  --tabs-stacked-height: calc(var(--tier1-nav-height) + var(--tier2-tab-height));
  --spring-easing: linear(
    0, 0.009, 0.035 2.1%, 0.141 4.4%, 0.723 12.9%, 0.938 16.7%, 1.017,
    1.077 20.4%, 1.121, 1.149 24.3%, 1.159, 1.163 27.6%, 1.154,
    1.129 32.8%, 1.051 41.2%, 1.017 46%, 0.991 51.4%, 0.98 57.6%,
    0.985 67.3%, 1.001 84.3%, 1
  );
}

/* Translucent backdrop behind drawer for outside dismiss */
.drawer-backdrop {
  position: fixed;
  inset: 0;
  z-index: 35;
  background: transparent;
  pointer-events: auto;
}

.fade-backdrop-enter-active,
.fade-backdrop-leave-active {
  transition: opacity 0.25s ease;
}

.fade-backdrop-enter-from,
.fade-backdrop-leave-to {
  opacity: 0;
}

/* Fixed Dock Container at bottom of viewport: sits behind BottomNav (z-index 40 vs 50) */
.drawer-dock-container {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  width: 100%;
  z-index: 40;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
}

/* Spacer ensuring main-section-card sits exactly atop the stacked tabs (Tier 1 + Tier 2 = 94px) */
.dock-tabs-spacer {
  height: var(--tabs-stacked-height, 94px);
  width: 100%;
  pointer-events: none;
  flex-shrink: 0;
}

/* ========================================================================= */
/* SECTION 1: MAIN SECTION (Tier 3 in stack)                                 */
/* ========================================================================= */
.main-section-card {
  width: 100%;
  border-top-left-radius: 16px;
  border-top-right-radius: 16px;
  background-color: var(--color-floating-bg, #faf4e8);
  border-top: 1.5px solid rgba(115, 120, 116, 0.4);
  box-shadow: 0 -8px 24px rgba(27, 46, 36, 0.16);
  pointer-events: auto;
  height: min-content;
  position: absolute;
  padding-bottom: 5px;
  bottom: 0;
  z-index: 10;
  box-sizing: border-box;
  overflow: hidden;
  transition: opacity 0.25s ease, box-shadow 0.3s ease;
}

.main-section-card::after {
  content: '';
  display: block;
  height: var(--tabs-stacked-height, 94px);
  width: 100%;
  pointer-events: none;
  flex-shrink: 0;
}

/* ========================================================================= */
/* SECTION 2: COLLAPSIBLE PULLABLE DRAWER SHEET (Tier 2 in stack)            */
/* ========================================================================= */
.collapsible-drawer-sheet {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: var(--tabs-stacked-height, 94px);
  z-index: 30;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  pointer-events: none;
  background: transparent;
  overflow: hidden;
  transition: height 0.42s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.36s ease;
  transition-timing-function: var(--spring-easing), ease;
  will-change: height;
}

@supports not (transition-timing-function: linear(0, 1)) {
  .collapsible-drawer-sheet {
    transition: height 0.36s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.36s ease;
  }
}

@media (prefers-reduced-motion: reduce) {
  .collapsible-drawer-sheet {
    transition: none;
  }
}

.collapsible-drawer-sheet.is-dragging {
  pointer-events: auto;
}

/* When expanded, the drawer rises up from behind the nav tabs and over the main section */
.collapsible-drawer-sheet.is-open {
  height: min-content;
  pointer-events: auto;
}

.collapsible-drawer-sheet.is-open::after {
  content: '';
  display: block;
  height: var(--tier1-nav-height, 94px);
  background: var(--color-surface-container-high, #e5d6b8);
  width: 100%;
  pointer-events: none;
  flex-shrink: 0;
}

/* ========================================================================= */
/* ASYMMETRIC 2/3 LEDGER TAB ROW (Tier 2 Tab)                                */
/* ========================================================================= */
.tab-shelf-row {
  width: 100%;
  height: var(--tier2-tab-height, 38px);
  display: flex;
  align-items: flex-end;
  position: relative;
  box-sizing: border-box;
  flex-shrink: 0;
  pointer-events: auto;
  touch-action: none;
}

.ledger-tab-btn {
  position: relative;
  width: 66.7%;
  height: 100%;
  padding: 2px 14px 0 16px;
  background-color: var(--color-surface-container-high, #e5d6b8);
  border: none;
  border-top: 1.5px solid rgba(115, 120, 116, 0.45);
  border-right: 1.5px solid rgba(115, 120, 116, 0.45);
  border-top-left-radius: 0;
  border-bottom-left-radius: 0;
  border-top-right-radius: 14px;
  border-bottom-right-radius: 0;
  border-bottom: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: grab;
  user-select: none;
  box-shadow: 2px -2px 6px rgba(27, 46, 36, 0.08);
  transition: filter 0.15s ease, background-color 0.2s ease;
  z-index: 2;
  margin-bottom: -1px;
}

.collapsible-drawer-sheet.is-dragging .ledger-tab-btn {
  cursor: grabbing;
}

.drawer-drag-pill {
  position: absolute;
  top: 4px;
  left: 50%;
  transform: translateX(-50%);
  width: 28px;
  height: 3px;
  border-radius: 9999px;
  background-color: rgba(27, 46, 36, 0.22);
  pointer-events: none;
}

.ledger-tab-btn:hover {
  filter: brightness(0.97);
}

.tab-main-info {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.tab-icon {
  font-size: 16px;
  color: var(--color-secondary);
  flex-shrink: 0;
}

.tab-text {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.07em;
  color: var(--color-primary);
  text-transform: uppercase;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tab-badge {
  font-size: 9px;
  padding: 1px 5px;
  border-radius: 9999px;
  background-color: rgba(27, 46, 36, 0.1);
  border: 1px solid rgba(115, 120, 116, 0.35);
  color: var(--color-primary);
  font-weight: 700;
  flex-shrink: 0;
}

.tab-arrow-wrap {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.tab-chevron {
  font-size: 18px;
  color: var(--color-secondary);
  transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}

/* RIGHT 1/3 SHOULDER */
.tab-right-shoulder {
  flex: 1;
  height: 100%;
  background: transparent;
  border: none;
  cursor: pointer;
  position: relative;
  z-index: 1;
  pointer-events: none;
  border-bottom: 1.5px solid rgba(115, 120, 116, 0.45);
  display: flex;
  align-items: center;
  justify-content: flex-end;
  padding-right: 10px;
  transition: background-color 0.3s ease, border-color 0.3s ease;
}

.collapsible-drawer-sheet.is-open .tab-right-shoulder {
  border-bottom: 1.5px solid rgba(115, 120, 116, 0.45);
  pointer-events: auto;
}

.shoulder-expand-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px 8px;
  border-radius: 9999px;
  background-color: var(--color-surface-container-high, #e5d6b8);
  border: 1px solid rgba(115, 120, 116, 0.45);
  color: var(--color-primary);
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.05em;
  cursor: pointer;
  box-shadow: 0 1px 4px rgba(27, 46, 36, 0.12);
}

.shoulder-expand-btn:hover {
  background-color: #dccaa6;
}

.shoulder-expand-icon {
  font-size: 12px;
  color: var(--color-secondary);
}

/* ========================================================================= */
/* DRAWER CONTENT BODY                                                       */
/* ========================================================================= */
.drawer-content-body {
  width: 100%;
  flex: 1;
  background-color: var(--color-surface-container-high, #e5d6b8);
  box-shadow: 0 -4px 16px rgba(27, 46, 36, 0.12);
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  overflow: hidden;
  min-height: 0;
}

.drawer-slot-wrapper {
  width: 100%;
  height: 100%;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  overflow: hidden;
  transition: opacity 0.28s ease, visibility 0.28s;
}

.collapsible-drawer-sheet.is-open .drawer-slot-wrapper,
.drawer-slot-wrapper.is-visible {
  opacity: 1;
  visibility: visible;
  pointer-events: auto;
}
</style>
