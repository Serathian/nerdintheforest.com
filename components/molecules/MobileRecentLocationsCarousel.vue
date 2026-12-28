<script setup lang="ts">
import { computed, ref } from 'vue'
import type { FieldNote } from '../../types/fieldNotes'
import type { LockedLocationTeaser } from '~/composables/useNitfCms'
import { useFieldPass } from '~/composables/useFieldPass'
import {
  RECENTLY_UPDATED_LIMIT,
  getLocationActivityTimestamp,
  getLocationCardTransitionStyle,
  parseActivityTimestamp
} from '../../utils/locationUpdates'
import RecentCard from './RecentCard.vue'
import LockedRecentCard from './LockedRecentCard.vue'
import LoadingSpinner from '../atoms/LoadingSpinner.vue'

interface Props {
  fieldNotes: FieldNote[]
  lockedTeasers?: LockedLocationTeaser[]
  selectedId?: string
  hasAnyLocations?: boolean
  cmsError?: string | null
  isLoading?: boolean
  viewTransitionActive?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  lockedTeasers: () => [],
  selectedId: '',
  isLoading: false,
  viewTransitionActive: false
})

const viewAllBtnRef = ref<HTMLButtonElement | null>(null)

defineExpose({
  focusViewAll: () => viewAllBtnRef.value?.focus()
})

const emit = defineEmits<{
  (e: 'select-location', id: string): void
  (e: 'read-story', id: string): void
  (e: 'navigate', payload: { id: string; lat: number; lng: number }): void
  (e: 'view-all'): void
}>()

const { openAuthModal } = useFieldPass()

const allSortedEntries = computed(() => {
  const noteItems = props.fieldNotes.map(note => ({
    kind: 'note' as const,
    id: note.id,
    sortTime: getLocationActivityTimestamp(note),
    note
  }))
  const teaserItems = props.lockedTeasers.map(teaser => ({
    kind: 'locked' as const,
    id: teaser.id,
    sortTime: parseActivityTimestamp(teaser.updatedAt),
    teaser
  }))
  return [...noteItems, ...teaserItems].sort((a, b) => b.sortTime - a.sortTime)
})

const carouselEntries = computed(() =>
  allSortedEntries.value.slice(0, RECENTLY_UPDATED_LIMIT)
)

function unlockQuietPlace(teaser: LockedLocationTeaser) {
  openAuthModal({
    reason: 'quiet_location',
    areaName: teaser.areaName || undefined,
    returnTo: '/'
  })
}
</script>

<template>
  <div class="recent-locations-container">
    <!-- Recently Updated Header Bar with "View all" trigger -->
    <div v-if="allSortedEntries.length > 0" class="recent-header-bar font-mono">
      <span class="recent-header-label">
        {{
          allSortedEntries.length > RECENTLY_UPDATED_LIMIT
            ? `RECENTLY UPDATED (TOP ${RECENTLY_UPDATED_LIMIT} OF ${allSortedEntries.length})`
            : `RECENTLY UPDATED (${allSortedEntries.length})`
        }}
      </span>
      <button
        ref="viewAllBtnRef"
        type="button"
        class="view-all-btn font-mono"
        data-testid="recently-updated-view-all"
        @click="emit('view-all')"
      >
        <span>View all</span>
        <span class="material-symbols-outlined view-all-icon" aria-hidden="true">arrow_forward</span>
      </button>
    </div>

    <!-- Horizontal Snapping Card Carousel -->
    <div v-if="carouselEntries.length > 0" class="locations-carousel scroll-hint-x">
      <template v-for="entry in carouselEntries" :key="entry.id">
        <RecentCard
          v-if="entry.kind === 'note'"
          :id="entry.note.id"
          :style="getLocationCardTransitionStyle(entry.id, props.viewTransitionActive)"
          :title="entry.note.title"
          :category="entry.note.category"
          :area="entry.note.area"
          :time-ago="entry.note.timeAgo"
          :date="entry.note.date"
          :visited-count="entry.note.visitedCount"
          :amenities="entry.note.amenities"
          :is-field-pass="Boolean(entry.note.isFieldPass || entry.note.accessTier === 'field_pass')"
          :active="entry.note.id === selectedId"
          @click="emit('select-location', entry.note.id)"
        />

        <!-- Zero-leak Blurred Quiet Place Teaser Card -->
        <LockedRecentCard
          v-else
          :style="getLocationCardTransitionStyle(entry.id, props.viewTransitionActive)"
          :area-name="entry.teaser.areaName"
          @unlock="unlockQuietPlace(entry.teaser)"
        />
      </template>
    </div>

    <!-- Loading state when waypoints are still being fetched -->
    <div v-else-if="isLoading" class="empty-state">
      <LoadingSpinner size="md" tone="pine" label="LOADING WAYPOINTS..." />
    </div>

    <!-- Empty state when active filters yield 0 matches -->
    <div v-else class="empty-state">
      <span class="material-symbols-outlined empty-icon">explore_off</span>
      <span class="empty-title font-serif">{{
        hasAnyLocations
          ? 'No locations match active filters'
          : cmsError
            ? 'Unable to reach Basecamp CMS'
            : 'No locations published yet'
      }}</span>
      <span class="empty-desc font-mono">
        {{
          hasAnyLocations
            ? 'Try adjusting keywords or selecting ALL LOCATIONS'
            : cmsError
              ? 'Telemetry archive will sync once CMS connectivity returns.'
              : 'Field stations and shelters will appear here once published.'
        }}
      </span>
    </div>
  </div>
</template>

<style scoped>
.recent-locations-container {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  background-color: var(--color-surface-container-high, #e5d6b8);
  box-sizing: border-box;
}

.recent-header-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 16px 2px;
}

.recent-header-label {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--color-tertiary, #526056);
  text-transform: uppercase;
}

.view-all-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px 8px;
  border-radius: 9999px;
  border: 1px solid rgba(27, 46, 36, 0.22);
  background-color: rgba(255, 250, 240, 0.85);
  color: var(--color-primary, #1b2e24);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.04em;
  cursor: pointer;
  transition: all 0.15s ease;
}

.view-all-btn:hover {
  background-color: #ffffff;
  border-color: var(--color-secondary, #d9531e);
  color: var(--color-secondary, #d9531e);
}

.view-all-icon {
  font-size: 12px;
}

.locations-carousel {
  display: flex;
  align-items: stretch;
  gap: 12px;
  overflow-x: auto;
  padding: 10px 0 12px;
  scroll-padding-left: 16px;
  scroll-padding-right: 16px;
  scroll-snap-type: x mandatory;
  -webkit-overflow-scrolling: touch;
}

.locations-carousel > :first-child {
  margin-left: 16px;
}

.locations-carousel > :last-child {
  margin-right: 16px;
}

.empty-state {
  padding: 32px 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 6px;
  color: var(--color-on-surface-variant);
}

.empty-icon {
  font-size: 28px;
  color: var(--color-lichen-slate);
}

.empty-title {
  font-size: 14px;
  color: var(--color-primary);
}

.empty-desc {
  font-size: 10px;
  color: rgba(66, 72, 68, 0.7);
}
</style>
