import {
  DEFAULT_CLIMBING_CONFIG,
  cloneClimbingConfig,
  sanitizeClimbingConfig,
} from './climbing'
import type {
  BikeGearingPreset,
  BikePresetId,
  CassetteParseResult,
  CassettePreset,
  CassettePresetId,
  DrivetrainMode,
  GearingConfiguration,
  SpeedUnit,
  WheelConfig,
} from './types'
import { DEFAULT_REFERENCE_WHEEL, sanitizeWheelConfig } from './wheels'

export const CHAINRING_BOUNDS = { min: 20, max: 70 } as const
export const COG_BOUNDS = { min: 9, max: 60 } as const
export const CASSETTE_SPEED_BOUNDS = { min: 1, max: 15 } as const
export const MAX_COMPARE_CADENCES = 2
const DEFAULT_COMPARE_CADENCES: readonly number[] = [60, 110]

const MIN_CADENCE_RPM = 40
const MAX_CADENCE_RPM = 130

const DEFAULT_COGS: readonly number[] = [11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34]

const CHAINRING_FALLBACKS: Record<DrivetrainMode, readonly number[]> = {
  '1x': [50],
  '2x': [50, 34],
  '3x': [50, 39, 30],
}

export const CHAINRING_PRESETS: Record<DrivetrainMode, readonly (readonly number[])[]> = {
  '1x': [
    [30],
    [32],
    [34],
    [36],
    [38],
    [40],
    [42],
    [44],
    [46],
    [48],
    [50],
    [52],
    [53],
    [54],
    [56],
  ],
  '2x': [
    [53, 39],
    [52, 36],
    [50, 34],
    [50, 37],
    [48, 35],
    [46, 33],
    [48, 31],
    [46, 30],
    [56, 44],
  ],
  '3x': [
    [50, 39, 30],
    [48, 36, 26],
    [44, 32, 22],
    [42, 32, 22],
  ],
}

