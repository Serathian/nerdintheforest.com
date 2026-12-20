import type { Meta, StoryObj } from '@storybook/vue3-vite'
import FieldPassModal from '~/components/organisms/FieldPassModal.vue'
import { setNuxtState } from '../../.storybook/nuxt-stubs'

const meta: Meta<typeof FieldPassModal> = {
  title: 'Organisms/FieldPassModal',
  component: FieldPassModal,
  tags: ['autodocs'],
  render: () => ({
    components: { FieldPassModal },
    template: '<div style="min-height: 520px;"><FieldPassModal /></div>'
  })
}

export default meta
type Story = StoryObj<typeof FieldPassModal>

export const LockedAuthPrompt: Story = {
  decorators: [
    (story) => {
      setNuxtState('nitf-field-pass-modal-open', true)
      setNuxtState('nitf-field-pass-modal-context', {
        reason: 'quiet_location',
        returnTo: '/locations/langvatnet-gapahuk'
      })
      setNuxtState('nitf-field-pass-session', {
        authenticated: false,
        member: null,
        devCapabilities: { bypass: false }
      })
      return story()
    }
  ]
}

export const UnlockedMember: Story = {
  decorators: [
    (story) => {
      setNuxtState('nitf-field-pass-modal-open', true)
      setNuxtState('nitf-field-pass-session', {
        authenticated: true,
        member: {
          email: 'explorer@nerdintheforest.com',
          status: 'active',
          currentPeriodEnd: '2027-01-15T00:00:00Z'
        },
        devCapabilities: { bypass: false }
      })
      return story()
    }
  ]
}
