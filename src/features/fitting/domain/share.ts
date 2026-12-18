import {
  CONTROL_SECTIONS,
  DEFAULT_CONFIGURATION,
  cloneConfiguration,
  getParameter,
  setParameter,
} from './configuration'
import type { BikeConfiguration, ControlPath, FittingExportPayload } from './types'

export const FITTING_FORMAT = 'cycle-kit/fitting@1' as const

export type FittingImportErrorCode = 'INVALID_JSON' | 'NO_VALID_PARAMETERS'

export type FittingImportResult =
  | { ok: true; configuration: BikeConfiguration; importedCount: number }
  | { ok: false; errorCode: FittingImportErrorCode }

const ALL_CONTROLS = CONTROL_SECTIONS.flatMap((section) => section.controls)
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readRawParameter(source: Record<string, unknown> | undefined, path: ControlPath): unknown {
  if (!source) return undefined
  const separator = path.indexOf('.')
  const group = source[path.slice(0, separator)]
  if (!isRecord(group)) return undefined
  return group[path.slice(separator + 1)]
}

export function serializeFittingJson(configuration: BikeConfiguration): string {
  const payload: FittingExportPayload = {
    format: FITTING_FORMAT,
    configuration,
  }
  return `${JSON.stringify(payload, null, 2)}\n`
}

export function parseFittingJson(rawText: string): FittingImportResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawText)
  } catch {
    return { ok: false, errorCode: 'INVALID_JSON' }
  }

  const root = isRecord(parsed) ? parsed : undefined
  if (
    root &&
    Object.prototype.hasOwnProperty.call(root, 'format') &&
    root.format !== FITTING_FORMAT
  ) {
    return { ok: false, errorCode: 'INVALID_JSON' }
  }
  const candidate = root && root.configuration != null ? root.configuration : parsed
  const source = isRecord(candidate) ? candidate : undefined

  const configuration = cloneConfiguration()
  let importedCount = 0

  for (const control of ALL_CONTROLS) {
    const value = readRawParameter(source, control.path)
    if (typeof value === 'number' && Number.isFinite(value)) {
      setParameter(configuration, control.path, value)
      importedCount += 1
    }
  }

  if (importedCount === 0) {
    return { ok: false, errorCode: 'NO_VALID_PARAMETERS' }
  }

  return { ok: true, configuration, importedCount }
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
  const diff: Partial<Record<ControlPath, number>> = {}
  for (const control of ALL_CONTROLS) {
    const value = getParameter(configuration, control.path)
    if (value !== getParameter(DEFAULT_CONFIGURATION, control.path)) {
      diff[control.path] = value
    }
  }
  const bytes = new TextEncoder().encode(JSON.stringify(diff))
  return bytesToBase64Url(bytes)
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
    Object.prototype.hasOwnProperty.call(parsed, 'format') &&
    parsed.format !== FITTING_FORMAT
  ) {
    return null
  }

  const configuration = cloneConfiguration()
  let applied = 0
  for (const control of ALL_CONTROLS) {
    const value = parsed[control.path]
    if (typeof value === 'number' && Number.isFinite(value)) {
      setParameter(configuration, control.path, value)
      applied += 1
    }
  }

  if (applied === 0 && Object.keys(parsed).length > 0) return null
  return configuration
}
