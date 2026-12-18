// Pure fitting calculations. Coordinates are millimetres, with the BB at (0, 0),
// x pointing forwards and y pointing up. This module has no DOM dependencies.

import { clampParameter } from './configuration'
import type {
  BikeConfiguration,
  CockpitConfig,
  DrivetrainConfig,
  FitSnapshot,
  FrameClearance,
  FrameConfig,
  FrameGeometry,
  FrameJunctions,
  MechanicalFrameConfig,
  Point,
  RiderConfig,
  RiderKinematics,
  SaddleConfig,
} from './types'

type FittingParameters = FrameConfig &
  SaddleConfig &
  CockpitConfig &
  DrivetrainConfig &
  RiderConfig

const rad = (degrees: number): number => (degrees * Math.PI) / 180
const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value))

/** Nominal 700c road wheel radius (mm) used for geometry and tire clearance. */
export const WHEEL_RADIUS_MM = 340
/** Lower headset stack between the head-tube base and fork crown (integrated bearing). */
export const HEADSET_LOWER_MM = 0
/** Maximum offset from the head-tube top down to the top-tube junction. */
export const TOP_TUBE_HEAD_OFFSET_MM = 22
/** Maximum offset from the head-tube base up to the down-tube junction. */
export const DOWN_TUBE_HEAD_OFFSET_MM = 24

const GEOMETRY_EPSILON = 1e-6
const SAFE_DENOMINATOR_EPSILON = 1e-6
const FALLBACK_FORK_LEN_MM = 370.9
const FALLBACK_MECHANICAL_FRAME: MechanicalFrameConfig = {
  forkLen: 370.9,
  forkRake: 45,
  htLen: 120,
  hta: 72.5,
  downTubeLen: 600.6,
  seatTube: 521,
  sta: 74.5,
  cs: 405,
  bbDrop: 70,
}

const finiteOr = (value: number, fallback: number): number =>
  Number.isFinite(value) ? value : fallback

function safeDivide(numerator: number, denominator: number): number {
  if (
    !Number.isFinite(numerator) ||
    !Number.isFinite(denominator) ||
    Math.abs(denominator) <= SAFE_DENOMINATOR_EPSILON
  ) {
    return 0
  }
  const quotient = numerator / denominator
  return Number.isFinite(quotient) ? quotient : 0
}

function intersect(
  A: Point,
  B: Point,
  radiusA: number,
  radiusB: number,
  pick: (first: Point, second: Point) => Point,
): Point | null {
  const dx = B.x - A.x
  const dy = B.y - A.y
  const distance = Math.hypot(dx, dy)
  if (distance > radiusA + radiusB || distance < Math.abs(radiusA - radiusB) || distance === 0) {
    return null
  }

  const a = (radiusA ** 2 - radiusB ** 2 + distance ** 2) / (2 * distance)
  const h = Math.sqrt(Math.max(0, radiusA ** 2 - a ** 2))
  const baseX = A.x + (a * dx) / distance
  const baseY = A.y + (a * dy) / distance
  const perpendicularX = -dy / distance
  const perpendicularY = dx / distance
  const first = { x: baseX + h * perpendicularX, y: baseY + h * perpendicularY }
  const second = { x: baseX - h * perpendicularX, y: baseY - h * perpendicularY }
  return pick(first, second)
}

function angleAt(A: Point, B: Point, C: Point): number {
  const first = { x: A.x - B.x, y: A.y - B.y }
  const second = { x: C.x - B.x, y: C.y - B.y }
  const firstLength = Math.hypot(first.x, first.y)
  const secondLength = Math.hypot(second.x, second.y)
  if (firstLength === 0 || secondLength === 0) return 0
  const cosine = (first.x * second.x + first.y * second.y) / (firstLength * secondLength)
  return (Math.acos(clamp(cosine, -1, 1)) * 180) / Math.PI
}

/** Both bounds of the two-link triangle inequality, with tiny float tolerance. */
function isWithinLinkReach(distance: number, linkA: number, linkB: number): boolean {
  return (
    Math.abs(linkA - linkB) - 1e-6 <= distance && distance <= linkA + linkB + 1e-6
  )
}

