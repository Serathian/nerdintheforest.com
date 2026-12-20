import type { Meta, StoryObj } from '@storybook/vue3-vite'
import QuietLocationsBanner from '~/components/molecules/QuietLocationsBanner.vue'
import { setNuxtState } from '../../.storybook/nuxt-stubs'
import { mockAreas } from '~/data/mockNordicTrail'

const meta: Meta<typeof QuietLocationsBanner> = {
  title: 'Molecules/QuietLocationsBanner',
  component: QuietLocationsBanner,
  tags: ['autodocs'],
  render: (args) => ({
    components: { QuietLocationsBanner },
    setup: () => ({ args }),
    template: '<div class="p-4" style="max-width: 390px;"><QuietLocationsBanner v-bind="args" /></div>'
  })
}

export default meta
type Story = StoryObj<typeof QuietLocationsBanner>

export const LockedAllAreas: Story = {
  args: { selectedArea: 'ALL' },
  decorators: [
    (story) => {
      setNuxtState('nitf-areas', mockAreas.map(a => ({ ...a, lockedCount: 3 })))
      setNuxtState('nitf-field-pass-session', {
        authenticated: false,
        member: null,
        devCapabilities: { bypass: false }
      })
      return story()
    }
  ]
}

export const AreaFiltered: Story = {
  args: { selectedArea: 'nordmarka' },
  decorators: [
    (story) => {
      setNuxtState('nitf-areas', mockAreas.map(a => ({ ...a, lockedCount: a.slug === 'nordmarka' ? 4 : 1 })))
      setNuxtState('nitf-field-pass-session', {
        authenticated: false,
        member: null,
        devCapabilities: { bypass: false }
      })
      return story()
    }
  ]
}
