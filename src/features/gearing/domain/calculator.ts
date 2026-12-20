import { normalizeGearingConfig } from './drivetrains'
import type {
  GearEntry,
  GearingCadenceScenario,
  GearingComparison,
  GearingConfiguration,
  GearingResult,
  GearingSummary,
  GearingTrack,
  SpeedUnit,
  TargetSpeedMatch,
  TargetSpeedSolution,
} from './types'
import { resolveWheelMetrics } from './wheels'

export const KMH_PER_MPH = 1.609344
export const MM_PER_INCH = 25.4
export const CADENCE_BOUNDS = { min: 40, max: 130 } as const
export const EFFECTIVE_GEAR_DEDUP_TOLERANCE = 0.02

function modeRingCount(mode: GearingConfiguration['drivetrainMode']): number {
  return mode === '3x' ? 3 : mode === '2x' ? 2 : 1
}

export function isCrossChain(
  mode: GearingConfiguration['drivetrainMode'],
  ringIndex: number,
  cogIndex: number,
  cogCount: number,
): boolean {
  if (mode === '1x' || cogCount < 5) return false
  const extremeCount = cogCount >= 9 ? 2 : 1
  const ringCount = modeRingCount(mode)

  if (ringIndex === 0) return cogIndex >= cogCount - extremeCount
  if (ringIndex === ringCount - 1) return cogIndex < extremeCount
  return false
}

export function kmhToUnit(kmh: number, unit: SpeedUnit): number {
  return unit === 'mph' ? kmh / KMH_PER_MPH : kmh
}

export function unitToKmh(speed: number, unit: SpeedUnit): number {
  return unit === 'mph' ? speed * KMH_PER_MPH : speed
}

export function formatSpeedValue(kmh: number, unit: SpeedUnit): string {
  const value = kmhToUnit(kmh, unit)
  return Number.isFinite(value) ? value.toFixed(1) : '0.0'
}

export function speedAtCadenceKmh(developmentM: number, cadenceRpm: number): number {
  return developmentM * cadenceRpm * 0.06
}

