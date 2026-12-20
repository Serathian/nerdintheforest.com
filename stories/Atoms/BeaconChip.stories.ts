import type { Meta, StoryObj } from '@storybook/vue3-vite'
import BeaconChip from '~/components/atoms/BeaconChip.vue'

const meta: Meta<typeof BeaconChip> = {
  title: 'Atoms/BeaconChip',
  component: BeaconChip,
  tags: ['autodocs'],
  argTypes: {
    variant: { control: 'select', options: ['default', 'beacon', 'slate'] },
    active: { control: 'boolean' },
    interactive: { control: 'boolean' }
  }
}

export default meta
type Story = StoryObj<typeof BeaconChip>

export const Default: Story = {
  args: { label: 'LEAN-TO', active: false, variant: 'default', interactive: true }
}

export const Active: Story = {
  args: { label: 'ALL TRAILS', active: true, variant: 'default', interactive: true }
}

export const Beacon: Story = {
  args: { label: 'FIELD PASS', active: false, variant: 'beacon', interactive: true }
}

export const Slate: Story = {
  args: { label: 'NORDMARKA', active: false, variant: 'slate', interactive: true }
}
