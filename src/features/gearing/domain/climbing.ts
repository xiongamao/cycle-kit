import type {
  ClimbingConfig,
  ClimbingCurvePoint,
  ClimbingEffortMode,
  ClimbingFitnessPreset,
  ClimbingFitnessPresetId,
  ClimbingGearEvaluation,
  ClimbingGradeRow,
  ClimbingGradeScenario,
  ClimbingRecommendation,
  ClimbingRelativeComparison,
  ClimbingResult,
  ClimbingSurfaceId,
  ClimbingZone,
  GearEntry,
  GearingResult,
} from './types'

export const GRAVITY_MS2 = 9.80665
export const AIR_DENSITY_KGM3 = 1.225
export const DEFAULT_CDA_M2 = 0.4
export const DRIVETRAIN_EFFICIENCY = 0.97

export const STANDING_CADENCE_RPM = 55
export const STANDING_ZONE_FLOOR_RPM = 50
export const STEADY_ZONE_CAP_RPM = 60
export const BALANCE_WARNING_SPEED_KMH = 5.5
export const BALANCE_WARNING_GRADE_PCT = 8
export const MAX_SOLVED_GRADIENT_PCT = 45

const KMH_PER_MPH = 1.609344
const MIN_CHAINRING_TEETH = 20
const MAX_CHAINRING_TEETH = 70
const MIN_COG_TEETH = 9
const MAX_COG_TEETH = 60
const INTEGER_SNAP_EPSILON = 1e-6

function snapNearInteger(value: number): number {
  const nearest = Math.round(value)
  return Math.abs(value - nearest) <= INTEGER_SNAP_EPSILON ? nearest : value
}

export function computeMinCogForRatio(
  requiredRatio: number,
  minRing: number,
): { minCog: number; exceedsCassetteBounds: boolean } {
  const rawMinCog =
    requiredRatio > 0 ? Math.ceil(snapNearInteger(minRing / requiredRatio)) : MAX_COG_TEETH
  return {
    exceedsCassetteBounds: rawMinCog > MAX_COG_TEETH,
    minCog: clamp(rawMinCog, MIN_COG_TEETH, MAX_COG_TEETH),
  }
}

export function computeMaxRingForRatio(
  requiredRatio: number,
  maxCog: number,
): { maxRing: number; belowChainringBounds: boolean } {
  const rawMaxRing = Math.floor(snapNearInteger(maxCog * requiredRatio))
  return {
    belowChainringBounds: rawMaxRing < MIN_CHAINRING_TEETH,
    maxRing: clamp(rawMaxRing, MIN_CHAINRING_TEETH, MAX_CHAINRING_TEETH),
  }
}

export interface ClimbingZoneThresholds {
  targetCadenceRpm: number
  spinThresholdRpm: number
  steadyFloorRpm: number
  standingFloorRpm: number
}

export function getClimbingZoneThresholds(
  targetCadenceRpm: number,
): ClimbingZoneThresholds {
  const safeTarget = isFiniteNumber(targetCadenceRpm)
    ? clamp(
        targetCadenceRpm,
        CLIMBING_BOUNDS.targetCadenceRpm.min,
        CLIMBING_BOUNDS.targetCadenceRpm.max,
      )
    : DEFAULT_CLIMBING_CONFIG.targetCadenceRpm
  const spinThresholdRpm = Math.max(105, safeTarget + 25)
  const steadyFloorRpm = Math.max(
    STANDING_ZONE_FLOOR_RPM,
    Math.min(STEADY_ZONE_CAP_RPM, safeTarget - 10),
  )
  return {
    targetCadenceRpm: safeTarget,
    spinThresholdRpm,
    steadyFloorRpm,
    standingFloorRpm: STANDING_ZONE_FLOOR_RPM,
  }
}

export const CLIMBING_SURFACE_CRR: Record<ClimbingSurfaceId, number> = {
  asphalt: 0.0045,
  rough: 0.006,
  gravel: 0.01,
}

