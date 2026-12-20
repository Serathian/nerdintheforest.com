import type { Meta, StoryObj } from '@storybook/vue3-vite'
import LocationCard from '~/components/molecules/LocationCard.vue'

const meta: Meta<typeof LocationCard> = {
  title: 'Molecules/LocationCard',
  component: LocationCard,
  tags: ['autodocs'],
  render: (args) => ({
    components: { LocationCard },
    setup: () => ({ args }),
    template: '<div class="p-4" style="max-width: 380px;"><LocationCard v-bind="args" /></div>'
  })
}

export default meta
type Story = StoryObj<typeof LocationCard>

export const Default: Story = {
  args: {
    id: 'langvatnet-gapahuk',
    title: 'Langvatnet Gapahuk',
    region: 'NORDMARKA',
    lat: 60.12816,
    lng: 10.67452,
    elevation: '501m',
    distance: '1.2 km',
    active: false,
    isFieldPass: false
  }
}

export const Active: Story = {
  args: {
    ...Default.args,
    active: true
  }
}

export const FieldPassLocked: Story = {
  args: {
    ...Default.args,
    title: 'Quiet Ridge Lean-to',
    isFieldPass: true
  }
}
