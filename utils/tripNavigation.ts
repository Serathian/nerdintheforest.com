import type { Dispatch, Relation, Trip } from '../types/models'
import { getDispatchSortTimestamp } from './formatters'

export interface TripDayPublished {
  dayNumber: number
  status: 'published'
  slug: string
  title: string
}

export interface TripDayComingSoon {
  dayNumber: number
  status: 'coming_soon'
}

export type TripDayEntry = TripDayPublished | TripDayComingSoon

export interface TripNavigation {
  trip: Trip
  currentDay: number
  totalDays: number
  previousDay: TripDayEntry | null
  nextDay: TripDayEntry | null
  days: TripDayEntry[]
}

function isPopulatedTrip(trip: Relation<Trip> | undefined): trip is Trip {
  return typeof trip === 'object' && trip !== null && 'title' in trip
}

function matchesTrip(dispatchTrip: Relation<Trip> | undefined, targetTrip: Trip): boolean {
  if (!dispatchTrip) return false
  if (typeof dispatchTrip === 'string') {
    return (
      (targetTrip.id !== '' && dispatchTrip === targetTrip.id) ||
      (targetTrip.slug !== '' && dispatchTrip === targetTrip.slug)
    )
  }
  return (
    (targetTrip.id !== '' && dispatchTrip.id === targetTrip.id) ||
    (targetTrip.slug !== '' && dispatchTrip.slug === targetTrip.slug)
  )
}

/**
 * Builds multi-day trip navigation metadata for a dispatch that belongs to a populated Trip.
 * Any day in 1..totalDays without a published dispatch in the same trip is marked 'coming_soon'.
 */
export function buildTripNavigation(
  currentDispatch: Dispatch,
  allDispatches: Dispatch[] = []
): TripNavigation | null {
  if (!isPopulatedTrip(currentDispatch.trip)) {
    return null
  }

  const trip = currentDispatch.trip
  const baseTotalDays = Math.max(1, Number(trip.totalDays) || 1)

  const candidatesByKey = new Map<string, Dispatch>()
  for (const d of allDispatches) {
    if (d.status !== 'published') continue
    if (!matchesTrip(d.trip, trip)) continue
    candidatesByKey.set(d.slug || d.id, d)
  }
  if (currentDispatch.status === 'published') {
    candidatesByKey.set(currentDispatch.slug || currentDispatch.id, currentDispatch)
  }

  const sortedCandidates = [...candidatesByKey.values()].sort((a, b) => {
    const dayA = a.dayNumber != null ? Number(a.dayNumber) : Number.MAX_SAFE_INTEGER
    const dayB = b.dayNumber != null ? Number(b.dayNumber) : Number.MAX_SAFE_INTEGER
    if (dayA !== dayB) return dayA - dayB
    return parseTimestampMs(a.publishedAt) - parseTimestampMs(b.publishedAt)
  })

  const maxDayFromDispatches = sortedCandidates.reduce((max, d) => {
    const num = d.dayNumber != null ? Number(d.dayNumber) : 0
    return Number.isInteger(num) && num > max ? num : max
  }, 0)
  const totalDays = Math.max(baseTotalDays, maxDayFromDispatches)

  const publishedByDay = new Map<number, Dispatch>()
  const unplaced: Dispatch[] = []

  for (const d of sortedCandidates) {
    const dayNum = d.dayNumber != null ? Number(d.dayNumber) : NaN
    if (Number.isInteger(dayNum) && dayNum >= 1 && dayNum <= totalDays && !publishedByDay.has(dayNum)) {
      publishedByDay.set(dayNum, d)
    } else {
      unplaced.push(d)
    }
  }

  let nextExtraDay = totalDays + 1
  for (const d of unplaced) {
    let placed = false
    for (let slot = 1; slot <= totalDays; slot++) {
      if (!publishedByDay.has(slot)) {
        publishedByDay.set(slot, d)
        placed = true
        break
      }
    }
    if (!placed) {
      publishedByDay.set(nextExtraDay++, d)
    }
  }

  const effectiveTotalDays = Math.max(totalDays, nextExtraDay - 1)
  const currentKey = currentDispatch.slug || currentDispatch.id
  let currentDay = NaN
  const days: TripDayEntry[] = []

  for (let day = 1; day <= effectiveTotalDays; day++) {
    const match = publishedByDay.get(day)
    if (match) {
      if ((match.slug || match.id) === currentKey) {
        currentDay = day
      }
      days.push({
        dayNumber: day,
        status: 'published',
        slug: match.slug,
        title: match.title
      })
    } else {
      days.push({
        dayNumber: day,
        status: 'coming_soon'
      })
    }
  }

  if (!Number.isInteger(currentDay)) {
    return null
  }

  const previousDay = currentDay > 1 ? days[currentDay - 2] ?? null : null
  const nextDay = currentDay < effectiveTotalDays ? days[currentDay] ?? null : null

  return {
    trip: { ...trip, totalDays: effectiveTotalDays },
    currentDay,
    totalDays: effectiveTotalDays,
    previousDay,
    nextDay,
    days
  }
}

export interface LedgerTripDayPublished<T = Dispatch> {
  dayNumber: number
  status: 'published'
  slug: string
  title: string
  distanceKm?: number
  dispatch: T
}

export interface LedgerTripDayComingSoon {
  dayNumber: number
  status: 'coming_soon'
}

export type LedgerTripDayNode<T = Dispatch> = LedgerTripDayPublished<T> | LedgerTripDayComingSoon

