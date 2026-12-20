import { describe, expect, it } from 'vitest'
import {
  CADENCE_BOUNDS,
  DEFAULT_GEARING_CONFIG,
  EFFECTIVE_GEAR_DEDUP_TOLERANCE,
  KMH_PER_MPH,
  MM_PER_INCH,
  calculateGearing,
  cloneGearingConfig,
  compareGearingResults,
  formatSpeedValue,
  isCrossChain,
  kmhToUnit,
  normalizeGearingConfig,
  resolveWheelMetrics,
  solveTargetSpeed,
  speedAtCadenceKmh,
  unitToKmh,
} from '@/features/gearing/domain'

const closeTo = (actual: number, expected: number, epsilon = 1e-9) => {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(epsilon)
}

const DEFAULT_COGS = [11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34]

describe('gearing constants and cross-chain rules', () => {
  it('exposes exact physics and cadence constants', () => {
    expect(KMH_PER_MPH).toBe(1.609344)
    expect(MM_PER_INCH).toBe(25.4)
    expect(CADENCE_BOUNDS).toEqual({ min: 40, max: 130 })
    expect(EFFECTIVE_GEAR_DEDUP_TOLERANCE).toBe(0.02)
  })

  it('flags cross-chain extremes only on outer and inner rings of multi-ring drives', () => {
    expect(isCrossChain('1x', 0, 0, 12)).toBe(false)
    expect(isCrossChain('1x', 0, 11, 12)).toBe(false)

    expect(isCrossChain('2x', 0, 7, 4)).toBe(false)
    expect(isCrossChain('2x', 1, 0, 4)).toBe(false)

    // 9+ cogs use two extreme cogs on each end.
    expect(isCrossChain('2x', 0, 6, 9)).toBe(false)
    expect(isCrossChain('2x', 0, 7, 9)).toBe(true)
    expect(isCrossChain('2x', 0, 8, 9)).toBe(true)
    expect(isCrossChain('2x', 1, 0, 9)).toBe(true)
    expect(isCrossChain('2x', 1, 1, 9)).toBe(true)
    expect(isCrossChain('2x', 1, 2, 9)).toBe(false)

    // 5-8 cogs use a single extreme cog on each end.
    expect(isCrossChain('2x', 0, 6, 8)).toBe(false)
    expect(isCrossChain('2x', 0, 7, 8)).toBe(true)
    expect(isCrossChain('2x', 1, 0, 8)).toBe(true)
    expect(isCrossChain('2x', 1, 1, 8)).toBe(false)

    // The middle ring of a triple drivetrain is never cross-chain.
    for (let cogIndex = 0; cogIndex < 12; cogIndex += 1) {
      expect(isCrossChain('3x', 1, cogIndex, 12)).toBe(false)
    }
    expect(isCrossChain('3x', 0, 9, 12)).toBe(false)
    expect(isCrossChain('3x', 0, 10, 12)).toBe(true)
    expect(isCrossChain('3x', 2, 0, 12)).toBe(true)
    expect(isCrossChain('3x', 2, 2, 12)).toBe(false)
  })
})

describe('speed unit conversion helpers', () => {
  it('converts speeds between km/h and mph', () => {
    expect(kmhToUnit(160.9344, 'kmh')).toBe(160.9344)
    closeTo(kmhToUnit(160.9344, 'mph'), 100)
    expect(unitToKmh(100, 'kmh')).toBe(100)
    closeTo(unitToKmh(100, 'mph'), 160.9344)
    closeTo(unitToKmh(kmhToUnit(37.5, 'mph'), 'mph'), 37.5)
  })

  it('computes speed at a given cadence from development', () => {
    expect(speedAtCadenceKmh(5, 90)).toBeCloseTo(27, 10)
    expect(speedAtCadenceKmh(9.68, 60)).toBeCloseTo(9.68 * 60 * 0.06, 10)
  })

  it('formats speeds with one decimal place', () => {
    expect(formatSpeedValue(16.09344, 'mph')).toBe('10.0')
    expect(formatSpeedValue(16.09344, 'kmh')).toBe('16.1')
    expect(formatSpeedValue(Number.NaN, 'kmh')).toBe('0.0')
  })
})

