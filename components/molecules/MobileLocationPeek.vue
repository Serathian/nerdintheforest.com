<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { FieldNote, LinkedDispatch } from '../../types/fieldNotes'
import { getLocationCategoryMeta } from '../../utils/formatters'
import { usePullableSheet } from '~/composables/usePullableSheet'
import CategoryIcon from '../atoms/CategoryIcon.vue'
import ElevationProfile from '../atoms/ElevationProfile.vue'
import SkeletonLoader from '../atoms/SkeletonLoader.vue'

interface Props {
  location: FieldNote
  elevationGainLoss: { up: number; down: number } | null
  startElevation: number
  dispatches?: LinkedDispatch[]
  expanded?: boolean
  isLoading?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  dispatches: () => [],
  expanded: false,
  isLoading: false
})

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'navigate', note: FieldNote): void
  (e: 'update:expanded', value: boolean): void
  (e: 'open-dispatches'): void
}>()

const internalExpanded = ref(props.expanded)
watch(() => props.expanded, (val) => {
  internalExpanded.value = val
})

const {
  isExpanded,
  isDragging,
  isSpringing,
  didDrag,
  sheetStyle,
  toggle: toggleSheet,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel
} = usePullableSheet({
  isExpanded: internalExpanded,
  collapsedHeight: 176,
  expandedHeight: 460,
  onExpandedChange: (val) => emit('update:expanded', val)
})

function handleToggleExpand() {
  if (didDrag.value) return
  toggleSheet()
}

const latestDispatch = computed(() => props.dispatches[0] ?? null)

const isCopied = ref(false)
let copyTimer: ReturnType<typeof setTimeout> | null = null

async function handleShare() {
  if (typeof window === 'undefined') return
  const slug = props.location.slug || props.location.id
  const shareUrl = `${window.location.origin}/?location=${encodeURIComponent(slug)}`
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share({
        title: props.location.title,
        url: shareUrl
      })
      return
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(shareUrl)
      isCopied.value = true
      if (copyTimer) clearTimeout(copyTimer)
      copyTimer = setTimeout(() => {
        isCopied.value = false
      }, 2000)
    }
  } catch {
    // Ignore user-cancelled share dialog or clipboard errors
  }
}
</script>

