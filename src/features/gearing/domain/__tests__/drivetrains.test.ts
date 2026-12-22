import { describe, expect, it } from 'vitest'
import {
  BIKE_GEARING_PRESETS,
  CASSETTE_PRESETS,
  CASSETTE_SPEED_BOUNDS,
  CHAINRING_BOUNDS,
  CHAINRING_PRESETS,
  COG_BOUNDS,
  DEFAULT_GEARING_CONFIG,
  DEFAULT_REFERENCE_WHEEL,
  MAX_COMPARE_CADENCES,
  cloneGearingConfig,
  generateGeometricCassette,
  matchBikePresetId,
  matchCassettePresetId,
  normalizeGearingConfig,
  parseCassetteText,
  sanitizeChainrings,
  sanitizeCogs,
  sanitizeCompareCadences,
  splitCompareCadenceSlots,
} from '@/features/gearing/domain'
import type { BikePresetId, DrivetrainMode, GearingConfiguration } from '@/features/gearing/domain'

describe('drivetrain bounds and sanitizers', () => {
  it('exposes exact tooth and speed bounds', () => {
    expect(CHAINRING_BOUNDS).toEqual({ min: 20, max: 70 })
    expect(COG_BOUNDS).toEqual({ min: 9, max: 60 })
    expect(CASSETTE_SPEED_BOUNDS).toEqual({ min: 1, max: 15 })
  })

  it('sanitizes chainrings to strictly descending distinct integers of the required length', () => {
    expect(sanitizeChainrings([50, 34], '2x')).toEqual([50, 34])
    expect(sanitizeChainrings([34, 50, 50], '2x')).toEqual([50, 34])
    expect(sanitizeChainrings([50], '2x')).toEqual([50, 34])
    expect(sanitizeChainrings([34], '2x')).toEqual([50, 34])
    expect(sanitizeChainrings([50], '3x')).toEqual([50, 39, 30])
    expect(sanitizeChainrings([], '3x')).toEqual([50, 39, 30])
    expect(sanitizeChainrings([44.6], '1x')).toEqual([45])
    expect(sanitizeChainrings([30, 30, 30], '3x')).toEqual([50, 39, 30])
    expect(sanitizeChainrings([50, 50], '2x')).toEqual([50, 34])
    expect(sanitizeChainrings([70, 69, 68, 67], '2x')).toEqual([70, 69])
    expect(sanitizeChainrings([20, 80, -5, Number.NaN, 44.4], '2x')).toEqual([70, 44])
    expect(sanitizeChainrings('bad', '1x')).toEqual([50])

    for (const mode of ['1x', '2x', '3x'] as const) {
      const expectedLength = mode === '3x' ? 3 : mode === '2x' ? 2 : 1
      const rings = sanitizeChainrings([20.2, 70.4, 33.3, 70.4], mode)
      expect(rings).toHaveLength(expectedLength)
      for (let index = 0; index < rings.length; index += 1) {
        expect(Number.isInteger(rings[index])).toBe(true)
        expect(rings[index]).toBeGreaterThanOrEqual(CHAINRING_BOUNDS.min)
        expect(rings[index]).toBeLessThanOrEqual(CHAINRING_BOUNDS.max)
        if (index > 0) expect(rings[index - 1]).toBeGreaterThan(rings[index])
      }
    }
  })

  it('sanitizes cogs by rounding, clamping, deduplicating, sorting and capping', () => {
    expect(sanitizeCogs([34, 11, 11, 60, 8, 61, Number.NaN, 12.4])).toEqual([9, 11, 12, 34, 60])
    expect(sanitizeCogs([])).toEqual([11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34])
    expect(sanitizeCogs('bad')).toEqual([11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34])

    const many = Array.from({ length: 20 }, (_, index) => 9 + index)
    const capped = sanitizeCogs([...many].reverse())
    expect(capped).toHaveLength(15)
    expect(capped[0]).toBe(9)
    expect(capped[14]).toBe(23)
    for (let index = 1; index < capped.length; index += 1) {
      expect(capped[index]).toBeGreaterThan(capped[index - 1])
    }
  })

  it('sanitizes up to two comparison cadences, preserving empty arrays and falling back for non-arrays', () => {
    expect(MAX_COMPARE_CADENCES).toBe(2)
    expect(sanitizeCompareCadences([110, 60, 60])).toEqual([110, 60])
    expect(sanitizeCompareCadences([110.4, 60.6, 60.6])).toEqual([110, 61])
    expect(sanitizeCompareCadences([10, 60, 75, 200])).toEqual([40, 60])
    expect(sanitizeCompareCadences([200, 10])).toEqual([130, 40])
    expect(sanitizeCompareCadences([])).toEqual([])
    expect(sanitizeCompareCadences(['bad', Number.NaN])).toEqual([])
    expect(sanitizeCompareCadences('not-an-array')).toEqual([60, 110])
    expect(sanitizeCompareCadences(null, [70, 95, 110])).toEqual([70, 95])
    expect(sanitizeCompareCadences(undefined, [])).toEqual([])

    expect(splitCompareCadenceSlots([60, 110])).toEqual([60, 110])
    expect(splitCompareCadenceSlots([60])).toEqual([60, null])
    expect(splitCompareCadenceSlots([110])).toEqual([110, null])
    expect(splitCompareCadenceSlots([95])).toEqual([95, null])
    expect(splitCompareCadenceSlots([110, 60])).toEqual([110, 60])
    expect(splitCompareCadenceSlots([])).toEqual([null, null])
  })

  it('parses cassette text with mixed separators and reports structured errors', () => {
    expect(parseCassetteText('11, 12 / 13; 14 15,12')).toEqual({
      ok: true,
      cogs: [11, 12, 13, 14, 15],
    })
    expect(parseCassetteText(' 9 ')).toEqual({ ok: true, cogs: [9] })
    expect(parseCassetteText('60,9,60')).toEqual({ ok: true, cogs: [9, 60] })
    expect(parseCassetteText('11,12,13,')).toEqual({ ok: true, cogs: [11, 12, 13] })

    expect(parseCassetteText('')).toEqual({ ok: false, errorCode: 'EMPTY' })
    expect(parseCassetteText('   ')).toEqual({ ok: false, errorCode: 'EMPTY' })
    expect(parseCassetteText(',,/;;')).toEqual({ ok: false, errorCode: 'EMPTY' })
    expect(parseCassetteText('11, x, 13')).toEqual({ ok: false, errorCode: 'INVALID_TOKEN' })
    expect(parseCassetteText('11.5')).toEqual({ ok: false, errorCode: 'INVALID_TOKEN' })
    expect(parseCassetteText('11T')).toEqual({ ok: false, errorCode: 'INVALID_TOKEN' })
    expect(parseCassetteText('8, 11')).toEqual({ ok: false, errorCode: 'OUT_OF_RANGE' })
    expect(parseCassetteText('11, 61')).toEqual({ ok: false, errorCode: 'OUT_OF_RANGE' })
    expect(parseCassetteText('-11')).toEqual({ ok: false, errorCode: 'OUT_OF_RANGE' })

    const sixteen = Array.from({ length: 16 }, (_, index) => 9 + index).join(',')
    expect(parseCassetteText(sixteen)).toEqual({ ok: false, errorCode: 'TOO_MANY_COGS' })
    const fifteen = Array.from({ length: 15 }, (_, index) => 9 + index).join(',')
    const parsed = parseCassetteText(fifteen)
    expect(parsed.ok).toBe(true)
    if (parsed.ok) expect(parsed.cogs).toHaveLength(15)
  })
})

