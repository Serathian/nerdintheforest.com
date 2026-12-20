<script setup lang="ts">
import { resolveLegacyAtlasRedirect } from '~/utils/gearLedger'

const route = useRoute()
const legacyTarget = resolveLegacyAtlasRedirect(route.query)
if (legacyTarget) {
  await navigateTo(legacyTarget, { replace: true })
}
</script>

<template>
  <AtlasMapView />
</template>
