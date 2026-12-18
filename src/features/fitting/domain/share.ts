import {
  CONTROL_SECTIONS,
  DEFAULT_CONFIGURATION,
  LEGACY_DEFAULT_COCKPIT,
  LEGACY_DEFAULT_FRAME,
  cloneConfiguration,
  getParameter,
  isLegacyConfigurationSource,
  migrateLegacyConfiguration,
  setParameter,
} from './configuration'
import type {
  BikeConfiguration,
  ControlPath,
  FittingExportPayload,
  LegacyCockpitConfig,
  LegacyFrameConfig,
} from './types'

export const SHARE_FORMAT = 'cycle-kit/fitting@2' as const
export const LEGACY_SHARE_FORMAT = 'cycle-kit/fitting@1' as const
/** Backward-compatible alias for the current share format. */
export const FITTING_FORMAT = SHARE_FORMAT

export type FittingImportErrorCode = 'INVALID_JSON' | 'NO_VALID_PARAMETERS'

export type FittingImportResult =
  | { ok: true; configuration: BikeConfiguration; importedCount: number }
  | { ok: false; errorCode: FittingImportErrorCode }

const ALL_CONTROLS = CONTROL_SECTIONS.flatMap((section) => section.controls)
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/

const LEGACY_FRAME_KEYS = [
  'stack',
  'reach',
  'hta',
  'sta',
  'seatTube',
  'cs',
  'bbDrop',
  'htLen',
  'forkRake',
] as const satisfies readonly (keyof LegacyFrameConfig)[]

const LEGACY_COCKPIT_KEYS = [
  'steerer',
  'spacers',
  'stemLen',
  'stemAng',
  'barReach',
  'barDrop',
] as const satisfies readonly (keyof LegacyCockpitConfig)[]

const LEGACY_QUERY_KEYS = ['frame.stack', 'frame.reach', 'cockpit.steerer'] as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function hasOwn(source: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(source, key)
}

function readRawParameter(source: Record<string, unknown> | undefined, path: ControlPath): unknown {
  if (!source) return undefined
  const separator = path.indexOf('.')
  const group = source[path.slice(0, separator)]
  if (!isRecord(group)) return undefined
  return group[path.slice(separator + 1)]
}

function countLegacyNumericInputs(source: Record<string, unknown>): number {
  let count = 0
  const frame = isRecord(source.frame) ? source.frame : undefined
  if (frame) {
    for (const key of LEGACY_FRAME_KEYS) {
      if (typeof frame[key] === 'number' && Number.isFinite(frame[key])) count += 1
    }
  }
  const cockpit = isRecord(source.cockpit) ? source.cockpit : undefined
  if (cockpit) {
    for (const key of LEGACY_COCKPIT_KEYS) {
      if (typeof cockpit[key] === 'number' && Number.isFinite(cockpit[key])) count += 1
    }
  }
  for (const control of ALL_CONTROLS) {
    const separator = control.path.indexOf('.')
    const groupName = control.path.slice(0, separator)
    if (groupName !== 'saddle' && groupName !== 'drivetrain' && groupName !== 'rider') continue
    const value = readRawParameter(source, control.path)
    if (typeof value === 'number' && Number.isFinite(value)) count += 1
  }
  return count
}

function parseV2Candidate(source: Record<string, unknown>): {
  configuration: BikeConfiguration
  importedCount: number
} {
  const configuration = cloneConfiguration()
  let importedCount = 0

  for (const control of ALL_CONTROLS) {
    const value = readRawParameter(source, control.path)
    if (typeof value === 'number' && Number.isFinite(value)) {
      setParameter(configuration, control.path, value)
      importedCount += 1
    }
  }

  return { configuration, importedCount }
}

function parseLegacyCandidate(source: Record<string, unknown>): FittingImportResult {
  const configuration = migrateLegacyConfiguration(source)
  if (!configuration) return { ok: false, errorCode: 'NO_VALID_PARAMETERS' }
  const importedCount = countLegacyNumericInputs(source)
  if (importedCount === 0) return { ok: false, errorCode: 'NO_VALID_PARAMETERS' }
  return { ok: true, configuration, importedCount }
}

export function serializeConfigurationJson(configuration: BikeConfiguration): string {
  const payload: FittingExportPayload = {
    format: SHARE_FORMAT,
    configuration,
  }
  return `${JSON.stringify(payload, null, 2)}\n`
}

/** Backward-compatible alias for {@link serializeConfigurationJson}. */
export function serializeFittingJson(configuration: BikeConfiguration): string {
  return serializeConfigurationJson(configuration)
}