describe('geometric cassette generation', () => {
  it('generates the canonical 7-speed 11-28 geometric cassette', () => {
    expect(generateGeometricCassette(7, 11, 28)).toEqual([11, 13, 15, 18, 21, 24, 28])
  })

  it('always produces strictly increasing integers with fixed endpoints', () => {
    const cases: Array<[number, number, number]> = [
      [12, 11, 34],
      [13, 10, 50],
      [14, 10, 52],
      [11, 11, 36],
      [9, 11, 34],
      [15, 9, 60],
      [5, 20, 25],
    ]
    for (const [speeds, minCog, maxCog] of cases) {
      const cogs = generateGeometricCassette(speeds, minCog, maxCog)
      expect(cogs).toHaveLength(speeds)
      expect(cogs[0]).toBe(minCog)
      expect(cogs[cogs.length - 1]).toBe(maxCog)
      for (let index = 0; index < cogs.length; index += 1) {
        expect(Number.isInteger(cogs[index])).toBe(true)
        if (index > 0) expect(cogs[index]).toBeGreaterThan(cogs[index - 1])
      }
    }
  })

  it('clamps inputs, swaps inverted endpoints, caps speeds to available cogs and handles single speed', () => {
    expect(generateGeometricCassette(1, 11, 34)).toEqual([11])
    expect(generateGeometricCassette(5, 11, 11)).toEqual([11])
    expect(generateGeometricCassette(5, 80, 5)).toEqual(generateGeometricCassette(5, 9, 60))
    expect(generateGeometricCassette(99, 11, 15)).toEqual([11, 12, 13, 14, 15])
    expect(generateGeometricCassette(0, 11, 34)).toEqual([11])

    const swapped = generateGeometricCassette(7, 28, 11)
    expect(swapped).toEqual(generateGeometricCassette(7, 11, 28))
    expect(swapped[0]).toBe(11)
    expect(swapped[6]).toBe(28)
  })
})

