import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  CLUSTER_QUIET_BADGE_IMAGE_ID,
  MARKER_IMAGE_PREFIX,
  MARKER_STYLES,
  getMarkerStyle,
  markerImageId,
  parseMarkerImageId,
  createMarkerImage,
  createClusterQuietBadgeImage
} from '../../utils/mapMarkers'
import { LOCATION_CATEGORY_LIST, getCategoryIcon, getLocationCategoryMeta } from '../../utils/formatters'
import { filterFieldNotes } from '../../utils/fieldNoteFilters'
import type { FieldNote } from '../../types/fieldNotes'

describe('mapMarkers Field Pass visual differentiation', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('encodes and parses public vs unlocked Field Pass marker image IDs', () => {
    const publicId = markerImageId('lean_to', false)
    const publicSelectedId = markerImageId('lean_to', true)
    const fpId = markerImageId('lean_to', false, true)
    const fpSelectedId = markerImageId('lean_to', true, true)

    expect(publicId).toBe(`${MARKER_IMAGE_PREFIX}lean_to`)
    expect(publicSelectedId).toBe(`${MARKER_IMAGE_PREFIX}lean_to-selected`)
    expect(fpId).toBe(`${MARKER_IMAGE_PREFIX}lean_to-fp`)
    expect(fpSelectedId).toBe(`${MARKER_IMAGE_PREFIX}lean_to-fp-selected`)

    expect(parseMarkerImageId(publicId)).toEqual({ type: 'lean_to', selected: false, isFieldPass: false })
    expect(parseMarkerImageId(publicSelectedId)).toEqual({ type: 'lean_to', selected: true, isFieldPass: false })
    expect(parseMarkerImageId(fpId)).toEqual({ type: 'lean_to', selected: false, isFieldPass: true })
    expect(parseMarkerImageId(fpSelectedId)).toEqual({ type: 'lean_to', selected: true, isFieldPass: true })
    expect(parseMarkerImageId('foreign-sprite')).toBeNull()
  })

  it('renders burnished brass halo and crest strokes when isFieldPass is true', () => {
    const strokeColors: string[] = []
    const fillColors: string[] = []
    const mockCtx: Record<string, any> = {
      scale: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      beginPath: vi.fn(),
      closePath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(() => {
        fillColors.push(String(mockCtx.fillStyle))
      }),
      stroke: vi.fn(() => {
        strokeColors.push(String(mockCtx.strokeStyle))
      }),
      getImageData: vi.fn((_x: number, _y: number, w: number, h: number) => ({
        width: w,
        height: h,
        data: new Uint8ClampedArray(w * h * 4)
      })),
      fillStyle: '',
      strokeStyle: '',
      lineJoin: '',
      lineWidth: 1,
      shadowColor: '',
      shadowBlur: 0,
      shadowOffsetY: 0
    }

    vi.stubGlobal('Path2D', class MockPath2D {
      arc() {}
      lineTo() {}
      closePath() {}
      roundRect() {}
    })
    vi.stubGlobal('document', {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => mockCtx
      })
    })

    const publicMarker = createMarkerImage('lean_to', false, 2, false)
    const publicStrokes = [...strokeColors]
    strokeColors.length = 0
    fillColors.length = 0

    const fpMarker = createMarkerImage('lean_to', false, 2, true)

    expect(publicMarker).not.toBeNull()
    expect(fpMarker).not.toBeNull()
    // Field pass markers allocate extra padding for outer brass aura and top-right crest badge
    expect(fpMarker!.width).toBeGreaterThan(publicMarker!.width)
    // Public uses parchment outline only; Field Pass uses translucent brass halo + #d4a338 brass outline + pine crest ink
    expect(publicStrokes).toContain('#fef9ed')
    expect(strokeColors).toContain('rgba(212, 163, 56, 0.36)')
    expect(strokeColors).toContain('#d4a338')
    expect(fillColors).toContain('#d4a338')
  })

  it('renders the standalone burnished-brass checkmark crest badge for quiet clusters', () => {
    const strokeColors: string[] = []
    const fillColors: string[] = []
    const mockCtx: Record<string, any> = {
      scale: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(() => {
        fillColors.push(String(mockCtx.fillStyle))
      }),
      stroke: vi.fn(() => {
        strokeColors.push(String(mockCtx.strokeStyle))
      }),
      getImageData: vi.fn((_x: number, _y: number, w: number, h: number) => ({
        width: w,
        height: h,
        data: new Uint8ClampedArray(w * h * 4)
      })),
      fillStyle: '',
      strokeStyle: '',
      lineCap: '',
      lineJoin: '',
      lineWidth: 1
    }

    vi.stubGlobal('document', {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => mockCtx
      })
    })

    expect(CLUSTER_QUIET_BADGE_IMAGE_ID).toBe('nitf-cluster-quiet-badge')
    const badge = createClusterQuietBadgeImage(2)
    expect(badge).not.toBeNull()
    expect(badge!.width).toBe(34)
    expect(badge!.height).toBe(34)
    expect(fillColors).toContain('#d4a338')
    expect(strokeColors).toContain('#1b2e24')
  })

  it('configures MapCanvas clusters to surface quiet Field Pass locations', () => {
    const mapCanvasSrc = readFileSync(
      resolve(__dirname, '../../components/atoms/MapCanvas.vue'),
      'utf8'
    )

    expect(mapCanvasSrc).toContain("hasQuietLocation: ['any', ['==', ['get', 'isFieldPass'], true]]")
    expect(mapCanvasSrc).toContain("quietCount: ['+', ['case', ['==', ['get', 'isFieldPass'], true], 1, 0]]")
    expect(mapCanvasSrc).toContain("id: 'nitf-cluster-quiet-halo'")
    expect(mapCanvasSrc).toContain("id: 'nitf-cluster-quiet-badge'")
    expect(mapCanvasSrc).toContain('CLUSTER_QUIET_BADGE_IMAGE_ID')
    expect(mapCanvasSrc).toContain('clusterStrokeColorExpression')
  })
})