export const CASSETTE_PRESETS: readonly CassettePreset[] = [
  { id: '11-28-7s', cogs: [11, 13, 15, 18, 21, 24, 28] },
  { id: '11-28-8s', cogs: [11, 13, 15, 17, 19, 21, 24, 28] },
  { id: '11-32-8s', cogs: [11, 13, 15, 18, 21, 24, 28, 32] },
  { id: '11-34-8s', cogs: [11, 13, 15, 18, 21, 24, 28, 34] },
  { id: '11-28-9s', cogs: [11, 12, 13, 14, 16, 18, 21, 24, 28] },
  { id: '11-32-9s', cogs: [11, 12, 14, 16, 18, 21, 24, 28, 32] },
  { id: '11-34-9s', cogs: [11, 13, 15, 17, 20, 23, 26, 30, 34] },
  { id: '11-36-9s', cogs: [11, 13, 15, 17, 20, 23, 26, 30, 36] },
  { id: '11-25-10s', cogs: [11, 12, 13, 14, 15, 17, 19, 21, 23, 25] },
  { id: '11-28-10s', cogs: [11, 12, 13, 14, 15, 17, 19, 21, 24, 28] },
  { id: '11-32-10s', cogs: [11, 12, 14, 16, 18, 20, 22, 25, 28, 32] },
  { id: '11-34-10s', cogs: [11, 13, 15, 17, 19, 21, 23, 26, 30, 34] },
  { id: '11-36-10s', cogs: [11, 13, 15, 17, 19, 21, 24, 28, 32, 36] },
  { id: '11-42-10s', cogs: [11, 13, 15, 18, 21, 24, 28, 32, 37, 42] },
  { id: '11-25-11s', cogs: [11, 12, 13, 14, 15, 16, 17, 19, 21, 23, 25] },
  { id: '11-28-11s', cogs: [11, 12, 13, 14, 15, 17, 19, 21, 23, 25, 28] },
  { id: '11-30-11s', cogs: [11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30] },
  { id: '11-32-11s', cogs: [11, 12, 13, 14, 16, 18, 20, 22, 25, 28, 32] },
  { id: '11-34-11s', cogs: [11, 13, 15, 17, 19, 21, 23, 25, 27, 30, 34] },
  { id: '11-36-11s', cogs: [11, 12, 13, 15, 17, 19, 21, 24, 28, 32, 36] },
  { id: '11-42-11s', cogs: [11, 13, 15, 17, 19, 21, 24, 28, 32, 37, 42] },
  { id: '10-28-12s', cogs: [10, 11, 12, 13, 14, 15, 16, 17, 19, 21, 24, 28] },
  { id: '11-30-12s', cogs: [11, 12, 13, 14, 15, 16, 17, 19, 21, 24, 27, 30] },
  { id: '11-32-12s', cogs: [11, 12, 13, 14, 15, 16, 18, 20, 22, 25, 28, 32] },
  { id: '10-33-12s', cogs: [10, 11, 12, 13, 14, 15, 17, 19, 21, 24, 28, 33] },
  { id: '11-34-12s', cogs: [11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34] },
  { id: '10-36-12s', cogs: [10, 11, 12, 13, 15, 17, 19, 21, 24, 28, 32, 36] },
  { id: '11-36-12s', cogs: [11, 12, 13, 14, 15, 17, 19, 21, 24, 28, 32, 36] },
  { id: '10-44-12s', cogs: [10, 11, 13, 15, 17, 19, 21, 24, 28, 32, 38, 44] },
  { id: '10-45-12s', cogs: [10, 12, 14, 16, 18, 21, 24, 28, 32, 36, 40, 45] },
  { id: '10-51-12s', cogs: [10, 12, 14, 16, 18, 21, 24, 28, 33, 39, 45, 51] },
  { id: '10-52-12s', cogs: [10, 12, 14, 16, 18, 21, 24, 28, 32, 36, 42, 52] },
  { id: '10-46-13s', cogs: [10, 11, 12, 13, 15, 17, 19, 21, 24, 28, 32, 38, 46] },
  { id: '10-50-13s', cogs: [10, 11, 12, 13, 15, 17, 19, 22, 25, 29, 34, 41, 50] },
  { id: '10-52-13s', cogs: [10, 11, 12, 14, 16, 18, 21, 24, 28, 32, 37, 44, 52] },
  { id: '11-50-13s', cogs: [11, 12, 13, 15, 17, 19, 21, 24, 28, 32, 37, 43, 50] },
  { id: '10-52-14s', cogs: [10, 11, 12, 13, 14, 16, 18, 20, 23, 27, 31, 36, 43, 52] },
]

function presetWheel(rimId: WheelConfig['rimId'], tireWidthMm: number): WheelConfig {
  return { rimId, tireWidthMm, customCircumferenceMm: null }
}

