import { describe, it, expect } from 'vitest'
import { buildTripNavigation, buildLedgerEntries } from '../../utils/tripNavigation'
import { transformCmsDispatch } from '../../composables/useNitfCms'
import type { Dispatch, Trip } from '../../types/models'

const sampleTrip: Trip = {
  id: 'trip-1',
  slug: 'seitseminen-winter-traverse',
  title: 'Seitseminen Winter Traverse',
  summary: 'Four days across frozen mires and pine ridges.',
  totalDays: 4,
  startDate: '2026-02-10',
  endDate: '2026-02-13'
}

function makeDispatch(overrides: Partial<Dispatch> & { id: string; slug: string; title: string }): Dispatch {
  return {
    publishedAt: '2026-02-15T10:00:00Z',
    status: 'published',
    locations: [],
    content: ['Trail notes.'],
    ...overrides
  }
}

describe('buildTripNavigation', () => {
  it('returns null when dispatch has no populated trip or no dayNumber', () => {
    const standalone = makeDispatch({ id: 'd0', slug: 'solo', title: 'Solo Outing' })
    expect(buildTripNavigation(standalone, [standalone])).toBeNull()

    const stringTrip = makeDispatch({
      id: 'd1',
      slug: 'day-1',
      title: 'Day 1',
      trip: 'trip-1',
      dayNumber: 1
    })
    expect(buildTripNavigation(stringTrip, [stringTrip])).toBeNull()
  })

  it('builds published and coming_soon slots for a middle day', () => {
    const day1 = makeDispatch({
      id: 'd1',
      slug: 'seitseminen-day-1',
      title: 'Into the Old-Growth Mire',
      trip: sampleTrip,
      dayNumber: 1
    })
    const day2 = makeDispatch({
      id: 'd2',
      slug: 'seitseminen-day-2',
      title: 'Ridge Camp Above Soljanen',
      trip: sampleTrip,
      dayNumber: 2
    })
    // Day 3 is unpublished / not present -> coming_soon
    const day4 = makeDispatch({
      id: 'd4',
      slug: 'seitseminen-day-4',
      title: 'Final Ski Out to Kovero',
      trip: sampleTrip,
      dayNumber: 4
    })
    const draftDay3 = makeDispatch({
      id: 'd3',
      slug: 'seitseminen-day-3',
      title: 'Draft Day 3',
      status: 'draft',
      trip: sampleTrip,
      dayNumber: 3
    })

    const nav = buildTripNavigation(day2, [day1, day2, draftDay3, day4])
    expect(nav).not.toBeNull()
    expect(nav!.currentDay).toBe(2)
    expect(nav!.totalDays).toBe(4)
    expect(nav!.previousDay).toEqual({
      dayNumber: 1,
      status: 'published',
      slug: 'seitseminen-day-1',
      title: 'Into the Old-Growth Mire'
    })
    expect(nav!.nextDay).toEqual({
      dayNumber: 3,
      status: 'coming_soon'
    })
    expect(nav!.days).toEqual([
      { dayNumber: 1, status: 'published', slug: 'seitseminen-day-1', title: 'Into the Old-Growth Mire' },
      { dayNumber: 2, status: 'published', slug: 'seitseminen-day-2', title: 'Ridge Camp Above Soljanen' },
      { dayNumber: 3, status: 'coming_soon' },
      { dayNumber: 4, status: 'published', slug: 'seitseminen-day-4', title: 'Final Ski Out to Kovero' }
    ])
  })

  it('handles Day 1 edge case (previousDay is null, nextDay can be coming_soon)', () => {
    const day1 = makeDispatch({
      id: 'd1',
      slug: 'seitseminen-day-1',
      title: 'Into the Old-Growth Mire',
      trip: sampleTrip,
      dayNumber: 1
    })

    const nav = buildTripNavigation(day1, [day1])
    expect(nav).not.toBeNull()
    expect(nav!.previousDay).toBeNull()
    expect(nav!.nextDay).toEqual({
      dayNumber: 2,
      status: 'coming_soon'
    })
  })

  it('handles Day N edge case (nextDay is null, previousDay can be coming_soon)', () => {
    const day4 = makeDispatch({
      id: 'd4',
      slug: 'seitseminen-day-4',
      title: 'Final Ski Out to Kovero',
      trip: sampleTrip,
      dayNumber: 4
    })

    const nav = buildTripNavigation(day4, [day4])
    expect(nav).not.toBeNull()
    expect(nav!.previousDay).toEqual({
      dayNumber: 3,
      status: 'coming_soon'
    })
    expect(nav!.nextDay).toBeNull()
  })

  it('assigns currentDay automatically when a dispatch is linked to a trip without dayNumber', () => {
    const unnumbered = makeDispatch({
      id: 'd1',
      slug: 'birgitan-stage-1',
      title: 'Stage 1',
      trip: { ...sampleTrip, totalDays: 3 }
    })

    const nav = buildTripNavigation(unnumbered, [unnumbered])
    expect(nav).not.toBeNull()
    expect(nav!.currentDay).toBe(1)
    expect(nav!.totalDays).toBe(3)
    expect(nav!.previousDay).toBeNull()
    expect(nav!.nextDay).toEqual({
      dayNumber: 2,
      status: 'coming_soon'
    })
  })
})

