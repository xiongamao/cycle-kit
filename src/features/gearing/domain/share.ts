import {
  DEFAULT_CLIMBING_CONFIG,
  LEGACY_CLIMBING_DEFAULTS,
  hasValidClimbingField,
  isClimbingEffortMode,
  sanitizeClimbingConfig,
} from './climbing'
import {
  DEFAULT_GEARING_CONFIG,
  cloneGearingConfig,
  normalizeGearingConfig,
} from './drivetrains'
import type {
  GearingConfiguration,
  GearingExportPayload,
  GearingImportResult,
  WheelConfig,
} from './types'
import { isRimStandardId } from './wheels'

export const GEARING_SHARE_FORMAT = 'cycle-kit/gearing@1' as const

const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/

const GEARING_CONFIG_KEYS = [
  'drivetrainMode',
  'chainrings',
  'cogs',
  'wheel',
  'referenceWheel',
  'cadenceRpm',
  'cadenceMinRpm',
  'cadenceMaxRpm',
  'compareCadencesRpm',
  'speedUnit',
  'dimCrossChain',
  'climbing',
] as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function hasOwn(source: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(source, key)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function hasValidToothEntry(value: unknown): boolean {
  return Array.isArray(value) && value.some(isFiniteNumber)
}

function hasValidCompareCadencesField(value: unknown): boolean {
  if (!Array.isArray(value)) return false
  return value.length === 0 || value.some(isFiniteNumber)
}

function hasValidWheelField(value: unknown): boolean {
  if (!isRecord(value)) return false
  if (isRimStandardId(value.rimId)) return true
  if (isFiniteNumber(value.tireWidthMm)) return true
  return value.customCircumferenceMm === null || isFiniteNumber(value.customCircumferenceMm)
}

function hasValidConfigurationField(source: Record<string, unknown>): boolean {
  return (
    source.drivetrainMode === '1x' ||
    source.drivetrainMode === '2x' ||
    source.drivetrainMode === '3x' ||
    hasValidToothEntry(source.chainrings) ||
    hasValidToothEntry(source.cogs) ||
    hasValidWheelField(source.wheel) ||
    hasValidWheelField(source.referenceWheel) ||
    isFiniteNumber(source.cadenceRpm) ||
    isFiniteNumber(source.cadenceMinRpm) ||
    isFiniteNumber(source.cadenceMaxRpm) ||
    hasValidCompareCadencesField(source.compareCadencesRpm) ||
    source.speedUnit === 'kmh' ||
    source.speedUnit === 'mph' ||
    typeof source.dimCrossChain === 'boolean' ||
    hasValidClimbingField(source.climbing)
  )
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

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = ''
  const chunkSize = 0x2000
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize))
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function base64UrlToBytes(encoded: string): Uint8Array | null {
  if (!encoded || !BASE64URL_PATTERN.test(encoded) || encoded.length % 4 === 1) return null
  const padded = encoded
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(encoded.length / 4) * 4, '=')
  try {
    const binary = atob(padded)
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index)
    }
    return bytes
  } catch {
    return null
  }
}

export function serializeGearingJson(
  config: GearingConfiguration,
  exportedAt?: string,
): string {
  const payload: GearingExportPayload = {
    format: GEARING_SHARE_FORMAT,
    exportedAt: exportedAt ?? new Date().toISOString(),
    configuration: normalizeGearingConfig(config, DEFAULT_GEARING_CONFIG),
  }
  return `${JSON.stringify(payload, null, 2)}\n`
}

export function parseGearingJson(raw: string): GearingImportResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { ok: false, errorCode: 'INVALID_JSON' }
  }

  if (!isRecord(parsed)) {
    return { ok: false, errorCode: 'NO_VALID_PARAMETERS' }
  }

  if (hasOwn(parsed, 'format') && parsed.format !== GEARING_SHARE_FORMAT) {
    return { ok: false, errorCode: 'UNSUPPORTED_FORMAT' }
  }

  const candidate = parsed.configuration != null ? parsed.configuration : parsed
  if (!isRecord(candidate)) {
    return { ok: false, errorCode: 'NO_VALID_PARAMETERS' }
  }
  if (!hasValidConfigurationField(candidate)) {
    return { ok: false, errorCode: 'NO_VALID_PARAMETERS' }
  }

  return {
    ok: true,
    configuration: normalizeGearingConfig(candidate, DEFAULT_GEARING_CONFIG),
  }
}

