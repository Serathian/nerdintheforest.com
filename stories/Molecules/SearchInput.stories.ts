import type { Meta, StoryObj } from '@storybook/vue3-vite'
import SearchInput from '~/components/molecules/SearchInput.vue'

const meta: Meta<typeof SearchInput> = {
  title: 'Molecules/SearchInput',
  component: SearchInput,
  tags: ['autodocs'],
  render: (args) => ({
    components: { SearchInput },
    setup: () => ({ args }),
    template: '<div class="p-4" style="max-width: 360px;"><SearchInput v-bind="args" /></div>'
  })
}

export default meta
type Story = StoryObj<typeof SearchInput>

export const Empty: Story = {
  args: {
    modelValue: '',
    placeholder: 'Search trails, coordinates or waypoints...'
  }
}

export const WithQuery: Story = {
  args: {
    modelValue: 'Langvatnet',
    placeholder: 'Search trails, coordinates or waypoints...'
  }
}
