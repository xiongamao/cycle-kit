import { describe, expect, it } from 'vitest'
import {
  FITTING_FORMAT,
  cloneConfiguration,
  createPresetConfiguration,
  decodeConfigFromQuery,
  encodeConfigToQuery,
  parseFittingJson,
  serializeFittingJson,
  withParameter,
} from '@/features/fitting/domain'
import type { BikeConfiguration } from '@/features/fitting/domain'

function toBase64Url(text: string): string {
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

describe('fitting share codec', () => {
  it('serializes and parses cycle-kit/fitting@1 JSON round-trip', () => {
    const configuration = withParameter(
      withParameter(createPresetConfiguration('madrid-510'), 'frame.stack', 535.4),
      'rider.torsoAng',
      42,
    )
    const raw = serializeFittingJson(configuration)

    expect(raw.endsWith('\n')).toBe(true)
    const payload = JSON.parse(raw) as { format: string; configuration: BikeConfiguration }
    expect(FITTING_FORMAT).toBe('cycle-kit/fitting@1')
    expect(payload).toEqual({ format: 'cycle-kit/fitting@1', configuration })

    expect(parseFittingJson(raw)).toEqual({
      ok: true,
      configuration,
      importedCount: 24,
    })
  })

  it('imports partial raw configuration objects and clamps out-of-range values', () => {
    const raw = JSON.stringify({
      frame: { stack: 999.123456, reach: 300, unknownField: 5 },
      saddle: { setback: -100 },
      rider: { torsoAng: 40, upperArm: '335' },
    })
    const result = parseFittingJson(raw)
    expect(result.ok).toBe(true)
    if (!result.ok) return

    expect(result.importedCount).toBe(4)
    expect(result.configuration.frame.stack).toBe(620)
    expect(result.configuration.frame.reach).toBe(350)
    expect(result.configuration.saddle.setback).toBe(-40)
    expect(result.configuration.rider.torsoAng).toBe(40)
    expect(result.configuration.rider.upperArm).toBe(335)
    expect(result.configuration.frame.hta).toBe(72.5)
  })

  it('accepts partial payloads wrapped in a configuration property', () => {
    const raw = JSON.stringify({
      format: FITTING_FORMAT,
      configuration: { frame: { stack: 560.7000122070312 } },
    })
    const result = parseFittingJson(raw)
    expect(result.ok).toBe(true)
    if (!result.ok) return

    expect(result.importedCount).toBe(1)
    expect(result.configuration.frame.stack).toBe(560.7)
    expect(result.configuration.frame.reach).toBe(390)
  })

  it('reports INVALID_JSON for malformed text', () => {
    expect(parseFittingJson('{not json')).toEqual({ ok: false, errorCode: 'INVALID_JSON' })
    expect(parseFittingJson('')).toEqual({ ok: false, errorCode: 'INVALID_JSON' })
  })

  it('reports NO_VALID_PARAMETERS for empty or unusable objects', () => {
    const expected = { ok: false, errorCode: 'NO_VALID_PARAMETERS' }
    expect(parseFittingJson('{}')).toEqual(expected)
    expect(parseFittingJson(JSON.stringify({ configuration: {} }))).toEqual(expected)
    expect(parseFittingJson(JSON.stringify({ frame: { stack: 'not-a-number' } }))).toEqual(expected)
    expect(parseFittingJson('[]')).toEqual(expected)
    expect(parseFittingJson('null')).toEqual(expected)
  })

  it('encodes changed parameters as a compact URL-safe query string and decodes them', () => {
    const configuration = withParameter(
      withParameter(createPresetConfiguration('rc500-m'), 'drivetrain.crankAngle', 90),
      'cockpit.stemAng',
      12,
    )
    const encoded = encodeConfigToQuery(configuration)
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(encoded).not.toContain('=')
    expect(decodeConfigFromQuery(encoded)).toEqual(configuration)
  })

  it('round-trips the default configuration through an empty diff', () => {
    const encoded = encodeConfigToQuery(cloneConfiguration())
    expect(encoded).toBe(toBase64Url('{}'))
    expect(encoded).toBe('e30')
    expect(decodeConfigFromQuery(encoded)).toEqual(cloneConfiguration())
  })

  it('applies recognized parameters from a compact diff and ignores unknown keys', () => {
    const encoded = toBase64Url(JSON.stringify({ 'frame.stack': 530, extra: true }))
    const decoded = decodeConfigFromQuery(encoded)
    expect(decoded).not.toBeNull()
    expect(decoded?.frame.stack).toBe(530)
    expect(decoded?.frame.reach).toBe(390)
  })

  it('returns null for malformed or non-configuration query strings', () => {
    const malformed = [
      '',
      'not base64!',
      'a',
      '__8', // invalid UTF-8 bytes
      toBase64Url('[]'),
      toBase64Url('null'),
      toBase64Url('"hello"'),
      toBase64Url(JSON.stringify({ unknown: 1 })),
      toBase64Url(JSON.stringify({ 'frame.stack': 'bad' })),
      toBase64Url(JSON.stringify({ 'frame.stack': null })),
      toBase64Url(JSON.stringify({ frame: { stack: 530 } })),
    ]
    for (const value of malformed) {
      expect(decodeConfigFromQuery(value)).toBeNull()
    }
  })
})
