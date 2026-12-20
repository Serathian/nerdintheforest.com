import type { Meta, StoryObj } from '@storybook/vue3-vite'
import CategorySortDropdown from '~/components/gear/CategorySortDropdown.vue'

const meta: Meta<typeof CategorySortDropdown> = {
  title: 'Gear/CategorySortDropdown',
  component: CategorySortDropdown,
  tags: ['autodocs'],
  render: (args) => ({
    components: { CategorySortDropdown },
    setup: () => ({ args }),
    template: '<div class="p-4" style="min-height: 220px;"><CategorySortDropdown v-bind="args" /></div>'
  })
}

export default meta
type Story = StoryObj<typeof CategorySortDropdown>

export const Closed: Story = {
  args: {
    modelValue: 'weight-desc',
    isOpen: false,
    ariaLabel: 'Sort gear categories',
    menuAriaLabel: 'Category sort options'
  }
}

export const Open: Story = {
  args: {
    modelValue: 'weight-desc',
    isOpen: true,
    ariaLabel: 'Sort gear categories',
    menuAriaLabel: 'Category sort options'
  }
}
