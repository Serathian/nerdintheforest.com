import type { Meta, StoryObj } from '@storybook/vue3-vite'
import MobileRecentLocationsCarousel from '~/components/molecules/MobileRecentLocationsCarousel.vue'
import { mockFieldNotes } from '~/data/mockNordicTrail'

const meta: Meta<typeof MobileRecentLocationsCarousel> = {
  title: 'Molecules/MobileRecentLocationsCarousel',
  component: MobileRecentLocationsCarousel,
  tags: ['autodocs'],
  parameters: {
    viewport: { defaultViewport: 'mobile390' }
  },
  render: (args) => ({
    components: { MobileRecentLocationsCarousel },
    setup: () => ({ args }),
    template: '<div class="p-3 bg-surface" style="max-width: 390px;"><MobileRecentLocationsCarousel v-bind="args" /></div>'
  })
}

export default meta
type Story = StoryObj<typeof MobileRecentLocationsCarousel>

export const Default: Story = {
  args: {
    fieldNotes: mockFieldNotes.slice(0, 4) as any,
    selectedId: mockFieldNotes[0].id,
    hasAnyLocations: true,
    isLoading: false
  }
}

export const Loading: Story = {
  args: {
    fieldNotes: [],
    hasAnyLocations: false,
    isLoading: true
  }
}

export const Empty: Story = {
  args: {
    fieldNotes: [],
    hasAnyLocations: true,
    isLoading: false
  }
}

export const WithLockedTeasers: Story = {
  args: {
    fieldNotes: mockFieldNotes.slice(0, 2) as any,
    lockedTeasers: [
      { id: 'locked-1', title: 'Hidden Ridge Lean-to', area: 'Nordmarka', category: 'LEAN_TO' },
      { id: 'locked-2', title: 'Quiet Tarn Shelter', area: 'Pirkanmaa', category: 'WILD_CAMP' }
    ],
    hasAnyLocations: true,
    isLoading: false
  }
}

const tenRecentLocations = Array.from({ length: 10 }, (_, idx) => ({
  ...mockFieldNotes[idx % mockFieldNotes.length],
  id: `recent-loc-${idx + 1}`,
  title: `${mockFieldNotes[idx % mockFieldNotes.length].title} #${idx + 1}`,
  updatedAt: `2026-10-${String(20 - idx).padStart(2, '0')}T10:00:00Z`,
  date: `2026-10-${String(20 - idx).padStart(2, '0')}T10:00:00Z`
}))

export const CappedAtEightWithViewAll: Story = {
  args: {
    fieldNotes: tenRecentLocations as any,
    selectedId: tenRecentLocations[0].id,
    hasAnyLocations: true,
    isLoading: false
  }
}
