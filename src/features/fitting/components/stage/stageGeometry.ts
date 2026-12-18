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

/**
 * Physical model-space dimensions in millimetres. Every rendered stroke, tube
 * and silhouette is derived from these values times `camera.scale` so the
 * visual proportions stay physically consistent at every zoom level.
 */
export const PHYSICAL_DIMS = {
  // Wheel
  tireDepthMm: 16,
  rimDepthMm: 10,
  hubRadiusMm: 15,
  axleRadiusMm: 6,
  // Drivetrain
  chainringRadiusMm: 47,
  innerChainringRadiusMm: 32,
  chainringBoltRadiusMm: 18,
  cassetteRadiusMm: 22,
  pedalHalfLengthMm: 22,
  pedalHalfHeightMm: 7,
  // Frame tubes (start -> end, mm)
  chainstayStartMm: 24,
  chainstayEndMm: 18,
  seatstayStartMm: 20,
  seatstayEndMm: 16,
  seatTubeStartMm: 32,
  seatTubeEndMm: 24,
  downTubeStartMm: 30,
  downTubeEndMm: 38,
  topTubeStartMm: 22,
  topTubeEndMm: 26,
  headTubeStartMm: 36,
  headTubeEndMm: 36,
  forkBladeStartMm: 24,
  forkBladeEndMm: 16,
  steererStartMm: 16,
  steererEndMm: 16,
  stemStartMm: 20,
  stemEndMm: 18,
  crankStartMm: 16,
  crankEndMm: 12,
  crownRadius: 14,
  crownRadiusMm: 14,
  seatpostWidth: 6,
  seatpostWidthMm: 6,
  dropBarWidth: 8.5,
  dropBarWidthMm: 8.5,
  // Rider limbs (start -> end, mm)
  thighStartMm: 31,
  thighEndMm: 22,
  shinStartMm: 22,
  shinEndMm: 15,
  neckStartMm: 15,
  neckEndMm: 16,
  upperArmStartMm: 19,
  upperArmEndMm: 14,
  foreArmStartMm: 14,
  foreArmEndMm: 11,
  headRadius: 35,
  headRadiusMm: 35,
  // Saddle profile (mm, anchored at frame.saddle)
  saddleTailMm: -92,
  saddleNoseMm: 34,
  saddleThicknessMm: 14,
} as const

const fixed = (value: number): string => value.toFixed(1)

/** Reference scale used by the original pixel-authored silhouette proportions. */
const REFERENCE_SCALE = 0.48

function referenceScaled(value: number, camera: Camera): number {
  return (value * camera.scale) / REFERENCE_SCALE
}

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
 * `a` and `b` are model-space millimetre points projected exactly once with
 * `camera`; `widthAMm` / `widthBMm` are physical millimetre diameters scaled
 * by `camera.scale`. Degenerate zero-length tubes get a deterministic downward
 * normal so every coordinate stays finite.
 */
export function tubeGeometry(
  a: ModelPoint,
  b: ModelPoint,
  widthAMm: number,
  widthBMm: number,
  camera: Camera,
  highlightFactor = 0.2,
): TubeGeometry {
  const start = screenPoint(a, camera)
  const end = screenPoint(b, camera)
  const dx = end.x - start.x
  const dy = end.y - start.y
  const length = Math.hypot(dx, dy)
  let nx: number
  let ny: number
  if (length < 1e-6) {
    nx = 0
    ny = -1
  } else {
    nx = -dy / length
    ny = dx / length
  }
  const startWidth = widthAMm * camera.scale
  const endWidth = widthBMm * camera.scale

  const points = [
    [start.x + (nx * startWidth) / 2, start.y + (ny * startWidth) / 2],
    [end.x + (nx * endWidth) / 2, end.y + (ny * endWidth) / 2],
    [end.x - (nx * endWidth) / 2, end.y - (ny * endWidth) / 2],
    [start.x - (nx * startWidth) / 2, start.y - (ny * startWidth) / 2],
  ]
    .map(([x, y]) => `${x},${y}`)
    .join(' ')

  return {
    points,
    start,
    end,
    startRadius: startWidth / 2,
    endRadius: endWidth / 2,
    highlight: {
      x1: start.x + nx * startWidth * highlightFactor,
      y1: start.y + ny * startWidth * highlightFactor,
      x2: end.x + nx * endWidth * highlightFactor,
      y2: end.y + ny * endWidth * highlightFactor,
    },
  }
}

export interface DropBarPaths {
  topPath: string
  dropPath: string
  tailPath: string
  combinedPath: string
}