const DOWNWARD: Point = { x: 0, y: -1 }

const DEGENERATE_LINK_EPSILON = 1e-9

function pointAlongWithFallback(
  from: Point,
  to: Point,
  distance: number,
  total: number,
  fallbackDirection: Point,
): Point {
  if (total <= DEGENERATE_LINK_EPSILON) {
    return {
      x: from.x + fallbackDirection.x * distance,
      y: from.y + fallbackDirection.y * distance,
    }
  }
  return {
    x: from.x + ((to.x - from.x) * distance) / total,
    y: from.y + ((to.y - from.y) * distance) / total,
  }
}

function circularDistance(a: number, b: number): number {
  return Math.abs((((a - b) % 360) + 540) % 360 - 180)
}

/** Shortest distance from `point` to the closed segment `a -> b`. */
export function pointToSegmentDistance(point: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lengthSquared = dx * dx + dy * dy
  if (lengthSquared === 0) return Math.hypot(point.x - a.x, point.y - a.y)
  const t = Math.max(
    0,
    Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared),
  )
  const projected = { x: a.x + t * dx, y: a.y + t * dy }
  return Math.hypot(point.x - projected.x, point.y - projected.y)
}

/**
 * Offsets of the top-tube and down-tube junction centres along the head tube.
 * Both offsets are capped at the physical junction values and shrink
 * proportionally on very short head tubes, always summing to less than `htLen`
 * for any positive length so the top-tube junction stays above the down-tube
 * junction.
 */
export function headTubeJunctionOffsets(htLen: number): {
  topOffset: number
  downOffset: number
} {
  const safeLength = Number.isFinite(htLen) ? Math.max(0, htLen) : 0
  return {
    topOffset: Math.min(TOP_TUBE_HEAD_OFFSET_MM, safeLength * 0.25),
    downOffset: Math.min(DOWN_TUBE_HEAD_OFFSET_MM, safeLength * 0.28),
  }
}

interface SeatAssembly {
  seatTop: Point
  seatPostTop: Point
  saddle: Point
  hip: Point
}

function solveSeatAssembly(
  seatDir: Point,
  seatTube: number,
  saddleConfig: SaddleConfig,
): SeatAssembly {
  const seatTop = {
    x: seatDir.x * seatTube,
    y: seatDir.y * seatTube,
  }
  const seatPostTop = {
    x: seatDir.x * (seatTube + saddleConfig.saddleLen),
    y: seatDir.y * (seatTube + saddleConfig.saddleLen),
  }
  const saddle = { x: seatPostTop.x - saddleConfig.setback, y: seatPostTop.y }
  const hip = { x: saddle.x - 6, y: saddle.y - 6 }
  return { seatTop, seatPostTop, saddle, hip }
}

interface CockpitAssembly {
  steerTop: Point
  stemBase: Point
  stemPitch: number
  bar: Point
  hoods: Point
  drops: Point
}

function solveCockpitAssembly(
  headTop: Point,
  headDirection: Point,
  hta: number,
  cockpit: CockpitConfig,
): CockpitAssembly {
  const cockpitRise = cockpit.steerer + cockpit.spacers
  const steerTop = {
    x: headTop.x - cockpitRise * headDirection.x,
    y: headTop.y - cockpitRise * headDirection.y,
  }
  const stemBase = { ...steerTop }
  const stemPitch = 90 - hta + cockpit.stemAng
  const stemAngle = rad(stemPitch)
  const bar = {
    x: stemBase.x + cockpit.stemLen * Math.cos(stemAngle),
    y: stemBase.y + cockpit.stemLen * Math.sin(stemAngle),
  }
  const hoods = { x: bar.x + cockpit.barReach, y: bar.y + 8 }
  const drops = { x: bar.x + cockpit.barReach * 0.92, y: bar.y - cockpit.barDrop }
  return { steerTop, stemBase, stemPitch, bar, hoods, drops }
}

interface DrivetrainAssembly {
  pedal: Point
  foot: Point
}

