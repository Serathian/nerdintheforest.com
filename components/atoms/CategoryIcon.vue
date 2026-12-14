<script setup lang="ts">
import { computed } from 'vue'
import { getMarkerStyle } from '../../utils/mapMarkers'

interface Props {
  category?: string
  size?: number | string
}

const props = withDefaults(defineProps<Props>(), {
  category: '',
  size: 14
})

const iconPath = computed(() => getMarkerStyle(props.category).icon)
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    class="category-svg-icon shrink-0"
  >
    <path :d="iconPath" />
  </svg>
</template>
