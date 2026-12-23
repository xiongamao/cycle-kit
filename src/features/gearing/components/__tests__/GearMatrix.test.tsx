import { act, fireEvent, render, screen } from '@testing-library/react'
import { useMemo, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_GEARING_CONFIG,
  calculateGearing,
  cloneGearingConfig,
  solveTargetSpeed,
} from '@/features/gearing/domain'
import type { GearingConfiguration, GearingResult } from '@/features/gearing/domain'
import {
  GEARING_STORE_KEY,
  getInitialGearingState,
  useGearingStore,
} from '@/features/gearing/store/useGearingStore'
import i18n from '@/i18n'
import { GearMatrix } from '../GearMatrix'

function resetStore() {
  localStorage.removeItem(GEARING_STORE_KEY)
  useGearingStore.setState(getInitialGearingState())
  localStorage.removeItem(GEARING_STORE_KEY)
}

function g(key: string, options?: Record<string, unknown>): string {
  return String(i18n.t(key, { ns: 'gearing', ...options } as never))
}

function makeResult(configure?: (config: GearingConfiguration) => void): GearingResult {
  const configuration = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
  configure?.(configuration)
  return calculateGearing(configuration)
}

function MatrixHarness({ result }: { result: GearingResult }) {
  const [targetSpeedInput, setTargetSpeedInput] = useState('')
  const targetSpeedSolution = useMemo(() => {
    if (targetSpeedInput.trim().length === 0) return null
    return solveTargetSpeed(result, Number(targetSpeedInput), result.config.speedUnit)
  }, [result, targetSpeedInput])

  return (
    <GearMatrix
      result={result}
      targetSpeedInput={targetSpeedInput}
      onTargetSpeedInputChange={setTargetSpeedInput}
      targetSpeedSolution={targetSpeedSolution}
    />
  )
}

