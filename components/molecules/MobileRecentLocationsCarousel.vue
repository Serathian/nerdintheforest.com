<script setup lang="ts">
import { computed } from 'vue'
import type { FieldNote } from '../../types/fieldNotes'
import type { LockedLocationTeaser } from '~/composables/useNitfCms'
import { useFieldPass } from '~/composables/useFieldPass'
import RecentCard from './RecentCard.vue'
import LoadingSpinner from '../atoms/LoadingSpinner.vue'
import SkeletonLoader from '../atoms/SkeletonLoader.vue'

interface Props {
  fieldNotes: FieldNote[]
  lockedTeasers?: LockedLocationTeaser[]
  selectedId?: string
  hasAnyLocations?: boolean
  cmsError?: string | null
  isLoading?: boolean
  expanded?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  lockedTeasers: () => [],
  selectedId: '',
  isLoading: false,
  expanded: false
})

const emit = defineEmits<{
  (e: 'select-location', id: string): void
  (e: 'read-story', id: string): void
  (e: 'navigate', payload: { id: string; lat: number; lng: number }): void
}>()

const { openAuthModal } = useFieldPass()

function parseSortTimestamp(raw?: string | null): number {
  if (!raw) return 0
  if (raw.toUpperCase().includes('UNVISITED')) return 0
  const cleaned = raw.includes('//') ? raw.split('//')[0].trim() : raw.trim()
  if (!cleaned) return 0
  // Append UTC when parsing date-only strings like "OCT 15, 2026" to keep SSR and client sort order identical
  const hasExplicitTz = /(?:Z|[+-]\d{2}:?\d{2}|GMT|UTC)$/i.test(cleaned)
  const ms = new Date(hasExplicitTz ? cleaned : `${cleaned} UTC`).getTime()
  return Number.isNaN(ms) ? 0 : ms
}

const carouselEntries = computed(() => {
  const noteItems = props.fieldNotes.map(note => ({
    kind: 'note' as const,
    id: note.id,
    sortTime: parseSortTimestamp(note.date),
    note
  }))
  const teaserItems = props.lockedTeasers.map(teaser => ({
    kind: 'locked' as const,
    id: teaser.id,
    sortTime: parseSortTimestamp(teaser.updatedAt),
    teaser
  }))
  return [...noteItems, ...teaserItems].sort((a, b) => b.sortTime - a.sortTime)
})

function unlockQuietPlace(teaser: LockedLocationTeaser) {
  openAuthModal({
    reason: 'quiet_location',
    areaName: teaser.areaName || undefined,
    returnTo: '/'
  })
}
</script>

<template>
  <div class="recent-locations-container" data-testid="mobile-recent-locations">
    <!-- Horizontal Snapping Card Carousel (at rest) or Vertical Scrollable Grid/List (when pulled up) -->
    <div
      v-if="carouselEntries.length > 0"
      :class="[
        'locations-carousel',
        expanded ? 'is-vertical' : 'scroll-hint-x'
      ]"
      data-testid="recent-locations-scroll"
    >
      <template v-for="entry in carouselEntries" :key="entry.id">
        <RecentCard
          v-if="entry.kind === 'note'"
          :id="entry.note.id"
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
        <article
          v-else
          class="locked-recent-card"
          data-testid="locked-location-teaser"
          @click="unlockQuietPlace(entry.teaser)"
        >
          <!-- Unblurred Top Row: Quiet Lock Badge + Public Area Tag -->
          <div class="locked-card-meta-row font-mono">
            <div class="locked-meta-badges">
              <span class="locked-fp-badge">
                <span class="material-symbols-outlined locked-fp-icon" aria-hidden="true">lock</span>
                <span>QUIET</span>
              </span>
              <span v-if="entry.teaser.areaName" class="locked-area-badge" :title="entry.teaser.areaName">
                <span class="material-symbols-outlined locked-area-icon" aria-hidden="true">public</span>
                <span class="locked-area-text">{{ entry.teaser.areaName }}</span>
              </span>
            </div>
          </div>

          <!-- Blurred Static Filler Body + Centered Unlock Overlay -->
          <div class="locked-recent-stage">
            <div class="locked-filler-body" aria-hidden="true">
              <div class="locked-filler-header">
                <h3 class="locked-filler-title font-serif">Quiet Backcountry Shelter</h3>
                <div class="locked-filler-updated font-mono">
                  <span class="material-symbols-outlined locked-filler-icon">schedule</span>
                  <span>UPDATED FIELD ARCHIVE</span>
                </div>
              </div>
              <div class="locked-filler-amenities font-mono">
                <span class="locked-filler-pill">Wood Shed</span>
                <span class="locked-filler-pill">Fire Pit</span>
                <span class="locked-filler-pill">Outhouse</span>
              </div>
            </div>

            <div class="locked-recent-overlay">
              <div class="locked-recent-banner">
                <span class="locked-banner-label font-mono">QUIET PLACE</span>
                <button
                  type="button"
                  class="locked-banner-btn font-mono"
                  @click.stop="unlockQuietPlace(entry.teaser)"
                >
                  <span class="material-symbols-outlined" style="font-size: 12px;" aria-hidden="true">vpn_key</span>
                  <span>UNLOCK WITH FIELD PASS</span>
                </button>
              </div>
            </div>
          </div>
        </article>
      </template>
    </div>

    <!-- Loading state: Skeleton placeholders + LoadingSpinner -->
    <div v-else-if="isLoading" class="loading-skeleton-state">
      <div class="loading-spinner-header">
        <LoadingSpinner size="sm" tone="pine" inline label="LOADING WAYPOINTS..." />
      </div>
      <SkeletonLoader
        variant="recent-card"
        :count="3"
        :layout="expanded ? 'vertical' : 'horizontal'"
        tone="kraft"
        label="Loading recent waypoints..."
      />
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
  overflow: hidden;
}