export function parseConfigurationJson(rawText: string): FittingImportResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawText)
  } catch {
    return { ok: false, errorCode: 'INVALID_JSON' }
  }

  const root = isRecord(parsed) ? parsed : undefined
  const hasFormat = root !== undefined && hasOwn(root, 'format')
  if (hasFormat && root.format !== SHARE_FORMAT && root.format !== LEGACY_SHARE_FORMAT) {
    return { ok: false, errorCode: 'INVALID_JSON' }
  }
  const format = hasFormat ? root.format : undefined
  const candidate = root && root.configuration != null ? root.configuration : parsed
  const source = isRecord(candidate) ? candidate : undefined
  if (!source) return { ok: false, errorCode: 'NO_VALID_PARAMETERS' }

  if (format === LEGACY_SHARE_FORMAT) {
    return parseLegacyCandidate(source)
  }
  if (format === undefined && isLegacyConfigurationSource(source)) {
    return parseLegacyCandidate(source)
  }

  const { configuration, importedCount } = parseV2Candidate(source)
  if (importedCount === 0) {
    return { ok: false, errorCode: 'NO_VALID_PARAMETERS' }
  }
  return { ok: true, configuration, importedCount }
}

/** Backward-compatible alias for {@link parseConfigurationJson}. */
export function parseFittingJson(rawText: string): FittingImportResult {
  return parseConfigurationJson(rawText)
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

/** Encode only the parameters that differ from defaults as UTF-8 base64url JSON. */
export function encodeConfigToQuery(configuration: BikeConfiguration): string {
  const payload: { v: 2 } & Partial<Record<ControlPath, number>> = { v: 2 }
  for (const control of ALL_CONTROLS) {
    const value = getParameter(configuration, control.path)
    if (value !== getParameter(DEFAULT_CONFIGURATION, control.path)) {
      payload[control.path] = value
    }
  }
  const bytes = new TextEncoder().encode(JSON.stringify(payload))
  return bytesToBase64Url(bytes)
}

const V2_ONLY_QUERY_KEYS = ['frame.forkLen', 'frame.downTubeLen'] as const

function hasLegacyQueryKeys(parsed: Record<string, unknown>): boolean {
  return LEGACY_QUERY_KEYS.some((key) => hasOwn(parsed, key))
}

function decodeV2Query(parsed: Record<string, unknown>): BikeConfiguration | null {
  const configuration = cloneConfiguration()
  let applied = 0
  for (const control of ALL_CONTROLS) {
    const value = parsed[control.path]
    if (typeof value === 'number' && Number.isFinite(value)) {
      setParameter(configuration, control.path, value)
      applied += 1
    }
  }

  const hasUnknownControlKeys = Object.keys(parsed).some(
    (key) => key !== 'v' && key !== 'format',
  )
  if (applied === 0 && hasUnknownControlKeys) return null
  return configuration
}

function decodeLegacyQuery(parsed: Record<string, unknown>): BikeConfiguration | null {
  let applied = 0
  const legacyFrame: LegacyFrameConfig = { ...LEGACY_DEFAULT_FRAME }
  const legacyCockpit: LegacyCockpitConfig = { ...LEGACY_DEFAULT_COCKPIT }
  const legacySource: Record<string, unknown> = {
    frame: legacyFrame,
    cockpit: legacyCockpit,
  }

  const readFlat = (key: string): number | undefined => {
    const value = parsed[key]
    if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
    applied += 1
    return value
  }

  for (const key of LEGACY_FRAME_KEYS) {
    const value = readFlat(`frame.${key}`)
    if (value !== undefined) legacyFrame[key] = value
  }
  for (const key of LEGACY_COCKPIT_KEYS) {
    const value = readFlat(`cockpit.${key}`)
    if (value !== undefined) legacyCockpit[key] = value
  }
  for (const control of ALL_CONTROLS) {
    const separator = control.path.indexOf('.')
    const groupName = control.path.slice(0, separator)
    if (groupName !== 'saddle' && groupName !== 'drivetrain' && groupName !== 'rider') continue
    const value = readFlat(control.path)
    if (value === undefined) continue
    const existing = isRecord(legacySource[groupName]) ? legacySource[groupName] : {}
    legacySource[groupName] = {
      ...(existing as Record<string, unknown>),
      [control.path.slice(separator + 1)]: value,
    }
  }

  if (applied === 0 && Object.keys(parsed).length > 0) return null
  return migrateLegacyConfiguration(legacySource)
}

export function decodeConfigFromQuery(encoded: string): BikeConfiguration | null {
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
  if (
    hasOwn(parsed, 'format') &&
    parsed.format !== SHARE_FORMAT &&
    parsed.format !== LEGACY_SHARE_FORMAT
  ) {
    return null
  }

  if (hasOwn(parsed, 'v')) {
    if (parsed.v !== 2) return null
    return decodeV2Query(parsed)
  }

  if (V2_ONLY_QUERY_KEYS.some((key) => hasOwn(parsed, key))) {
    return decodeV2Query(parsed)
  }

  if (parsed.format === SHARE_FORMAT) {
    return decodeV2Query(parsed)
  }

  if (hasLegacyQueryKeys(parsed) || parsed.format === LEGACY_SHARE_FORMAT) {
    return decodeLegacyQuery(parsed)
  }

  // Unmarked maps without v2-only keys are treated as legacy v1 queries over
  // the v1 defaults, so old links like { "cockpit.spacers": 25 } migrate with
  // the legacy steerer exposure intact.
  return decodeLegacyQuery(parsed)
}
