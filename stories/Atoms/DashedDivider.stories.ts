import type { Meta, StoryObj } from '@storybook/vue3-vite'
import DashedDivider from '~/components/atoms/DashedDivider.vue'

const meta: Meta<typeof DashedDivider> = {
  title: 'Atoms/DashedDivider',
  component: DashedDivider,
  tags: ['autodocs']
}

export default meta
type Story = StoryObj<typeof DashedDivider>

export const Default: Story = {
  render: () => ({
    components: { DashedDivider },
    template: '<div class="p-4" style="max-width: 380px;"><DashedDivider /></div>'
  })
}