function solveDrivetrainAssembly(drivetrain: DrivetrainConfig): DrivetrainAssembly {
  const crankAngle = rad(drivetrain.crankAngle)
  const pedal = {
    x: drivetrain.crankLen * Math.cos(crankAngle),
    y: drivetrain.crankLen * Math.sin(crankAngle),
  }
  const foot = { x: pedal.x + 18, y: pedal.y + 26 }
  return { pedal, foot }
}

function calculateFrame(p: FittingParameters): FrameGeometry {
  const wheelRadius = WHEEL_RADIUS_MM
  const headAngle = rad(p.hta)
  const seatAngle = rad(p.sta)
  const bottomBracket: Point = { x: 0, y: 0 }
  const rear = {
    x: -Math.sqrt(Math.max(0, p.cs ** 2 - p.bbDrop ** 2)),
    y: p.bbDrop,
  }
  const headTop = { x: p.reach, y: p.stack }
  const headDirection = { x: Math.cos(headAngle), y: -Math.sin(headAngle) }
  const headBottom = {
    x: headTop.x + p.htLen * headDirection.x,
    y: headTop.y + p.htLen * headDirection.y,
  }
  const headTopToAxleAxis =
    (p.stack - p.bbDrop + p.forkRake * Math.cos(headAngle)) / Math.sin(headAngle)
  const front = {
    x: p.reach + headTopToAxleAxis * headDirection.x + p.forkRake * Math.sin(headAngle),
    y: p.bbDrop,
  }
  const groundY = p.bbDrop - wheelRadius
  const steeringDistanceToGround = (p.stack - groundY) / Math.sin(headAngle)
  const steeringXAtGround = p.reach + steeringDistanceToGround * headDirection.x
  const seatDirection = { x: -Math.cos(seatAngle), y: Math.sin(seatAngle) }
  const { seatTop, seatPostTop, saddle, hip } = solveSeatAssembly(
    seatDirection,
    p.seatTube,
    p,
  )
  const { steerTop, stemBase, stemPitch, bar, hoods, drops } = solveCockpitAssembly(
    headTop,
    headDirection,
    p.hta,
    p,
  )
  const { pedal, foot } = solveDrivetrainAssembly(p)

  const axialForkLength = headTopToAxleAxis - p.htLen
  const axialForkValid = axialForkLength > 0
  const impliedA2C = Math.hypot(axialForkLength, p.forkRake)
  const crownBelowAxle = headBottom.y <= front.y
  const crownClearance = impliedA2C - wheelRadius
  const crownOK = axialForkValid && !crownBelowAxle && crownClearance >= 0
  const downTubeClearance =
    pointToSegmentDistance(front, bottomBracket, headBottom) - wheelRadius
  const downTubeOK = downTubeClearance >= 0
  const rearSeatTubeClearance =
    pointToSegmentDistance(rear, bottomBracket, seatTop) - wheelRadius
  const rearSeatTubeOK = rearSeatTubeClearance >= 0
  const rearTriangleValid = p.cs > Math.abs(p.bbDrop)

  const { topOffset, downOffset } = headTubeJunctionOffsets(p.htLen)
  const topTubeHead: Point = {
    x: headTop.x + topOffset * headDirection.x,
    y: headTop.y + topOffset * headDirection.y,
  }
  const downTubeHead: Point = {
    x: headBottom.x - downOffset * headDirection.x,
    y: headBottom.y - downOffset * headDirection.y,
  }
  const junctions: FrameJunctions = {
    T: headTop,
    HB: headBottom,
    forkCrown: headBottom,
    front,
    topTubeHead,
    topTubeSeat: seatTop,
    downTubeHead,
    downTubeBB: bottomBracket,
    seatTop,
    seatPostClamp: seatPostTop,
    saddleRailDatum: saddle,
    seatStaySeat: seatTop,
    rear,
    chainStayBB: bottomBracket,
    chainStayRear: rear,
  }
  const forkValid =
    axialForkValid && impliedA2C > Math.abs(p.forkRake) + GEOMETRY_EPSILON
  const impliedDownTubeLength = Math.hypot(downTubeHead.x, downTubeHead.y)
  const downTubeValid =
    Number.isFinite(impliedDownTubeLength) &&
    downTubeHead.x > 0 &&
    impliedDownTubeLength > Math.abs(downTubeHead.y) + GEOMETRY_EPSILON

  const clearance: FrameClearance = {
    axialForkValid,
    forkValid,
    crownBelowAxle,
    crownClearance,
    crownOK,
    downTubeValid,
    downTubeClearance,
    downTubeOK,
    rearSeatTubeClearance,
    rearSeatTubeOK,
    rearTriangleValid,
    frameOK: crownOK && downTubeOK && rearSeatTubeOK && rearTriangleValid,
  }

  return {
    R: wheelRadius,
    B: bottomBracket,
    rear,
    front,
    T: headTop,
    HB: headBottom,
    seatDir: seatDirection,
    seatTop,
    seatPostTop,
    saddle,
    hip,
    steerTop,
    stemBase,
    bar,
    hoods,
    drops,
    pedal,
    foot,
    groundY,
    stemPitch,
    wheelbase: front.x - rear.x,
    trail: steeringXAtGround - front.x,
    stack: headTop.y,
    reach: headTop.x,
    effectiveTopTube: headTop.x + headTop.y / Math.tan(seatAngle),
    actualTopTube: Math.hypot(
      topTubeHead.x - seatTop.x,
      topTubeHead.y - seatTop.y,
    ),
    frontCenter: Math.hypot(front.x, front.y),
    junctions,
    axialForkLength,
    impliedA2C,
    clearance,
  }
}

