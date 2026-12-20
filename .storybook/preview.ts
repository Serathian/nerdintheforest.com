import './nuxt-stubs'

import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/jetbrains-mono/600.css'
import '@fontsource-variable/newsreader/opsz.css'
import '@fontsource-variable/newsreader/opsz-italic.css'
import '@fontsource-variable/material-symbols-outlined/full.css'
import '../assets/css/main.css'

import { defineComponent, h } from 'vue'
import { setup, type Preview } from '@storybook/vue3-vite'
import { resetNuxtState, setStoryRoute } from './nuxt-stubs'

// Auto-register all Nuxt components (atoms, molecules, organisms, gear) so
// parent components resolve child tags without explicit imports.
const componentModules = import.meta.glob<{ default: any }>('../components/**/*.vue', {
  eager: true
})

const NuxtLinkStub = defineComponent({
  name: 'NuxtLink',
  props: {
    to: {
      type: [String, Object],
      default: '#'
    }
  },
  setup(props, { slots, attrs }) {
    return () => {
      const href = typeof props.to === 'string'
        ? props.to
        : (props.to as { path?: string })?.path ?? '#'
      return h(
        'a',
        {
          ...attrs,
          href,
          onClick: (e: MouseEvent) => e.preventDefault()
        },
        slots.default?.()
      )
    }
  }
})

const ClientOnlyStub = defineComponent({
  name: 'ClientOnly',
  setup(_, { slots }) {
    return () => slots.default?.() ?? null
  }
})

setup((app) => {
  app.component('NuxtLink', NuxtLinkStub)
  app.component('ClientOnly', ClientOnlyStub)

  for (const [path, mod] of Object.entries(componentModules)) {
    const fileName = path.split('/').pop()
    if (!fileName) continue
    const componentName = fileName.replace(/\.vue$/, '')
    if (mod?.default) {
      app.component(componentName, mod.default)
    }
  }
})

const preview: Preview = {
  decorators: [
    (story, context) => {
      resetNuxtState()
      if (context.parameters?.route) {
        setStoryRoute(context.parameters.route)
      }
      return story()
    }
  ],
  parameters: {
    backgrounds: {
      default: 'nordic-parchment',
      values: [
        { name: 'nordic-parchment', value: '#f4ecda' },
        { name: 'nordic-bright', value: '#faf4e8' },
        { name: 'nordic-pine', value: '#1b2e24' },
        { name: 'white', value: '#ffffff' }
      ]
    },
    viewport: {
      viewports: {
        mobile390: {
          name: 'Mobile (390×844)',
          styles: { width: '390px', height: '844px' }
        },
        tablet768: {
          name: 'Tablet (768×1024)',
          styles: { width: '768px', height: '1024px' }
        },
        desktop1280: {
          name: 'Desktop (1280×800)',
          styles: { width: '1280px', height: '800px' }
        }
      }
    },
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i
      }
    }
  }
}

export default preview
