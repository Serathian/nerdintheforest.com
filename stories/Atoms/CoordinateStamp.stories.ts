import type { Meta, StoryObj } from '@storybook/vue3-vite'
import CoordinateStamp from '~/components/atoms/CoordinateStamp.vue'

const meta: Meta<typeof CoordinateStamp> = {
  title: 'Atoms/CoordinateStamp',
  component: CoordinateStamp,
  tags: ['autodocs']
}

export default meta
type Story = StoryObj<typeof CoordinateStamp>

export const Default: Story = {
  args: {
    lat: 60.12816,
    lng: 10.67452
  }
}
