// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2026-10-08',
  devtools: { enabled: true },
  telemetry: false,

  devServer: {
    port: 3003
  },

  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      title: 'Nerd in the Forest — Nordic Cartography & Field Notes',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' },
        { name: 'theme-color', content: '#1b2e24' },
        { name: 'description', content: 'Tactile Scandinavian topographical surveys, backcountry dispatches, and Pirkanmaa hiking & retkeily field notes in Finland.' },
        { property: 'og:site_name', content: 'Nerd in the Forest' },
        { property: 'og:locale', content: 'en_US' },
        { property: 'og:locale:alternate', content: 'fi_FI' },
        { name: 'twitter:card', content: 'summary_large_image' }
      ],
      link: [
        { rel: 'icon', href: '/favicon.ico', sizes: '48x48' },
        { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
        { rel: 'manifest', href: '/site.webmanifest' }
      ]
    }
  },

  css: [
    '@fontsource/jetbrains-mono/400.css',
    '@fontsource/jetbrains-mono/500.css',
    '@fontsource/jetbrains-mono/600.css',
    '@fontsource-variable/newsreader/opsz.css',
    '@fontsource-variable/newsreader/opsz-italic.css',
    '@fontsource-variable/material-symbols-outlined/full.css',
    '~/assets/css/main.css'
  ],

  components: [
    {
      path: '~/components/atoms',
      pathPrefix: false
    },
    {
      path: '~/components/molecules',
      pathPrefix: false
    },
    {
      path: '~/components/organisms',
      pathPrefix: false
    },
    {
      path: '~/components/templates',
      pathPrefix: false
    }
  ],

  runtimeConfig: {
    cmsApiInternal: process.env.NUXT_CMS_API_INTERNAL || process.env.CMS_API_INTERNAL || 'http://localhost:3000/api',
    cookieSecure: process.env.COOKIE_SECURE || '',
    public: {
      cmsApiBase: process.env.NUXT_PUBLIC_CMS_API_BASE || '/api/cms',
      siteUrl: process.env.NUXT_PUBLIC_SITE_URL || 'https://nerdintheforest.com'
    }
  }
})