export function encodeGearingToQuery(config: GearingConfiguration): string {
  const normalized = normalizeGearingConfig(config, DEFAULT_GEARING_CONFIG)
  const payload: Record<string, unknown> = { v: 1 }

  if (normalized.drivetrainMode !== DEFAULT_GEARING_CONFIG.drivetrainMode) {
    payload.drivetrainMode = normalized.drivetrainMode
  }
  if (!sameNumberArray(normalized.chainrings, DEFAULT_GEARING_CONFIG.chainrings)) {
    payload.chainrings = [...normalized.chainrings]
  }
  if (!sameNumberArray(normalized.cogs, DEFAULT_GEARING_CONFIG.cogs)) {
    payload.cogs = [...normalized.cogs]
  }
  if (!sameWheel(normalized.wheel, DEFAULT_GEARING_CONFIG.wheel)) {
    payload.wheel = { ...normalized.wheel }
  }
  if (!sameWheel(normalized.referenceWheel, DEFAULT_GEARING_CONFIG.referenceWheel)) {
    payload.referenceWheel = { ...normalized.referenceWheel }
  }
  if (normalized.cadenceRpm !== DEFAULT_GEARING_CONFIG.cadenceRpm) {
    payload.cadenceRpm = normalized.cadenceRpm
  }
  if (normalized.cadenceMinRpm !== DEFAULT_GEARING_CONFIG.cadenceMinRpm) {
    payload.cadenceMinRpm = normalized.cadenceMinRpm
  }
  if (normalized.cadenceMaxRpm !== DEFAULT_GEARING_CONFIG.cadenceMaxRpm) {
    payload.cadenceMaxRpm = normalized.cadenceMaxRpm
  }
  if (!sameNumberArray(normalized.compareCadencesRpm, DEFAULT_GEARING_CONFIG.compareCadencesRpm)) {
    payload.compareCadencesRpm = [...normalized.compareCadencesRpm]
  }
  if (normalized.speedUnit !== DEFAULT_GEARING_CONFIG.speedUnit) {
    payload.speedUnit = normalized.speedUnit
  }
  if (normalized.dimCrossChain !== DEFAULT_GEARING_CONFIG.dimCrossChain) {
    payload.dimCrossChain = normalized.dimCrossChain
  }

  const climbingDiff: Record<string, unknown> = {}
  const climbing = normalized.climbing
  const defaultClimbing = DEFAULT_CLIMBING_CONFIG
  if (climbing.gradientPct !== defaultClimbing.gradientPct) {
    climbingDiff.gradientPct = climbing.gradientPct
  }
  if (climbing.effortMode !== defaultClimbing.effortMode) {
    climbingDiff.effortMode = climbing.effortMode
  }
  if (climbing.riderWPerKg !== defaultClimbing.riderWPerKg) {
    climbingDiff.riderWPerKg = climbing.riderWPerKg
  }
  if (climbing.flatCruiseKmh !== defaultClimbing.flatCruiseKmh) {
    climbingDiff.flatCruiseKmh = climbing.flatCruiseKmh
  }
  if (climbing.customPowerW !== defaultClimbing.customPowerW) {
    climbingDiff.customPowerW = climbing.customPowerW
  }
  if (climbing.targetCadenceRpm !== defaultClimbing.targetCadenceRpm) {
    climbingDiff.targetCadenceRpm = climbing.targetCadenceRpm
  }
  if (climbing.riderWeightKg !== defaultClimbing.riderWeightKg) {
    climbingDiff.riderWeightKg = climbing.riderWeightKg
  }
  if (climbing.bikeWeightKg !== defaultClimbing.bikeWeightKg) {
    climbingDiff.bikeWeightKg = climbing.bikeWeightKg
  }
  if (climbing.surface !== defaultClimbing.surface) {
    climbingDiff.surface = climbing.surface
  }
  if (climbing.crankLengthMm !== defaultClimbing.crankLengthMm) {
    climbingDiff.crankLengthMm = climbing.crankLengthMm
  }
  if (Object.keys(climbingDiff).length > 0) {
    climbingDiff.effortMode = climbing.effortMode
    if (climbing.effortMode === 'wPerKg') {
      climbingDiff.riderWPerKg = climbing.riderWPerKg
    } else if (climbing.effortMode === 'flatSpeed') {
      climbingDiff.flatCruiseKmh = climbing.flatCruiseKmh
    } else {
      climbingDiff.customPowerW = climbing.customPowerW
    }
    payload.climbing = climbingDiff
  }

  const bytes = new TextEncoder().encode(JSON.stringify(payload))
  return bytesToBase64Url(bytes)
}

export function decodeGearingFromQuery(encoded: string): GearingConfiguration | null {
  const bytes = base64UrlToBytes(encoded)
  if (!bytes) return null

  let json: string
  try {
    json = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return null
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    return null
  }

  if (!isRecord(parsed)) return null
  if (parsed.v !== 1) return null
  if (hasOwn(parsed, 'format') && parsed.format !== GEARING_SHARE_FORMAT) return null

  const candidate: Record<string, unknown> = {}
  for (const key of GEARING_CONFIG_KEYS) {
    if (hasOwn(parsed, key)) candidate[key] = parsed[key]
  }
  if (Object.keys(candidate).length > 0 && !hasValidConfigurationField(candidate)) {
    return null
  }

  if (isRecord(candidate.climbing)) {
    const rawClimbing = candidate.climbing
    const useLegacyWattsFallback =
      rawClimbing.effortMode === 'watts' && !isFiniteNumber(rawClimbing.customPowerW)
    const useLegacyFlatFallback =
      !isClimbingEffortMode(rawClimbing.effortMode) &&
      !isFiniteNumber(rawClimbing.riderWPerKg)
    if (useLegacyWattsFallback || useLegacyFlatFallback) {
      candidate.climbing = sanitizeClimbingConfig(rawClimbing, LEGACY_CLIMBING_DEFAULTS)
    }
  }

  return normalizeGearingConfig(candidate, cloneGearingConfig(DEFAULT_GEARING_CONFIG))
}
