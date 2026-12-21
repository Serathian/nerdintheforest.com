import { computed, ref, watch, type CSSProperties, type Ref } from 'vue'

export type SheetSnapState = 'collapsed' | 'expanded'

export interface UsePullableSheetOptions {
  /** Controlled expanded state (optional; if omitted, managed internally). */
  isExpanded?: Ref<boolean>
  /** Callback when expanded state changes. */
  onExpandedChange?: (expanded: boolean) => void
  /** Height in px when collapsed (rest/peek). */
  collapsedHeight?: number | (() => number)
  /** Height in px when expanded. */
  expandedHeight?: number | (() => number)
  /** Maximum rubber-band overshoot in px past either edge. */
  maxOvershoot?: number
  /** Rubber-band resistance factor (0..1, lower = stiffer). */
  resistance?: number
  /** Upward/downward swipe velocity in px/ms required to snap on flick. */
  velocityThreshold?: number
  /** Fraction of travel distance (0..1) required to change state without a fast flick. */
  snapThresholdRatio?: number
  /** Disable drag gestures. */
  disabled?: Ref<boolean> | boolean
}

export interface ResolveSnapInput {
  currentHeight: number
  collapsedHeight: number
  expandedHeight: number
  velocityY: number
  wasExpanded: boolean
  velocityThreshold?: number
  snapThresholdRatio?: number
}

/**
 * Applies smooth asymptotic rubber-band resistance when dragging past [min, max].
 */
export function rubberBandClamp(
  value: number,
  min: number,
  max: number,
  maxOvershoot = 56,
  resistance = 0.35
): number {
  const safeMin = Math.min(min, max)
  const safeMax = Math.max(min, max)

  if (value < safeMin) {
    const distance = (safeMin - value) * resistance
    const damped = maxOvershoot * (1 - Math.exp(-distance / Math.max(1, maxOvershoot)))
    return safeMin - damped
  }

  if (value > safeMax) {
    const distance = (value - safeMax) * resistance
    const damped = maxOvershoot * (1 - Math.exp(-distance / Math.max(1, maxOvershoot)))
    return safeMax + damped
  }

  return value
}

/**
 * Resolves whether a released sheet should snap to 'expanded' or 'collapsed'
 * based on flick velocity and drag distance relative to its previous state.
 */
export function resolveSheetSnap(input: ResolveSnapInput): SheetSnapState {
  const {
    currentHeight,
    collapsedHeight,
    expandedHeight,
    velocityY,
    wasExpanded,
    velocityThreshold = 0.45,
    snapThresholdRatio = 0.3
  } = input

  if (velocityY >= velocityThreshold) return 'expanded'
  if (velocityY <= -velocityThreshold) return 'collapsed'

  const span = Math.max(1, expandedHeight - collapsedHeight)
  const clamped = Math.min(expandedHeight, Math.max(collapsedHeight, currentHeight))
  const progress = (clamped - collapsedHeight) / span

  if (wasExpanded) {
    return progress <= 1 - snapThresholdRatio ? 'collapsed' : 'expanded'
  }
  return progress >= snapThresholdRatio ? 'expanded' : 'collapsed'
}

function getClientY(event: PointerEvent | TouchEvent): number | null {
  if ('touches' in event) {
    const touch = event.touches[0] || event.changedTouches?.[0]
    return touch ? touch.clientY : null
  }
  return typeof event.clientY === 'number' ? event.clientY : null
}

/**
 * Shared pullable bottom-sheet gesture composable with snap points and
 * rubber-band / spring-back physics past the collapsed and expanded edges.
 */