export const CLIMBING_BOUNDS = {
  gradientPct: { min: 0, max: 25 },
  riderWPerKg: { min: 1.0, max: 7.0 },
  flatCruiseKmh: { min: 15, max: 45 },
  customPowerW: { min: 50, max: 600 },
  targetCadenceRpm: { min: 50, max: 110 },
  riderWeightKg: { min: 40, max: 130 },
  bikeWeightKg: { min: 5, max: 30 },
  crankLengthMm: { min: 150, max: 180 },
} as const

export const CLIMBING_FITNESS_PRESETS: readonly ClimbingFitnessPreset[] = [
  { id: 'casual', riderWPerKg: 2.1 },
  { id: 'regular', riderWPerKg: 2.7 },
  { id: 'trained', riderWPerKg: 3.8 },
  { id: 'strong', riderWPerKg: 5.8 },
]

export const CLIMBING_GRADE_SCENARIOS: readonly ClimbingGradeScenario[] = [
  { id: 'overpass', gradientPct: 4 },
  { id: 'mountainPass', gradientPct: 7 },
  { id: 'steepRamp', gradientPct: 10 },
  { id: 'wall', gradientPct: 14 },
]

export const CLIMBING_TABLE_GRADES = [4, 6, 8, 10, 12, 14, 16] as const

export const DEFAULT_CLIMBING_CONFIG: ClimbingConfig = {
  gradientPct: 8,
  effortMode: 'wPerKg',
  riderWPerKg: 2.7,
  flatCruiseKmh: 28,
  customPowerW: 185,
  targetCadenceRpm: 75,
  riderWeightKg: 68,
  bikeWeightKg: 9,
  surface: 'asphalt',
  crankLengthMm: 170,
}

/**
 * Pre-W/kg calibration defaults kept solely for decoding ambiguous legacy v1 ?cfg= diffs
 * that omit explicit effortMode / riderWPerKg / customPowerW markers.
 */