/** Shared drop-bar curve paths derived from model-mm offsets scaled by camera. */
export function dropBarPaths(
  bar: Point,
  hoods: Point,
  drops: Point,
  camera: Camera,
): DropBarPaths {
  const barP = screenPoint(bar, camera)
  const hoodsP = screenPoint(hoods, camera)
  const dropsP = screenPoint(drops, camera)
  const s = camera.scale
  const topInset = 25 * s // 12px at reference scale
  const c1 = {
    x: hoodsP.x + (26 / REFERENCE_SCALE) * s,
    y: hoodsP.y + (22 / REFERENCE_SCALE) * s,
  }
  const c2 = {
    x: dropsP.x + (30 / REFERENCE_SCALE) * s,
    y: dropsP.y - (24 / REFERENCE_SCALE) * s,
  }
  const tailEnd = {
    x: dropsP.x - (26 / REFERENCE_SCALE) * s,
    y: dropsP.y + (6 / REFERENCE_SCALE) * s,
  }
  const topStart = { x: barP.x, y: barP.y }
  const topCorner = { x: hoodsP.x - topInset, y: barP.y }
  const topPath = `M ${fixed(topStart.x)} ${fixed(topStart.y)} L ${fixed(topCorner.x)} ${fixed(topCorner.y)} Q ${fixed(hoodsP.x)} ${fixed(hoodsP.y)} ${fixed(hoodsP.x)} ${fixed(hoodsP.y)}`
  const dropPath = `M ${fixed(hoodsP.x)} ${fixed(hoodsP.y)} C ${fixed(c1.x)} ${fixed(c1.y)} ${fixed(c2.x)} ${fixed(c2.y)} ${fixed(dropsP.x)} ${fixed(dropsP.y)}`
  const tailPath = `M ${fixed(dropsP.x)} ${fixed(dropsP.y)} L ${fixed(tailEnd.x)} ${fixed(tailEnd.y)}`
  const combinedPath = `M ${fixed(topStart.x)} ${fixed(topStart.y)} L ${fixed(topCorner.x)} ${fixed(topCorner.y)} Q ${fixed(hoodsP.x)} ${fixed(hoodsP.y)} ${fixed(hoodsP.x)} ${fixed(hoodsP.y)} C ${fixed(c1.x)} ${fixed(c1.y)} ${fixed(c2.x)} ${fixed(c2.y)} ${fixed(dropsP.x)} ${fixed(dropsP.y)} L ${fixed(tailEnd.x)} ${fixed(tailEnd.y)}`
  return { topPath, dropPath, tailPath, combinedPath }
}

export interface SaddlePaths {
  outlinePath: string
  highlightPath: string
  railStart: ScreenPoint
  railEnd: ScreenPoint
}

/** Shared physical saddle profile paths anchored at `frame.saddle`. */
export function saddlePaths(saddle: Point, camera: Camera): SaddlePaths {
  const at = (dxMm: number, dyMm: number): ScreenPoint =>
    screenPoint({ x: saddle.x + dxMm, y: saddle.y + dyMm }, camera)
  const p0 = at(-92, 2)
  const c1 = at(-92, -5)
  const c2 = at(-78, -5)
  const c3 = at(10, -2)
  const c4 = at(34, 0)
  const c5 = at(34, 5)
  const c6 = at(0, 9)
  const h0 = at(-82, 1)
  const hc = at(-20, -3)
  const h1 = at(22, 1)
  const outlinePath = [
    `M ${pair([p0.x, p0.y])}`,
    `Q ${pair([c1.x, c1.y])} ${pair([c2.x, c2.y])}`,
    `L ${pair([c3.x, c3.y])}`,
    `Q ${pair([c4.x, c4.y])} ${pair([c5.x, c5.y])}`,
    `Q ${pair([c6.x, c6.y])} ${pair([p0.x, p0.y])}`,
    'Z',
  ].join(' ')
  const highlightPath = `M ${pair([h0.x, h0.y])} Q ${pair([hc.x, hc.y])} ${pair([h1.x, h1.y])}`
  const railStart = at(-72, -5)
  const railEnd = at(26, -5)
  return { outlinePath, highlightPath, railStart, railEnd }
}

export interface WheelSpec {
  outerR: number
  tireStroke: number
  tireCenterR: number
  rimStroke: number
  rimCenterR: number
  rimInnerR: number
  hubR: number
  axleR: number
}

