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

interface StoryDispatchMeta {
  id: string
  slug: string
  title: string
  publishedAt: string
  status: 'published'
  locations: []
  content: []
  dateLabel: string
  readTime: string
  weather: string
  excerpt: string
  primaryArea: string
  heroImage: string
  waypoints: string[]
}

const sampleDays: LedgerTripDayNode<StoryDispatchMeta>[] = [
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
      content: [],
      dateLabel: 'FEB 10, 2026',
      readTime: '5 MIN READ',
      weather: '-9°C • CLEAR',
      excerpt: 'Breaking trail from Kovero across wind-scoured snow toward the timber lean-to.',
      primaryArea: 'Seitseminen',
      heroImage: 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&w=1200&q=80',
      waypoints: ['Kovero Trailhead', 'Liesjärvi Laavu']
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
      content: [],
      dateLabel: 'FEB 11, 2026',
      readTime: '7 MIN READ',
      weather: '-12°C • SNOW',
      excerpt: 'Long climb along the esker spine before pitching camp under heavy spruce boughs.',
      primaryArea: 'Seitseminen',
      heroImage: 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1200&q=80',
      waypoints: ['Soljanen Ridge', 'Multiharju Camp']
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
          <template #day="{ day }">
            <article
              style="background: var(--color-card-bg); border: 1px solid var(--color-card-border); border-radius: var(--radius-lg); overflow: hidden; box-shadow: var(--color-card-shadow);"
            >
              <div style="position: relative; width: 100%; height: 140px; overflow: hidden; background: var(--color-surface-container);">
                <img :src="day.dispatch.heroImage" :alt="day.dispatch.title" style="width: 100%; height: 100%; object-fit: cover; display: block;" />
                <div class="font-mono" style="position: absolute; bottom: 8px; left: 8px; background: rgba(27, 46, 36, 0.88); color: #fff; padding: 3px 8px; border-radius: 4px; font-size: 9px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase;">
                  {{ day.dispatch.primaryArea }}
                </div>
              </div>
              <div style="padding: 14px;">
                <div class="font-mono" style="font-size: 10px; color: var(--color-tertiary); margin-bottom: 6px;">
                  {{ day.dispatch.dateLabel }} • {{ day.dispatch.readTime }} • {{ day.dispatch.weather }}
                </div>
                <h3 class="font-serif" style="font-size: 18px; font-weight: 500; color: var(--color-primary); margin: 0 0 6px;">
                {{ day.dispatch.title }}
              </h3>
              <p class="font-serif" style="font-size: 13px; line-height: 1.5; color: var(--color-on-surface-variant); margin: 0 0 12px;">
                {{ day.dispatch.excerpt }}
              </p>
              <div style="display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px;">
                <span
                  v-for="wp in day.dispatch.waypoints"
                  :key="wp"
                  class="font-mono"
                  style="padding: 3px 8px; background: rgba(231, 226, 214, 0.7); border: 1px solid rgba(194, 200, 194, 0.4); border-radius: 4px; font-size: 9px; text-transform: uppercase; color: var(--color-primary);"
                >
                  {{ wp }}
                </span>
              </div>
                <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid rgba(115, 120, 116, 0.15); padding-top: 10px;">
                  <span class="font-mono" style="font-size: 9px; color: rgba(115, 120, 116, 0.75);">
                    {{ day.dispatch.waypoints.length }} WAYPOINTS
                  </span>
                  <span class="font-mono" style="font-size: 10px; font-weight: 700; color: var(--color-secondary);">
                    READ DISPATCH →
                  </span>
                </div>
              </div>
            </article>
          </template>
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
