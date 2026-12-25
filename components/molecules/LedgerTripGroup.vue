<script setup lang="ts">
import { computed } from 'vue'
import type { Trip } from '~/types/models'
import type { LedgerTripDayNode } from '~/utils/tripNavigation'
import { formatDispatchDateRange } from '~/utils/formatters'

const props = defineProps<{
  trip: Trip
  days: LedgerTripDayNode<any>[]
  publishedCount?: number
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
    <div class="trip-trail-list" role="list" aria-label="Expedition day trail">
      <!-- Expedition Title Row anchored at the top of the trail -->
      <header class="trip-trail-row is-header">
        <span class="trail-origin-dot" aria-hidden="true" />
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
      </header>

      <!-- Day Rows with integrated edge markers along the vertical trail -->
      <div
        v-for="(day, idx) in days"
        :key="day.dayNumber"
        role="listitem"
        :class="[
          'trip-trail-row',
          {
            'is-last': idx === days.length - 1,
            'is-coming-soon': day.status === 'coming_soon'
          }
        ]"
      >
        <div class="trail-day-card-wrap">
          <span
            :class="[
              'trail-day-badge font-mono',
              day.status === 'published' ? 'is-published' : 'is-coming-soon'
            ]"
            aria-hidden="true"
          >
            D{{ day.dayNumber }}
          </span>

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
  display: flex;
  flex-direction: column;
}

.trip-trail-list {
  position: relative;
  display: flex;
  flex-direction: column;
  padding-left: 20px;
}

.trip-trail-row {
  position: relative;
}

/* Continuous vertical dashed trail spine along the left edge */
.trip-trail-row::before {
  content: '';
  position: absolute;
  left: -10px;
  top: 0;
  bottom: 0;
  width: 0;
  border-left: 1.5px dashed rgba(27, 46, 36, 0.28);
}

.trip-trail-row.is-header::before {
  top: 10px;
}

.trip-trail-row.is-last::before {
  bottom: 50%;
}

.trail-origin-dot {
  position: absolute;
  left: -15.5px;
  top: 3px;
  z-index: 1;
  width: 11px;
  height: 11px;
  border-radius: var(--radius-pill, 9999px);
  background-color: var(--color-surface, #f4ecda);
  border: 2.5px solid var(--color-secondary, #d9531e);
  box-shadow: 0 0 0 2px var(--color-surface, #f4ecda);
}

.trip-header-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  padding-bottom: 8px;
}

.trip-eyebrow-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  font-size: 9.5px;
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
  font-size: 18px;
  line-height: 1.2;
  font-weight: 500;
  color: var(--color-on-surface, #1d1c14);
  margin: 0;
}

.trip-group-summary {
  font-size: 12.5px;
  line-height: 1.4;
  color: var(--color-on-surface-variant, #424844);
  margin: 1px 0 0;
}

.trip-trail-row:not(.is-header):not(.is-last) .trail-day-card-wrap {
  margin-bottom: 8px;
}

.trail-day-card-wrap {
  position: relative;
}

/* Integrated Day Marker: text centered on trail line (-10px), right edge extending under the card */
.trail-day-badge {
  position: absolute;
  left: -20px;
  top: 50%;
  transform: translateY(-50%);
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 20px;
  padding: 0 8px 0 0;
  border-radius: 5px 0 0 5px;
  font-size: 8.5px;
  font-weight: 800;
  letter-spacing: 0.04em;
  line-height: 1;
}

.trail-day-card-wrap > :not(.trail-day-badge) {
  position: relative;
  z-index: 2;
}

.trail-day-badge.is-published {
  background-color: var(--color-secondary, #d9531e);
  color: #faf4e8;
  border: 1.5px solid var(--color-surface, #f4ecda);
  box-shadow: 0 0 0 2px var(--color-surface, #f4ecda), 0 2px 6px rgba(27, 46, 36, 0.22);
}

.trail-day-badge.is-coming-soon {
  background-color: var(--color-surface-container, #eedfc5);
  color: var(--color-primary, #1b2e24);
  border: 1.5px solid var(--color-outline, #737874);
  box-shadow: 0 0 0 2px var(--color-surface, #f4ecda);
}

.trail-coming-soon {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 12px 10px 16px;
  background-color: var(--color-surface-bright, #faf4e8);
  border: 1px dashed var(--color-outline-variant, #c2c8c2);
  border-radius: var(--radius-lg, 8px);
}

.coming-soon-kicker {
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.07em;
  color: var(--color-tertiary, #526056);
}

.coming-soon-note {
  font-size: 12.5px;
  font-style: italic;
  line-height: 1.4;
  color: var(--color-on-surface-variant, #424844);
}
</style>
