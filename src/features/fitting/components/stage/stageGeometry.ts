import { projectX, projectY } from '@/features/fitting/domain'
import type { Camera, Point } from '@/features/fitting/domain'

// Pure helpers that turn fitting-model coordinates (millimetres) into SVG
// screen geometry. No mutable module state; the camera is always passed in.

export { neckEndPoint } from '@/features/fitting/domain'

/** Fitting-model coordinate in millimetres (BB at origin, x forward, y up). */
export type ModelPoint = Point

/** SVG viewBox coordinate in screen pixels (x right, y down). */
export interface ScreenPoint {
  x: number
  y: number
}

const fixed = (value: number): string => value.toFixed(1)

function screenPoint(point: ModelPoint, camera: Camera): ScreenPoint {
  return {
    x: projectX(camera, point.x),
    y: projectY(camera, point.y),
  }
}

export interface TubeGeometry {
  points: string
  start: ScreenPoint
  end: ScreenPoint
  startRadius: number
  endRadius: number
  highlight: {
    x1: number
    y1: number
    x2: number
    y2: number
  }
}

/**
 * Build a tapered tube outline (quad + rounded end caps + highlight line).
 * `a` and `b` are model-space millimetre points and are projected exactly once
 * with `camera`; the returned geometry is screen space. Widths are screen
 * pixels, matching the legacy SVG scene.
 */
export function tubeGeometry(
  a: ModelPoint,
  b: ModelPoint,
  widthA: number,
  widthB: number,
  camera: Camera,
  highlightFactor = 0.2,
): TubeGeometry {
  const start = screenPoint(a, camera)
  const end = screenPoint(b, camera)
  const dx = end.x - start.x
  const dy = end.y - start.y
  const length = Math.hypot(dx, dy) || 1
  const nx = -dy / length
  const ny = dx / length

  const points = [
    [start.x + (nx * widthA) / 2, start.y + (ny * widthA) / 2],
    [end.x + (nx * widthB) / 2, end.y + (ny * widthB) / 2],
    [end.x - (nx * widthB) / 2, end.y - (ny * widthB) / 2],
    [start.x - (nx * widthA) / 2, start.y - (ny * widthA) / 2],
  ]
    .map(([x, y]) => `${fixed(x)},${fixed(y)}`)
    .join(' ')

  return {
    points,
    start,
    end,
    startRadius: widthA / 2,
    endRadius: widthB / 2,
    highlight: {
      x1: start.x + nx * widthA * highlightFactor,
      y1: start.y + ny * widthA * highlightFactor,
      x2: end.x + nx * widthB * highlightFactor,
      y2: end.y + ny * widthB * highlightFactor,
    },
  }
}

interface TorsoAnchors {
  backHip: [number, number]
  backWaist: [number, number]
  backShoulder: [number, number]
  shoulderCap: [number, number]
  frontShoulder: [number, number]
  frontWaist: [number, number]
  frontHip: [number, number]
  hipCap: [number, number]
}

function torsoAnchors(hip: Point, shoulder: Point, camera: Camera): TorsoAnchors {
  const hx = projectX(camera, hip.x)
  const hy = projectY(camera, hip.y)
  const qx = projectX(camera, shoulder.x)
  const qy = projectY(camera, shoulder.y)
  const dx = qx - hx
  const dy = qy - hy
  const length = Math.hypot(dx, dy) || 1
  const nx = -dy / length
  const ny = dx / length
  const at = (along: number, side: number): [number, number] => [
    hx + dx * along + nx * side,
    hy + dy * along + ny * side,
  ]

  return {
    backHip: at(0, 9),
    backWaist: at(0.46, 6.5),
    backShoulder: at(1, 13.5),
    shoulderCap: at(1.055, 3),
    frontShoulder: at(1, -9.5),
    frontWaist: at(0.46, -8),
    frontHip: at(0, -9),
    hipCap: at(-0.045, 0),
  }
}

const pair = ([x, y]: [number, number]): string => `${fixed(x)} ${fixed(y)}`

