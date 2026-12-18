import { describe, expect, it } from 'vitest'
import {
  DEFAULT_CONFIGURATION,
  FITTING_FORMAT,
  FRAME_PRESETS,
  LEGACY_DEFAULT_COCKPIT,
  LEGACY_DEFAULT_FRAME,
  LEGACY_SHARE_FORMAT,
  SHARE_FORMAT,
  calculateFit,
  cloneConfiguration,
  createPresetConfiguration,
  decodeConfigFromQuery,
  encodeConfigToQuery,
  migrateLegacyConfiguration,
  parseConfigurationJson,
  parseFittingJson,
  serializeConfigurationJson,
  serializeFittingJson,
  withParameter,
} from '@/features/fitting/domain'
import type { BikeConfiguration, LegacyFrameConfig } from '@/features/fitting/domain'

function toBase64Url(text: string): string {
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

const closeTo = (actual: number, expected: number, epsilon = 0.1) => {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(epsilon)
}

function legacyConfiguration(frameOverrides: Partial<LegacyFrameConfig> = {}): BikeConfiguration {
  const base = cloneConfiguration()
  const legacy: Record<string, unknown> = {
    frame: { ...LEGACY_DEFAULT_FRAME, ...frameOverrides },
    cockpit: { ...LEGACY_DEFAULT_COCKPIT },
    saddle: { ...base.saddle },
    drivetrain: { ...base.drivetrain },
    rider: { ...base.rider },
  }
  return legacy as unknown as BikeConfiguration
}

describe('fitting share codec', () => {
  it('serializes and parses cycle-kit/fitting@2 JSON round-trip', () => {
    const configuration = withParameter(
      withParameter(createPresetConfiguration('madrid-510'), 'frame.downTubeLen', 620.4),
      'rider.torsoAng',
      42,
    )
    const raw = serializeConfigurationJson(configuration)

    expect(raw.endsWith('\n')).toBe(true)
    const payload = JSON.parse(raw) as { format: string; configuration: BikeConfiguration }
    expect(SHARE_FORMAT).toBe('cycle-kit/fitting@2')
    expect(LEGACY_SHARE_FORMAT).toBe('cycle-kit/fitting@1')
    expect(FITTING_FORMAT).toBe(SHARE_FORMAT)
    expect(payload).toEqual({ format: 'cycle-kit/fitting@2', configuration })
    expect(serializeFittingJson(configuration)).toBe(raw)

    expect(parseConfigurationJson(raw)).toEqual({
      ok: true,
      configuration,
      importedCount: 23,
    })
    expect(parseFittingJson(raw)).toEqual({ ok: true, configuration, importedCount: 23 })
  })

  it('imports partial raw v2 configuration objects and clamps out-of-range values', () => {
    const raw = JSON.stringify({
      frame: { downTubeLen: 999.123456, forkLen: 300, unknownField: 5 },
      saddle: { setback: -100 },
      rider: { torsoAng: 40, upperArm: '335' },
    })
    const result = parseConfigurationJson(raw)
    expect(result.ok).toBe(true)
    if (!result.ok) return

    expect(result.importedCount).toBe(4)
    expect(result.configuration.frame.downTubeLen).toBe(700)
    expect(result.configuration.frame.forkLen).toBe(350)
    expect(result.configuration.saddle.setback).toBe(-40)
    expect(result.configuration.rider.torsoAng).toBe(40)
    expect(result.configuration.rider.upperArm).toBe(335)
    expect(result.configuration.frame.hta).toBe(72.5)
  })

  it('accepts partial payloads wrapped in a configuration property', () => {
    const raw = JSON.stringify({
      format: SHARE_FORMAT,
      configuration: { frame: { downTubeLen: 620.123456 } },
    })
    const result = parseConfigurationJson(raw)
    expect(result.ok).toBe(true)
    if (!result.ok) return

    expect(result.importedCount).toBe(1)
    expect(result.configuration.frame.downTubeLen).toBe(620.1)
    expect(result.configuration.frame.forkLen).toBe(370.9)
  })

  it('reports INVALID_JSON for malformed text and unknown format strings', () => {
    expect(parseConfigurationJson('{not json')).toEqual({ ok: false, errorCode: 'INVALID_JSON' })
    expect(parseConfigurationJson('')).toEqual({ ok: false, errorCode: 'INVALID_JSON' })
    expect(
      parseConfigurationJson(
        JSON.stringify({
          format: 'cycle-kit/fitting@3',
          configuration: { frame: { downTubeLen: 620 } },
        }),
      ),
    ).toEqual({ ok: false, errorCode: 'INVALID_JSON' })
  })

  it('reports NO_VALID_PARAMETERS for empty or unusable objects', () => {
    const expected = { ok: false, errorCode: 'NO_VALID_PARAMETERS' }
    expect(parseConfigurationJson('{}')).toEqual(expected)
    expect(parseConfigurationJson(JSON.stringify({ configuration: {} }))).toEqual(expected)
    expect(
      parseConfigurationJson(JSON.stringify({ frame: { downTubeLen: 'not-a-number' } })),
    ).toEqual(expected)
    expect(parseConfigurationJson('[]')).toEqual(expected)
    expect(parseConfigurationJson('null')).toEqual(expected)
  })

  it('migrates cycle-kit/fitting@1 JSON losslessly into the mechanical model', () => {
    const legacy = legacyConfiguration({
      stack: 521.8,
      reach: 390.3,
      hta: 72.5,
      sta: 74.5,
      seatTube: 521,
      cs: 405,
      htLen: 120,
    })
    ;(legacy.cockpit as unknown as Record<string, unknown>).spacers = 10
    const raw = JSON.stringify({ format: LEGACY_SHARE_FORMAT, configuration: legacy })
    const result = parseConfigurationJson(raw)
    expect(result.ok).toBe(true)
    if (!result.ok) return

    expect(result.importedCount).toBe(24)
    expect(result.configuration).toEqual(createPresetConfiguration('madrid-510'))
    expect(result.configuration.cockpit.spacers).toBe(40)
    const fit = calculateFit(result.configuration)
    closeTo(fit.frame.stack, 521.8)
    closeTo(fit.frame.reach, 390.3)
  })

  it('migrates partial legacy objects overlaid on v1 defaults and sums steerer + spacers', () => {
    const raw = JSON.stringify({
      frame: { stack: 540, reach: 395 },
      cockpit: { steerer: 25, spacers: 15, stemLen: 90 },
      saddle: { setback: 30 },
    })
    const result = parseConfigurationJson(raw)
    expect(result.ok).toBe(true)
    if (!result.ok) return

    expect(result.importedCount).toBe(6)
    expect(result.configuration.cockpit.spacers).toBe(40)
    expect(result.configuration.cockpit.stemLen).toBe(90)
    expect(result.configuration.saddle.setback).toBe(30)
    expect(result.configuration.frame.sta).toBe(74.5)
    const fit = calculateFit(result.configuration)
    closeTo(fit.frame.stack, 540)
    closeTo(fit.frame.reach, 395)

    const cockpitOnly = parseConfigurationJson(
      JSON.stringify({ cockpit: { steerer: 20, spacers: 5 } }),
    )
    expect(cockpitOnly.ok).toBe(true)
    if (!cockpitOnly.ok) return
    expect(cockpitOnly.importedCount).toBe(2)
    expect(cockpitOnly.configuration.cockpit.spacers).toBe(25)
    expect(cockpitOnly.configuration.frame.forkLen).toBe(370.9)
  })

  it('rejects migrateLegacyConfiguration for non-legacy or empty sources', () => {
    expect(migrateLegacyConfiguration(null)).toBeNull()
    expect(migrateLegacyConfiguration({})).toBeNull()
    expect(migrateLegacyConfiguration({ saddle: { saddleLen: 'bad' } })).toBeNull()
    expect(
      migrateLegacyConfiguration({ frame: { forkLen: 400 } }),
    ).toBeNull()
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

  it('round-trips the default configuration through a versioned empty diff', () => {
    const encoded = encodeConfigToQuery(cloneConfiguration())
    expect(encoded).toBe(toBase64Url(JSON.stringify({ v: 2 })))
    expect(decodeConfigFromQuery(encoded)).toEqual(cloneConfiguration())
  })

  it('versions v2 query diffs with v: 2 and keeps spacers the unified total rise', () => {
    const configuration = withParameter(cloneConfiguration(), 'cockpit.spacers', 25)
    const encoded = encodeConfigToQuery(configuration)
    const padded = encoded
      .replace(/-/g, '+')
      .replace(/_/g, '/')
      .padEnd(Math.ceil(encoded.length / 4) * 4, '=')
    expect(JSON.parse(atob(padded))).toEqual({ v: 2, 'cockpit.spacers': 25 })

    const decoded = decodeConfigFromQuery(encoded)
    expect(decoded).not.toBeNull()
    expect(decoded?.cockpit.spacers).toBe(25)
  })

  it('migrates unmarked legacy queries like cockpit.spacers over v1 defaults', () => {
    const legacySpacers = decodeConfigFromQuery(
      toBase64Url(JSON.stringify({ 'cockpit.spacers': 25 })),
    )
    expect(legacySpacers).not.toBeNull()
    expect(legacySpacers?.cockpit.spacers).toBe(55)
    expect(legacySpacers?.frame.forkLen).toBe(370.9)

    const legacyHtLen = decodeConfigFromQuery(
      toBase64Url(JSON.stringify({ 'frame.htLen': 90 })),
    )
    expect(legacyHtLen).not.toBeNull()
    expect(legacyHtLen?.frame.htLen).toBe(90)
  })

  it('rejects query payloads with an unknown version marker', () => {
    expect(decodeConfigFromQuery(toBase64Url(JSON.stringify({ v: 99 })))).toBeNull()
    expect(decodeConfigFromQuery(toBase64Url(JSON.stringify({ v: '2', 'cockpit.spacers': 25 })))).toBeNull()
  })

  it('applies recognized v2 parameters from a compact diff and ignores unknown keys', () => {
    const encoded = toBase64Url(JSON.stringify({ 'frame.downTubeLen': 620, extra: true }))
    const decoded = decodeConfigFromQuery(encoded)
    expect(decoded).not.toBeNull()
    expect(decoded?.frame.downTubeLen).toBe(620)
    expect(decoded?.frame.forkLen).toBe(370.9)
  })

  it('migrates legacy flattened ?cfg= maps against v1 defaults', () => {
    const legacyMap = toBase64Url(
      JSON.stringify({
        'frame.stack': 560.7,
        'frame.reach': 400,
        'cockpit.steerer': 20,
        'cockpit.spacers': 15,
        'saddle.setback': 10,
        'rider.torsoAng': 42,
      }),
    )
    const decoded = decodeConfigFromQuery(legacyMap)
    expect(decoded).not.toBeNull()
    if (!decoded) return

    expect(decoded.cockpit.spacers).toBe(35)
    expect(decoded.saddle.setback).toBe(10)
    expect(decoded.rider.torsoAng).toBe(42)
    expect(decoded.frame.hta).toBe(72.5)
    const fit = calculateFit(decoded)
    closeTo(fit.frame.stack, 560.7)
    closeTo(fit.frame.reach, 400)
  })

  it('recognizes a legacy steerer key and rejects malformed legacy query values', () => {
    const steererOnly = toBase64Url(JSON.stringify({ 'cockpit.steerer': 20 }))
    const decoded = decodeConfigFromQuery(steererOnly)
    expect(decoded).not.toBeNull()
    expect(decoded?.cockpit.spacers).toBe(30)

    expect(decodeConfigFromQuery(toBase64Url(JSON.stringify({ 'frame.stack': 'bad' })))).toBeNull()
    expect(decodeConfigFromQuery(toBase64Url(JSON.stringify({ 'frame.reach': null })))).toBeNull()
  })

  it('rejects JSON wrappers with an unknown format and foreign-format query payloads', () => {
    const unknownWrapper = JSON.stringify({
      format: 'cycle-kit/fitting@3',
      configuration: { frame: { downTubeLen: 620 } },
    })
    expect(parseConfigurationJson(unknownWrapper)).toEqual({
      ok: false,
      errorCode: 'INVALID_JSON',
    })
    expect(
      decodeConfigFromQuery(
        toBase64Url(JSON.stringify({ format: 'cycle-kit/fitting@3', 'frame.downTubeLen': 620 })),
      ),
    ).toBeNull()

    // Bare partial objects without a format property remain accepted.
    expect(
      parseConfigurationJson(JSON.stringify({ frame: { downTubeLen: 620 } })).ok,
    ).toBe(true)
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
      toBase64Url(JSON.stringify({ 'frame.downTubeLen': 'bad' })),
      toBase64Url(JSON.stringify({ 'frame.downTubeLen': null })),
      toBase64Url(JSON.stringify({ frame: { stack: 530 } })),
    ]
    for (const value of malformed) {
      expect(decodeConfigFromQuery(value)).toBeNull()
    }
  })

  it('exposes control sections covering all physical defaults', () => {
    expect(DEFAULT_CONFIGURATION.frame.forkLen).toBe(370.9)
    expect(DEFAULT_CONFIGURATION.cockpit.spacers).toBe(40)
    expect(FRAME_PRESETS).toHaveLength(5)
  })
})
