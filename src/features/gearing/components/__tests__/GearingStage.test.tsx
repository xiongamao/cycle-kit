import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
import { exportSvgFile } from '@/lib/exportImage'
import { GearingStage, pickPreviewGear } from '../GearingStage'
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
    expect(container.querySelector('[data-part="inspector-hint"]')).toBeNull()
    expect(container.querySelector('[data-part="gear-inspector"]')).toHaveAttribute(
      'data-inspector-mode',
      'preview',
    )
    expect(container.querySelector('[data-part="inspector-preview-badge"]')).not.toBeNull()
    expect(container.querySelector('[data-part="inspector-gear"]')?.textContent).toBe('50×17T')

    fireEvent.mouseEnter(gear)
    expect(useGearingStore.getState().hoveredGearId).toBe('0-0')
    expect(container.querySelector('[data-part="inspector-gear"]')?.textContent).toBe('50×11T')
    expect(container.querySelector('[data-stat="ratio"]')?.textContent).toContain('4.55')
    const speedStat = container.querySelector('[data-stat="speed"]')?.textContent ?? ''
    expect(speedStat).toContain('60 rpm · 34.9 km/h')
    expect(speedStat).toContain('90 rpm · 52.3 km/h')
    expect(speedStat).toContain('110 rpm · 63.9 km/h')
    expect(container.querySelector('[data-part="gear-halo"]')).not.toBeNull()

    fireEvent.mouseLeave(gear)
    expect(useGearingStore.getState().hoveredGearId).toBeNull()
    expect(container.querySelector('[data-part="inspector-hint"]')).toBeNull()
    expect(container.querySelector('[data-part="gear-inspector"]')).toHaveAttribute(
      'data-inspector-mode',
      'preview',
    )
    expect(container.querySelector('[data-part="inspector-preview-badge"]')).not.toBeNull()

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

    const inspectorGear = container.querySelector('[data-part="inspector-gear"]') as HTMLElement | null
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
    expect(pills.map((pill) => pill.textContent)).toEqual([
      '60 rpm · 34.9 km/h',
      '90 rpm · 52.3 km/h',
      '110 rpm · 63.9 km/h',
    ])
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
        (container.querySelector('[data-part="inspector-gear"]') as HTMLElement).style.borderColor,
      ).toBe(rgb(trackColorFor(result.config.drivetrainMode, 1)))
      fireEvent.mouseLeave(innerGear)
    }
  })

  it('shows a live median preview gear in the inspector and switches cleanly on hover and selection', () => {
    const result = makeResult()
    const { container } = render(<GearingStage result={result} />)
    const inspector = () => container.querySelector('[data-part="gear-inspector"]') as HTMLElement
    const previewGear = result.gears.find(
      (gear) => gear.ringTeeth === 50 && gear.cogTeeth === 17,
    )
    expect(previewGear).toBeDefined()
    if (!previewGear) return
    expect(pickPreviewGear(result)).toBe(previewGear)
    const oneX = makeResult((config) => {
      config.drivetrainMode = '1x'
      config.chainrings = [46]
      config.cogs = [11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30]
    })
    expect(pickPreviewGear(oneX)?.ringTeeth).toBe(46)
    expect(pickPreviewGear(oneX)?.cogTeeth).toBe(17)

    expect(inspector()).toHaveAttribute('data-inspector-mode', 'preview')
    const previewBadge = container.querySelector('[data-part="inspector-preview-badge"]')
    expect(previewBadge).not.toBeNull()
    expect(previewBadge?.textContent).toBe(g('stage.inspector.preview'))
    expect(previewBadge).toHaveClass(
      'border-stage-muted/25',
      'bg-stage-raised/70',
      'text-stage-muted',
      'text-[11px]',
    )
    expect(container.querySelector('[data-part="inspector-hint"]')).toBeNull()
    expect(container.querySelector('[data-part="inspector-gear"]')?.textContent).toBe('50×17T')
    expect(container.querySelector('[data-stat="ratio"]')?.textContent).toContain(
      previewGear.ratio.toFixed(2),
    )
    expect(container.querySelector('[data-stat="development"]')?.textContent).toContain(
      `${previewGear.developmentM.toFixed(2)} m`,
    )
    expect(container.querySelector('[data-stat="gearInches"]')?.textContent).toContain(
      `${previewGear.gearInches.toFixed(1)}"`,
    )
    expect(container.querySelector('[data-stat="equivalentRatio"]')?.textContent).toContain(
      previewGear.equivalentRatio.toFixed(2),
    )
    expect(container.querySelector('[data-stat="band"]')?.textContent).toContain(
      previewGear.speedMinKmh.toFixed(1),
    )
    expect(container.querySelector('[data-stat="step"]')?.textContent).toBeTruthy()
    const previewSpeed = container.querySelector('[data-stat="speed"]')?.textContent ?? ''
    expect(previewSpeed).toContain(
      `60 rpm · ${(previewGear.developmentM * 60 * 0.06).toFixed(1)} km/h`,
    )
    expect(previewSpeed).toContain(`90 rpm · ${previewGear.speedKmh.toFixed(1)} km/h`)
    expect(previewSpeed).toContain(
      `110 rpm · ${(previewGear.developmentM * 110 * 0.06).toFixed(1)} km/h`,
    )
    expect(container.querySelectorAll('[data-part="inspector-speed-pill"]')).toHaveLength(3)
    expect(container.querySelectorAll('[data-part="inspector-stat-dot"]')).toHaveLength(6)
    expect(container.querySelectorAll('[data-part="inspector-height-sizer"] [data-stat]')).toHaveLength(
      0,
    )
    const previewSvgGear = container.querySelector(
      '[data-layer="spectrum-gear"][data-gear-id="0-5"]',
    )
    expect(previewSvgGear).not.toBeNull()
    expect(previewSvgGear?.getAttribute('data-hovered')).toBeNull()
    expect(previewSvgGear?.getAttribute('data-selected')).toBeNull()
    expect(previewSvgGear?.querySelector('[data-part="gear-halo"]')).toBeNull()

    const hoverGear = container.querySelector(
      '[data-layer="spectrum-gear"][data-gear-id="0-0"]',
    ) as SVGGElement | null
    expect(hoverGear).not.toBeNull()
    if (!hoverGear) return
    fireEvent.mouseEnter(hoverGear)
    expect(inspector()).toHaveAttribute('data-inspector-mode', 'active')
    expect(container.querySelector('[data-part="inspector-preview-badge"]')).toBeNull()
    expect(container.querySelector('[data-part="inspector-gear"]')?.textContent).toBe('50×11T')
    expect(container.querySelector('[data-stat="ratio"]')?.textContent).toContain('4.55')
    expect(container.querySelector('[data-stat="speed"]')?.textContent).toContain(
      '90 rpm · 52.3 km/h',
    )
    fireEvent.mouseLeave(hoverGear)
    expect(inspector()).toHaveAttribute('data-inspector-mode', 'preview')
    expect(container.querySelector('[data-part="inspector-preview-badge"]')).not.toBeNull()
    expect(container.querySelector('[data-part="inspector-gear"]')?.textContent).toBe('50×17T')

    fireEvent.click(hoverGear)
    expect(inspector()).toHaveAttribute('data-inspector-mode', 'active')
    expect(container.querySelector('[data-part="inspector-preview-badge"]')).toBeNull()
    expect(useGearingStore.getState().selectedGearId).toBe('0-0')
    expect(container.querySelector('[data-part="inspector-gear"]')?.textContent).toBe('50×11T')
    fireEvent.click(hoverGear)
    expect(useGearingStore.getState().selectedGearId).toBeNull()
    expect(inspector()).toHaveAttribute('data-inspector-mode', 'preview')
    expect(container.querySelector('[data-part="inspector-preview-badge"]')).not.toBeNull()
    expect(container.querySelector('[data-part="inspector-gear"]')?.textContent).toBe('50×17T')
  })

  it('keeps the gear inspector height invariant with an invisible grid sizer in idle and active states', () => {
    const result = makeResult()
    const { container } = render(<GearingStage result={result} />)
    const inspector = container.querySelector('[data-part="gear-inspector"]') as HTMLElement | null
    const sizer = container.querySelector(
      '[data-part="inspector-height-sizer"]',
    ) as HTMLElement | null
    expect(inspector).not.toBeNull()
    expect(sizer).not.toBeNull()
    if (!inspector || !sizer) return
    expect(inspector).toHaveClass('grid', 'min-w-0')
    expect(container.querySelectorAll('[data-part="inspector-height-sizer"]')).toHaveLength(1)

    const validateSizer = () => {
      const node = container.querySelector(
        '[data-part="inspector-height-sizer"]',
      ) as HTMLElement | null
      expect(node).not.toBeNull()
      if (!node) return
      expect(node).toHaveAttribute('aria-hidden', 'true')
      expect(node).toHaveClass(
        'col-start-1',
        'row-start-1',
        'invisible',
        'pointer-events-none',
        'select-none',
        'flex',
        'min-w-0',
        'flex-col',
        'gap-2.5',
      )
      expect(node.querySelectorAll('[data-stat]')).toHaveLength(0)
      expect(node.querySelectorAll('[data-part]')).toHaveLength(0)
      expect(node.querySelectorAll('[data-cadence-role], [role]')).toHaveLength(0)
      const text = node.textContent ?? ''
      expect(text).toContain('88×88M')
      expect(text).toContain('宽宽 · 宽宽宽宽宽宽宽')
      expect(text).toContain('88 MMM · 88.8 MM/M')
      expect(text).toContain('888 MMM · 88.8 MM/M')
      expect(text).not.toMatch(/[0-79]/)
      expect(text).not.toContain('50×11T')
      expect(text).not.toContain('4.55')
      expect(text).not.toContain('52.3')
      expect(text).not.toContain(g('stage.inspector.ratio'))
      expect(text).not.toContain(g('stage.inspector.speed'))
      const content = node.nextElementSibling as HTMLElement | null
      expect(content).not.toBeNull()
      if (content) {
        expect(content).toHaveClass(
          'col-start-1',
          'row-start-1',
          'flex',
          'min-w-0',
          'flex-col',
          'justify-center',
          'gap-2.5',
        )
      }
      return node
    }

    validateSizer()
    const idleSizerHtml = sizer.innerHTML
    expect(container.querySelector('[data-part="inspector-hint"]')).toBeNull()
    expect(container.querySelector('[data-part="gear-inspector"]')).toHaveAttribute(
      'data-inspector-mode',
      'preview',
    )
    expect(container.querySelector('[data-part="inspector-preview-badge"]')).not.toBeNull()
    for (const key of [
      'ratio',
      'rollout',
      'gearInches',
      'equivalentRatio',
      'band',
      'adjacentStep',
      'speed',
    ]) {
      expect(screen.getAllByText(g(`stage.inspector.${key}`))).toHaveLength(1)
    }

    const gear = container.querySelector(
      '[data-layer="spectrum-gear"][data-gear-id="0-0"]',
    ) as SVGGElement | null
    expect(gear).not.toBeNull()
    if (!gear) return
    fireEvent.mouseEnter(gear)
    const activeSizer = validateSizer()
    expect(activeSizer?.innerHTML).toBe(idleSizerHtml)
    expect(container.querySelector('[data-part="gear-inspector"]')).toHaveAttribute(
      'data-inspector-mode',
      'active',
    )
    expect(container.querySelector('[data-part="inspector-preview-badge"]')).toBeNull()
    for (const key of [
      'ratio',
      'rollout',
      'gearInches',
      'equivalentRatio',
      'band',
      'adjacentStep',
      'speed',
    ]) {
      expect(screen.getAllByText(g(`stage.inspector.${key}`))).toHaveLength(1)
    }

    fireEvent.mouseLeave(gear)
    const crossGear = container.querySelector(
      '[data-layer="spectrum-gear"][data-gear-id="0-11"]',
    ) as SVGGElement | null
    expect(crossGear).not.toBeNull()
    if (!crossGear) return
    fireEvent.mouseEnter(crossGear)
    validateSizer()
    expect(container.querySelector('[data-part="inspector-height-sizer"]')?.innerHTML).toBe(
      idleSizerHtml,
    )
    expect(screen.getAllByText(g('stage.inspector.crossChain'))).toHaveLength(1)
  })

  it('masks extreme 70×9T worst-case widths into the inspector sizer in both locales', async () => {
    const extreme = makeResult((config) => {
      config.drivetrainMode = '2x'
      config.chainrings = [70, 34]
      config.cogs = [9, 30, 60]
      config.wheel = {
        rimId: '700c',
        tireWidthMm: 28,
        customCircumferenceMm: 2600,
      }
      config.referenceWheel = {
        rimId: '700c',
        tireWidthMm: 28,
        customCircumferenceMm: 900,
      }
      config.cadenceRpm = 125.5
      config.cadenceMinRpm = 100
      config.cadenceMaxRpm = 130
    })

    for (const locale of ['zh-CN', 'en'] as const) {
      await i18n.changeLanguage(locale)
      const { container, unmount } = render(<GearingStage result={extreme} />)
      const sizer = container.querySelector(
        '[data-part="inspector-height-sizer"]',
      ) as HTMLElement | null
      expect(sizer).not.toBeNull()
      if (!sizer) return
      expect(sizer).toHaveAttribute('aria-hidden', 'true')
      expect(sizer.querySelectorAll('[data-stat]')).toHaveLength(0)
      const text = sizer.textContent ?? ''
      expect(text).toContain('88×88M')
      expect(text).toContain('888.8 MMM · 888.8 MM/M')
      expect(text).toContain('888.8–888.8 MM/M')
      expect(text).toContain('+888.8%')
      expect(text).toContain('-88.8%')
      expect(text).toContain(
        locale === 'zh-CN' ? '宽宽 · 宽宽宽宽宽宽宽' : 'MMMMMMM · MMMMM MM MMMMM',
      )
      expect(text).not.toContain('70×9T')
      expect(text).not.toContain('152.3')
      expect(text).not.toContain('233.3')
      expect(text).not.toContain('22.47')

      const gear = container.querySelector(
        '[data-layer="spectrum-gear"][data-gear-id="0-0"]',
      ) as SVGGElement | null
      expect(gear).not.toBeNull()
      if (!gear) return
      const sizerHtml = sizer.innerHTML
      fireEvent.mouseEnter(gear)
      expect(container.querySelector('[data-part="inspector-gear"]')?.textContent).toBe('70×9T')
      expect(container.querySelector('[data-stat="speed"]')?.textContent).toContain('152.3 km/h')
      expect(container.querySelector('[data-part="inspector-height-sizer"]')?.innerHTML).toBe(
        sizerHtml,
      )
      fireEvent.mouseLeave(gear)
      unmount()
    }
    await i18n.changeLanguage('zh-CN')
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

  it('returns to the preview gear when selection is cleared', () => {
    const result = makeResult()
    const { container } = render(<GearingStage result={result} />)
    act(() => {
      useGearingStore.getState().setSelectedGearId('1-11')
    })
    expect(container.querySelector('[data-part="gear-inspector"]')).toHaveAttribute(
      'data-inspector-mode',
      'active',
    )
    expect(container.querySelector('[data-part="inspector-gear"]')?.textContent).toBe('34×34T')
    expect(container.querySelector('[data-part="inspector-preview-badge"]')).toBeNull()
    act(() => {
      useGearingStore.getState().setSelectedGearId(null)
    })
    expect(container.querySelector('[data-part="gear-inspector"]')).toHaveAttribute(
      'data-inspector-mode',
      'preview',
    )
    expect(container.querySelector('[data-part="inspector-preview-badge"]')).not.toBeNull()
    expect(container.querySelector('[data-part="inspector-gear"]')?.textContent).toBe('50×17T')
  })
})
