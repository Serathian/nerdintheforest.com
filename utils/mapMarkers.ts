/**
 * Stylized, per-category waypoint markers for the MapLibre canvas.
 *
 * Markers are rasterised synchronously onto a <canvas> from SVG path data (24×24 icon box)
 * and registered with `map.addImage` on demand via the `styleimagemissing` event, so they
 * remain native symbol-layer features (fast, clickable, collision-aware) rather than DOM markers.
 */

export interface MarkerStyle {
  /** Pin body fill */
  fill: string
  /** Icon glyph colour */
  glyph: string
  /** SVG path data in a 24×24 box */
  icon: string
  /**
   * 'pin' (default): teardrop, tip at bottom-centre → use `icon-anchor: 'bottom'`.
   * 'sign': rounded-square road sign, centred → use `icon-anchor: 'center'`.
   */
  shape?: 'pin' | 'sign'
}

const PARCHMENT = '#fef9ed'
const BEACON = '#d9531e'
const BRASS = '#d4a338'
const BRASS_HALO = 'rgba(212, 163, 56, 0.36)'
const PINE_INK = '#1b2e24'

export const MARKER_IMAGE_PREFIX = 'nitf-marker-'
export const CLUSTER_QUIET_BADGE_IMAGE_ID = 'nitf-cluster-quiet-badge'

export const MARKER_STYLES: Record<string, MarkerStyle> = {
  // Lean-to (Laavu) — deep pine, open-front slanted single-pitch shelter outline
  lean_to: {
    fill: '#1b2e24',
    glyph: PARCHMENT,
    icon:
      'M21.5 5.2 2.5 12.2l.8 1.9L5 13.5V19H3.5v2h17v-2H7v-6.2l14.5-5.4-.8-2.2z'
  },
  // Double lean-to (Tuplalaavu) — deep pine (lean-to family), twin facing open-front shelter outlines
  double_lean_to: {
    fill: '#1b2e24',
    glyph: PARCHMENT,
    icon:
      'M2.2 12.4 10.5 6.8l.9 1.7-5.1 3.4V19h11.4v-7.1l-5.1-3.4.9-1.7 8.3 5.6-.9 1.6-1.4-.9V19H21v2H3v-2h1.5v-5.9l-1.4.9-.9-1.6z'
  },
  // Enclosed lean-to (Umpilaavu) — deep pine (lean-to family), same slanted laavu silhouette with solid infill
  enclosed_lean_to: {
    fill: '#1b2e24',
    glyph: PARCHMENT,
    icon:
      'M21.5 5.2 2.5 12.2l.8 1.9L5 13.5V19H3.5v2h17v-2h-1V8.1l2-.7-.8-2.2z'
  },
  // Lappish hut (Kota) — birch smoke sienna, conical hut with crossed apex poles
  lappish_hut: {
    fill: '#6b3a24',
    glyph: PARCHMENT,
    icon: 'M10 3l2 2.5L14 3l1.2 1-1.9 2.3L19.5 19H21v2H3v-2h1.5L10.7 6.3 8.8 4 10 3zm2 6.5L8.2 19h2.6v-4.2h2.4V19h2.6L12 9.5z'
  },
  // Cooking shelter (Keittokatos) — birch smoke sienna (hut/cooking family), open-sided shelter with fire inside
  cooking_shelter: {
    fill: '#6b3a24',
    glyph: PARCHMENT,
    icon:
      'M12 3.2 2 9.5l1.1 1.7L12 5.6l8.9 5.6L22 9.5 12 3.2zM4.5 10.8h2V19h11v-8.2h2V19H21v2H3v-2h1.5v-8.2zM12 10c2.2 2.4 3 4.3 3 5.8a3 3 0 1 1-6 0c0-1.5.8-3.4 3-5.8z'
  },
  // Camp site — meadow moss green, pitched A-frame tent
  camp_site: {
    fill: '#2e5c42',
    glyph: PARCHMENT,
    icon: 'M12 4 3 19h18L12 4zm0 5.5 3.6 7.5H8.4L12 9.5z'
  },
  // Fire pit — ember rust, campfire flame
  fire_pit: {
    fill: '#a3401f',
    glyph: '#ffe7c2',
    icon:
      'M19.48 12.35c-1.57-4.08-7.16-4.3-5.81-10.23.1-.44-.37-.78-.75-.55C9.29 3.71 6.68 8 8.87 13.62c.18.46-.36.89-.75.59-1.81-1.37-2-3.34-1.84-4.75.06-.52-.62-.77-.91-.34C4.69 10.16 4 11.84 4 14.37c.38 5.6 5.11 7.32 6.81 7.54 2.43.31 5.06-.14 6.95-1.87 2.08-1.93 2.84-5.01 1.72-7.69zm-9.28 5.03c1.44-.35 2.18-1.39 2.38-2.31.33-1.43-.96-2.83-.09-5.09.33 1.87 3.27 3.04 3.27 5.08.08 2.53-2.66 4.7-5.56 2.32z'
  },
  // Wild camp — meadow moss green (camping family), backcountry pine
  wild_camp: {
    fill: '#2e5c42',
    glyph: PARCHMENT,
    icon: 'M12 2.5 6.5 10h3l-4 6h4.2v4.5h4.6V16h4.2l-4-6h3L12 2.5z'
  },
  // Trailhead parking area — road-sign blue square "P"
  trailhead: {
    fill: '#1f4f8f',
    glyph: '#ffffff',
    icon: 'M13 3H6v18h4v-6h3c3.31 0 6-2.69 6-6s-2.69-6-6-6zm.2 8H10V7h3.2c1.1 0 2 .9 2 2s-.9 2-2 2z',
    shape: 'sign'
  }
}

