import { render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_GEARING_CONFIG,
  calculateGearing,
  cloneGearingConfig,
  compareGearingResults,
} from '@/features/gearing/domain'
import type { GearingConfiguration } from '@/features/gearing/domain'
import i18n from '@/i18n'
import { MetricsStrip } from '../MetricsStrip'

function g(key: string, options?: Record<string, unknown>): string {
  return String(i18n.t(key, { ns: 'gearing', ...options } as never))
}

function makeResult(configure?: (config: GearingConfiguration) => void) {
  const configuration = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
  configure?.(configuration)
  return calculateGearing(configuration)
}

describe('MetricsStrip', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-CN')
  })

  afterEach(async () => {
    await i18n.changeLanguage('zh-CN')
  })

  it('renders four warm-stone KPI cards with live summary values and no deltas without comparison', () => {
    const result = makeResult()
    const { container } = render(<MetricsStrip result={result} baseline={null} comparison={null} />)

    const cards = [...container.querySelectorAll('article[data-metric]')]
    expect(cards.map((card) => card.getAttribute('data-metric'))).toEqual([
      'gearRange',
      'speedSpan',
      'rollout',
      'effective',
    ])
    expect(container.querySelectorAll('[data-part^="metric-delta-"]')).toHaveLength(0)

    const gearRange = container.querySelector('[data-metric="gearRange"]')?.textContent ?? ''
    expect(gearRange).toContain('455%')
    expect(gearRange).toContain(result.summary.minRatio.toFixed(2))
    expect(gearRange).toContain(result.summary.maxRatio.toFixed(2))
    expect(gearRange).toContain('34×34T')
    expect(gearRange).toContain('50×11T')

    const speedSpan = container.querySelector('[data-metric="speedSpan"]')?.textContent ?? ''
    expect(speedSpan).toContain('11.5 – 52.3')
    expect(speedSpan).toContain('km/h')
    expect(speedSpan).toContain('@ 90 rpm')

    const rollout = container.querySelector('[data-metric="rollout"]')?.textContent ?? ''
    expect(rollout).toContain(result.summary.minDevelopmentM.toFixed(2))
    expect(rollout).toContain(result.summary.maxDevelopmentM.toFixed(2))
    expect(rollout).toContain('700×28c')
    expect(rollout).toContain(result.summary.minEquivalentRatio.toFixed(2))

    const effective = container.querySelector('[data-metric="effective"]')?.textContent ?? ''
    expect(effective).toContain('18 / 24')
    expect(effective).toContain('20')
    expect(effective).toContain(result.summary.maxAdjacentStepPct.toFixed(1))
    expect(effective).toContain(result.summary.avgAdjacentStepPct.toFixed(1))
    expect(container.textContent).toContain(g('metrics.sectionTitle'))
  })

  it('renders signed delta badges when comparing against a baseline', () => {
    const result = makeResult()
    const baseline = makeResult((config) => {
      config.drivetrainMode = '1x'
      config.chainrings = [42]
      config.cogs = [10, 12, 14, 16, 18, 21, 24, 28, 32, 36, 40, 45]
      config.wheel = { rimId: '700c', tireWidthMm: 40, customCircumferenceMm: null }
    })
    const comparison = compareGearingResults(result, baseline)
    const { container } = render(
      <MetricsStrip result={result} baseline={baseline} comparison={comparison} />,
    )

    const deltas = [...container.querySelectorAll('[data-part^="metric-delta-"]')]
    expect(deltas).toHaveLength(4)
    for (const delta of deltas) {
      expect(delta.textContent).toContain('Δ')
      expect(delta.textContent?.trim().length).toBeGreaterThan(3)
    }
    const speedDelta = container.querySelector('[data-part="metric-delta-speedSpan"]')
    expect(speedDelta?.textContent).toContain('km/h')
    const rolloutDelta = container.querySelector('[data-part="metric-delta-rollout"]')
    expect(rolloutDelta?.textContent).toContain('m')
    expect(container.textContent).toContain(g('metrics.comparing'))
  })

  it('computes speed KPI deltas from displayed nominal cadence speeds for 90 to 100 rpm in km/h and mph', () => {
    const baselineKmh = makeResult((config) => {
      config.cadenceRpm = 90
    })
    const currentKmh = makeResult((config) => {
      config.cadenceRpm = 100
    })
    const comparisonKmh = compareGearingResults(currentKmh, baselineKmh)
    const { container, unmount } = render(
      <MetricsStrip result={currentKmh} baseline={baselineKmh} comparison={comparisonKmh} />,
    )
    const currentMaxKmh = Math.max(...currentKmh.gears.map((gear) => gear.speedKmh))
    const baselineNominalMaxKmh = Math.max(...baselineKmh.gears.map((gear) => gear.speedKmh))
    const expectedKmhDelta = currentMaxKmh - baselineNominalMaxKmh
    const kmhDelta = container.querySelector('[data-part="metric-delta-speedSpan"]')
    const kmhDeltaText = kmhDelta?.textContent ?? ''
    expect(kmhDeltaText).toContain(`+${expectedKmhDelta.toFixed(1)} km/h`)
    expect(kmhDeltaText).not.toContain('+0.0')
    const currentMinKmh = Math.min(...currentKmh.gears.map((gear) => gear.speedKmh))
    const baselineMinKmh = Math.min(...baselineKmh.gears.map((gear) => gear.speedKmh))
    expect(kmhDelta?.getAttribute('data-min-delta')).toContain(
      `+${(currentMinKmh - baselineMinKmh).toFixed(1)} km/h`,
    )

    unmount()
    const baselineMph = makeResult((config) => {
      config.cadenceRpm = 90
      config.speedUnit = 'mph'
    })
    const currentMph = makeResult((config) => {
      config.cadenceRpm = 100
      config.speedUnit = 'mph'
    })
    const comparisonMph = compareGearingResults(currentMph, baselineMph)
    const mphRender = render(
      <MetricsStrip result={currentMph} baseline={baselineMph} comparison={comparisonMph} />,
    )
    const currentMaxMph = Math.max(...currentMph.gears.map((gear) => gear.speedKmh / 1.609344))
    const baselineNominalMaxMph = Math.max(...baselineMph.gears.map((gear) => gear.speedKmh / 1.609344))
    const expectedMphDelta = currentMaxMph - baselineNominalMaxMph
    const mphDeltaText = mphRender.container.querySelector('[data-part="metric-delta-speedSpan"]')?.textContent ?? ''
    expect(mphDeltaText).toContain(`+${expectedMphDelta.toFixed(1)} mph`)
    expect(mphRender.container.querySelector('[data-metric="speedSpan"]')?.textContent).toContain(
      currentMaxMph.toFixed(1),
    )
  })

  it('shows compact comparison cadence speed sub-lines in the speed span card', () => {
    const result = makeResult()
    const { container, rerender } = render(<MetricsStrip result={result} />)
    const cardText = () =>
      container.querySelector('[data-metric="speedSpan"]')?.textContent ?? ''

    expect(cardText()).toContain('60 rpm · 7.7–34.9 km/h')
    expect(cardText()).toContain('110 rpm · 14.1–63.9 km/h')

    rerender(
      <MetricsStrip
        result={makeResult((config) => {
          config.compareCadencesRpm = []
        })}
      />,
    )
    expect(cardText()).not.toContain('60 rpm ·')

    rerender(
      <MetricsStrip
        result={makeResult((config) => {
          config.speedUnit = 'mph'
          config.compareCadencesRpm = [60]
        })}
      />,
    )
    expect(cardText()).toContain('60 rpm ·')
    expect(cardText()).toContain('mph')
    expect(cardText()).not.toContain('110 rpm ·')
  })

  it('converts the speed span card to mph when configured', () => {
    const result = makeResult((config) => {
      config.speedUnit = 'mph'
    })
    const { container } = render(<MetricsStrip result={result} />)
    const speedSpan = container.querySelector('[data-metric="speedSpan"]')?.textContent ?? ''
    const firstMph = result.gears[0].speedKmh / 1.609344
    expect(speedSpan).toContain('mph')
    expect(speedSpan).toContain('@ 90 rpm')
    expect(speedSpan).toContain(firstMph.toFixed(1))
  })
})
