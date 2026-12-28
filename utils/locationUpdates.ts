import type { Dispatch, Location, Relation } from '../types/models'
import type { LocationConditionUpdate } from '../types/fieldNotes'

export const RECENTLY_UPDATED_LIMIT = 8

type LocationTarget = string | { id?: string | null; slug?: string | null }
type ActivitySource = {
  id?: string | null
  slug?: string | null
  updatedAt?: string | null
  date?: string | null
}

/**
 * Parses an ISO or human-readable date string into epoch milliseconds (0 when missing/unvisited).
 * Appends UTC to timezone-less strings so SSR and client sort order remain deterministic.
 */
export function parseActivityTimestamp(raw?: string | null): number {
  if (!raw || typeof raw !== 'string') return 0
  if (raw.toUpperCase().includes('UNVISITED')) return 0
  const cleaned = raw.includes('//') ? raw.split('//')[0].trim() : raw.trim()
  if (!cleaned) return 0

  const hasExplicitTz = /(?:Z|[+-]\d{2}:?\d{2}|GMT|UTC)$/i.test(cleaned)
  let normalized = cleaned
  if (!hasExplicitTz) {
    normalized = /^\d{4}-\d{2}-\d{2}T/.test(cleaned) ? `${cleaned}Z` : `${cleaned} UTC`
  }

  const ms = new Date(normalized).getTime()
  return Number.isNaN(ms) ? 0 : ms
}

function getLocationKeys(target: LocationTarget): string[] {
  if (typeof target === 'string') {
    const trimmed = target.trim()
    return trimmed ? [trimmed] : []
  }
  const keys: string[] = []
  if (target.id && typeof target.id === 'string' && target.id.trim()) {
    keys.push(target.id.trim())
  }
  if (target.slug && typeof target.slug === 'string' && target.slug.trim()) {
    keys.push(target.slug.trim())
  }
  return keys
}

function matchesLocationRef(ref: Relation<Location> | undefined | null, keys: string[]): boolean {
  if (!ref || keys.length === 0) return false
  if (typeof ref === 'string') {
    return keys.includes(ref.trim())
  }
  if (typeof ref === 'object') {
    const candidates = [ref.id, ref.slug, (ref as any).cmsId]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .map(v => v.trim())
    return candidates.some(c => keys.includes(c))
  }
  return false
}

/**
 * Derives a chronological (newest-first) list of field condition updates for a location
 * from linked published dispatches.
 */
export function getLocationConditionUpdates(
  locationIdOrSlug: LocationTarget,
  dispatches: Dispatch[] = []
): LocationConditionUpdate[] {
  const keys = getLocationKeys(locationIdOrSlug)
  if (keys.length === 0 || !Array.isArray(dispatches) || dispatches.length === 0) {
    return []
  }

  const updates: Array<LocationConditionUpdate & { _sortMs: number }> = []
  const seen = new Set<string>()

  const addUpdate = (
    id: string,
    dispatchSlug: string,
    dispatchTitle: string,
    fallbackDate: string,
    locationRef: Relation<Location> | undefined | null,
    rawNote: unknown,
    rawDate?: unknown
  ) => {
    if (!matchesLocationRef(locationRef, keys)) return
    const conditionNote = typeof rawNote === 'string' ? rawNote.trim() : ''
    if (!conditionNote) return

    const date = (typeof rawDate === 'string' && rawDate.trim()) || fallbackDate
    const dedupeKey = `${dispatchSlug}::${conditionNote.toLowerCase()}::${date}`
    if (seen.has(dedupeKey)) return
    seen.add(dedupeKey)

    updates.push({
      id,
      dispatchSlug,
      dispatchTitle,
      conditionNote,
      date,
      _sortMs: parseActivityTimestamp(date)
    })
  }

  for (const dispatch of dispatches) {
    if (!dispatch || dispatch.status === 'draft') continue

    const dispatchSlug = dispatch.slug || dispatch.id
    const dispatchTitle = dispatch.title || 'Field Dispatch'
    const fallbackDate = dispatch.startDate || dispatch.publishedAt || ''

    if (Array.isArray(dispatch.locationUpdates)) {
      dispatch.locationUpdates.forEach((entry, idx) => {
        if (!entry) return
        addUpdate(
          entry.id || `${dispatchSlug}-update-${idx}`,
          dispatchSlug,
          dispatchTitle,
          fallbackDate,
          entry.location,
          entry.conditionNote,
          entry.date
        )
      })
    }

    if (Array.isArray(dispatch.content)) {
      dispatch.content.forEach((block, idx) => {
        if (!block || typeof block !== 'object' || block.type !== 'location_update') return
        addUpdate(
          `${dispatchSlug}-block-update-${idx}`,
          dispatchSlug,
          dispatchTitle,
          fallbackDate,
          block.location,
          block.conditionNote,
          block.date
        )
      })
    }
  }

  updates.sort((a, b) => b._sortMs - a._sortMs)
  return updates.map(({ _sortMs: _ignored, ...rest }) => rest)
}

/**
 * Computes the most recent activity timestamp (in ms) for a location or field note:
 * max(updatedAt, latest location_update.date, latest linked published dispatch date).
 */
export function getLocationActivityTimestamp(
  noteOrLocation: ActivitySource,
  dispatches: Dispatch[] = []
): number {
  if (!noteOrLocation) return 0

  const directMs = Math.max(
    parseActivityTimestamp(noteOrLocation.updatedAt),
    parseActivityTimestamp(noteOrLocation.date)
  )

  const keys = getLocationKeys(noteOrLocation)
  if (keys.length === 0 || !Array.isArray(dispatches) || dispatches.length === 0) {
    return directMs
  }

  let latestUpdateMs = 0
  const updates = getLocationConditionUpdates(noteOrLocation, dispatches)
  if (updates.length > 0) {
    latestUpdateMs = parseActivityTimestamp(updates[0].date)
  }

  let latestDispatchMs = 0
  for (const dispatch of dispatches) {
    if (!dispatch || dispatch.status === 'draft') continue
    if (!Array.isArray(dispatch.locations)) continue
    const isLinked = dispatch.locations.some(loc => matchesLocationRef(loc, keys))
    if (!isLinked) continue

    const ms = parseActivityTimestamp(dispatch.startDate || dispatch.endDate || dispatch.publishedAt)
    if (ms > latestDispatchMs) {
      latestDispatchMs = ms
    }
  }

  return Math.max(directMs, latestUpdateMs, latestDispatchMs)
}

/**
 * Sorts items by activity timestamp descending and caps the list to `limit` (default: 8).
 */
export function getRecentlyUpdatedItems<T>(
  items: T[],
  getTimestamp: (item: T) => number,
  limit: number = RECENTLY_UPDATED_LIMIT
): T[] {
  if (!Array.isArray(items) || items.length === 0) return []
  return [...items]
    .sort((a, b) => getTimestamp(b) - getTimestamp(a))
    .slice(0, Math.max(0, limit))
}

/**
 * Returns View Transition inline styles for a location card when transitioning
 * between the Recently Updated carousel and the All Locations drawer grid.
 */
export function getLocationCardTransitionStyle(
  id: string,
  active: boolean
): Record<string, string> | undefined {
  if (!active || !id) return undefined
  const safeId = String(id).replace(/[^a-zA-Z0-9_-]/g, '_')
  return {
    viewTransitionName: `loc-card-${safeId}`,
    viewTransitionClass: 'location-card'
  }
}