describe('calculateGearing', () => {
  it('computes wheel metrics, tracks, flat gears, matrix and physical entries', () => {
    const result = calculateGearing(cloneGearingConfig(DEFAULT_GEARING_CONFIG))

    expect(result.config).toEqual(DEFAULT_GEARING_CONFIG)
    expect(result.wheel).toEqual(resolveWheelMetrics(DEFAULT_GEARING_CONFIG.wheel))
    expect(result.referenceWheel).toEqual(
      resolveWheelMetrics(DEFAULT_GEARING_CONFIG.referenceWheel),
    )

    expect(result.tracks).toHaveLength(2)
    expect(result.tracks.map((track) => track.ringTeeth)).toEqual([50, 34])
    expect(result.tracks.map((track) => track.gears.length)).toEqual([12, 12])
    expect(result.matrix).toHaveLength(2)
    expect(result.matrix.map((row) => row.length)).toEqual([12, 12])
    expect(result.gears).toHaveLength(24)
    expect(result.matrix[0][0]).toBe(result.tracks[0].gears[0])
    expect(result.gears[0]).toBe(result.matrix[0][0])
    expect(result.gears[23]).toBe(result.matrix[1][11])

    const circumferenceM = (Math.PI * 678) / 1000
    const entry = result.matrix[0][0]
    expect(entry.id).toBe('0-0')
    expect(entry.ringIndex).toBe(0)
    expect(entry.ringTeeth).toBe(50)
    expect(entry.cogIndex).toBe(0)
    expect(entry.cogTeeth).toBe(11)
    closeTo(entry.ratio, 50 / 11)
    closeTo(entry.developmentM, (50 / 11) * circumferenceM)
    closeTo(entry.gearInches, (50 / 11) * (678 / 25.4))
    closeTo(entry.equivalentRatio, 50 / 11)
    closeTo(entry.speedKmh, entry.developmentM * 90 * 0.06)
    closeTo(entry.speedMph, entry.speedKmh / KMH_PER_MPH)
    closeTo(entry.speedMinKmh, entry.developmentM * 80 * 0.06)
    closeTo(entry.speedMaxKmh, entry.developmentM * 100 * 0.06)
    closeTo(entry.speedMinMph, entry.speedMinKmh / KMH_PER_MPH)
    closeTo(entry.speedMaxMph, entry.speedMaxKmh / KMH_PER_MPH)
    expect(entry.crossChain).toBe(false)
  })

  it('computes adjacent gear step percentages in both directions', () => {
    const result = calculateGearing(cloneGearingConfig(DEFAULT_GEARING_CONFIG))
    const first = result.matrix[0][0]
    const second = result.matrix[0][1]
    const third = result.matrix[0][2]

    expect(first.stepPctToNextHarder).toBeNull()
    closeTo(first.stepPctToNextEasier ?? Number.NaN, (1 - 11 / 12) * 100)
    closeTo(second.stepPctToNextHarder ?? Number.NaN, (12 / 11 - 1) * 100)
    closeTo(second.stepPctToNextEasier ?? Number.NaN, (1 - 12 / 13) * 100)
    closeTo(third.stepPctToNextHarder ?? Number.NaN, (13 / 12 - 1) * 100)

    const easiestInRing = result.matrix[0][11]
    expect(easiestInRing.stepPctToNextEasier).toBeNull()
    expect(easiestInRing.stepPctToNextHarder).not.toBeNull()
  })

  it('marks cross-chain gears and produces exact summary statistics for the default setup', () => {
    const result = calculateGearing(cloneGearingConfig(DEFAULT_GEARING_CONFIG))
    const summary = result.summary

    const crossChainIds = result.gears
      .filter((gear) => gear.crossChain)
      .map((gear) => gear.id)
    expect(crossChainIds).toEqual(['0-10', '0-11', '1-0', '1-1'])

    const circumferenceM = (Math.PI * 678) / 1000
    const minRatio = 34 / 34
    const maxRatio = 50 / 11
    const expectedSteps = DEFAULT_COGS.slice(1).map((cog, index) => (cog / DEFAULT_COGS[index] - 1) * 100)

    expect(summary.totalGears).toBe(24)
    expect(summary.usableGearCount).toBe(20)
    expect(summary.effectiveGearCount).toBe(18)
    closeTo(summary.minRatio, minRatio)
    closeTo(summary.maxRatio, maxRatio)
    closeTo(summary.rangePct, (maxRatio / minRatio - 1) * 100)
    closeTo(summary.minDevelopmentM, minRatio * circumferenceM)
    closeTo(summary.maxDevelopmentM, maxRatio * circumferenceM)
    closeTo(summary.minGearInches, minRatio * (678 / 25.4))
    closeTo(summary.maxGearInches, maxRatio * (678 / 25.4))
    closeTo(summary.minEquivalentRatio, minRatio)
    closeTo(summary.maxEquivalentRatio, maxRatio)
    closeTo(summary.minSpeedKmh, minRatio * circumferenceM * 0.06 * 80)
    closeTo(summary.maxSpeedKmh, maxRatio * circumferenceM * 0.06 * 100)
    closeTo(summary.minSpeedMph, summary.minSpeedKmh / KMH_PER_MPH)
    closeTo(summary.maxSpeedMph, summary.maxSpeedKmh / KMH_PER_MPH)
    closeTo(summary.maxAdjacentStepPct, Math.max(...expectedSteps))
    closeTo(summary.avgAdjacentStepPct, expectedSteps.reduce((sum, step) => sum + step, 0) / expectedSteps.length)
    expect(summary.easiestGear.id).toBe('1-11')
    expect(summary.easiestGear.ringTeeth).toBe(34)
    expect(summary.easiestGear.cogTeeth).toBe(34)
    expect(summary.hardestGear.id).toBe('0-0')
    expect(summary.hardestGear.ringTeeth).toBe(50)
    expect(summary.hardestGear.cogTeeth).toBe(11)
  })

  it('deduplicates usable gears within the 2 percent development tolerance', () => {
    const config = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    config.drivetrainMode = '2x'
    config.chainrings = [70, 69]
    config.cogs = [20]
    const result = calculateGearing(config)
    expect(result.gears.every((gear) => !gear.crossChain)).toBe(true)
    expect(result.summary.usableGearCount).toBe(2)
    expect(result.summary.effectiveGearCount).toBe(1)

    config.chainrings = [50, 34]
    config.cogs = [17, 34]
    expect(calculateGearing(config).summary.effectiveGearCount).toBe(4)

    // A gap just above 2 percent is preserved as two effective gears.
    config.chainrings = [50, 49]
    config.cogs = [24]
    expect(calculateGearing(config).summary.effectiveGearCount).toBe(2)
  })

  it('uses normalized cadence bounds and swaps inverted comfort bands', () => {
    const config = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    config.cadenceRpm = 300
    config.cadenceMinRpm = 150
    config.cadenceMaxRpm = 10
    const result = calculateGearing(config)

    expect(result.config.cadenceRpm).toBe(130)
    expect(result.config.cadenceMinRpm).toBe(40)
    expect(result.config.cadenceMaxRpm).toBe(130)
    const entry = result.matrix[0][0]
    closeTo(entry.speedMinKmh, entry.developmentM * 0.06 * 40)
    closeTo(entry.speedMaxKmh, entry.developmentM * 0.06 * 130)
  })

  it('computes equivalent ratio and physical speeds relative to a custom wheel and reference wheel', () => {
    const config = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    config.wheel = { rimId: '20-406', tireWidthMm: 35, customCircumferenceMm: null }
    config.referenceWheel = { rimId: '700c', tireWidthMm: 28, customCircumferenceMm: null }
    const result = calculateGearing(config)

    const wheelCircumference = Math.PI * 476
    const referenceCircumference = Math.PI * 678
    const entry = result.matrix[0][0]
    closeTo(entry.developmentM, (50 / 11) * (wheelCircumference / 1000))
    closeTo(entry.equivalentRatio, (50 / 11) * (wheelCircumference / referenceCircumference))
    closeTo(entry.gearInches, (50 / 11) * (476 / 25.4))
    expect(result.summary.minEquivalentRatio).toBeLessThan(result.summary.minRatio)

    config.wheel = { rimId: '700c', tireWidthMm: 28, customCircumferenceMm: 2200 }
    const custom = calculateGearing(config)
    closeTo(custom.matrix[0][0].developmentM, (50 / 11) * 2.2)
    closeTo(custom.wheel.circumferenceMm, 2200)
    expect(custom.wheel.etrtoLabel).toBe('28-622')
  })

  it('computes comparison cadence scenarios and deduplicates them against the main cadence', () => {
    const result = calculateGearing(cloneGearingConfig(DEFAULT_GEARING_CONFIG))
    expect(result.compareCadences.map((scenario) => scenario.cadenceRpm)).toEqual([60, 110])
    for (const scenario of result.compareCadences) {
      closeTo(
        scenario.minSpeedKmh,
        speedAtCadenceKmh(result.summary.minDevelopmentM, scenario.cadenceRpm),
      )
      closeTo(
        scenario.maxSpeedKmh,
        speedAtCadenceKmh(result.summary.maxDevelopmentM, scenario.cadenceRpm),
      )
      closeTo(scenario.minSpeedMph, scenario.minSpeedKmh / KMH_PER_MPH)
      closeTo(scenario.maxSpeedMph, scenario.maxSpeedKmh / KMH_PER_MPH)
    }

    const mainAtSixty = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    mainAtSixty.cadenceRpm = 60
    expect(
      calculateGearing(mainAtSixty).compareCadences.map((scenario) => scenario.cadenceRpm),
    ).toEqual([110])

    const mainAtOneTen = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    mainAtOneTen.cadenceRpm = 110
    expect(
      calculateGearing(mainAtOneTen).compareCadences.map((scenario) => scenario.cadenceRpm),
    ).toEqual([60])

    const emptyCompare = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    emptyCompare.compareCadencesRpm = []
    expect(calculateGearing(emptyCompare).compareCadences).toEqual([])

    const customCompare = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    customCompare.compareCadencesRpm = [105, 65]
    expect(
      calculateGearing(customCompare).compareCadences.map((scenario) => scenario.cadenceRpm),
    ).toEqual([105, 65])
  })
})