const FALLBACK_STYLE: MarkerStyle = {
  fill: '#526056',
  glyph: PARCHMENT,
  // Simple survey dot
  icon: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z'
}

export function getMarkerStyle(type?: string): MarkerStyle {
  return MARKER_STYLES[(type || '').toLowerCase()] ?? FALLBACK_STYLE
}

export function markerImageId(type: string, selected: boolean, isFieldPass = false): string {
  return `${MARKER_IMAGE_PREFIX}${type}${isFieldPass ? '-fp' : ''}${selected ? '-selected' : ''}`
}

/** Parses an image id produced by `markerImageId`; returns null for foreign ids. */
export function parseMarkerImageId(id: string): { type: string; selected: boolean; isFieldPass: boolean } | null {
  if (!id.startsWith(MARKER_IMAGE_PREFIX)) return null
  let rest = id.slice(MARKER_IMAGE_PREFIX.length)
  const selected = rest.endsWith('-selected')
  if (selected) rest = rest.slice(0, -'-selected'.length)
  const isFieldPass = rest.endsWith('-fp')
  if (isFieldPass) rest = rest.slice(0, -'-fp'.length)
  return { type: rest, selected, isFieldPass }
}

/**
 * Draws a burnished-brass crest badge with a pine-ink checkmark seal centred at (bx, by).
 */
function drawQuietCrestSeal(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  br: number,
  checkStrokeWidth: number
): void {
  ctx.save()
  ctx.beginPath()
  ctx.arc(bx, by, br, 0, Math.PI * 2)
  ctx.fillStyle = BRASS
  ctx.fill()
  ctx.lineWidth = 1.4
  ctx.strokeStyle = PINE_INK
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(bx - br * 0.44, by + br * 0.04)
  ctx.lineTo(bx - br * 0.12, by + br * 0.36)
  ctx.lineTo(bx + br * 0.48, by - br * 0.32)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = checkStrokeWidth
  ctx.strokeStyle = PINE_INK
  ctx.stroke()
  ctx.restore()
}

/**
 * Draws the standalone burnished-brass checkmark crest badge for map clusters
 * that contain one or more quiet Field Pass locations.
 */
