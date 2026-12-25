import type { Dispatch, Relation, Trip } from '../types/models'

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
  const totalDays = Number(trip.totalDays)
  const currentDay = currentDispatch.dayNumber != null ? Number(currentDispatch.dayNumber) : NaN

  if (!Number.isInteger(totalDays) || totalDays < 1) {
    return null
  }
  if (!Number.isInteger(currentDay) || currentDay < 1 || currentDay > totalDays) {
    return null
  }

  const publishedByDay = new Map<number, Dispatch>()

  for (const d of allDispatches) {
    if (d.status !== 'published') continue
    if (!matchesTrip(d.trip, trip)) continue
    const dayNum = d.dayNumber != null ? Number(d.dayNumber) : NaN
    if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > totalDays) continue
    if (!publishedByDay.has(dayNum)) {
      publishedByDay.set(dayNum, d)
    }
  }

  if (currentDispatch.status === 'published' && !publishedByDay.has(currentDay)) {
    publishedByDay.set(currentDay, currentDispatch)
  }

  const days: TripDayEntry[] = []
  for (let day = 1; day <= totalDays; day++) {
    const match = publishedByDay.get(day)
    if (match) {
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

  const previousDay = currentDay > 1 ? days[currentDay - 2] ?? null : null
  const nextDay = currentDay < totalDays ? days[currentDay] ?? null : null

  return {
    trip,
    currentDay,
    totalDays,
    previousDay,
    nextDay,
    days
  }
}
