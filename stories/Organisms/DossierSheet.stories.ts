import type { Meta, StoryObj } from '@storybook/vue3-vite'
import DossierSheet from '~/components/organisms/DossierSheet.vue'
import { mockFieldNotes } from '~/data/mockNordicTrail'

const meta: Meta<typeof DossierSheet> = {
  title: 'Organisms/DossierSheet',
  component: DossierSheet,
  tags: ['autodocs'],
  render: (args) => ({
    components: { DossierSheet },
    setup: () => ({ args }),
    template: '<div class="p-4" style="max-width: 440px;"><DossierSheet v-bind="args" /></div>'
  })
}

export default meta
type Story = StoryObj<typeof DossierSheet>

export const Default: Story = {
  args: {
    note: mockFieldNotes[0] as any,
    isOpen: true
  }
}

export const FieldPassLocation: Story = {
  args: {
    note: {
      ...(mockFieldNotes[0] as any),
      isFieldPass: true,
      accessTier: 'field_pass'
    },
    isOpen: true
  }
}

export const EmptyClosed: Story = {
  args: {
    note: null,
    isOpen: false
  }
}