describe('solveTargetSpeed', () => {
  it('returns null for non-finite or non-positive target speeds', () => {
    const result = calculateGearing(cloneGearingConfig(DEFAULT_GEARING_CONFIG))
    expect(solveTargetSpeed(result, 0, 'kmh')).toBeNull()
    expect(solveTargetSpeed(result, -10, 'kmh')).toBeNull()
    expect(solveTargetSpeed(result, Number.NaN, 'kmh')).toBeNull()
    expect(solveTargetSpeed(result, Number.POSITIVE_INFINITY, 'mph')).toBeNull()
  })

  it('computes cadence requirements and ranks comfort, reachable, non-cross-chain and closest cadence first', () => {
    const result = calculateGearing(cloneGearingConfig(DEFAULT_GEARING_CONFIG))
    const solution = solveTargetSpeed(result, 30, 'kmh')
    expect(solution).not.toBeNull()
    if (!solution) return

    expect(solution.targetSpeedKmh).toBe(30)
    expect(solution.matches).toHaveLength(24)
    expect(solution.bestMatch).toBe(solution.matches[0])
    expect(solution.bestMatch?.inComfortBand).toBe(true)
    expect(solution.bestMatch?.gear.crossChain).toBe(false)

    for (const match of solution.matches) {
      closeTo(match.requiredCadenceRpm, 30 / (match.gear.developmentM * 0.06))
      closeTo(match.cadenceDeltaRpm, match.requiredCadenceRpm - result.config.cadenceRpm)
      expect(match.inComfortBand).toBe(
        match.requiredCadenceRpm >= result.config.cadenceMinRpm &&
          match.requiredCadenceRpm <= result.config.cadenceMaxRpm,
      )
      expect(match.reachable).toBe(
        match.requiredCadenceRpm >= CADENCE_BOUNDS.min &&
          match.requiredCadenceRpm <= CADENCE_BOUNDS.max,
      )
    }

    for (let index = 1; index < solution.matches.length; index += 1) {
      const previous = solution.matches[index - 1]
      const current = solution.matches[index]
      if (previous.inComfortBand !== current.inComfortBand) {
        expect(previous.inComfortBand).toBe(true)
      } else if (previous.reachable !== current.reachable) {
        expect(previous.reachable).toBe(true)
      } else if (previous.gear.crossChain !== current.gear.crossChain) {
        expect(previous.gear.crossChain).toBe(false)
      } else {
        expect(Math.abs(previous.cadenceDeltaRpm)).toBeLessThanOrEqual(
          Math.abs(current.cadenceDeltaRpm) + 1e-9,
        )
      }
    }
  })

  it('ranks a reachable cross-chain gear ahead of an unreachable non-cross-chain gear', () => {
    const result = calculateGearing(cloneGearingConfig(DEFAULT_GEARING_CONFIG))
    const solution = solveTargetSpeed(result, 26, 'kmh')
    expect(solution).not.toBeNull()
    if (!solution) return

    const reachableCross = solution.matches.find(
      (match) => !match.inComfortBand && match.reachable && match.gear.crossChain,
    )
    const unreachableNonCross = solution.matches.find(
      (match) => !match.inComfortBand && !match.reachable && !match.gear.crossChain,
    )
    expect(reachableCross).toBeDefined()
    expect(unreachableNonCross).toBeDefined()
    if (!reachableCross || !unreachableNonCross) return

    const reachableIndex = solution.matches.indexOf(reachableCross)
    const unreachableIndex = solution.matches.indexOf(unreachableNonCross)
    expect(reachableIndex).toBeGreaterThanOrEqual(0)
    expect(unreachableIndex).toBeGreaterThan(reachableIndex)
    expect(solution.matches[0].reachable).toBe(true)
  })

  it('converts mph targets to km/h before solving and marks unreachable cadences', () => {
    const result = calculateGearing(cloneGearingConfig(DEFAULT_GEARING_CONFIG))
    const mphSolution = solveTargetSpeed(result, 20, 'mph')
    expect(mphSolution).not.toBeNull()
    if (!mphSolution) return
    closeTo(mphSolution.targetSpeedKmh, 20 * KMH_PER_MPH)
    closeTo(
      mphSolution.matches[0].requiredCadenceRpm,
      (20 * KMH_PER_MPH) / (mphSolution.matches[0].gear.developmentM * 0.06),
    )

    const extreme = solveTargetSpeed(result, 1000, 'kmh')
    expect(extreme).not.toBeNull()
    expect(extreme?.matches.every((match) => !match.reachable)).toBe(true)
    expect(extreme?.matches.every((match) => !match.inComfortBand)).toBe(true)
    expect(extreme?.bestMatch).not.toBeNull()

    const crawl = solveTargetSpeed(result, 0.01, 'kmh')
    expect(crawl).not.toBeNull()
    expect(crawl?.matches.every((match) => !match.reachable)).toBe(true)
    expect(extreme?.bestMatch?.reachable).toBe(false)
  })
})

