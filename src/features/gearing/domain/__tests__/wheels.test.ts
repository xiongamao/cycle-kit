import { describe, expect, it } from 'vitest'
import {
  CUSTOM_CIRCUMFERENCE_BOUNDS,
  DEFAULT_REFERENCE_WHEEL,
  RIM_STANDARDS,
  REFERENCE_WHEEL_PRESETS,
  TIRE_WIDTH_BOUNDS,
  resolveWheelMetrics,
  sanitizeWheelConfig,
} from '@/features/gearing/domain'
import type { RimStandardId, WheelConfig } from '@/features/gearing/domain'

const closeTo = (actual: number, expected: number, epsilon = 1e-9) => {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(epsilon)
}

describe('wheel and tire ETRTO model', () => {
  it('defines ordered rim standards with exact BSD, default tire and common tire lists', () => {
    const expected: Record<
      RimStandardId,
      { bsdMm: number; defaultTireMm: number; commonTiresMm: number[] }
    > = {
      '700c': {
        bsdMm: 622,
        defaultTireMm: 28,
        commonTiresMm: [23, 25, 28, 30, 32, 35, 38, 40, 45, 50, 54, 57, 60],
      },
      '650b': {
        bsdMm: 584,
        defaultTireMm: 42,
        commonTiresMm: [32, 38, 42, 47, 50, 54, 57, 60],
      },
      '26in': {
        bsdMm: 559,
        defaultTireMm: 50,
        commonTiresMm: [32, 38, 47, 50, 54, 57],
      },
      '20-451': {
        bsdMm: 451,
        defaultTireMm: 28,
        commonTiresMm: [23, 25, 28, 32, 35, 37],
      },
      '20-406': {
        bsdMm: 406,
        defaultTireMm: 35,
        commonTiresMm: [28, 32, 35, 40, 45, 50],
      },
      '16-349': {
        bsdMm: 349,
        defaultTireMm: 35,
        commonTiresMm: [32, 35, 37],
      },
      '16-305': {
        bsdMm: 305,
        defaultTireMm: 40,
        commonTiresMm: [35, 40, 47, 50],
      },
    }

    expect(RIM_STANDARDS.map((standard) => standard.id)).toEqual([
      '700c',
      '650b',
      '26in',
      '20-451',
      '20-406',
      '16-349',
      '16-305',
    ])
    expect(RIM_STANDARDS).toHaveLength(7)
    for (const standard of RIM_STANDARDS) {
      const target = expected[standard.id]
      expect(standard.bsdMm).toBe(target.bsdMm)
      expect(standard.defaultTireMm).toBe(target.defaultTireMm)
      expect([...standard.commonTiresMm]).toEqual(target.commonTiresMm)
      expect(standard.commonTiresMm).toContain(standard.defaultTireMm)
    }
  })

  it('exposes wheel bounds and the default 700x28c reference wheel', () => {
    expect(TIRE_WIDTH_BOUNDS).toEqual({ min: 18, max: 75 })
    expect(CUSTOM_CIRCUMFERENCE_BOUNDS).toEqual({ min: 900, max: 2600 })
    expect(DEFAULT_REFERENCE_WHEEL).toEqual({
      rimId: '700c',
      tireWidthMm: 28,
      customCircumferenceMm: null,
    })

    const metrics = resolveWheelMetrics(DEFAULT_REFERENCE_WHEEL)
    expect(metrics.rimId).toBe('700c')
    expect(metrics.tireWidthMm).toBe(28)
    expect(metrics.bsdMm).toBe(622)
    expect(metrics.outerDiameterMm).toBe(678)
    closeTo(metrics.circumferenceMm, Math.PI * 678)
    expect(metrics.etrtoLabel).toBe('28-622')
    expect(metrics.isCustomCircumference).toBe(false)
  })

  it('provides the required reference wheel presets', () => {
    const byId = new Map(REFERENCE_WHEEL_PRESETS.map((preset) => [preset.id, preset.wheel]))
    expect([...byId.keys()]).toEqual(
      expect.arrayContaining([
        '700x25c',
        '700x28c',
        '700x32c',
        '700x40c',
        '650bx47',
        '29x2.25',
        '20-406x35',
      ]),
    )

    expect(byId.get('700x25c')).toEqual({
      rimId: '700c',
      tireWidthMm: 25,
      customCircumferenceMm: null,
    })
    expect(byId.get('650bx47')).toEqual({
      rimId: '650b',
      tireWidthMm: 47,
      customCircumferenceMm: null,
    })
    expect(byId.get('29x2.25')).toEqual({
      rimId: '700c',
      tireWidthMm: 57,
      customCircumferenceMm: null,
    })
    expect(byId.get('20-406x35')).toEqual({
      rimId: '20-406',
      tireWidthMm: 35,
      customCircumferenceMm: null,
    })
    expect(resolveWheelMetrics(byId.get('29x2.25') as WheelConfig).outerDiameterMm).toBe(736)
  })

  it('sanitizes rim ids, clamps and rounds tire widths, and handles custom circumference', () => {
    expect(sanitizeWheelConfig(undefined)).toEqual(DEFAULT_REFERENCE_WHEEL)
    expect(sanitizeWheelConfig(null)).toEqual(DEFAULT_REFERENCE_WHEEL)
    expect(sanitizeWheelConfig('bad')).toEqual(DEFAULT_REFERENCE_WHEEL)

    expect(
      sanitizeWheelConfig({ rimId: '650b', tireWidthMm: 12.4, customCircumferenceMm: null }),
    ).toEqual({ rimId: '650b', tireWidthMm: 18, customCircumferenceMm: null })

    expect(
      sanitizeWheelConfig({ rimId: '26in', tireWidthMm: 999.6, customCircumferenceMm: 5000.4 }),
    ).toEqual({ rimId: '26in', tireWidthMm: 75, customCircumferenceMm: 2600 })

    expect(
      sanitizeWheelConfig({ rimId: 'not-a-rim', tireWidthMm: Number.NaN, customCircumferenceMm: 1200.4 }, {
        rimId: '20-406',
        tireWidthMm: 35,
        customCircumferenceMm: 2000,
      }),
    ).toEqual({ rimId: '20-406', tireWidthMm: 35, customCircumferenceMm: 1200 })

    expect(
      sanitizeWheelConfig({ rimId: '700c', tireWidthMm: 28.6, customCircumferenceMm: 100 }),
    ).toEqual({ rimId: '700c', tireWidthMm: 29, customCircumferenceMm: 900 })
  })

  it('uses custom circumference for diameter and circumference while keeping ETRTO metadata', () => {
    const metrics = resolveWheelMetrics({
      rimId: '700c',
      tireWidthMm: 32,
      customCircumferenceMm: 2150,
    })
    expect(metrics.circumferenceMm).toBe(2150)
    closeTo(metrics.outerDiameterMm, 2150 / Math.PI)
    expect(metrics.bsdMm).toBe(622)
    expect(metrics.tireWidthMm).toBe(32)
    expect(metrics.rimId).toBe('700c')
    expect(metrics.etrtoLabel).toBe('32-622')
    expect(metrics.isCustomCircumference).toBe(true)
  })

  it('resolves non-reference rims without custom circumference', () => {
    const metrics = resolveWheelMetrics({
      rimId: '20-406',
      tireWidthMm: 35,
      customCircumferenceMm: null,
    })
    expect(metrics.bsdMm).toBe(406)
    expect(metrics.outerDiameterMm).toBe(476)
    closeTo(metrics.circumferenceMm, Math.PI * 476)
    expect(metrics.etrtoLabel).toBe('35-406')
    expect(metrics.isCustomCircumference).toBe(false)
  })
})
