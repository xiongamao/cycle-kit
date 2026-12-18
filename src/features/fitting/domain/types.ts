export interface Point {
  x: number
  y: number
}

export interface FrameConfig {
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

export interface CockpitConfig {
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
  | 'frame.stack'
  | 'frame.reach'
  | 'frame.hta'
  | 'frame.sta'
  | 'frame.seatTube'
  | 'frame.cs'
  | 'frame.bbDrop'
  | 'frame.htLen'
  | 'frame.forkRake'
  | 'saddle.saddleLen'
  | 'saddle.setback'
  | 'cockpit.steerer'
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
  /** True when the head-tube base sits at or below the front axle plane (HB.y <= front.y). */
  crownBelowAxle: boolean
  /** Radial crown gap: implied A2C minus wheel radius; negative when the tire reaches the crown. */
  crownClearance: number
  crownOK: boolean
  downTubeClearance: number
  downTubeOK: boolean
  rearSeatTubeClearance: number
  rearSeatTubeOK: boolean
  rearTriangleValid: boolean
  frameOK: boolean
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
  format: 'cycle-kit/fitting@1'
  configuration: BikeConfiguration
}
