<script setup lang="ts">
import LegalPolicyView from '~/components/organisms/LegalPolicyView.vue'

const { legalSettings, fetchLegalSettings } = useNitfCms()

await useAsyncData('nitf-legal-settings-refund', () => fetchLegalSettings())

useHead({
  title: 'Cancellation & Refund Policy | Nerd in the Forest',
  meta: [
    {
      name: 'description',
      content: 'Cancellation and 14-day fair refund policy for Nerd in the Forest Field Pass.'
    }
  ]
})
</script>

<template>
  <LegalPolicyView kind="refund" :settings="legalSettings" />
</template>
