import { describe, expect, it } from 'vitest'
import {
  DEFAULT_GEARING_CONFIG,
  DEFAULT_REFERENCE_WHEEL,
  GEARING_SHARE_FORMAT,
  LEGACY_CLIMBING_DEFAULTS,
  calculateClimbing,
  calculateGearing,
  cloneGearingConfig,
  decodeGearingFromQuery,
  encodeGearingToQuery,
  normalizeGearingConfig,
  parseGearingJson,
  serializeGearingJson,
} from '@/features/gearing/domain'

function toBase64Url(text: string): string {
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function decodeBase64Url(encoded: string): string {
  const padded = encoded
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(encoded.length / 4) * 4, '=')
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return new TextDecoder().decode(bytes)
}

describe('gearing JSON share codec', () => {
  it('serializes and parses cycle-kit/gearing@1 JSON', () => {
    const config = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    config.cadenceRpm = 95
    config.cogs = [11, 12, 15, 21, 34]
    config.wheel = { rimId: '650b', tireWidthMm: 47, customCircumferenceMm: null }

    const exportedAt = '2026-01-02T03:04:05.000Z'
    const raw = serializeGearingJson(config, exportedAt)
    expect(GEARING_SHARE_FORMAT).toBe('cycle-kit/gearing@1')
    expect(raw.endsWith('\n')).toBe(true)
    expect(JSON.parse(raw)).toEqual({
      format: 'cycle-kit/gearing@1',
      exportedAt,
      configuration: normalizeGearingConfig(config),
    })
    expect(parseGearingJson(raw)).toEqual({
      ok: true,
      configuration: normalizeGearingConfig(config),
    })

    const withoutTimestamp = serializeGearingJson(config)
    const payload = JSON.parse(withoutTimestamp) as { exportedAt: string }
    expect(payload.exportedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  })

  it('imports bare configuration objects and partial payloads with defaults', () => {
    const result = parseGearingJson(
      JSON.stringify({
        drivetrainMode: '1x',
        chainrings: [48],
        cogs: [52, 10, 12, 12],
        wheel: { rimId: '650b', tireWidthMm: 47 },
        cadenceRpm: 95,
      }),
    )
    expect(result).toEqual({
      ok: true,
      configuration: {
        ...cloneGearingConfig(DEFAULT_GEARING_CONFIG),
        drivetrainMode: '1x',
        chainrings: [48],
        cogs: [10, 12, 52],
        wheel: { rimId: '650b', tireWidthMm: 47, customCircumferenceMm: null },
        cadenceRpm: 95,
      },
    })

    const wrapped = parseGearingJson(
      JSON.stringify({
        format: GEARING_SHARE_FORMAT,
        configuration: { speedUnit: 'mph' },
      }),
    )
    expect(wrapped).toEqual({
      ok: true,
      configuration: { ...cloneGearingConfig(DEFAULT_GEARING_CONFIG), speedUnit: 'mph' },
    })
  })

  it('round-trips compareCadencesRpm in JSON and hydrates older payloads with defaults', () => {
    const config = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    config.compareCadencesRpm = [65, 105]
    const raw = serializeGearingJson(config, '2026-01-02T03:04:05.000Z')
    expect(
      (JSON.parse(raw) as { configuration: { compareCadencesRpm: number[] } }).configuration
        .compareCadencesRpm,
    ).toEqual([65, 105])
    expect(parseGearingJson(raw)).toEqual({
      ok: true,
      configuration: normalizeGearingConfig(config),
    })

    const emptyConfig = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    emptyConfig.compareCadencesRpm = []
    expect(parseGearingJson(serializeGearingJson(emptyConfig))).toEqual({
      ok: true,
      configuration: normalizeGearingConfig(emptyConfig),
    })

    const older = cloneGearingConfig(DEFAULT_GEARING_CONFIG) as unknown as Record<string, unknown>
    delete older.compareCadencesRpm
    const hydrated = parseGearingJson(
      JSON.stringify({ format: GEARING_SHARE_FORMAT, configuration: older }),
    )
    expect(hydrated.ok).toBe(true)
    if (hydrated.ok) {
      expect(hydrated.configuration.compareCadencesRpm).toEqual([60, 110])
    }

    const onlyCompare = parseGearingJson(JSON.stringify({ compareCadencesRpm: [] }))
    expect(onlyCompare.ok).toBe(true)
    if (onlyCompare.ok) {
      expect(onlyCompare.configuration.compareCadencesRpm).toEqual([])
    }
  })

  it('accepts an empty compareCadencesRpm array but rejects invalid-only non-empty arrays', () => {
    expect(parseGearingJson('{"compareCadencesRpm":[null]}')).toEqual({
      ok: false,
      errorCode: 'NO_VALID_PARAMETERS',
    })
    expect(parseGearingJson('{"compareCadencesRpm":["bad"]}')).toEqual({
      ok: false,
      errorCode: 'NO_VALID_PARAMETERS',
    })
    expect(parseGearingJson('{"compareCadencesRpm":[null,"bad"]}')).toEqual({
      ok: false,
      errorCode: 'NO_VALID_PARAMETERS',
    })

    const empty = parseGearingJson('{"compareCadencesRpm":[]}')
    expect(empty.ok).toBe(true)
    if (empty.ok) {
      expect(empty.configuration.compareCadencesRpm).toEqual([])
      expect(empty.configuration.cadenceRpm).toBe(DEFAULT_GEARING_CONFIG.cadenceRpm)
    }

    const mixed = parseGearingJson(
      JSON.stringify({ speedUnit: 'mph', compareCadencesRpm: [null, 95] }),
    )
    expect(mixed.ok).toBe(true)
    if (mixed.ok) {
      expect(mixed.configuration.compareCadencesRpm).toEqual([95])
      expect(mixed.configuration.speedUnit).toBe('mph')
    }
  })

  it('rejects malformed JSON and foreign formats', () => {
    expect(parseGearingJson('{not json')).toEqual({ ok: false, errorCode: 'INVALID_JSON' })
    expect(parseGearingJson('')).toEqual({ ok: false, errorCode: 'INVALID_JSON' })
    expect(
      parseGearingJson(
        JSON.stringify({
          format: 'cycle-kit/gearing@2',
          configuration: { speedUnit: 'mph' },
        }),
      ),
    ).toEqual({ ok: false, errorCode: 'UNSUPPORTED_FORMAT' })
    expect(parseGearingJson(JSON.stringify({ format: 'cycle-kit/fitting@2' }))).toEqual({
      ok: false,
      errorCode: 'UNSUPPORTED_FORMAT',
    })
  })

  it('reports NO_VALID_PARAMETERS for non-objects, empty objects and invalid fields', () => {
    const expected = { ok: false, errorCode: 'NO_VALID_PARAMETERS' }
    expect(parseGearingJson('[]')).toEqual(expected)
    expect(parseGearingJson('null')).toEqual(expected)
    expect(parseGearingJson('"hello"')).toEqual(expected)
    expect(parseGearingJson('42')).toEqual(expected)
    expect(parseGearingJson('{}')).toEqual(expected)
    expect(parseGearingJson(JSON.stringify({ configuration: {} }))).toEqual(expected)
    expect(
      parseGearingJson(
        JSON.stringify({
          format: GEARING_SHARE_FORMAT,
          configuration: {},
        }),
      ),
    ).toEqual(expected)
    expect(
      parseGearingJson(
        JSON.stringify({
          format: GEARING_SHARE_FORMAT,
          configuration: 'bad',
        }),
      ),
    ).toEqual(expected)
    expect(
      parseGearingJson(
        JSON.stringify({
          cadenceRpm: 'fast',
          speedUnit: 'furlong',
          wheel: { rimId: '29er' },
          chainrings: ['50'],
          cogs: [],
        }),
      ),
    ).toEqual(expected)
    expect(parseGearingJson(JSON.stringify({ wheel: {} }))).toEqual(expected)
  })

  it('normalizes recognized fields while ignoring invalid companions', () => {
    const result = parseGearingJson(
      JSON.stringify({
        cadenceRpm: 999,
        cadenceMinRpm: 120,
        cadenceMaxRpm: 60,
        wheel: { rimId: '700c', tireWidthMm: 999, customCircumferenceMm: 5000 },
        chainrings: [50, 'bad'],
        cogs: ['x'],
      }),
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.configuration.cadenceRpm).toBe(130)
    expect(result.configuration.cadenceMinRpm).toBe(60)
    expect(result.configuration.cadenceMaxRpm).toBe(120)
    expect(result.configuration.wheel).toEqual({
      rimId: '700c',
      tireWidthMm: 75,
      customCircumferenceMm: 2600,
    })
    expect(result.configuration.chainrings).toEqual([50, 34])
    expect(result.configuration.cogs).toEqual(DEFAULT_GEARING_CONFIG.cogs)
    expect(result.configuration.referenceWheel).toEqual(DEFAULT_REFERENCE_WHEEL)

    const customNull = parseGearingJson(JSON.stringify({ wheel: { customCircumferenceMm: null } }))
    expect(customNull).toEqual({
      ok: true,
      configuration: cloneGearingConfig(DEFAULT_GEARING_CONFIG),
    })
  })
})

describe('gearing query codec', () => {
  it('encodes the default configuration as a versioned empty diff', () => {
    const encoded = encodeGearingToQuery(cloneGearingConfig(DEFAULT_GEARING_CONFIG))
    expect(encoded).toBe(toBase64Url(JSON.stringify({ v: 1 })))
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/)

    const decoded = decodeGearingFromQuery(encoded)
    expect(decoded).toEqual(DEFAULT_GEARING_CONFIG)
    expect(decoded).not.toBe(DEFAULT_GEARING_CONFIG)
    expect(decoded?.chainrings).not.toBe(DEFAULT_GEARING_CONFIG.chainrings)
    expect(decoded?.cogs).not.toBe(DEFAULT_GEARING_CONFIG.cogs)
  })

  it('encodes scalar and nested wheel diffs atomically and round-trips', () => {
    const config = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    config.cadenceRpm = 95
    config.wheel = { rimId: '700c', tireWidthMm: 32, customCircumferenceMm: null }
    config.referenceWheel = { rimId: '650b', tireWidthMm: 47, customCircumferenceMm: null }

    const encoded = encodeGearingToQuery(config)
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(encoded).not.toContain('=')
    expect(JSON.parse(decodeBase64Url(encoded))).toEqual({
      v: 1,
      wheel: { rimId: '700c', tireWidthMm: 32, customCircumferenceMm: null },
      referenceWheel: { rimId: '650b', tireWidthMm: 47, customCircumferenceMm: null },
      cadenceRpm: 95,
    })
    expect(decodeGearingFromQuery(encoded)).toEqual(config)
  })

  it('includes full array fields only when they differ from defaults', () => {
    const config = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    config.drivetrainMode = '1x'
    config.chainrings = [48]
    config.cogs = [10, 11, 12, 13, 15, 17, 19, 21, 24, 28, 32, 38, 46]
    config.cadenceMinRpm = 70
    config.cadenceMaxRpm = 110
    config.speedUnit = 'mph'
    config.dimCrossChain = false

    const encoded = encodeGearingToQuery(config)
    expect(JSON.parse(decodeBase64Url(encoded))).toEqual({
      v: 1,
      drivetrainMode: '1x',
      chainrings: [48],
      cogs: [10, 11, 12, 13, 15, 17, 19, 21, 24, 28, 32, 38, 46],
      cadenceMinRpm: 70,
      cadenceMaxRpm: 110,
      speedUnit: 'mph',
      dimCrossChain: false,
    })
    expect(decodeGearingFromQuery(encoded)).toEqual(config)
  })

  it('round-trips compareCadencesRpm query diffs and omits the default array', () => {
    const defaultPayload = JSON.parse(
      decodeBase64Url(encodeGearingToQuery(cloneGearingConfig(DEFAULT_GEARING_CONFIG))),
    ) as Record<string, unknown>
    expect(defaultPayload).not.toHaveProperty('compareCadencesRpm')

    for (const compareCadencesRpm of [[], [60], [65, 105]]) {
      const config = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
      config.compareCadencesRpm = compareCadencesRpm
      const encoded = encodeGearingToQuery(config)
      const payload = JSON.parse(decodeBase64Url(encoded)) as Record<string, unknown>
      expect(payload.compareCadencesRpm).toEqual(compareCadencesRpm)
      expect(decodeGearingFromQuery(encoded)?.compareCadencesRpm).toEqual(compareCadencesRpm)
    }

    const olderDecoded = decodeGearingFromQuery(
      toBase64Url(JSON.stringify({ v: 1, cadenceRpm: 95 })),
    )
    expect(olderDecoded?.compareCadencesRpm).toEqual([60, 110])
  })

  it('rejects malformed, non-object, unknown-version and foreign-format payloads', () => {
    const malformed = [
      '',
      'not base64!',
      'a',
      '__8',
      toBase64Url('[]'),
      toBase64Url('null'),
      toBase64Url('"hello"'),
      toBase64Url(JSON.stringify({})),
      toBase64Url(JSON.stringify({ v: 2 })),
      toBase64Url(JSON.stringify({ v: '1' })),
      toBase64Url(
        JSON.stringify({ v: 1, format: 'cycle-kit/fitting@2', cadenceRpm: 95 }),
      ),
    ]
    for (const value of malformed) {
      expect(decodeGearingFromQuery(value)).toBeNull()
    }
  })

  it('ignores unknown keys and clamps decoded partial values', () => {
    const encoded = toBase64Url(
      JSON.stringify({ v: 1, cadenceRpm: 999, unknownField: true }),
    )
    const decoded = decodeGearingFromQuery(encoded)
    expect(decoded).toEqual({
      ...cloneGearingConfig(DEFAULT_GEARING_CONFIG),
      cadenceRpm: 130,
    })

    const acceptedFormat = decodeGearingFromQuery(
      toBase64Url(
        JSON.stringify({ v: 1, format: GEARING_SHARE_FORMAT, speedUnit: 'mph' }),
      ),
    )
    expect(acceptedFormat?.speedUnit).toBe('mph')
  })

  it('round-trips climbing diffs, omits defaults and preserves legacy @1 payloads', () => {
    const defaultPayload = JSON.parse(
      decodeBase64Url(encodeGearingToQuery(cloneGearingConfig(DEFAULT_GEARING_CONFIG))),
    ) as Record<string, unknown>
    expect(defaultPayload).not.toHaveProperty('climbing')

    const custom = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    custom.climbing = {
      ...custom.climbing,
      gradientPct: 12.5,
      effortMode: 'watts',
      customPowerW: 215,
      surface: 'gravel',
    }
    const encoded = encodeGearingToQuery(custom)
    const diffPayload = JSON.parse(decodeBase64Url(encoded)) as Record<string, unknown>
    expect(diffPayload.climbing).toEqual({
      gradientPct: 12.5,
      effortMode: 'watts',
      customPowerW: 215,
      surface: 'gravel',
    })
    expect(decodeGearingFromQuery(encoded)?.climbing).toEqual(custom.climbing)

    // Legacy JSON without climbing hydrates with defaults
    const legacy = cloneGearingConfig(DEFAULT_GEARING_CONFIG) as unknown as Record<string, unknown>
    delete legacy.climbing
    const parsedLegacy = parseGearingJson(
      JSON.stringify({ format: GEARING_SHARE_FORMAT, configuration: legacy }),
    )
    expect(parsedLegacy.ok).toBe(true)
    if (parsedLegacy.ok) {
      expect(parsedLegacy.configuration.climbing).toEqual(DEFAULT_GEARING_CONFIG.climbing)
    }

    // Invalid climbing-only payload rejected
    expect(parseGearingJson('{"climbing":{"gradientPct":"bad"}}')).toEqual({
      ok: false,
      errorCode: 'NO_VALID_PARAMETERS',
    })
    expect(parseGearingJson('{"climbing":{}}')).toEqual({
      ok: false,
      errorCode: 'NO_VALID_PARAMETERS',
    })

    // Query decoder retains bare { v: 1 } as defaults but rejects invalid non-empty diffs
    expect(decodeGearingFromQuery(toBase64Url(JSON.stringify({ v: 1 })))).toEqual(
      cloneGearingConfig(DEFAULT_GEARING_CONFIG),
    )
    expect(
      decodeGearingFromQuery(
        toBase64Url(JSON.stringify({ v: 1, climbing: { gradientPct: 'bad' } })),
      ),
    ).toBeNull()
    expect(
      decodeGearingFromQuery(toBase64Url(JSON.stringify({ v: 1, cadenceRpm: 'bad' }))),
    ).toBeNull()

    // Legacy flatCruiseKmh-only ?cfg= infers effortMode: 'flatSpeed'
    const legacyFlat = decodeGearingFromQuery(
      toBase64Url(JSON.stringify({ v: 1, climbing: { flatCruiseKmh: 32 } })),
    )
    expect(legacyFlat?.climbing.effortMode).toBe('flatSpeed')
    expect(legacyFlat?.climbing.flatCruiseKmh).toBe(32)

    // Custom riderWPerKg round-trips cleanly with explicit mode markers
    const tierCfg = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    tierCfg.climbing = { ...tierCfg.climbing, riderWPerKg: 3.8 }
    const tierEncoded = encodeGearingToQuery(tierCfg)
    const tierPayload = JSON.parse(decodeBase64Url(tierEncoded)) as Record<string, unknown>
    expect(tierPayload.climbing).toEqual({ effortMode: 'wPerKg', riderWPerKg: 3.8 })
    expect(decodeGearingFromQuery(tierEncoded)?.climbing.riderWPerKg).toBe(3.8)
    expect(decodeGearingFromQuery(tierEncoded)?.climbing.effortMode).toBe('wPerKg')

    // Setting flatCruiseKmh=32 then switching back to Regular (wPerKg 2.7) preserves wPerKg mode
    const switchedBack = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    switchedBack.climbing = {
      ...switchedBack.climbing,
      effortMode: 'wPerKg',
      riderWPerKg: 2.7,
      flatCruiseKmh: 32,
    }
    const switchedEncoded = encodeGearingToQuery(switchedBack)
    const switchedPayload = JSON.parse(decodeBase64Url(switchedEncoded)) as Record<string, unknown>
    expect(switchedPayload.climbing).toEqual({
      effortMode: 'wPerKg',
      riderWPerKg: 2.7,
      flatCruiseKmh: 32,
    })
    expect(decodeGearingFromQuery(switchedEncoded)?.climbing).toEqual(switchedBack.climbing)

    // New watts mode at default 185 W still emits explicit mode + customPowerW markers
    const wattsDefault = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    wattsDefault.climbing = {
      ...wattsDefault.climbing,
      effortMode: 'watts',
      customPowerW: 185,
    }
    const wattsEncoded = encodeGearingToQuery(wattsDefault)
    expect(JSON.parse(decodeBase64Url(wattsEncoded)).climbing).toEqual({
      effortMode: 'watts',
      customPowerW: 185,
    })
    expect(decodeGearingFromQuery(wattsEncoded)?.climbing.effortMode).toBe('watts')
    expect(decodeGearingFromQuery(wattsEncoded)?.climbing.customPowerW).toBe(185)

    // Legacy v1 ?cfg= with only gradientPct keeps pre-calibration flatSpeed 28 km/h (~6.43 km/h at 10%)
    const legacyGrade = decodeGearingFromQuery(
      toBase64Url(JSON.stringify({ v: 1, climbing: { gradientPct: 10 } })),
    )
    expect(legacyGrade?.climbing.effortMode).toBe('flatSpeed')
    expect(legacyGrade?.climbing.flatCruiseKmh).toBe(LEGACY_CLIMBING_DEFAULTS.flatCruiseKmh)
    expect(legacyGrade?.climbing.customPowerW).toBe(160)
    if (legacyGrade) {
      const legacyClimb = calculateClimbing(calculateGearing(legacyGrade))
      expect(legacyClimb.speedKmh).toBeCloseTo(6.43, 2)
    }

    // Legacy v1 ?cfg= with only effortMode: 'watts' retains legacy 160 W default
    const legacyWatts = decodeGearingFromQuery(
      toBase64Url(JSON.stringify({ v: 1, climbing: { effortMode: 'watts' } })),
    )
    expect(legacyWatts?.climbing.effortMode).toBe('watts')
    expect(legacyWatts?.climbing.customPowerW).toBe(160)
  })
})