export function calculateGearing(rawConfig: GearingConfiguration): GearingResult {
  const config = normalizeGearingConfig(rawConfig)
  const wheel = resolveWheelMetrics(config.wheel)
  const referenceWheel = resolveWheelMetrics(config.referenceWheel)

  const circumferenceM = wheel.circumferenceMm / 1000
  const wheelDiameterInch = wheel.outerDiameterMm / MM_PER_INCH
  const referenceCircumferenceMm = referenceWheel.circumferenceMm
  const cogCount = config.cogs.length

  const tracks: GearingTrack[] = []
  const matrix: GearEntry[][] = []
  const gears: GearEntry[] = []

  for (let ringIndex = 0; ringIndex < config.chainrings.length; ringIndex += 1) {
    const ringTeeth = config.chainrings[ringIndex]
    const row: GearEntry[] = []

    for (let cogIndex = 0; cogIndex < cogCount; cogIndex += 1) {
      const cogTeeth = config.cogs[cogIndex]
      const ratio = ringTeeth / cogTeeth
      const developmentM = ratio * circumferenceM
      const gearInches = ratio * wheelDiameterInch
      const equivalentRatio = ratio * (wheel.circumferenceMm / referenceCircumferenceMm)
      const speedKmh = speedAtCadenceKmh(developmentM, config.cadenceRpm)
      const speedMinKmh = speedAtCadenceKmh(developmentM, config.cadenceMinRpm)
      const speedMaxKmh = speedAtCadenceKmh(developmentM, config.cadenceMaxRpm)

      row.push({
        id: `${ringIndex}-${cogIndex}`,
        ringIndex,
        ringTeeth,
        cogIndex,
        cogTeeth,
        ratio,
        developmentM,
        gearInches,
        equivalentRatio,
        speedKmh,
        speedMph: kmhToUnit(speedKmh, 'mph'),
        speedMinKmh,
        speedMaxKmh,
        speedMinMph: kmhToUnit(speedMinKmh, 'mph'),
        speedMaxMph: kmhToUnit(speedMaxKmh, 'mph'),
        stepPctToNextHarder: null,
        stepPctToNextEasier: null,
        crossChain: isCrossChain(config.drivetrainMode, ringIndex, cogIndex, cogCount),
      })
    }

    for (let cogIndex = 0; cogIndex < cogCount; cogIndex += 1) {
      const entry = row[cogIndex]
      if (cogIndex > 0) {
        const harder = row[cogIndex - 1]
        entry.stepPctToNextHarder = (harder.ratio / entry.ratio - 1) * 100
      }
      if (cogIndex < cogCount - 1) {
        const easier = row[cogIndex + 1]
        entry.stepPctToNextEasier = (1 - easier.ratio / entry.ratio) * 100
      }
    }

    matrix.push(row)
    gears.push(...row)
    tracks.push({ ringIndex, ringTeeth, gears: row })
  }

  let totalGears = 0
  let usableGearCount = 0
  let minRatio = Number.POSITIVE_INFINITY
  let maxRatio = Number.NEGATIVE_INFINITY
  let minDevelopmentM = Number.POSITIVE_INFINITY
  let maxDevelopmentM = Number.NEGATIVE_INFINITY
  let minGearInches = Number.POSITIVE_INFINITY
  let maxGearInches = Number.NEGATIVE_INFINITY
  let minEquivalentRatio = Number.POSITIVE_INFINITY
  let maxEquivalentRatio = Number.NEGATIVE_INFINITY
  let minSpeedKmh = Number.POSITIVE_INFINITY
  let maxSpeedKmh = Number.NEGATIVE_INFINITY
  let minSpeedMph = Number.POSITIVE_INFINITY
  let maxSpeedMph = Number.NEGATIVE_INFINITY
  let easiestGear = gears[0]
  let hardestGear = gears[0]

  for (const gear of gears) {
    totalGears += 1
    if (!gear.crossChain) usableGearCount += 1
    if (gear.ratio < minRatio) minRatio = gear.ratio
    if (gear.ratio > maxRatio) maxRatio = gear.ratio
    if (gear.developmentM < minDevelopmentM) {
      minDevelopmentM = gear.developmentM
      easiestGear = gear
    }
    if (gear.developmentM > maxDevelopmentM) {
      maxDevelopmentM = gear.developmentM
      hardestGear = gear
    }
    if (gear.gearInches < minGearInches) minGearInches = gear.gearInches
    if (gear.gearInches > maxGearInches) maxGearInches = gear.gearInches
    if (gear.equivalentRatio < minEquivalentRatio) minEquivalentRatio = gear.equivalentRatio
    if (gear.equivalentRatio > maxEquivalentRatio) maxEquivalentRatio = gear.equivalentRatio
    if (gear.speedMinKmh < minSpeedKmh) minSpeedKmh = gear.speedMinKmh
    if (gear.speedMaxKmh > maxSpeedKmh) maxSpeedKmh = gear.speedMaxKmh
    if (gear.speedMinMph < minSpeedMph) minSpeedMph = gear.speedMinMph
    if (gear.speedMaxMph > maxSpeedMph) maxSpeedMph = gear.speedMaxMph
  }

  const usableSorted = gears
    .filter((gear) => !gear.crossChain)
    .sort((a, b) => a.developmentM - b.developmentM)
  let effectiveGearCount = 0
  let lastKeptDevelopment: number | null = null
  for (const gear of usableSorted) {
    if (lastKeptDevelopment === null) {
      effectiveGearCount += 1
      lastKeptDevelopment = gear.developmentM
      continue
    }
    const relativeGap = (gear.developmentM - lastKeptDevelopment) / lastKeptDevelopment
    if (relativeGap > EFFECTIVE_GEAR_DEDUP_TOLERANCE) {
      effectiveGearCount += 1
      lastKeptDevelopment = gear.developmentM
    }
  }

  let maxAdjacentStepPct = 0
  let adjacentStepSum = 0
  let adjacentStepCount = 0
  for (const track of tracks) {
    for (let cogIndex = 1; cogIndex < track.gears.length; cogIndex += 1) {
      const harder = track.gears[cogIndex - 1]
      const easier = track.gears[cogIndex]
      const stepPct = (harder.ratio / easier.ratio - 1) * 100
      if (stepPct > maxAdjacentStepPct) maxAdjacentStepPct = stepPct
      adjacentStepSum += stepPct
      adjacentStepCount += 1
    }
  }
  const avgAdjacentStepPct = adjacentStepCount > 0 ? adjacentStepSum / adjacentStepCount : 0

  const rangePct = minRatio > 0 ? ((maxRatio - minRatio) / minRatio) * 100 : 0

  const compareCadences: GearingCadenceScenario[] = config.compareCadencesRpm
    .filter((cadenceRpm) => cadenceRpm !== config.cadenceRpm)
    .map((cadenceRpm) => {
      const scenarioMinSpeedKmh = speedAtCadenceKmh(minDevelopmentM, cadenceRpm)
      const scenarioMaxSpeedKmh = speedAtCadenceKmh(maxDevelopmentM, cadenceRpm)
      return {
        cadenceRpm,
        minSpeedKmh: scenarioMinSpeedKmh,
        maxSpeedKmh: scenarioMaxSpeedKmh,
        minSpeedMph: kmhToUnit(scenarioMinSpeedKmh, 'mph'),
        maxSpeedMph: kmhToUnit(scenarioMaxSpeedKmh, 'mph'),
      }
    })

  const summary: GearingSummary = {
    totalGears,
    usableGearCount,
    effectiveGearCount,
    minRatio,
    maxRatio,
    rangePct,
    minDevelopmentM,
    maxDevelopmentM,
    minGearInches,
    maxGearInches,
    minEquivalentRatio,
    maxEquivalentRatio,
    minSpeedKmh,
    maxSpeedKmh,
    minSpeedMph,
    maxSpeedMph,
    maxAdjacentStepPct,
    avgAdjacentStepPct,
    easiestGear,
    hardestGear,
  }

  return {
    config,
    wheel,
    referenceWheel,
    tracks,
    gears,
    matrix,
    summary,
    compareCadences,
  }
}

