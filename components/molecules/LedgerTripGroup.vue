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
    <!-- Expedition Header -->
    <header class="trip-group-header">
      <div class="trip-header-main">
        <div class="trip-eyebrow-row font-mono">
          <span class="trip-eyebrow">
            <span class="material-symbols-outlined trip-eyebrow-icon" aria-hidden="true">hiking</span>
            <span>MULTI-DAY EXPEDITION</span>
          </span>
          <span v-if="dateRangeLabel" class="trip-date-span">
            · {{ dateRangeLabel }}
          </span>
        </div>
        <h2 class="trip-group-title font-serif">{{ trip.title }}</h2>
        <p v-if="trip.summary" class="trip-group-summary font-serif">
          {{ trip.summary }}
        </p>
      </div>

      <span class="trip-count-pill font-mono">
        {{ publishedCount }} / {{ trip.totalDays }} DAYS
      </span>
    </header>

    <!-- Atlas Waypoint-Style Day Track -->
    <div class="timeline-stepper-track scroll-hint-x" role="list" aria-label="Expedition day waypoints">
      <div class="timeline-row">
        <template v-for="(day, idx) in days" :key="day.dayNumber">
          <!-- Published Waypoint Node -->
          <NuxtLink
            v-if="day.status === 'published'"
            role="listitem"
            :to="`/dispatches/${encodeURIComponent(day.slug)}`"
            :title="`Day ${day.dayNumber}: ${day.title}`"
            class="timeline-step-chip is-published font-mono"
          >
            <div class="step-chip-top">
              <span class="step-day-tag">DAY {{ day.dayNumber }}</span>
              <span v-if="day.distanceKm != null" class="step-dist-tag">
                {{ day.distanceKm.toFixed(1) }} KM
              </span>
            </div>
            <span class="step-chip-title font-serif">{{ day.title }}</span>
          </NuxtLink>

          <!-- Unpublished / Coming Soon Waypoint Node -->
          <div
            v-else
            role="listitem"
            title="Coming soon"
            class="timeline-step-chip is-coming-soon font-mono"
            aria-disabled="true"
          >
            <div class="step-chip-top">
              <span class="step-day-tag">DAY {{ day.dayNumber }}</span>
              <span class="material-symbols-outlined step-soon-icon" aria-hidden="true">schedule</span>
            </div>
            <span class="step-chip-coming-soon">Coming soon</span>
          </div>

          <!-- Leg Connector between Waypoint Nodes -->
          <div
            v-if="idx < days.length - 1"
            class="timeline-leg-connector"
            aria-hidden="true"
          >
            <span class="leg-connector-line" />
            <span class="leg-connector-dot" />
          </div>
        </template>
      </div>
    </div>

    <!-- Nested Clean Dispatch Cards -->
    <div class="trip-group-cards">
      <slot />
    </div>
  </section>
</template>

<style scoped>
.ledger-trip-group {
  background-color: var(--color-surface-container, #f3ede1);
  border: 1px solid rgba(27, 46, 36, 0.22);
  border-top: 3px solid var(--color-primary, #1b2e24);
  border-radius: 10px;
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  box-shadow: 0 4px 16px rgba(27, 46, 36, 0.06);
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
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: #c85a32;
}

.trip-eyebrow-icon {
  font-size: 14px;
}

.trip-date-span {
  color: var(--color-tertiary, #526056);
  font-weight: 600;
}

.trip-group-title {
  font-size: 22px;
  line-height: 1.2;
  font-weight: 600;
  color: var(--color-primary, #1b2e24);
  margin: 0;
}

.trip-group-summary {
  font-size: 13.5px;
  line-height: 1.45;
  color: var(--color-on-surface-variant, #424844);
  margin: 2px 0 0;
}

.trip-count-pill {
  display: inline-flex;
  align-items: center;
  padding: 4px 10px;
  border-radius: 4px;
  background-color: var(--color-primary, #1b2e24);
  color: #faf4e8;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  white-space: nowrap;
}

/* Atlas Dispatch Inspection Waypoint Stepper Aesthetic */
.timeline-stepper-track {
  width: 100%;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  padding: 2px 0 4px;
}

.timeline-row {
  display: flex;
  align-items: center;
  gap: 0;
  min-width: min-content;
}

.timeline-step-chip {
  position: relative;
  background-color: var(--color-surface-container-low, #f8f3e7);
  border: 1px solid var(--color-outline-variant, #c2c8c2);
  border-radius: 6px;
  padding: 7px 10px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  transition: all 0.16s ease;
  user-select: none;
  box-sizing: border-box;
  width: 146px;
  min-width: 132px;
  max-width: 164px;
  flex-shrink: 0;
  text-decoration: none;
}

.timeline-step-chip.is-published {
  cursor: pointer;
}

.timeline-step-chip.is-published:hover {
  background-color: #fef9ed;
  border-color: var(--color-secondary, #d9531e);
  transform: translateY(-1px);
  box-shadow: 0 3px 10px rgba(27, 46, 36, 0.1);
}

.timeline-step-chip.is-coming-soon {
  background-color: rgba(248, 243, 231, 0.55);
  border: 1px dashed var(--color-outline-variant, #c2c8c2);
  opacity: 0.82;
  cursor: default;
}

.step-chip-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.step-day-tag {
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #c85a32;
}

.timeline-step-chip.is-coming-soon .step-day-tag {
  color: var(--color-tertiary, #526056);
}

.step-dist-tag {
  font-size: 9px;
  font-weight: 600;
  color: var(--color-tertiary, #526056);
}

.step-soon-icon {
  font-size: 12px;
  color: var(--color-tertiary, #526056);
}

.step-chip-title {
  font-size: 12.5px;
  line-height: 1.25;
  font-weight: 500;
  color: var(--color-primary, #1b2e24);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.step-chip-coming-soon {
  font-size: 10.5px;
  font-weight: 600;
  color: var(--color-tertiary, #526056);
}

.timeline-leg-connector {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 28px;
  height: 44px;
  flex-shrink: 0;
}

.leg-connector-line {
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  transform: translateY(-50%);
  height: 0;
  border-top: 1.5px dashed var(--color-outline-variant, #c2c8c2);
}

.leg-connector-dot {
  position: relative;
  z-index: 2;
  width: 6px;
  height: 6px;
  border-radius: 9999px;
  background-color: var(--color-surface-container-low, #f8f3e7);
  border: 1.5px solid var(--color-outline-variant, #c2c8c2);
}

.trip-group-cards {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
</style>
