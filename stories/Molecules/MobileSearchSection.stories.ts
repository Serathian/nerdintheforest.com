import type { Meta, StoryObj } from '@storybook/vue3-vite'
import MobileSearchSection from '~/components/molecules/MobileSearchSection.vue'

const meta: Meta<typeof MobileSearchSection> = {
  title: 'Molecules/MobileSearchSection',
  component: MobileSearchSection,
  tags: ['autodocs'],
  render: (args) => ({
    components: { MobileSearchSection },
    setup: () => ({ args }),
    template: '<div class="p-4 bg-surface" style="max-width: 390px;"><MobileSearchSection v-bind="args" /></div>'
  })
}

export default meta
type Story = StoryObj<typeof MobileSearchSection>

export const Default: Story = {
  args: {
    searchQuery: '',
    activeFilterCount: 0
  }
}

export const WithActiveFilters: Story = {
  args: {
    searchQuery: 'Gapahuk',
    activeFilterCount: 2
  }
}