export interface LedgerTripGroupEntry<T = Dispatch> {
  kind: 'trip_group'
  id: string
  sortTime: number
  trip: Trip
  dispatches: T[]
  days: LedgerTripDayNode<T>[]
  publishedCount: number
}

export interface LedgerDispatchEntry<T = Dispatch> {
  kind: 'dispatch'
  id: string
  sortTime: number
  dispatch: T
}

export interface LedgerLockedEntry<L = any> {
  kind: 'locked'
  id: string
  sortTime: number
  teaser: L
}

export type LedgerFeedEntry<T = Dispatch, L = any> =
  | LedgerTripGroupEntry<T>
  | LedgerDispatchEntry<T>
  | LedgerLockedEntry<L>

function parseTimestampMs(raw?: string | null): number {
  if (!raw) return 0
  const ms = new Date(raw).getTime()
  return Number.isNaN(ms) ? 0 : ms
}

/**
 * Groups dispatches that share a populated Trip into a single `trip_group` ledger entry
 * sorted by the trip's most recent dispatch timestamp, with dispatches ordered by `dayNumber` ascending.
 * Standalone dispatches and locked Field Pass teasers remain individual entries.
 */
export function buildLedgerEntries<
  T extends Pick<Dispatch, 'id' | 'slug' | 'title' | 'publishedAt' | 'startDate' | 'endDate' | 'trip' | 'dayNumber' | 'distanceKm'>,
  L extends { id: string; publishedAt?: string | null; startDate?: string | null; endDate?: string | null }
>(
  dispatches: T[],
  lockedTeasers: L[] = []
): LedgerFeedEntry<T, L>[] {
  const tripGroups = new Map<string, { trip: Trip; dispatches: T[]; sortTime: number }>()
  const standaloneEntries: LedgerDispatchEntry<T>[] = []

  for (const d of dispatches) {
    const sortTime = getDispatchSortTimestamp(d)
    if (isPopulatedTrip(d.trip)) {
      const tripKey = d.trip.id || d.trip.slug
      if (tripKey) {
        const existing = tripGroups.get(tripKey)
        if (existing) {
          existing.dispatches.push(d)
          existing.sortTime = Math.max(existing.sortTime, sortTime)
        } else {
          tripGroups.set(tripKey, {
            trip: d.trip,
            dispatches: [d],
            sortTime
          })
        }
        continue
      }
    }

    standaloneEntries.push({
      kind: 'dispatch',
      id: d.id,
      sortTime,
      dispatch: d
    })
  }

  const groupEntries: LedgerTripGroupEntry<T>[] = []
  for (const [tripKey, group] of tripGroups.entries()) {
    const sortedDispatches = [...group.dispatches].sort((a, b) => {
      const dayA = a.dayNumber != null ? Number(a.dayNumber) : Number.MAX_SAFE_INTEGER
      const dayB = b.dayNumber != null ? Number(b.dayNumber) : Number.MAX_SAFE_INTEGER
      if (dayA !== dayB) return dayA - dayB
      return parseTimestampMs(a.publishedAt) - parseTimestampMs(b.publishedAt)
    })

    const maxDayFromDispatches = sortedDispatches.reduce((max, d) => {
      const num = d.dayNumber != null ? Number(d.dayNumber) : 0
      return Number.isInteger(num) && num > max ? num : max
    }, 0)
    const totalDays = Math.max(1, Number(group.trip.totalDays) || 1, maxDayFromDispatches)

    const byDay = new Map<number, T>()
    const unplaced: T[] = []
    for (const d of sortedDispatches) {
      const dayNum = d.dayNumber != null ? Number(d.dayNumber) : NaN
      if (Number.isInteger(dayNum) && dayNum >= 1 && dayNum <= totalDays && !byDay.has(dayNum)) {
        byDay.set(dayNum, d)
      } else {
        unplaced.push(d)
      }
    }

    // Never drop a linked dispatch if dayNumber is missing or duplicated:
    // fill the first open day slots, or append after totalDays.
    let nextExtraDay = totalDays + 1
    for (const d of unplaced) {
      let placed = false
      for (let slot = 1; slot <= totalDays; slot++) {
        if (!byDay.has(slot)) {
          byDay.set(slot, d)
          placed = true
          break
        }
      }
      if (!placed) {
        byDay.set(nextExtraDay++, d)
      }
    }

    const effectiveTotalDays = Math.max(totalDays, nextExtraDay - 1)
    const days: LedgerTripDayNode<T>[] = []
    for (let day = 1; day <= effectiveTotalDays; day++) {
      const match = byDay.get(day)
      if (match) {
        days.push({
          dayNumber: day,
          status: 'published',
          slug: match.slug,
          title: match.title,
          distanceKm: match.distanceKm,
          dispatch: match
        })
      } else {
        days.push({
          dayNumber: day,
          status: 'coming_soon'
        })
      }
    }

    groupEntries.push({
      kind: 'trip_group',
      id: `trip-${tripKey}`,
      sortTime: group.sortTime,
      trip: { ...group.trip, totalDays: effectiveTotalDays },
      dispatches: sortedDispatches,
      days,
      publishedCount: byDay.size
    })
  }

  const lockedEntries: LedgerLockedEntry<L>[] = lockedTeasers.map(t => ({
    kind: 'locked',
    id: t.id,
    sortTime: getDispatchSortTimestamp(t as any),
    teaser: t
  }))

  return [...groupEntries, ...standaloneEntries, ...lockedEntries].sort((a, b) => b.sortTime - a.sortTime)
}

