import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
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

    const activeRow = container.querySelector('[data-part="climbing-grade-row"][data-gradient="16"]')
    expect(activeRow).toHaveAttribute('aria-current', 'true')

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
})