export const BIKE_GEARING_PRESETS: readonly BikeGearingPreset[] = [
  {
    id: 'road-compact-2x',
    drivetrainMode: '2x',
    chainrings: [50, 34],
    cogs: [11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34],
    wheel: presetWheel('700c', 28),
  },
  {
    id: 'road-race-2x',
    drivetrainMode: '2x',
    chainrings: [52, 36],
    cogs: [11, 12, 13, 14, 15, 16, 17, 19, 21, 24, 27, 30],
    wheel: presetWheel('700c', 28),
  },
  {
    id: 'road-1x-13s',
    drivetrainMode: '1x',
    chainrings: [48],
    cogs: [10, 11, 12, 13, 15, 17, 19, 21, 24, 28, 32, 38, 46],
    wheel: presetWheel('700c', 30),
  },
  {
    id: 'aero-1x-14s',
    drivetrainMode: '1x',
    chainrings: [50],
    cogs: [10, 11, 12, 13, 14, 16, 18, 20, 23, 27, 31, 36, 43, 52],
    wheel: presetWheel('700c', 28),
  },
  {
    id: 'gravel-1x',
    drivetrainMode: '1x',
    chainrings: [42],
    cogs: [10, 12, 14, 16, 18, 21, 24, 28, 32, 36, 40, 45],
    wheel: presetWheel('700c', 40),
  },
  {
    id: 'gravel-subcompact-2x',
    drivetrainMode: '2x',
    chainrings: [46, 30],
    cogs: [11, 12, 13, 15, 17, 19, 21, 24, 28, 32, 36],
    wheel: presetWheel('650b', 47),
  },
  {
    id: 'mtb-1x-eagle',
    drivetrainMode: '1x',
    chainrings: [32],
    cogs: [10, 12, 14, 16, 18, 21, 24, 28, 32, 36, 42, 52],
    wheel: presetWheel('700c', 57),
  },
  {
    id: 'touring-3x',
    drivetrainMode: '3x',
    chainrings: [48, 36, 26],
    cogs: [11, 13, 15, 17, 20, 23, 26, 30, 34],
    wheel: presetWheel('700c', 38),
  },
  {
    id: 'folding-406-1x',
    drivetrainMode: '1x',
    chainrings: [53],
    cogs: [11, 12, 13, 14, 15, 17, 19, 21, 24, 28],
    wheel: presetWheel('20-406', 35),
  },
  {
    id: 'folding-451-2x',
    drivetrainMode: '2x',
    chainrings: [53, 39],
    cogs: [11, 12, 13, 14, 15, 17, 19, 21, 23, 25, 28],
    wheel: presetWheel('20-451', 28),
  },
  {
    id: 'brompton-349-1x',
    drivetrainMode: '1x',
    chainrings: [50],
    cogs: [11, 13, 15, 18, 21, 24, 28],
    wheel: presetWheel('16-349', 35),
  },
]

