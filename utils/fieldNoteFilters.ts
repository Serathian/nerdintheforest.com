import type { FieldNote } from '~/types/fieldNotes'

export interface FieldNoteFilterCriteria {
  searchQuery?: string
  area?: string
  category?: string
  visitStatus?: 'ALL' | 'VISITED' | 'UNVISITED'
  maxDistanceKm?: number
  amenities?: string[]
  tentSpotsOnly?: boolean
  hammockApprovedOnly?: boolean
  quietOnly?: boolean
  hasFieldPass?: boolean
}

export function filterFieldNotes<T extends FieldNote>(
  notes: T[],
  criteria: FieldNoteFilterCriteria
): T[] {
  const query = (criteria.searchQuery || '').toLowerCase().trim()
  const targetArea = criteria.area && criteria.area !== 'ALL' ? criteria.area.toLowerCase() : ''
  const targetCategory = criteria.category && criteria.category !== 'ALL' ? criteria.category : ''
  const visitStatus = criteria.visitStatus || 'ALL'
  const maxDistanceKm = criteria.maxDistanceKm || 0
  const requiredAmenities = criteria.amenities || []
  const tentSpotsOnly = Boolean(criteria.tentSpotsOnly)
  const hammockApprovedOnly = Boolean(criteria.hammockApprovedOnly)
  const quietOnly = Boolean(criteria.quietOnly && criteria.hasFieldPass)

  return notes.filter((note) => {
    if (query) {
      const matchesTitle = note.title.toLowerCase().includes(query)
      const matchesLocalName = (note.localName || '').toLowerCase().includes(query)
      const matchesDesc = (note.description || '').toLowerCase().includes(query)
      const matchesTag = note.numberTag.toLowerCase().includes(query)
      const matchesFeature = (note.footerFeature || '').toLowerCase().includes(query)
      const matchesArea =
        (note.area || '').toLowerCase().includes(query) ||
        (note.areaId || '').toLowerCase().includes(query)
      if (!matchesTitle && !matchesLocalName && !matchesDesc && !matchesTag && !matchesFeature && !matchesArea) {
        return false
      }
    }

    if (targetArea) {
      const noteAreaId = (note.areaId || '').toLowerCase()
      const noteArea = (note.area || '').toLowerCase()
      if (noteAreaId !== targetArea && noteArea !== targetArea) {
        return false
      }
    }

    if (targetCategory) {
      const noteCat = (note.category || '').toUpperCase()
      const targetUpper = targetCategory.toUpperCase()
      if (noteCat !== targetUpper) return false
    }

    if (visitStatus === 'VISITED' && (note.visitedCount ?? 0) <= 0) {
      return false
    }
    if (visitStatus === 'UNVISITED' && (note.visitedCount ?? 0) > 0) {
      return false
    }

    if (maxDistanceKm > 0) {
      const dist = note.distanceKm ?? 1.5
      if (dist > maxDistanceKm) {
        return false
      }
    }

    if (requiredAmenities.length > 0) {
      const noteAmenityLabels = note.amenities.map(a => a.label.toLowerCase())
      for (const required of requiredAmenities) {
        const has = noteAmenityLabels.some(l => l.includes(required.toLowerCase()))
        if (!has) return false
      }
    }

    if (tentSpotsOnly && (note.tentSpaces ?? 0) <= 0) {
      return false
    }

    if (hammockApprovedOnly && !note.hammockApproved) {
      return false
    }

    if (quietOnly) {
      if (!(note.isFieldPass || note.accessTier === 'field_pass')) {
        return false
      }
    }

    return true
  })
}
