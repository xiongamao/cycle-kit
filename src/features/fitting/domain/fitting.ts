// Pure fitting calculations. Coordinates are millimetres, with the BB at (0, 0),
// x pointing forwards and y pointing up. This module has no DOM dependencies.

import { clampParameter } from './configuration'
import type {
  BikeConfiguration,
  CockpitConfig,
  DrivetrainConfig,
  FitSnapshot,
  FrameConfig,
  FrameGeometry,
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

function calculateFrame(p: FittingParameters): FrameGeometry {
  const wheelRadius = 340
  const headAngle = rad(p.hta)
  const seatAngle = rad(p.sta)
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
  const seatTop = {
    x: seatDirection.x * p.seatTube,
    y: seatDirection.y * p.seatTube,
  }
  const seatPostTop = {
    x: seatDirection.x * (p.seatTube + p.saddleLen),
    y: seatDirection.y * (p.seatTube + p.saddleLen),
  }
  const saddle = { x: seatPostTop.x - p.setback, y: seatPostTop.y }
  const hip = { x: saddle.x - 6, y: saddle.y - 6 }

  const cockpitRise = p.steerer + p.spacers
  const steerTop = {
    x: headTop.x - cockpitRise * headDirection.x,
    y: headTop.y - cockpitRise * headDirection.y,
  }
  const stemBase = { ...steerTop }
  const stemPitch = 90 - p.hta + p.stemAng
  const stemAngle = rad(stemPitch)
  const bar = {
    x: stemBase.x + p.stemLen * Math.cos(stemAngle),
    y: stemBase.y + p.stemLen * Math.sin(stemAngle),
  }
  const hoods = { x: bar.x + p.barReach, y: bar.y + 8 }
  const drops = { x: bar.x + p.barReach * 0.92, y: bar.y - p.barDrop }

  const crankAngle = rad(p.crankAngle)
  const pedal = { x: p.crankLen * Math.cos(crankAngle), y: p.crankLen * Math.sin(crankAngle) }
  const foot = { x: pedal.x + 18, y: pedal.y + 26 }

  const axialForkLength = headTopToAxleAxis - p.htLen
  const axialForkValid = axialForkLength > 0
  const impliedA2C = Math.hypot(axialForkLength, p.forkRake)
  const crownBelowAxle = headBottom.y <= front.y
  const crownClearance = impliedA2C - wheelRadius
  const crownOK = axialForkValid && !crownBelowAxle && crownClearance >= 0
  const downTubeClearance =
    pointToSegmentDistance(front, { x: 0, y: 0 }, headBottom) - wheelRadius
  const downTubeOK = downTubeClearance >= 0
  const rearSeatTubeClearance = pointToSegmentDistance(rear, { x: 0, y: 0 }, seatTop) - wheelRadius
  const rearSeatTubeOK = rearSeatTubeClearance >= 0
  const rearTriangleValid = p.cs > Math.abs(p.bbDrop)
  const clearance = {
    axialForkValid,
    crownBelowAxle,
    crownClearance,
    crownOK,
    downTubeClearance,
    downTubeOK,
    rearSeatTubeClearance,
    rearSeatTubeOK,
    rearTriangleValid,
    frameOK: crownOK && downTubeOK && rearSeatTubeOK && rearTriangleValid,
  }

  return {
    R: wheelRadius,
    B: { x: 0, y: 0 },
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