.locations-carousel {
  display: flex;
  align-items: stretch;
  gap: 12px;
  overflow-x: auto;
  overflow-y: hidden;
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

.locations-carousel.is-vertical {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 10px;
  overflow-x: hidden;
  overflow-y: auto;
  scroll-snap-type: y proximity;
  padding: 10px 14px 16px;
  flex: 1;
  min-height: 0;
}

.locations-carousel.is-vertical > :first-child,
.locations-carousel.is-vertical > :last-child {
  margin-left: 0;
  margin-right: 0;
}

.locations-carousel.is-vertical :deep(.recent-card),
.locations-carousel.is-vertical .locked-recent-card {
  width: 100%;
  min-width: 0;
  max-width: none;
  margin-left: 0;
  margin-right: 0;
}

.loading-skeleton-state {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 10px 14px 14px;
  overflow: hidden;
}

.loading-spinner-header {
  display: flex;
  align-items: center;
  justify-content: flex-start;
}

/* Locked Quiet Place Teaser Card */
.locked-recent-card {
  width: 260px;
  min-width: 260px;
  max-width: 260px;
  flex-shrink: 0;
  scroll-snap-align: start;
  user-select: none;
  border-radius: 8px;
  padding: 12px 14px;
  background-color: #fffaf0;
  border: 1px solid rgba(212, 163, 56, 0.65);
  border-top: 3px solid #d4a338;
  box-shadow: 0 2px 10px rgba(27, 46, 36, 0.08);
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  gap: 8px;
  cursor: pointer;
  transition: all 0.18s ease;
  box-sizing: border-box;
}

.locked-recent-card:hover {
  border-color: #d4a338;
  box-shadow: 0 6px 16px rgba(27, 46, 36, 0.14);
  transform: translateY(-1px);
}

.locked-card-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.locked-meta-badges {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}

.locked-fp-badge {
  display: inline-flex;
  align-items: center;
  gap: 2.5px;
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 8px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  background-color: #1b2e24;
  color: #f5d27a;
  border: 1px solid #d4a338;
  flex-shrink: 0;
}

.locked-fp-icon {
  font-size: 10px;
}

.locked-area-badge {
  display: inline-flex;
  align-items: center;
  gap: 3.5px;
  padding: 2px 6px;
  border-radius: 4px;
  background-color: rgba(217, 83, 30, 0.1);
  border: 1px solid rgba(217, 83, 30, 0.25);
  color: var(--color-secondary, #d9531e);
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  min-width: 0;
}

.locked-area-icon {
  font-size: 10px;
  flex-shrink: 0;
}

.locked-area-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.locked-recent-stage {
  position: relative;
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  overflow: hidden;
  border-radius: 6px;
  min-height: 92px;
}

.locked-filler-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  filter: blur(5px);
  -webkit-user-select: none;
  user-select: none;
  pointer-events: none;
  opacity: 0.65;
}

.locked-filler-header {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.locked-filler-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--color-primary, #1b2e24);
}

.locked-filler-updated {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 9px;
  color: var(--color-on-surface-variant, #424844);
}

.locked-filler-icon {
  font-size: 11px;
}

.locked-filler-amenities {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding-top: 8px;
  border-top: 1px solid rgba(27, 46, 36, 0.08);
}

.locked-filler-pill {
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 8.5px;
  background-color: rgba(231, 226, 214, 0.7);
  color: var(--color-primary, #1b2e24);
}

.locked-recent-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 6px;
  background: linear-gradient(
    180deg,
    rgba(255, 250, 240, 0.35) 0%,
    rgba(255, 250, 240, 0.76) 100%
  );
}

.locked-recent-banner {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 6px;
  padding: 9px 10px;
  border-radius: 7px;
  background-color: rgba(24, 42, 33, 0.94);
  border: 1px solid rgba(212, 163, 56, 0.75);
  box-shadow: 0 6px 16px rgba(17, 30, 23, 0.24);
}

.locked-banner-label {
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #f3d078;
}

.locked-banner-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 10px;
  border-radius: 9999px;
  border: 1px solid rgba(243, 208, 120, 0.85);
  background: linear-gradient(135deg, #d4a338 0%, #b88522 100%);
  color: #16241c;
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  cursor: pointer;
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
