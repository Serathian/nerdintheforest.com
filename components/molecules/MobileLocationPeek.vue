<script setup lang="ts">
import type { FieldNote } from '../../types/fieldNotes'
import ElevationProfile from '../atoms/ElevationProfile.vue'

interface Props {
  location: FieldNote
  elevationGainLoss: { up: number; down: number } | null
  startElevation: number
}

defineProps<Props>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'navigate', note: FieldNote): void
}>()
</script>

<template>
  <div :class="['location-peek-base', { 'field-pass-peek': location.isFieldPass || location.accessTier === 'field_pass' }]">
    <!-- Location Header Bar -->
    <div class="peek-header-row">
      <div class="tag-badges-group">
        <span
          v-if="location.isFieldPass || location.accessTier === 'field_pass'"
          class="field-pass-peek-badge font-mono"
        >
          <span class="material-symbols-outlined fp-peek-icon" aria-hidden="true">verified</span>
          <span>QUIET // FIELD PASS</span>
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

    <!-- Location Title -->
    <div class="title-meta-group">
      <h2 class="location-title font-serif">
        {{ location.title }}
      </h2>
    </div>

    <!-- Amenities Widgets (Lean-to, Firewood, Lake Water, Toilet, etc.) -->
    <div class="amenities-row">
      <template v-if="location.amenities && location.amenities.length > 0">
        <span v-for="(amenity, idx) in location.amenities" :key="idx" class="amenity-widget font-mono">
          <span class="material-symbols-outlined widget-icon">{{ amenity.icon }}</span>
          <span>{{ amenity.label }}</span>
        </span>
      </template>
      <span v-else class="amenities-empty-hint font-mono">
        <span class="material-symbols-outlined text-[13px] opacity-70">shield_with_heart</span>
        <span>UNVERIFIED AMENITIES • SITE PENDING FIELD VISIT</span>
      </span>
    </div>

    <!-- Topographic Elevation Profile Graph (above navigate button) -->
    <ElevationProfile
      v-if="location.trailhead && elevationGainLoss"
      :start-elevation="startElevation"
      :destination-elevation="location.elevation"
      :elevation-gain="elevationGainLoss.up"
      :elevation-loss="elevationGainLoss.down"
      :distance-km="location.distanceKm"
      :trailhead-name="location.trailhead.name"
      :destination-name="location.title"
    />

    <!-- Action Buttons Row (only shown if location has a trailhead or on-site parking) -->
    <div class="peek-actions-row">
      <button
        v-if="location.trailhead || location.hasParking"
        class="action-btn trailhead-btn font-mono"
        type="button"
        title="Directions from current location"
        @click="emit('navigate', location)"
      >
        <span class="material-symbols-outlined btn-icon">directions</span>
        <span>NAVIGATE TO TRAILHEAD</span>
      </button>
      <button
        v-else
        class="action-btn trailhead-btn disabled font-mono"
        type="button"
        disabled
      >
        <span class="material-symbols-outlined btn-icon">explore_off</span>
        <span>TRAILHEAD ACCESS OFF-GRID</span>
      </button>

      <NuxtLink
        :to="`/locations/${location.slug || location.id}`"
        class="action-btn dossier-link-btn font-mono"
        title="Open full surveyor dossier and photo archive"
      >
        <span>FULL DOSSIER & PHOTOS</span>
        <span class="material-symbols-outlined btn-icon">open_in_new</span>
      </NuxtLink>
    </div>
  </div>
</template>

<style scoped>
.location-peek-base {
  width: 100%;
  padding: 14px 16px 10px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-sizing: border-box;
}

.location-peek-base.field-pass-peek {
  background: linear-gradient(180deg, rgba(212, 163, 56, 0.14) 0%, transparent 100%);
  border-top: 2.5px solid #d4a338;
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
  gap: 8px;
  padding-top: 2px;
}

.dossier-link-btn {
  white-space: nowrap;
  text-decoration: none;
  background-color: transparent;
  color: var(--color-secondary, #d9531e);
  border: 1.5px solid rgba(217, 83, 30, 0.4);
  padding: 0 12px;
  height: 38px;
  border-radius: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  transition: all 0.15s ease;
}

.dossier-link-btn:hover {
  background-color: rgba(217, 83, 30, 0.08);
  border-color: var(--color-secondary, #d9531e);
}

.trailhead-btn {
  width: 100%;
  height: 38px;
  border-radius: 8px;
  background-color: var(--color-surface-container-high);
  color: var(--color-primary);
  border: 1.5px solid rgba(115, 120, 116, 0.4);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  cursor: pointer;
  transition: all 0.15s ease;
}

.trailhead-btn:hover {
  background-color: #ede2cd;
  border-color: var(--color-primary);
}

.trailhead-btn:active {
  transform: scale(0.99);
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
  font-size: 14px;
}
</style>