describe('transformCmsDispatch trip & dayNumber mapping', () => {
  it('maps populated nitf_trips relation and day_number', () => {
    const transformed = transformCmsDispatch({
      id: 42,
      slug: 'kuru-day-2',
      title: 'Kuru Ridge Day 2',
      status: 'published',
      published_at: '2026-03-01T12:00:00Z',
      day_number: 2,
      trip: {
        id: 7,
        slug: 'kuru-ridge-loop',
        title: 'Kuru Ridge Loop',
        summary: 'Three-day spring loop.',
        total_days: 3,
        start_date: '2026-02-20',
        end_date: '2026-02-22'
      },
      locations: [],
      content: 'Day 2 notes.'
    })

    expect(transformed.dayNumber).toBe(2)
    expect(transformed.trip).toEqual({
      id: '7',
      slug: 'kuru-ridge-loop',
      title: 'Kuru Ridge Loop',
      summary: 'Three-day spring loop.',
      totalDays: 3,
      startDate: '2026-02-20',
      endDate: '2026-02-22'
    })
  })

  it('maps unpopulated trip ID string when depth=0', () => {
    const transformed = transformCmsDispatch({
      id: 43,
      slug: 'kuru-day-3',
      title: 'Kuru Ridge Day 3',
      status: 'published',
      day_number: 3,
      trip: 7,
      locations: [],
      content: 'Day 3 notes.'
    })

    expect(transformed.dayNumber).toBe(3)
    expect(transformed.trip).toBe('7')
  })
})

describe('buildLedgerEntries', () => {
  it('groups multi-day trip dispatches into a single trip_group sorted by most recent dispatch and ordered by dayNumber', () => {
    const day3 = makeDispatch({
      id: 'd3',
      slug: 'seitseminen-day-3',
      title: 'Day 3: Soljanen Ridge',
      publishedAt: '2026-02-18T10:00:00Z',
      trip: { ...sampleTrip, totalDays: 3 },
      dayNumber: 3,
      distanceKm: 11.4
    })
    const day1 = makeDispatch({
      id: 'd1',
      slug: 'seitseminen-day-1',
      title: 'Day 1: Frozen Mire',
      publishedAt: '2026-02-12T10:00:00Z',
      trip: { ...sampleTrip, totalDays: 3 },
      dayNumber: 1,
      distanceKm: 8.2
    })
    const standaloneNewer = makeDispatch({
      id: 's1',
      slug: 'solo-newer',
      title: 'Solo Newer Outing',
      publishedAt: '2026-02-20T10:00:00Z'
    })
    const standaloneOlder = makeDispatch({
      id: 's2',
      slug: 'solo-older',
      title: 'Solo Older Outing',
      publishedAt: '2026-02-14T10:00:00Z'
    })
    const lockedTeaser = {
      id: 'locked-1',
      publishedAt: '2026-02-19T10:00:00Z'
    }

    const entries = buildLedgerEntries([day3, standaloneOlder, day1, standaloneNewer], [lockedTeaser])

    expect(entries.map(e => e.kind)).toEqual(['dispatch', 'locked', 'trip_group', 'dispatch'])
    expect(entries[0].id).toBe('s1')
    expect(entries[1].id).toBe('locked-1')
    expect(entries[3].id).toBe('s2')

    const group = entries[2]
    expect(group.kind).toBe('trip_group')
    if (group.kind === 'trip_group') {
      expect(group.publishedCount).toBe(2)
      expect(group.dispatches.map(d => d.dayNumber)).toEqual([1, 3])
      expect(group.days).toEqual([
        {
          dayNumber: 1,
          status: 'published',
          slug: 'seitseminen-day-1',
          title: 'Day 1: Frozen Mire',
          distanceKm: 8.2,
          dispatch: day1
        },
        {
          dayNumber: 2,
          status: 'coming_soon'
        },
        {
          dayNumber: 3,
          status: 'published',
          slug: 'seitseminen-day-3',
          title: 'Day 3: Soljanen Ridge',
          distanceKm: 11.4,
          dispatch: day3
        }
      ])
    }
  })

  it('never drops linked dispatches when dayNumber is missing or duplicated', () => {
    const noDayNum1 = makeDispatch({
      id: 'u1',
      slug: 'linked-no-day-1',
      title: 'Linked Without Day 1',
      publishedAt: '2026-02-12T10:00:00Z',
      trip: { ...sampleTrip, totalDays: 2 }
    })
    const noDayNum2 = makeDispatch({
      id: 'u2',
      slug: 'linked-no-day-2',
      title: 'Linked Without Day 2',
      publishedAt: '2026-02-13T10:00:00Z',
      trip: { ...sampleTrip, totalDays: 2 }
    })

    const entries = buildLedgerEntries([noDayNum2, noDayNum1])
    expect(entries).toHaveLength(1)
    const group = entries[0]
    expect(group.kind).toBe('trip_group')
    if (group.kind === 'trip_group') {
      expect(group.publishedCount).toBe(2)
      expect(group.days.map(d => d.status)).toEqual(['published', 'published'])
      expect(group.days.map(d => (d.status === 'published' ? d.slug : null))).toEqual([
        'linked-no-day-1',
        'linked-no-day-2'
      ])
    }
  })
})
