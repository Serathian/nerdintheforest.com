import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  MARKER_IMAGE_PREFIX,
  markerImageId,
  parseMarkerImageId,
  createMarkerImage
} from '../../utils/mapMarkers'

describe('mapMarkers Field Pass visual differentiation', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('encodes and parses public vs unlocked Field Pass marker image IDs', () => {
    const publicId = markerImageId('shelter', false)
    const publicSelectedId = markerImageId('shelter', true)
    const fpId = markerImageId('shelter', false, true)
    const fpSelectedId = markerImageId('shelter', true, true)

    expect(publicId).toBe(`${MARKER_IMAGE_PREFIX}shelter`)
    expect(publicSelectedId).toBe(`${MARKER_IMAGE_PREFIX}shelter-selected`)
    expect(fpId).toBe(`${MARKER_IMAGE_PREFIX}shelter-fp`)
    expect(fpSelectedId).toBe(`${MARKER_IMAGE_PREFIX}shelter-fp-selected`)

    expect(parseMarkerImageId(publicId)).toEqual({ type: 'shelter', selected: false, isFieldPass: false })
    expect(parseMarkerImageId(publicSelectedId)).toEqual({ type: 'shelter', selected: true, isFieldPass: false })
    expect(parseMarkerImageId(fpId)).toEqual({ type: 'shelter', selected: false, isFieldPass: true })
    expect(parseMarkerImageId(fpSelectedId)).toEqual({ type: 'shelter', selected: true, isFieldPass: true })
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

    const publicMarker = createMarkerImage('shelter', false, 2, false)
    const publicStrokes = [...strokeColors]
    strokeColors.length = 0
    fillColors.length = 0

    const fpMarker = createMarkerImage('shelter', false, 2, true)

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
})