export const LEGACY_CLIMBING_DEFAULTS: ClimbingConfig = {
  ...DEFAULT_CLIMBING_CONFIG,
  effortMode: 'flatSpeed',
  flatCruiseKmh: 28,
  customPowerW: 160,
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function roundToStep(value: number, step: number): number {
  return Math.round(value / step) * step
}

export function isClimbingEffortMode(value: unknown): value is ClimbingEffortMode {
  return value === 'wPerKg' || value === 'flatSpeed' || value === 'watts'
}

export function isClimbingSurfaceId(value: unknown): value is ClimbingSurfaceId {
  return value === 'asphalt' || value === 'rough' || value === 'gravel'
}

export function hasValidClimbingField(value: unknown): boolean {
  if (!isRecord(value)) return false
  return (
    isFiniteNumber(value.gradientPct) ||
    isClimbingEffortMode(value.effortMode) ||
    isFiniteNumber(value.riderWPerKg) ||
    isFiniteNumber(value.flatCruiseKmh) ||
    isFiniteNumber(value.customPowerW) ||
    isFiniteNumber(value.targetCadenceRpm) ||
    isFiniteNumber(value.riderWeightKg) ||
    isFiniteNumber(value.bikeWeightKg) ||
    isClimbingSurfaceId(value.surface) ||
    isFiniteNumber(value.crankLengthMm)
  )
}

export function cloneClimbingConfig(config: ClimbingConfig): ClimbingConfig {
  return {
    gradientPct: config.gradientPct,
    effortMode: config.effortMode,
    riderWPerKg: config.riderWPerKg,
    flatCruiseKmh: config.flatCruiseKmh,
    customPowerW: config.customPowerW,
    targetCadenceRpm: config.targetCadenceRpm,
    riderWeightKg: config.riderWeightKg,
    bikeWeightKg: config.bikeWeightKg,
    surface: config.surface,
    crankLengthMm: config.crankLengthMm,
  }
}

export function sanitizeClimbingConfig(
  input: unknown,
  fallback: ClimbingConfig = DEFAULT_CLIMBING_CONFIG,
): ClimbingConfig {
  const source = isRecord(input) ? input : {}

  const gradientRaw = isFiniteNumber(source.gradientPct)
    ? source.gradientPct
    : fallback.gradientPct
  const riderWPerKgRaw = isFiniteNumber(source.riderWPerKg)
    ? source.riderWPerKg
    : fallback.riderWPerKg
  const flatCruiseRaw = isFiniteNumber(source.flatCruiseKmh)
    ? source.flatCruiseKmh
    : fallback.flatCruiseKmh
  const customPowerRaw = isFiniteNumber(source.customPowerW)
    ? source.customPowerW
    : fallback.customPowerW
  const targetCadenceRaw = isFiniteNumber(source.targetCadenceRpm)
    ? source.targetCadenceRpm
    : fallback.targetCadenceRpm
  const riderWeightRaw = isFiniteNumber(source.riderWeightKg)
    ? source.riderWeightKg
    : fallback.riderWeightKg
  const bikeWeightRaw = isFiniteNumber(source.bikeWeightKg)
    ? source.bikeWeightKg
    : fallback.bikeWeightKg
  const crankLengthRaw = isFiniteNumber(source.crankLengthMm)
    ? source.crankLengthMm
    : fallback.crankLengthMm

  // Backward compat: legacy payloads specifying only flatCruiseKmh keep flatSpeed semantics.
  const effortMode: ClimbingEffortMode = isClimbingEffortMode(source.effortMode)
    ? source.effortMode
    : isFiniteNumber(source.flatCruiseKmh) && !isFiniteNumber(source.riderWPerKg)
      ? 'flatSpeed'
      : fallback.effortMode

  return {
    gradientPct: clamp(
      Number(roundToStep(gradientRaw, 0.5).toFixed(1)),
      CLIMBING_BOUNDS.gradientPct.min,
      CLIMBING_BOUNDS.gradientPct.max,
    ),
    effortMode,
    riderWPerKg: clamp(
      Number(roundToStep(riderWPerKgRaw, 0.1).toFixed(1)),
      CLIMBING_BOUNDS.riderWPerKg.min,
      CLIMBING_BOUNDS.riderWPerKg.max,
    ),
    flatCruiseKmh: clamp(
      Number(roundToStep(flatCruiseRaw, 0.5).toFixed(1)),
      CLIMBING_BOUNDS.flatCruiseKmh.min,
      CLIMBING_BOUNDS.flatCruiseKmh.max,
    ),
    customPowerW: clamp(
      Math.round(customPowerRaw),
      CLIMBING_BOUNDS.customPowerW.min,
      CLIMBING_BOUNDS.customPowerW.max,
    ),
    targetCadenceRpm: clamp(
      Math.round(targetCadenceRaw),
      CLIMBING_BOUNDS.targetCadenceRpm.min,
      CLIMBING_BOUNDS.targetCadenceRpm.max,
    ),
    riderWeightKg: clamp(
      Math.round(riderWeightRaw),
      CLIMBING_BOUNDS.riderWeightKg.min,
      CLIMBING_BOUNDS.riderWeightKg.max,
    ),
    bikeWeightKg: clamp(
      Number(roundToStep(bikeWeightRaw, 0.5).toFixed(1)),
      CLIMBING_BOUNDS.bikeWeightKg.min,
      CLIMBING_BOUNDS.bikeWeightKg.max,
    ),
    surface: isClimbingSurfaceId(source.surface) ? source.surface : fallback.surface,
    crankLengthMm: clamp(
      Number(roundToStep(crankLengthRaw, 0.5).toFixed(1)),
      CLIMBING_BOUNDS.crankLengthMm.min,
      CLIMBING_BOUNDS.crankLengthMm.max,
    ),
  }
}

export function matchFitnessPresetId(
  config: Pick<ClimbingConfig, 'effortMode' | 'riderWPerKg'>,
): ClimbingFitnessPresetId | null {
  if (config.effortMode !== 'wPerKg') return null
  for (const preset of CLIMBING_FITNESS_PRESETS) {
    if (Math.abs(config.riderWPerKg - preset.riderWPerKg) < 0.01) {
      return preset.id
    }
  }
  return null
}

/**
 * Martin et al. (1998) steady-state cycling power model (no wind, level acceleration = 0).
 */
export function computePowerForSpeedW(
  speedKmh: number,
  gradientPct: number,
  totalMassKg: number,
  crr: number = CLIMBING_SURFACE_CRR.asphalt,
): number {
  if (!isFiniteNumber(speedKmh) || speedKmh <= 0) return 0
  if (!isFiniteNumber(totalMassKg) || totalMassKg <= 0) return 0
  const safeGrade = isFiniteNumber(gradientPct) ? gradientPct : 0
  const safeCrr = isFiniteNumber(crr) && crr >= 0 ? crr : CLIMBING_SURFACE_CRR.asphalt

  const v = speedKmh / 3.6
  const theta = Math.atan(safeGrade / 100)
  const fGravity = totalMassKg * GRAVITY_MS2 * Math.sin(theta)
  const fRolling = totalMassKg * GRAVITY_MS2 * safeCrr * Math.cos(theta)
  const fAero = 0.5 * AIR_DENSITY_KGM3 * DEFAULT_CDA_M2 * v * v
  return Math.max(0, ((fGravity + fRolling + fAero) * v) / DRIVETRAIN_EFFICIENCY)
}

export function resolveEffectivePowerW(config: ClimbingConfig): number {
  const safe = sanitizeClimbingConfig(config)
  if (safe.effortMode === 'watts') return safe.customPowerW
  if (safe.effortMode === 'flatSpeed') {
    return computePowerForSpeedW(
      safe.flatCruiseKmh,
      0,
      safe.riderWeightKg + safe.bikeWeightKg,
      CLIMBING_SURFACE_CRR[safe.surface],
    )
  }
  return safe.riderWPerKg * safe.riderWeightKg
}

/**
 * Solves steady-state speed (km/h) for a given power (W) and gradient (%) via safeguarded Newton-Raphson.
 */
export function solveSteadySpeedKmh(
  powerW: number,
  gradientPct: number,
  totalMassKg: number,
  crr: number = CLIMBING_SURFACE_CRR.asphalt,
): number {
  if (!isFiniteNumber(powerW) || powerW <= 0) return 0
  if (!isFiniteNumber(totalMassKg) || totalMassKg <= 0) return 0
  const safeGrade = isFiniteNumber(gradientPct) ? Math.max(0, gradientPct) : 0
  const safeCrr = isFiniteNumber(crr) && crr >= 0 ? crr : CLIMBING_SURFACE_CRR.asphalt

  const theta = Math.atan(safeGrade / 100)
  const wheelPower = powerW * DRIVETRAIN_EFFICIENCY
  const linearCoeff = totalMassKg * GRAVITY_MS2 * (Math.sin(theta) + safeCrr * Math.cos(theta))
  const cubicCoeff = 0.5 * AIR_DENSITY_KGM3 * DEFAULT_CDA_M2

  if (linearCoeff <= 0) {
    return Math.cbrt(wheelPower / cubicCoeff) * 3.6
  }

  let lo = 0
  let hi = Math.min(wheelPower / linearCoeff, Math.cbrt(wheelPower / cubicCoeff))
  let v = hi * 0.5

  for (let iter = 0; iter < 24; iter += 1) {
    const f = cubicCoeff * v * v * v + linearCoeff * v - wheelPower
    if (Math.abs(f) <= 1e-9) break
    if (f > 0) hi = v
    else lo = v

    const df = 3 * cubicCoeff * v * v + linearCoeff
    const candidate = df > 0 ? v - f / df : (lo + hi) * 0.5
    const next =
      candidate > lo && candidate < hi ? candidate : (lo + hi) * 0.5
    if (Math.abs(next - v) <= 1e-8) {
      v = next
      break
    }
    v = next
  }

  return v * 3.6
}

/**
 * Exact closed-form maximum climbable gradient (%) for a fixed wheel power, rollout and cadence.
 */
export function solveMaxGradientPct(
  powerW: number,
  developmentM: number,
  cadenceRpm: number,
  totalMassKg: number,
  crr: number = CLIMBING_SURFACE_CRR.asphalt,
): number {
  if (
    !isFiniteNumber(powerW) ||
    powerW <= 0 ||
    !isFiniteNumber(developmentM) ||
    developmentM <= 0 ||
    !isFiniteNumber(cadenceRpm) ||
    cadenceRpm <= 0 ||
    !isFiniteNumber(totalMassKg) ||
    totalMassKg <= 0
  ) {
    return 0
  }

  const safeCrr = isFiniteNumber(crr) && crr >= 0 ? crr : CLIMBING_SURFACE_CRR.asphalt
  const v = (developmentM * cadenceRpm) / 60
  const wheelPower = powerW * DRIVETRAIN_EFFICIENCY
  const aeroForce = 0.5 * AIR_DENSITY_KGM3 * DEFAULT_CDA_M2 * v * v
  const k = (wheelPower / v - aeroForce) / (totalMassKg * GRAVITY_MS2)
  const sinArg = clamp(k / Math.hypot(1, safeCrr), -1, 1)
  const theta = Math.asin(sinArg) - Math.atan(safeCrr)
  if (!Number.isFinite(theta) || theta <= 0) return 0
  return Math.min(MAX_SOLVED_GRADIENT_PCT, Math.tan(theta) * 100)
}

export function classifyClimbingZone(
  cadenceRpm: number,
  targetCadenceRpm: number,
): ClimbingZone {
  const thresholds = getClimbingZoneThresholds(targetCadenceRpm)
  const safeCadence = snapNearInteger(cadenceRpm)

  if (safeCadence > thresholds.spinThresholdRpm) return 'spinningOut'
  if (safeCadence >= thresholds.targetCadenceRpm) return 'comfortable'
  if (safeCadence >= thresholds.steadyFloorRpm) return 'steady'
  if (safeCadence >= thresholds.standingFloorRpm) return 'standing'
  return 'grinding'
}

export function pickEasiestUsableGear(result: GearingResult): GearEntry {
  let easiest: GearEntry | null = null
  for (const gear of result.gears) {
    if (gear.crossChain) continue
    if (!easiest || gear.developmentM < easiest.developmentM) {
      easiest = gear
    }
  }
  return easiest ?? result.summary.easiestGear
}

function evaluateGearAtSpeed(
  gear: GearEntry,
  speedKmh: number,
  effectivePowerW: number,
  config: ClimbingConfig,
  totalMassKg: number,
  crr: number,
): ClimbingGearEvaluation {
  const requiredCadenceRpm =
    gear.developmentM > 0 ? speedKmh / (gear.developmentM * 0.06) : 0
  const omega = (2 * Math.PI * requiredCadenceRpm) / 60
  const crankTorqueNm = omega > 0 ? effectivePowerW / omega : 0
  const crankLengthM = config.crankLengthMm / 1000
  const pedalForceKgf = crankLengthM > 0 ? crankTorqueNm / (crankLengthM * GRAVITY_MS2) : 0
  return {
    gear,
    requiredCadenceRpm,
    zone: classifyClimbingZone(requiredCadenceRpm, config.targetCadenceRpm),
    crankTorqueNm,
    pedalForceKgf,
    maxComfortableGradientPct: solveMaxGradientPct(
      effectivePowerW,
      gear.developmentM,
      config.targetCadenceRpm,
      totalMassKg,
      crr,
    ),
    maxStandingGradientPct: solveMaxGradientPct(
      effectivePowerW,
      gear.developmentM,
      STANDING_CADENCE_RPM,
      totalMassKg,
      crr,
    ),
  }
}

function zoneRank(zone: ClimbingZone): number {
  switch (zone) {
    case 'comfortable':
      return 0
    case 'steady':
      return 1
    case 'spinningOut':
      return 2
    case 'standing':
      return 3
    case 'grinding':
      return 4
  }
}

function pickBestClimbingGear(
  evaluations: readonly ClimbingGearEvaluation[],
  targetCadenceRpm: number,
): ClimbingGearEvaluation {
  const sorted = [...evaluations].sort((a, b) => {
    if (a.gear.crossChain !== b.gear.crossChain) return a.gear.crossChain ? 1 : -1
    const rankDiff = zoneRank(a.zone) - zoneRank(b.zone)
    if (rankDiff !== 0) return rankDiff
    const deltaDiff =
      Math.abs(a.requiredCadenceRpm - targetCadenceRpm) -
      Math.abs(b.requiredCadenceRpm - targetCadenceRpm)
    if (deltaDiff !== 0) return deltaDiff
    if (a.gear.ringIndex !== b.gear.ringIndex) return a.gear.ringIndex - b.gear.ringIndex
    return a.gear.cogIndex - b.gear.cogIndex
  })
  return sorted[0] ?? evaluations[0]
}

function computeVamMh(speedKmh: number, gradientPct: number): number {
  const v = speedKmh / 3.6
  return v * Math.sin(Math.atan(Math.max(0, gradientPct) / 100)) * 3600
}

export function calculateClimbing(
  result: GearingResult,
  overrideConfig?: ClimbingConfig,
): ClimbingResult {
  const config = sanitizeClimbingConfig(overrideConfig ?? result.config.climbing)
  const totalMassKg = config.riderWeightKg + config.bikeWeightKg
  const crr = CLIMBING_SURFACE_CRR[config.surface]
  const effectivePowerW = resolveEffectivePowerW(config)

  const speedKmh = solveSteadySpeedKmh(effectivePowerW, config.gradientPct, totalMassKg, crr)
  const speedMph = speedKmh / KMH_PER_MPH
  const vamMh = computeVamMh(speedKmh, config.gradientPct)
  const balanceWarning = speedKmh < BALANCE_WARNING_SPEED_KMH

  const gears = result.gears.map((gear) =>
    evaluateGearAtSpeed(gear, speedKmh, effectivePowerW, config, totalMassKg, crr),
  )
  const byGearId: Record<string, ClimbingGearEvaluation> = {}
  for (const evaluation of gears) {
    byGearId[evaluation.gear.id] = evaluation
  }

  const easiestEntry = pickEasiestUsableGear(result)
  const easiestGear = byGearId[easiestEntry.id] ?? gears[0]
  const bestGear = pickBestClimbingGear(gears, config.targetCadenceRpm)

  const requiredDevelopmentM =
    config.targetCadenceRpm > 0 ? speedKmh / (config.targetCadenceRpm * 0.06) : 0
  const circumferenceM = result.wheel.circumferenceMm / 1000
  const refCircumferenceM = result.referenceWheel.circumferenceMm / 1000
  const requiredRatio = circumferenceM > 0 ? requiredDevelopmentM / circumferenceM : 0
  const requiredEquivalentRatio =
    refCircumferenceM > 0 ? requiredDevelopmentM / refCircumferenceM : 0

  const minRing = Math.min(...result.config.chainrings)
  const maxCog = Math.max(...result.config.cogs)
  const { minCog: minCogForSmallestRing, exceedsCassetteBounds } = computeMinCogForRatio(
    requiredRatio,
    minRing,
  )
  const { maxRing: maxRingForLargestCog, belowChainringBounds } = computeMaxRingForRatio(
    requiredRatio,
    maxCog,
  )

  const gapPct =
    requiredDevelopmentM > 0
      ? (easiestGear.gear.developmentM / requiredDevelopmentM - 1) * 100
      : 0

  const recommendation: ClimbingRecommendation = {
    requiredDevelopmentM,
    requiredRatio,
    requiredEquivalentRatio,
    minCogForSmallestRing,
    exceedsCassetteBounds,
    maxRingForLargestCog,
    belowChainringBounds,
    gapPct,
    isComfortable:
      easiestGear.requiredCadenceRpm >= config.targetCadenceRpm - INTEGER_SNAP_EPSILON,
  }

  const gradeTable: ClimbingGradeRow[] = CLIMBING_TABLE_GRADES.map((gradientPct) => {
    const rowSpeedKmh = solveSteadySpeedKmh(effectivePowerW, gradientPct, totalMassKg, crr)
    const rowEvals = result.gears.map((gear) =>
      evaluateGearAtSpeed(gear, rowSpeedKmh, effectivePowerW, config, totalMassKg, crr),
    )
    const rowById = new Map(rowEvals.map((item) => [item.gear.id, item]))
    const rowEasiestGear = rowById.get(easiestEntry.id) ?? rowEvals[0]
    const rowBestGear = pickBestClimbingGear(rowEvals, config.targetCadenceRpm)
    const rowReqDevM =
      config.targetCadenceRpm > 0 ? rowSpeedKmh / (config.targetCadenceRpm * 0.06) : 0
    const rowReqRatio = circumferenceM > 0 ? rowReqDevM / circumferenceM : 0
    const { minCog: rowMinCog, exceedsCassetteBounds: rowExceedsCassetteBounds } =
      computeMinCogForRatio(rowReqRatio, minRing)
    const rowIsComfortable =
      rowEasiestGear.requiredCadenceRpm >= config.targetCadenceRpm - INTEGER_SNAP_EPSILON
    return {
      gradientPct,
      speedKmh: rowSpeedKmh,
      speedMph: rowSpeedKmh / KMH_PER_MPH,
      vamMh: computeVamMh(rowSpeedKmh, gradientPct),
      balanceWarning: rowSpeedKmh < BALANCE_WARNING_SPEED_KMH,
      bestGear: rowBestGear,
      easiestGear: rowEasiestGear,
      requiredRatio: rowReqRatio,
      minCogForSmallestRing: rowMinCog,
      exceedsCassetteBounds: rowExceedsCassetteBounds,
      isComfortable: rowIsComfortable,
      atEasiestGear: rowBestGear.gear.id === rowEasiestGear.gear.id && !rowIsComfortable,
    }
  })

  return {
    config,
    effectivePowerW,
    totalMassKg,
    crr,
    speedKmh,
    speedMph,
    vamMh,
    balanceWarning,
    gears,
    byGearId,
    easiestGear,
    bestGear,
    recommendation,
    gradeTable,
  }
}

/**
 * Purely kinematic A/B comparison of the easiest usable gears — completely independent of power or weight.
 */
export function compareClimbingRelative(
  current: GearingResult,
  baseline: GearingResult,
  gradientPct: number,
): ClimbingRelativeComparison {
  const currentEasiest = pickEasiestUsableGear(current)
  const baselineEasiest = pickEasiestUsableGear(baseline)
  const devA = currentEasiest.developmentM
  const devB = baselineEasiest.developmentM
  const safeGrade = isFiniteNumber(gradientPct) ? Math.max(0, gradientPct) : 0

  return {
    currentEasiest,
    baselineEasiest,
    cadenceGainPct: devA > 0 ? (devB / devA - 1) * 100 : 0,
    pedalForceDeltaPct: devB > 0 ? (devA / devB - 1) * 100 : 0,
    equivalentGradientPct: devB > 0 ? safeGrade * (devA / devB) : safeGrade,
  }
}

export function sampleGearCadenceCurve(
  developmentM: number,
  powerW: number,
  totalMassKg: number,
  crr: number,
  maxGradientPct: number,
  stepPct = 0.5,
): ClimbingCurvePoint[] {
  if (
    !isFiniteNumber(developmentM) ||
    developmentM <= 0 ||
    !isFiniteNumber(powerW) ||
    powerW <= 0 ||
    !isFiniteNumber(maxGradientPct) ||
    maxGradientPct <= 0
  ) {
    return []
  }

  const safeStep = isFiniteNumber(stepPct) && stepPct > 0 ? stepPct : 0.5
  const points: ClimbingCurvePoint[] = []
  for (let g = 0; g <= maxGradientPct + 1e-9; g += safeStep) {
    const gradientPct = Math.min(maxGradientPct, Number(g.toFixed(4)))
    const speedKmh = solveSteadySpeedKmh(powerW, gradientPct, totalMassKg, crr)
    points.push({
      gradientPct,
      cadenceRpm: speedKmh / (developmentM * 0.06),
      speedKmh,
    })
  }
  const last = points[points.length - 1]
  if (!last || Math.abs(last.gradientPct - maxGradientPct) > 1e-6) {
    const speedKmh = solveSteadySpeedKmh(powerW, maxGradientPct, totalMassKg, crr)
    points.push({
      gradientPct: maxGradientPct,
      cadenceRpm: speedKmh / (developmentM * 0.06),
      speedKmh,
    })
  }
  return points
}
