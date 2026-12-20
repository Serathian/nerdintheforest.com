import { describe, it, expect } from 'vitest'
import { filterFieldNotes } from '../../utils/fieldNoteFilters'
import type { FieldNote } from '../../types/fieldNotes'

const makeNote = (id: string, amenities: Array<{ icon: string; label: string }>): FieldNote => ({
  id,
  numberTag: 'N-01',
  category: 'SHELTER',
  title: `Note ${id}`,
  area: 'Pirkanmaa',
  areaId: 'pirkanmaa',
  description: 'Test note',
  amenities,
  footerFeature: 'Shelter',
  latitude: 61.85,
  longitude: 24.12,
  visitedCount: 0,
  accessTier: 'public',
  isFieldPass: false,
})

describe('filterFieldNotes amenity filtering', () => {
  it('filters notes by Forest Kitchen amenity', () => {
    const withKitchen = makeNote('with-kitchen', [
      { icon: 'cabin', label: 'Timber Shelter' },
      { icon: 'skillet', label: 'Forest Kitchen' },
    ])
    const withoutKitchen = makeNote('without-kitchen', [
      { icon: 'cabin', label: 'Timber Shelter' },
    ])

    const filtered = filterFieldNotes([withKitchen, withoutKitchen], {
      amenities: ['Kitchen'],
    })

    expect(filtered.map(n => n.id)).toEqual(['with-kitchen'])
  })
})
