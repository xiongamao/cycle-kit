export type RimStandardId =
  | '700c'
  | '650b'
  | '26in'
  | '20-451'
  | '20-406'
  | '16-349'
  | '16-305'

export interface RimStandardDefinition {
  id: RimStandardId
  bsdMm: number
  defaultTireMm: number
  commonTiresMm: readonly number[]
}

export interface WheelConfig {
  rimId: RimStandardId
  tireWidthMm: number
  customCircumferenceMm: number | null
}

export interface WheelMetrics {
  rimId: RimStandardId
  tireWidthMm: number
  bsdMm: number
  outerDiameterMm: number
  circumferenceMm: number
  etrtoLabel: string
  isCustomCircumference: boolean
}

export interface ReferenceWheelPreset {
  id: string
  wheel: WheelConfig
}

export type DrivetrainMode = '1x' | '2x' | '3x'

export type SpeedUnit = 'kmh' | 'mph'

export type ClimbingEffortMode = 'wPerKg' | 'flatSpeed' | 'watts'

export type ClimbingSurfaceId = 'asphalt' | 'rough' | 'gravel'

export type ClimbingFitnessPresetId = 'casual' | 'regular' | 'trained' | 'strong'

export type ClimbingGradeScenarioId = 'overpass' | 'mountainPass' | 'steepRamp' | 'wall'

export type ClimbingZone = 'comfortable' | 'steady' | 'standing' | 'grinding' | 'spinningOut'

export interface ClimbingConfig {
  gradientPct: number
  effortMode: ClimbingEffortMode
  riderWPerKg: number
  flatCruiseKmh: number
  customPowerW: number
  targetCadenceRpm: number
  riderWeightKg: number
  bikeWeightKg: number
  surface: ClimbingSurfaceId
  crankLengthMm: number
}

export interface ClimbingFitnessPreset {
  id: ClimbingFitnessPresetId
  riderWPerKg: number
}

export interface ClimbingGradeScenario {
  id: ClimbingGradeScenarioId
  gradientPct: number
}

export interface ClimbingGearEvaluation {
  gear: GearEntry
  requiredCadenceRpm: number
  zone: ClimbingZone
  crankTorqueNm: number
  pedalForceKgf: number
  maxComfortableGradientPct: number
  maxStandingGradientPct: number
}

export interface ClimbingRecommendation {
  requiredDevelopmentM: number
  requiredRatio: number
  requiredEquivalentRatio: number
  minCogForSmallestRing: number
  exceedsCassetteBounds: boolean
  maxRingForLargestCog: number
  belowChainringBounds: boolean
  gapPct: number
  isComfortable: boolean
}

export interface ClimbingGradeRow {
  gradientPct: number
  speedKmh: number
  speedMph: number
  vamMh: number
  balanceWarning: boolean
  bestGear: ClimbingGearEvaluation
  easiestGear: ClimbingGearEvaluation
  requiredRatio: number
  minCogForSmallestRing: number
  exceedsCassetteBounds: boolean
  isComfortable: boolean
  atEasiestGear: boolean
}

export interface ClimbingRelativeComparison {
  currentEasiest: GearEntry
  baselineEasiest: GearEntry
  cadenceGainPct: number
  pedalForceDeltaPct: number
  equivalentGradientPct: number
}

export interface ClimbingCurvePoint {
  gradientPct: number
  cadenceRpm: number
  speedKmh: number
}

export interface ClimbingResult {
  config: ClimbingConfig
  effectivePowerW: number
  totalMassKg: number
  crr: number
  speedKmh: number
  speedMph: number
  vamMh: number
  balanceWarning: boolean
  gears: ClimbingGearEvaluation[]
  byGearId: Record<string, ClimbingGearEvaluation>
  easiestGear: ClimbingGearEvaluation
  bestGear: ClimbingGearEvaluation
  recommendation: ClimbingRecommendation
  gradeTable: ClimbingGradeRow[]
}

export type CassettePresetId =
  | '11-28-7s'
  | '11-28-8s'
  | '11-32-8s'
  | '11-34-8s'
  | '11-28-9s'
  | '11-32-9s'
  | '11-34-9s'
  | '11-36-9s'
  | '11-25-10s'
  | '11-28-10s'
  | '11-32-10s'
  | '11-34-10s'
  | '11-36-10s'
  | '11-42-10s'
  | '11-25-11s'
  | '11-28-11s'
  | '11-30-11s'
  | '11-32-11s'
  | '11-34-11s'
  | '11-36-11s'
  | '11-42-11s'
  | '10-28-12s'
  | '11-30-12s'
  | '11-32-12s'
  | '10-33-12s'
  | '11-34-12s'
  | '10-36-12s'
  | '11-36-12s'
  | '10-44-12s'
  | '10-45-12s'
  | '10-51-12s'
  | '10-52-12s'
  | '10-46-13s'
  | '10-50-13s'
  | '10-52-13s'
  | '11-50-13s'
  | '10-52-14s'