<template>
  <div
    :class="[
      'location-peek-base',
      {
        'field-pass-peek': location.isFieldPass || location.accessTier === 'field_pass',
        'is-expanded': isExpanded,
        'is-dragging': isDragging,
        'is-springing': isSpringing
      }
    ]"
    :style="isDragging ? sheetStyle : undefined"
    data-testid="mobile-location-peek"
  >
    <!-- Pullable Drag Handle Header -->
    <div
      class="peek-drag-zone"
      data-testid="location-peek-drag-handle"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerCancel"
    >
      <span class="peek-drag-pill" aria-hidden="true" />
      <button
        type="button"
        class="peek-expand-toggle font-mono"
        :aria-expanded="isExpanded"
        :aria-label="isExpanded ? 'Collapse location details' : 'Expand location details'"
        data-testid="peek-expand-toggle"
        @click.stop="handleToggleExpand"
      >
        <span>{{ isExpanded ? 'LESS' : 'PULL FOR DETAILS' }}</span>
        <span class="material-symbols-outlined peek-expand-icon" aria-hidden="true">
          {{ isExpanded ? 'keyboard_arrow_down' : 'keyboard_arrow_up' }}
        </span>
      </button>
    </div>

    <SkeletonLoader
      v-if="isLoading"
      variant="location-peek"
      :count="1"
      tone="parchment"
      label="Loading location details..."
    />

    <template v-else>
      <!-- Location Header Bar (Always visible at rest) -->
      <div class="peek-header-row">
        <div class="tag-badges-group">
          <span
            v-if="location.isFieldPass || location.accessTier === 'field_pass'"
            class="field-pass-peek-badge font-mono"
          >
            <span class="material-symbols-outlined fp-peek-icon" aria-hidden="true">verified</span>
            <span>QUIET // FIELD PASS</span>
          </span>

          <span
            v-if="location.hammockApproved"
            class="hammock-peek-badge font-mono"
            data-testid="peek-hammock-stamp"
          >
            <span class="material-symbols-outlined hammock-peek-icon" aria-hidden="true">forest</span>
            <span>HAMMOCK APPROVED</span>
          </span>

          <span v-if="location.area" class="area-badge font-mono">
            <span class="material-symbols-outlined area-icon">public</span>
            {{ location.area }}
          </span>

          <span v-if="location.elevation" class="elevation-badge font-mono">
            <span class="material-symbols-outlined elev-icon">terrain</span>
            {{ location.elevation }}m
          </span>

          <span v-if="(location.visitedCount ?? 0) > 0" class="visited-badge visited font-mono">
            <span class="material-symbols-outlined check-icon">check_circle</span>
            VISITED {{ location.visitedCount }}x
          </span>
          <span v-else class="visited-badge unvisited font-mono">
            <span class="material-symbols-outlined check-icon">radio_button_unchecked</span>
            NOT VISITED
          </span>
        </div>

        <!-- Close Button (Returns to Search & Filter only) -->
        <button
          class="peek-close-btn"
          type="button"
          title="Close location peek & return to search"
          aria-label="Close location peek"
          @click="emit('close')"
        >
          <span class="material-symbols-outlined" style="font-size: 16px;">close</span>
        </button>
      </div>

      <!-- Location Title & Compact Telemetry (Always visible at rest) -->
      <div class="title-meta-group">
        <h2 class="location-title font-serif">
          {{ location.title }}
        </h2>
        <div class="location-coords-row font-mono" data-testid="peek-telemetry-row">
          <span v-if="location.category" class="coords-stamp">
            {{ getLocationCategoryMeta(location.category).label }}
          </span>
          <span v-if="location.category && (location.distanceKm != null || location.elevation)" class="coords-divider">•</span>
          <span v-if="location.distanceKm != null" class="coords-stamp">
            {{ location.distanceKm }} KM
          </span>
          <span v-if="location.distanceKm != null && location.elevation" class="coords-divider">•</span>
          <span v-if="location.elevation" class="elevation-stamp">
            {{ location.elevation }}M ELEV
          </span>
        </div>
      </div>

      <!-- Expanded Details: Media, Description, Amenities, Trailhead & Dispatches Summary -->
      <div v-if="isExpanded || isDragging" class="peek-expanded-body" data-testid="peek-expanded-body">
        <!-- Location Preview Photo / Video -->
        <div
          v-if="location.heroVideo || location.heroImage"
          class="peek-media-preview"
          data-testid="location-preview-media"
        >
          <video
            v-if="location.heroVideo"
            :src="location.heroVideo"
            :poster="location.heroImage || undefined"
            class="peek-media-img"
            autoplay
            muted
            loop
            playsinline
            preload="metadata"
          />
          <img
            v-else-if="location.heroImage"
            :src="location.heroImage"
            :alt="location.title"
            class="peek-media-img"
            fetchpriority="low"
            decoding="async"
          />
        </div>

        <!-- Description -->
        <p v-if="location.description" class="peek-description" data-testid="peek-description">
          {{ location.description }}
        </p>

        <!-- Amenities Widgets -->
        <div class="amenities-row" data-testid="peek-amenities-row">
          <span v-if="location.category" class="amenity-widget font-mono">
            <CategoryIcon :category="location.category" :size="13" class="widget-icon" />
            <span>{{ getLocationCategoryMeta(location.category).label }}</span>
          </span>
          <template v-if="location.amenities && location.amenities.length > 0">
            <span v-for="(amenity, idx) in location.amenities" :key="idx" class="amenity-widget font-mono">
              <span class="material-symbols-outlined widget-icon">{{ amenity.icon }}</span>
              <span>{{ amenity.label }}</span>
            </span>
          </template>
          <span v-else-if="!location.category" class="amenities-empty-hint font-mono">
            <span class="material-symbols-outlined text-[13px] opacity-70">shield_with_heart</span>
            <span>UNVERIFIED AMENITIES • SITE PENDING FIELD VISIT</span>
          </span>
        </div>

        <!-- Topographic Elevation Profile Graph / Trailhead -->
        <div v-if="location.trailhead && elevationGainLoss" data-testid="peek-trailhead-section">
          <ElevationProfile
            :start-elevation="startElevation"
            :destination-elevation="location.elevation"
            :elevation-gain="elevationGainLoss.up"
            :elevation-loss="elevationGainLoss.down"
            :distance-km="location.distanceKm"
            :trailhead-name="location.trailhead.name"
            :destination-name="location.title"
          />
        </div>

        <!-- Dispatches Summary -->
        <div class="peek-dispatches-summary" data-testid="peek-dispatches-summary">
          <div class="dispatches-summary-info">
            <span class="material-symbols-outlined summary-icon" aria-hidden="true">history_edu</span>
            <div class="summary-text-col">
              <span class="summary-label font-mono">
                FIELD DISPATCHES ({{ dispatches.length }})
              </span>
              <span class="summary-sub font-serif">
                {{ latestDispatch ? `${latestDispatch.title} • ${latestDispatch.date}` : 'No field dispatches filed yet' }}
              </span>
            </div>
          </div>
          <button
            v-if="dispatches.length > 0"
            type="button"
            class="summary-open-btn font-mono"
            data-testid="peek-open-dispatches-btn"
            @click="emit('open-dispatches')"
          >
            VIEW
          </button>
        </div>
      </div>

      <!-- Action Buttons Row: Navigate, Share, Details (Always visible at rest) -->
      <div class="peek-actions-row">
        <button
          v-if="location.trailhead || location.hasParking"
          class="action-btn trailhead-btn font-mono"
          type="button"
          title="Directions to trailhead"
          data-testid="peek-navigate-btn"
          @click="emit('navigate', location)"
        >
          <span class="material-symbols-outlined btn-icon">directions</span>
          <span>NAVIGATE</span>
        </button>
        <button
          v-else
          class="action-btn trailhead-btn disabled font-mono"
          type="button"
          title="No trailhead access available"
          data-testid="peek-navigate-btn"
          disabled
        >
          <span class="material-symbols-outlined btn-icon">explore_off</span>
          <span>NAVIGATE</span>
        </button>

        <button
          class="action-btn share-btn font-mono"
          type="button"
          title="Share location map link"
          data-testid="peek-share-btn"
          @click="handleShare"
        >
          <span class="material-symbols-outlined btn-icon">{{ isCopied ? 'check' : 'share' }}</span>
          <span>{{ isCopied ? 'COPIED' : 'SHARE' }}</span>
        </button>

        <NuxtLink
          :to="`/locations/${location.slug || location.id}`"
          class="action-btn dossier-link-btn font-mono"
          title="Open full surveyor dossier and photo archive"
          data-testid="peek-details-btn"
        >
          <span>DETAILS</span>
          <span class="material-symbols-outlined btn-icon">open_in_new</span>
        </NuxtLink>
      </div>
    </template>
  </div>