/** Torso silhouette path between hip and shoulder in screen space. */
export function torsoSilhouettePath(hip: Point, shoulder: Point, camera: Camera): string {
  const a = torsoAnchors(hip, shoulder, camera)
  return [
    `M ${pair(a.backHip)}`,
    `Q ${pair(a.backWaist)} ${pair(a.backShoulder)}`,
    `Q ${pair(a.shoulderCap)} ${pair(a.frontShoulder)}`,
    `Q ${pair(a.frontWaist)} ${pair(a.frontHip)}`,
    `Q ${pair(a.hipCap)} ${pair(a.backHip)}`,
    'Z',
  ].join(' ')
}

/** Subtle back highlight running from hip to shoulder. */
export function torsoHighlightPath(hip: Point, shoulder: Point, camera: Camera): string {
  const a = torsoAnchors(hip, shoulder, camera)
  return `M ${pair(a.backHip)} Q ${pair(a.backWaist)} ${pair(a.backShoulder)}`
}

function handAnchor(wrist: Point, elbow: Point, camera: Camera) {
  const wx = projectX(camera, wrist.x)
  const wy = projectY(camera, wrist.y)
  const ex = projectX(camera, elbow.x)
  const ey = projectY(camera, elbow.y)
  const dx = wx - ex
  const dy = wy - ey
  const length = Math.hypot(dx, dy) || 1
  const ux = dx / length
  const uy = dy / length
  const nx = -uy
  const ny = ux
  const at = (along: number, side: number): string =>
    `${fixed(wx + ux * along + nx * side)} ${fixed(wy + uy * along + ny * side)}`
  return { at }
}

/** Abstract gloved hand silhouette extending from wrist along the forearm. */
export function handSilhouettePath(wrist: Point, elbow: Point, camera: Camera): string {
  const { at } = handAnchor(wrist, elbow, camera)
  return [
    `M ${at(-5, 4)}`,
    `L ${at(8, 4.5)}`,
    `Q ${at(13, 4)} ${at(13, 0)}`,
    `Q ${at(13, -4)} ${at(8, -4.5)}`,
    `L ${at(1, -5)}`,
    `Q ${at(-1, -10)} ${at(-5, -8)}`,
    `L ${at(-6, -3)}`,
    `Q ${at(-7, 1)} ${at(-5, 4)}`,
    'Z',
  ].join(' ')
}

/** Small crease highlight inside the hand silhouette. */
export function handHighlightPath(wrist: Point, elbow: Point, camera: Camera): string {
  const { at } = handAnchor(wrist, elbow, camera)
  return `M ${at(-4, 4)} L ${at(-5, -4)}`
}

/** Cycling shoe silhouette wrapped around the foot/ankle and pedal. */
export function shoeSilhouettePath(ankle: Point, pedal: Point, camera: Camera): string {
  const ax = projectX(camera, ankle.x)
  const ay = projectY(camera, ankle.y)
  const px = projectX(camera, pedal.x)
  const py = projectY(camera, pedal.y)
  return [
    `M ${fixed(ax - 4)} ${fixed(ay - 6)}`,
    `Q ${fixed(ax - 12)} ${fixed(ay - 5)} ${fixed(px - 13)} ${fixed(py - 11)}`,
    `L ${fixed(px - 15)} ${fixed(py - 5)}`,
    `Q ${fixed(px - 8)} ${fixed(py - 3)} ${fixed(px + 3)} ${fixed(py - 4)}`,
    `L ${fixed(px + 34)} ${fixed(py - 4)}`,
    `Q ${fixed(px + 41)} ${fixed(py - 4)} ${fixed(px + 40)} ${fixed(py - 8)}`,
    `Q ${fixed(px + 28)} ${fixed(py - 13)} ${fixed(ax + 7)} ${fixed(ay - 2)}`,
    `L ${fixed(ax + 5)} ${fixed(ay - 7)}`,
    'Z',
  ].join(' ')
}

/** Sole highlight line along the shoe. */
export function shoeSolePath(pedal: Point, camera: Camera): string {
  const px = projectX(camera, pedal.x)
  const py = projectY(camera, pedal.y)
  return `M ${fixed(px - 10)} ${fixed(py - 3)} L ${fixed(px + 34)} ${fixed(py - 3)}`
}
