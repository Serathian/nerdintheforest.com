import { describe, it, expect } from 'vitest'
import type { Dispatch, Location } from '../../types/models'
import {
  RECENTLY_UPDATED_LIMIT,
  getLocationConditionUpdates,
  getLocationActivityTimestamp,
  getRecentlyUpdatedItems
} from '../../utils/locationUpdates'
import {
  transformCmsDispatch,
  transformCmsLocation,
  transformLocationToFieldNote
} from '../../composables/useNitfCms'

const baseLocation: Location = {
  id: 'kintulammi-laavu',
  slug: 'kintulammi-laavu',
  name: 'Kintulammi Lean-to',
  area: 'pirkanmaa',
  category: 'lean_to',
  latitude: 61.64,
  longitude: 24.02,
  amenities: ['timber_shelter', 'stone_hearth'],
  updatedAt: '2026-10-05T10:00:00Z'
}

const makeDispatch = (overrides: Partial<Dispatch> = {}): Dispatch => ({
  id: 'd-1',
  slug: 'autumn-loop',
  title: 'Autumn Loop',
  publishedAt: '2026-10-10T12:00:00Z',
  startDate: '2026-10-09',
  status: 'published',
  locations: ['kintulammi-laavu'],
  content: ['Field log'],
  ...overrides
})

