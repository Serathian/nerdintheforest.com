<script setup lang="ts">
import { computed } from 'vue'
import type { Trip } from '~/types/models'
import type { LedgerTripDayNode } from '~/utils/tripNavigation'
import { formatDispatchDateRange } from '~/utils/formatters'

const props = defineProps<{
  trip: Trip
  days: LedgerTripDayNode<any>[]
  publishedCount: number
}>()

const dateRangeLabel = computed(() => {
  if (!props.trip.startDate && !props.trip.endDate) return ''
  return formatDispatchDateRange(props.trip.startDate, props.trip.endDate)
})
</script>

<template>
  <section
    class="ledger-trip-group"
    :aria-label="`Multi-day expedition: ${trip.title}`"
  >
    <!-- Editorial Expedition Header -->
    <header class="trip-group-header">
      <div class="trip-header-main">
        <div class="trip-eyebrow-row font-mono">
          <span class="trip-eyebrow">EXPEDITION</span>
          <span v-if="dateRangeLabel" class="trip-date-span">
            · {{ dateRangeLabel }}
          </span>
        </div>
        <h2 class="trip-group-title font-serif">{{ trip.title }}</h2>
        <p v-if="trip.summary" class="trip-group-summary font-serif">
          {{ trip.summary }}
        </p>
      </div>

      <span class="trip-count-meta font-mono">
        {{ publishedCount }} / {{ trip.totalDays }} DAYS
      </span>
    </header>

    <!-- Vertical Waypoint Trail + Day Dispatch Cards -->
    <div class="trip-trail-list" role="list" aria-label="Expedition day trail">
      <div
        v-for="(day, idx) in days"
        :key="day.dayNumber"
        role="listitem"
        :class="[
          'trip-trail-row',
          {
            'is-first': idx === 0,
            'is-last': idx === days.length - 1,
            'is-coming-soon': day.status === 'coming_soon'
          }
        ]"
      >
        <!-- Left Cartographic Trail Rail -->
        <div class="trail-rail" aria-hidden="true">
          <div class="trail-marker-group">
            <span
              :class="[
                'trail-waypoint-dot',
                day.status === 'published' ? 'is-published' : 'is-coming-soon'
              ]"
            />
            <span class="trail-day-label font-mono">DAY {{ day.dayNumber }}</span>
          </div>
        </div>

        <!-- Right Content Column (Published Dispatch Card or Coming Soon Entry) -->
        <div class="trail-day-content">
          <slot
            v-if="day.status === 'published'"
            name="day"
            :day="day"
            :index="idx"
          />
          <div
            v-else
            class="trail-coming-soon"
            aria-disabled="true"
          >
            <span class="coming-soon-kicker font-mono">
              DAY {{ day.dayNumber }} · FIELD DISPATCH COMING SOON
            </span>
            <span class="coming-soon-note font-serif">
              Notes from this leg of the expedition have not been filed yet.
            </span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.ledger-trip-group {
  background-color: var(--color-surface-container-low, #f7f0e2);
  border: 1px solid var(--color-card-border, rgba(27, 46, 36, 0.16));
  border-radius: var(--radius-lg, 8px);
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

@media (min-width: 640px) {
  .ledger-trip-group {
    padding: 22px;
  }
}

.trip-group-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--color-card-border, rgba(27, 46, 36, 0.16));
}

.trip-header-main {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  flex: 1;
}

.trip-eyebrow-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.trip-eyebrow {
  color: var(--color-secondary, #d9531e);
}

.trip-date-span {
  color: var(--color-tertiary, #526056);
  font-weight: 500;
}

.trip-group-title {
  font-size: 22px;
  line-height: 1.22;
  font-weight: 500;
  color: var(--color-on-surface, #1d1c14);
  margin: 0;
}

.trip-group-summary {
  font-size: 13.5px;
  line-height: 1.5;
  color: var(--color-on-surface-variant, #424844);
  margin: 2px 0 0;
}

.trip-count-meta {
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--color-tertiary, #526056);
  white-space: nowrap;
  padding-top: 2px;
}

/* Vertical Cartographic Trail Layout */
.trip-trail-list {
  display: flex;
  flex-direction: column;
}

.trip-trail-row {
  display: grid;
  grid-template-columns: 52px minmax(0, 1fr);
  gap: 10px;
  align-items: stretch;
}

@media (min-width: 640px) {
  .trip-trail-row {
    grid-template-columns: 68px minmax(0, 1fr);
    gap: 14px;
  }
}

.trip-trail-row:not(.is-last) .trail-day-content {
  padding-bottom: 16px;
}

.trail-rail {
  position: relative;
  display: flex;
  justify-content: center;
  align-items: flex-start;
}

/* Continuous vertical dashed trail line */
.trail-rail::before {
  content: '';
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  top: 0;
  bottom: 0;
  width: 0;
  border-left: 1.5px dashed var(--color-outline-variant, #c2c8c2);
}

.trip-trail-row.is-first .trail-rail::before {
  top: 18px;
}

.trip-trail-row.is-last .trail-rail::before {
  bottom: calc(100% - 18px);
}

.trip-trail-row.is-first.is-last .trail-rail::before {
  display: none;
}

.trail-marker-group {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  margin-top: 12px;
  padding: 4px 4px;
  background-color: var(--color-surface-container-low, #f7f0e2);
}

.trail-waypoint-dot {
  width: 11px;
  height: 11px;
  border-radius: var(--radius-pill, 9999px);
  flex-shrink: 0;
}

.trail-waypoint-dot.is-published {
  background-color: var(--color-primary, #1b2e24);
  border: 2px solid var(--color-surface-container-low, #f7f0e2);
  box-shadow: 0 0 0 1.5px var(--color-primary, #1b2e24);
}

.trail-waypoint-dot.is-coming-soon {
  background-color: var(--color-surface-container-low, #f7f0e2);
  border: 1.5px dashed var(--color-outline-variant, #c2c8c2);
}

.trail-day-label {
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--color-primary, #1b2e24);
  white-space: nowrap;
}

.trip-trail-row.is-coming-soon .trail-day-label {
  color: var(--color-tertiary, #526056);
}

.trail-day-content {
  min-width: 0;
}

.trail-coming-soon {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 16px;
  background-color: var(--color-surface-bright, #faf4e8);
  border: 1px dashed var(--color-outline-variant, #c2c8c2);
  border-radius: var(--radius-lg, 8px);
}

.coming-soon-kicker {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.07em;
  color: var(--color-tertiary, #526056);
}

.coming-soon-note {
  font-size: 13px;
  line-height: 1.45;
  color: var(--color-on-surface-variant, #424844);
}
</style>
