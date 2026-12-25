<script setup lang="ts">
import LegalPolicyView from '~/components/organisms/LegalPolicyView.vue'

const { legalSettings, fetchLegalSettings } = useNitfCms()

await useAsyncData('nitf-legal-settings-privacy', () => fetchLegalSettings())

useHead({
  title: 'Privacy Policy (GDPR) | Nerd in the Forest',
  meta: [
    {
      name: 'description',
      content: 'GDPR Privacy Policy for Nerd in the Forest: data minimization, Polar Merchant of Record, Resend emails, and strictly necessary session cookies.'
    }
  ]
})
</script>

<template>
  <LegalPolicyView kind="privacy" :settings="legalSettings" />
</template>
