import type { Meta, StoryObj } from '@storybook/vue3-vite'
import SkeletonLoader from '~/components/atoms/SkeletonLoader.vue'

const meta: Meta<typeof SkeletonLoader> = {
  title: 'Atoms/SkeletonLoader',
  component: SkeletonLoader,
  tags: ['autodocs'],
  argTypes: {
    variant: {
      control: 'select',
      options: ['recent-card', 'dispatch-card', 'location-peek', 'list-row', 'block']
    },
    layout: {
      control: 'select',
      options: ['horizontal', 'vertical']
    },
    tone: {
      control: 'select',
      options: ['kraft', 'parchment']
    },
    count: { control: 'number' },
    lines: { control: 'number' }
  }
}

export default meta
type Story = StoryObj<typeof SkeletonLoader>

export const RecentCardsHorizontal: Story = {
  args: {
    variant: 'recent-card',
    layout: 'horizontal',
    tone: 'kraft',
    count: 3,
    label: 'Loading recent waypoints...'
  },
  render: (args: any) => ({
    components: { SkeletonLoader },
    setup: () => ({ args }),
    template: '<div class="p-3 bg-surface-container-high rounded-lg" style="max-width: 390px;"><SkeletonLoader v-bind="args" /></div>'
  })
}

export const DispatchCardsVertical: Story = {
  args: {
    variant: 'dispatch-card',
    layout: 'vertical',
    tone: 'kraft',
    count: 3,
    label: 'Loading field dispatches...'
  },
  render: (args: any) => ({
    components: { SkeletonLoader },
    setup: () => ({ args }),
    template: '<div class="p-3 bg-surface-container-high rounded-lg" style="max-width: 390px;"><SkeletonLoader v-bind="args" /></div>'
  })
}

export const LocationPeekPlaceholder: Story = {
  args: {
    variant: 'location-peek',
    tone: 'parchment',
    count: 1,
    label: 'Loading location details...'
  },
  render: (args: any) => ({
    components: { SkeletonLoader },
    setup: () => ({ args }),
    template: '<div class="p-4 rounded-xl" style="max-width: 390px; background: #faf4e8;"><SkeletonLoader v-bind="args" /></div>'
  })
}

export const ListRows: Story = {
  args: {
    variant: 'list-row',
    layout: 'vertical',
    tone: 'parchment',
    count: 4,
    label: 'Loading list items...'
  },
  render: (args: any) => ({
    components: { SkeletonLoader },
    setup: () => ({ args }),
    template: '<div class="p-4 rounded-xl" style="max-width: 390px; background: #faf4e8;"><SkeletonLoader v-bind="args" /></div>'
  })
}
