import type { Meta, StoryObj } from '@storybook/vue3-vite'
import MobilePeekingTray from '~/components/organisms/MobilePeekingTray.vue'
import { mockMapWaypoints } from '~/data/mockNordicTrail'

const meta: Meta<typeof MobilePeekingTray> = {
  title: 'Organisms/MobilePeekingTray',
  component: MobilePeekingTray,
  tags: ['autodocs'],
  parameters: {
    viewport: { defaultViewport: 'mobile390' }
  },
  render: (args) => ({
    components: { MobilePeekingTray },
    setup: () => ({ args }),
    template: '<div style="height: 560px; position: relative; max-width: 390px;"><MobilePeekingTray v-bind="args" /></div>'
  })
}

export default meta
type Story = StoryObj<typeof MobilePeekingTray>

export const Default: Story = {
  args: {
    waypoints: mockMapWaypoints.slice(0, 4) as any,
    selectedId: mockMapWaypoints[0]?.id
  }
}
