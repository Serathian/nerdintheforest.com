<script setup lang="ts">
import { onMounted, ref } from 'vue'

defineProps<{ html: string }>()

// Filled in after mount only: scripts in server-rendered markup would run on a
// full page load but not on client-side navigation. innerHTML never runs them.
const isMounted = ref(false)
onMounted(() => {
  isMounted.value = true
})
</script>

<template>
  <div class="html-block" data-testid="html-block" v-html="isMounted ? html : ''" />
</template>

<style scoped>
.html-block {
  margin: 1.5rem 0;
}

.html-block :deep(iframe) {
  display: block;
  /* Embed snippets carry their own inline max-width; fill the text column instead. */
  width: 100% !important;
  max-width: 100% !important;
}
</style>