export interface LegacyFrameConversion {
  config: MechanicalFrameConfig
  /** True when the legacy stack/reach/htLen imply a positive, valid mechanical fork. */
  forkBackSolveValid: boolean
  /** True when the legacy down-tube head junction back-solves to a valid down tube. */
  downTubeBackSolveValid: boolean
}

/**
 * Back-solve the mechanical frame dimensions from legacy Stack/Reach inputs.
 * Invalid or non-finite legacy inputs are flagged through the boolean results
 * while the returned config always contains nine finite numbers: affected
 * fields fall back to safe defaults so downstream rendering never sees NaN.
 */
export function tryLegacyFrameToMechanical(legacy: FrameConfig): LegacyFrameConversion {
  const inputsFinite =
    Number.isFinite(legacy.stack) &&
    Number.isFinite(legacy.reach) &&
    Number.isFinite(legacy.hta) &&
    Number.isFinite(legacy.htLen) &&
    Number.isFinite(legacy.forkRake) &&
    Number.isFinite(legacy.bbDrop) &&
    Number.isFinite(legacy.seatTube) &&
    Number.isFinite(legacy.sta) &&
    Number.isFinite(legacy.cs)
  const finiteHta = finiteOr(legacy.hta, FALLBACK_MECHANICAL_FRAME.hta)
  const theta = rad(finiteHta)
  const sinTheta = Math.sin(theta)
  const cosTheta = Math.cos(theta)
  const angleValid = Number.isFinite(sinTheta) && Math.abs(sinTheta) > GEOMETRY_EPSILON
  const canBackSolve = inputsFinite && angleValid
  const safeForkRake = finiteOr(legacy.forkRake, FALLBACK_MECHANICAL_FRAME.forkRake)

  let forkBackSolveValid = false
  let forkLen = Math.max(Math.abs(safeForkRake) + 1, FALLBACK_FORK_LEN_MM)
  let downTubeBackSolveValid = false
  let downTubeLen = FALLBACK_MECHANICAL_FRAME.downTubeLen

  if (canBackSolve) {
    const u: Point = { x: cosTheta, y: -sinTheta }
    const headTopToAxleAxis =
      (legacy.stack - legacy.bbDrop + legacy.forkRake * cosTheta) / sinTheta
    const axialFork = headTopToAxleAxis - legacy.htLen - HEADSET_LOWER_MM
    const backSolvedForkLength = Math.hypot(axialFork, legacy.forkRake)
    if (
      Number.isFinite(axialFork) &&
      axialFork > 0 &&
      Number.isFinite(backSolvedForkLength) &&
      backSolvedForkLength > Math.abs(legacy.forkRake) + GEOMETRY_EPSILON
    ) {
      forkBackSolveValid = true
      forkLen = backSolvedForkLength
    }

    const headBottom: Point = {
      x: legacy.reach + legacy.htLen * u.x,
      y: legacy.stack + legacy.htLen * u.y,
    }
    const { downOffset } = headTubeJunctionOffsets(legacy.htLen)
    const downTubeHead: Point = {
      x: headBottom.x - downOffset * u.x,
      y: headBottom.y - downOffset * u.y,
    }
    const candidateDownTubeLen = Math.hypot(downTubeHead.x, downTubeHead.y)
    if (
      Number.isFinite(candidateDownTubeLen) &&
      Number.isFinite(downTubeHead.x) &&
      Number.isFinite(downTubeHead.y) &&
      downTubeHead.x > 0 &&
      candidateDownTubeLen > Math.abs(downTubeHead.y) + GEOMETRY_EPSILON
    ) {
      downTubeBackSolveValid = true
      downTubeLen = candidateDownTubeLen
    }
  }

  return {
    config: {
      forkLen: finiteOr(forkLen, FALLBACK_MECHANICAL_FRAME.forkLen),
      forkRake: safeForkRake,
      htLen: finiteOr(legacy.htLen, FALLBACK_MECHANICAL_FRAME.htLen),
      hta: angleValid ? finiteHta : FALLBACK_MECHANICAL_FRAME.hta,
      downTubeLen: finiteOr(downTubeLen, FALLBACK_MECHANICAL_FRAME.downTubeLen),
      seatTube: finiteOr(legacy.seatTube, FALLBACK_MECHANICAL_FRAME.seatTube),
      sta: finiteOr(legacy.sta, FALLBACK_MECHANICAL_FRAME.sta),
      cs: finiteOr(legacy.cs, FALLBACK_MECHANICAL_FRAME.cs),
      bbDrop: finiteOr(legacy.bbDrop, FALLBACK_MECHANICAL_FRAME.bbDrop),
    },
    forkBackSolveValid,
    downTubeBackSolveValid,
  }
}