describe('presets', () => {
  it('defines chainring presets for every drivetrain mode', () => {
    expect(CHAINRING_PRESETS['1x'].map((rings) => [...rings])).toEqual([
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
    ])
    expect(CHAINRING_PRESETS['2x'].map((rings) => [...rings])).toEqual([
      [53, 39],
      [52, 36],
      [50, 34],
      [50, 37],
      [48, 35],
      [46, 33],
      [48, 31],
      [46, 30],
      [56, 44],
    ])
    expect(CHAINRING_PRESETS['3x'].map((rings) => [...rings])).toEqual([
      [50, 39, 30],
      [48, 36, 26],
      [44, 32, 22],
      [42, 32, 22],
    ])

    for (const mode of ['1x', '2x', '3x'] as const) {
      for (const rings of CHAINRING_PRESETS[mode]) {
        expect(sanitizeChainrings(rings, mode as DrivetrainMode)).toEqual([...rings])
      }
    }
  })

  it('defines all required cassette presets with valid sorted cog arrays', () => {
    const expected: Record<string, number[]> = {
      '11-28-7s': [11, 13, 15, 18, 21, 24, 28],
      '11-28-8s': [11, 13, 15, 17, 19, 21, 24, 28],
      '11-32-8s': [11, 13, 15, 18, 21, 24, 28, 32],
      '11-34-8s': [11, 13, 15, 18, 21, 24, 28, 34],
      '11-28-9s': [11, 12, 13, 14, 16, 18, 21, 24, 28],
      '11-32-9s': [11, 12, 14, 16, 18, 21, 24, 28, 32],
      '11-34-9s': [11, 13, 15, 17, 20, 23, 26, 30, 34],
      '11-36-9s': [11, 13, 15, 17, 20, 23, 26, 30, 36],
      '11-25-10s': [11, 12, 13, 14, 15, 17, 19, 21, 23, 25],
      '11-28-10s': [11, 12, 13, 14, 15, 17, 19, 21, 24, 28],
      '11-32-10s': [11, 12, 14, 16, 18, 20, 22, 25, 28, 32],
      '11-34-10s': [11, 13, 15, 17, 19, 21, 23, 26, 30, 34],
      '11-36-10s': [11, 13, 15, 17, 19, 21, 24, 28, 32, 36],
      '11-42-10s': [11, 13, 15, 18, 21, 24, 28, 32, 37, 42],
      '11-25-11s': [11, 12, 13, 14, 15, 16, 17, 19, 21, 23, 25],
      '11-28-11s': [11, 12, 13, 14, 15, 17, 19, 21, 23, 25, 28],
      '11-30-11s': [11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30],
      '11-32-11s': [11, 12, 13, 14, 16, 18, 20, 22, 25, 28, 32],
      '11-34-11s': [11, 13, 15, 17, 19, 21, 23, 25, 27, 30, 34],
      '11-36-11s': [11, 12, 13, 15, 17, 19, 21, 24, 28, 32, 36],
      '11-42-11s': [11, 13, 15, 17, 19, 21, 24, 28, 32, 37, 42],
      '10-28-12s': [10, 11, 12, 13, 14, 15, 16, 17, 19, 21, 24, 28],
      '11-30-12s': [11, 12, 13, 14, 15, 16, 17, 19, 21, 24, 27, 30],
      '11-32-12s': [11, 12, 13, 14, 15, 16, 18, 20, 22, 25, 28, 32],
      '10-33-12s': [10, 11, 12, 13, 14, 15, 17, 19, 21, 24, 28, 33],
      '11-34-12s': [11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34],
      '10-36-12s': [10, 11, 12, 13, 15, 17, 19, 21, 24, 28, 32, 36],
      '11-36-12s': [11, 12, 13, 14, 15, 17, 19, 21, 24, 28, 32, 36],
      '10-44-12s': [10, 11, 13, 15, 17, 19, 21, 24, 28, 32, 38, 44],
      '10-45-12s': [10, 12, 14, 16, 18, 21, 24, 28, 32, 36, 40, 45],
      '10-51-12s': [10, 12, 14, 16, 18, 21, 24, 28, 33, 39, 45, 51],
      '10-52-12s': [10, 12, 14, 16, 18, 21, 24, 28, 32, 36, 42, 52],
      '10-46-13s': [10, 11, 12, 13, 15, 17, 19, 21, 24, 28, 32, 38, 46],
      '10-50-13s': [10, 11, 12, 13, 15, 17, 19, 22, 25, 29, 34, 41, 50],
      '10-52-13s': [10, 11, 12, 14, 16, 18, 21, 24, 28, 32, 37, 44, 52],
      '11-50-13s': [11, 12, 13, 15, 17, 19, 21, 24, 28, 32, 37, 43, 50],
      '10-52-14s': [10, 11, 12, 13, 14, 16, 18, 20, 23, 27, 31, 36, 43, 52],
    }

    expect(CASSETTE_PRESETS).toHaveLength(37)
    expect(CASSETTE_PRESETS.map((preset) => preset.id)).toEqual(Object.keys(expected))
    for (const preset of CASSETTE_PRESETS) {
      const cogs = [...preset.cogs]
      expect(cogs).toEqual(expected[preset.id])
      const speedFromId = Number(preset.id.split('-').at(-1)?.replace('s', ''))
      expect(cogs).toHaveLength(speedFromId)
      expect(cogs[0]).toBeGreaterThanOrEqual(COG_BOUNDS.min)
      expect(cogs[cogs.length - 1]).toBeLessThanOrEqual(COG_BOUNDS.max)
      expect(cogs.length).toBeLessThanOrEqual(CASSETTE_SPEED_BOUNDS.max)
      for (let index = 0; index < cogs.length; index += 1) {
        expect(Number.isInteger(cogs[index])).toBe(true)
        if (index > 0) expect(cogs[index]).toBeGreaterThan(cogs[index - 1])
      }
    }
  })

  it('defines the 11 complete bike presets and matches them by drivetrain and wheel', () => {
    const expected: Array<{
      id: BikePresetId
      mode: DrivetrainMode
      rings: number[]
      cogs: number[]
      rimId: string
      tire: number
    }> = [
      {
        id: 'road-compact-2x',
        mode: '2x',
        rings: [50, 34],
        cogs: [11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34],
        rimId: '700c',
        tire: 28,
      },
      {
        id: 'road-race-2x',
        mode: '2x',
        rings: [52, 36],
        cogs: [11, 12, 13, 14, 15, 16, 17, 19, 21, 24, 27, 30],
        rimId: '700c',
        tire: 28,
      },
      {
        id: 'road-1x-13s',
        mode: '1x',
        rings: [48],
        cogs: [10, 11, 12, 13, 15, 17, 19, 21, 24, 28, 32, 38, 46],
        rimId: '700c',
        tire: 30,
      },
      {
        id: 'aero-1x-14s',
        mode: '1x',
        rings: [50],
        cogs: [10, 11, 12, 13, 14, 16, 18, 20, 23, 27, 31, 36, 43, 52],
        rimId: '700c',
        tire: 28,
      },
      {
        id: 'gravel-1x',
        mode: '1x',
        rings: [42],
        cogs: [10, 12, 14, 16, 18, 21, 24, 28, 32, 36, 40, 45],
        rimId: '700c',
        tire: 40,
      },
      {
        id: 'gravel-subcompact-2x',
        mode: '2x',
        rings: [46, 30],
        cogs: [11, 12, 13, 15, 17, 19, 21, 24, 28, 32, 36],
        rimId: '650b',
        tire: 47,
      },
      {
        id: 'mtb-1x-eagle',
        mode: '1x',
        rings: [32],
        cogs: [10, 12, 14, 16, 18, 21, 24, 28, 32, 36, 42, 52],
        rimId: '700c',
        tire: 57,
      },
      {
        id: 'touring-3x',
        mode: '3x',
        rings: [48, 36, 26],
        cogs: [11, 13, 15, 17, 20, 23, 26, 30, 34],
        rimId: '700c',
        tire: 38,
      },
      {
        id: 'folding-406-1x',
        mode: '1x',
        rings: [53],
        cogs: [11, 12, 13, 14, 15, 17, 19, 21, 24, 28],
        rimId: '20-406',
        tire: 35,
      },
      {
        id: 'folding-451-2x',
        mode: '2x',
        rings: [53, 39],
        cogs: [11, 12, 13, 14, 15, 17, 19, 21, 23, 25, 28],
        rimId: '20-451',
        tire: 28,
      },
      {
        id: 'brompton-349-1x',
        mode: '1x',
        rings: [50],
        cogs: [11, 13, 15, 18, 21, 24, 28],
        rimId: '16-349',
        tire: 35,
      },
    ]

    expect(BIKE_GEARING_PRESETS).toHaveLength(11)
    expect(BIKE_GEARING_PRESETS.map((preset) => preset.id)).toEqual(
      expected.map((preset) => preset.id),
    )

    for (let index = 0; index < expected.length; index += 1) {
      const preset = BIKE_GEARING_PRESETS[index]
      const target = expected[index]
      expect(preset.id).toBe(target.id)
      expect(preset.drivetrainMode).toBe(target.mode)
      expect([...preset.chainrings]).toEqual(target.rings)
      expect([...preset.cogs]).toEqual(target.cogs)
      expect(preset.wheel).toEqual({
        rimId: target.rimId,
        tireWidthMm: target.tire,
        customCircumferenceMm: null,
      })

      const config = normalizeGearingConfig({
        ...DEFAULT_GEARING_CONFIG,
        drivetrainMode: preset.drivetrainMode,
        chainrings: [...preset.chainrings],
        cogs: [...preset.cogs],
        wheel: { ...preset.wheel },
      })
      expect(matchBikePresetId(config)).toBe(preset.id)
    }
  })
})

