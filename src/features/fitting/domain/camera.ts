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

function fitBounds(fit: FitSnapshot): Bounds {
  const g = fit.frame
  const r = fit.rider
  // Include annotation room as well as the physical geometry. The outer viewBox
  // stays fixed, so upright riders change zoom—not the page layout.
  return {
    minX: Math.min(g.rear.x - g.R, g.front.x - g.R, g.saddle.x - 70, r.hip.x),
    maxX: Math.max(g.rear.x + g.R, g.front.x + g.R, g.hoods.x + 90, r.head.x + 60),
    minY: Math.min(g.groundY - 50, g.pedal.y - 60),
    maxY: Math.max(r.head.y + 70, g.T.y + 70, g.saddle.y + 70),
  }
}

/**
 * Compute the scene camera for a fit. When a ghost snapshot is supplied (for
 * overlays such as a preset comparison), the bounds expand to include both
 * riders so neither leaves the viewBox.
 */
export function computeCamera(
  fit: FitSnapshot,
  ghostFit?: FitSnapshot | null,
  viewBox: ViewBox = DEFAULT_VIEWBOX,
): Camera {
  const base = fitBounds(fit)
  let { minX, maxX, minY, maxY } = base

  if (ghostFit) {
    const ghost = fitBounds(ghostFit)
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