/** Convert a legacy Stack/Reach frame into mechanical dimensions (finite output). */
export function legacyFrameToMechanical(legacy: FrameConfig): MechanicalFrameConfig {
  return tryLegacyFrameToMechanical(legacy).config
}

/**
 * Solve the full frame geometry from the nine physical mechanical dimensions.
 * Everything is built bottom-up from the bottom bracket, fork and head tube, so
 * Stack, Reach, effective/actual top tube, front centre, wheelbase and trail are
 * pure derived outputs rather than editable inputs.
 */
export function solveMechanicalFrame(
  frame: MechanicalFrameConfig,
  assembly: SaddleConfig & CockpitConfig & DrivetrainConfig,
): FrameGeometry {
  const theta = rad(frame.hta)
  const alpha = rad(frame.sta)
  const sinTheta = Math.sin(theta)
  const cosTheta = Math.cos(theta)
  const u: Point = { x: cosTheta, y: -sinTheta }
  const v: Point = { x: sinTheta, y: cosTheta }
  const bottomBracket: Point = { x: 0, y: 0 }

  const forkValid =
    Number.isFinite(frame.forkLen) &&
    frame.forkLen > Math.abs(frame.forkRake) + GEOMETRY_EPSILON
  const axialForkLength = forkValid
    ? Math.sqrt(frame.forkLen ** 2 - frame.forkRake ** 2)
    : 0
  const forkCrownY = frame.bbDrop + axialForkLength * sinTheta - frame.forkRake * cosTheta
  const hbY = forkCrownY + HEADSET_LOWER_MM * sinTheta
  const headTopY = hbY + frame.htLen * sinTheta
  const { topOffset, downOffset } = headTubeJunctionOffsets(frame.htLen)
  const downTubeHeadY = hbY + downOffset * sinTheta
  const downTubeValid =
    Number.isFinite(frame.downTubeLen) &&
    frame.downTubeLen > Math.abs(downTubeHeadY) + GEOMETRY_EPSILON
  const downTubeHeadX = downTubeValid
    ? Math.sqrt(frame.downTubeLen ** 2 - downTubeHeadY ** 2)
    : 0
  const downTubeHead: Point = { x: downTubeHeadX, y: downTubeHeadY }
  const HB: Point = { x: downTubeHead.x + downOffset * u.x, y: hbY }
  const forkCrown: Point = { x: HB.x + HEADSET_LOWER_MM * u.x, y: forkCrownY }
  const T: Point = { x: HB.x - frame.htLen * u.x, y: headTopY }
  const topTubeHead: Point = {
    x: T.x + topOffset * u.x,
    y: T.y + topOffset * u.y,
  }
  const front: Point = {
    x: forkCrown.x + axialForkLength * u.x + frame.forkRake * v.x,
    y: frame.bbDrop,
  }
  const rearTriangleValid = frame.cs > Math.abs(frame.bbDrop)
  const rear: Point = {
    x: -Math.sqrt(Math.max(0, frame.cs ** 2 - frame.bbDrop ** 2)),
    y: frame.bbDrop,
  }
  const seatDir: Point = { x: -Math.cos(alpha), y: Math.sin(alpha) }
  const { seatTop, seatPostTop, saddle, hip } = solveSeatAssembly(
    seatDir,
    frame.seatTube,
    assembly,
  )
  const { steerTop, stemBase, stemPitch, bar, hoods, drops } = solveCockpitAssembly(
    T,
    u,
    frame.hta,
    assembly,
  )
  const { pedal, foot } = solveDrivetrainAssembly(assembly)

  const stack = T.y
  const reach = T.x
  const effectiveTopTube = reach + safeDivide(stack, Math.tan(alpha))
  const topTubeSeat = seatTop
  const seatStaySeat = seatTop
  const seatPostClamp = seatPostTop
  const saddleRailDatum = saddle
  const actualTopTube = Math.hypot(
    topTubeHead.x - topTubeSeat.x,
    topTubeHead.y - topTubeSeat.y,
  )
  /** Direct center-to-center distance from BB to front axle (mm). */
  const frontCenter = Math.hypot(front.x, front.y)
  const wheelbase = front.x - rear.x
  const trail = safeDivide(WHEEL_RADIUS_MM * cosTheta - frame.forkRake, sinTheta)

  const junctions: FrameJunctions = {
    T,
    HB,
    forkCrown,
    front,
    topTubeHead,
    topTubeSeat,
    downTubeHead,
    downTubeBB: bottomBracket,
    seatTop,
    seatPostClamp,
    saddleRailDatum,
    seatStaySeat,
    rear,
    chainStayBB: bottomBracket,
    chainStayRear: rear,
  }

  const impliedA2C = Math.hypot(front.x - forkCrown.x, front.y - forkCrown.y)
  const crownBelowAxle = forkCrown.y <= front.y
  const crownClearance = impliedA2C - WHEEL_RADIUS_MM
  const axialForkValid = forkValid && axialForkLength > 0
  const crownOK = axialForkValid && !crownBelowAxle && crownClearance >= 0
  const downTubeClearance =
    pointToSegmentDistance(front, bottomBracket, downTubeHead) - WHEEL_RADIUS_MM
  const downTubeOK = downTubeValid && downTubeClearance >= 0
  const rearSeatTubeClearance =
    pointToSegmentDistance(rear, bottomBracket, seatTop) - WHEEL_RADIUS_MM
  const rearSeatTubeOK = rearSeatTubeClearance >= 0
  const clearance: FrameClearance = {
    axialForkValid,
    forkValid,
    crownBelowAxle,
    crownClearance,
    crownOK,
    downTubeValid,
    downTubeClearance,
    downTubeOK,
    rearSeatTubeClearance,
    rearSeatTubeOK,
    rearTriangleValid,
    frameOK: crownOK && downTubeOK && rearSeatTubeOK && rearTriangleValid,
  }

  return {
    R: WHEEL_RADIUS_MM,
    B: bottomBracket,
    rear,
    front,
    T,
    HB,
    seatDir,
    seatTop,
    seatPostTop,
    saddle,
    hip,
    steerTop,
    stemBase,
    bar,
    hoods,
    drops,
    pedal,
    foot,
    groundY: frame.bbDrop - WHEEL_RADIUS_MM,
    stemPitch,
    wheelbase,
    trail,
    stack,
    reach,
    effectiveTopTube,
    actualTopTube,
    frontCenter,
    junctions,
    axialForkLength,
    impliedA2C,
    clearance,
  }
}

