import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import {
  rubberBandClamp,
  resolveSheetSnap,
  usePullableSheet
} from '../../composables/usePullableSheet'

describe('usePullableSheet composable & spring-back physics (#57)', () => {
  it('applies monotonic rubber-band resistance past collapsed and expanded edges', () => {
    const min = 94
    const max = 388

    // Inside bounds: exact identity
    expect(rubberBandClamp(200, min, max)).toBe(200)
    expect(rubberBandClamp(min, min, max)).toBe(min)
    expect(rubberBandClamp(max, min, max)).toBe(max)

    // Past expanded edge: damped overshoot bounded by maxOvershoot (56)
    const over1 = rubberBandClamp(max + 40, min, max, 56, 0.35)
    const over2 = rubberBandClamp(max + 400, min, max, 56, 0.35)
    expect(over1).toBeGreaterThan(max)
    expect(over2).toBeGreaterThan(over1)
    expect(over2).toBeLessThanOrEqual(max + 56)

    // Past collapsed edge: damped undershoot bounded by maxOvershoot (56)
    const under1 = rubberBandClamp(min - 40, min, max, 56, 0.35)
    const under2 = rubberBandClamp(min - 400, min, max, 56, 0.35)
    expect(under1).toBeLessThan(min)
    expect(under2).toBeLessThan(under1)
    expect(under2).toBeGreaterThanOrEqual(min - 56)
  })

  it('resolves snap target from flick velocity and drag threshold', () => {
    // Fast upward flick expands even from small distance
    expect(resolveSheetSnap({
      currentHeight: 110,
      collapsedHeight: 94,
      expandedHeight: 388,
      velocityY: 0.8,
      wasExpanded: false
    })).toBe('expanded')

    // Fast downward flick collapses even from near top
    expect(resolveSheetSnap({
      currentHeight: 360,
      collapsedHeight: 94,
      expandedHeight: 388,
      velocityY: -0.8,
      wasExpanded: true
    })).toBe('collapsed')

    // Slow drag past 30% threshold from collapsed expands
    expect(resolveSheetSnap({
      currentHeight: 200,
      collapsedHeight: 94,
      expandedHeight: 388,
      velocityY: 0.05,
      wasExpanded: false
    })).toBe('expanded')

    // Slow drag below 30% threshold from collapsed springs back to collapsed
    expect(resolveSheetSnap({
      currentHeight: 130,
      collapsedHeight: 94,
      expandedHeight: 388,
      velocityY: 0.05,
      wasExpanded: false
    })).toBe('collapsed')
  })

  it('tracks pointer drag, rubber-band overshoot, and spring-back on release', () => {
    const expanded = ref(false)
    const onExpandedChange = vi.fn()

    const sheet = usePullableSheet({
      isExpanded: expanded,
      collapsedHeight: 94,
      expandedHeight: 388,
      maxOvershoot: 56,
      onExpandedChange
    })

    expect(sheet.isExpanded.value).toBe(false)
    expect(sheet.isDragging.value).toBe(false)

    // Start pointer drag at y = 600
    sheet.onPointerDown({ clientY: 600, button: 0, pointerId: 1 } as unknown as PointerEvent)
    expect(sheet.isDragging.value).toBe(true)
    expect(sheet.dragHeightPx.value).toBe(94)

    // Pull up by 360px -> raw height 454 (66px past expanded 388)
    sheet.onPointerMove({ clientY: 240, pointerId: 1 } as unknown as PointerEvent)
    expect(sheet.didDrag.value).toBe(true)
    expect(sheet.dragHeightPx.value).toBeGreaterThan(388)
    expect(sheet.dragHeightPx.value).toBeLessThanOrEqual(388 + 56)
    expect(sheet.overshootPx.value).toBeGreaterThan(0)
    expect(sheet.sheetStyle.value.transition).toBe('none')

    // Release -> snaps to expanded and clears drag state with spring-back
    sheet.onPointerUp({ clientY: 240, pointerId: 1 } as unknown as PointerEvent)
    expect(sheet.isDragging.value).toBe(false)
    expect(sheet.isSpringing.value).toBe(true)
    expect(sheet.dragHeightPx.value).toBeNull()
    expect(sheet.overshootPx.value).toBe(0)
    expect(sheet.isExpanded.value).toBe(true)
    expect(onExpandedChange).toHaveBeenCalledWith(true)
  })
})
