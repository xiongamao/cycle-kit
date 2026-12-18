import type { Camera, FitSnapshot, Point, ViewBox } from './types'

export const DEFAULT_VIEWBOX: ViewBox = { width: 1160, height: 820 }

interface Bounds {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

interface ElementRect {
  left: number
  top: number
  width: number
  height: number
}

interface ClientPoint {
  clientX: number
  clientY: number
}

export interface CameraOptions {
  /** Include the rider's body/head extents in the camera bounds (default true). */
  includeRider?: boolean
}

const HEAD_RADIUS_MM = 35
const HEAD_ANNOTATION_HEADROOM_MM = 40

function fitBounds(fit: FitSnapshot, includeRider: boolean): Bounds {
  const g = fit.frame
  const r = fit.rider
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity

  const add = (x: number, y: number): void => {
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }

  // Wheels (outer tire radius) and ground plane.
  add(g.rear.x - g.R, g.rear.y - g.R)
  add(g.rear.x + g.R, g.rear.y + g.R)
  add(g.front.x - g.R, g.front.y - g.R)
  add(g.front.x + g.R, g.front.y + g.R)
  add(g.rear.x - g.R, g.groundY)
  add(g.front.x + g.R, g.groundY)

  // Frame, shared mechanical junctions, cockpit, drop-bar curve/tail clearance,
  // crank and pedal body.
  const j = g.junctions
  for (const point of [
    g.B,
    g.rear,
    g.front,
    g.T,
    g.HB,
    g.seatTop,
    g.seatPostTop,
    g.saddle,
    g.steerTop,
    g.stemBase,
    g.bar,
    g.hoods,
    g.drops,
    g.pedal,
    j.T,
    j.HB,
    j.forkCrown,
    j.topTubeHead,
    j.downTubeHead,
    j.topTubeSeat,
    j.downTubeBB,
    j.seatTop,
    j.seatPostClamp,
    j.saddleRailDatum,
    j.seatStaySeat,
    j.chainStayBB,
    j.chainStayRear,
  ]) {
    add(point.x, point.y)
  }
  add(g.saddle.x - 95, g.saddle.y - 20)
  add(g.saddle.x + 40, g.saddle.y + 20)
  add(g.saddle.x, g.saddle.y + 20)
  add(g.saddle.x, g.saddle.y - 20)
  add(g.hoods.x + 80, g.hoods.y + 30)
  add(g.drops.x - 75, g.drops.y - 45)
  add(g.drops.x + 80, g.drops.y + 35)
  add(g.pedal.x - 40, g.pedal.y - 40)
  add(g.pedal.x + 40, g.pedal.y + 40)
  add(g.pedal.x, g.pedal.y - 40)
  add(g.pedal.x, g.pedal.y + 40)

  if (includeRider) {
    const headPad = HEAD_RADIUS_MM + HEAD_ANNOTATION_HEADROOM_MM
    for (const point of [
      r.hip,
      r.shoulder,
      r.elbow,
      r.hand,
      r.handTarget,
      r.knee,
      r.foot,
      r.footTarget,
      r.head,
    ]) {
      add(point.x, point.y)
    }
    add(r.head.x - headPad, r.head.y + headPad)
    add(r.head.x + headPad, r.head.y - headPad)
    add(r.head.x, r.head.y + headPad)
    add(r.head.x, r.head.y - headPad)
  }

  return { minX, maxX, minY, maxY }
}

/**
 * Compute the scene camera for a fit. When a ghost snapshot is supplied (for
 * overlays such as a preset comparison), the bounds expand to include both
 * fits using the same rider inclusion mode.
 */
export function computeCamera(
  fit: FitSnapshot,
  ghostFit?: FitSnapshot | null,
  viewBox: ViewBox = DEFAULT_VIEWBOX,
  options?: CameraOptions,
): Camera {
  const includeRider = options?.includeRider ?? true
  const base = fitBounds(fit, includeRider)
  let { minX, maxX, minY, maxY } = base

  if (ghostFit) {
    const ghost = fitBounds(ghostFit, includeRider)
    minX = Math.min(minX, ghost.minX)
    maxX = Math.max(maxX, ghost.maxX)
    minY = Math.min(minY, ghost.minY)
    maxY = Math.max(maxY, ghost.maxY)
  }

  const width = Math.max(1, maxX - minX)
  const height = Math.max(1, maxY - minY)
  // Preserve the legacy 60px horizontal / 40px vertical breathing room on
  // normal viewBoxes, but shrink padding on miniature previews so the scale
  // never collapses to zero or negative.
  const horizontalPadding = Math.max(0, Math.min(60, viewBox.width / 4))
  const verticalPadding = Math.max(0, Math.min(40, viewBox.height / 4))
  const availableWidth = Math.max(0, viewBox.width - horizontalPadding * 2)
  const availableHeight = Math.max(0, viewBox.height - verticalPadding * 2)
  const scale = Math.max(
    1e-4,
    Math.min(0.48, availableWidth / width, availableHeight / height),
  )

  return {
    scale,
    originX: viewBox.width / 2 - ((minX + maxX) / 2) * scale,
    originY: viewBox.height / 2 + ((minY + maxY) / 2) * scale,
  }
}

export function projectX(camera: Camera, x: number): number {
  return camera.originX + x * camera.scale
}

export function projectY(camera: Camera, y: number): number {
  return camera.originY - y * camera.scale
}

export function projectPoint(camera: Camera, point: Point): Point {
  return {
    x: projectX(camera, point.x),
    y: projectY(camera, point.y),
  }
}

/** Convert a pointer event in the SVG back into the fitting coordinate system. */
export function pointerToModel(
  camera: Camera,
  rect: ElementRect,
  clientPoint: ClientPoint,
  viewBox: ViewBox = DEFAULT_VIEWBOX,
): Point {
  if (
    rect.width <= 0 ||
    rect.height <= 0 ||
    viewBox.width <= 0 ||
    viewBox.height <= 0 ||
    camera.scale <= 0
  ) {
    return { x: 0, y: 0 }
  }

  // SVG defaults to preserveAspectRatio="xMidYMid meet": the viewBox is scaled
  // uniformly to fit inside the element and centred, leaving letterbox bands on
  // whichever axis has spare room.
  const fitScale = Math.min(rect.width / viewBox.width, rect.height / viewBox.height)
  if (!Number.isFinite(fitScale) || fitScale <= 0) return { x: 0, y: 0 }
  const offsetX = (rect.width - viewBox.width * fitScale) / 2
  const offsetY = (rect.height - viewBox.height * fitScale) / 2
  const viewX = (clientPoint.clientX - rect.left - offsetX) / fitScale
  const viewY = (clientPoint.clientY - rect.top - offsetY) / fitScale
  return {
    x: (viewX - camera.originX) / camera.scale,
    y: (camera.originY - viewY) / camera.scale,
  }
}
