import type { Meta, StoryObj } from '@storybook/vue3-vite'
import LedgerTripGroup from '~/components/molecules/LedgerTripGroup.vue'
import type { Trip } from '~/types/models'
import type { LedgerTripDayNode } from '~/utils/tripNavigation'

const sampleTrip: Trip = {
  id: 'trip-seitseminen',
  slug: 'seitseminen-winter-traverse',
  title: 'Seitseminen Winter Traverse',
  summary: 'Three days skiing across frozen mires, old-growth spruce ridges, and backcountry lean-tos.',
  totalDays: 3,
  startDate: '2026-02-10',
  endDate: '2026-02-12'
}

const sampleDays: LedgerTripDayNode[] = [
  {
    dayNumber: 1,
    status: 'published',
    slug: 'seitseminen-day-1',
    title: 'Into the Old-Growth Mire',
    distanceKm: 8.4,
    dispatch: {
      id: 'd1',
      slug: 'seitseminen-day-1',
      title: 'Into the Old-Growth Mire',
      publishedAt: '2026-02-15T10:00:00Z',
      status: 'published',
      locations: [],
      content: []
    }
  },
  {
    dayNumber: 2,
    status: 'published',
    slug: 'seitseminen-day-2',
    title: 'Ridge Camp Above Soljanen',
    distanceKm: 11.8,
    dispatch: {
      id: 'd2',
      slug: 'seitseminen-day-2',
      title: 'Ridge Camp Above Soljanen',
      publishedAt: '2026-02-16T10:00:00Z',
      status: 'published',
      locations: [],
      content: []
    }
  },
  {
    dayNumber: 3,
    status: 'coming_soon'
  }
]

const meta: Meta<typeof LedgerTripGroup> = {
  title: 'Molecules/LedgerTripGroup',
  component: LedgerTripGroup,
  tags: ['autodocs'],
  render: (args) => ({
    components: { LedgerTripGroup },
    setup: () => ({ args }),
    template: `
      <div class="p-4" style="max-width: 720px;">
        <LedgerTripGroup v-bind="args">
          <article
            style="background: #faf4e8; border: 1px solid rgba(27,46,36,0.16); border-radius: 8px; padding: 16px;"
          >
            <div class="font-mono" style="font-size: 10px; color: #526056; margin-bottom: 6px;">
              FEB 10, 2026 • 5 MIN READ • -9°C • CLEAR
            </div>
            <h3 class="font-serif" style="font-size: 19px; color: #1b2e24; margin: 0 0 6px;">
              Into the Old-Growth Mire
            </h3>
            <p class="font-serif" style="font-size: 13px; color: #424844; margin: 0;">
              Breaking trail from Kovero across wind-scoured snow toward the timber lean-to.
            </p>
          </article>
          <article
            style="background: #faf4e8; border: 1px solid rgba(27,46,36,0.16); border-radius: 8px; padding: 16px;"
          >
            <div class="font-mono" style="font-size: 10px; color: #526056; margin-bottom: 6px;">
              FEB 11, 2026 • 7 MIN READ • -12°C • SNOW
            </div>
            <h3 class="font-serif" style="font-size: 19px; color: #1b2e24; margin: 0 0 6px;">
              Ridge Camp Above Soljanen
            </h3>
            <p class="font-serif" style="font-size: 13px; color: #424844; margin: 0;">
              Long climb along the esker spine before pitching camp under heavy spruce boughs.
            </p>
          </article>
        </LedgerTripGroup>
      </div>
    `
  })
}

export default meta
type Story = StoryObj<typeof LedgerTripGroup>

export const TwoPublishedOneComingSoon: Story = {
  args: {
    trip: sampleTrip,
    days: sampleDays,
    publishedCount: 2
  }
}