describe('configuration defaults, normalization, cloning and matching', () => {
  it('defaults to the road compact 2x preset and reference cadence settings', () => {
    expect(DEFAULT_GEARING_CONFIG.drivetrainMode).toBe('2x')
    expect(DEFAULT_GEARING_CONFIG.chainrings).toEqual([50, 34])
    expect(DEFAULT_GEARING_CONFIG.cogs).toEqual([11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34])
    expect(DEFAULT_GEARING_CONFIG.wheel).toEqual(DEFAULT_REFERENCE_WHEEL)
    expect(DEFAULT_GEARING_CONFIG.referenceWheel).toEqual(DEFAULT_REFERENCE_WHEEL)
    expect(DEFAULT_GEARING_CONFIG.cadenceRpm).toBe(90)
    expect(DEFAULT_GEARING_CONFIG.cadenceMinRpm).toBe(80)
    expect(DEFAULT_GEARING_CONFIG.cadenceMaxRpm).toBe(100)
    expect(DEFAULT_GEARING_CONFIG.compareCadencesRpm).toEqual([60, 110])
    expect(DEFAULT_GEARING_CONFIG.speedUnit).toBe('kmh')
    expect(DEFAULT_GEARING_CONFIG.dimCrossChain).toBe(true)
    expect(matchBikePresetId(DEFAULT_GEARING_CONFIG)).toBe('road-compact-2x')
    expect(matchBikePresetId(DEFAULT_GEARING_CONFIG)).toBe(BIKE_GEARING_PRESETS[0].id)
  })

  it('clones configurations deeply', () => {
    const clone = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    expect(clone).toEqual(DEFAULT_GEARING_CONFIG)
    expect(clone).not.toBe(DEFAULT_GEARING_CONFIG)
    expect(clone.chainrings).not.toBe(DEFAULT_GEARING_CONFIG.chainrings)
    expect(clone.cogs).not.toBe(DEFAULT_GEARING_CONFIG.cogs)
    expect(clone.wheel).not.toBe(DEFAULT_GEARING_CONFIG.wheel)
    expect(clone.referenceWheel).not.toBe(DEFAULT_GEARING_CONFIG.referenceWheel)
    expect(clone.compareCadencesRpm).not.toBe(DEFAULT_GEARING_CONFIG.compareCadencesRpm)

    clone.chainrings[0] = 54
    clone.cogs.push(36)
    clone.wheel.tireWidthMm = 40
    clone.referenceWheel.rimId = '650b'
    clone.compareCadencesRpm.push(75)
    clone.climbing.gradientPct = 15
    expect(DEFAULT_GEARING_CONFIG.chainrings[0]).toBe(50)
    expect(DEFAULT_GEARING_CONFIG.cogs).not.toContain(36)
    expect(DEFAULT_GEARING_CONFIG.wheel.tireWidthMm).toBe(28)
    expect(DEFAULT_GEARING_CONFIG.referenceWheel.rimId).toBe('700c')
    expect(DEFAULT_GEARING_CONFIG.compareCadencesRpm).toEqual([60, 110])
    expect(DEFAULT_GEARING_CONFIG.climbing.gradientPct).toBe(8)
  })

  it('normalizes partial and invalid configurations deterministically', () => {
    const normalized = normalizeGearingConfig({
      drivetrainMode: '3x',
      chainrings: [50],
      cogs: [11, 12, 12, 100],
      wheel: { rimId: '650b', tireWidthMm: 999 },
      referenceWheel: { rimId: '20-406', tireWidthMm: 32 },
      cadenceRpm: 500,
      cadenceMinRpm: 20,
      cadenceMaxRpm: 60,
      speedUnit: 'mph',
      dimCrossChain: false,
    })

    expect(normalized).toEqual({
      drivetrainMode: '3x',
      chainrings: [50, 39, 30],
      cogs: [11, 12, 60],
      wheel: { rimId: '650b', tireWidthMm: 75, customCircumferenceMm: null },
      referenceWheel: { rimId: '20-406', tireWidthMm: 32, customCircumferenceMm: null },
      cadenceRpm: 130,
      cadenceMinRpm: 40,
      cadenceMaxRpm: 60,
      compareCadencesRpm: [60, 110],
      speedUnit: 'mph',
      dimCrossChain: false,
      climbing: { ...DEFAULT_GEARING_CONFIG.climbing },
    })

    const swapped = normalizeGearingConfig({
      cadenceMinRpm: 120,
      cadenceMaxRpm: 60,
    })
    expect(swapped.cadenceMinRpm).toBe(60)
    expect(swapped.cadenceMaxRpm).toBe(120)
    expect(swapped.cadenceRpm).toBe(90)

    expect(normalizeGearingConfig({ drivetrainMode: '4x', cadenceRpm: 'fast' })).toEqual(
      cloneGearingConfig(DEFAULT_GEARING_CONFIG),
    )
    expect(normalizeGearingConfig({ chainrings: ['bad', Number.NaN] }).chainrings).toEqual([
      50, 34,
    ])
    expect(normalizeGearingConfig({ compareCadencesRpm: [] }).compareCadencesRpm).toEqual([])
    expect(
      normalizeGearingConfig({ compareCadencesRpm: [105.4, 65.4, 65.4] }).compareCadencesRpm,
    ).toEqual([105, 65])
    const fallbackCompare = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    fallbackCompare.compareCadencesRpm = [70]
    expect(
      normalizeGearingConfig({ cadenceRpm: 95 }, fallbackCompare).compareCadencesRpm,
    ).toEqual([70])
    expect(normalizeGearingConfig(null)).toEqual(cloneGearingConfig(DEFAULT_GEARING_CONFIG))
  })

  it('matches presets while ignoring cadence, speed unit, cross-chain dimming and reference wheel', () => {
    const config: GearingConfiguration = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    config.cadenceRpm = 105
    config.cadenceMinRpm = 70
    config.cadenceMaxRpm = 120
    config.speedUnit = 'mph'
    config.dimCrossChain = false
    config.referenceWheel = { rimId: '20-406', tireWidthMm: 35, customCircumferenceMm: 1900 }
    config.compareCadencesRpm = [65, 105]
    expect(matchBikePresetId(config)).toBe('road-compact-2x')

    config.wheel = { rimId: '700c', tireWidthMm: 32, customCircumferenceMm: null }
    expect(matchBikePresetId(config)).toBeNull()

    config.wheel = { ...DEFAULT_REFERENCE_WHEEL }
    config.cogs = [11, 12, 13, 14, 15, 17, 19, 21, 24, 28, 32, 36]
    expect(matchBikePresetId(config)).toBeNull()

    const customMode = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    customMode.drivetrainMode = '3x'
    customMode.chainrings = [48, 36, 26]
    customMode.cogs = [11, 13, 15, 17, 20, 23, 26, 30, 34]
    customMode.wheel = { rimId: '700c', tireWidthMm: 38, customCircumferenceMm: null }
    expect(matchBikePresetId(customMode)).toBe('touring-3x')
  })

  it('matches cassette presets from sorted, deduplicated and reordered cog lists', () => {
    for (const preset of CASSETTE_PRESETS) {
      expect(matchCassettePresetId(preset.cogs)).toBe(preset.id)
    }
    expect(
      matchCassettePresetId([34, 11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 30]),
    ).toBe('11-34-12s')
    expect(matchCassettePresetId([11, 12, 14])).toBeNull()
  })
})