function calculateRider(frame: FrameGeometry, p: FittingParameters): RiderKinematics {
  const hip = frame.hip
  const handTarget = frame.hoods
  const footTarget = frame.foot
  const torsoAngle = rad(p.torsoAng)
  const shoulder = {
    x: hip.x + p.torso * Math.cos(torsoAngle),
    y: hip.y + p.torso * Math.sin(torsoAngle),
  }
  const head = { x: shoulder.x + 34, y: shoulder.y + 150 }

  const shoulderToHand = Math.hypot(handTarget.x - shoulder.x, handTarget.y - shoulder.y)
  const armLength = p.upperArm + p.foreArm
  const minArmReach = Math.abs(p.upperArm - p.foreArm)
  const armOK = isWithinLinkReach(shoulderToHand, p.upperArm, p.foreArm)
  const armTooClose = shoulderToHand < minArmReach - 1e-6
  const armStatus: RiderKinematics['armStatus'] = armOK
    ? 'ok'
    : armTooClose
      ? 'too-close'
      : 'too-far'
  // When the hoods sit inside the inner reach radius, fold the arm to its
  // minimum reach: place the hand on the ray at |upperArm - forearm| and keep
  // the elbow on the same line so both link lengths stay exact.
  const fallbackElbowDistance = armTooClose
    ? (p.upperArm >= p.foreArm ? p.upperArm : -p.upperArm)
    : p.upperArm
  const fallbackHandDistance = armTooClose ? minArmReach : armLength
  const relaxedElbow = pointAlongWithFallback(
    shoulder,
    handTarget,
    fallbackElbowDistance,
    shoulderToHand,
    DOWNWARD,
  )
  const relaxedHand = pointAlongWithFallback(
    shoulder,
    handTarget,
    fallbackHandDistance,
    shoulderToHand,
    DOWNWARD,
  )
  const elbow = armOK
    ? ((shoulderToHand > DEGENERATE_LINK_EPSILON
        ? intersect(shoulder, handTarget, p.upperArm, p.foreArm, (_first, second) => second)
        : null) ?? relaxedElbow)
    : relaxedElbow
  const hand = armOK ? handTarget : relaxedHand

  const thigh = p.inseam * 0.5
  const shin = p.inseam * 0.5
  const maxLeg = thigh + shin
  const hipToFoot = Math.hypot(footTarget.x - hip.x, footTarget.y - hip.y)
  const legOK = isWithinLinkReach(hipToFoot, thigh, shin)
  const legStatus: RiderKinematics['legStatus'] = legOK ? 'ok' : 'too-far'
  const footGap = legOK ? 0 : Math.max(0, hipToFoot - maxLeg)
  const relaxedKnee = pointAlongWithFallback(hip, footTarget, thigh, hipToFoot, DOWNWARD)
  const attainableFoot = legOK
    ? footTarget
    : pointAlongWithFallback(hip, footTarget, maxLeg, hipToFoot, DOWNWARD)
  const knee = legOK
    ? ((hipToFoot > DEGENERATE_LINK_EPSILON
        ? intersect(hip, footTarget, thigh, shin, (first) => first)
        : null) ?? relaxedKnee)
    : relaxedKnee
  const kneeAng = angleAt(hip, knee, attainableFoot)

  return {
    hip,
    shoulder,
    elbow,
    hand,
    handTarget,
    knee,
    foot: attainableFoot,
    footTarget,
    head,
    footGap,
    legStatus,
    armStatus,
    dSH: shoulderToHand,
    dLeg: hipToFoot,
    armOK,
    legOK,
    torsoAng: p.torsoAng,
    kneeAng,
    targetKneeAng: legOK ? kneeAng : null,
    elbowAng: angleAt(shoulder, elbow, hand),
  }
}

