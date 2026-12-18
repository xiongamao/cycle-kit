export interface Point {
  x: number
  y: number
}

/** Pure mechanical frame dimensions (v2). Stack and Reach are derived outputs. */
export interface FrameConfig {
  /** Axle-to-crown length (mm) along the fork blade. */
  forkLen: number
  /** Fork offset / rake (mm), positive forward of the steering axis. */
  forkRake: number
  /** Head-tube length (mm) along the steering axis. */
  htLen: number
  /** Head-tube angle (degrees from horizontal). */
  hta: number
  /** Distance (mm) from the bottom bracket to the down-tube/head-tube junction. */
  downTubeLen: number
  /** Seat-tube length (mm) from the bottom bracket to the top of the seat tube. */
  seatTube: number
  /** Seat-tube angle (degrees from horizontal). */
  sta: number
  /** Chainstay length (mm) from the bottom bracket to the rear axle. */
  cs: number
  /** Bottom-bracket drop (mm) below the wheel-axle plane. */
  bbDrop: number
}

/** Backward-compatible alias for the mechanical frame configuration. */
export type MechanicalFrameConfig = FrameConfig

/** Legacy v1 editable frame configuration, kept for v1 -> v2 migration. */
export interface LegacyFrameConfig {
  stack: number
  reach: number
  hta: number
  sta: number
  seatTube: number
  cs: number
  bbDrop: number
  htLen: number
  forkRake: number
}

export interface SaddleConfig {
  saddleLen: number
  setback: number
}

/** Unified cockpit controls: total steering-axis rise above the head-tube top. */
export interface CockpitConfig {
  spacers: number
  stemLen: number
  stemAng: number
  barReach: number
  barDrop: number
}

/** Legacy v1 cockpit split into steerer exposure and spacer stack. */
export interface LegacyCockpitConfig {
  steerer: number
  spacers: number
  stemLen: number
  stemAng: number
  barReach: number
  barDrop: number
}

export interface DrivetrainConfig {
  crankLen: number
  crankAngle: number
}

export interface RiderConfig {
  torso: number
  torsoAng: number
  upperArm: number
  foreArm: number
  inseam: number
}

export interface BikeConfiguration {
  frame: FrameConfig
  saddle: SaddleConfig
  cockpit: CockpitConfig
  drivetrain: DrivetrainConfig
  rider: RiderConfig
}

export type ControlPath =
  | 'frame.downTubeLen'
  | 'frame.htLen'
  | 'frame.seatTube'
  | 'frame.forkLen'
  | 'frame.forkRake'
  | 'frame.hta'
  | 'frame.sta'
  | 'frame.cs'
  | 'frame.bbDrop'
  | 'saddle.saddleLen'
  | 'saddle.setback'
  | 'cockpit.spacers'
  | 'cockpit.stemLen'
  | 'cockpit.stemAng'
  | 'cockpit.barReach'
  | 'cockpit.barDrop'
  | 'drivetrain.crankLen'
  | 'drivetrain.crankAngle'
  | 'rider.torso'
  | 'rider.torsoAng'
  | 'rider.upperArm'
  | 'rider.foreArm'
  | 'rider.inseam'

export type ControlSectionId = 'frame' | 'setup' | 'rider'

export type ControlGroupKey =
  | 'core'
  | 'anglesFork'
  | 'rearTriangle'
  | 'saddlePos'
  | 'cockpitBar'
  | 'pedaling'
  | 'lowerBody'
  | 'torso'
  | 'arms'

export type ControlUnit = 'mm' | '°'

export interface ControlDescriptor {
  path: ControlPath
  groupKey: ControlGroupKey
  min: number
  max: number
  step: number
  unit: ControlUnit
  options?: readonly number[]
  hasNote?: boolean
}

export interface ControlSectionDescriptor {
  id: ControlSectionId
  number: string
  controls: readonly ControlDescriptor[]
}

export type PresetModelKey = 'madrid' | 'rc500'

export type FramePresetId =
  | 'madrid-470'
  | 'madrid-490'
  | 'madrid-510'
  | 'madrid-530'
  | 'rc500-m'

export interface FramePresetPatch {
  frame: Partial<FrameConfig>
  cockpit?: Partial<CockpitConfig>
}

export interface FramePreset {
  id: FramePresetId
  modelKey: PresetModelKey
  size: string
  patch: FramePresetPatch
}

