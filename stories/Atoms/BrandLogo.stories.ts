import type { Meta, StoryObj } from '@storybook/vue3-vite'
import BrandLogo from '~/components/atoms/BrandLogo.vue'

const meta: Meta<typeof BrandLogo> = {
  title: 'Atoms/BrandLogo',
  component: BrandLogo,
  tags: ['autodocs'],
  argTypes: {
    variant: { control: 'select', options: ['symbol', 'symbol-small', 'horizontal'] },
    tone: { control: 'select', options: ['color', 'on-dark'] },
    decorative: { control: 'boolean' }
  }
}

export default meta
type Story = StoryObj<typeof BrandLogo>

export const Symbol: Story = {
  args: { variant: 'symbol', tone: 'color' },
  render: (args) => ({
    components: { BrandLogo },
    setup: () => ({ args }),
    template: '<div class="p-4" style="width: 96px;"><BrandLogo v-bind="args" /></div>'
  })
}

export const Horizontal: Story = {
  args: { variant: 'horizontal', tone: 'color' },
  render: (args) => ({
    components: { BrandLogo },
    setup: () => ({ args }),
    template: '<div class="p-4" style="width: 320px;"><BrandLogo v-bind="args" /></div>'
  })
}

export const OnDark: Story = {
  args: { variant: 'horizontal', tone: 'on-dark' },
  parameters: {
    backgrounds: { default: 'nordic-pine' }
  },
  render: (args) => ({
    components: { BrandLogo },
    setup: () => ({ args }),
    template: '<div class="p-4 rounded-lg bg-primary" style="width: 320px;"><BrandLogo v-bind="args" /></div>'
  })
}
