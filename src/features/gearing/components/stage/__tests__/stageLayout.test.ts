import { describe, expect, it } from 'vitest'
import {
  DEFAULT_GEARING_CONFIG,
  calculateGearing,
  cloneGearingConfig,
  kmhToUnit,
} from '@/features/gearing/domain'
import {
  BASELINE_TRACK_COLOR,
  PLOT_MARGINS,
  PLOT_RECT,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  TRACK_PALETTE,
  computeCurveGeometry,
  computeLabelRows,
  computeSpeedAxisBounds,
  formatCompactWheel,
  generateNiceTicks,
  projectSpeedX,
  ringRoleFor,
  trackColorFor,
} from '../stageLayout'

const closeTo = (actual: number, expected: number, epsilon = 1e-6) => {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(epsilon)
}

describe('gearing stage layout constants and colors', () => {
  it('exposes the 1160 x 540 stage geometry and track palette', () => {
    expect(STAGE_WIDTH).toBe(1160)
    expect(STAGE_HEIGHT).toBe(540)
    expect(PLOT_MARGINS).toEqual({ top: 76, right: 48, bottom: 72, left: 112 })
    expect(PLOT_RECT).toEqual({ x: 112, y: 76, width: 1000, height: 392 })
    expect(TRACK_PALETTE).toEqual(['#338ced', '#c9f56a', '#e76624'])
    expect(BASELINE_TRACK_COLOR).toBe('#93a89f')
  })

  it('maps ring roles to cobalt outer, lime middle, terracotta inner and cobalt single', () => {
    expect(ringRoleFor('1x', 0)).toBe('single')
    expect(ringRoleFor('2x', 0)).toBe('outer')
    expect(ringRoleFor('2x', 1)).toBe('inner')
    expect(ringRoleFor('3x', 1)).toBe('middle')

    expect(trackColorFor('1x', 0)).toBe('#338ced')
    expect(trackColorFor('2x', 0)).toBe('#338ced')
    expect(trackColorFor('2x', 1)).toBe('#e76624')
    expect(trackColorFor('3x', 0)).toBe('#338ced')
    expect(trackColorFor('3x', 1)).toBe('#c9f56a')
    expect(trackColorFor('3x', 2)).toBe('#e76624')
  })

  it('formats compact wheel labels for setup summaries and metrics', () => {
    expect(formatCompactWheel(DEFAULT_GEARING_CONFIG.wheel)).toBe('700×28c')
    expect(formatCompactWheel({ rimId: '650b', tireWidthMm: 47 })).toBe('650B×47c')
    expect(formatCompactWheel({ rimId: '20-406', tireWidthMm: 35 })).toBe('20×406·35c')
  })
})

