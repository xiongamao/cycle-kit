import { describe, expect, it } from 'vitest'
import {
  CLIMBING_BOUNDS,
  CLIMBING_SURFACE_CRR,
  DEFAULT_CLIMBING_CONFIG,
  DEFAULT_GEARING_CONFIG,
  STANDING_CADENCE_RPM,
  calculateClimbing,
  calculateGearing,
  classifyClimbingZone,
  cloneGearingConfig,
  compareClimbingRelative,
  computePowerForSpeedW,
  matchFitnessPresetId,
  sampleGearCadenceCurve,
  sanitizeClimbingConfig,
  solveMaxGradientPct,
  solveSteadySpeedKmh,
} from '@/features/gearing/domain'

describe('climbing physics model', () => {
  it('round-trips power and steady speed accurately across 0%–25% gradients', () => {
    const massKg = 77
    const crr = CLIMBING_SURFACE_CRR.asphalt
    for (const [speedKmh, grade] of [
      [28, 0],
      [18, 4],
      [11.5, 8],
      [7.2, 14],
      [4.1, 25],
    ] as const) {
      const powerW = computePowerForSpeedW(speedKmh, grade, massKg, crr)
      const solvedSpeed = solveSteadySpeedKmh(powerW, grade, massKg, crr)
      expect(solvedSpeed).toBeCloseTo(speedKmh, 4)
    }
  })

  it('round-trips closed-form max gradient inversion against steady speed solver', () => {
    const powerW = 220
    const massKg = 77
    const crr = CLIMBING_SURFACE_CRR.asphalt
    const developmentM = 2.13 // ~34x34 on 700x28c
    for (const cadenceRpm of [55, 65, 75, 90]) {
      const maxGrade = solveMaxGradientPct(powerW, developmentM, cadenceRpm, massKg, crr)
      expect(maxGrade).toBeGreaterThan(0)
      expect(maxGrade).toBeLessThan(45)
      const solvedSpeed = solveSteadySpeedKmh(powerW, maxGrade, massKg, crr)
      const expectedSpeed = developmentM * cadenceRpm * 0.06
      expect(solvedSpeed).toBeCloseTo(expectedSpeed, 4)
    }
  })

  it('handles zero/invalid physics inputs safely', () => {
    expect(computePowerForSpeedW(0, 8, 77)).toBe(0)
    expect(computePowerForSpeedW(20, 8, 0)).toBe(0)
    expect(solveSteadySpeedKmh(0, 8, 77)).toBe(0)
    expect(solveSteadySpeedKmh(-10, 8, 77)).toBe(0)
    expect(solveMaxGradientPct(0, 2.13, 75, 77)).toBe(0)
    expect(solveMaxGradientPct(150, 0, 75, 77)).toBe(0)
    expect(solveMaxGradientPct(150, 2.13, 0, 77)).toBe(0)
  })

  it('classifies climbing zones cleanly across standard and edge target cadences', () => {
    expect(classifyClimbingZone(110, 75)).toBe('spinningOut')
    expect(classifyClimbingZone(80, 75)).toBe('comfortable')
    expect(classifyClimbingZone(75, 75)).toBe('comfortable')
    expect(classifyClimbingZone(68, 75)).toBe('steady')
    expect(classifyClimbingZone(60, 75)).toBe('steady')
    expect(classifyClimbingZone(55, 75)).toBe('standing')
    expect(classifyClimbingZone(49, 75)).toBe('grinding')

    // Edge targets must never invert thresholds
    expect(classifyClimbingZone(50, 50)).toBe('comfortable')
    expect(classifyClimbingZone(49, 50)).toBe('grinding')
    expect(classifyClimbingZone(55, 55)).toBe('comfortable')
    expect(classifyClimbingZone(53, 55)).toBe('steady')
    expect(classifyClimbingZone(50, 55)).toBe('steady')
    expect(classifyClimbingZone(49, 55)).toBe('grinding')
    expect(classifyClimbingZone(120, 110)).toBe('comfortable')
    expect(classifyClimbingZone(136, 110)).toBe('spinningOut')
  })

  it('sanitizes climbing configs, matches fitness presets and clamps bounds', () => {
    const sanitized = sanitizeClimbingConfig({
      gradientPct: 99,
      effortMode: 'invalid',
      riderWPerKg: 99,
      flatCruiseKmh: 2,
      customPowerW: 9999,
      targetCadenceRpm: 10,
      riderWeightKg: 20,
      bikeWeightKg: 100,
      surface: 'ice',
      crankLengthMm: 220,
    })
    expect(sanitized).toEqual({
      gradientPct: CLIMBING_BOUNDS.gradientPct.max,
      effortMode: DEFAULT_CLIMBING_CONFIG.effortMode,
      riderWPerKg: CLIMBING_BOUNDS.riderWPerKg.max,
      flatCruiseKmh: CLIMBING_BOUNDS.flatCruiseKmh.min,
      customPowerW: CLIMBING_BOUNDS.customPowerW.max,
      targetCadenceRpm: CLIMBING_BOUNDS.targetCadenceRpm.min,
      riderWeightKg: CLIMBING_BOUNDS.riderWeightKg.min,
      bikeWeightKg: CLIMBING_BOUNDS.bikeWeightKg.max,
      surface: DEFAULT_CLIMBING_CONFIG.surface,
      crankLengthMm: CLIMBING_BOUNDS.crankLengthMm.max,
    })

    // Legacy payloads specifying only flatCruiseKmh preserve flatSpeed semantics
    expect(sanitizeClimbingConfig({ flatCruiseKmh: 30 }).effortMode).toBe('flatSpeed')

    expect(matchFitnessPresetId({ effortMode: 'wPerKg', riderWPerKg: 2.7 })).toBe('regular')
    expect(matchFitnessPresetId({ effortMode: 'wPerKg', riderWPerKg: 5.8 })).toBe('strong')
    expect(matchFitnessPresetId({ effortMode: 'wPerKg', riderWPerKg: 3.1 })).toBeNull()
    expect(matchFitnessPresetId({ effortMode: 'watts', riderWPerKg: 2.7 })).toBeNull()
  })

  it('calibrates default W/kg tiers against Coggan and Alpe d Huez 8% benchmarks', () => {
    const regularCfg = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    const regular = calculateClimbing(calculateGearing(regularCfg))
    expect(regular.speedKmh).toBeGreaterThan(9.3)
    expect(regular.speedKmh).toBeLessThan(10.3)
    expect(regular.easiestGear.zone).toBe('comfortable')
    expect(regular.recommendation.isComfortable).toBe(true)

    const proCfg = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    proCfg.climbing = { ...proCfg.climbing, effortMode: 'wPerKg', riderWPerKg: 5.8 }
    const pro = calculateClimbing(calculateGearing(proCfg))
    expect(pro.speedKmh).toBeGreaterThan(18.5)
    expect(pro.vamMh).toBeGreaterThan(1450)

    // Changing rider weight in wPerKg mode keeps power-to-weight pace realistic
    const heavyCfg = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    heavyCfg.climbing = { ...heavyCfg.climbing, riderWeightKg: 88 }
    const heavy = calculateClimbing(calculateGearing(heavyCfg))
    expect(Math.abs(heavy.speedKmh - regular.speedKmh)).toBeLessThan(0.5)
  })

  it('evaluates full climbing results, balance warnings and extreme cog/ring bounds', () => {
    const config = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    config.climbing = {
      ...DEFAULT_CLIMBING_CONFIG,
      gradientPct: 16,
      effortMode: 'flatSpeed',
      flatCruiseKmh: 24,
      targetCadenceRpm: 80,
    }
    const gearing = calculateGearing(config)
    const climbing = calculateClimbing(gearing)

    expect(climbing.speedKmh).toBeLessThan(5.5)
    expect(climbing.balanceWarning).toBe(true)
    expect(climbing.easiestGear.gear.ringTeeth).toBe(34)
    expect(climbing.easiestGear.gear.cogTeeth).toBe(34)
    expect(climbing.easiestGear.maxStandingGradientPct).toBeGreaterThan(
      climbing.easiestGear.maxComfortableGradientPct,
    )
    expect(climbing.easiestGear.maxStandingGradientPct).toBeCloseTo(
      solveMaxGradientPct(
        climbing.effectivePowerW,
        climbing.easiestGear.gear.developmentM,
        STANDING_CADENCE_RPM,
        climbing.totalMassKg,
        climbing.crr,
      ),
      6,
    )
    expect(climbing.recommendation.exceedsCassetteBounds).toBe(true)
    expect(climbing.recommendation.minCogForSmallestRing).toBe(60)
    expect(climbing.recommendation.belowChainringBounds).toBe(true)
    expect(climbing.recommendation.maxRingForLargestCog).toBe(20)
    expect(climbing.recommendation.isComfortable).toBe(false)
    expect(climbing.gradeTable).toHaveLength(7)
    expect(climbing.gradeTable.map((row) => row.gradientPct)).toEqual([
      4, 6, 8, 10, 12, 14, 16,
    ])
  })

  it('adjusts recommended ratio accurately for small wheels (20-406 and 16-349)', () => {
    const roadCfg = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    roadCfg.climbing = { ...DEFAULT_CLIMBING_CONFIG, gradientPct: 10, flatCruiseKmh: 28 }
    const small406Cfg = cloneGearingConfig(roadCfg)
    small406Cfg.wheel = { rimId: '20-406', tireWidthMm: 35, customCircumferenceMm: null }
    const folder349Cfg = cloneGearingConfig(roadCfg)
    folder349Cfg.wheel = { rimId: '16-349', tireWidthMm: 35, customCircumferenceMm: null }

    const road = calculateClimbing(calculateGearing(roadCfg))
    const wheel406 = calculateClimbing(calculateGearing(small406Cfg))
    const wheel349 = calculateClimbing(calculateGearing(folder349Cfg))

    expect(wheel406.recommendation.requiredEquivalentRatio).toBeCloseTo(
      road.recommendation.requiredEquivalentRatio,
      4,
    )
    expect(wheel349.recommendation.requiredEquivalentRatio).toBeCloseTo(
      road.recommendation.requiredEquivalentRatio,
      4,
    )
    expect(wheel406.recommendation.requiredRatio).toBeGreaterThan(
      road.recommendation.requiredRatio * 1.35,
    )
    expect(wheel349.recommendation.requiredRatio).toBeGreaterThan(
      wheel406.recommendation.requiredRatio * 1.1,
    )
  })

  it('computes no-power A/B relative comparison independent of power and weight', () => {
    const baseCfg = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    baseCfg.cogs = [11, 12, 13, 14, 15, 17, 19, 21, 24, 28]
    const upgradeCfg = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    upgradeCfg.cogs = [11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34]

    const rel = compareClimbingRelative(
      calculateGearing(upgradeCfg),
      calculateGearing(baseCfg),
      10,
    )
    expect(rel.currentEasiest.cogTeeth).toBe(34)
    expect(rel.baselineEasiest.cogTeeth).toBe(28)
    expect(rel.cadenceGainPct).toBeCloseTo((34 / 28 - 1) * 100, 3)
    expect(rel.pedalForceDeltaPct).toBeCloseTo((28 / 34 - 1) * 100, 3)
    expect(rel.equivalentGradientPct).toBeCloseTo(10 * (28 / 34), 3)

    // Changing rider weight or custom power does not alter relative comparison
    const heavyUpgrade = cloneGearingConfig(upgradeCfg)
    heavyUpgrade.climbing = {
      ...heavyUpgrade.climbing,
      effortMode: 'watts',
      customPowerW: 350,
      riderWeightKg: 105,
    }
    const relHeavy = compareClimbingRelative(
      calculateGearing(heavyUpgrade),
      calculateGearing(baseCfg),
      10,
    )
    expect(relHeavy.cadenceGainPct).toBeCloseTo(rel.cadenceGainPct, 6)
    expect(relHeavy.pedalForceDeltaPct).toBeCloseTo(rel.pedalForceDeltaPct, 6)
    expect(relHeavy.equivalentGradientPct).toBeCloseTo(rel.equivalentGradientPct, 6)
  })

  it('samples gear cadence curves cleanly up to maxGradientPct', () => {
    const pts = sampleGearCadenceCurve(2.13, 150, 77, CLIMBING_SURFACE_CRR.asphalt, 20, 1)
    expect(pts[0].gradientPct).toBe(0)
    expect(pts[pts.length - 1].gradientPct).toBe(20)
    for (let index = 1; index < pts.length; index += 1) {
      expect(pts[index].cadenceRpm).toBeLessThan(pts[index - 1].cadenceRpm)
    }
  })

  it('triggers balanceWarning strictly below 5.5 km/h even under 8% gradient', () => {
    const config = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    config.climbing = {
      ...DEFAULT_CLIMBING_CONFIG,
      gradientPct: 7.5,
      effortMode: 'watts',
      customPowerW: 50,
      riderWeightKg: 130,
      bikeWeightKg: 30,
    }
    const climbing = calculateClimbing(calculateGearing(config))
    expect(climbing.speedKmh).toBeLessThan(5.5)
    expect(climbing.balanceWarning).toBe(true)
  })

  it('snaps near-integers before rounding cog/ring recommendations', () => {
    const config = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    config.drivetrainMode = '1x'
    config.chainrings = [50]
    config.cogs = [11, 13, 15, 18, 21, 25, 30]
    config.wheel = { rimId: '700c', tireWidthMm: 28, customCircumferenceMm: 1600 }
    config.climbing = {
      ...DEFAULT_CLIMBING_CONFIG,
      gradientPct: 0,
      effortMode: 'flatSpeed',
      flatCruiseKmh: 16,
      targetCadenceRpm: 100,
    }
    const climbing = calculateClimbing(calculateGearing(config))
    expect(climbing.recommendation.minCogForSmallestRing).toBe(30)
    expect(climbing.recommendation.maxRingForLargestCog).toBe(50)
    expect(climbing.recommendation.isComfortable).toBe(true)
  })

  it('snaps near-integer cadence before zone classification to match recommendation', () => {
    const config = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    config.drivetrainMode = '1x'
    config.chainrings = [56]
    config.cogs = [9, 10, 11, 12]
    config.wheel = { rimId: '700c', tireWidthMm: 28, customCircumferenceMm: 2000 }
    config.climbing = {
      ...DEFAULT_CLIMBING_CONFIG,
      gradientPct: 0,
      effortMode: 'flatSpeed',
      flatCruiseKmh: 28,
      targetCadenceRpm: 50,
    }
    const climbing = calculateClimbing(calculateGearing(config))
    expect(climbing.recommendation.isComfortable).toBe(true)
    expect(climbing.easiestGear.zone).toBe('comfortable')
  })
})