/**
 * Calculate the complete fitting snapshot from one configuration.
 * Configuration groups: frame, saddle, cockpit, drivetrain and rider.
 * The returned points can be rendered by SVG, Canvas or another adapter.
 */
export function calculateFit(configuration: BikeConfiguration): FitSnapshot {
  const p: FittingParameters = {
    ...configuration.frame,
    ...configuration.saddle,
    ...configuration.cockpit,
    ...configuration.drivetrain,
    ...configuration.rider,
  }
  const frame = calculateFrame(p)
  const rider = calculateRider(frame, p)

  const armLength = p.upperArm + p.foreArm
  const minArmReach = Math.abs(p.upperArm - p.foreArm)
  const armExtensionReserve = armLength - rider.dSH
  const armReachMargin = Math.min(rider.dSH - minArmReach, armExtensionReserve)
  const maxLegTargetDistance = Math.hypot(frame.hip.x - 18, frame.hip.y - 26) + p.crankLen
  const fullCycleLegMargin = p.inseam - maxLegTargetDistance
  const fullCycleLegOK = fullCycleLegMargin >= -1e-6

  return {
    frame,
    rider,
    metrics: {
      wheelbase: frame.wheelbase,
      trail: frame.trail,
      saddleToHood: frame.saddle.y - frame.hoods.y,
      stemPitch: frame.stemPitch,
      torsoAngle: rider.torsoAng,
      kneeAngle: rider.kneeAng,
      armMargin: armReachMargin,
      armExtensionReserve,
      fullCycleLegMargin,
      fullCycleLegOK,
      shoulderToHood: rider.dSH,
    },
  }
}