export interface FrameClearance {
  /** True when the axial fork length from HB to the axle projection is positive. */
  axialForkValid: boolean
  /** True when the mechanical fork length can form a valid fork (forkLen > |forkRake|). */
  forkValid: boolean
  /** True when the head-tube base sits at or below the front axle plane (HB.y <= front.y). */
  crownBelowAxle: boolean
  /** Radial crown gap: implied A2C minus wheel radius; negative when the tire reaches the crown. */
  crownClearance: number
  crownOK: boolean
  /** True when the mechanical down-tube length can reach the head-tube junction. */
  downTubeValid: boolean
  downTubeClearance: number
  downTubeOK: boolean
  rearSeatTubeClearance: number
  rearSeatTubeOK: boolean
  rearTriangleValid: boolean
  frameOK: boolean
}

/** Named mechanical frame junctions in model space (BB at origin, x forward, y up). */
export interface FrameJunctions {
  /** Head-tube top centre. */
  T: Point
  /** Head-tube base / lower headset plane. */
  HB: Point
  /** Fork crown at the base of the steering axis. */
  forkCrown: Point
  /** Front axle. */
  front: Point
  /** Top-tube junction on the head tube. */
  topTubeHead: Point
  /** Top-tube junction on the seat tube. */
  topTubeSeat: Point
  /** Down-tube junction on the head tube. */
  downTubeHead: Point
  /** Down-tube junction at the bottom bracket. */
  downTubeBB: Point
  /** Top of the frame seat tube. */
  seatTop: Point
  /** Saddle-rail clamp at the top of the exposed seatpost. */
  seatPostClamp: Point
  /** Saddle rail datum, shifted from the clamp by setback. */
  saddleRailDatum: Point
  /** Seat-stay junction on the seat tube. */
  seatStaySeat: Point
  /** Rear axle. */
  rear: Point
  /** Chainstay junction at the bottom bracket. */
  chainStayBB: Point
  /** Chainstay junction at the rear dropout. */
  chainStayRear: Point
}

export interface FrameGeometry {
  R: number
  B: Point
  rear: Point
  front: Point
  T: Point
  HB: Point
  seatDir: Point
  seatTop: Point
  seatPostTop: Point
  saddle: Point
  hip: Point
  steerTop: Point
  stemBase: Point
  bar: Point
  hoods: Point
  drops: Point
  pedal: Point
  foot: Point
  groundY: number
  stemPitch: number
  wheelbase: number
  trail: number
  /** Vertical height of the head-tube top above the bottom bracket (mm). */
  stack: number
  /** Horizontal distance from the bottom bracket to the head-tube top (mm). */
  reach: number
  /** Horizontal distance from the head-tube top to the seat-tube axis at stack height (mm). */
  effectiveTopTube: number
  /** Straight-line centre-to-centre length of the top tube between its junctions (mm). */
  actualTopTube: number
  /** Direct center-to-center distance from BB to front axle (mm). */
  frontCenter: number
  junctions: FrameJunctions
  /** Distance along the steering axis from the head-tube base (HB) to the axle projection. */
  axialForkLength: number
  /** Implied straight-line axle-to-crown length assuming zero lower headset stack. */
  impliedA2C: number
  clearance: FrameClearance
}

export interface RiderKinematics {
  hip: Point
  shoulder: Point
  elbow: Point
  hand: Point
  handTarget: Point
  knee: Point
  foot: Point
  footTarget: Point
  head: Point
  footGap: number
  legStatus: 'ok' | 'too-far'
  armStatus: 'ok' | 'too-close' | 'too-far'
  dSH: number
  dLeg: number
  armOK: boolean
  legOK: boolean
  torsoAng: number
  kneeAng: number
  targetKneeAng: number | null
  elbowAng: number
}

export interface FitMetrics {
  wheelbase: number
  trail: number
  saddleToHood: number
  stemPitch: number
  torsoAngle: number
  kneeAngle: number
  armMargin: number
  armExtensionReserve: number
  fullCycleLegMargin: number
  fullCycleLegOK: boolean
  shoulderToHood: number
}

export interface FitSnapshot {
  frame: FrameGeometry
  rider: RiderKinematics
  metrics: FitMetrics
}

export interface ViewBox {
  width: number
  height: number
}

export interface Camera {
  scale: number
  originX: number
  originY: number
}

export interface FittingExportPayload {
  format: 'cycle-kit/fitting@2'
  configuration: BikeConfiguration
}
