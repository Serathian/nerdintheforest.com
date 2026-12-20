import type { Meta, StoryObj } from '@storybook/vue3-vite'
import FieldPassGateCard from '~/components/molecules/FieldPassGateCard.vue'

const meta: Meta<typeof FieldPassGateCard> = {
  title: 'Molecules/FieldPassGateCard',
  component: FieldPassGateCard,
  tags: ['autodocs'],
  argTypes: {
    kind: { control: 'select', options: ['location', 'dispatch'] }
  },
  render: (args) => ({
    components: { FieldPassGateCard },
    setup: () => ({ args }),
    template: '<div class="p-4" style="max-width: 520px;"><FieldPassGateCard v-bind="args" /></div>'
  })
}

export default meta
type Story = StoryObj<typeof FieldPassGateCard>

export const LockedLocation: Story = {
  args: {
    kind: 'location',
    slug: 'langvatnet-gapahuk'
  }
}

export const LockedDispatch: Story = {
  args: {
    kind: 'dispatch',
    slug: 'nordmarka-autumn-traverse'
  }
}