/** Inverse of the saddle assembly calculation, clamped to saddle control limits. */
export function saddlePlacementFromPoint(
  configuration: BikeConfiguration,
  point: Point,
): { saddleLen: number; setback: number } {
  const seatAngle = rad(configuration.frame.sta)
  const rawSaddleLen = point.y / Math.sin(seatAngle) - configuration.frame.seatTube
  const saddleLen = clampParameter('saddle.saddleLen', rawSaddleLen)
  const rawSetback = -(configuration.frame.seatTube + saddleLen) * Math.cos(seatAngle) - point.x
  const setback = clampParameter('saddle.setback', rawSetback)
  return { saddleLen, setback }
}

const TORSO_MIN_ANGLE = 25
const TORSO_MAX_ANGLE = 70
const INVERSE_DEAD_ZONE = 10

/** Project a point around the hip onto the [25°, 70°] torso arc by shortest angle. */
export function torsoAngleFromPoint(hip: Point, point: Point, fallbackAngle?: number): number {
  const distance = Math.hypot(point.x - hip.x, point.y - hip.y)
  if (distance < INVERSE_DEAD_ZONE && fallbackAngle !== undefined) return fallbackAngle
  const rawAngle = (Math.atan2(point.y - hip.y, point.x - hip.x) * 180) / Math.PI
  const wrapped = rawAngle <= -180 ? 180 : rawAngle
  if (wrapped >= TORSO_MIN_ANGLE && wrapped <= TORSO_MAX_ANGLE) return wrapped
  return circularDistance(wrapped, TORSO_MIN_ANGLE) <= circularDistance(wrapped, TORSO_MAX_ANGLE)
    ? TORSO_MIN_ANGLE
    : TORSO_MAX_ANGLE
}

/** Return the crank angle in degrees, normalised to 5° steps and canonicalised to 0..355. */
export function crankAngleFromPoint(point: Point, fallbackAngle?: number): number {
  if (Math.hypot(point.x, point.y) < INVERSE_DEAD_ZONE && fallbackAngle !== undefined) {
    return fallbackAngle
  }
  const angle = (Math.atan2(point.y, point.x) * 180) / Math.PI
  const normalized = ((angle % 360) + 360) % 360
  return (Math.round(normalized / 5) * 5) % 360
}

/**
 * Neck attachment point in model space, placed at 82% along shoulder → head.
 * The remaining 18% (~27.7 mm) keeps the neck inside the head perimeter at
 * every rendered scale without crossing past the head centre.
 */
export function neckEndPoint(shoulder: Point, head: Point): Point {
  return {
    x: shoulder.x + (head.x - shoulder.x) * 0.82,
    y: shoulder.y + (head.y - shoulder.y) * 0.82,
  }
}