/** Physically scaled wheel radii and strokes; tire outer edge equals `outerR`. */
export function wheelSpec(outerRadiusMm: number, camera: Camera): WheelSpec {
  const outerR = outerRadiusMm * camera.scale
  const tireStroke = PHYSICAL_DIMS.tireDepthMm * camera.scale
  const tireCenterR = Math.max(0.5, outerR - tireStroke / 2)
  const rimStroke = PHYSICAL_DIMS.rimDepthMm * camera.scale
  const rimCenterR = Math.max(0.5, outerR - tireStroke - rimStroke / 2)
  const rimInnerR = Math.max(0.5, outerR - tireStroke - rimStroke)
  const hubR = PHYSICAL_DIMS.hubRadiusMm * camera.scale
  const axleR = PHYSICAL_DIMS.axleRadiusMm * camera.scale
  return { outerR, tireStroke, tireCenterR, rimStroke, rimCenterR, rimInnerR, hubR, axleR }
}

export interface ChainTangents {
  upper: { a: Point; b: Point }
  lower: { a: Point; b: Point }
}

/**
 * Exact external common tangents between two model-space pitch circles.
 * Tangent points satisfy `n · (bb - rear) = rearRadiusMm - bbRadiusMm`, `|n| = 1`.
 */
export function externalChainTangents(
  rear: Point,
  rearRadiusMm: number,
  bb: Point,
  bbRadiusMm: number,
): ChainTangents {
  const dx = bb.x - rear.x
  const dy = bb.y - rear.y
  const distance = Math.hypot(dx, dy)
  if (distance === 0) {
    return { upper: { a: { ...rear }, b: { ...bb } }, lower: { a: { ...rear }, b: { ...bb } } }
  }
  const ux = dx / distance
  const uy = dy / distance
  const k = Math.max(-1, Math.min(1, (rearRadiusMm - bbRadiusMm) / distance))
  const h = Math.sqrt(Math.max(0, 1 - k * k))
  const px = -uy
  const py = ux
  const nUpper = { x: k * ux + h * px, y: k * uy + h * py }
  const nLower = { x: k * ux - h * px, y: k * uy - h * py }
  const upper = {
    a: { x: rear.x + rearRadiusMm * nUpper.x, y: rear.y + rearRadiusMm * nUpper.y },
    b: { x: bb.x + bbRadiusMm * nUpper.x, y: bb.y + bbRadiusMm * nUpper.y },
  }
  const lower = {
    a: { x: rear.x + rearRadiusMm * nLower.x, y: rear.y + rearRadiusMm * nLower.y },
    b: { x: bb.x + bbRadiusMm * nLower.x, y: bb.y + bbRadiusMm * nLower.y },
  }
  return { upper, lower }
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
  const at = (along: number, side: number): [number, number] => {
    const scaledSide = referenceScaled(side, camera)
    return [
      hx + dx * along + nx * scaledSide,
      hy + dy * along + ny * scaledSide,
    ]
  }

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
  const at = (along: number, side: number): string => {
    const alongPx = referenceScaled(along, camera)
    const sidePx = referenceScaled(side, camera)
    return `${fixed(wx + ux * alongPx + nx * sidePx)} ${fixed(wy + uy * alongPx + ny * sidePx)}`
  }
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
  const pedalX = projectX(camera, pedal.x)
  const pedalY = projectY(camera, pedal.y)
  const off = (value: number): number => referenceScaled(value, camera)
  return [
    `M ${fixed(ax - off(4))} ${fixed(ay - off(6))}`,
    `Q ${fixed(ax - off(12))} ${fixed(ay - off(5))} ${fixed(pedalX - off(13))} ${fixed(pedalY - off(11))}`,
    `L ${fixed(pedalX - off(15))} ${fixed(pedalY - off(5))}`,
    `Q ${fixed(pedalX - off(8))} ${fixed(pedalY - off(3))} ${fixed(pedalX + off(3))} ${fixed(pedalY - off(4))}`,
    `L ${fixed(pedalX + off(34))} ${fixed(pedalY - off(4))}`,
    `Q ${fixed(pedalX + off(41))} ${fixed(pedalY - off(4))} ${fixed(pedalX + off(40))} ${fixed(pedalY - off(8))}`,
    `Q ${fixed(pedalX + off(28))} ${fixed(pedalY - off(13))} ${fixed(ax + off(7))} ${fixed(ay - off(2))}`,
    `L ${fixed(ax + off(5))} ${fixed(ay - off(7))}`,
    'Z',
  ].join(' ')
}

/** Sole highlight line along the shoe. */
export function shoeSolePath(pedal: Point, camera: Camera): string {
  const pedalX = projectX(camera, pedal.x)
  const pedalY = projectY(camera, pedal.y)
  const off = (value: number): number => referenceScaled(value, camera)
  return `M ${fixed(pedalX - off(10))} ${fixed(pedalY - off(3))} L ${fixed(pedalX + off(34))} ${fixed(pedalY - off(3))}`
}
