import type { Meta, StoryObj } from '@storybook/vue3-vite'
import ElevationProfile from '~/components/atoms/ElevationProfile.vue'

const meta: Meta<typeof ElevationProfile> = {
  title: 'Atoms/ElevationProfile',
  component: ElevationProfile,
  tags: ['autodocs']
}

export default meta
type Story = StoryObj<typeof ElevationProfile>

export const Default: Story = {
  args: {
    startElevation: 305,
    destinationElevation: 485,
    currentElevation: 485,
    peakElevation: 512,
    distanceKm: 6.4,
    elevationGain: 215,
    elevationLoss: 35,
    trailheadName: 'SOGNSVANN',
    destinationName: 'LANGVATNET',
    samples: [305, 318, 342, 360, 395, 428, 455, 490, 512, 498, 485]
  },
  render: (args) => ({
    components: { ElevationProfile },
    setup: () => ({ args }),
    template: '<div class="p-4 bg-surface-container-lowest rounded-xl border border-outline/20" style="max-width: 420px;"><ElevationProfile v-bind="args" /></div>'
  })
}

export const WithWaypointsAndHighlight: Story = {
  args: {
    ...Default.args,
    waypoints: [
      { order: 1, title: 'Trailhead', fraction: 0, elevation: 305 },
      { order: 2, title: 'Ridge Cairn', fraction: 0.55, elevation: 490 },
      { order: 3, title: 'Langvatnet Gapahuk', fraction: 1, elevation: 485 }
    ],
    highlightedRange: {
      startFraction: 0.25,
      endFraction: 0.7,
      label: 'LEG 2',
      distanceFormatted: '2.8 km',
      elevationGain: 148,
      elevationLoss: 12
    }
  },
  render: Default.render
}
