import type { Meta, StoryObj } from '@storybook/vue3-vite'
import LoadingSpinner from '~/components/atoms/LoadingSpinner.vue'

const meta: Meta<typeof LoadingSpinner> = {
  title: 'Atoms/LoadingSpinner',
  component: LoadingSpinner,
  tags: ['autodocs'],
  argTypes: {
    size: { control: 'select', options: ['xs', 'sm', 'md', 'lg'] },
    tone: { control: 'select', options: ['pine', 'beacon', 'inverse', 'muted'] },
    inline: { control: 'boolean' },
    decorative: { control: 'boolean' }
  }
}

export default meta
type Story = StoryObj<typeof LoadingSpinner>

export const Default: Story = {
  args: {
    size: 'md',
    tone: 'pine',
    label: 'LOADING WAYPOINTS...'
  }
}

export const BeaconTone: Story = {
  args: {
    size: 'lg',
    tone: 'beacon',
    label: 'SYNCING FIELD PASS...'
  }
}

export const AllSizesAndTones: Story = {
  render: () => ({
    components: { LoadingSpinner },
    template: `
      <div class="flex flex-wrap items-center gap-4 p-4">
        <LoadingSpinner size="xs" tone="pine" inline decorative />
        <LoadingSpinner size="sm" tone="beacon" label="SM" />
        <LoadingSpinner size="md" tone="pine" label="MD PINE" />
        <LoadingSpinner size="lg" tone="muted" label="LG MUTED" />
        <div class="p-3 rounded-lg bg-primary">
          <LoadingSpinner size="md" tone="inverse" label="INVERSE" />
        </div>
      </div>
    `
  })
}