export function usePullableSheet(options: UsePullableSheetOptions = {}) {
  const internalExpanded = ref(false)
  const isExpanded = options.isExpanded ?? internalExpanded

  const isDragging = ref(false)
  const isSpringing = ref(false)
  const dragHeightPx = ref<number | null>(null)
  const overshootPx = ref(0)
  const didDrag = ref(false)

  let startY = 0
  let startHeight = 0
  let lastY = 0
  let lastTime = 0
  let velocityY = 0
  let activePointerId: number | null = null
  let springTimer: ReturnType<typeof setTimeout> | null = null

  const resolveHeight = (val: number | (() => number) | undefined, fallback: number): number => {
    if (typeof val === 'function') return val()
    return typeof val === 'number' && Number.isFinite(val) ? val : fallback
  }

  const isDisabled = computed(() => {
    if (typeof options.disabled === 'boolean') return options.disabled
    return Boolean(options.disabled?.value)
  })

  function setExpanded(next: boolean) {
    if (options.isExpanded) {
      options.isExpanded.value = next
    } else {
      internalExpanded.value = next
    }
    options.onExpandedChange?.(next)
  }

  function triggerSpring() {
    isSpringing.value = true
    if (springTimer) clearTimeout(springTimer)
    springTimer = setTimeout(() => {
      isSpringing.value = false
    }, 420)
  }

  function snapTo(state: SheetSnapState) {
    dragHeightPx.value = null
    overshootPx.value = 0
    isDragging.value = false
    triggerSpring()
    setExpanded(state === 'expanded')
  }

  function expand() {
    snapTo('expanded')
  }

  function collapse() {
    snapTo('collapsed')
  }

  function toggle() {
    snapTo(isExpanded.value ? 'collapsed' : 'expanded')
  }

  function onPointerDown(event: PointerEvent | TouchEvent) {
    if (isDisabled.value) return
    if ('button' in event && event.button !== 0) return

    const clientY = getClientY(event)
    if (clientY === null) return

    const minH = resolveHeight(options.collapsedHeight, 94)
    const maxH = resolveHeight(options.expandedHeight, 388)

    isDragging.value = true
    isSpringing.value = false
    didDrag.value = false
    startY = clientY
    lastY = clientY
    lastTime = Date.now()
    velocityY = 0
    startHeight = dragHeightPx.value ?? (isExpanded.value ? maxH : minH)
    dragHeightPx.value = startHeight
    overshootPx.value = 0

    if ('pointerId' in event) {
      activePointerId = event.pointerId
      const target = event.currentTarget as HTMLElement | null
      if (target && typeof target.setPointerCapture === 'function') {
        try {
          target.setPointerCapture(event.pointerId)
        } catch {
          // Ignore if element is detached or capture unsupported
        }
      }
    }
  }

  function onPointerMove(event: PointerEvent | TouchEvent) {
    if (!isDragging.value) return
    if ('pointerId' in event && activePointerId !== null && event.pointerId !== activePointerId) {
      return
    }

    const clientY = getClientY(event)
    if (clientY === null) return

    const totalDelta = startY - clientY
    if (Math.abs(totalDelta) >= 5) {
      didDrag.value = true
    }

    const now = Date.now()
    const dt = Math.max(1, now - lastTime)
    // Positive velocityY means dragging upward (expanding)
    const instantVelocity = (lastY - clientY) / dt
    velocityY = velocityY * 0.65 + instantVelocity * 0.35
    lastY = clientY
    lastTime = now

    const minH = resolveHeight(options.collapsedHeight, 94)
    const maxH = resolveHeight(options.expandedHeight, 388)
    const maxOvershoot = options.maxOvershoot ?? 56
    const resistance = options.resistance ?? 0.35

    const rawHeight = startHeight + totalDelta
    const clampedHeight = rubberBandClamp(rawHeight, minH, maxH, maxOvershoot, resistance)
    dragHeightPx.value = Math.round(clampedHeight)

    if (clampedHeight > maxH) {
      overshootPx.value = Math.round(clampedHeight - maxH)
    } else if (clampedHeight < minH) {
      overshootPx.value = Math.round(clampedHeight - minH)
    } else {
      overshootPx.value = 0
    }
  }

  function finishDrag(event?: PointerEvent | TouchEvent) {
    if (!isDragging.value) return
    if (event && 'pointerId' in event && activePointerId !== null && event.pointerId !== activePointerId) {
      return
    }

    const minH = resolveHeight(options.collapsedHeight, 94)
    const maxH = resolveHeight(options.expandedHeight, 388)
    const current = dragHeightPx.value ?? (isExpanded.value ? maxH : minH)

    if (didDrag.value) {
      const target = resolveSheetSnap({
        currentHeight: current,
        collapsedHeight: minH,
        expandedHeight: maxH,
        velocityY,
        wasExpanded: isExpanded.value,
        velocityThreshold: options.velocityThreshold,
        snapThresholdRatio: options.snapThresholdRatio
      })
      snapTo(target)
    } else {
      isDragging.value = false
      dragHeightPx.value = null
      overshootPx.value = 0
    }

    activePointerId = null
  }

  function onPointerCancel() {
    if (!isDragging.value) return
    activePointerId = null
    snapTo(isExpanded.value ? 'expanded' : 'collapsed')
  }

  watch(isExpanded, () => {
    if (!isDragging.value) {
      dragHeightPx.value = null
      overshootPx.value = 0
    }
  })

  const sheetStyle = computed<CSSProperties>(() => {
    if (isDragging.value && dragHeightPx.value !== null) {
      return {
        height: `${dragHeightPx.value}px`,
        transition: 'none'
      }
    }
    return {}
  })

  return {
    isExpanded,
    isDragging,
    isSpringing,
    didDrag,
    dragHeightPx,
    overshootPx,
    sheetStyle,
    snapTo,
    expand,
    collapse,
    toggle,
    onPointerDown,
    onPointerMove,
    onPointerUp: finishDrag,
    onPointerCancel
  }
}
