import type { Meta, StoryObj } from '@storybook/vue3-vite'
import DispatchTripNav from '~/components/DispatchTripNav.vue'
import type { TripNavigation } from '~/utils/tripNavigation'

const sampleTrip = {
  id: 'trip-seitseminen',
  slug: 'seitseminen-winter-traverse',
  title: 'Seitseminen Winter Traverse',
  summary: 'Four days across frozen mires and pine ridges.',
  totalDays: 4,
  startDate: '2026-02-10',
  endDate: '2026-02-13'
}

const middleDayNav: TripNavigation = {
  trip: sampleTrip,
  currentDay: 2,
  totalDays: 4,
  previousDay: {
    dayNumber: 1,
    status: 'published',
    slug: 'seitseminen-day-1',
    title: 'Into the Old-Growth Mire'
  },
  nextDay: {
    dayNumber: 3,
    status: 'coming_soon'
  },
  days: [
    {
      dayNumber: 1,
      status: 'published',
      slug: 'seitseminen-day-1',
      title: 'Into the Old-Growth Mire'
    },
    {
      dayNumber: 2,
      status: 'published',
      slug: 'seitseminen-day-2',
      title: 'Ridge Camp Above Soljanen'
    },
    {
      dayNumber: 3,
      status: 'coming_soon'
    },
    {
      dayNumber: 4,
      status: 'published',
      slug: 'seitseminen-day-4',
      title: 'Final Ski Out to Kovero'
    }
  ]
}

const firstDayNav: TripNavigation = {
  trip: sampleTrip,
  currentDay: 1,
  totalDays: 4,
  previousDay: null,
  nextDay: {
    dayNumber: 2,
    status: 'published',
    slug: 'seitseminen-day-2',
    title: 'Ridge Camp Above Soljanen'
  },
  days: middleDayNav.days
}

const lastDayNav: TripNavigation = {
  trip: sampleTrip,
  currentDay: 4,
  totalDays: 4,
  previousDay: {
    dayNumber: 3,
    status: 'coming_soon'
  },
  nextDay: null,
  days: middleDayNav.days
}

const meta: Meta<typeof DispatchTripNav> = {
  title: 'Molecules/DispatchTripNav',
  component: DispatchTripNav,
  tags: ['autodocs'],
  render: (args) => ({
    components: { DispatchTripNav },
    setup: () => ({ args }),
    template: '<div class="p-4" style="max-width: 780px;"><DispatchTripNav v-bind="args" /></div>'
  })
}

export default meta
type Story = StoryObj<typeof DispatchTripNav>

export const MiddleDayWithComingSoon: Story = {
  args: {
    navigation: middleDayNav
  }
}

export const FirstDay: Story = {
  args: {
    navigation: firstDayNav
  }
}

export const LastDayWithComingSoonPrev: Story = {
  args: {
    navigation: lastDayNav
  }
}
