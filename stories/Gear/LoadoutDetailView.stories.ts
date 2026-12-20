import type { Meta, StoryObj } from '@storybook/vue3-vite'
import LoadoutDetailView from '~/components/gear/LoadoutDetailView.vue'
import { mockLoadoutKits, mockGearInsights } from '~/data/mockGearData'

const meta: Meta<typeof LoadoutDetailView> = {
  title: 'Gear/LoadoutDetailView',
  component: LoadoutDetailView,
  tags: ['autodocs'],
  render: (args) => ({
    components: { LoadoutDetailView },
    setup: () => ({ args }),
    template: '<div class="p-4 bg-surface" style="max-width: 780px;"><LoadoutDetailView v-bind="args" /></div>'
  })
}

export default meta
type Story = StoryObj<typeof LoadoutDetailView>

export const Default: Story = {
  args: {
    loadout: mockLoadoutKits[0],
    gearInsights: mockGearInsights
  }
}

export const MobileViewport: Story = {
  args: Default.args,
  parameters: {
    viewport: { defaultViewport: 'mobile390' }
  }
}
