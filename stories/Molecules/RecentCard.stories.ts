import type { Meta, StoryObj } from '@storybook/vue3-vite'
import RecentCard from '~/components/molecules/RecentCard.vue'

const meta: Meta<typeof RecentCard> = {
  title: 'Molecules/RecentCard',
  component: RecentCard,
  tags: ['autodocs'],
  render: (args) => ({
    components: { RecentCard },
    setup: () => ({ args }),
    template: '<div class="p-4" style="max-width: 280px;"><RecentCard v-bind="args" /></div>'
  })
}

export default meta
type Story = StoryObj<typeof RecentCard>

export const Default: Story = {
  args: {
    id: 'langvatnet-gapahuk',
    title: 'Langvatnet Gapahuk',
    category: 'LEAN_TO',
    area: 'Nordmarka',
    date: 'OCT 15, 2026',
    visitedCount: 2,
    amenities: [
      { icon: 'local_fire_department', label: 'Fire Pit' },
      { icon: 'water_drop', label: 'Lake Water' },
      { icon: 'forest', label: 'Hammock Trees' }
    ],
    active: false,
    isFieldPass: false
  }
}

export const Unvisited: Story = {
  args: {
    id: 'svarttjern-camp',
    title: 'Svarttjern Ridge',
    category: 'WILD_CAMP',
    area: 'Nordmarka',
    date: 'UNVISITED',
    visitedCount: 0,
    amenities: [],
    active: false,
    isFieldPass: false
  }
}

export const FieldPass: Story = {
  args: {
    ...Default.args,
    isFieldPass: true,
    active: true
  }
}
