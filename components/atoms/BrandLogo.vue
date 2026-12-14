<script setup lang="ts">
import { computed, useId } from 'vue'

export type BrandLogoVariant = 'symbol' | 'symbol-small' | 'horizontal'
export type BrandLogoTone = 'color' | 'on-dark'

interface Props {
  variant?: BrandLogoVariant
  tone?: BrandLogoTone
  decorative?: boolean
  label?: string
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'symbol',
  tone: 'color',
  decorative: false,
  label: 'Nerd in the Forest'
})

const titleId = useId()

const viewBox = computed(() =>
  props.variant === 'horizontal' ? '0 0 960 256' : '0 0 256 256'
)

const spruceColor = computed(() =>
  props.tone === 'on-dark' ? '#fef9ed' : '#1b2e24'
)

const wordmarkColor = computed(() =>
  props.tone === 'on-dark' ? '#fef9ed' : '#1b2e24'
)

const isSmall = computed(() => props.variant === 'symbol-small')
const isHorizontal = computed(() => props.variant === 'horizontal')
</script>

<template>
  <svg
    xmlns="http://www.w3.org/2000/svg"
    :viewBox="viewBox"
    :role="decorative ? undefined : 'img'"
    :aria-hidden="decorative ? 'true' : undefined"
    :aria-labelledby="decorative ? undefined : titleId"
    class="nitf-brand-logo"
  >
    <title v-if="!decorative" :id="titleId">{{ label }}</title>

    <!-- Simplified 1-tier spruce + boldened brackets for 16-24 px -->
    <template v-if="isSmall">
      <path
        fill="#d9531e"
        d="M 74 56 L 16 128 L 74 200 L 94 184 L 49 128 L 94 72 Z"
      />
      <path
        fill="#d9531e"
        d="M 182 56 L 240 128 L 182 200 L 162 184 L 207 128 L 162 72 Z"
      />
      <path
        :fill="spruceColor"
        d="M 128 42 L 176 168 L 142 168 L 142 214 L 114 214 L 114 168 L 80 168 Z"
      />
    </template>

    <!-- Primary 2-tier 60-degree Nordic spruce + < > brackets -->
    <template v-else>
      <g id="symbol">
        <path
          fill="#d9531e"
          d="M 72 64 L 24 128 L 72 192 L 88 180 L 49 128 L 88 76 Z"
        />
        <path
          fill="#d9531e"
          d="M 184 64 L 232 128 L 184 192 L 168 180 L 207 128 L 168 76 Z"
        />
        <path
          :fill="spruceColor"
          d="M 128 40 L 168 109.3 L 146 109.3 L 180 168.2 L 138 168.2 L 138 214 L 118 214 L 118 168.2 L 76 168.2 L 110 109.3 L 88 109.3 Z"
        />
      </g>

      <g v-if="isHorizontal" id="wordmark">
        <text
          x="276"
          y="150"
          font-family="'Newsreader Variable', 'Newsreader', Georgia, 'Times New Roman', serif"
          font-size="72"
          font-weight="500"
          letter-spacing="-1.2"
          :fill="wordmarkColor"
        >Nerd in the Forest</text>
      </g>
    </template>
  </svg>
</template>

<style scoped>
.nitf-brand-logo {
  display: block;
  flex-shrink: 0;
}
</style>