export const DEFAULT_GEARING_CONFIG: GearingConfiguration = {
  drivetrainMode: '2x',
  chainrings: [50, 34],
  cogs: [...DEFAULT_COGS],
  wheel: { ...DEFAULT_REFERENCE_WHEEL },
  referenceWheel: { ...DEFAULT_REFERENCE_WHEEL },
  cadenceRpm: 90,
  cadenceMinRpm: 80,
  cadenceMaxRpm: 100,
  compareCadencesRpm: [...DEFAULT_COMPARE_CADENCES],
  speedUnit: 'kmh',
  dimCrossChain: true,
  climbing: { ...DEFAULT_CLIMBING_CONFIG },
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isDrivetrainMode(value: unknown): value is DrivetrainMode {
  return value === '1x' || value === '2x' || value === '3x'
}

function isSpeedUnit(value: unknown): value is SpeedUnit {
  return value === 'kmh' || value === 'mph'
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function modeRingCount(mode: DrivetrainMode): number {
  return mode === '3x' ? 3 : mode === '2x' ? 2 : 1
}

function hasFiniteNumber(values: readonly unknown[]): boolean {
  return values.some(isFiniteNumber)
}

export function sanitizeChainrings(rings: unknown, mode: DrivetrainMode): number[] {
  const target = modeRingCount(mode)
  const raw = Array.isArray(rings) ? rings : []
  const normalized = raw
    .filter(isFiniteNumber)
    .map((value) => clamp(Math.round(value), CHAINRING_BOUNDS.min, CHAINRING_BOUNDS.max))
  const unique = Array.from(new Set(normalized)).sort((a, b) => b - a)

  if (unique.length >= target) return unique.slice(0, target)

  const used = new Set(unique)
  const template = CHAINRING_FALLBACKS[mode] ?? CHAINRING_FALLBACKS['1x']
  for (const candidate of template) {
    if (used.size >= target) break
    const clamped = clamp(
      Math.round(candidate),
      CHAINRING_BOUNDS.min,
      CHAINRING_BOUNDS.max,
    )
    if (!used.has(clamped)) used.add(clamped)
  }

  return Array.from(used).sort((a, b) => b - a).slice(0, target)
}

export function sanitizeCogs(cogs: unknown): number[] {
  const raw = Array.isArray(cogs) ? cogs : []
  const normalized = raw
    .filter(isFiniteNumber)
    .map((value) => clamp(Math.round(value), COG_BOUNDS.min, COG_BOUNDS.max))
  const unique = Array.from(new Set(normalized)).sort((a, b) => a - b)

  if (unique.length === 0) return [...DEFAULT_COGS]
  return unique.slice(0, CASSETTE_SPEED_BOUNDS.max)
}

export function parseCassetteText(input: string): CassetteParseResult {
  const trimmed = typeof input === 'string' ? input.trim() : ''
  if (trimmed.length === 0) return { ok: false, errorCode: 'EMPTY' }

  const tokens = trimmed.split(/[\s,;/]+/).filter((token) => token.length > 0)
  if (tokens.length === 0) return { ok: false, errorCode: 'EMPTY' }

  const values: number[] = []
  for (const token of tokens) {
    if (!/^-?\d+$/.test(token)) return { ok: false, errorCode: 'INVALID_TOKEN' }
    values.push(Number(token))
  }

  for (const value of values) {
    if (!Number.isFinite(value) || value < COG_BOUNDS.min || value > COG_BOUNDS.max) {
      return { ok: false, errorCode: 'OUT_OF_RANGE' }
    }
  }

  const unique = Array.from(new Set(values)).sort((a, b) => a - b)
  if (unique.length > CASSETTE_SPEED_BOUNDS.max) {
    return { ok: false, errorCode: 'TOO_MANY_COGS' }
  }

  return { ok: true, cogs: unique }
}

export function generateGeometricCassette(speeds: number, minCog: number, maxCog: number): number[] {
  const clampCog = (value: number, fallback: number): number =>
    isFiniteNumber(value)
      ? clamp(Math.round(value), COG_BOUNDS.min, COG_BOUNDS.max)
      : fallback

  let low = clampCog(minCog, 11)
  let high = clampCog(maxCog, 34)
  if (low > high) {
    const swapped = low
    low = high
    high = swapped
  }

  const maxSpeeds = Math.min(CASSETTE_SPEED_BOUNDS.max, high - low + 1)
  const rawSpeeds = isFiniteNumber(speeds) ? Math.round(speeds) : maxSpeeds
  const k = clamp(rawSpeeds, CASSETTE_SPEED_BOUNDS.min, maxSpeeds)

  if (k === 1) return [low]

  const result = new Array<number>(k)
  result[0] = low
  result[k - 1] = high
  const ratio = high / low
  for (let index = 1; index <= k - 2; index += 1) {
    const target = low * Math.pow(ratio, index / (k - 1))
    const lowerBound = result[index - 1] + 1
    const upperBound = high - (k - 1 - index)
    result[index] = Math.min(upperBound, Math.max(lowerBound, Math.round(target)))
  }
  return result
}

export function sanitizeCompareCadences(
  input: unknown,
  fallback: readonly number[] = DEFAULT_GEARING_CONFIG.compareCadencesRpm,
): number[] {
  const source = Array.isArray(input) ? input : Array.isArray(fallback) ? fallback : []
  const normalized = source
    .filter(isFiniteNumber)
    .map((value) => clamp(Math.round(value), MIN_CADENCE_RPM, MAX_CADENCE_RPM))
  const unique: number[] = []
  for (const value of normalized) {
    if (!unique.includes(value)) unique.push(value)
  }
  return unique.slice(0, MAX_COMPARE_CADENCES)
}

export function splitCompareCadenceSlots(
  cadences: readonly number[],
): [number | null, number | null] {
  const sanitized = sanitizeCompareCadences(cadences)
  return [sanitized[0] ?? null, sanitized[1] ?? null]
}

export function cloneGearingConfig(config: GearingConfiguration): GearingConfiguration {
  return {
    drivetrainMode: config.drivetrainMode,
    chainrings: [...config.chainrings],
    cogs: [...config.cogs],
    wheel: { ...config.wheel },
    referenceWheel: { ...config.referenceWheel },
    cadenceRpm: config.cadenceRpm,
    cadenceMinRpm: config.cadenceMinRpm,
    cadenceMaxRpm: config.cadenceMaxRpm,
    compareCadencesRpm: [...config.compareCadencesRpm],
    speedUnit: config.speedUnit,
    dimCrossChain: config.dimCrossChain,
    climbing: cloneClimbingConfig(config.climbing),
  }
}

function normalizeCadence(value: unknown, fallback: number): number {
  const resolved = isFiniteNumber(value) ? value : fallback
  return clamp(resolved, MIN_CADENCE_RPM, MAX_CADENCE_RPM)
}

export function normalizeGearingConfig(
  input: unknown,
  fallback: GearingConfiguration = DEFAULT_GEARING_CONFIG,
): GearingConfiguration {
  const source = isRecord(input) ? input : {}
  const base = fallback

  const drivetrainMode = isDrivetrainMode(source.drivetrainMode)
    ? source.drivetrainMode
    : base.drivetrainMode

  const ringsSource =
    Array.isArray(source.chainrings) && hasFiniteNumber(source.chainrings)
      ? source.chainrings
      : base.chainrings
  const chainrings = sanitizeChainrings(ringsSource, drivetrainMode)

  const cogsSource =
    Array.isArray(source.cogs) && hasFiniteNumber(source.cogs) ? source.cogs : base.cogs
  const cogs = sanitizeCogs(cogsSource)

  const wheel = sanitizeWheelConfig(
    isRecord(source.wheel) ? source.wheel : base.wheel,
    base.wheel,
  )
  const referenceWheel = sanitizeWheelConfig(
    isRecord(source.referenceWheel) ? source.referenceWheel : base.referenceWheel,
    base.referenceWheel,
  )

  const cadenceRpm = normalizeCadence(source.cadenceRpm, base.cadenceRpm)
  let cadenceMinRpm = normalizeCadence(source.cadenceMinRpm, base.cadenceMinRpm)
  let cadenceMaxRpm = normalizeCadence(source.cadenceMaxRpm, base.cadenceMaxRpm)
  if (cadenceMinRpm > cadenceMaxRpm) {
    const swapped = cadenceMinRpm
    cadenceMinRpm = cadenceMaxRpm
    cadenceMaxRpm = swapped
  }

  const compareCadencesSource = Array.isArray(source.compareCadencesRpm)
    ? source.compareCadencesRpm
    : base.compareCadencesRpm
  const compareCadencesRpm = sanitizeCompareCadences(
    compareCadencesSource,
    base.compareCadencesRpm,
  )

  const speedUnit = isSpeedUnit(source.speedUnit) ? source.speedUnit : base.speedUnit
  const dimCrossChain =
    typeof source.dimCrossChain === 'boolean' ? source.dimCrossChain : base.dimCrossChain
  const climbing = sanitizeClimbingConfig(source.climbing, base.climbing)

  return {
    drivetrainMode,
    chainrings,
    cogs,
    wheel,
    referenceWheel,
    cadenceRpm,
    cadenceMinRpm,
    cadenceMaxRpm,
    compareCadencesRpm,
    speedUnit,
    dimCrossChain,
    climbing,
  }
}

function sameNumberArray(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] !== b[index]) return false
  }
  return true
}

function sameWheel(a: WheelConfig, b: WheelConfig): boolean {
  return (
    a.rimId === b.rimId &&
    a.tireWidthMm === b.tireWidthMm &&
    a.customCircumferenceMm === b.customCircumferenceMm
  )
}

export function matchBikePresetId(config: GearingConfiguration): BikePresetId | null {
  const normalized = normalizeGearingConfig(config)
  for (const preset of BIKE_GEARING_PRESETS) {
    if (preset.drivetrainMode !== normalized.drivetrainMode) continue
    if (!sameNumberArray(preset.chainrings, normalized.chainrings)) continue
    if (!sameNumberArray(preset.cogs, normalized.cogs)) continue
    if (!sameWheel(preset.wheel, normalized.wheel)) continue
    return preset.id
  }
  return null
}

export function matchCassettePresetId(cogs: readonly number[]): CassettePresetId | null {
  const normalized = sanitizeCogs(cogs)
  for (const preset of CASSETTE_PRESETS) {
    if (sameNumberArray(preset.cogs, normalized)) return preset.id
  }
  return null
}

