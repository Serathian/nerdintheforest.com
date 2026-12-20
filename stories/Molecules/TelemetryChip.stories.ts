import type { Meta, StoryObj } from '@storybook/vue3-vite'
import TelemetryChip from '~/components/molecules/TelemetryChip.vue'

const meta: Meta<typeof TelemetryChip> = {
  title: 'Molecules/TelemetryChip',
  component: TelemetryChip,
  tags: ['autodocs']
}

export default meta
type Story = StoryObj<typeof TelemetryChip>

export const Default: Story = {
  args: {
    label: 'ELEVATION',
    value: 501,
    unit: 'm'
  }
}

export const Row: Story = {
  render: () => ({
    components: { TelemetryChip },
    template: `
      <div class="flex gap-2 p-4">
        <TelemetryChip label="ELEVATION" :value="501" unit="m" />
        <TelemetryChip label="DISTANCE" value="6.4" unit="km" />
        <TelemetryChip label="GAIN" value="+215" unit="m" />
      </div>
    `
  })
}
