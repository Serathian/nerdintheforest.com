<script setup lang="ts">
import { computed } from 'vue'

const route = useRoute()
const locationSlug = computed(() => String(route.params.slug || '').trim())
</script>

<template>
  <AtlasMapView :location-slug="locationSlug" />
</template>
