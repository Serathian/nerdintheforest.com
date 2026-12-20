<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  size?: 'xs' | 'sm' | 'md' | 'lg'
  tone?: 'pine' | 'beacon' | 'inverse' | 'muted'
  label?: string
  inline?: boolean
  decorative?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  size: 'md',
  tone: 'pine',
  label: '',
  inline: false,
  decorative: false
})

const dimensionPx = computed(() => {
  switch (props.size) {
    case 'xs':
      return 14
    case 'sm':
      return 16
    case 'lg':
      return 32
    case 'md':
    default:
      return 24
  }
})
</script>

<template>
  <span
    :class="[
      'nitf-spinner',
      `nitf-spinner--${size}`,
      `nitf-spinner--${tone}`,
      { 'nitf-spinner--inline': inline }
    ]"
    :role="decorative ? undefined : 'status'"
    :aria-live="decorative ? undefined : 'polite'"
    :aria-hidden="decorative ? 'true' : undefined"
    data-testid="loading-spinner"
  >
    <svg
      class="nitf-spinner-ring"
      :width="dimensionPx"
      :height="dimensionPx"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        class="nitf-spinner-track"
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        stroke-width="2.4"
      />
      <path
        class="nitf-spinner-arc"
        d="M12 3a9 9 0 0 1 9 9"
        stroke="currentColor"
        stroke-width="2.4"
        stroke-linecap="round"
      />
    </svg>
    <span v-if="label" class="nitf-spinner-label font-mono">
      {{ label }}
    </span>
    <span v-else-if="!decorative" class="sr-only">Loading...</span>
  </span>
</template>

<style scoped>
.nitf-spinner {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: var(--color-primary, #1b2e24);
}

.nitf-spinner--inline {
  display: inline-flex;
  flex-direction: row;
  gap: 6px;
}

.nitf-spinner--pine {
  color: var(--color-primary, #1b2e24);
}

.nitf-spinner--beacon {
  color: var(--color-secondary, #d9531e);
}

.nitf-spinner--inverse {
  color: #ffffff;
}

.nitf-spinner--muted {
  color: var(--color-outline, #737874);
}

.nitf-spinner-ring {
  flex-shrink: 0;
  animation: nitf-spin 0.85s linear infinite;
}

.nitf-spinner-track {
  opacity: 0.2;
}

.nitf-spinner-arc {
  opacity: 0.95;
}

.nitf-spinner-label {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--color-on-surface-variant, #424844);
  text-align: center;
}

.nitf-spinner--inverse .nitf-spinner-label {
  color: #ffffff;
}

.nitf-spinner--inline .nitf-spinner-label {
  font-size: 10px;
  line-height: 1;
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

@keyframes nitf-spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .nitf-spinner-ring {
    animation: nitf-spin 2.4s linear infinite;
  }
}
</style>