function compareTargetMatches(a: TargetSpeedMatch, b: TargetSpeedMatch): number {
  if (a.inComfortBand !== b.inComfortBand) return a.inComfortBand ? -1 : 1
  if (a.reachable !== b.reachable) return a.reachable ? -1 : 1
  if (a.gear.crossChain !== b.gear.crossChain) return a.gear.crossChain ? 1 : -1
  const deltaDiff = Math.abs(a.cadenceDeltaRpm) - Math.abs(b.cadenceDeltaRpm)
  if (deltaDiff !== 0) return deltaDiff
  if (a.gear.ringIndex !== b.gear.ringIndex) return a.gear.ringIndex - b.gear.ringIndex
  return a.gear.cogIndex - b.gear.cogIndex
}

export function solveTargetSpeed(
  result: GearingResult,
  targetSpeed: number,
  speedUnit: SpeedUnit,
): TargetSpeedSolution | null {
  if (typeof targetSpeed !== 'number' || !Number.isFinite(targetSpeed) || targetSpeed <= 0) {
    return null
  }

  const targetSpeedKmh = unitToKmh(targetSpeed, speedUnit)
  const matches: TargetSpeedMatch[] = result.gears.map((gear) => {
    const requiredCadenceRpm = targetSpeedKmh / (gear.developmentM * 0.06)
    const cadenceDeltaRpm = requiredCadenceRpm - result.config.cadenceRpm
    const inComfortBand =
      requiredCadenceRpm >= result.config.cadenceMinRpm &&
      requiredCadenceRpm <= result.config.cadenceMaxRpm
    const reachable =
      requiredCadenceRpm >= CADENCE_BOUNDS.min && requiredCadenceRpm <= CADENCE_BOUNDS.max
    return {
      gear,
      requiredCadenceRpm,
      cadenceDeltaRpm,
      inComfortBand,
      reachable,
    }
  })

  matches.sort(compareTargetMatches)

  return {
    targetSpeedKmh,
    bestMatch: matches[0] ?? null,
    matches,
  }
}

export function compareGearingResults(
  current: GearingResult,
  baseline: GearingResult,
): GearingComparison {
  const currentSummary = current.summary
  const baselineSummary = baseline.summary

  return {
    deltas: {
      rangePct: currentSummary.rangePct - baselineSummary.rangePct,
      minSpeedKmh: currentSummary.minSpeedKmh - baselineSummary.minSpeedKmh,
      maxSpeedKmh: currentSummary.maxSpeedKmh - baselineSummary.maxSpeedKmh,
      minSpeedMph: currentSummary.minSpeedMph - baselineSummary.minSpeedMph,
      maxSpeedMph: currentSummary.maxSpeedMph - baselineSummary.maxSpeedMph,
      minDevelopmentM: currentSummary.minDevelopmentM - baselineSummary.minDevelopmentM,
      maxDevelopmentM: currentSummary.maxDevelopmentM - baselineSummary.maxDevelopmentM,
      minEquivalentRatio:
        currentSummary.minEquivalentRatio - baselineSummary.minEquivalentRatio,
      maxEquivalentRatio:
        currentSummary.maxEquivalentRatio - baselineSummary.maxEquivalentRatio,
      effectiveGearCount:
        currentSummary.effectiveGearCount - baselineSummary.effectiveGearCount,
      maxAdjacentStepPct:
        currentSummary.maxAdjacentStepPct - baselineSummary.maxAdjacentStepPct,
    },
    sharedAxis: {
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
    },
  }
}