describe('speed axis bounds and ticks', () => {
  it('returns finite positive padded bounds covering result and baseline speeds', () => {
    const result = calculateGearing(cloneGearingConfig(DEFAULT_GEARING_CONFIG))
    const bounds = computeSpeedAxisBounds(result, null, null, 'kmh')
    expect(Number.isFinite(bounds.min)).toBe(true)
    expect(Number.isFinite(bounds.max)).toBe(true)
    expect(bounds.min).toBeGreaterThan(0)
    expect(bounds.min).toBeLessThan(result.summary.minSpeedKmh)
    expect(bounds.max).toBeGreaterThan(result.summary.maxSpeedKmh)

    const fastConfig = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    fastConfig.chainrings = [54]
    fastConfig.drivetrainMode = '1x'
    fastConfig.cogs = [10, 12, 14, 16, 18, 21, 24, 28, 32, 36, 42, 52]
    const baseline = calculateGearing(fastConfig)
    const withBaseline = computeSpeedAxisBounds(result, baseline, null, 'kmh')
    expect(withBaseline.max).toBeGreaterThanOrEqual(baseline.summary.maxSpeedKmh)
    expect(withBaseline.min).toBeLessThanOrEqual(baseline.summary.minSpeedKmh)

    const mph = computeSpeedAxisBounds(result, null, null, 'mph')
    expect(mph.max).toBeGreaterThanOrEqual(kmhToUnit(result.summary.maxSpeedKmh, 'mph'))
    expect(mph.min).toBeGreaterThan(0)
    expect(mph.max).toBeLessThan(bounds.max)
  })

  it('generates clean non-duplicate linear ticks and readable log ticks', () => {
    expect(generateNiceTicks(0, 100, 6)).toEqual([0, 20, 40, 60, 80, 100])
    const ticks = generateNiceTicks(7.5, 55, 7)
    expect(ticks).toEqual([10, 20, 30, 40, 50])
    expect(new Set(ticks).size).toBe(ticks.length)
    for (const tick of ticks) {
      expect(Number.isFinite(tick)).toBe(true)
      expect(tick).toBeGreaterThanOrEqual(7.5)
      expect(tick).toBeLessThanOrEqual(55)
    }

    const logTicks = generateNiceTicks(7.5, 55, 6, 'log')
    expect(logTicks).toEqual([10, 20, 50])
    expect(generateNiceTicks(55, 7.5, 7)).toEqual(ticks)
    expect(generateNiceTicks(10, 10).length).toBeGreaterThanOrEqual(2)
    expect(generateNiceTicks(-5, 0, 4, 'log').length).toBeGreaterThanOrEqual(2)
  })

  it('projects speed onto linear and log X axes with clean clamping', () => {
    expect(projectSpeedX(5, 10, 20, 100, 200, 'linear')).toBe(100)
    expect(projectSpeedX(15, 10, 20, 100, 200, 'linear')).toBe(200)
    expect(projectSpeedX(25, 10, 20, 100, 200, 'linear')).toBe(300)
    expect(projectSpeedX(Number.NaN, 10, 20, 100, 200, 'linear')).toBe(100)

    const midpoint = Math.sqrt(10 * 100)
    closeTo(projectSpeedX(midpoint, 10, 100, 50, 400, 'log'), 250)
    expect(projectSpeedX(0, 10, 100, 50, 400, 'log')).toBe(50)
    expect(projectSpeedX(1000, 10, 100, 50, 400, 'log')).toBe(450)
    expect(projectSpeedX(10, 100, 100, 50, 400, 'log')).toBe(50)
    expect(Number.isFinite(projectSpeedX(10, 1, 2, 50, 400, 'linear'))).toBe(true)
  })
})

describe('tooth label row staggering', () => {
  it('alternates rows for nearby labels and hides hyper-dense labels', () => {
    const rows = computeLabelRows(
      [
        { id: 'a', x: 0 },
        { id: 'b', x: 5 },
        { id: 'c', x: 25 },
        { id: 'd', x: 30 },
        { id: 'e', x: 45 },
        { id: 'f', x: 50 },
      ],
      20,
    )
    expect(rows.get('a')).toBe(0)
    expect(rows.get('b')).toBe(1)
    expect(rows.get('c')).toBe(0)
    expect(rows.get('d')).toBe(1)
    expect(rows.get('e')).toBe(0)
    expect(rows.get('f')).toBe(1)

    const dense = computeLabelRows(
      [
        { id: 'a', x: 0 },
        { id: 'b', x: 1 },
        { id: 'c', x: 2 },
        { id: 'd', x: 3 },
      ],
      20,
    )
    expect(dense.get('a')).toBe(0)
    expect(dense.get('b')).toBe(1)
    expect(dense.get('c')).toBeNull()
    expect(dense.get('d')).toBeNull()
    expect(computeLabelRows([], 20).size).toBe(0)
  })
})