describe('locationUpdates helpers (#29 & #62)', () => {
  it('derives chronological newest-first condition updates from published dispatches only', () => {
    const dispatches: Dispatch[] = [
      makeDispatch({
        id: 'd-old',
        slug: 'early-october',
        title: 'Early October Check',
        publishedAt: '2026-10-02T09:00:00Z',
        startDate: '2026-10-01',
        locationUpdates: [
          {
            id: 'u-1',
            location: 'kintulammi-laavu',
            conditionNote: 'Firewood shed half full; dry kindling inside.'
          }
        ]
      }),
      makeDispatch({
        id: 'd-new',
        slug: 'late-october',
        title: 'Late October Frost',
        publishedAt: '2026-10-20T09:00:00Z',
        startDate: '2026-10-19',
        locationUpdates: [
          {
            id: 'u-2',
            location: { ...baseLocation },
            conditionNote: 'Fresh firewood stacked; trail boardwalks frosty.',
            date: '2026-10-21T08:30:00Z'
          }
        ]
      }),
      makeDispatch({
        id: 'd-draft',
        slug: 'unpublished-draft',
        title: 'Draft Trip',
        status: 'draft',
        publishedAt: '2026-11-01T09:00:00Z',
        locationUpdates: [
          {
            id: 'u-draft',
            location: 'kintulammi-laavu',
            conditionNote: 'Should not appear because dispatch is draft.',
            date: '2026-11-01T09:00:00Z'
          }
        ]
      })
    ]

    const updates = getLocationConditionUpdates(baseLocation, dispatches)
    expect(updates).toHaveLength(2)
    expect(updates[0]).toEqual({
      id: 'u-2',
      dispatchSlug: 'late-october',
      dispatchTitle: 'Late October Frost',
      conditionNote: 'Fresh firewood stacked; trail boardwalks frosty.',
      date: '2026-10-21T08:30:00Z'
    })
    expect(updates[1]).toEqual({
      id: 'u-1',
      dispatchSlug: 'early-october',
      dispatchTitle: 'Early October Check',
      conditionNote: 'Firewood shed half full; dry kindling inside.',
      date: '2026-10-01'
    })
  })

  it('computes activity timestamp as max(updatedAt, latest location_update.date, latest linked dispatch date)', () => {
    const locOnly = { id: 'new-spot', slug: 'new-spot', updatedAt: '2026-10-15T12:00:00Z' }
    expect(getLocationActivityTimestamp(locOnly, [])).toBe(Date.parse('2026-10-15T12:00:00Z'))

    const withOlderDispatch = [
      makeDispatch({
        locations: ['new-spot'],
        startDate: '2026-10-10',
        publishedAt: '2026-10-10T12:00:00Z'
      })
    ]
    expect(getLocationActivityTimestamp(locOnly, withOlderDispatch)).toBe(Date.parse('2026-10-15T12:00:00Z'))

    const withNewerUpdate = [
      makeDispatch({
        locations: ['new-spot'],
        startDate: '2026-10-10',
        publishedAt: '2026-10-10T12:00:00Z',
        locationUpdates: [
          {
            location: 'new-spot',
            conditionNote: 'Cleared fallen birch across path.',
            date: '2026-10-22T14:00:00Z'
          }
        ]
      })
    ]
    expect(getLocationActivityTimestamp(locOnly, withNewerUpdate)).toBe(Date.parse('2026-10-22T14:00:00Z'))
  })

  it('sorts descending and caps recently updated items to 8 (including locations without dispatches)', () => {
    expect(RECENTLY_UPDATED_LIMIT).toBe(8)
    const items = Array.from({ length: 12 }, (_, idx) => ({
      id: `loc-${idx + 1}`,
      slug: `loc-${idx + 1}`,
      updatedAt: `2026-10-${String(idx + 1).padStart(2, '0')}T12:00:00Z`
    }))

    const top8 = getRecentlyUpdatedItems(items, item => getLocationActivityTimestamp(item))
    expect(top8).toHaveLength(8)
    expect(top8[0].id).toBe('loc-12')
    expect(top8[7].id).toBe('loc-5')
  })

  it('maps updatedAt and locationUpdates in CMS transformers and populates FieldNote activity', () => {
    const loc = transformCmsLocation({
      id: 42,
      name: 'Hervanta Ridge',
      slug: 'hervanta-ridge',
      category: 'lean_to',
      latitude: 61.45,
      longitude: 23.85,
      updatedAt: '2026-10-18T11:00:00Z'
    })
    expect(loc.updatedAt).toBe('2026-10-18T11:00:00Z')

    const dispatch = transformCmsDispatch({
      id: 99,
      slug: 'ridge-patrol',
      title: 'Ridge Patrol',
      status: 'published',
      published_at: '2026-10-12T10:00:00Z',
      locations: [{ id: 42, slug: 'hervanta-ridge', name: 'Hervanta Ridge' }],
      location_updates: [
        {
          id: 'lu-1',
          location: { id: 42, slug: 'hervanta-ridge', name: 'Hervanta Ridge' },
          condition_note: 'Dry wood in shelter; roof intact.',
          date: '2026-10-25T09:00:00Z'
        }
      ]
    })
    expect(dispatch.locationUpdates).toHaveLength(1)
    expect(dispatch.locationUpdates?.[0].conditionNote).toBe('Dry wood in shelter; roof intact.')

    const noteFromLocOnly = transformLocationToFieldNote(loc, 'Pirkanmaa', 0, [])
    expect(noteFromLocOnly.updatedAt).toBe('2026-10-18T11:00:00.000Z')
    expect(noteFromLocOnly.timeAgo).not.toBe('Unvisited')
    expect(noteFromLocOnly.latestConditionUpdate).toBeUndefined()

    const noteWithUpdate = transformLocationToFieldNote(loc, 'Pirkanmaa', 0, [dispatch])
    expect(noteWithUpdate.updatedAt).toBe('2026-10-25T09:00:00.000Z')
    expect(noteWithUpdate.latestConditionUpdate?.conditionNote).toBe('Dry wood in shelter; roof intact.')
  })

  it('extracts and deduplicates inline location_update blocks from dispatch.content', () => {
    const dispatch = transformCmsDispatch({
      id: 105,
      slug: 'inline-block-trip',
      title: 'Inline Block Trip',
      status: 'published',
      published_at: '2026-11-01T10:00:00Z',
      start_date: '2026-11-01',
      locations: [{ id: 12, slug: 'kintulammi-laavu', name: 'Kintulammi Lean-to' }],
      location_updates: [
        {
          id: 'u-arr-1',
          location: { id: 12, slug: 'kintulammi-laavu', name: 'Kintulammi Lean-to' },
          condition_note: 'Dry firewood stocked in shed.',
          date: '2026-11-01'
        }
      ],
      content: {
        root: {
          children: [
            { type: 'paragraph', children: [{ text: 'Arrived before dusk.' }] },
            {
              type: 'block',
              fields: {
                blockType: 'location_update',
                location: { id: 12, slug: 'kintulammi-laavu', name: 'Kintulammi Lean-to' },
                condition_note: 'Dry firewood stocked in shed.',
                date: '2026-11-01'
              }
            },
            {
              type: 'block',
              fields: {
                blockType: 'location_update',
                location: { id: 12, slug: 'kintulammi-laavu', name: 'Kintulammi Lean-to' },
                condition_note: 'Water pump winterized; bring stove fuel.',
                date: '2026-11-03T08:00:00Z'
              }
            }
          ]
        }
      }
    })

    const updates = getLocationConditionUpdates(baseLocation, [dispatch])
    expect(updates).toHaveLength(2)
    expect(updates[0].conditionNote).toBe('Water pump winterized; bring stove fuel.')
    expect(updates[0].date).toBe('2026-11-03T08:00:00Z')
    expect(updates[1].conditionNote).toBe('Dry firewood stocked in shed.')

    expect(getLocationActivityTimestamp(baseLocation, [dispatch])).toBe(Date.parse('2026-11-03T08:00:00Z'))
  })
})