describe('GearMatrix', () => {
  beforeEach(async () => {
    resetStore()
    await i18n.changeLanguage('zh-CN')
  })

  afterEach(async () => {
    resetStore()
    await i18n.changeLanguage('zh-CN')
  })

  it('renders metric selector, target input, scroll wrapper and all gear cells', () => {
    const result = makeResult()
    const { container } = render(<MatrixHarness result={result} />)

    for (const metric of [
      'speed',
      'ratio',
      'development',
      'gearInches',
      'equivalentRatio',
      'stepPct',
    ] as const) {
      const button = screen.getByRole('button', { name: g(`matrix.metrics.${metric}`) })
      expect(button).toBeInTheDocument()
      expect(button).toHaveAttribute('aria-pressed', metric === 'speed' ? 'true' : 'false')
    }

    const targetInput = screen.getByRole('textbox', {
      name: g('matrix.target.inputLabel', { unit: 'km/h' }),
    })
    expect(targetInput).toHaveValue('')
    const clearButton = screen.getByRole('button', { name: g('matrix.target.clear') })
    expect(clearButton).toBeDisabled()
    const recommendation = container.querySelector('[data-part="target-recommendation"]')
    expect(recommendation?.getAttribute('data-state')).toBe('empty')
    expect(recommendation?.textContent).toBe(g('matrix.target.hint'))

    const scrollWrapper = container.querySelector('[data-part="gear-matrix-scroll"]')
    expect(scrollWrapper).not.toBeNull()
    expect(scrollWrapper?.className).toContain('overflow-x-auto')
    expect(container.querySelectorAll('tbody tr')).toHaveLength(result.tracks.length)
    expect(screen.getAllByRole('columnheader')).toHaveLength(result.config.cogs.length + 1)
    const cells = container.querySelectorAll('tbody button[data-gear-id]')
    expect(cells).toHaveLength(result.gears.length)
    const firstCell = container.querySelector(
      'tbody button[data-gear-id="0-0"]',
    ) as HTMLButtonElement | null
    expect(firstCell?.textContent).toBe(result.gears[0].speedKmh.toFixed(1))
  })

  it('switches displayed metrics including adjacent step percentages', () => {
    const result = makeResult()
    const { container } = render(<MatrixHarness result={result} />)
    const cell = (id: string) =>
      container.querySelector(`tbody button[data-gear-id="${id}"]`)?.textContent ?? ''

    fireEvent.click(screen.getByRole('button', { name: g('matrix.metrics.ratio') }))
    expect(cell('0-0')).toBe(result.gears[0].ratio.toFixed(2))

    fireEvent.click(screen.getByRole('button', { name: g('matrix.metrics.development') }))
    expect(cell('0-0')).toBe(result.gears[0].developmentM.toFixed(2))

    fireEvent.click(screen.getByRole('button', { name: g('matrix.metrics.gearInches') }))
    expect(cell('0-0')).toBe(result.gears[0].gearInches.toFixed(1))

    fireEvent.click(screen.getByRole('button', { name: g('matrix.metrics.equivalentRatio') }))
    expect(cell('0-0')).toBe(result.gears[0].equivalentRatio.toFixed(2))

    fireEvent.click(screen.getByRole('button', { name: g('matrix.metrics.stepPct') }))
    expect(cell('0-0')).toBe('—')
    expect(cell('0-1')).toBe(`${((12 / 11 - 1) * 100).toFixed(1)}%`)
  })

  it('applies muted hatched styling to dimmed cross-chain cells only', () => {
    const result = makeResult()
    const { container, rerender } = render(<MatrixHarness result={result} />)
    const crossCell = container.querySelector(
      'tbody button[data-gear-id="0-11"]',
    ) as HTMLButtonElement | null
    expect(crossCell?.getAttribute('data-cross-chain')).toBe('true')
    expect(crossCell?.getAttribute('data-dimmed')).toBe('true')
    expect(crossCell?.style.backgroundImage).toContain('repeating-linear-gradient')

    const regularCell = container.querySelector(
      'tbody button[data-gear-id="0-0"]',
    ) as HTMLButtonElement | null
    expect(regularCell?.getAttribute('data-dimmed')).toBe('false')
    expect(regularCell?.style.backgroundImage).toBe('')

    const undimmed = makeResult((config) => {
      config.dimCrossChain = false
    })
    rerender(<MatrixHarness result={undimmed} />)
    const undimmedCross = container.querySelector(
      'tbody button[data-gear-id="0-11"]',
    ) as HTMLButtonElement | null
    expect(undimmedCross?.getAttribute('data-dimmed')).toBe('false')
    expect(undimmedCross?.style.backgroundImage).toBe('')
  })

  it('syncs hover and selection bidirectionally with the gearing store', () => {
    const result = makeResult()
    const { container } = render(<GearMatrix result={result} targetSpeedInput="" onTargetSpeedInputChange={() => {}} targetSpeedSolution={null} />)
    const cell = (id: string) =>
      container.querySelector(`tbody button[data-gear-id="${id}"]`) as HTMLButtonElement

    fireEvent.mouseEnter(cell('0-1'))
    expect(useGearingStore.getState().hoveredGearId).toBe('0-1')
    expect(cell('0-1').getAttribute('data-hovered')).toBe('true')
    fireEvent.mouseLeave(cell('0-1'))
    expect(useGearingStore.getState().hoveredGearId).toBeNull()

    fireEvent.click(cell('0-1'))
    expect(useGearingStore.getState().selectedGearId).toBe('0-1')
    expect(cell('0-1').getAttribute('data-selected')).toBe('true')
    expect(cell('0-1').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(cell('0-1'))
    expect(useGearingStore.getState().selectedGearId).toBeNull()

    act(() => {
      useGearingStore.getState().setSelectedGearId('1-2')
      useGearingStore.getState().setHoveredGearId('0-3')
    })
    expect(cell('1-2').getAttribute('data-selected')).toBe('true')
    expect(cell('0-3').getAttribute('data-hovered')).toBe('true')

    fireEvent.focus(cell('1-0'))
    expect(useGearingStore.getState().hoveredGearId).toBe('1-0')
    fireEvent.blur(cell('1-0'))
    expect(useGearingStore.getState().hoveredGearId).toBeNull()
  })

  it('highlights target-speed matches and renders in-band, out-of-band and out-of-range recommendations', () => {
    const result = makeResult()
    const inBandSolution = solveTargetSpeed(result, 30, 'kmh')
    expect(inBandSolution).not.toBeNull()
    if (!inBandSolution) return
    const bestId = inBandSolution.bestMatch?.gear.id ?? ''
    const { container, rerender } = render(
      <GearMatrix
        result={result}
        targetSpeedInput="30"
        onTargetSpeedInputChange={() => {}}
        targetSpeedSolution={inBandSolution}
      />,
    )
    const bestCell = container.querySelector(
      `tbody button[data-gear-id="${bestId}"]`,
    )
    expect(bestCell?.getAttribute('data-target-match')).toBe('true')
    const inBandPill = container.querySelector('[data-part="target-recommendation"]')
    expect(inBandPill?.getAttribute('data-state')).toBe('in-band')
    expect(inBandPill?.textContent).toContain(
      `${inBandSolution.bestMatch?.gear.ringTeeth}×${inBandSolution.bestMatch?.gear.cogTeeth}T`,
    )
    expect(inBandPill?.textContent).toContain('rpm')

    const outOfBandSolution = solveTargetSpeed(result, 70, 'kmh')
    const outOfBandPill = (() => {
      rerender(
        <GearMatrix
          result={result}
          targetSpeedInput="70"
          onTargetSpeedInputChange={() => {}}
          targetSpeedSolution={outOfBandSolution}
        />,
      )
      return container.querySelector('[data-part="target-recommendation"]')
    })()
    expect(outOfBandPill?.getAttribute('data-state')).toBe('out-of-band')
    const outOfBandBestId = outOfBandSolution?.bestMatch?.gear.id ?? ''
    expect(
      container
        .querySelector(`tbody button[data-gear-id="${outOfBandBestId}"]`)
        ?.getAttribute('data-target-match'),
    ).toBe('true')

    const outOfRangeSolution = solveTargetSpeed(result, 200, 'kmh')
    rerender(
      <GearMatrix
        result={result}
        targetSpeedInput="200"
        onTargetSpeedInputChange={() => {}}
        targetSpeedSolution={outOfRangeSolution}
      />,
    )
    const outOfRangePill = container.querySelector('[data-part="target-recommendation"]')
    expect(outOfRangePill?.getAttribute('data-state')).toBe('out-of-range')
    expect(outOfRangePill?.textContent).toBe(g('matrix.target.outOfRange'))
    expect(container.querySelectorAll('[data-target-match="true"]')).toHaveLength(0)
  })

  it('updates target speed input, shows invalid feedback and clears with the Clear button', () => {
    const result = makeResult()
    const { container } = render(<MatrixHarness result={result} />)
    const input = screen.getByRole('textbox', {
      name: g('matrix.target.inputLabel', { unit: 'km/h' }),
    })
    const clearButton = screen.getByRole('button', { name: g('matrix.target.clear') })

    fireEvent.change(input, { target: { value: '30' } })
    expect(input).toHaveValue('30')
    expect(clearButton).not.toBeDisabled()
    const pill = container.querySelector('[data-part="target-recommendation"]')
    expect(['in-band', 'out-of-band']).toContain(pill?.getAttribute('data-state'))
    expect(pill?.textContent).toContain('rpm')

    fireEvent.change(input, { target: { value: 'abc' } })
    expect(pill?.getAttribute('data-state')).toBe('out-of-range')
    expect(pill?.textContent).toBe(g('matrix.target.invalid'))

    fireEvent.click(clearButton)
    expect(input).toHaveValue('')
    expect(clearButton).toBeDisabled()
    expect(pill?.getAttribute('data-state')).toBe('empty')
    expect(pill?.textContent).toBe(g('matrix.target.hint'))
  })

  it('respects mph speed unit labels in both input and cell values', () => {
    const result = makeResult((config) => {
      config.speedUnit = 'mph'
    })
    const { container } = render(<MatrixHarness result={result} />)
    expect(
      screen.getByRole('textbox', { name: g('matrix.target.inputLabel', { unit: 'mph' }) }),
    ).toBeInTheDocument()
    const firstCell = container.querySelector('tbody button[data-gear-id="0-0"]')
    expect(firstCell?.textContent).toBe((result.gears[0].speedKmh / 1.609344).toFixed(1))
  })

  it('supports the climbCadence matrix metric with zone tagging', () => {
    const result = makeResult()
    const { container } = render(<MatrixHarness result={result} />)
    fireEvent.click(screen.getByRole('button', { name: g('matrix.metrics.climbCadence') }))

    const easiest = container.querySelector('tbody button[data-gear-id="1-11"]')
    expect(easiest).not.toBeNull()
    expect(easiest?.getAttribute('data-climb-zone')).toBeTruthy()
    expect(easiest?.getAttribute('aria-label')).toContain('rpm')
  })
})