const EXPECTED_CATEGORIES = [
  'lean_to',
  'double_lean_to',
  'enclosed_lean_to',
  'lappish_hut',
  'cooking_shelter',
  'camp_site',
  'fire_pit',
  'wild_camp',
  'trailhead',
] as const

describe('Location category map markers and metadata', () => {
  it('defines a unique icon SVG for every category and groups similar categories by colour', () => {
    const fills = new Set<string>()
    const icons = new Set<string>()

    for (const cat of EXPECTED_CATEGORIES) {
      expect(MARKER_STYLES[cat]).toBeDefined()
      const style = getMarkerStyle(cat)
      expect(style.fill).toMatch(/^#[0-9a-f]{6}$/i)
      expect(style.icon.length).toBeGreaterThan(5)
      fills.add(style.fill.toLowerCase())
      icons.add(style.icon)
    }

    expect(icons.size).toBe(EXPECTED_CATEGORIES.length)
    expect(fills.size).toBe(5)
    expect(MARKER_STYLES.lean_to.fill).toBe(MARKER_STYLES.double_lean_to.fill)
    expect(MARKER_STYLES.lean_to.fill).toBe(MARKER_STYLES.enclosed_lean_to.fill)
    expect(MARKER_STYLES.camp_site.fill).toBe(MARKER_STYLES.wild_camp.fill)
    expect(MARKER_STYLES.lappish_hut.fill).toBe(MARKER_STYLES.cooking_shelter.fill)
    expect(MARKER_STYLES.trailhead.shape).toBe('sign')
  })

  it('provides UI metadata and Material Symbol icons for every location category', () => {
    expect(LOCATION_CATEGORY_LIST.map(c => c.value)).toEqual([...EXPECTED_CATEGORIES])

    for (const cat of EXPECTED_CATEGORIES) {
      const meta = getLocationCategoryMeta(cat)
      expect(meta.value).toBe(cat)
      expect(meta.id).toBe(cat.toUpperCase())
      expect(meta.label.length).toBeGreaterThan(0)
      expect(getCategoryIcon(cat)).toBe(meta.icon)
    }
  })

  it('filters LEAN_TO strictly without matching DOUBLE_LEAN_TO or ENCLOSED_LEAN_TO', () => {
    const sampleNotes: FieldNote[] = [
      { id: '1', numberTag: '#01 LEAN-TO', title: 'Single Laavu', category: 'LEAN_TO', amenities: [] },
      { id: '2', numberTag: '#02 DOUBLE LEAN-TO', title: 'Twin Laavu', category: 'DOUBLE_LEAN_TO', amenities: [] },
      { id: '3', numberTag: '#03 ENCLOSED LEAN-TO', title: 'Closed Laavu', category: 'ENCLOSED_LEAN_TO', amenities: [] },
    ]

    const filtered = filterFieldNotes(sampleNotes, { category: 'LEAN_TO' })
    expect(filtered.map(n => n.id)).toEqual(['1'])
  })

  it('filters by tentSpotsOnly (tentSpaces > 0) and hammockApprovedOnly', () => {
    const sampleNotes: FieldNote[] = [
      { id: '1', numberTag: '#01 LEAN-TO', title: 'Ridge Laavu', category: 'LEAN_TO', tentSpaces: 3, hammockApproved: true, amenities: [] },
      { id: '2', numberTag: '#02 FIRE PIT', title: 'Rock Fire Pit', category: 'FIRE_PIT', tentSpaces: 0, hammockApproved: false, amenities: [] },
      { id: '3', numberTag: '#03 CAMP SITE', title: 'Meadow Camp', category: 'CAMP_SITE', tentSpaces: 4, hammockApproved: false, amenities: [] },
    ]

    expect(filterFieldNotes(sampleNotes, { tentSpotsOnly: true }).map(n => n.id)).toEqual(['1', '3'])
    expect(filterFieldNotes(sampleNotes, { hammockApprovedOnly: true }).map(n => n.id)).toEqual(['1'])
    expect(filterFieldNotes(sampleNotes, { tentSpotsOnly: true, hammockApprovedOnly: true }).map(n => n.id)).toEqual(['1'])
  })
})
