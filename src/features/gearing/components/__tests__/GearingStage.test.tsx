import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  BIKE_GEARING_PRESETS,
  DEFAULT_GEARING_CONFIG,
  calculateClimbing,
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
import { exportSvgFile } from '@/lib/exportImage'
import { GearingStage } from '../GearingStage'
import { compareCadenceColorFor, trackColorFor } from '../stage/stageLayout'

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

const CURVES_PLOT_X = 118
const CURVES_PLOT_Y = 86
const CURVES_PLOT_RIGHT = 1124
const CURVES_PILL_WIDTH = 98
const CURVES_PILL_HEIGHT = 30

function getCurvesPillRects(container: HTMLElement): SVGRectElement[] {
  return [
    ...container.querySelectorAll(
      '[data-part="cadence-marker-pill"], [data-part="compare-cadence-pill"] rect',
    ),
  ] as SVGRectElement[]
}

function expectSingleRowPills(container: HTMLElement, expectedCount: number) {
  const rects = getCurvesPillRects(container)
  expect(rects).toHaveLength(expectedCount)
  const centers: number[] = []
  for (const rect of rects) {
    const x = Number(rect.getAttribute('x'))
    const y = Number(rect.getAttribute('y'))
    const width = Number(rect.getAttribute('width'))
    const height = Number(rect.getAttribute('height'))
    expect(width).toBe(CURVES_PILL_WIDTH)
    expect(height).toBe(CURVES_PILL_HEIGHT)
    expect(y).toBe(CURVES_PLOT_Y - 38)
    expect(y + height).toBe(CURVES_PLOT_Y - 8)
    expect(y + height <= CURVES_PLOT_Y).toBe(true)
    expect(x).toBeGreaterThanOrEqual(CURVES_PLOT_X)
    expect(x + width).toBeLessThanOrEqual(CURVES_PLOT_RIGHT)
    centers.push(x + width / 2)
  }
  centers.sort((a, b) => a - b)
  for (let index = 1; index < centers.length; index += 1) {
    expect(centers[index] - centers[index - 1]).toBeGreaterThanOrEqual(
      CURVES_PILL_WIDTH,
    )
    expect(centers[index] - centers[index - 1]).toBeGreaterThanOrEqual(
      CURVES_PILL_WIDTH + 8 - 1e-6,
    )
  }
  return centers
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

  it('renders unique useId-prefixed defs, the compact dynamic canvas, topbar and telemetry sub-bar', () => {
    const result = makeResult()
    const svgRef = createRef<SVGSVGElement>()
    const { container } = render(
      <>
        <GearingStage result={result} svgRef={svgRef} />
        <GearingStage result={result} />
      </>,
    )

    expect(svgRef.current?.getAttribute('viewBox')).toBe('0 0 1160 344')
    const svgs = [...container.querySelectorAll('svg[viewBox="0 0 1160 344"]')]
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
    const comparePills = [
      ...container.querySelectorAll('[data-part="stage-compare-cadence"]'),
    ].slice(0, 2)
    expect(comparePills.map((pill) => pill.textContent?.trim())).toEqual([
      '60 rpm',
      '110 rpm',
    ])
    expect(comparePills.map((pill) => pill.getAttribute('data-compare-cadence'))).toEqual([
      '60',
      '110',
    ])

    const legendTracks = [...container.querySelectorAll('[data-part="stage-legend-track"]')].slice(0, 2)
    expect(legendTracks.map((item) => item.textContent?.trim())).toEqual(['50T', '34T'])
    expect(screen.getAllByRole('button', { name: g('stage.views.spectrum') }).length).toBe(2)
    expect(screen.getAllByRole('button', { name: g('stage.scale.log') }).length).toBe(2)
  })

  it('shows spectrum and climbing toggles in quick variant while hiding curves and scale toggles', () => {
    const result = makeResult()
    const { container } = render(<GearingStage result={result} variant="quick" />)
    expect(container.querySelector('[data-layer="spectrum"]')).not.toBeNull()
    expect(screen.getByRole('button', { name: g('stage.views.spectrum') })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: g('stage.views.climbing') })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: g('stage.views.curves') })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: g('stage.scale.log') })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: g('stage.views.climbing') }))
    expect(container.querySelector('[data-layer="climbing"]')).not.toBeNull()
    expect(container.querySelector('[data-layer="spectrum"]')).toBeNull()
  })

  it('switches to climbing view with cursor pill above plot, baseline curve, 3-band inspector and SVG export', () => {
    const result = makeResult()
    const baseline = makeResult((config) => {
      config.cogs = [11, 12, 13, 14, 15, 17, 19, 21, 24, 28]
    })
    const svgRef = createRef<SVGSVGElement>()
    const { container } = render(
      <GearingStage result={result} baseline={baseline} svgRef={svgRef} />,
    )

    fireEvent.click(screen.getByRole('button', { name: g('stage.views.climbing') }))
    expect(svgRef.current?.getAttribute('viewBox')).toBe('0 0 1160 500')
    expect(container.querySelector('[data-layer="climbing"]')).not.toBeNull()
    expect(container.querySelector('[data-layer="climbing-baseline"]')).not.toBeNull()

    const pillRect = container.querySelector('[data-part="climbing-cursor-pill"] rect')
    expect(pillRect).not.toBeNull()
    expect(Number(pillRect?.getAttribute('y')) + Number(pillRect?.getAttribute('height'))).toBeLessThanOrEqual(86)

    const inspector = container.querySelector('[data-part="gear-inspector"]') as HTMLElement
    expect(inspector.children).toHaveLength(3)
    expect([...inspector.children].map((el) => el.getAttribute('data-band'))).toEqual([
      'header',
      'speed',
      'metrics',
    ])
    expect(inspector.querySelector('[data-part="inspector-climb-zone"]')).not.toBeNull()
    expect(inspector.querySelectorAll('[data-part="inspector-speed-pill"]')).toHaveLength(3)
    expect(inspector.querySelectorAll('[data-stat]')).toHaveLength(6)
    const climb = calculateClimbing(result)
    const expectedHardestGap = Math.abs(
      (result.gears[0].developmentM / climb.recommendation.requiredDevelopmentM - 1) * 100,
    ).toFixed(1)
    const expectedEasiestGap = Math.abs(climb.recommendation.gapPct).toFixed(1)

    expect(inspector.querySelector('[data-stat="vsBaselineForce"]')).not.toBeNull()
    expect(inspector.querySelector('[data-stat="equivalentRatio"] dt')?.textContent).toContain(
      g('climbing.inspector.equivTarget'),
    )
    expect(inspector.querySelector('[data-stat="equivalentRatio"] dd')?.textContent).toBe(
      `≤ ${climb.recommendation.requiredEquivalentRatio.toFixed(2)}`,
    )
    expect(inspector.querySelector('[data-stat="ratioGap"] dd')?.textContent).toContain(
      `${expectedEasiestGap}%`,
    )

    // Hovering 50×11 (0-0) curve switches to actual gear equiv ratio and active gear gap
    const hardestCurve = container.querySelector('[data-part="climbing-gear-curve"][data-gear-id="0-0"]')
    expect(hardestCurve).not.toBeNull()
    if (hardestCurve) fireEvent.mouseEnter(hardestCurve)
    expect(inspector.querySelector('[data-stat="equivalentRatio"] dt')?.textContent).toContain(
      g('climbing.inspector.equivActual'),
    )
    expect(inspector.querySelector('[data-stat="equivalentRatio"] dd')?.textContent).toBe('4.55')
    expect(inspector.querySelector('[data-stat="ratioGap"] dd')?.textContent).toContain(
      `${expectedHardestGap}%`,
    )

    // Hovering a gear curve updates inspector scope pill and shows single-gear pedal force
    const dot = container.querySelector('[data-part="climbing-gear-dot"][data-gear-id="1-11"]')
    expect(dot).not.toBeNull()
    if (dot) fireEvent.mouseEnter(dot)
    expect(inspector.getAttribute('data-inspector-mode')).toBe('hovered')
    expect(inspector.querySelector('[data-part="inspector-scope-pill"]')?.textContent).toBe('34×34T')
    expect(inspector.querySelector('[data-stat="pedalForce"]')).not.toBeNull()

    // Compatible with viewBox-aware exportSvgFile
    const createObjectURL = vi.fn(() => 'blob:climbing-svg')
    const revokeObjectURL = vi.fn()
    const click = vi.fn()
    const origCreate = URL.createObjectURL
    const origRevoke = URL.revokeObjectURL
    const origCreateEl = document.createElement.bind(document)
    URL.createObjectURL = createObjectURL
    URL.revokeObjectURL = revokeObjectURL
    const spy = vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const el = origCreateEl(tag)
      if (tag === 'a') el.click = click
      return el
    })
    try {
      exportSvgFile(svgRef.current!, 'climbing-test.svg')
      expect(createObjectURL).toHaveBeenCalledTimes(1)
      expect(click).toHaveBeenCalledTimes(1)
    } finally {
      spy.mockRestore()
      URL.createObjectURL = origCreate
      URL.revokeObjectURL = origRevoke
    }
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
    expect(container.querySelector('[data-part="inspector-hint"]')).toBeNull()
    expect(container.querySelector('[data-part="inspector-preview-badge"]')).toBeNull()
    expect(container.querySelector('[data-part="gear-inspector"]')).toHaveAttribute(
      'data-inspector-mode',
      'summary',
    )
    expect(container.querySelector('[data-part="inspector-scope-pill"]')?.textContent).toBe(
      '2x·12s',
    )

    fireEvent.mouseEnter(gear)
    expect(useGearingStore.getState().hoveredGearId).toBe('0-0')
    expect(container.querySelector('[data-part="gear-inspector"]')).toHaveAttribute(
      'data-inspector-mode',
      'hovered',
    )
    expect(container.querySelector('[data-part="inspector-scope-pill"]')?.textContent).toBe(
      '50×11T',
    )
    expect(container.querySelector('[data-stat="ratio"]')?.textContent).toContain('4.55')
    const speedStat = container.querySelector('[data-stat="speed"]')?.textContent ?? ''
    expect(speedStat).toContain('60 rpm')
    expect(speedStat).toContain('34.9 km/h')
    expect(speedStat).toContain('90 rpm')
    expect(speedStat).toContain('52.3 km/h')
    expect(speedStat).toContain('110 rpm')
    expect(speedStat).toContain('63.9 km/h')
    expect(container.querySelector('[data-part="gear-halo"]')).not.toBeNull()

    fireEvent.mouseLeave(gear)
    expect(useGearingStore.getState().hoveredGearId).toBeNull()
    expect(container.querySelector('[data-part="gear-inspector"]')).toHaveAttribute(
      'data-inspector-mode',
      'summary',
    )
    expect(container.querySelector('[data-part="inspector-scope-pill"]')?.textContent).toBe(
      '2x·12s',
    )

    fireEvent.click(gear)
    expect(useGearingStore.getState().selectedGearId).toBe('0-0')
    expect(container.querySelector('[data-part="gear-inspector"]')).toHaveAttribute(
      'data-inspector-mode',
      'locked',
    )
    expect(container.querySelector('[data-part="inspector-scope-pill"]')?.textContent).toBe(
      '50×11T',
    )
    expect(gear.getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(gear)
    expect(useGearingStore.getState().selectedGearId).toBeNull()
    expect(container.querySelector('[data-part="gear-inspector"]')).toHaveAttribute(
      'data-inspector-mode',
      'summary',
    )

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
    expect(container.querySelector('[data-part="gear-inspector"]')).toHaveAttribute(
      'data-inspector-mode',
      'locked',
    )
    fireEvent.keyDown(keyboardGear, { key: 'Escape' })
    expect(useGearingStore.getState().selectedGearId).toBeNull()
    expect(container.querySelector('[data-part="gear-inspector"]')).toHaveAttribute(
      'data-inspector-mode',
      'summary',
    )
    fireEvent.blur(keyboardGear)
    expect(useGearingStore.getState().hoveredGearId).toBeNull()
    expect(keyboardGear.querySelector('[data-part="gear-focus-ring"]')).toBeNull()
  })

  it('renders a three-band summary inspector with setup aggregates when idle', () => {
    const result = makeResult()
    const { container } = render(<GearingStage result={result} />)
    const inspector = container.querySelector('[data-part="gear-inspector"]') as HTMLElement | null
    expect(inspector).not.toBeNull()
    if (!inspector) return
    expect(inspector).toHaveAttribute('data-inspector-mode', 'summary')
    expect(inspector).toHaveClass(
      '@container',
      'grid',
      'min-w-0',
      'content-start',
      'items-start',
      'gap-2.5',
    )
    expect(inspector).not.toHaveClass('justify-center')
    expect(container.querySelector('[data-part="inspector-height-sizer"]')).toBeNull()
    expect(inspector.children).toHaveLength(3)
    expect([...inspector.children].map((child) => child.getAttribute('data-band'))).toEqual([
      'header',
      'speed',
      'metrics',
    ])

    const header = inspector.querySelector('[data-band="header"]') as HTMLElement
    expect(header).toHaveClass(
      'grid',
      'min-w-0',
      'grid-cols-[max-content_minmax(0,1fr)_max-content]',
      'items-center',
      'gap-2',
    )
    const scopePill = header.querySelector('[data-part="inspector-scope-pill"]') as HTMLElement
    expect(scopePill).toHaveTextContent('2x·12s')
    expect(scopePill).toHaveClass(
      'h-7',
      'min-w-[8.5ch]',
      'justify-center',
      'whitespace-nowrap',
      'tabular-nums',
      'font-mono',
      'text-[13px]',
      'font-bold',
      'rounded-full',
      'border',
      'border-stage-muted/35',
      'bg-stage-raised/80',
      'text-stage-ink',
    )
    const modeLabel = header.querySelector('[data-part="inspector-mode-label"]') as HTMLElement
    expect(modeLabel).toHaveTextContent(g('stage.inspector.modes.summary'))
    expect(modeLabel).toHaveAttribute('title', g('stage.inspector.modes.summary'))
    expect(modeLabel).toHaveClass('min-w-0', 'truncate', 'font-mono', 'text-xs', 'leading-7')

    const speedBand = inspector.querySelector('[data-band="speed"]') as HTMLElement
    expect(speedBand).toHaveAttribute('data-stat', 'speed')
    expect(speedBand).toHaveClass(
      'grid',
      'min-w-0',
      'grid-cols-1',
      '@min-[48rem]:grid-cols-[max-content_minmax(0,1fr)]',
      '@min-[48rem]:items-center',
      '@min-[48rem]:gap-2.5',
    )
    expect(speedBand.querySelector('[data-part="inspector-speed-label"]')?.textContent).toBe(
      g('stage.inspector.speed'),
    )
    const speedPills = [
      ...speedBand.querySelectorAll('[data-part="inspector-speed-pill"]'),
    ] as HTMLElement[]
    expect(speedPills).toHaveLength(3)
    expect(speedPills.map((pill) => pill.getAttribute('data-cadence'))).toEqual(['60', '90', '110'])
    expect(speedPills.map((pill) => pill.getAttribute('data-cadence-role'))).toEqual([
      'compare',
      'target',
      'compare',
    ])
    expect(speedPills.map((pill) => pill.getAttribute('data-compare-slot'))).toEqual([
      '0',
      null,
      '1',
    ])
    expect(speedPills[0].parentElement).toHaveClass(
      'grid',
      'grid-cols-1',
      '@min-[30rem]:grid-cols-3',
    )
    for (const pill of speedPills) {
      expect(pill).toHaveClass(
        'flex',
        'min-w-0',
        'overflow-hidden',
        'flex-col',
        'items-start',
        'justify-center',
        'gap-0.5',
        'rounded-xl',
        'border',
        'px-2.5',
        'py-1.5',
        '@min-[48rem]:h-8',
        '@min-[48rem]:flex-row',
        '@min-[48rem]:items-center',
        '@min-[48rem]:justify-between',
        '@min-[48rem]:gap-2',
        '@min-[48rem]:px-3',
        '@min-[48rem]:py-0',
      )
    }
    const compare60 = result.compareCadences.find((scenario) => scenario.cadenceRpm === 60)
    const compare110 = result.compareCadences.find((scenario) => scenario.cadenceRpm === 110)
    expect(compare60).toBeDefined()
    expect(compare110).toBeDefined()
    expect(
      speedPills[0].querySelector('[data-part="inspector-speed-value"]')?.textContent,
    ).toBe(`${compare60?.minSpeedKmh.toFixed(1)}–${compare60?.maxSpeedKmh.toFixed(1)} km/h`)
    const targetSummaryValue = speedPills[1].querySelector(
      '[data-part="inspector-speed-value"]',
    ) as HTMLElement | null
    expect(targetSummaryValue).not.toBeNull()
    expect(targetSummaryValue?.textContent).toBe('11.5–52.3 km/h')
    expect(targetSummaryValue).toHaveAttribute('title', '11.5–52.3 km/h')
    expect(targetSummaryValue).toHaveClass('min-w-0', 'max-w-full', 'truncate')
    expect(
      speedPills[2].querySelector('[data-part="inspector-speed-value"]')?.textContent,
    ).toBe(`${compare110?.minSpeedKmh.toFixed(1)}–${compare110?.maxSpeedKmh.toFixed(1)} km/h`)

    const metricsBand = inspector.querySelector('[data-band="metrics"]') as HTMLElement
    expect(metricsBand.tagName).toBe('DL')
    expect(metricsBand).toHaveClass(
      'grid',
      'min-w-0',
      'grid-cols-2',
      'gap-1.5',
      '@min-[30rem]:grid-cols-3',
      '@min-[62rem]:grid-cols-6',
    )
    const metricCells = [...metricsBand.querySelectorAll('[data-stat]')] as HTMLElement[]
    expect(metricCells.map((cell) => cell.getAttribute('data-stat'))).toEqual([
      'ratio',
      'development',
      'gearInches',
      'equivalentRatio',
      'band',
      'step',
    ])
    for (const cell of metricCells) {
      expect(cell).toHaveClass(
        'flex',
        'min-w-0',
        'flex-col',
        'gap-0.5',
        'rounded-lg',
        'border',
        'border-stage-muted/15',
        'bg-stage-raised/55',
        'px-2.5',
        'py-1.5',
      )
      expect(cell.querySelector('dt span:last-child')).toHaveClass('truncate')
      expect(cell.querySelector('dd')).toHaveClass(
        'min-w-0',
        'truncate',
        'tabular-nums',
        'font-mono',
        'text-[13px]',
        'font-semibold',
        'leading-5',
        'text-stage-ink',
      )
    }
    const summary = result.summary
    const metricValue = (stat: string) =>
      metricsBand.querySelector(`[data-stat="${stat}"] dd`)?.textContent
    expect(metricValue('ratio')).toBe(
      `${summary.minRatio.toFixed(2)}–${summary.maxRatio.toFixed(2)}`,
    )
    expect(metricValue('development')).toBe(
      `${summary.minDevelopmentM.toFixed(2)}–${summary.maxDevelopmentM.toFixed(2)} m`,
    )
    expect(metricValue('gearInches')).toBe(
      `${summary.minGearInches.toFixed(1)}–${summary.maxGearInches.toFixed(1)}"`,
    )
    expect(metricValue('equivalentRatio')).toBe(
      `${summary.minEquivalentRatio.toFixed(2)}–${summary.maxEquivalentRatio.toFixed(2)}`,
    )
    expect(metricValue('band')).toBe(
      `${summary.easiestGear.speedMinKmh.toFixed(1)}–${summary.hardestGear.speedMaxKmh.toFixed(1)} km/h`,
    )
    expect(metricValue('step')).toBe(
      g('stage.inspector.stepSummary', {
        max: summary.maxAdjacentStepPct.toFixed(1),
        avg: summary.avgAdjacentStepPct.toFixed(1),
      }),
    )
    expect(metricsBand.querySelector('[data-stat="step"] dd')?.getAttribute('aria-label')).toBeNull()
    expect(metricsBand.textContent).toContain(g('stage.inspector.development'))
    expect(metricsBand.textContent).toContain(g('stage.inspector.step'))
  })

  it('renders color-coded speed pills and a track-tinted gear badge in the inspector', () => {
    const result = makeResult()
    const { container } = render(<GearingStage result={result} />)
    const rgb = (hex: string) => {
      const value = Number.parseInt(hex.slice(1), 16)
      return `rgb(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255})`
    }
    const gear = container.querySelector(
      '[data-layer="spectrum-gear"][data-gear-id="0-0"]',
    ) as SVGGElement | null
    expect(gear).not.toBeNull()
    if (!gear) return
    fireEvent.mouseEnter(gear)

    const inspectorGear = container.querySelector(
      '[data-part="inspector-scope-pill"]',
    ) as HTMLElement | null
    expect(inspectorGear).not.toBeNull()
    if (!inspectorGear) return
    const outerRingColor = trackColorFor(result.config.drivetrainMode, result.gears[0].ringIndex)
    expect(outerRingColor).toBe('#338ced')
    expect(inspectorGear.style.borderColor).toBe(rgb(outerRingColor))
    expect(inspectorGear.style.color).toBe(rgb(outerRingColor))
    expect(inspectorGear.style.backgroundColor).not.toBe('')

    const speedContainer = container.querySelector('[data-stat="speed"]') as HTMLElement | null
    expect(speedContainer).not.toBeNull()
    if (!speedContainer) return
    expect(speedContainer.getAttribute('aria-label')).toBe(g('stage.inspector.speed'))
    const pills = [
      ...speedContainer.querySelectorAll('[data-part="inspector-speed-pill"]'),
    ] as HTMLElement[]
    expect(pills).toHaveLength(3)
    expect(pills.map((pill) => pill.getAttribute('data-cadence'))).toEqual(['60', '90', '110'])
    expect(pills.map((pill) => pill.getAttribute('data-cadence-role'))).toEqual([
      'compare',
      'target',
      'compare',
    ])
    expect(pills.map((pill) => pill.getAttribute('data-compare-slot'))).toEqual(['0', null, '1'])
    expect(
      pills.map(
        (pill) =>
          pill.querySelector('[data-part="inspector-speed-cadence"]')?.textContent?.trim(),
      ),
    ).toEqual(['60 rpm', '90 rpm', '110 rpm'])
    expect(
      pills.map(
        (pill) => pill.querySelector('[data-part="inspector-speed-value"]')?.textContent?.trim(),
      ),
    ).toEqual(['34.9 km/h', '52.3 km/h', '63.9 km/h'])
    expect(pills[0].style.borderColor).toBe(rgb(compareCadenceColorFor(0)))
    expect(pills[1].style.borderColor).toBe(rgb('#c9f56a'))
    expect(pills[1].style.backgroundColor).toBe('rgba(201, 245, 106, 0.14)')
    expect(pills[2].style.borderColor).toBe(rgb(compareCadenceColorFor(1)))
    expect(
      pills.map(
        (pill) =>
          (pill.querySelector('[data-part="inspector-speed-cadence"]') as HTMLElement)
            .style.color,
      ),
    ).toEqual([rgb(compareCadenceColorFor(0)), rgb('#c9f56a'), rgb(compareCadenceColorFor(1))])
    expect(
      (pills[1].querySelector('[data-part="inspector-speed-value"]') as HTMLElement).style.color,
    ).toBe(rgb('#edf4f0'))

    const statDotColor = (stat: string) =>
      (container.querySelector(`[data-stat="${stat}"] [data-part="inspector-stat-dot"]`) as HTMLElement)
        .style.backgroundColor
    expect(statDotColor('ratio')).toBe(rgb('#7bb8ff'))
    expect(statDotColor('equivalentRatio')).toBe(rgb('#7bb8ff'))
    expect(statDotColor('development')).toBe(rgb('#c5d7ce'))
    expect(statDotColor('gearInches')).toBe(rgb('#c5d7ce'))
    expect(statDotColor('band')).toBe(rgb('#b6d87b'))
    expect(statDotColor('step')).toBe(rgb('#f09d72'))

    fireEvent.mouseLeave(gear)
    const innerGear = container.querySelector(
      '[data-layer="spectrum-gear"][data-gear-id="1-0"]',
    ) as SVGGElement | null
    expect(innerGear).not.toBeNull()
    if (innerGear) {
      fireEvent.mouseEnter(innerGear)
      expect(trackColorFor(result.config.drivetrainMode, 1)).toBe('#e76624')
      expect(
        (container.querySelector('[data-part="inspector-scope-pill"]') as HTMLElement).style
          .borderColor,
      ).toBe(rgb(trackColorFor(result.config.drivetrainMode, 1)))
      fireEvent.mouseLeave(innerGear)
    }
  })

  it('transitions cleanly between hovered, locked and different-gear hover states', () => {
    const result = makeResult()
    const { container } = render(<GearingStage result={result} />)
    const inspector = container.querySelector('[data-part="gear-inspector"]') as HTMLElement
    const modeLabel = () =>
      container.querySelector('[data-part="inspector-mode-label"]') as HTMLElement
    const lockedGearData = result.gears.find((gear) => gear.id === '0-1')
    expect(lockedGearData).toBeDefined()
    if (!lockedGearData) return
    const lockedGear = container.querySelector(
      '[data-layer="spectrum-gear"][data-gear-id="0-1"]',
    ) as SVGGElement | null
    const otherGear = container.querySelector(
      '[data-layer="spectrum-gear"][data-gear-id="0-0"]',
    ) as SVGGElement | null
    expect(lockedGear).not.toBeNull()
    expect(otherGear).not.toBeNull()
    if (!lockedGear || !otherGear) return

    fireEvent.mouseEnter(lockedGear)
    expect(inspector).toHaveAttribute('data-inspector-mode', 'hovered')
    expect(modeLabel()).toHaveTextContent(g('stage.inspector.modes.hovered'))
    expect(container.querySelector('[data-part="inspector-scope-pill"]')?.textContent).toBe(
      '50×12T',
    )
    expect(container.querySelector('[data-stat="ratio"]')?.textContent).toContain(
      lockedGearData.ratio.toFixed(2),
    )
    expect(
      container.querySelector('[data-stat="speed"] [data-part="inspector-speed-value"]')
        ?.textContent,
    ).toMatch(/\d+\.\d km\/h/)
    const harder = lockedGearData.stepPctToNextHarder
    const easier = lockedGearData.stepPctToNextEasier
    expect(harder).not.toBeNull()
    expect(easier).not.toBeNull()
    if (harder === null || easier === null) return
    expect(container.querySelector('[data-stat="step"] dd')?.textContent).toBe(
      `+${harder.toFixed(1)}% · -${easier.toFixed(1)}%`,
    )
    expect(container.querySelector('[data-stat="step"] dd')?.getAttribute('aria-label')).toBe(
      `${g('stage.inspector.stepHarder', { value: harder.toFixed(1) })} · ${g(
        'stage.inspector.stepEasier',
        { value: easier.toFixed(1) },
      )}`,
    )

    fireEvent.click(lockedGear)
    expect(useGearingStore.getState().selectedGearId).toBe('0-1')
    expect(inspector).toHaveAttribute('data-inspector-mode', 'locked')
    expect(modeLabel()).toHaveTextContent(g('stage.inspector.modes.locked'))
    expect(container.querySelector('[data-part="inspector-scope-pill"]')?.textContent).toBe(
      '50×12T',
    )

    fireEvent.mouseLeave(lockedGear)
    expect(inspector).toHaveAttribute('data-inspector-mode', 'locked')
    fireEvent.mouseEnter(lockedGear)
    expect(inspector).toHaveAttribute('data-inspector-mode', 'locked')

    fireEvent.mouseLeave(lockedGear)
    fireEvent.mouseEnter(otherGear)
    expect(inspector).toHaveAttribute('data-inspector-mode', 'hovered')
    expect(modeLabel()).toHaveTextContent(g('stage.inspector.modes.hovered'))
    expect(container.querySelector('[data-part="inspector-scope-pill"]')?.textContent).toBe(
      '50×11T',
    )
    expect(container.querySelector('[data-stat="ratio"]')?.textContent).toContain('4.55')

    fireEvent.mouseLeave(otherGear)
    expect(inspector).toHaveAttribute('data-inspector-mode', 'locked')
    expect(container.querySelector('[data-part="inspector-scope-pill"]')?.textContent).toBe(
      '50×12T',
    )

    fireEvent.click(otherGear)
    expect(useGearingStore.getState().selectedGearId).toBe('0-0')
    expect(inspector).toHaveAttribute('data-inspector-mode', 'locked')
    fireEvent.click(otherGear)
    expect(useGearingStore.getState().selectedGearId).toBeNull()
    expect(inspector).toHaveAttribute('data-inspector-mode', 'summary')
    expect(container.querySelector('[data-part="inspector-scope-pill"]')?.textContent).toBe(
      '2x·12s',
    )
    expect(container.querySelector('[data-part="inspector-height-sizer"]')).toBeNull()
  })

  it('reserves the cross-chain slot only for configs containing cross-chain gears', () => {
    const result = makeResult()
    const { container, unmount } = render(<GearingStage result={result} />)
    const header = container.querySelector('[data-band="header"]') as HTMLElement
    expect(header).toHaveClass('grid-cols-[max-content_minmax(0,1fr)_max-content]')
    const crossSlot = container.querySelector(
      '[data-part="inspector-cross-chain"]',
    ) as HTMLElement | null
    expect(crossSlot).not.toBeNull()
    if (!crossSlot) return
    expect(crossSlot).toHaveClass(
      'h-6',
      'inline-flex',
      'items-center',
      'whitespace-nowrap',
      'rounded-full',
      'border',
      'border-rider-terracotta/40',
      'bg-rider-terracotta/15',
      'px-2.5',
      'font-mono',
      'text-[11px]',
      'font-semibold',
      'leading-none',
      'text-rider-terracotta',
      'invisible',
    )
    expect(crossSlot).toHaveAttribute('aria-hidden', 'true')
    expect(container.querySelector('[data-part="inspector-height-sizer"]')).toBeNull()

    const normalGear = container.querySelector(
      '[data-layer="spectrum-gear"][data-gear-id="0-0"]',
    ) as SVGGElement | null
    const crossGear = container.querySelector(
      '[data-layer="spectrum-gear"][data-gear-id="0-11"]',
    ) as SVGGElement | null
    expect(normalGear).not.toBeNull()
    expect(crossGear).not.toBeNull()
    if (!normalGear || !crossGear) return
    fireEvent.mouseEnter(normalGear)
    expect(crossSlot).toHaveClass('invisible')
    expect(crossSlot).toHaveAttribute('aria-hidden', 'true')
    fireEvent.mouseLeave(normalGear)
    fireEvent.mouseEnter(crossGear)
    expect(crossSlot).not.toHaveClass('invisible')
    expect(crossSlot.getAttribute('aria-hidden')).toBeNull()
    fireEvent.mouseLeave(crossGear)
    expect(crossSlot).toHaveClass('invisible')
    expect(crossSlot).toHaveAttribute('aria-hidden', 'true')
    unmount()

    const oneX = makeResult((config) => {
      config.drivetrainMode = '1x'
      config.chainrings = [46]
    })
    const oneXRender = render(<GearingStage result={oneX} />)
    const oneXHeader = oneXRender.container.querySelector(
      '[data-band="header"]',
    ) as HTMLElement
    expect(oneXHeader).toHaveClass('grid-cols-[max-content_minmax(0,1fr)]')
    expect(oneXHeader).not.toHaveClass('grid-cols-[max-content_minmax(0,1fr)_max-content]')
    expect(
      oneXRender.container.querySelector('[data-part="inspector-cross-chain"]'),
    ).toBeNull()
    expect(
      oneXRender.container.querySelector('[data-part="inspector-height-sizer"]'),
    ).toBeNull()
    expect(
      oneXRender.container.querySelector('[data-part="inspector-scope-pill"]')?.textContent,
    ).toBe('1x·12s')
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
    expect(container.querySelector('[data-part="inspector-scope-pill"]')?.textContent).toBe('50×11T')
    fireEvent.click(firstRay)
    expect(useGearingStore.getState().selectedGearId).toBe('0-0')
    fireEvent.mouseLeave(firstRay)
    expect(container.querySelector('[data-part="inspector-scope-pill"]')?.textContent).toBe('50×11T')
  })

  it('computes compact dynamic SVG heights for spectrum topologies and curves view', () => {
    const twoX = makeResult()
    const spectrumTwoX = render(<GearingStage result={twoX} />)
    expect(spectrumTwoX.container.querySelector('svg')?.getAttribute('viewBox')).toBe(
      '0 0 1160 344',
    )
    expect(
      spectrumTwoX.container.querySelector('svg > rect[fill="#111916"]')?.getAttribute('height'),
    ).toBe('344')
    spectrumTwoX.unmount()

    const oneX = makeResult((config) => {
      config.drivetrainMode = '1x'
      config.chainrings = [48]
    })
    const spectrumOneX = render(<GearingStage result={oneX} />)
    expect(spectrumOneX.container.querySelector('svg')?.getAttribute('viewBox')).toBe(
      '0 0 1160 240',
    )
    spectrumOneX.unmount()

    const threeX = makeResult((config) => {
      config.drivetrainMode = '3x'
      config.chainrings = [48, 36, 26]
    })
    const spectrumThreeX = render(<GearingStage result={threeX} />)
    expect(spectrumThreeX.container.querySelector('svg')?.getAttribute('viewBox')).toBe(
      '0 0 1160 432',
    )
    spectrumThreeX.unmount()

    const baseline = makeResult()
    const comparison = compareGearingResults(twoX, baseline)
    const withBaseline = render(
      <GearingStage result={twoX} baseline={baseline} comparison={comparison} />,
    )
    expect(withBaseline.container.querySelector('svg')?.getAttribute('viewBox')).toBe(
      '0 0 1160 468',
    )
    withBaseline.unmount()

    const curved = render(<GearingStage result={twoX} />)
    fireEvent.click(
      within(curved.container).getByRole('button', { name: g('stage.views.curves') }),
    )
    expect(curved.container.querySelector('svg')?.getAttribute('viewBox')).toBe(
      '0 0 1160 500',
    )
    expect(
      curved.container.querySelector('svg > rect[fill="#111916"]')?.getAttribute('height'),
    ).toBe('500')
  })

  it('exports the compact spectrum viewBox through exportImage without blank-margin distortion', async () => {
    const originalCreateObjectURL = URL.createObjectURL
    const originalRevokeObjectURL = URL.revokeObjectURL
    const blobs: Blob[] = []
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn((blob: Blob) => {
        blobs.push(blob)
        return 'blob:gearing-stage-export'
      }),
    })
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn(),
    })
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {})

    try {
      const result = makeResult()
      const { container } = render(<GearingStage result={result} />)
      const svg = container.querySelector('svg') as SVGSVGElement | null
      expect(svg).not.toBeNull()
      if (!svg) return
      expect(exportSvgFile(svg, 'cycle-kit-gearing.svg')).toBe(true)
      expect(blobs).toHaveLength(1)
      const doc = new DOMParser().parseFromString(await blobs[0].text(), 'image/svg+xml')
      expect(doc.querySelector('parsererror')).toBeNull()
      const exportedRoot = doc.querySelector('svg')
      expect(exportedRoot?.getAttribute('width')).toBe('1160')
      expect(exportedRoot?.getAttribute('height')).toBe('344')
      expect(exportedRoot?.getAttribute('viewBox')).toBe('0 0 1160 344')
      expect(doc.querySelector('rect[fill="#111916"]')?.getAttribute('height')).toBe('344')
    } finally {
      clickSpy.mockRestore()
      Object.defineProperty(URL, 'createObjectURL', {
        configurable: true,
        writable: true,
        value: originalCreateObjectURL,
      })
      Object.defineProperty(URL, 'revokeObjectURL', {
        configurable: true,
        writable: true,
        value: originalRevokeObjectURL,
      })
    }
  })

  it('renders non-text comparison cadence markers with hairlines on the spectrum for active gears', () => {
    const result = makeResult()
    const { container } = render(<GearingStage result={result} />)
    const spans = [...container.querySelectorAll('[data-part="compare-speed-span"]')]
    expect(spans).toHaveLength(2)
    expect(spans.map((span) => span.getAttribute('data-compare-cadence'))).toEqual(['60', '110'])
    expect(container.querySelectorAll('[data-part="compare-cadence-marker"]')).toHaveLength(0)
    expect(container.querySelector('[data-part="compare-cadence-callout"]')).toBeNull()

    const gear = container.querySelector(
      '[data-layer="spectrum-gear"][data-gear-id="0-0"]',
    ) as SVGGElement | null
    expect(gear).not.toBeNull()
    if (!gear) return
    const mainNode = gear.querySelector('[data-part="gear-node"]')
    const mainNodeY = Number(mainNode?.getAttribute('cy'))

    fireEvent.mouseEnter(gear)
    let markers = [...container.querySelectorAll('[data-part="compare-cadence-marker"]')]
    expect(markers).toHaveLength(2)
    expect(markers.every((marker) => marker.getAttribute('data-gear-id') === '0-0')).toBe(true)
    expect(markers.map((marker) => marker.getAttribute('data-cadence'))).toEqual(['60', '110'])
    expect(markers.map((marker) => marker.getAttribute('data-speed'))).toEqual(['34.9', '63.9'])
    expect(container.querySelectorAll('[data-part="compare-cadence-callout"]')).toHaveLength(0)
    for (const marker of markers) {
      const node = marker.querySelector('[data-part="compare-cadence-node"]')
      expect(Number(node?.getAttribute('cy'))).toBe(mainNodeY - 16)
      expect(Number(node?.getAttribute('cy'))).not.toBe(mainNodeY)
      expect(node?.getAttribute('r')).toBe('4.8')
      expect(node?.getAttribute('fill')).toBe('#111916')
      expect(node?.getAttribute('stroke-width')).toBe('2')
      const stem = marker.querySelector('[data-part="compare-cadence-stem"]')
      expect(stem?.getAttribute('stroke-dasharray')).toBe('3 3')
      expect(Number(stem?.getAttribute('y1'))).toBe(mainNodeY - 16)
      expect(Number(stem?.getAttribute('y2'))).toBe(mainNodeY - 16)
      const hairline = marker.querySelector('[data-part="compare-cadence-hairline"]')
      expect(hairline?.getAttribute('stroke-dasharray')).toBe('4 4')
      expect(Number(hairline?.getAttribute('y2'))).toBe(mainNodeY - 16)
      expect(marker.querySelector('[data-part="compare-axis-marker"]')).not.toBeNull()
    }
    expect(markers.map((marker) => marker.querySelector('[data-part="compare-cadence-node"]')?.getAttribute('stroke'))).toEqual([
      '#f5b942',
      '#56d4ff',
    ])
    fireEvent.mouseLeave(gear)
    expect(container.querySelectorAll('[data-part="compare-cadence-marker"]')).toHaveLength(0)

    fireEvent.focus(gear)
    expect(container.querySelectorAll('[data-part="compare-cadence-marker"]')).toHaveLength(2)
    fireEvent.blur(gear)
    expect(container.querySelectorAll('[data-part="compare-cadence-marker"]')).toHaveLength(0)

    fireEvent.click(gear)
    markers = [...container.querySelectorAll('[data-part="compare-cadence-marker"]')]
    expect(markers).toHaveLength(2)
    fireEvent.click(gear)
    expect(container.querySelectorAll('[data-part="compare-cadence-marker"]')).toHaveLength(0)
  })

  it('renders typography-scaled SVG labels and cursors without floating callout text', () => {
    const result = makeResult()
    const { container } = render(<GearingStage result={result} />)
    const axisTitle = [...container.querySelectorAll('text')].find(
      (node) => node.textContent === g('stage.axis.speed', { unit: 'km/h' }),
    )
    expect(axisTitle?.getAttribute('font-size')).toBe('18')
    expect(axisTitle?.getAttribute('y')).toBe(String(82 - 50))
    const badgeText = [...container.querySelectorAll('[data-part="track-badge"] text')][0]
    expect(badgeText?.getAttribute('font-size')).toBe('19')
    const toothLabels = [...container.querySelectorAll('[data-part="gear-label"]')]
    expect(toothLabels[0]?.getAttribute('font-size')).toBe('17')

    fireEvent.click(screen.getByRole('button', { name: g('stage.views.curves') }))
    const cadencePillLabel = container.querySelector('[data-part="cadence-marker-label"]')
    expect(cadencePillLabel?.getAttribute('font-size')).toBe('17')
    const xTick = container.querySelector('[data-part="curves-x-tick"] text')
    expect(xTick?.getAttribute('font-size')).toBe('18')
  })

  it('renders curves comparison cursors, intersection dots and single-row pills near the main cadence', () => {
    const result = makeResult()
    const initial = render(<GearingStage result={result} />)
    fireEvent.click(
      within(initial.container).getByRole('button', { name: g('stage.views.curves') }),
    )
    const lines = [...initial.container.querySelectorAll('[data-part="compare-cadence-line"]')]
    expect(lines).toHaveLength(2)
    expect(lines.map((line) => line.getAttribute('data-compare-cadence'))).toEqual(['60', '110'])
    expect(lines[0].getAttribute('stroke')).toBe('#f5b942')
    expect(lines[1].getAttribute('stroke')).toBe('#56d4ff')
    for (const line of lines) {
      expect(line.getAttribute('stroke-width')).toBe('1.6')
      expect(line.getAttribute('stroke-dasharray')).toBe('6 4')
    }

    const pills = [...initial.container.querySelectorAll('[data-part="compare-cadence-pill"]')]
    expect(pills).toHaveLength(2)
    for (const pill of pills) {
      expect(pill.querySelector('rect')?.getAttribute('fill')).toBe('#18221e')
      expect(pill.querySelector('text')?.getAttribute('font-size')).toBe('17')
    }

    const dots = [...initial.container.querySelectorAll('[data-part="curve-compare-dot"]')]
    expect(dots).toHaveLength(40)
    expect(dots.every((dot) => dot.getAttribute('r') === '3.5')).toBe(true)
    expect(dots.every((dot) => dot.getAttribute('fill') === '#111916')).toBe(true)

    const firstRay = initial.container.querySelector(
      '[data-layer="curve-ray"][data-gear-id="0-0"]',
    ) as SVGGElement | null
    expect(firstRay).not.toBeNull()
    if (!firstRay) return
    fireEvent.mouseEnter(firstRay)
    const emphasizedDots = [...firstRay.querySelectorAll('[data-part="curve-compare-dot"]')]
    expect(emphasizedDots).toHaveLength(2)
    expect(emphasizedDots.every((dot) => dot.getAttribute('r') === '5.5')).toBe(true)
    const otherRayDot = initial.container.querySelector(
      '[data-layer="curve-ray"][data-gear-id="0-1"] [data-part="curve-compare-dot"]',
    )
    expect(otherRayDot?.getAttribute('r')).toBe('3.5')
    initial.unmount()

    const closeResult = makeResult((config) => {
      config.compareCadencesRpm = [85, 110]
    })
    const close = render(<GearingStage result={closeResult} />)
    fireEvent.click(
      within(close.container).getByRole('button', { name: g('stage.views.curves') }),
    )
    expectSingleRowPills(close.container, 3)
    const connectors = [
      ...close.container.querySelectorAll('[data-part="cadence-pill-connector"]'),
    ]
    expect(connectors).toHaveLength(1)
    expect(connectors[0].getAttribute('data-pill-kind')).toBe('main')
    expect(Number(connectors[0].getAttribute('y1'))).toBe(CURVES_PLOT_Y - 8)
    expect(Number(connectors[0].getAttribute('y2'))).toBe(CURVES_PLOT_Y)
  })

  it('packs main 49 rpm and compare 40 rpm pills onto one horizontal row above the plot', () => {
    const result = makeResult((config) => {
      config.cadenceRpm = 49
      config.compareCadencesRpm = [40]
    })
    const { container } = render(<GearingStage result={result} />)
    fireEvent.click(screen.getByRole('button', { name: g('stage.views.curves') }))

    const centers = expectSingleRowPills(container, 2)
    expect(centers[0]).toBeCloseTo(167, 6)
    expect(centers[1]).toBeCloseTo(273, 6)
    const connectors = [
      ...container.querySelectorAll('[data-part="cadence-pill-connector"]'),
    ]
    expect(connectors).toHaveLength(2)
    for (const connector of connectors) {
      expect(Number(connector.getAttribute('y1'))).toBe(CURVES_PLOT_Y - 8)
      expect(Number(connector.getAttribute('y2'))).toBe(CURVES_PLOT_Y)
    }
  })

  it('packs 126/127/128 rpm pills strictly above plot data with connectors to their raw positions', () => {
    const result = makeResult((config) => {
      config.cadenceRpm = 126
      config.compareCadencesRpm = [127, 128]
    })
    const { container } = render(<GearingStage result={result} />)
    fireEvent.click(screen.getByRole('button', { name: g('stage.views.curves') }))

    const centers = expectSingleRowPills(container, 3)
    expect(centers[0]).toBeCloseTo(863, 6)
    expect(centers[1]).toBeCloseTo(969, 6)
    expect(centers[2]).toBeCloseTo(1075, 6)
    const connectors = [
      ...container.querySelectorAll('[data-part="cadence-pill-connector"]'),
    ]
    expect(connectors).toHaveLength(3)
    for (const connector of connectors) {
      expect(Number(connector.getAttribute('y1'))).toBe(CURVES_PLOT_Y - 8)
      expect(Number(connector.getAttribute('y2'))).toBe(CURVES_PLOT_Y)
      expect(Number(connector.getAttribute('x2'))).toBeGreaterThan(
        Number(connector.getAttribute('x1')),
      )
    }
  })

  it('renders a lone 110 rpm comparison cadence with slot-0 amber across telemetry and plots', () => {
    const result = makeResult((config) => {
      config.compareCadencesRpm = [110]
    })
    const { container } = render(<GearingStage result={result} />)
    const telemetryPill = container.querySelector('[data-part="stage-compare-cadence"]')
    expect(telemetryPill?.getAttribute('data-compare-cadence')).toBe('110')
    expect((telemetryPill as HTMLElement | null)?.style.color).toBe('rgb(245, 185, 66)')
    const span = container.querySelector('[data-part="compare-speed-span"]')
    expect(span?.getAttribute('fill')).toBe('#f5b942')

    const gear = container.querySelector(
      '[data-layer="spectrum-gear"][data-gear-id="0-0"]',
    ) as SVGGElement | null
    expect(gear).not.toBeNull()
    if (!gear) return
    fireEvent.mouseEnter(gear)
    expect(
      container
        .querySelector('[data-part="compare-cadence-node"]')
        ?.getAttribute('stroke'),
    ).toBe('#f5b942')
    fireEvent.mouseLeave(gear)

    fireEvent.click(screen.getByRole('button', { name: g('stage.views.curves') }))
    expect(
      container.querySelector('[data-part="compare-cadence-line"]')?.getAttribute('stroke'),
    ).toBe('#f5b942')
    expect(
      container
        .querySelector('[data-part="compare-cadence-pill"] rect')
        ?.getAttribute('stroke'),
    ).toBe('#f5b942')
    expect(
      container
        .querySelector('[data-part="curve-compare-dot"]')
        ?.getAttribute('stroke'),
    ).toBe('#f5b942')
  })

  it('returns to summary mode when selection is cleared', () => {
    const result = makeResult()
    const { container } = render(<GearingStage result={result} />)
    act(() => {
      useGearingStore.getState().setSelectedGearId('1-11')
    })
    expect(container.querySelector('[data-part="gear-inspector"]')).toHaveAttribute(
      'data-inspector-mode',
      'locked',
    )
    expect(container.querySelector('[data-part="inspector-scope-pill"]')?.textContent).toBe(
      '34×34T',
    )
    act(() => {
      useGearingStore.getState().setSelectedGearId(null)
    })
    expect(container.querySelector('[data-part="gear-inspector"]')).toHaveAttribute(
      'data-inspector-mode',
      'summary',
    )
    expect(container.querySelector('[data-part="inspector-scope-pill"]')?.textContent).toBe(
      '2x·12s',
    )
  })

  it('preserves fractional pointerUp coordinates when click truncates clientY on 4% climbing dots', () => {
    const result = makeResult((config) => {
      config.climbing = { ...config.climbing, gradientPct: 4 }
    })
    const svgRef = createRef<SVGSVGElement>()
    const { container } = render(<GearingStage result={result} svgRef={svgRef} />)
    fireEvent.click(screen.getByRole('button', { name: g('stage.views.climbing') }))

    const svg = svgRef.current
    expect(svg).not.toBeNull()
    if (!svg) return

    // Scale 1160x500 SVG to a fractional client rect matching a realistic desktop layout.
    const rect = {
      left: 0,
      top: 0,
      width: 928,
      height: 400,
      right: 928,
      bottom: 400,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect
    svg.getBoundingClientRect = () => rect

    const dotsLayer = container.querySelector('[data-layer="climbing-dots"]') as SVGGElement
    const dot50x19 = container.querySelector(
      '[data-part="climbing-gear-dot"][data-gear-id="0-6"] circle',
    ) as SVGCircleElement
    const dot34x13 = container.querySelector(
      '[data-part="climbing-gear-dot"][data-gear-id="1-2"] circle',
    ) as SVGCircleElement
    expect(dot50x19).not.toBeNull()
    expect(dot34x13).not.toBeNull()

    const toClient = (el: SVGCircleElement) => ({
      x: (Number(el.getAttribute('cx')) / 1160) * rect.width,
      y: (Number(el.getAttribute('cy')) / 500) * rect.height,
    })

    // Exact 50x19 (0-6) dot: pointerUp keeps fractional Y, click truncates to integer.
    const p50 = toClient(dot50x19)
    fireEvent.pointerUp(dotsLayer, { clientX: p50.x, clientY: p50.y })
    fireEvent.click(dotsLayer, { clientX: Math.trunc(p50.x), clientY: Math.trunc(p50.y) })
    expect(useGearingStore.getState().selectedGearId).toBe('0-6')

    // Exact 34x13 (1-2) dot: pointerUp keeps fractional Y, click truncates to integer.
    const p34 = toClient(dot34x13)
    fireEvent.pointerUp(dotsLayer, { clientX: p34.x, clientY: p34.y })
    fireEvent.click(dotsLayer, { clientX: Math.trunc(p34.x), clientY: Math.trunc(p34.y) })
    expect(useGearingStore.getState().selectedGearId).toBe('1-2')

    // Standalone click without prior pointerUp falls back to click coordinates.
    fireEvent.click(dotsLayer, { clientX: p50.x, clientY: p50.y })
    expect(useGearingStore.getState().selectedGearId).toBe('0-6')
  })

  it('preserves >60T boundary precision in the climbing inspector for road-1x-13s at Casual 2.1 W/kg on 8%', () => {
    const preset = BIKE_GEARING_PRESETS.find((item) => item.id === 'road-1x-13s')
    expect(preset).toBeDefined()
    if (!preset) return

    const result = makeResult((config) => {
      config.drivetrainMode = preset.drivetrainMode
      config.chainrings = [...preset.chainrings]
      config.cogs = [...preset.cogs]
      config.wheel = { ...preset.wheel }
      config.climbing = {
        ...config.climbing,
        gradientPct: 8,
        effortMode: 'wPerKg',
        riderWPerKg: 2.1,
        targetCadenceRpm: 75,
      }
    })

    const { container } = render(<GearingStage result={result} />)
    fireEvent.click(screen.getByRole('button', { name: g('stage.views.climbing') }))

    const inspector = container.querySelector('[data-part="gear-inspector"]') as HTMLElement | null
    expect(inspector).not.toBeNull()
    const targetRatioPill = container.querySelectorAll(
      '[data-band="speed"] [data-part="inspector-speed-pill"]',
    )[2]
    expect(targetRatioPill?.textContent).toContain('≤ 0.799')
    expect(targetRatioPill?.textContent).toContain('>60T')
    expect(targetRatioPill?.textContent).not.toContain('≤ 0.80')
  })
})