describe('compareGearingResults', () => {
  it('reports signed deltas and combined shared axis bounds', () => {
    const baseline = calculateGearing(cloneGearingConfig(DEFAULT_GEARING_CONFIG))
    const currentConfig = normalizeGearingConfig({
      drivetrainMode: '1x',
      chainrings: [42],
      cogs: [10, 12, 14, 16, 18, 21, 24, 28, 32, 36, 40, 45],
      wheel: { rimId: '700c', tireWidthMm: 40, customCircumferenceMm: null },
    })
    const current = calculateGearing(currentConfig)

    const comparison = compareGearingResults(current, baseline)
    const currentSummary = current.summary
    const baselineSummary = baseline.summary

    closeTo(comparison.deltas.rangePct, currentSummary.rangePct - baselineSummary.rangePct)
    closeTo(comparison.deltas.minSpeedKmh, currentSummary.minSpeedKmh - baselineSummary.minSpeedKmh)
    closeTo(comparison.deltas.maxSpeedKmh, currentSummary.maxSpeedKmh - baselineSummary.maxSpeedKmh)
    closeTo(comparison.deltas.minSpeedMph, currentSummary.minSpeedMph - baselineSummary.minSpeedMph)
    closeTo(comparison.deltas.maxSpeedMph, currentSummary.maxSpeedMph - baselineSummary.maxSpeedMph)
    closeTo(
      comparison.deltas.minDevelopmentM,
      currentSummary.minDevelopmentM - baselineSummary.minDevelopmentM,
    )
    closeTo(
      comparison.deltas.maxDevelopmentM,
      currentSummary.maxDevelopmentM - baselineSummary.maxDevelopmentM,
    )
    closeTo(
      comparison.deltas.minEquivalentRatio,
      currentSummary.minEquivalentRatio - baselineSummary.minEquivalentRatio,
    )
    closeTo(
      comparison.deltas.maxEquivalentRatio,
      currentSummary.maxEquivalentRatio - baselineSummary.maxEquivalentRatio,
    )
    expect(comparison.deltas.effectiveGearCount).toBe(
      currentSummary.effectiveGearCount - baselineSummary.effectiveGearCount,
    )
    closeTo(
      comparison.deltas.maxAdjacentStepPct,
      currentSummary.maxAdjacentStepPct - baselineSummary.maxAdjacentStepPct,
    )

    expect(comparison.sharedAxis).toEqual({
      minSpeedKmh: Math.min(currentSummary.minSpeedKmh, baselineSummary.minSpeedKmh),
      maxSpeedKmh: Math.max(currentSummary.maxSpeedKmh, baselineSummary.maxSpeedKmh),
      minDevelopmentM: Math.min(
        currentSummary.minDevelopmentM,
        baselineSummary.minDevelopmentM,
      ),
      maxDevelopmentM: Math.max(
        currentSummary.maxDevelopmentM,
        baselineSummary.maxDevelopmentM,
      ),
    })
  })

  it('returns zero deltas when comparing a configuration with itself', () => {
    const result = calculateGearing(cloneGearingConfig(DEFAULT_GEARING_CONFIG))
    const comparison = compareGearingResults(result, result)
    expect(comparison.deltas).toEqual({
      rangePct: 0,
      minSpeedKmh: 0,
      maxSpeedKmh: 0,
      minSpeedMph: 0,
      maxSpeedMph: 0,
      minDevelopmentM: 0,
      maxDevelopmentM: 0,
      minEquivalentRatio: 0,
      maxEquivalentRatio: 0,
      effectiveGearCount: 0,
      maxAdjacentStepPct: 0,
    })
    expect(comparison.sharedAxis.minSpeedKmh).toBe(result.summary.minSpeedKmh)
    expect(comparison.sharedAxis.maxSpeedKmh).toBe(result.summary.maxSpeedKmh)
    expect(comparison.sharedAxis.minDevelopmentM).toBe(result.summary.minDevelopmentM)
    expect(comparison.sharedAxis.maxDevelopmentM).toBe(result.summary.maxDevelopmentM)
  })
})