</template>

<style scoped>
.location-peek-base {
  width: 100%;
  padding: 6px 16px 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  box-sizing: border-box;
  overflow: hidden;
  max-height: 68dvh;
  --spring-easing: linear(
    0, 0.009, 0.035 2.1%, 0.141 4.4%, 0.723 12.9%, 0.938 16.7%, 1.017,
    1.077 20.4%, 1.121, 1.149 24.3%, 1.159, 1.163 27.6%, 1.154,
    1.129 32.8%, 1.051 41.2%, 1.017 46%, 0.991 51.4%, 0.98 57.6%,
    0.985 67.3%, 1.001 84.3%, 1
  );
  transition: max-height 0.4s var(--spring-easing);
}

@supports not (transition-timing-function: linear(0, 1)) {
  .location-peek-base {
    transition: max-height 0.34s cubic-bezier(0.16, 1, 0.3, 1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .location-peek-base {
    transition: none;
  }
}

.location-peek-base.field-pass-peek {
  background: linear-gradient(180deg, rgba(212, 163, 56, 0.14) 0%, transparent 100%);
  border-top: 2.5px solid #d4a338;
}

.peek-drag-zone {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  padding: 4px 0 2px;
  touch-action: none;
  cursor: grab;
  user-select: none;
}

.location-peek-base.is-dragging .peek-drag-zone {
  cursor: grabbing;
}

.peek-drag-pill {
  width: 36px;
  height: 4px;
  border-radius: 9999px;
  background-color: rgba(27, 46, 36, 0.22);
}

.peek-expand-toggle {
  position: absolute;
  right: 0;
  top: 0;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 1px 6px;
  border-radius: 9999px;
  border: 1px solid rgba(115, 120, 116, 0.28);
  background-color: var(--color-surface-container, #eedfc5);
  color: var(--color-primary);
  font-size: 8px;
  font-weight: 700;
  letter-spacing: 0.06em;
  cursor: pointer;
}

.peek-expand-icon {
  font-size: 13px;
  color: var(--color-secondary);
}

.peek-expanded-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow-y: auto;
  max-height: 42dvh;
  padding-right: 2px;
}

.peek-description {
  font-family: var(--font-serif);
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--color-on-surface-variant);
  margin: 0;
}

.peek-dispatches-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 6px;
  background-color: var(--color-surface-container, #eedfc5);
  border: 1px solid rgba(115, 120, 116, 0.3);
}

.dispatches-summary-info {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.summary-icon {
  font-size: 16px;
  color: var(--color-secondary);
  flex-shrink: 0;
}

.summary-text-col {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.summary-label {
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--color-primary);
}

.summary-sub {
  font-size: 11px;
  color: var(--color-on-surface-variant);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.summary-open-btn {
  padding: 4px 8px;
  border-radius: 4px;
  background-color: var(--color-primary);
  color: #faf4e8;
  border: none;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.06em;
  cursor: pointer;
  flex-shrink: 0;
}

.field-pass-peek-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 7px;
  border-radius: 4px;
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  background-color: #1b2e24;
  color: #f5d27a;
  border: 1px solid #d4a338;
}

.fp-peek-icon {
  font-size: 11px;
  color: #f5d27a;
}

.hammock-peek-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  background-color: rgba(45, 90, 63, 0.12);
  color: #1f4b33;
  border: 1px solid #2d5a3f;
}

.hammock-peek-icon {
  font-size: 11px;
  color: #2d5a3f;
}

.peek-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.tag-badges-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.area-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  background-color: rgba(217, 83, 30, 0.1);
  color: var(--color-secondary);
  border: 1px solid rgba(217, 83, 30, 0.3);
}

