import type { Meta, StoryObj } from '@storybook/vue3-vite'
import BaseButton from '~/components/atoms/BaseButton.vue'

const meta: Meta<typeof BaseButton> = {
  title: 'Atoms/BaseButton',
  component: BaseButton,
  tags: ['autodocs'],
  argTypes: {
    variant: {
      control: 'select',
      options: ['primary', 'secondary', 'outline', 'ghost']
    },
    size: {
      control: 'select',
      options: ['sm', 'md', 'lg']
    },
    disabled: { control: 'boolean' }
  },
  render: (args) => ({
    components: { BaseButton },
    setup() {
      return { args }
    },
    template: '<BaseButton v-bind="args">INSPECT TRAILHEAD</BaseButton>'
  })
}

export default meta
type Story = StoryObj<typeof BaseButton>

export const Primary: Story = {
  args: { variant: 'primary', size: 'md', disabled: false }
}

export const Secondary: Story = {
  args: { variant: 'secondary', size: 'md', disabled: false }
}

export const Outline: Story = {
  args: { variant: 'outline', size: 'md', disabled: false }
}

export const Ghost: Story = {
  args: { variant: 'ghost', size: 'md', disabled: false }
}

export const Disabled: Story = {
  args: { variant: 'primary', size: 'md', disabled: true }
}

export const AllVariants: Story = {
  render: () => ({
    components: { BaseButton },
    template: `
      <div class="flex flex-wrap items-center gap-3 p-4">
        <BaseButton variant="primary" size="sm">SMALL PINE</BaseButton>
        <BaseButton variant="primary" size="md">PRIMARY</BaseButton>
        <BaseButton variant="secondary" size="md">BEACON</BaseButton>
        <BaseButton variant="outline" size="md">OUTLINE</BaseButton>
        <BaseButton variant="ghost" size="md">GHOST</BaseButton>
        <BaseButton variant="primary" size="lg" disabled>DISABLED</BaseButton>
      </div>
    `
  })
}
