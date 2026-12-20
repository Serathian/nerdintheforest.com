import type { Meta, StoryObj } from '@storybook/vue3-vite'
import BottomNav from '~/components/organisms/BottomNav.vue'

const meta: Meta<typeof BottomNav> = {
  title: 'Organisms/BottomNav',
  component: BottomNav,
  tags: ['autodocs'],
  parameters: {
    viewport: { defaultViewport: 'mobile390' }
  },
  render: () => ({
    components: { BottomNav },
    template: '<div style="height: 120px; position: relative;"><BottomNav /></div>'
  })
}

export default meta
type Story = StoryObj<typeof BottomNav>

export const AtlasActive: Story = {
  parameters: { route: { path: '/' } }
}

export const LedgerActive: Story = {
  parameters: { route: { path: '/ledger' } }
}

export const GearActive: Story = {
  parameters: { route: { path: '/gear' } }
}

export const EthosActive: Story = {
  parameters: { route: { path: '/ethos' } }
}