.area-icon {
  font-size: 11px;
}

.elevation-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.05em;
  background-color: var(--color-surface-container);
  color: var(--color-primary);
  border: 1px solid rgba(115, 120, 116, 0.35);
}

.elev-icon {
  font-size: 11px;
  color: var(--color-secondary);
}

.visited-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.visited-badge.visited {
  background-color: var(--color-primary-container);
  color: #ffffff;
  border: 1px solid rgba(27, 46, 36, 0.4);
}

.visited-badge.unvisited {
  background-color: var(--color-surface-container);
  color: var(--color-on-surface-variant);
  border: 1px solid rgba(194, 200, 194, 0.5);
}

.check-icon {
  font-size: 11px;
}

.peek-close-btn {
  width: 26px;
  height: 26px;
  border-radius: 9999px;
  background-color: var(--color-surface-container);
  border: 1px solid rgba(115, 120, 116, 0.3);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--color-on-surface);
  cursor: pointer;
  transition: all 0.15s ease;
  flex-shrink: 0;
}

.peek-close-btn:hover {
  background-color: var(--color-secondary);
  color: #ffffff;
  border-color: var(--color-secondary);
}

.title-meta-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.location-title {
  font-size: 20px;
  line-height: 1.25;
  color: var(--color-primary);
  font-weight: 500;
  letter-spacing: -0.01em;
  margin: 0;
}

.peek-media-preview {
  position: relative;
  display: block;
  width: 100%;
  height: 112px;
  border-radius: 6px;
  overflow: hidden;
  background-color: #1b2e24;
  border: 1px solid rgba(115, 120, 116, 0.3);
  flex-shrink: 0;
}

.peek-media-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.location-coords-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 10px;
  color: var(--color-lichen-slate);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.coords-stamp {
  color: var(--color-primary);
  font-weight: 600;
}

.coords-divider {
  color: rgba(115, 120, 116, 0.4);
}

.elevation-stamp {
  color: var(--color-secondary);
  font-weight: 600;
}

/* AMENITIES */
.amenities-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.amenity-widget {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 6px;
  border-radius: 4px;
  background-color: var(--color-surface-container);
  border: 1px solid rgba(194, 200, 194, 0.5);
  color: var(--color-primary);
  font-size: 10px;
  font-weight: 500;
  line-height: 1;
}

.widget-icon {
  font-size: 12px;
  color: var(--color-secondary);
}

.amenities-empty-hint {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.05em;
  color: var(--color-lichen-slate);
  padding: 4px 8px;
  background-color: var(--color-surface-container);
  border: 1px dashed rgba(115, 120, 116, 0.35);
  border-radius: 4px;
}

/* ACTION BUTTONS */
.peek-actions-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-top: 2px;
}

.action-btn {
  flex: 1 1 0;
  min-width: 0;
  height: 32px;
  padding: 0 8px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  white-space: nowrap;
  cursor: pointer;
  transition: all 0.15s ease;
}

.action-btn:active:not(:disabled) {
  transform: scale(0.98);
}

.dossier-link-btn {
  text-decoration: none;
  background-color: transparent;
  color: var(--color-secondary, #d9531e);
  border: 1px solid rgba(217, 83, 30, 0.45);
}

.dossier-link-btn:hover {
  background-color: rgba(217, 83, 30, 0.08);
  border-color: var(--color-secondary, #d9531e);
}

.trailhead-btn,
.share-btn {
  background-color: var(--color-surface-container-high);
  color: var(--color-primary);
  border: 1px solid rgba(115, 120, 116, 0.4);
}

.trailhead-btn:hover:not(:disabled),
.share-btn:hover {
  background-color: #ede2cd;
  border-color: var(--color-primary);
}

.trailhead-btn.disabled {
  opacity: 0.5;
  cursor: not-allowed;
  pointer-events: none;
  background-color: var(--color-surface-container);
  color: var(--color-lichen-slate);
  border-color: rgba(115, 120, 116, 0.25);
}

.btn-icon {
  font-size: 13px;
}
</style>
