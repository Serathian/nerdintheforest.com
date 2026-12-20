<script setup lang="ts">
import { computed } from 'vue'

const route = useRoute()
const dispatchSlug = computed(() => String(route.params.slug || '').trim())
</script>

<template>
  <AtlasMapView :dispatch-slug="dispatchSlug" />
</template>
