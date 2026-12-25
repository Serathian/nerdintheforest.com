<script setup lang="ts">
import type { TripNavigation } from '~/utils/tripNavigation'

defineProps<{
  navigation: TripNavigation
}>()
</script>

<template>
  <nav
    class="dispatch-trip-nav"
    aria-label="Expedition day navigation"
  >
    <div class="trip-nav-header">
      <div class="trip-nav-title-group">
        <span class="trip-nav-eyebrow font-mono">
          <span class="material-symbols-outlined trip-nav-icon" aria-hidden="true">hiking</span>
          <span>MULTI-DAY EXPEDITION</span>
        </span>
        <h2 class="trip-nav-title font-serif">{{ navigation.trip.title }}</h2>
      </div>
      <span class="trip-day-counter font-mono">
        DAY {{ navigation.currentDay }} OF {{ navigation.totalDays }}
      </span>
    </div>

    <!-- Previous / Next Day Cards -->
    <div
      v-if="navigation.previousDay || navigation.nextDay"
      class="trip-adjacent-grid"
    >
      <template v-if="navigation.previousDay">
        <NuxtLink
          v-if="navigation.previousDay.status === 'published'"
          :to="`/dispatches/${encodeURIComponent(navigation.previousDay.slug)}`"
          class="trip-nav-card is-prev is-published"
        >
          <span class="nav-card-kicker font-mono">
            <span class="material-symbols-outlined text-[14px]" aria-hidden="true">arrow_back</span>
            <span>PREVIOUS DAY · DAY {{ navigation.previousDay.dayNumber }}</span>
          </span>
          <span class="nav-card-title font-serif">{{ navigation.previousDay.title }}</span>
        </NuxtLink>
        <div
          v-else
          class="trip-nav-card is-prev is-coming-soon"
          aria-disabled="true"
        >
          <span class="nav-card-kicker font-mono">
            <span class="material-symbols-outlined text-[14px]" aria-hidden="true">arrow_back</span>
            <span>PREVIOUS DAY · DAY {{ navigation.previousDay.dayNumber }}</span>
          </span>
          <span class="nav-card-coming-soon font-mono">
            <span class="material-symbols-outlined text-[14px]" aria-hidden="true">schedule</span>
            <span>Coming soon</span>
          </span>
        </div>
      </template>

      <template v-if="navigation.nextDay">
        <NuxtLink
          v-if="navigation.nextDay.status === 'published'"
          :to="`/dispatches/${encodeURIComponent(navigation.nextDay.slug)}`"
          class="trip-nav-card is-next is-published"
        >
          <span class="nav-card-kicker font-mono">
            <span>NEXT DAY · DAY {{ navigation.nextDay.dayNumber }}</span>
            <span class="material-symbols-outlined text-[14px]" aria-hidden="true">arrow_forward</span>
          </span>
          <span class="nav-card-title font-serif">{{ navigation.nextDay.title }}</span>
        </NuxtLink>
        <div
          v-else
          class="trip-nav-card is-next is-coming-soon"
          aria-disabled="true"
        >
          <span class="nav-card-kicker font-mono">
            <span>NEXT DAY · DAY {{ navigation.nextDay.dayNumber }}</span>
            <span class="material-symbols-outlined text-[14px]" aria-hidden="true">schedule</span>
          </span>
          <span class="nav-card-coming-soon font-mono">
            <span>Coming soon</span>
          </span>
        </div>
      </template>
    </div>
  </nav>
</template>

<style scoped>
.dispatch-trip-nav {
  width: 100%;
  margin: 0;
  padding: 24px 20px;
  border-radius: 0;
  background-color: var(--color-surface-container-low, #f7f0e2);
  border-top: 1px solid var(--color-card-border, rgba(27, 46, 36, 0.16));
}

@media (min-width: 640px) {
  .dispatch-trip-nav {
    padding: 28px 36px;
  }
}

.trip-nav-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}

.trip-nav-title-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.trip-nav-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--color-secondary, #d9531e);
}

.trip-nav-icon {
  font-size: 14px;
}

.trip-nav-title {
  font-size: 20px;
  line-height: 1.25;
  color: var(--color-primary, #1b2e24);
  margin: 0;
}

.trip-day-counter {
  display: inline-flex;
  align-items: center;
  padding: 4px 10px;
  border-radius: 4px;
  background-color: var(--color-primary, #1b2e24);
  color: #faf4e8;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  white-space: nowrap;
}

.trip-adjacent-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
}

@media (min-width: 640px) {
  .trip-adjacent-grid {
    grid-template-columns: 1fr 1fr;
  }

  .trip-nav-card.is-next:first-child {
    grid-column: 2;
  }
}

.trip-nav-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px 16px;
  border-radius: 8px;
  text-decoration: none;
  transition: all 0.16s ease;
}

.trip-nav-card.is-next {
  text-align: right;
  align-items: flex-end;
}

.trip-nav-card.is-published {
  background-color: #faf4e8;
  border: 1px solid rgba(27, 46, 36, 0.2);
  color: var(--color-on-surface, #1d1c14);
}

.trip-nav-card.is-published:hover {
  border-color: var(--color-secondary, #d9531e);
  transform: translateY(-1px);
}

.trip-nav-card.is-coming-soon {
  background-color: rgba(250, 244, 232, 0.45);
  border: 1px dashed var(--color-outline-variant, #c2c8c2);
  color: var(--color-tertiary, #526056);
  cursor: default;
}

.nav-card-kicker {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--color-secondary, #d9531e);
}

.trip-nav-card.is-coming-soon .nav-card-kicker {
  color: var(--color-tertiary, #526056);
}

.nav-card-title {
  font-size: 15px;
  line-height: 1.35;
  color: var(--color-primary, #1b2e24);
}

.nav-card-coming-soon {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--color-tertiary, #526056);
}
</style>
