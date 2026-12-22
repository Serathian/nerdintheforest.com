<script setup lang="ts">
import LegalPolicyView from '~/components/organisms/LegalPolicyView.vue'

const { legalSettings, fetchLegalSettings } = useNitfCms()

await useAsyncData('nitf-legal-settings-terms', () => fetchLegalSettings())

useHead({
  title: 'Terms & Conditions | Nerd in the Forest',
  meta: [
    {
      name: 'description',
      content: 'Terms & Conditions for Nerd in the Forest and Field Pass subscriptions processed via Polar.'
    }
  ]
})
</script>

<template>
  <LegalPolicyView kind="terms" :settings="legalSettings" />
</template>
