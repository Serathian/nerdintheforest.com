<script setup lang="ts">
interface Props {
  areaName?: string | null
}

defineProps<Props>()

const emit = defineEmits<{
  (e: 'unlock'): void
}>()
</script>

<template>
  <article
    class="locked-recent-card"
    data-testid="locked-location-teaser"
    @click="emit('unlock')"
  >
    <!-- Unblurred Top Row: Quiet Lock Badge + Public Area Tag -->
    <div class="locked-card-meta-row font-mono">
      <div class="locked-meta-badges">
        <span class="locked-fp-badge">
          <span class="material-symbols-outlined locked-fp-icon" aria-hidden="true">lock</span>
          <span>QUIET</span>
        </span>
        <span v-if="areaName" class="locked-area-badge" :title="areaName">
          <span class="material-symbols-outlined locked-area-icon" aria-hidden="true">public</span>
          <span class="locked-area-text">{{ areaName }}</span>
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
            @click.stop="emit('unlock')"
          >
            <span class="material-symbols-outlined" style="font-size: 12px;" aria-hidden="true">vpn_key</span>
            <span>UNLOCK WITH FIELD PASS</span>
          </button>
        </div>
      </div>
    </div>
  </article>
</template>

<style scoped>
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
</style>