export interface CassettePreset {
  id: CassettePresetId
  cogs: readonly number[]
}

export type BikePresetId =
  | 'road-compact-2x'
  | 'road-race-2x'
  | 'road-1x-13s'
  | 'aero-1x-14s'
  | 'gravel-1x'
  | 'gravel-subcompact-2x'
  | 'mtb-1x-eagle'
  | 'touring-3x'
  | 'folding-406-1x'
  | 'folding-451-2x'
  | 'brompton-349-1x'

export interface BikeGearingPreset {
  id: BikePresetId
  drivetrainMode: DrivetrainMode
  chainrings: readonly number[]
  cogs: readonly number[]
  wheel: WheelConfig
}

export interface GearingConfiguration {
  drivetrainMode: DrivetrainMode
  chainrings: number[]
  cogs: number[]
  wheel: WheelConfig
  referenceWheel: WheelConfig
  cadenceRpm: number
  cadenceMinRpm: number
  cadenceMaxRpm: number
  compareCadencesRpm: number[]
  speedUnit: SpeedUnit
  dimCrossChain: boolean
  climbing: ClimbingConfig
}

export interface GearEntry {
  id: string
  ringIndex: number
  ringTeeth: number
  cogIndex: number
  cogTeeth: number
  ratio: number
  developmentM: number
  gearInches: number
  equivalentRatio: number
  speedKmh: number
  speedMph: number
  speedMinKmh: number
  speedMaxKmh: number
  speedMinMph: number
  speedMaxMph: number
  stepPctToNextHarder: number | null
  stepPctToNextEasier: number | null
  crossChain: boolean
}

export interface GearingTrack {
  ringIndex: number
  ringTeeth: number
  gears: GearEntry[]
}

export interface GearingSummary {
  totalGears: number
  usableGearCount: number
  effectiveGearCount: number
  minRatio: number
  maxRatio: number
  rangePct: number
  minDevelopmentM: number
  maxDevelopmentM: number
  minGearInches: number
  maxGearInches: number
  minEquivalentRatio: number
  maxEquivalentRatio: number
  minSpeedKmh: number
  maxSpeedKmh: number
  minSpeedMph: number
  maxSpeedMph: number
  maxAdjacentStepPct: number
  avgAdjacentStepPct: number
  easiestGear: GearEntry
  hardestGear: GearEntry
}

export interface GearingCadenceScenario {
  cadenceRpm: number
  minSpeedKmh: number
  maxSpeedKmh: number
  minSpeedMph: number
  maxSpeedMph: number
}

export interface GearingResult {
  config: GearingConfiguration
  wheel: WheelMetrics
  referenceWheel: WheelMetrics
  tracks: GearingTrack[]
  gears: GearEntry[]
  matrix: GearEntry[][]
  summary: GearingSummary
  compareCadences: GearingCadenceScenario[]
}

export interface TargetSpeedMatch {
  gear: GearEntry
  requiredCadenceRpm: number
  cadenceDeltaRpm: number
  inComfortBand: boolean
  reachable: boolean
}

export interface TargetSpeedSolution {
  targetSpeedKmh: number
  bestMatch: TargetSpeedMatch | null
  matches: TargetSpeedMatch[]
}

export interface GearingComparisonDeltas {
  rangePct: number
  minSpeedKmh: number
  maxSpeedKmh: number
  minSpeedMph: number
  maxSpeedMph: number
  minDevelopmentM: number
  maxDevelopmentM: number
  minEquivalentRatio: number
  maxEquivalentRatio: number
  effectiveGearCount: number
  maxAdjacentStepPct: number
}

export interface SharedAxisBounds {
  minSpeedKmh: number
  maxSpeedKmh: number
  minDevelopmentM: number
  maxDevelopmentM: number
}

export interface GearingComparison {
  deltas: GearingComparisonDeltas
  sharedAxis: SharedAxisBounds
}

export type CassetteParseErrorCode = 'EMPTY' | 'INVALID_TOKEN' | 'OUT_OF_RANGE' | 'TOO_MANY_COGS'

export type CassetteParseResult =
  | { ok: true; cogs: number[] }
  | { ok: false; errorCode: CassetteParseErrorCode }

export type GearingImportErrorCode = 'INVALID_JSON' | 'UNSUPPORTED_FORMAT' | 'NO_VALID_PARAMETERS'

export type GearingImportResult =
  | { ok: true; configuration: GearingConfiguration }
  | { ok: false; errorCode: GearingImportErrorCode }

export interface GearingExportPayload {
  format: 'cycle-kit/gearing@1'
  exportedAt: string
  configuration: GearingConfiguration
}
