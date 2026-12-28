<script setup lang="ts">
import { resolveLegacyAtlasRedirect } from '~/utils/gearLedger'
import { buildCanonicalUrl, buildSiteWebSiteJsonLd } from '~/utils/seo'

const route = useRoute()
const legacyTarget = resolveLegacyAtlasRedirect(route.query)
if (legacyTarget) {
  await navigateTo(legacyTarget, { replace: true })
}

const siteUrl =
  (typeof useRuntimeConfig === 'function' ? (useRuntimeConfig().public?.siteUrl as string) : '') ||
  'https://nerdintheforest.com'
const canonicalUrl = buildCanonicalUrl(siteUrl, '/')
const homeTitle = 'Nerd in the Forest — Pirkanmaa & Finland Hiking Atlas (Retkeily & Laavut)'
const homeDescription =
  'Interactive hiking and retkeily atlas for Pirkanmaa and Finland: surveyed laavu shelters, nuotiopaikat, wilderness huts, trailheads, and backcountry dispatches.'

useHead({
  title: homeTitle,
  link: [{ rel: 'canonical', href: canonicalUrl }],
  meta: [
    { name: 'description', content: homeDescription },
    {
      name: 'keywords',
      content: 'Pirkanmaa, Finland, hiking, retkeily, laavu, nuotiopaikka, autiotupa, trailhead, backcountry atlas, Nerd in the Forest'
    },
    { property: 'og:title', content: homeTitle },
    { property: 'og:description', content: homeDescription },
    { property: 'og:type', content: 'website' },
    { property: 'og:url', content: canonicalUrl },
    { property: 'og:site_name', content: 'Nerd in the Forest' },
    { property: 'og:locale', content: 'en_US' },
    { property: 'og:locale:alternate', content: 'fi_FI' },
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: homeTitle },
    { name: 'twitter:description', content: homeDescription }
  ],
  script: [
    {
      type: 'application/ld+json',
      children: JSON.stringify(buildSiteWebSiteJsonLd(siteUrl))
    }
  ]
})
</script>

<template>
  <AtlasMapView />
</template>
