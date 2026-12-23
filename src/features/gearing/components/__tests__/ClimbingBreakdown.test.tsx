import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  BIKE_GEARING_PRESETS,
  DEFAULT_CLIMBING_CONFIG,
  DEFAULT_GEARING_CONFIG,
  calculateClimbing,
  calculateGearing,
  cloneGearingConfig,
  compareClimbingRelative,
} from '@/features/gearing/domain'
import i18n from '@/i18n'
import { ClimbingBreakdown } from '../ClimbingBreakdown'

describe('ClimbingBreakdown', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-CN')
  })

  afterEach(async () => {
    await i18n.changeLanguage('zh-CN')
  })

  it('renders headline cards, balance warning and grade table row selection', () => {
    const config = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    config.climbing = {
      ...DEFAULT_CLIMBING_CONFIG,
      gradientPct: 16,
      effortMode: 'flatSpeed',
      flatCruiseKmh: 24,
      targetCadenceRpm: 80,
    }
    const result = calculateGearing(config)
    const climbing = calculateClimbing(result)
    const onSelectGradient = vi.fn()

    const { container } = render(
      <ClimbingBreakdown
        result={result}
        climbingResult={climbing}
        onSelectGradient={onSelectGradient}
      />,
    )

    expect(container.querySelector('[data-part="climbing-card-speed"]')).not.toBeNull()
    expect(container.querySelector('[data-part="climbing-card-gear"]')).not.toBeNull()
    expect(container.querySelector('[data-part="climbing-card-upgrade"]')).not.toBeNull()
    expect(container.querySelector('[data-part="climbing-balance-warning"]')).not.toBeNull()
    expect(container.querySelector('[data-part="climbing-relative-card"]')).toBeNull()
    expect(container.querySelectorAll('[data-part="table-at-easiest"]').length).toBeGreaterThan(0)
    expect(container.querySelectorAll('[data-part="table-balance-risk"]').length).toBeGreaterThan(0)

    const activeRow = container.querySelector('[data-part="climbing-grade-row"][data-gradient="16"]')
    expect(activeRow).toHaveAttribute('aria-current', 'true')
    expect(activeRow?.textContent).toContain('34×34T · ')
    expect(activeRow?.textContent).toContain('已最轻')

    fireEvent.click(
      container.querySelector('[data-part="climbing-grade-row"][data-gradient="10"]') as HTMLElement,
    )
    expect(onSelectGradient).toHaveBeenCalledWith(10)

    const gradeButton = screen.getByRole('button', { name: /切换至 8% 坡度/ })
    fireEvent.click(gradeButton)
    expect(onSelectGradient).toHaveBeenCalledWith(8)
  })

  it('renders power-free A vs B relative effort comparison when baseline is pinned', () => {
    const baseCfg = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    baseCfg.cogs = [11, 12, 13, 14, 15, 17, 19, 21, 24, 28]
    const upgradeCfg = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    upgradeCfg.climbing = { ...DEFAULT_CLIMBING_CONFIG, gradientPct: 10 }

    const current = calculateGearing(upgradeCfg)
    const baseline = calculateGearing(baseCfg)
    const climbing = calculateClimbing(current)
    const relative = compareClimbingRelative(current, baseline, 10)

    const { container } = render(
      <ClimbingBreakdown
        result={current}
        climbingResult={climbing}
        baseline={baseline}
        climbingRelative={relative}
        onSelectGradient={() => {}}
      />,
    )

    const card = container.querySelector('[data-part="climbing-relative-card"]')
    expect(card).not.toBeNull()
    expect(card?.textContent).toContain('+21.4%')
    expect(card?.textContent).toContain('-17.6%')
    expect(card?.textContent).toContain('10% → 8.2%')
  })

  it('suppresses safeHint and shows balance warning at 7.5% when speed drops below 5.5 km/h', () => {
    const config = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    config.climbing = {
      ...DEFAULT_CLIMBING_CONFIG,
      gradientPct: 7.5,
      effortMode: 'watts',
      customPowerW: 50,
      riderWeightKg: 130,
      bikeWeightKg: 30,
    }
    const result = calculateGearing(config)
    const climbing = calculateClimbing(result)
    const { container } = render(
      <ClimbingBreakdown
        result={result}
        climbingResult={climbing}
        onSelectGradient={() => {}}
      />,
    )

    expect(climbing.speedKmh).toBeLessThan(5.5)
    expect(container.querySelector('[data-part="climbing-balance-warning"]')).not.toBeNull()
    expect(
      screen.queryByText(String(i18n.t('climbing.breakdown.speedCard.safeHint', { ns: 'gearing' }))),
    ).not.toBeInTheDocument()
  })

  it('uses boundary-aware precision at 5.0 W/kg on 16% so cadence and ratio match feel badge', () => {
    const config = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    config.climbing = {
      ...DEFAULT_CLIMBING_CONFIG,
      gradientPct: 16,
      effortMode: 'wPerKg',
      riderWPerKg: 5.0,
      targetCadenceRpm: 75,
    }
    const result = calculateGearing(config)
    const climbing = calculateClimbing(result)

    const { container } = render(
      <ClimbingBreakdown
        result={result}
        climbingResult={climbing}
        onSelectGradient={() => {}}
      />,
    )

    const row16 = container.querySelector('[data-part="climbing-grade-row"][data-gradient="16"]')
    expect(row16).not.toBeNull()
    expect(row16?.textContent).toContain('74.7 rpm')
    expect(row16?.textContent).not.toContain('75 rpm')
    expect(row16?.textContent).toContain('稳态可骑')
    expect(row16?.textContent).toContain('≤ 0.996')
    expect(row16?.textContent).not.toContain('≤ 1.00')
    expect(row16?.textContent).toContain('34×35T')

    const gearCard = container.querySelector('[data-part="climbing-card-gear"]')
    const upgradeCard = container.querySelector('[data-part="climbing-card-upgrade"]')
    expect(gearCard?.textContent).toContain('74.7 rpm')
    expect(upgradeCard?.textContent).toContain('≤ 0.996')
  })

  it('caps the easy-spin legend at spinThresholdRpm and labels spinning out rows in both locales', async () => {
    const config = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    config.drivetrainMode = '1x'
    config.chainrings = [20]
    config.cogs = [11]
    config.climbing = {
      ...DEFAULT_CLIMBING_CONFIG,
      gradientPct: 4,
      effortMode: 'wPerKg',
      riderWPerKg: 5.8,
      targetCadenceRpm: 75,
    }
    const result = calculateGearing(config)
    const climbing = calculateClimbing(result)

    const { container, rerender } = render(
      <ClimbingBreakdown
        result={result}
        climbingResult={climbing}
        onSelectGradient={() => {}}
      />,
    )

    const row4 = container.querySelector('[data-part="climbing-grade-row"][data-gradient="4"]')
    expect(container.textContent).toContain('75–105')
    expect(container.textContent).toContain('>105')
    expect(row4?.textContent).toContain('过轻踩空')

    await i18n.changeLanguage('en')
    rerender(
      <ClimbingBreakdown
        result={result}
        climbingResult={climbing}
        onSelectGradient={() => {}}
      />,
    )

    expect(container.textContent).toContain('75–105')
    expect(container.textContent).toContain('>105')
    expect(container.querySelector('[data-part="climbing-grade-row"][data-gradient="4"]')?.textContent).toContain(
      'Spinning Out',
    )
  })

  it('preserves >60T boundary precision for road-1x-13s at Casual 2.1 W/kg on 8%', () => {
    const preset = BIKE_GEARING_PRESETS.find((item) => item.id === 'road-1x-13s')
    expect(preset).toBeDefined()
    if (!preset) return

    const config = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    config.drivetrainMode = preset.drivetrainMode
    config.chainrings = [...preset.chainrings]
    config.cogs = [...preset.cogs]
    config.wheel = { ...preset.wheel }
    config.climbing = {
      ...DEFAULT_CLIMBING_CONFIG,
      gradientPct: 8,
      effortMode: 'wPerKg',
      riderWPerKg: 2.1,
      targetCadenceRpm: 75,
    }
    const result = calculateGearing(config)
    const climbing = calculateClimbing(result)

    const { container } = render(
      <ClimbingBreakdown
        result={result}
        climbingResult={climbing}
        onSelectGradient={() => {}}
      />,
    )

    const upgradeCard = container.querySelector('[data-part="climbing-card-upgrade"]')
    expect(upgradeCard?.textContent).toContain('≤ 0.799')
    expect(upgradeCard?.textContent).toContain('超过 60T')
    expect(upgradeCard?.textContent).not.toContain('≤ 0.80')

    const row8 = container.querySelector('[data-part="climbing-grade-row"][data-gradient="8"]')
    expect(row8?.textContent).toContain('≤ 0.799')
    expect(row8?.textContent).toContain('>60T')
    expect(row8?.textContent).not.toContain('≤ 0.80')
  })
})
