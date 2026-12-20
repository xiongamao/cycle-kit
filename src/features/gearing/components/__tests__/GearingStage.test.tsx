import { act, fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_GEARING_CONFIG,
  calculateGearing,
  cloneGearingConfig,
  compareGearingResults,
  solveTargetSpeed,
} from '@/features/gearing/domain'
import type { GearingConfiguration } from '@/features/gearing/domain'
import {
  GEARING_STORE_KEY,
  getInitialGearingState,
  useGearingStore,
} from '@/features/gearing/store/useGearingStore'
import i18n from '@/i18n'
import { GearingStage } from '../GearingStage'

function resetStore() {
  localStorage.removeItem(GEARING_STORE_KEY)
  useGearingStore.setState(getInitialGearingState())
  localStorage.removeItem(GEARING_STORE_KEY)
}

function g(key: string, options?: Record<string, unknown>): string {
  return String(i18n.t(key, { ns: 'gearing', ...options } as never))
}

function makeResult(configure?: (config: GearingConfiguration) => void) {
  const configuration = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
  configure?.(configuration)
  return calculateGearing(configuration)
}

describe('GearingStage', () => {
  beforeEach(async () => {
    resetStore()
    await i18n.changeLanguage('zh-CN')
  })

  afterEach(async () => {
    resetStore()
    await i18n.changeLanguage('zh-CN')
  })

  it('renders unique useId-prefixed defs, the 1160 x 540 canvas, topbar and telemetry sub-bar', () => {
    const result = makeResult()
    const svgRef = createRef<SVGSVGElement>()
    const { container } = render(
      <>
        <GearingStage result={result} svgRef={svgRef} />
        <GearingStage result={result} />
      </>,
    )

    expect(svgRef.current?.getAttribute('viewBox')).toBe('0 0 1160 540')
    const svgs = [...container.querySelectorAll('svg[viewBox="0 0 1160 540"]')]
    expect(svgs).toHaveLength(2)

    const firstDefIds = new Set<string>()
    for (const svg of svgs) {
      const defIds = [...svg.querySelectorAll('defs [id]')].map((element) => element.id)
      expect(defIds.length).toBeGreaterThanOrEqual(4)
      for (const id of defIds) {
        expect(id.startsWith('gearing-stage-')).toBe(true)
        expect(firstDefIds.has(id)).toBe(false)
        firstDefIds.add(id)
      }
      const references = [...svg.querySelectorAll('*')].flatMap((element) =>
        [element.getAttribute('fill'), element.getAttribute('stroke')]
          .filter((value): value is string => Boolean(value?.startsWith('url(#')))
          .map((value) => value.slice(5, -1)),
      )
      expect(references.length).toBeGreaterThan(0)
      for (const reference of references) {
        expect(svg.querySelector(`[id="${reference}"]`)).not.toBeNull()
      }
    }

    const setup = container.querySelector('[data-part="stage-setup"]')?.textContent ?? ''
    expect(setup).toContain('2x')
    expect(setup).toContain('50/34')
    expect(setup).toContain('11-34')
    expect(setup).toContain(`(${g('cassette.speedsShort', { count: 12 })})`)
    expect(setup).toContain('700×28c')

    const etrto = container.querySelector('[data-part="stage-etrto"]')?.textContent ?? ''
    expect(etrto).toContain('28-622')
    expect(etrto).toContain('2130 mm')
    const band = container.querySelector('[data-part="stage-cadence-band"]')?.textContent ?? ''
    expect(band).toContain('80–100 rpm')

    const legendTracks = [...container.querySelectorAll('[data-part="stage-legend-track"]')].slice(0, 2)
    expect(legendTracks.map((item) => item.textContent?.trim())).toEqual(['50T', '34T'])
    expect(screen.getAllByRole('button', { name: g('stage.views.spectrum') }).length).toBe(2)
    expect(screen.getAllByRole('button', { name: g('stage.scale.log') }).length).toBe(2)
  })

  it('hides view and scale toggles in quick variant while keeping the spectrum view', () => {
    const result = makeResult()
    const { container } = render(<GearingStage result={result} variant="quick" />)
    expect(container.querySelector('[data-layer="spectrum"]')).not.toBeNull()
    expect(screen.queryByRole('button', { name: g('stage.views.spectrum') })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: g('stage.scale.log') })).not.toBeInTheDocument()
  })

  it('switches between spectrum and curves views and toggles the speed scale', () => {
    const result = makeResult()
    const { container } = render(<GearingStage result={result} />)

    expect(container.querySelector('[data-layer="spectrum"]')).not.toBeNull()
    expect(container.querySelector('[data-layer="curves"]')).toBeNull()
    expect(screen.getByRole('button', { name: g('stage.views.spectrum') })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    const logButton = screen.getByRole('button', { name: g('stage.scale.log') })
    fireEvent.click(logButton)
    expect(logButton).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByRole('button', { name: g('stage.views.curves') }))
    expect(container.querySelector('[data-layer="curves"]')).not.toBeNull()
    expect(container.querySelector('[data-layer="spectrum"]')).toBeNull()
    expect(screen.queryByRole('button', { name: g('stage.scale.log') })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: g('stage.views.spectrum') }))
    expect(container.querySelector('[data-layer="spectrum"]')).not.toBeNull()
    expect(screen.getByRole('button', { name: g('stage.scale.log') })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('supports hover, selection and keyboard access on spectrum gear nodes with inspector updates', () => {
    const result = makeResult()
    const { container } = render(<GearingStage result={result} />)
    const gear = container.querySelector(
      '[data-layer="spectrum-gear"][data-gear-id="0-0"]',
    ) as SVGGElement | null
    expect(gear).not.toBeNull()
    if (!gear) return
    expect(gear.getAttribute('aria-label')).toContain('50×11T')
    expect(container.querySelector('[data-part="inspector-hint"]')).not.toBeNull()

    fireEvent.mouseEnter(gear)
    expect(useGearingStore.getState().hoveredGearId).toBe('0-0')
    expect(container.querySelector('[data-part="inspector-gear"]')?.textContent).toBe('50×11T')
    expect(container.querySelector('[data-stat="ratio"]')?.textContent).toContain('4.55')
    expect(container.querySelector('[data-stat="speed"]')?.textContent).toContain('km/h @ 90 rpm')
    expect(container.querySelector('[data-part="gear-halo"]')).not.toBeNull()

    fireEvent.mouseLeave(gear)
    expect(useGearingStore.getState().hoveredGearId).toBeNull()
    expect(container.querySelector('[data-part="inspector-hint"]')).not.toBeNull()

    fireEvent.click(gear)
    expect(useGearingStore.getState().selectedGearId).toBe('0-0')
    expect(container.querySelector('[data-part="inspector-gear"]')?.textContent).toBe('50×11T')
    expect(gear.getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(gear)
    expect(useGearingStore.getState().selectedGearId).toBeNull()

    const keyboardGear = container.querySelector(
      '[data-layer="spectrum-gear"][data-gear-id="1-0"]',
    ) as SVGGElement | null
    expect(keyboardGear).not.toBeNull()
    if (!keyboardGear) return
    fireEvent.focus(keyboardGear)
    expect(useGearingStore.getState().hoveredGearId).toBeNull()
    expect(keyboardGear.querySelector('[data-part="gear-focus-ring"]')).not.toBeNull()
    fireEvent.keyDown(keyboardGear, { key: 'Enter' })
    expect(useGearingStore.getState().selectedGearId).toBe('1-0')
    fireEvent.keyDown(keyboardGear, { key: 'Escape' })
    expect(useGearingStore.getState().selectedGearId).toBeNull()
    fireEvent.blur(keyboardGear)
    expect(useGearingStore.getState().hoveredGearId).toBeNull()
    expect(keyboardGear.querySelector('[data-part="gear-focus-ring"]')).toBeNull()
  })

  it('highlights the target speed best match and cross-chain dimming', () => {
    const result = makeResult()
    const solution = solveTargetSpeed(result, 30, 'kmh')
    expect(solution).not.toBeNull()
    if (!solution) return
    const bestId = solution.bestMatch?.gear.id ?? ''
    const { container, rerender } = render(
      <GearingStage result={result} targetSpeedSolution={solution} />,
    )
    const bestGear = container.querySelector(
      `[data-layer="spectrum-gear"][data-gear-id="${bestId}"]`,
    )
    expect(bestGear?.getAttribute('data-target-match')).toBe('true')
    expect(bestGear?.querySelector('[data-part="gear-halo"]')).not.toBeNull()

    const crossGear = container.querySelector(
      '[data-layer="spectrum-gear"][data-gear-id="0-11"]',
    )
    expect(crossGear?.getAttribute('data-cross-chain')).toBe('true')
    expect(crossGear?.getAttribute('data-dimmed')).toBe('true')
    const crossRange = container.querySelector(
      '[data-part="gear-range"][data-range-id="0-11"]',
    )
    expect(crossRange?.getAttribute('stroke-dasharray')).toBe('3 3')
    expect(crossRange?.getAttribute('pointer-events')).toBe('none')
    fireEvent.mouseEnter(crossGear as Element)
    expect(container.querySelector('[data-part="inspector-cross-chain"]')).not.toBeNull()
    fireEvent.mouseLeave(crossGear as Element)

    const undimmedConfig = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    undimmedConfig.dimCrossChain = false
    const undimmedResult = calculateGearing(undimmedConfig)
    rerender(<GearingStage result={undimmedResult} targetSpeedSolution={solution} />)
    const undimmedGear = container.querySelector(
      '[data-layer="spectrum-gear"][data-gear-id="0-11"]',
    )
    expect(undimmedGear?.getAttribute('data-dimmed')).toBe('false')
    expect(
      container
        .querySelector('[data-part="gear-range"][data-range-id="0-11"]')
        ?.getAttribute('stroke-dasharray'),
    ).toBeNull()
  })

  it('hides hyper-dense tooth labels assigned null unless the gear becomes active', () => {
    const dense = makeResult((config) => {
      config.drivetrainMode = '1x'
      config.chainrings = [50]
      config.cogs = [10, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60]
    })
    const { container } = render(<GearingStage result={dense} />)
    const groups = [...container.querySelectorAll('[data-layer="spectrum-gear"]')]
    const hiddenGroup = groups.find(
      (group) => !container.querySelector(
        `[data-part="gear-label"][data-label-id="${group.getAttribute('data-gear-id')}"]`,
      ),
    )
    expect(hiddenGroup).toBeDefined()
    if (!hiddenGroup) return
    const hiddenId = hiddenGroup.getAttribute('data-gear-id')
    expect(hiddenId).not.toBeNull()
    if (!hiddenId) return
    expect(
      container.querySelector(`[data-part="gear-label"][data-label-id="${hiddenId}"]`),
    ).toBeNull()

    act(() => {
      useGearingStore.getState().setSelectedGearId(hiddenId)
    })
    expect(
      container.querySelector(`[data-part="gear-label"][data-label-id="${hiddenId}"]`),
    ).not.toBeNull()
  })

  it('separates decorative cadence bands below compact node hit targets on the click layer', () => {
    const result = makeResult()
    const { container } = render(<GearingStage result={result} />)
    const decor = container.querySelector('[data-layer="spectrum-decor"]')
    const nodes = container.querySelector('[data-layer="spectrum-nodes"]')
    expect(decor).not.toBeNull()
    expect(nodes).not.toBeNull()
    if (!decor || !nodes) return
    expect(
      decor.compareDocumentPosition(nodes) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    const ranges = [...container.querySelectorAll('[data-part="gear-range"]')]
    expect(ranges).toHaveLength(result.gears.length)
    for (const range of ranges) {
      expect(range.getAttribute('pointer-events')).toBe('none')
    }
    const labels = [...container.querySelectorAll('[data-part="gear-label"]')]
    expect(labels.length).toBeGreaterThan(0)
    for (const label of labels) {
      expect(label.getAttribute('pointer-events')).toBe('none')
    }

    const hit00 = container.querySelector(
      '[data-layer="spectrum-gear"][data-gear-id="0-0"] [data-part="gear-hit"]',
    )
    const hit01 = container.querySelector(
      '[data-layer="spectrum-gear"][data-gear-id="0-1"] [data-part="gear-hit"]',
    )
    expect(hit00?.getAttribute('r')).toBe('13')
    expect(hit01?.getAttribute('r')).toBe('13')
    if (!hit00 || !hit01) return
    const distance = Math.hypot(
      Number(hit00.getAttribute('cx')) - Number(hit01.getAttribute('cx')),
      Number(hit00.getAttribute('cy')) - Number(hit01.getAttribute('cy')),
    )
    expect(distance).toBeGreaterThan(26)

    fireEvent.click(hit00)
    expect(useGearingStore.getState().selectedGearId).toBe('0-0')
    const bar01 = container.querySelector('[data-part="gear-range"][data-range-id="0-1"]')
    expect(bar01).not.toBeNull()
    fireEvent.click(bar01 as Element)
    expect(useGearingStore.getState().selectedGearId).toBe('0-0')
  })

  it('draws an independent keyboard focus ring without overwriting hover in both views', () => {
    const result = makeResult()
    const { container } = render(<GearingStage result={result} />)
    const hoveredGear = container.querySelector(
      '[data-layer="spectrum-gear"][data-gear-id="0-0"]',
    ) as SVGGElement | null
    const focusedGear = container.querySelector(
      '[data-layer="spectrum-gear"][data-gear-id="1-0"]',
    ) as SVGGElement | null
    expect(hoveredGear).not.toBeNull()
    expect(focusedGear).not.toBeNull()
    if (!hoveredGear || !focusedGear) return

    fireEvent.mouseEnter(hoveredGear)
    expect(useGearingStore.getState().hoveredGearId).toBe('0-0')
    fireEvent.focus(focusedGear)
    expect(useGearingStore.getState().hoveredGearId).toBe('0-0')
    expect(focusedGear.querySelector('[data-part="gear-focus-ring"]')).not.toBeNull()
    expect(hoveredGear.querySelector('[data-part="gear-halo"]')).not.toBeNull()
    expect(hoveredGear.querySelector('[data-part="gear-focus-ring"]')).toBeNull()
    fireEvent.blur(focusedGear)
    expect(focusedGear.querySelector('[data-part="gear-focus-ring"]')).toBeNull()
    expect(useGearingStore.getState().hoveredGearId).toBe('0-0')

    fireEvent.click(screen.getByRole('button', { name: g('stage.views.curves') }))
    const focusedRay = container.querySelector(
      '[data-layer="curve-ray"][data-gear-id="1-0"]',
    ) as SVGGElement | null
    expect(focusedRay).not.toBeNull()
    if (!focusedRay) return
    fireEvent.focus(focusedRay)
    expect(useGearingStore.getState().hoveredGearId).toBe('0-0')
    expect(focusedRay.querySelector('[data-part="curve-focus-ring"]')).not.toBeNull()
    fireEvent.blur(focusedRay)
    expect(focusedRay.querySelector('[data-part="curve-focus-ring"]')).toBeNull()
  })

  it('suppresses target-speed highlights when no gear is reachable', () => {
    const result = makeResult()
    const unreachable = solveTargetSpeed(result, 200, 'kmh')
    expect(unreachable).not.toBeNull()
    const { container } = render(
      <GearingStage result={result} targetSpeedSolution={unreachable} />,
    )
    expect(container.querySelectorAll('[data-target-match="true"]')).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: g('stage.views.curves') }))
    expect(container.querySelectorAll('[data-target-match="true"]')).toHaveLength(0)
  })

  it('renders a separated baseline B band on the shared speed axis and baseline curves envelope', () => {
    const result = makeResult()
    const baseline = makeResult((config) => {
      config.wheel = { rimId: '20-406', tireWidthMm: 35, customCircumferenceMm: null }
      config.cogs = [11, 13, 15, 18, 21, 24, 28]
    })
    const comparison = compareGearingResults(result, baseline)
    const { container } = render(
      <GearingStage result={result} baseline={baseline} comparison={comparison} />,
    )

    expect(container.querySelector('[data-part="baseline-badge"]')).not.toBeNull()
    expect(container.querySelector('[data-part="stage-legend-baseline"]')).not.toBeNull()
    const baselineLayer = container.querySelector('[data-layer="baseline-spectrum"]')
    expect(baselineLayer).not.toBeNull()
    expect(baselineLayer?.querySelectorAll('[data-layer="baseline-track"]')).toHaveLength(
      baseline.tracks.length,
    )
    expect(baselineLayer?.querySelectorAll('[data-baseline-gear]')).toHaveLength(
      baseline.gears.length,
    )

    const currentNodes = [...container.querySelectorAll('[data-layer="spectrum-gear"] [data-part="gear-node"]')]
    const baselineNodes = [...container.querySelectorAll('[data-layer="baseline-spectrum"] circle')]
    const lowestCurrentY = Math.max(
      ...currentNodes.map((node) => Number(node.getAttribute('cy'))),
    )
    const baselineY = Number(baselineNodes[0]?.getAttribute('cy'))
    expect(baselineY).toBeGreaterThan(lowestCurrentY)

    fireEvent.click(screen.getByRole('button', { name: g('stage.views.curves') }))
    expect(container.querySelector('[data-layer="baseline-envelope"]')).not.toBeNull()
    expect(
      container.querySelector('[data-part="baseline-envelope-polygon"]')?.getAttribute('points'),
    ).toBeTruthy()
    expect(container.querySelector('[data-part="baseline-min-ray"]')).not.toBeNull()
    expect(container.querySelector('[data-part="baseline-max-ray"]')).not.toBeNull()
  })

  it('renders curves axes, comfort band, cadence marker, interactive rays and target halo', () => {
    const result = makeResult()
    const solution = solveTargetSpeed(result, 30, 'kmh')
    const { container } = render(
      <GearingStage result={result} targetSpeedSolution={solution} />,
    )
    fireEvent.click(screen.getByRole('button', { name: g('stage.views.curves') }))

    expect(container.querySelector('[data-layer="curves"]')).not.toBeNull()
    const comfortBand = container.querySelector('[data-part="comfort-band"]')
    expect(Number(comfortBand?.getAttribute('width'))).toBeGreaterThan(0)
    expect(container.querySelectorAll('[data-part="curves-x-tick"]')).toHaveLength(10)
    expect(container.querySelectorAll('[data-part="curves-y-tick"]').length).toBeGreaterThan(1)
    expect(container.querySelector('[data-part="cadence-marker-line"]')).not.toBeNull()
    expect(container.querySelector('[data-part="cadence-marker-label"]')?.textContent).toContain(
      '90 rpm',
    )

    const rays = container.querySelectorAll('[data-layer="curve-ray"]')
    expect(rays).toHaveLength(result.gears.length)
    const firstRay = container.querySelector(
      '[data-layer="curve-ray"][data-gear-id="0-0"]',
    ) as SVGGElement | null
    expect(firstRay).not.toBeNull()
    if (!firstRay) return
    expect(firstRay.querySelector('[data-part="curve-hit-line"]')).not.toBeNull()
    expect(firstRay.querySelector('[data-part="curve-dot"]')).not.toBeNull()

    const bestId = solution?.bestMatch?.gear.id ?? ''
    expect(
      container.querySelector(`[data-layer="curve-ray"][data-gear-id="${bestId}"]`)?.getAttribute(
        'data-target-match',
      ),
    ).toBe('true')

    fireEvent.mouseEnter(firstRay)
    expect(useGearingStore.getState().hoveredGearId).toBe('0-0')
    expect(container.querySelector('[data-part="inspector-gear"]')?.textContent).toBe('50×11T')
    fireEvent.click(firstRay)
    expect(useGearingStore.getState().selectedGearId).toBe('0-0')
    fireEvent.mouseLeave(firstRay)
    expect(container.querySelector('[data-part="inspector-gear"]')?.textContent).toBe('50×11T')
  })

  it('shows the inspector hint again when selection is cleared', () => {
    const result = makeResult()
    const { container } = render(<GearingStage result={result} />)
    act(() => {
      useGearingStore.getState().setSelectedGearId('1-11')
    })
    expect(container.querySelector('[data-part="inspector-gear"]')?.textContent).toBe('34×34T')
    act(() => {
      useGearingStore.getState().setSelectedGearId(null)
    })
    expect(container.querySelector('[data-part="inspector-hint"]')).not.toBeNull()
  })
})
