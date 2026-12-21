<script setup lang="ts">
import { computed } from 'vue'

export type SkeletonVariant = 'recent-card' | 'dispatch-card' | 'location-peek' | 'list-row' | 'block'

interface Props {
  variant?: SkeletonVariant
  count?: number
  lines?: number
  layout?: 'horizontal' | 'vertical'
  tone?: 'parchment' | 'kraft'
  label?: string
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'recent-card',
  count: 3,
  lines: 3,
  layout: 'horizontal',
  tone: 'kraft',
  label: 'Loading content...'
})

const items = computed(() => Array.from({ length: Math.max(1, props.count) }, (_, i) => i))
const textLines = computed(() => Array.from({ length: Math.max(1, props.lines) }, (_, i) => i))
</script>

<template>
  <div
    :class="['nitf-skeleton-wrapper', `nitf-skeleton-wrapper--${tone}`]"
    data-testid="skeleton-loader"
  >
    <span class="sr-only" role="status" aria-live="polite">{{ label }}</span>

    <div
      :class="[
        'nitf-skeleton-container',
        `nitf-skeleton-container--${variant}`,
        `nitf-skeleton-container--${layout}`
      ]"
      aria-busy="true"
      aria-hidden="true"
      inert
    >
      <template v-if="variant === 'recent-card'">
        <article
          v-for="idx in items"
          :key="idx"
          :class="['skeleton-card', 'skeleton-recent-card', { 'is-vertical': layout === 'vertical' }]"
        >
          <div class="sk-meta-row">
            <span class="sk-pill sk-pill--sm" />
            <span class="sk-pill sk-pill--md" />
          </div>
          <div class="sk-header-group">
            <div class="sk-bar sk-bar--title" />
            <div class="sk-bar sk-bar--sub" />
          </div>
          <div class="sk-chips-row">
            <span class="sk-chip" />
            <span class="sk-chip sk-chip--wide" />
            <span class="sk-chip" />
          </div>
        </article>
      </template>

      <template v-else-if="variant === 'dispatch-card'">
        <article
          v-for="idx in items"
          :key="idx"
          :class="['skeleton-card', 'skeleton-dispatch-card', { 'is-vertical': layout === 'vertical' }]"
        >
          <div class="sk-dispatch-top">
            <div class="sk-dispatch-title-row">
              <div class="sk-bar sk-bar--title" />
              <span class="sk-pill sk-pill--xs" />
            </div>
            <div class="sk-bar sk-bar--body" />
            <div class="sk-bar sk-bar--short" />
          </div>
          <div class="sk-dispatch-footer">
            <div class="sk-btn" />
          </div>
        </article>
      </template>

      <template v-else-if="variant === 'location-peek'">
        <div class="skeleton-peek-card">
          <div class="sk-meta-row">
            <div class="sk-chips-row">
              <span class="sk-pill sk-pill--sm" />
              <span class="sk-pill sk-pill--xs" />
              <span class="sk-pill sk-pill--md" />
            </div>
            <span class="sk-circle-btn" />
          </div>
          <div class="sk-bar sk-bar--heading" />
          <div class="sk-media-block" />
          <div class="sk-chips-row">
            <span class="sk-chip sk-chip--wide" />
            <span class="sk-chip" />
            <span class="sk-chip" />
          </div>
          <div class="sk-actions-row">
            <span class="sk-btn sk-btn--flex" />
            <span class="sk-btn sk-btn--flex" />
            <span class="sk-btn sk-btn--flex" />
          </div>
        </div>
      </template>

      <template v-else-if="variant === 'list-row'">
        <div v-for="idx in items" :key="idx" class="skeleton-list-row">
          <span class="sk-dot" />
          <div class="sk-list-lines">
            <div class="sk-bar sk-bar--title" />
            <div class="sk-bar sk-bar--sub" />
          </div>
          <span class="sk-pill sk-pill--xs" />
        </div>
      </template>

      <template v-else>
        <div class="skeleton-block-group">
          <div
            v-for="lineIdx in textLines"
            :key="lineIdx"
            :class="[
              'sk-bar',
              lineIdx === textLines.length - 1 && textLines.length > 1 ? 'sk-bar--short' : 'sk-bar--body'
            ]"
          />
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.nitf-skeleton-wrapper {
  width: 100%;
  box-sizing: border-box;
  --skeleton-surface: var(--color-surface-container-high, #e5d6b8);
  --skeleton-ink: var(--color-primary, #1b2e24);
  --skeleton-tone: color-mix(in oklab, var(--skeleton-surface) 84%, var(--skeleton-ink) 16%);
  --skeleton-highlight: color-mix(in oklab, var(--skeleton-surface) 95%, #ffffff 5%);
}

.nitf-skeleton-wrapper--parchment {
  --skeleton-surface: var(--color-floating-bg, #faf4e8);
  --skeleton-tone: color-mix(in oklab, var(--skeleton-surface) 86%, var(--skeleton-ink) 14%);
  --skeleton-highlight: color-mix(in oklab, var(--skeleton-surface) 96%, #ffffff 4%);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.nitf-skeleton-container {
  width: 100%;
  box-sizing: border-box;
}

.nitf-skeleton-container--horizontal {
  display: flex;
  align-items: stretch;
  gap: 10px;
  overflow: hidden;
}

.nitf-skeleton-container--vertical {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.skeleton-card {
  background-color: var(--color-card-bg, #ffffff);
  border: 1px solid var(--color-card-border, rgba(27, 46, 36, 0.14));
  border-radius: 8px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-sizing: border-box;
}

.skeleton-recent-card {
  width: 240px;
  min-width: 240px;
  flex-shrink: 0;
}

.skeleton-recent-card.is-vertical,
.skeleton-dispatch-card.is-vertical {
  width: 100%;
  min-width: 0;
}

.skeleton-dispatch-card {
  width: 215px;
  min-width: 215px;
  flex-shrink: 0;
  justify-content: space-between;
  padding: 9px 10px;
  border-radius: 6px;
}

.skeleton-peek-card {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 4px 0;
}

.skeleton-list-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 6px;
  background-color: var(--color-card-bg, #ffffff);
  border: 1px solid rgba(27, 46, 36, 0.1);
}

.sk-list-lines {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.skeleton-block-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}

.sk-meta-row,
.sk-dispatch-title-row,
.sk-actions-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.sk-header-group,
.sk-dispatch-top {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sk-chips-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.sk-dispatch-footer {
  margin-top: 4px;
}

/* Placeholder Shapes */
.sk-bar,
.sk-pill,
.sk-chip,
.sk-btn,
.sk-media-block,
.sk-circle-btn,
.sk-dot {
  background-color: var(--skeleton-tone);
  border-radius: 4px;
  user-select: none;
}

.sk-bar {
  height: 12px;
  width: 100%;
}

.sk-bar--heading {
  height: 20px;
  width: 72%;
  border-radius: 5px;
}

.sk-bar--title {
  height: 14px;
  width: 78%;
}

.sk-bar--sub {
  height: 10px;
  width: 52%;
}

.sk-bar--body {
  height: 11px;
  width: 96%;
}

.sk-bar--short {
  height: 11px;
  width: 64%;
}

.sk-pill {
  height: 18px;
  border-radius: 4px;
}

.sk-pill--xs {
  width: 44px;
}

.sk-pill--sm {
  width: 66px;
}

.sk-pill--md {
  width: 82px;
}

.sk-chip {
  height: 20px;
  width: 58px;
  border-radius: 4px;
}

.sk-chip--wide {
  width: 80px;
}

.sk-btn {
  height: 26px;
  width: 100%;
  border-radius: 5px;
}

.sk-btn--flex {
  flex: 1 1 0;
  height: 32px;
  border-radius: 6px;
}

.sk-media-block {
  width: 100%;
  height: 112px;
  border-radius: 6px;
}

.sk-circle-btn {
  width: 26px;
  height: 26px;
  border-radius: 9999px;
  flex-shrink: 0;
}

.sk-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
}

@media (prefers-reduced-motion: no-preference) {
  .sk-bar,
  .sk-pill,
  .sk-chip,
  .sk-btn,
  .sk-media-block,
  .sk-circle-btn,
  .sk-dot {
    background-image: linear-gradient(
      110deg,
      transparent 20%,
      var(--skeleton-highlight) 50%,
      transparent 80%
    );
    background-size: 220% 100%;
    background-attachment: fixed;
    animation: nitf-skeleton-shimmer 1.7s linear infinite;
  }
}

@keyframes nitf-skeleton-shimmer {
  0% {
    background-position: 150% 0;
  }
  100% {
    background-position: -150% 0;
  }
}

@media (forced-colors: active) {
  .nitf-skeleton-wrapper {
    --skeleton-tone: GrayText;
    --skeleton-highlight: GrayText;
  }

  .sk-bar,
  .sk-pill,
  .sk-chip,
  .sk-btn,
  .sk-media-block,
  .sk-circle-btn,
  .sk-dot {
    forced-color-adjust: none;
  }
}
</style>