export function createClusterQuietBadgeImage(
  pixelRatio = 2
): { width: number; height: number; data: Uint8ClampedArray } | null {
  if (typeof document === 'undefined') return null

  const br = 6
  const pad = 2.5
  const size = Math.ceil((br + pad) * 2)

  const canvas = document.createElement('canvas')
  canvas.width = size * pixelRatio
  canvas.height = size * pixelRatio
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.scale(pixelRatio, pixelRatio)

  drawQuietCrestSeal(ctx, size / 2, size / 2, br, 1.75)

  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  return { width: img.width, height: img.height, data: img.data }
}

/**
 * Draws a category marker. For 'pin' shapes the image's bottom-centre is the pin tip
 * (use `icon-anchor: 'bottom'`); 'sign' shapes are centred (use `icon-anchor: 'center'`).
 * Field Pass locations receive a luminous burnished-brass halo, gilded outline, and corner crest seal.
 */
export function createMarkerImage(
  type: string,
  selected: boolean,
  pixelRatio = 2,
  isFieldPass = false
): { width: number; height: number; data: Uint8ClampedArray } | null {
  if (typeof document === 'undefined') return null

  const style = getMarkerStyle(type)
  const isSign = style.shape === 'sign'
  const r = selected ? 17 : isSign ? 12 : 14 // head radius / sign half-size (logical px)
  const pad = isFieldPass ? 8 : 5 // room for stroke, brass halo / crest badge, and drop shadow
  const cx = r + pad
  const cy = r + pad
  const tipY = cy + r * Math.SQRT2 // tangent point at 45° meets here
  const width = Math.ceil((r + pad) * 2)
  const height = isSign ? width : Math.ceil(tipY + pad)

  const canvas = document.createElement('canvas')
  canvas.width = width * pixelRatio
  canvas.height = height * pixelRatio
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.scale(pixelRatio, pixelRatio)

  const pin = new Path2D()
  if (isSign) {
    // Rounded-square road sign centred on the point
    pin.roundRect(cx - r, cy - r, r * 2, r * 2, r * 0.3)
  } else {
    // Pin silhouette: arc over the top from 135° → 45° (clockwise), then down to the tip
    pin.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 0.25, false)
    pin.lineTo(cx, tipY)
    pin.closePath()
  }

  // Luminous burnished-brass outer aura for unlocked Field Pass quiet markers
  if (isFieldPass) {
    ctx.save()
    ctx.lineJoin = 'round'
    ctx.strokeStyle = BRASS_HALO
    ctx.lineWidth = selected ? 7.5 : 6.5
    ctx.stroke(pin)
    ctx.restore()
  }

  // Body with soft drop shadow
  ctx.save()
  ctx.shadowColor = 'rgba(6, 25, 16, 0.4)'
  ctx.shadowBlur = 4
  ctx.shadowOffsetY = 1.5
  ctx.fillStyle = style.fill
  ctx.fill(pin)
  ctx.restore()

  // Outline — beacon orange when selected, burnished brass for quiet Field Pass pins, parchment otherwise
  ctx.lineJoin = 'round'
  ctx.lineWidth = selected ? 3 : isFieldPass ? 2.5 : 2
  ctx.strokeStyle = selected ? BEACON : isFieldPass ? BRASS : PARCHMENT
  ctx.stroke(pin)

  // Secondary inner brass rim when a Field Pass pin is selected so both beacon focus and quiet identity remain clear
  if (isFieldPass && selected && !isSign) {
    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, cy, r - 2.2, 0, Math.PI * 2)
    ctx.strokeStyle = BRASS
    ctx.lineWidth = 1.25
    ctx.stroke()
    ctx.restore()
  }

  // Category glyph centred in the pin head
  const iconSize = r * 1.15
  ctx.save()
  ctx.translate(cx - iconSize / 2, cy - iconSize / 2)
  ctx.scale(iconSize / 24, iconSize / 24)
  ctx.fillStyle = style.glyph
  ctx.fill(new Path2D(style.icon))
  ctx.restore()

  // Top-right burnished brass crest badge with checkmark seal matching the "Pass Active" verified icon
  if (isFieldPass) {
    drawQuietCrestSeal(ctx, cx + r * 0.72, cy - r * 0.72, selected ? 6.4 : 5.6, selected ? 1.85 : 1.65)
  }

  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  return { width: img.width, height: img.height, data: img.data }
}