describe('computeCurveGeometry', () => {
  it('projects cadence onto X, speed onto Y and produces finite ray geometry', () => {
    const result = calculateGearing(cloneGearingConfig(DEFAULT_GEARING_CONFIG))
    const geometry = computeCurveGeometry(result, null, 'kmh', PLOT_RECT)
    const maxGear = result.summary.hardestGear
    const expectedMaxSpeed = maxGear.developmentM * 130 * 0.06 * 1.04

    closeTo(geometry.maxSpeed, expectedMaxSpeed, 1e-6)
    expect(geometry.plotRect).toEqual(PLOT_RECT)
    expect(geometry.zeroY).toBe(PLOT_RECT.y + PLOT_RECT.height)
    expect(geometry.rays).toHaveLength(result.gears.length)
    expect(geometry.baselineEnvelope).toBeNull()

    closeTo(
      geometry.cadenceMarkerX,
      PLOT_RECT.x + ((result.config.cadenceRpm - 40) / 90) * PLOT_RECT.width,
    )
    closeTo(
      geometry.comfortBandX.x1,
      PLOT_RECT.x + ((result.config.cadenceMinRpm - 40) / 90) * PLOT_RECT.width,
    )
    closeTo(
      geometry.comfortBandX.x2,
      PLOT_RECT.x + ((result.config.cadenceMaxRpm - 40) / 90) * PLOT_RECT.width,
    )

    for (const ray of geometry.rays) {
      expect(ray.x1).toBe(PLOT_RECT.x)
      expect(ray.x2).toBe(PLOT_RECT.x + PLOT_RECT.width)
      expect(Number.isFinite(ray.y1)).toBe(true)
      expect(Number.isFinite(ray.y2)).toBe(true)
      expect(ray.y1).toBeGreaterThanOrEqual(PLOT_RECT.y)
      expect(ray.y1).toBeLessThanOrEqual(geometry.zeroY)
      expect(ray.y2).toBeGreaterThanOrEqual(PLOT_RECT.y)
      expect(ray.y2).toBeLessThanOrEqual(ray.y1)
      expect(ray.dot.x).toBeCloseTo(geometry.cadenceMarkerX, 8)
      expect(ray.dot.y).toBeGreaterThanOrEqual(PLOT_RECT.y)
      expect(ray.dot.y).toBeLessThanOrEqual(geometry.zeroY)
      expect(ray.speedAtMin).toBeGreaterThan(0)
      expect(ray.speedAtMax).toBeGreaterThan(ray.speedAtMin)
    }

    const mphGeometry = computeCurveGeometry(result, null, 'mph', PLOT_RECT)
    expect(mphGeometry.maxSpeed).toBeLessThan(geometry.maxSpeed)
    expect(mphGeometry.rays[0].speedAtCadence).toBeCloseTo(
      kmhToUnit(result.gears[0].speedKmh, 'mph'),
      8,
    )
  })

  it('includes a four-corner baseline speed envelope polygon with boundary rays', () => {
    const result = calculateGearing(cloneGearingConfig(DEFAULT_GEARING_CONFIG))
    const baselineConfig = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    baselineConfig.wheel = { rimId: '20-406', tireWidthMm: 35, customCircumferenceMm: null }
    baselineConfig.cogs = [11, 13, 15, 18, 21, 24, 28]
    const baseline = calculateGearing(baselineConfig)
    const geometry = computeCurveGeometry(result, baseline, 'kmh', PLOT_RECT)

    expect(geometry.baselineEnvelope).not.toBeNull()
    const envelope = geometry.baselineEnvelope!
    expect(envelope.points).toHaveLength(4)
    for (const point of envelope.points) {
      expect(Number.isFinite(point.x)).toBe(true)
      expect(Number.isFinite(point.y)).toBe(true)
      expect(point.x).toBeGreaterThanOrEqual(PLOT_RECT.x)
      expect(point.x).toBeLessThanOrEqual(PLOT_RECT.x + PLOT_RECT.width)
      expect(point.y).toBeGreaterThanOrEqual(PLOT_RECT.y)
      expect(point.y).toBeLessThanOrEqual(geometry.zeroY)
    }
    const pairs = envelope.polygonPoints.split(' ').map((pair) => pair.split(',').map(Number))
    expect(pairs).toHaveLength(4)
    for (const [x, y] of pairs) {
      expect(Number.isFinite(x)).toBe(true)
      expect(Number.isFinite(y)).toBe(true)
    }
    expect(envelope.minRay.x1).toBe(PLOT_RECT.x)
    expect(envelope.maxRay.x1).toBe(PLOT_RECT.x)
    // Lower speed sits lower on screen, so the min ray y is larger than the max ray y.
    expect(envelope.minRay.y1).toBeGreaterThan(envelope.maxRay.y1)
    expect(envelope.minRay.y2).toBeGreaterThan(envelope.maxRay.y2)
  })
})
