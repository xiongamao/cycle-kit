import { act, fireEvent, render, screen } from '@testing-library/react'
import { useMemo } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_VIEWBOX,
  LEGACY_DEFAULT_FRAME,
  calculateFit,
  cloneConfiguration,
  computeCamera,
  createPresetConfiguration,
  formatParameter,
  legacyFrameToMechanical,
  neckEndPoint,
  projectPoint,
  projectY,
  saddlePlacementFromPoint,
  withParameter,
} from '@/features/fitting/domain'
import type { BikeConfiguration, Camera, LegacyFrameConfig } from '@/features/fitting/domain'
import { TaperedTube } from '../stage/FrameLayer'
import {
  PHYSICAL_DIMS,
  dropBarPaths,
  externalChainTangents,
  saddlePaths,
  wheelSpec,
} from '../stage/stageGeometry'
import i18n from '@/i18n'
import { exportSvgFile } from '@/lib/exportImage'
import {
  FITTING_STORE_KEY,
  getInitialFittingState,
  useFittingStore,
} from '@/features/fitting/store/useFittingStore'
import { FittingStage } from '../FittingStage'

function resetStore() {
  localStorage.removeItem(FITTING_STORE_KEY)
  useFittingStore.setState(getInitialFittingState())
  localStorage.removeItem(FITTING_STORE_KEY)
}

function makeFit(configure?: (config: BikeConfiguration) => void) {
  const config = cloneConfiguration()
  configure?.(config)
  return { config, fit: calculateFit(config) }
}

const legacyFrame = (overrides: Partial<LegacyFrameConfig> = {}) =>
  legacyFrameToMechanical({ ...LEGACY_DEFAULT_FRAME, ...overrides })

function mockRect(svg: Element) {
  vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: DEFAULT_VIEWBOX.width,
    height: DEFAULT_VIEWBOX.height,
    right: DEFAULT_VIEWBOX.width,
    bottom: DEFAULT_VIEWBOX.height,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  } as DOMRect)
}

function LiveStage() {
  const configuration = useFittingStore((state) => state.configuration)
  const fit = useMemo(() => calculateFit(configuration), [configuration])
  return <FittingStage fit={fit} ghostFit={null} />
}

function tubeEndpoints(svg: Element, part: string) {
  const group = svg.querySelector(`[data-part="${part}"]`)
  expect(group, `missing tube ${part}`).not.toBeNull()
  const circles = [...(group?.querySelectorAll('circle') ?? [])]
  expect(circles).toHaveLength(2)
  const [start, end] = circles.map((circle) => ({
    x: Number(circle.getAttribute('cx')),
    y: Number(circle.getAttribute('cy')),
  }))
  return { start, end }
}

function lineEndpoints(svg: Element, part: string) {
  const line = svg.querySelector(`[data-part="${part}"]`)
  expect(line, `missing line ${part}`).not.toBeNull()
  return {
    start: {
      x: Number(line?.getAttribute('x1')),
      y: Number(line?.getAttribute('y1')),
    },
    end: {
      x: Number(line?.getAttribute('x2')),
      y: Number(line?.getAttribute('y2')),
    },
  }
}

function circleGeometry(svg: Element, part: string) {
  const circle = svg.querySelector(`[data-part="${part}"]`)
  expect(circle, `missing circle ${part}`).not.toBeNull()
  return {
    x: Number(circle?.getAttribute('cx')),
    y: Number(circle?.getAttribute('cy')),
    r: Number(circle?.getAttribute('r')),
  }
}

function expectClosePoint(
  actual: { x: number; y: number },
  expected: { x: number; y: number },
) {
  expect(actual.x).toBeCloseTo(expected.x, 6)
  expect(actual.y).toBeCloseTo(expected.y, 6)
}

describe('FittingStage', () => {
  beforeEach(async () => {
    resetStore()
    await i18n.changeLanguage('zh-CN')
  })

  afterEach(async () => {
    resetStore()
    await i18n.changeLanguage('zh-CN')
  })

  it('renders unique useId-prefixed defs, bike and rider layers and three drag handles', () => {
    const { fit } = makeFit()
    const { container } = render(
      <>
        <FittingStage fit={fit} ghostFit={null} />
        <FittingStage fit={fit} ghostFit={null} />
      </>,
    )

    const svgs = [...container.querySelectorAll('svg[viewBox="0 0 1160 820"]')]
    expect(svgs).toHaveLength(2)

    for (const svg of svgs) {
      const defIds = [...svg.querySelectorAll('defs [id]')].map((el) => el.id)
      expect(defIds.length).toBeGreaterThanOrEqual(8)
      for (const id of defIds) {
        expect(id.startsWith('fitting-stage-')).toBe(true)
      }

      const references = [...svg.querySelectorAll('*')].flatMap((el) =>
        [el.getAttribute('fill'), el.getAttribute('stroke'), el.getAttribute('filter')]
          .filter((value): value is string => Boolean(value?.startsWith('url(#')))
          .map((value) => value.slice(5, -1)),
      )
      expect(references.length).toBeGreaterThan(0)
      for (const ref of references) {
        expect(svg.querySelector(`[id="${ref}"]`), `missing def ${ref}`).not.toBeNull()
      }
    }

    const firstDefIds = new Set([...svgs[0].querySelectorAll('defs [id]')].map((el) => el.id))
    for (const id of [...svgs[1].querySelectorAll('defs [id]')].map((el) => el.id)) {
      expect(firstDefIds.has(id)).toBe(false)
    }

    const svg = svgs[0]
    expect(svg.querySelector('.rider-hand')).not.toBeNull()
    expect(svg.querySelector('.rider-shoe')).not.toBeNull()
    expect(
      [...svg.querySelectorAll('[data-handle]')].map((el) => el.getAttribute('data-handle')),
    ).toEqual(['saddle', 'pedal', 'torso'])
    expect(svg.querySelector('[data-layer="wheels"]')).not.toBeNull()
    expect(svg.querySelector('[data-layer="drivetrain"]')).not.toBeNull()
    expect(svg.querySelector('[data-layer="frame"]')).not.toBeNull()
    expect(svg.querySelector('[data-layer="rider"]')).not.toBeNull()
  })

  it('projects the live chainstay once from model space and matches the pinned ghost chainstay', () => {
    const { fit } = makeFit()
    const camera = computeCamera(fit, fit, DEFAULT_VIEWBOX)
    const { container } = render(<FittingStage fit={fit} ghostFit={fit} />)
    const svg = container.querySelector('svg[viewBox="0 0 1160 820"]')
    expect(svg).not.toBeNull()
    if (!svg) return

    const live = tubeEndpoints(svg, 'chainstay')
    const ghost = lineEndpoints(svg, 'ghost-chainstay')
    const bb = projectPoint(camera, fit.frame.B)
    const rear = projectPoint(camera, fit.frame.rear)

    expectClosePoint(live.start, bb)
    expectClosePoint(live.end, rear)

    // Default-stage landmarks from the geometry audit; the old double projection
    // moved the BB start cap to roughly (794.2, 324.4).
    expect(live.start.x).toBeCloseTo(536.6, 0)
    expect(live.start.y).toBeCloseTo(637.0, 0)
    expect(live.end.x).toBeCloseTo(345.1, 0)
    expect(live.end.y).toBeCloseTo(603.4, 0)

    expectClosePoint(live.start, ghost.start)
    expectClosePoint(live.end, ghost.end)
  })

  it('renders live and ghost top, down, head tubes and fork at exact projected mechanical junctions', () => {
    const { fit } = makeFit()
    const camera = computeCamera(fit, fit, DEFAULT_VIEWBOX)
    const { container } = render(<FittingStage fit={fit} ghostFit={fit} />)
    const svg = container.querySelector('svg[viewBox="0 0 1160 820"]')
    expect(svg).not.toBeNull()
    if (!svg) return

    const j = fit.frame.junctions
    const topTube = tubeEndpoints(svg, 'top-tube')
    const downTube = tubeEndpoints(svg, 'down-tube')
    const headTube = tubeEndpoints(svg, 'head-tube')
    const fork = tubeEndpoints(svg, 'fork')
    const ghostTopTube = lineEndpoints(svg, 'ghost-top-tube')
    const ghostDownTube = lineEndpoints(svg, 'ghost-down-tube')
    const ghostHeadTube = lineEndpoints(svg, 'ghost-head-tube')
    const ghostFork = lineEndpoints(svg, 'ghost-fork')

    expectClosePoint(topTube.start, projectPoint(camera, j.topTubeSeat))
    expectClosePoint(topTube.end, projectPoint(camera, j.topTubeHead))
    expectClosePoint(downTube.start, projectPoint(camera, j.downTubeBB))
    expectClosePoint(downTube.end, projectPoint(camera, j.downTubeHead))
    expectClosePoint(headTube.start, projectPoint(camera, j.T))
    expectClosePoint(headTube.end, projectPoint(camera, j.HB))
    expectClosePoint(fork.start, projectPoint(camera, j.forkCrown))
    expectClosePoint(fork.end, projectPoint(camera, j.front))

    expectClosePoint(ghostTopTube.start, projectPoint(camera, j.topTubeSeat))
    expectClosePoint(ghostTopTube.end, projectPoint(camera, j.topTubeHead))
    expectClosePoint(ghostDownTube.start, projectPoint(camera, j.downTubeBB))
    expectClosePoint(ghostDownTube.end, projectPoint(camera, j.downTubeHead))
    expectClosePoint(ghostHeadTube.start, projectPoint(camera, j.T))
    expectClosePoint(ghostHeadTube.end, projectPoint(camera, j.HB))
    expectClosePoint(ghostFork.start, projectPoint(camera, j.forkCrown))
    expectClosePoint(ghostFork.end, projectPoint(camera, j.front))

    // Live and ghost endpoints coincide 1:1 at every mechanical junction.
    expectClosePoint(topTube.start, ghostTopTube.start)
    expectClosePoint(topTube.end, ghostTopTube.end)
    expectClosePoint(downTube.start, ghostDownTube.start)
    expectClosePoint(downTube.end, ghostDownTube.end)
    expectClosePoint(headTube.start, ghostHeadTube.start)
    expectClosePoint(headTube.end, ghostHeadTube.end)
    expectClosePoint(fork.start, ghostFork.start)
    expectClosePoint(fork.end, ghostFork.end)
  })

  it('ends the rider neck inside the head perimeter in both live and ghost layers', () => {
    const { fit } = makeFit()
    const camera = computeCamera(fit, fit, DEFAULT_VIEWBOX)
    const { container } = render(<FittingStage fit={fit} ghostFit={fit} />)
    const svg = container.querySelector('svg[viewBox="0 0 1160 820"]')
    expect(svg).not.toBeNull()
    if (!svg) return

    const expectedNeck = projectPoint(camera, neckEndPoint(fit.rider.shoulder, fit.rider.head))
    const neck = tubeEndpoints(svg, 'rider-neck')
    const head = circleGeometry(svg, 'rider-head')
    expectClosePoint(neck.end, expectedNeck)
    const neckToHead = Math.hypot(neck.end.x - head.x, neck.end.y - head.y)
    expect(neckToHead).toBeLessThan(head.r)
    expect(neckToHead).toBeCloseTo(
      0.18 * Math.hypot(head.x - neck.start.x, head.y - neck.start.y),
      6,
    )

    const ghostNeck = lineEndpoints(svg, 'ghost-rider-neck')
    const ghostHead = circleGeometry(svg, 'ghost-rider-head')
    expectClosePoint(ghostNeck.end, expectedNeck)
    expect(Math.hypot(ghostNeck.end.x - ghostHead.x, ghostNeck.end.y - ghostHead.y)).toBeLessThan(
      ghostHead.r,
    )
  })

  it('gates rider angle labels with the rider layer while keeping bike labels', () => {
    const { fit } = makeFit()
    const { container } = render(<FittingStage fit={fit} ghostFit={null} />)
    const svg = container.querySelector('svg[viewBox="0 0 1160 820"]')
    expect(svg).not.toBeNull()
    if (!svg) return

    expect(svg.textContent).toContain('后轴')
    expect(svg.textContent).toContain('手变 · 算定')
    expect(svg.textContent).toContain('座垫 · 拖动')
    expect(svg.textContent).toContain('脚踏 · 拖动')
    expect(svg.textContent).toMatch(/躯干 \d+°/)
    expect(svg.textContent).toMatch(/膝角 \d+°/)
    expect(svg.textContent).toContain('躯干 · 拖动')

    fireEvent.click(screen.getByRole('button', { name: '骑手' }))
    expect(useFittingStore.getState().layers.showRider).toBe(false)
    expect(svg.querySelector('[data-handle="torso"]')).toBeNull()
    expect(svg.querySelector('[data-part="rider-neck"]')).toBeNull()
    expect(svg.textContent).not.toMatch(/躯干 \d+°/)
    expect(svg.textContent).not.toMatch(/膝角 \d+°/)
    expect(svg.textContent).not.toContain('躯干 · 拖动')
    expect(svg.textContent).toContain('后轴')
    expect(svg.textContent).toContain('手变 · 算定')
    expect(svg.textContent).toContain('座垫 · 拖动')
    expect(svg.textContent).toContain('脚踏 · 拖动')
  })

  it('moves the stem pitch label into annotations so hiding annotations clears every SVG text', () => {
    const { fit } = makeFit()
    const camera = computeCamera(fit, null, DEFAULT_VIEWBOX)
    const { container } = render(<FittingStage fit={fit} ghostFit={null} />)
    const svg = container.querySelector('svg[viewBox="0 0 1160 820"]')
    expect(svg).not.toBeNull()
    if (!svg) return

    const labels = [...svg.querySelectorAll('text')].map((node) => node.textContent?.trim() ?? '')
    expect(labels).toContain('10.5°')
    expect(labels).toContain('后轴')
    expect(labels).toContain('躯干 · 拖动')

    const stemLabel = [...svg.querySelectorAll('text')].find(
      (node) => node.textContent?.trim() === '10.5°',
    )
    expect(stemLabel).toBeDefined()
    const stemBase = projectPoint(camera, fit.frame.stemBase)
    const bar = projectPoint(camera, fit.frame.bar)
    expect(Number(stemLabel?.getAttribute('x'))).toBeCloseTo((stemBase.x + bar.x) / 2, 6)
    expect(Number(stemLabel?.getAttribute('y'))).toBeCloseTo((stemBase.y + bar.y) / 2, 6)

    fireEvent.click(screen.getByRole('button', { name: '标注' }))
    expect(useFittingStore.getState().layers.showAnnotations).toBe(false)
    expect(svg.querySelectorAll('text')).toHaveLength(0)
  })

  it('shows the fork A2C readout and crown interference warning for a short fork', () => {
    const { fit } = makeFit()
    const { container, rerender } = render(<FittingStage fit={fit} ghostFit={null} />)
    const a2c = container.querySelector('[data-part="a2c"]')
    expect(a2c).not.toBeNull()
    expect(a2c?.textContent).toContain('前叉肩高')
    expect(a2c?.textContent).toContain('370.9')
    expect(container.querySelector('[data-warning]')).toBeNull()

    const crownFit = calculateFit(
      withParameter(withParameter(cloneConfiguration(), 'frame.htLen', 152), 'frame.cs', 405),
    )
    expect(crownFit.frame.clearance.crownOK).toBe(true)
    const shortForkFit = makeFit((config) => {
      config.frame.forkLen = 330
    })
    expect(shortForkFit.fit.frame.clearance.crownOK).toBe(false)
    rerender(<FittingStage fit={shortForkFit.fit} ghostFit={null} />)
    expect(container.querySelector('[data-warning="crown"]')?.textContent).toContain(
      '前胎与前叉肩部干涉',
    )
    expect(container.querySelector('[data-part="a2c"] dd')?.className).toContain('text-[#ff8d8d]')
  })

  it('displays derived mechanical telemetry for front center, ETT and fork A2C', () => {
    const { fit } = makeFit()
    const { container } = render(<FittingStage fit={fit} ghostFit={null} />)
    const hud = container.querySelector('dl[aria-label="派生几何读数"]')
    expect(hud).not.toBeNull()
    expect(hud?.textContent).toContain('FRONT CENTER')
    expect(hud?.textContent).toContain('ETT')
    expect(hud?.textContent).toContain('前叉肩高')
    expect(hud?.textContent).toContain('WHEELBASE')
    expect(hud?.textContent).toContain('TRAIL')
    expect(container.querySelector('[data-part="hud-front-center"] dd')?.textContent).toContain(
      formatParameter(fit.frame.frontCenter, 1),
    )
    expect(container.querySelector('[data-part="hud-ett"] dd')?.textContent).toContain(
      formatParameter(fit.frame.effectiveTopTube, 1),
    )
    expect(container.querySelector('[data-part="a2c"] dd')?.textContent).toContain(
      formatParameter(fit.frame.impliedA2C, 0.1),
    )
    expect(container.querySelector('[data-part="hud-wheelbase"] dd')?.textContent).toContain(
      formatParameter(fit.frame.wheelbase, 1),
    )
    expect(container.querySelector('[data-part="hud-trail"] dd')?.textContent).toContain(
      formatParameter(fit.frame.trail, 1),
    )
    expect(container.querySelector('[data-part="hud-stem-angle"] dd')?.textContent).toContain(
      formatParameter(fit.frame.stemPitch, 0.1),
    )
  })

  it('surfaces distinct fork-invalid and down-tube-invalid warnings when validity fails', () => {
    const forkInvalidFit = makeFit((config) => {
      config.frame.forkLen = 45
    })
    expect(forkInvalidFit.fit.frame.clearance.forkValid).toBe(false)
    const forkView = render(<FittingStage fit={forkInvalidFit.fit} ghostFit={null} />)
    expect(
      forkView.container.querySelector('[data-warning="fork-invalid"]')?.textContent,
    ).toContain('前叉长度无效')
    expect(forkView.container.querySelector('[data-warning="crown"]')).toBeNull()
    forkView.unmount()

    const downTubeInvalidFit = makeFit((config) => {
      config.frame.downTubeLen = 400
    })
    expect(downTubeInvalidFit.fit.frame.clearance.downTubeValid).toBe(false)
    const downTubeView = render(<FittingStage fit={downTubeInvalidFit.fit} ghostFit={null} />)
    expect(
      downTubeView.container.querySelector('[data-warning="down-tube-invalid"]')?.textContent,
    ).toContain('下管长度无效')
    expect(downTubeView.container.querySelector('[data-warning="down-tube"]')).toBeNull()
  })

  it('surfaces separate down-tube, rear seat-tube and rear-triangle warnings', () => {
    const downTubeConfig = cloneConfiguration()
    downTubeConfig.frame.downTubeLen = 520
    downTubeConfig.frame.htLen = 90
    downTubeConfig.frame.hta = 76
    downTubeConfig.frame.bbDrop = 90
    downTubeConfig.frame.forkLen = 430
    downTubeConfig.frame.forkRake = 45
    const downTubeFit = calculateFit(downTubeConfig)
    expect(downTubeFit.rider.armOK).toBe(true)
    expect(downTubeFit.rider.legOK).toBe(true)
    const { container, rerender } = render(
      <FittingStage fit={downTubeFit} ghostFit={null} />,
    )
    expect(container.querySelector('[data-warning="down-tube"]')?.textContent).toContain(
      '前胎与下管干涉',
    )
    expect(container.querySelector('[data-warning="crown"]')).toBeNull()

    const rearSeatConfig = cloneConfiguration()
    rearSeatConfig.frame.cs = 390
    rearSeatConfig.frame.bbDrop = 90
    rearSeatConfig.frame.sta = 70
    rerender(<FittingStage fit={calculateFit(rearSeatConfig)} ghostFit={null} />)
    expect(container.querySelector('[data-warning="rear-seat-tube"]')?.textContent).toContain(
      '后胎与立管干涉',
    )

    const rearTriangleConfig = cloneConfiguration()
    rearTriangleConfig.frame.cs = 60
    rearTriangleConfig.frame.bbDrop = 70
    rerender(<FittingStage fit={calculateFit(rearTriangleConfig)} ghostFit={null} />)
    expect(container.querySelector('[data-warning="rear-triangle"]')?.textContent).toContain(
      '后三角无效',
    )
  })

  it('keeps upright and tallest allowed rider heads inside the 820px scene', () => {
    const upright = makeFit((config) => {
      config.rider.torsoAng = 70
    })
    const tallest = makeFit((config) => {
      config.frame.seatTube = 650
      config.frame.sta = 78
      config.saddle.saddleLen = 320
      config.rider.torso = 640
      config.rider.torsoAng = 70
    })

    for (const { fit } of [upright, tallest]) {
      const { container, unmount } = render(<FittingStage fit={fit} ghostFit={null} />)
      const head = container.querySelector('[data-part="rider-head"]')
      expect(head).not.toBeNull()
      const cy = Number(head?.getAttribute('cy'))
      expect(Number.isFinite(cy)).toBe(true)
      expect(cy).toBeGreaterThanOrEqual(24)
      expect(cy).toBeLessThanOrEqual(796)
      unmount()
    }
  })

  it('renders the ghost comparison layer only when a ghost fit is provided', () => {
    const { fit } = makeFit()
    const ghostFit = calculateFit(createPresetConfiguration('madrid-470'))
    const { container, rerender } = render(<FittingStage fit={fit} ghostFit={ghostFit} />)

    expect(container.querySelector('svg [data-layer="ghost"]')).not.toBeNull()
    expect(screen.getByText('对比 基准')).toBeInTheDocument()
    const stackDelta = container.querySelector('[data-part="stack-delta"]')
    expect(stackDelta?.textContent).toMatch(/Δ [+-]\d+\.\d mm/)
    expect(container.querySelector('[data-part="reach-delta"]')).not.toBeNull()

    rerender(<FittingStage fit={fit} ghostFit={null} />)
    expect(container.querySelector('svg [data-layer="ghost"]')).toBeNull()
    expect(screen.queryByText('对比 基准')).not.toBeInTheDocument()
    expect(container.querySelector('[data-part="stack-delta"]')).toBeNull()
    expect(container.querySelector('[data-part="reach-delta"]')).toBeNull()
  })

  it('renders baseline rider and crank in the ghost layer and gates the rider with showRider', () => {
    const { fit } = makeFit()
    const ghostFit = calculateFit(createPresetConfiguration('madrid-470'))
    const { container } = render(<FittingStage fit={fit} ghostFit={ghostFit} />)
    const svg = container.querySelector('svg[viewBox="0 0 1160 820"]')

    expect(svg?.querySelector('[data-layer="ghost"] [data-part="ghost-rider"]')).not.toBeNull()
    expect(svg?.querySelector('[data-layer="ghost"] [data-part="ghost-crank"]')).not.toBeNull()

    fireEvent.click(screen.getByRole('button', { name: '骑手' }))
    expect(svg?.querySelector('[data-layer="ghost"] [data-part="ghost-rider"]')).toBeNull()
    expect(svg?.querySelector('[data-layer="ghost"] [data-part="ghost-crank"]')).not.toBeNull()
  })

  it('toggles grid, rider and annotation layers while warnings stay visible', () => {
    const { fit } = makeFit((config) => {
      config.frame = legacyFrame({ reach: 430 })
      config.cockpit.stemLen = 150
      config.cockpit.barReach = 100
      config.rider.torsoAng = 70
      config.rider.upperArm = 260
      config.rider.foreArm = 220
      config.rider.inseam = 720
    })
    expect(fit.rider.armOK).toBe(false)
    expect(fit.rider.legOK).toBe(false)

    const { container } = render(<FittingStage fit={fit} ghostFit={null} />)
    const svg = () => container.querySelector('svg[viewBox="0 0 1160 820"]')
    expect(svg()?.querySelector('[data-layer="grid"]')).not.toBeNull()
    expect(svg()?.querySelector('[data-layer="rider"]')).not.toBeNull()
    expect(svg()?.querySelector('[data-layer="annotations"]')).not.toBeNull()
    expect(container.querySelector('[data-warning="arm-too-far"]')?.textContent).toContain(
      '手臂够不到车把',
    )
    expect(container.querySelector('[data-warning="leg"]')?.textContent).toContain('腿够不到踏板')
    expect(container.querySelector('[data-warning="arm-too-far"]')).not.toBeNull()
    expect(container.querySelector('[data-warning="leg"]')).not.toBeNull()

    fireEvent.click(screen.getByRole('button', { name: '网格' }))
    expect(useFittingStore.getState().layers.showGrid).toBe(false)
    expect(svg()?.querySelector('[data-layer="grid"]')).toBeNull()
    expect(svg()?.querySelector('[data-layer="rider"]')).not.toBeNull()

    fireEvent.click(screen.getByRole('button', { name: '骑手' }))
    expect(useFittingStore.getState().layers.showRider).toBe(false)
    expect(svg()?.querySelector('[data-layer="rider"]')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: '标注' }))
    expect(useFittingStore.getState().layers.showAnnotations).toBe(false)
    expect(svg()?.querySelector('[data-layer="annotations"]')).toBeNull()
    expect(container.querySelector('[data-warning="arm-too-far"]')?.textContent).toContain(
      '手臂够不到车把',
    )
    expect(container.querySelector('[data-warning="leg"]')?.textContent).toContain('腿够不到踏板')
  })

  it('renders warnings and the live drag readout as responsive HTML overlays outside the SVG', () => {
    const { fit } = makeFit((config) => {
      config.frame = legacyFrame({ reach: 430 })
      config.cockpit.stemLen = 150
      config.cockpit.barReach = 100
      config.rider.torsoAng = 70
      config.rider.upperArm = 260
      config.rider.foreArm = 220
      config.rider.inseam = 720
    })
    const { container } = render(<FittingStage fit={fit} ghostFit={null} />)
    const svg = container.querySelector('svg[viewBox="0 0 1160 820"]')
    expect(svg).not.toBeNull()
    if (!svg) return
    mockRect(svg)

    const armWarning = container.querySelector('[data-warning="arm-too-far"]')
    const legWarning = container.querySelector('[data-warning="leg"]')
    expect(armWarning?.tagName.toLowerCase()).toBe('span')
    expect(armWarning?.textContent).toContain('手臂够不到车把')
    expect(legWarning?.textContent).toContain('腿够不到踏板')
    expect(armWarning?.className).toContain('text-[11px]')
    expect(legWarning?.className).toContain('text-[11px]')
    expect(svg.querySelector('[data-warning]')).toBeNull()

    const handle = svg.querySelector('[data-handle="pedal"]')
    expect(handle).not.toBeNull()
    if (!handle) return
    fireEvent.pointerDown(handle, {
      pointerId: 5,
      pointerType: 'mouse',
      button: 0,
      clientX: 500,
      clientY: 500,
    })

    const pill = container.querySelector('[data-drag-pill="pedal"]')
    expect(pill).not.toBeNull()
    expect(pill?.tagName.toLowerCase()).toBe('div')
    expect(pill?.textContent).toContain('曲柄')
    expect(pill?.className).toContain('text-[11px]')
    expect(pill?.className).toContain('tabular-nums')
    expect(svg.querySelector('[data-drag-pill]')).toBeNull()
    expect(svg.querySelector('[data-guide="pedal"]')).not.toBeNull()

    fireEvent.pointerUp(svg, { pointerId: 5, pointerType: 'mouse' })
  })

  it('updates SVG annotations and stage copy when switching between zh-CN and en', async () => {
    const { fit } = makeFit()
    const { container } = render(<FittingStage fit={fit} ghostFit={null} />)
    const svg = container.querySelector('svg[viewBox="0 0 1160 820"]')

    expect(svg?.textContent).toContain('后轴')
    expect(svg?.textContent).toContain('前轴')
    expect(svg?.textContent).toContain('手变 · 算定')
    expect(svg?.textContent).toContain('座垫 · 拖动')
    expect(svg?.textContent).toContain('脚踏 · 拖动')
    expect(svg?.textContent).toContain('躯干 · 拖动')
    expect(svg?.textContent).toMatch(/躯干 \d+°/)
    expect(svg?.textContent).toMatch(/膝角 \d+°/)
    expect(svg?.querySelector('title')?.textContent).toBe('自行车几何与骑手姿态')
    expect(screen.getByText('SIDE VIEW / 01')).toBeInTheDocument()
    expect(screen.getByText('自定义设定')).toBeInTheDocument()

    await act(async () => {
      await i18n.changeLanguage('en')
    })

    expect(svg?.textContent).toContain('Rear Axle')
    expect(svg?.textContent).toContain('Front Axle')
    expect(svg?.textContent).toContain('Hoods · Calc')
    expect(svg?.textContent).toContain('Saddle · Drag')
    expect(svg?.textContent).toContain('Pedal · Drag')
    expect(svg?.textContent).toContain('Torso · Drag')
    expect(svg?.textContent).toMatch(/Torso \d+°/)
    expect(svg?.textContent).toMatch(/Knee \d+°/)
    expect(svg?.querySelector('title')?.textContent).toBe('Bicycle geometry and rider posture')
    expect(screen.getByText('Custom setup')).toBeInTheDocument()
    expect(screen.queryByText('后轴')).not.toBeInTheDocument()
  })

  it('hides the torso handle and torso drag annotation when the rider layer is hidden', () => {
    const { fit } = makeFit()
    const { container } = render(<FittingStage fit={fit} ghostFit={null} />)
    const svg = container.querySelector('svg[viewBox="0 0 1160 820"]')
    expect(svg).not.toBeNull()
    if (!svg) return
    mockRect(svg)

    expect(svg.textContent).toContain('躯干 · 拖动')
    const torsoHandle = svg.querySelector('[data-handle="torso"]')
    expect(torsoHandle).not.toBeNull()
    if (!torsoHandle) return

    fireEvent.pointerDown(torsoHandle, {
      pointerId: 4,
      pointerType: 'mouse',
      button: 0,
      clientX: 500,
      clientY: 500,
    })
    expect(useFittingStore.getState().batchStart).not.toBeNull()
    expect(svg.querySelector('[data-guide="torso"]')).not.toBeNull()

    fireEvent.click(screen.getByRole('button', { name: '骑手' }))
    expect(useFittingStore.getState().layers.showRider).toBe(false)
    expect(svg.querySelector('[data-handle="torso"]')).toBeNull()
    expect(
      [...svg.querySelectorAll('[data-handle]')].map((el) => el.getAttribute('data-handle')),
    ).toEqual(['saddle', 'pedal'])
    expect(svg.querySelector('[data-guide="torso"]')).toBeNull()
    expect(svg.textContent).not.toContain('躯干 · 拖动')
    expect(useFittingStore.getState().batchStart).toBeNull()
    expect(container.querySelector('[data-drag-pill]')).toBeNull()
  })

  it('drags the saddle handle through a store batch with live feedback and one undo step', () => {
    const { config, fit } = makeFit()
    const camera = computeCamera(fit, null, DEFAULT_VIEWBOX)
    const { container } = render(<FittingStage fit={fit} ghostFit={null} />)
    const svg = container.querySelector('svg[viewBox="0 0 1160 820"]')
    expect(svg).not.toBeNull()
    if (!svg) return
    mockRect(svg)

    const sta = (config.frame.sta * Math.PI) / 180
    const targetSaddleLen = 220
    const targetSetback = 30
    const targetModelPoint = {
      x: -(config.frame.seatTube + targetSaddleLen) * Math.cos(sta) - targetSetback,
      y: (config.frame.seatTube + targetSaddleLen) * Math.sin(sta),
    }
    const targetScreen = projectPoint(camera, targetModelPoint)

    const handle = svg.querySelector('[data-handle="saddle"]')
    expect(handle).not.toBeNull()
    if (!handle) return
    const startScreen = projectPoint(camera, fit.frame.saddle)

    fireEvent.pointerDown(handle, {
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
      clientX: startScreen.x,
      clientY: startScreen.y,
    })
    expect(useFittingStore.getState().batchStart).not.toBeNull()
    expect(svg.querySelector('[data-guide="saddle"]')).not.toBeNull()
    expect(container.querySelector('[data-drag-pill="saddle"]')).not.toBeNull()

    fireEvent.pointerMove(svg, {
      pointerId: 1,
      pointerType: 'mouse',
      clientX: targetScreen.x,
      clientY: targetScreen.y,
    })

    const dragged = useFittingStore.getState()
    expect(dragged.selectedPreset).toBe('custom')
    expect(dragged.configuration.saddle.saddleLen).toBeCloseTo(targetSaddleLen, 6)
    expect(dragged.configuration.saddle.setback).toBeCloseTo(targetSetback, 6)
    expect(container.querySelector('[data-drag-pill="saddle"]')?.textContent).toContain('座杆')
    expect(dragged.history.past).toHaveLength(0)

    fireEvent.pointerUp(svg, { pointerId: 1, pointerType: 'mouse' })
    const committed = useFittingStore.getState()
    expect(committed.batchStart).toBeNull()
    expect(committed.history.past).toHaveLength(1)
    expect(container.querySelector('[data-drag-pill="saddle"]')).toBeNull()

    committed.undo()
    expect(useFittingStore.getState().configuration.saddle.saddleLen).toBe(config.saddle.saddleLen)
    expect(useFittingStore.getState().configuration.saddle.setback).toBe(config.saddle.setback)
  })

  it('keeps the camera frozen so a stationary second pointermove causes zero drift', () => {
    const { config } = makeFit()
    const initialFit = calculateFit(config)
    const initialCamera = computeCamera(initialFit, null, DEFAULT_VIEWBOX)
    const { container } = render(<LiveStage />)
    const svg = container.querySelector('svg[viewBox="0 0 1160 820"]')
    expect(svg).not.toBeNull()
    if (!svg) return
    mockRect(svg)

    const sta = (config.frame.sta * Math.PI) / 180
    const targetModelPoint = {
      x: -(config.frame.seatTube + 240) * Math.cos(sta) - 35,
      y: (config.frame.seatTube + 240) * Math.sin(sta),
    }
    const targetScreen = projectPoint(initialCamera, targetModelPoint)
    const handle = svg.querySelector('[data-handle="saddle"]')
    expect(handle).not.toBeNull()
    if (!handle) return
    const startScreen = projectPoint(initialCamera, initialFit.frame.saddle)

    fireEvent.pointerDown(handle, {
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
      clientX: startScreen.x,
      clientY: startScreen.y,
    })
    fireEvent.pointerMove(svg, {
      pointerId: 1,
      pointerType: 'mouse',
      clientX: targetScreen.x,
      clientY: targetScreen.y,
    })

    const firstMove = structuredClone(useFittingStore.getState().configuration)
    expect(firstMove.saddle.saddleLen).toBeCloseTo(240, 6)
    expect(firstMove.saddle.setback).toBeCloseTo(35, 6)

    // The live harness re-rendered with a new fit and a different computed camera.
    const afterMoveCamera = computeCamera(
      calculateFit(useFittingStore.getState().configuration),
      null,
      DEFAULT_VIEWBOX,
    )
    expect(afterMoveCamera.originY).not.toBeCloseTo(initialCamera.originY, 2)

    // A stationary repeat of the same pointer coordinate must not drift.
    fireEvent.pointerMove(svg, {
      pointerId: 1,
      pointerType: 'mouse',
      clientX: targetScreen.x,
      clientY: targetScreen.y,
    })
    const secondMove = useFittingStore.getState().configuration
    expect(secondMove.saddle).toEqual(firstMove.saddle)

    fireEvent.pointerUp(svg, { pointerId: 1, pointerType: 'mouse' })
  })

  it('ignores secondary mouse buttons, extra pointers and non-owning pointer ids', () => {
    const { fit } = makeFit()
    const camera = computeCamera(fit, null, DEFAULT_VIEWBOX)
    const { container } = render(<FittingStage fit={fit} ghostFit={null} />)
    const svg = container.querySelector('svg[viewBox="0 0 1160 820"]')
    expect(svg).not.toBeNull()
    if (!svg) return
    mockRect(svg)
    const saddleHandle = svg.querySelector('[data-handle="saddle"]')
    const pedalHandle = svg.querySelector('[data-handle="pedal"]')
    expect(saddleHandle).not.toBeNull()
    expect(pedalHandle).not.toBeNull()
    if (!saddleHandle || !pedalHandle) return

    // Secondary mouse button does not start a drag.
    fireEvent.pointerDown(saddleHandle, {
      pointerId: 3,
      pointerType: 'mouse',
      button: 2,
      clientX: 500,
      clientY: 500,
    })
    expect(useFittingStore.getState().batchStart).toBeNull()
    expect(container.querySelector('[data-drag-pill]')).toBeNull()

    fireEvent.pointerDown(saddleHandle, {
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
      clientX: 500,
      clientY: 500,
    })
    expect(useFittingStore.getState().batchStart).not.toBeNull()

    // An extra pointer down while dragging is ignored and keeps the saddle drag.
    fireEvent.pointerDown(pedalHandle, {
      pointerId: 9,
      pointerType: 'touch',
      clientX: 510,
      clientY: 510,
    })
    expect(container.querySelector('[data-drag-pill="saddle"]')).not.toBeNull()

    const targetScreen = projectPoint(camera, { x: -120, y: 820 })
    fireEvent.pointerMove(svg, {
      pointerId: 2,
      pointerType: 'mouse',
      clientX: targetScreen.x,
      clientY: targetScreen.y,
    })
    expect(useFittingStore.getState().configuration.saddle.saddleLen).toBe(180)

    fireEvent.pointerUp(svg, { pointerId: 2, pointerType: 'mouse' })
    expect(useFittingStore.getState().batchStart).not.toBeNull()
    expect(container.querySelector('[data-drag-pill="saddle"]')).not.toBeNull()

    fireEvent.pointerUp(svg, { pointerId: 1, pointerType: 'mouse' })
    expect(useFittingStore.getState().batchStart).toBeNull()
    expect(container.querySelector('[data-drag-pill]')).toBeNull()
  })

  it('applies an off-center grab offset so the first pointer move has zero jump', () => {
    const { config, fit } = makeFit()
    const camera = computeCamera(fit, null, DEFAULT_VIEWBOX)
    const { container } = render(<FittingStage fit={fit} ghostFit={null} />)
    const svg = container.querySelector('svg[viewBox="0 0 1160 820"]')
    expect(svg).not.toBeNull()
    if (!svg) return
    mockRect(svg)

    const anchorScreen = projectPoint(camera, fit.frame.saddle)
    const downScreen = { x: anchorScreen.x + 12, y: anchorScreen.y - 10 }
    const handle = svg.querySelector('[data-handle="saddle"]')
    expect(handle).not.toBeNull()
    if (!handle) return

    fireEvent.pointerDown(handle, {
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
      clientX: downScreen.x,
      clientY: downScreen.y,
    })
    expect(useFittingStore.getState().batchOwner).toBe('stage:saddle')

    // Stationary pointer after an off-center grab must produce zero change.
    fireEvent.pointerMove(svg, {
      pointerId: 1,
      pointerType: 'mouse',
      clientX: downScreen.x,
      clientY: downScreen.y,
    })
    expect(useFittingStore.getState().configuration.saddle).toEqual(config.saddle)

    // A 10px upward pointer move moves the handle from its anchor, not to the pointer.
    fireEvent.pointerMove(svg, {
      pointerId: 1,
      pointerType: 'mouse',
      clientX: downScreen.x,
      clientY: downScreen.y - 10,
    })
    const expectedTarget = {
      x: fit.frame.saddle.x,
      y: fit.frame.saddle.y + 10 / camera.scale,
    }
    const expected = saddlePlacementFromPoint(config, expectedTarget)
    const moved = useFittingStore.getState().configuration.saddle
    expect(moved.saddleLen).toBe(expected.saddleLen)
    expect(moved.setback).toBe(expected.setback)
    expect(moved.saddleLen).toBeGreaterThan(config.saddle.saddleLen)

    // Repeating the same pointer coordinate stays put.
    fireEvent.pointerMove(svg, {
      pointerId: 1,
      pointerType: 'mouse',
      clientX: downScreen.x,
      clientY: downScreen.y - 10,
    })
    expect(useFittingStore.getState().configuration.saddle).toEqual(moved)
    fireEvent.pointerUp(svg, { pointerId: 1, pointerType: 'mouse' })
  })

  it('restores the exact starting value when a handle is dragged away and back to its origin', () => {
    resetStore()
    const { fit } = makeFit()
    const camera = computeCamera(fit, null, DEFAULT_VIEWBOX)
    const { container, unmount } = render(<FittingStage fit={fit} ghostFit={null} />)
    const svg = container.querySelector('svg[viewBox="0 0 1160 820"]')
    expect(svg).not.toBeNull()
    if (!svg) return
    mockRect(svg)

    // Saddle: drag 20px up, then return to the exact grab origin.
    const saddleInitial = structuredClone(useFittingStore.getState().configuration)
    const saddleAnchor = projectPoint(camera, fit.frame.saddle)
    const saddleHandle = svg.querySelector('[data-handle="saddle"]')
    expect(saddleHandle).not.toBeNull()
    if (!saddleHandle) return
    fireEvent.pointerDown(saddleHandle, {
      pointerId: 11,
      pointerType: 'mouse',
      button: 0,
      clientX: saddleAnchor.x,
      clientY: saddleAnchor.y,
    })
    fireEvent.pointerMove(svg, {
      pointerId: 11,
      pointerType: 'mouse',
      clientX: saddleAnchor.x,
      clientY: saddleAnchor.y - 20,
    })
    expect(useFittingStore.getState().configuration.saddle).not.toEqual(saddleInitial.saddle)
    expect(useFittingStore.getState().history.past).toHaveLength(0)
    fireEvent.pointerMove(svg, {
      pointerId: 11,
      pointerType: 'mouse',
      clientX: saddleAnchor.x,
      clientY: saddleAnchor.y,
    })
    expect(useFittingStore.getState().configuration).toEqual(saddleInitial)
    fireEvent.pointerUp(svg, { pointerId: 11, pointerType: 'mouse' })
    expect(useFittingStore.getState().configuration).toEqual(saddleInitial)
    expect(useFittingStore.getState().history.past).toHaveLength(0)
    expect(useFittingStore.getState().batchStart).toBeNull()

    // Torso: drag to a 50° shoulder angle, then return to the exact grab origin.
    const torsoInitial = structuredClone(useFittingStore.getState().configuration)
    const torsoAnchor = projectPoint(camera, fit.rider.shoulder)
    const torsoAwayAngle = (50 * Math.PI) / 180
    const torsoAway = projectPoint(camera, {
      x: fit.frame.hip.x + 200 * Math.cos(torsoAwayAngle),
      y: fit.frame.hip.y + 200 * Math.sin(torsoAwayAngle),
    })
    const torsoHandle = svg.querySelector('[data-handle="torso"]')
    expect(torsoHandle).not.toBeNull()
    if (!torsoHandle) return
    fireEvent.pointerDown(torsoHandle, {
      pointerId: 11,
      pointerType: 'mouse',
      button: 0,
      clientX: torsoAnchor.x,
      clientY: torsoAnchor.y,
    })
    fireEvent.pointerMove(svg, {
      pointerId: 11,
      pointerType: 'mouse',
      clientX: torsoAway.x,
      clientY: torsoAway.y,
    })
    expect(useFittingStore.getState().configuration.rider.torsoAng).toBe(50)
    expect(useFittingStore.getState().history.past).toHaveLength(0)
    fireEvent.pointerMove(svg, {
      pointerId: 11,
      pointerType: 'mouse',
      clientX: torsoAnchor.x,
      clientY: torsoAnchor.y,
    })
    expect(useFittingStore.getState().configuration).toEqual(torsoInitial)
    fireEvent.pointerUp(svg, { pointerId: 11, pointerType: 'mouse' })
    expect(useFittingStore.getState().configuration).toEqual(torsoInitial)
    expect(useFittingStore.getState().history.past).toHaveLength(0)
    expect(useFittingStore.getState().batchStart).toBeNull()

    unmount()

    // Pedal: away -> exact origin for both non-step 3° and 360° starting angles.
    for (const crankAngle of [3, 360]) {
      resetStore()
      const { config, fit: pedalFit } = makeFit((candidate) => {
        candidate.drivetrain.crankAngle = crankAngle
      })
      useFittingStore.setState({
        configuration: config,
        selectedPreset: 'custom',
        history: { past: [], future: [] },
        batchStart: null,
        batchOwner: null,
      })
      const pedalCamera = computeCamera(pedalFit, null, DEFAULT_VIEWBOX)
      const rendered = render(<FittingStage fit={pedalFit} ghostFit={null} />)
      const pedalSvg = rendered.container.querySelector('svg[viewBox="0 0 1160 820"]')
      expect(pedalSvg).not.toBeNull()
      if (!pedalSvg) {
        rendered.unmount()
        continue
      }
      mockRect(pedalSvg)
      const pedalAnchor = projectPoint(pedalCamera, pedalFit.frame.pedal)
      const pedalAway = projectPoint(pedalCamera, { x: 0, y: 200 })
      const pedalHandle = pedalSvg.querySelector('[data-handle="pedal"]')
      expect(pedalHandle).not.toBeNull()
      if (!pedalHandle) {
        rendered.unmount()
        continue
      }
      fireEvent.pointerDown(pedalHandle, {
        pointerId: 12,
        pointerType: 'mouse',
        button: 0,
        clientX: pedalAnchor.x,
        clientY: pedalAnchor.y,
      })
      fireEvent.pointerMove(pedalSvg, {
        pointerId: 12,
        pointerType: 'mouse',
        clientX: pedalAway.x,
        clientY: pedalAway.y,
      })
      expect(useFittingStore.getState().configuration.drivetrain.crankAngle).toBe(90)
      expect(useFittingStore.getState().history.past).toHaveLength(0)
      fireEvent.pointerMove(pedalSvg, {
        pointerId: 12,
        pointerType: 'mouse',
        clientX: pedalAnchor.x,
        clientY: pedalAnchor.y,
      })
      expect(useFittingStore.getState().configuration.drivetrain.crankAngle).toBe(crankAngle)
      fireEvent.pointerUp(pedalSvg, { pointerId: 12, pointerType: 'mouse' })
      expect(useFittingStore.getState().configuration).toEqual(config)
      expect(useFittingStore.getState().history.past).toHaveLength(0)
      expect(useFittingStore.getState().batchStart).toBeNull()
      rendered.unmount()
    }
  })

  it('cancels the stage drag when undo clears its batch and ignores later pointer moves', () => {
    const { config, fit } = makeFit()
    const camera = computeCamera(fit, null, DEFAULT_VIEWBOX)
    const { container } = render(<FittingStage fit={fit} ghostFit={null} />)
    const svg = container.querySelector('svg[viewBox="0 0 1160 820"]')
    expect(svg).not.toBeNull()
    if (!svg) return
    mockRect(svg)

    const sta = (config.frame.sta * Math.PI) / 180
    const startScreen = projectPoint(camera, fit.frame.saddle)
    const handle = svg.querySelector('[data-handle="saddle"]')
    expect(handle).not.toBeNull()
    if (!handle) return

    fireEvent.pointerDown(handle, {
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
      clientX: startScreen.x,
      clientY: startScreen.y,
    })
    expect(useFittingStore.getState().batchOwner).toBe('stage:saddle')

    const targetModel = {
      x: -(config.frame.seatTube + 220) * Math.cos(sta) - 30,
      y: (config.frame.seatTube + 220) * Math.sin(sta),
    }
    const targetScreen = projectPoint(camera, targetModel)
    fireEvent.pointerMove(svg, {
      pointerId: 1,
      pointerType: 'mouse',
      clientX: targetScreen.x,
      clientY: targetScreen.y,
    })
    expect(useFittingStore.getState().configuration.saddle.saddleLen).toBe(220)
    expect(useFittingStore.getState().history.past).toHaveLength(0)

    act(() => {
      useFittingStore.getState().undo()
    })
    const afterUndo = useFittingStore.getState()
    expect(afterUndo.batchStart).toBeNull()
    expect(afterUndo.batchOwner).toBeNull()
    expect(afterUndo.configuration.saddle).toEqual(config.saddle)
    expect(afterUndo.history.past).toHaveLength(0)
    // Drag state clears immediately, before any further pointer event.
    expect(container.querySelector('[data-drag-pill]')).toBeNull()
    expect(svg.querySelector('[data-guide="saddle"]')).toBeNull()

    const otherModel = {
      x: -(config.frame.seatTube + 240) * Math.cos(sta) - 35,
      y: (config.frame.seatTube + 240) * Math.sin(sta),
    }
    const otherScreen = projectPoint(camera, otherModel)
    fireEvent.pointerMove(svg, {
      pointerId: 1,
      pointerType: 'mouse',
      clientX: otherScreen.x,
      clientY: otherScreen.y,
    })
    const afterMove = useFittingStore.getState()
    expect(afterMove.configuration.saddle).toEqual(config.saddle)
    expect(afterMove.history.past).toHaveLength(0)
    expect(container.querySelector('[data-drag-pill]')).toBeNull()
    expect(svg.querySelector('[data-guide="saddle"]')).toBeNull()

    fireEvent.pointerUp(svg, { pointerId: 1, pointerType: 'mouse' })
    expect(useFittingStore.getState().history.past).toHaveLength(0)
  })

  it('renders unavailable knee angle instead of 180° and marks disconnected contacts', () => {
    const { fit } = makeFit((config) => {
      config.drivetrain.crankAngle = 290
    })
    expect(fit.rider.legOK).toBe(false)
    const { container } = render(<FittingStage fit={fit} ghostFit={fit} />)
    const svg = container.querySelector('svg[viewBox="0 0 1160 820"]')
    expect(svg).not.toBeNull()
    if (!svg) return

    const kneeLabel = svg.querySelector('[data-part="annotation-knee"]')
    expect(kneeLabel).not.toBeNull()
    expect(kneeLabel?.textContent).toBe('膝角 —')
    expect(kneeLabel?.textContent).not.toContain('—°')
    expect(kneeLabel?.textContent).not.toMatch(/\d+°/)
    expect(svg.textContent).not.toMatch(/膝角 \d+°/)
    expect(svg.querySelector('[data-part="rider-leg-gap"]')).not.toBeNull()
    expect(svg.querySelector('[data-part="ghost-leg-gap"]')).not.toBeNull()
    expect(svg.querySelector('[data-part="ghost-shoe"]')).not.toBeNull()
  })

  it('preserves an exact non-step pedal angle on a stationary grab with zero history', () => {
    for (const crankAngle of [3, 360]) {
      resetStore()
      const { config, fit } = makeFit((candidate) => {
        candidate.drivetrain.crankAngle = crankAngle
      })
      useFittingStore.setState({
        configuration: config,
        selectedPreset: 'custom',
        history: { past: [], future: [] },
        batchStart: null,
        batchOwner: null,
      })
      const camera = computeCamera(fit, null, DEFAULT_VIEWBOX)
      const { container, unmount } = render(<FittingStage fit={fit} ghostFit={null} />)
      const svg = container.querySelector('svg[viewBox="0 0 1160 820"]')
      expect(svg).not.toBeNull()
      if (!svg) {
        unmount()
        continue
      }
      mockRect(svg)
      const handle = svg.querySelector('[data-handle="pedal"]')
      expect(handle).not.toBeNull()
      if (!handle) {
        unmount()
        continue
      }
      const anchor = projectPoint(camera, fit.frame.pedal)
      fireEvent.pointerDown(handle, {
        pointerId: 6,
        pointerType: 'mouse',
        button: 0,
        clientX: anchor.x,
        clientY: anchor.y,
      })
      expect(useFittingStore.getState().configuration.drivetrain.crankAngle).toBe(crankAngle)

      fireEvent.pointerMove(svg, {
        pointerId: 6,
        pointerType: 'mouse',
        clientX: anchor.x,
        clientY: anchor.y,
      })
      expect(useFittingStore.getState().configuration.drivetrain.crankAngle).toBe(crankAngle)
      expect(useFittingStore.getState().history.past).toHaveLength(0)

      fireEvent.pointerUp(svg, { pointerId: 6, pointerType: 'mouse' })
      expect(useFittingStore.getState().configuration.drivetrain.crankAngle).toBe(crankAngle)
      expect(useFittingStore.getState().history.past).toHaveLength(0)
      expect(useFittingStore.getState().batchStart).toBeNull()
      unmount()
    }
  })

  it('shows distinct arm warning badges and gap markers for too-close vs too-far hoods', () => {
    const reference = calculateFit(cloneConfiguration())
    const dx = reference.frame.hoods.x - reference.frame.hip.x
    const dy = reference.frame.hoods.y - reference.frame.hip.y
    const closeConfig = cloneConfiguration()
    closeConfig.rider.torso = Math.hypot(dx, dy) - 10.16
    closeConfig.rider.torsoAng = (Math.atan2(dy, dx) * 180) / Math.PI
    closeConfig.rider.upperArm = 380
    closeConfig.rider.foreArm = 220
    const closeFit = calculateFit(closeConfig)
    expect(closeFit.rider.armStatus).toBe('too-close')

    const { container, rerender } = render(<FittingStage fit={closeFit} ghostFit={null} />)
    expect(container.querySelector('[data-warning="arm-too-close"]')?.textContent).toContain(
      '手臂过近',
    )
    expect(container.querySelector('[data-warning="arm-too-far"]')).toBeNull()
    expect(container.querySelector('[data-part="rider-arm-gap"]')).not.toBeNull()

    const { fit: farFit } = makeFit((config) => {
      config.frame = legacyFrame({ reach: 430 })
      config.cockpit.stemLen = 150
      config.cockpit.barReach = 100
      config.rider.torsoAng = 70
      config.rider.upperArm = 260
      config.rider.foreArm = 220
    })
    expect(farFit.rider.armStatus).toBe('too-far')
    rerender(<FittingStage fit={farFit} ghostFit={null} />)
    expect(container.querySelector('[data-warning="arm-too-far"]')?.textContent).toContain(
      '手臂够不到车把',
    )
    expect(container.querySelector('[data-warning="arm-too-close"]')).toBeNull()
    expect(container.querySelector('[data-part="rider-arm-gap"]')).not.toBeNull()
  })

  it('renders physically scaled wheels with tire outer edge at groundY and spokes meeting rimInnerR', () => {
    const { fit } = makeFit()
    const camera = computeCamera(fit, null, DEFAULT_VIEWBOX)
    const spec = wheelSpec(fit.frame.R, camera)
    const { container } = render(<FittingStage fit={fit} ghostFit={null} />)
    const svg = container.querySelector('svg[viewBox="0 0 1160 820"]')
    expect(svg).not.toBeNull()
    if (!svg) return
    const wheels = [...svg.querySelectorAll('[data-layer="wheels"] [data-part="wheel"]')]
    expect(wheels).toHaveLength(2)
    const groundY = projectY(camera, fit.frame.groundY)
    for (const wheel of wheels) {
      const tire = wheel.querySelector('[data-part="wheel-tire"]')
      expect(tire).not.toBeNull()
      if (!tire) continue
      const cx = Number(tire.getAttribute('cx'))
      const cy = Number(tire.getAttribute('cy'))
      const r = Number(tire.getAttribute('r'))
      const strokeWidth = Number(tire.getAttribute('stroke-width'))
      expect(r + strokeWidth / 2).toBeCloseTo(spec.outerR, 6)
      expect(cy + spec.outerR).toBeCloseTo(groundY, 6)
      const spokes = [...wheel.querySelectorAll('[data-part="wheel-spoke"]')]
      expect(spokes).toHaveLength(20)
      for (const spoke of spokes) {
        const x1 = Number(spoke.getAttribute('x1'))
        const y1 = Number(spoke.getAttribute('y1'))
        const x2 = Number(spoke.getAttribute('x2'))
        const y2 = Number(spoke.getAttribute('y2'))
        expect(x1).toBeCloseTo(cx, 6)
        expect(y1).toBeCloseTo(cy, 6)
        expect(Math.hypot(x2 - cx, y2 - cy)).toBeCloseTo(spec.rimInnerR, 6)
      }
    }
    const zoomedSpec = wheelSpec(fit.frame.R, { ...camera, scale: 0.2 })
    expect(zoomedSpec.tireCenterR + zoomedSpec.tireStroke / 2).toBeCloseTo(
      fit.frame.R * 0.2,
      10,
    )
  })

  it('scales rendered tube widths in physical millimetres across camera zooms', () => {
    const cameras: Camera[] = [
      { scale: 0.48, originX: 100, originY: 500 },
      { scale: 0.24, originX: 100, originY: 500 },
      { scale: 0.12, originX: 100, originY: 500 },
    ]
    const { container } = render(
      <svg>
        {cameras.map((camera, index) => (
          <TaperedTube
            key={index}
            a={{ x: 0, y: 0 }}
            b={{ x: 300, y: 100 }}
            widthA={PHYSICAL_DIMS.downTubeStartMm}
            widthB={PHYSICAL_DIMS.downTubeEndMm}
            camera={camera}
            fill="#338ced"
            part={`test-tube-${index}`}
          />
        ))}
      </svg>,
    )
    cameras.forEach((camera, index) => {
      const group = container.querySelector(`[data-part="test-tube-${index}"]`)
      expect(group).not.toBeNull()
      const circles = [...(group?.querySelectorAll('circle') ?? [])]
      expect(circles).toHaveLength(2)
      expect(
        (Number(circles[0].getAttribute('r')) * 2) / camera.scale,
      ).toBeCloseTo(PHYSICAL_DIMS.downTubeStartMm, 10)
      expect(
        (Number(circles[1].getAttribute('r')) * 2) / camera.scale,
      ).toBeCloseTo(PHYSICAL_DIMS.downTubeEndMm, 10)
    })
  })

  it('paints the front drivetrain over the frame and rotates the chainring spider with crankAngle', () => {
    const { fit } = makeFit()
    const camera = computeCamera(fit, null, DEFAULT_VIEWBOX)
    const { container, rerender } = render(<FittingStage fit={fit} ghostFit={null} />)
    const svg = container.querySelector('svg[viewBox="0 0 1160 820"]')
    expect(svg).not.toBeNull()
    if (!svg) return
    const rear = svg.querySelector('[data-layer="drivetrain"]')
    const frame = svg.querySelector('[data-layer="frame"]')
    const front = svg.querySelector('[data-layer="drivetrain-front"]')
    expect(rear).not.toBeNull()
    expect(frame).not.toBeNull()
    expect(front).not.toBeNull()
    if (!rear || !frame || !front) return
    expect(rear.compareDocumentPosition(frame) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(frame.compareDocumentPosition(front) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    const tangents = externalChainTangents(
      fit.frame.rear,
      PHYSICAL_DIMS.cassetteRadiusMm,
      fit.frame.B,
      PHYSICAL_DIMS.chainringRadiusMm,
    )
    const upper = svg.querySelector('[data-part="chain-upper"]')
    const lower = svg.querySelector('[data-part="chain-lower"]')
    if (!upper || !lower) return
    const upperA = projectPoint(camera, tangents.upper.a)
    const upperB = projectPoint(camera, tangents.upper.b)
    const lowerA = projectPoint(camera, tangents.lower.a)
    const lowerB = projectPoint(camera, tangents.lower.b)
    expect(Number(upper.getAttribute('x1'))).toBeCloseTo(upperA.x, 6)
    expect(Number(upper.getAttribute('y1'))).toBeCloseTo(upperA.y, 6)
    expect(Number(upper.getAttribute('x2'))).toBeCloseTo(upperB.x, 6)
    expect(Number(upper.getAttribute('y2'))).toBeCloseTo(upperB.y, 6)
    expect(Number(lower.getAttribute('x1'))).toBeCloseTo(lowerA.x, 6)
    expect(Number(lower.getAttribute('y1'))).toBeCloseTo(lowerA.y, 6)
    expect(Number(lower.getAttribute('x2'))).toBeCloseTo(lowerB.x, 6)
    expect(Number(lower.getAttribute('y2'))).toBeCloseTo(lowerB.y, 6)

    const boltAngles = (root: Element, cam: Camera): number[] => {
      const bb = projectPoint(cam, fit.frame.B)
      return [...root.querySelectorAll('[data-part="chainring-bolt"]')].map((bolt) => {
        const dx = Number(bolt.getAttribute('cx')) - bb.x
        const dy = Number(bolt.getAttribute('cy')) - bb.y
        return Math.atan2(-dy, dx)
      })
    }
    const baseAngles = boltAngles(svg, camera)
    expect(baseAngles).toHaveLength(5)

    const rotatedConfig = cloneConfiguration()
    rotatedConfig.drivetrain.crankAngle = 90
    const rotatedFit = calculateFit(rotatedConfig)
    const rotatedCamera = computeCamera(rotatedFit, null, DEFAULT_VIEWBOX)
    rerender(<FittingStage fit={rotatedFit} ghostFit={null} />)
    const rotatedSvg = container.querySelector('svg[viewBox="0 0 1160 820"]')
    expect(rotatedSvg).not.toBeNull()
    if (!rotatedSvg) return
    const rotatedAngles = boltAngles(rotatedSvg, rotatedCamera)
    expect(rotatedAngles).toHaveLength(5)
    for (let index = 0; index < 5; index += 1) {
      const delta = rotatedAngles[index] - baseAngles[index]
      const wrapped = Math.atan2(Math.sin(delta), Math.cos(delta))
      expect(wrapped).toBeCloseTo(Math.PI / 2, 6)
    }
  })

  it('aligns identical live and ghost geometry across crown, frame, drop bar, saddle, wheels, crank and rider', () => {
    const { fit } = makeFit()
    const camera = computeCamera(fit, fit, DEFAULT_VIEWBOX)
    const { container } = render(<FittingStage fit={fit} ghostFit={fit} />)
    const svg = container.querySelector('svg[viewBox="0 0 1160 820"]')
    expect(svg).not.toBeNull()
    if (!svg) return

    const crown = svg.querySelector('[data-part="crown"]')
    const ghostHead = svg.querySelector('[data-part="ghost-head-tube"]')
    const ghostFork = svg.querySelector('[data-part="ghost-fork"]')
    if (!crown || !ghostHead || !ghostFork) return
    expect(Number(crown.getAttribute('cx'))).toBeCloseTo(Number(ghostHead.getAttribute('x2')), 6)
    expect(Number(crown.getAttribute('cy'))).toBeCloseTo(Number(ghostHead.getAttribute('y2')), 6)
    expect(Number(crown.getAttribute('cx'))).toBeCloseTo(Number(ghostFork.getAttribute('x1')), 6)
    expect(Number(crown.getAttribute('cy'))).toBeCloseTo(Number(ghostFork.getAttribute('y1')), 6)

    for (const [livePart, ghostPart] of [
      ['top-tube', 'ghost-top-tube'],
      ['down-tube', 'ghost-down-tube'],
    ]) {
      const liveGroup = svg.querySelector(`[data-part="${livePart}"]`)
      const liveCircles = [...(liveGroup?.querySelectorAll('circle') ?? [])]
      const ghostLine = svg.querySelector(`[data-part="${ghostPart}"]`)
      expect(liveCircles).toHaveLength(2)
      if (!ghostLine) return
      expect(Number(liveCircles[0].getAttribute('cx'))).toBeCloseTo(
        Number(ghostLine.getAttribute('x1')),
        6,
      )
      expect(Number(liveCircles[0].getAttribute('cy'))).toBeCloseTo(
        Number(ghostLine.getAttribute('y1')),
        6,
      )
      expect(Number(liveCircles[1].getAttribute('cx'))).toBeCloseTo(
        Number(ghostLine.getAttribute('x2')),
        6,
      )
      expect(Number(liveCircles[1].getAttribute('cy'))).toBeCloseTo(
        Number(ghostLine.getAttribute('y2')),
        6,
      )
    }

    const dropBar = dropBarPaths(fit.frame.bar, fit.frame.hoods, fit.frame.drops, camera)
    expect(svg.querySelector('[data-part="ghost-drop-bar"]')?.getAttribute('d')).toBe(
      dropBar.combinedPath,
    )
    expect(svg.querySelector('[data-part="drop-bar-top"]')?.getAttribute('d')).toBe(dropBar.topPath)
    expect(svg.querySelector('[data-part="drop-bar-drop"]')?.getAttribute('d')).toBe(
      dropBar.dropPath,
    )
    expect(svg.querySelector('[data-part="drop-bar-tail"]')?.getAttribute('d')).toBe(
      dropBar.tailPath,
    )

    const saddle = saddlePaths(fit.frame.saddle, camera)
    expect(svg.querySelector('[data-part="saddle"]')?.getAttribute('d')).toBe(saddle.outlinePath)
    expect(svg.querySelector('[data-part="ghost-saddle"]')?.getAttribute('d')).toBe(
      saddle.outlinePath,
    )

    const spec = wheelSpec(fit.frame.R, camera)
    const ghostWheels = [...svg.querySelectorAll('[data-part="ghost-wheel"]')]
    expect(ghostWheels).toHaveLength(2)
    for (const ghostWheel of ghostWheels) {
      expect(Number(ghostWheel.getAttribute('r'))).toBeCloseTo(spec.outerR, 6)
    }
    const tire = svg.querySelector('[data-part="wheel-tire"]')
    expect(Number(tire?.getAttribute('r')) + Number(tire?.getAttribute('stroke-width')) / 2).toBeCloseTo(
      spec.outerR,
      6,
    )

    const pedalScreen = projectPoint(camera, fit.frame.pedal)
    const ghostCrank = svg.querySelector('[data-part="ghost-crank-arm"]')
    expect(Number(ghostCrank?.getAttribute('x2'))).toBeCloseTo(pedalScreen.x, 6)
    expect(Number(ghostCrank?.getAttribute('y2'))).toBeCloseTo(pedalScreen.y, 6)
    const pedalBody = svg.querySelector('[data-part="pedal-body"]')
    expect(
      Number(pedalBody?.getAttribute('x')) + Number(pedalBody?.getAttribute('width')) / 2,
    ).toBeCloseTo(pedalScreen.x, 6)
    expect(
      Number(pedalBody?.getAttribute('y')) + Number(pedalBody?.getAttribute('height')) / 2,
    ).toBeCloseTo(pedalScreen.y, 6)

    const expectedHeadRadius = PHYSICAL_DIMS.headRadiusMm * camera.scale
    expect(Number(svg.querySelector('[data-part="rider-head"]')?.getAttribute('r'))).toBeCloseTo(
      expectedHeadRadius,
      6,
    )
    expect(
      Number(svg.querySelector('[data-part="ghost-rider-head"]')?.getAttribute('r')),
    ).toBeCloseTo(expectedHeadRadius, 6)
    expect(svg.querySelector('.rider-shoe')?.getAttribute('d')).toBe(
      svg.querySelector('[data-part="ghost-shoe"]')?.getAttribute('d'),
    )

    const liveThigh = svg.querySelector('[data-part="rider-thigh"]')
    const liveThighCircles = [...(liveThigh?.querySelectorAll('circle') ?? [])]
    const ghostThigh = svg.querySelector('[data-part="ghost-rider-thigh"]')
    expect(liveThighCircles).toHaveLength(2)
    if (!ghostThigh) return
    expect(Number(liveThighCircles[0].getAttribute('cx'))).toBeCloseTo(
      Number(ghostThigh.getAttribute('x1')),
      6,
    )
    expect(Number(liveThighCircles[1].getAttribute('cx'))).toBeCloseTo(
      Number(ghostThigh.getAttribute('x2')),
      6,
    )
  })

  it('renders restrained spacer ticks and a stem clamp collar only when spacers are present', () => {
    const { fit } = makeFit()
    const { container, rerender } = render(<FittingStage fit={fit} ghostFit={null} />)
    const ticks = [...container.querySelectorAll('[data-part="spacer-tick"]')]
    expect(ticks.length).toBeGreaterThan(0)
    const clamp = container.querySelector('[data-part="stem-clamp"]')
    expect(clamp).not.toBeNull()
    expect(container.querySelector('[data-part="steerer"]')).not.toBeNull()
    for (const mark of [...ticks, clamp]) {
      for (const attribute of ['x1', 'y1', 'x2', 'y2']) {
        expect(Number.isFinite(Number(mark?.getAttribute(attribute)))).toBe(true)
      }
    }

    const shorter = makeFit((config) => {
      config.cockpit.spacers = 20
    })
    rerender(<FittingStage fit={shorter.fit} ghostFit={null} />)
    const shorterTicks = container.querySelectorAll('[data-part="spacer-tick"]')
    expect(shorterTicks.length).toBeGreaterThan(0)
    expect(shorterTicks.length).toBeLessThan(ticks.length)

    const noSpacers = makeFit((config) => {
      config.cockpit.spacers = 0
    })
    rerender(<FittingStage fit={noSpacers.fit} ghostFit={null} />)
    expect(container.querySelectorAll('[data-part="spacer-tick"]')).toHaveLength(0)
    expect(container.querySelector('[data-part="stem-clamp"]')).toBeNull()
    expect(container.querySelector('[data-part="steerer"]')).toBeNull()
    expect(container.querySelector('[data-part="spacer-stack-details"]')).toBeNull()
  })

  it('exports down-tube-invalid and tire-interference warnings cleanly without drag handles', async () => {
    const originalCreateObjectURL = URL.createObjectURL
    const originalRevokeObjectURL = URL.revokeObjectURL
    const blobs: Blob[] = []
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn((blob: Blob) => {
        blobs.push(blob)
        return `blob:fitting-stage-export-${blobs.length}`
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

    const expectWarningBoundsInsideViewBox = (layer: Element | null) => {
      expect(layer).not.toBeNull()
      for (const group of [...(layer?.querySelectorAll('[data-export-warning]') ?? [])]) {
        const transform = group.getAttribute('transform') ?? ''
        const match = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(transform)
        expect(match).not.toBeNull()
        if (!match) continue
        const x = Number(match[1])
        const y = Number(match[2])
        const rect = group.querySelector('rect')
        const width = Number(rect?.getAttribute('width'))
        const height = Number(rect?.getAttribute('height'))
        expect(x).toBeGreaterThanOrEqual(0)
        expect(y).toBeGreaterThanOrEqual(0)
        expect(x + width).toBeLessThanOrEqual(1160)
        expect(y + height).toBeLessThanOrEqual(820)
      }
    }

    try {
      const invalidFit = makeFit((config) => {
        config.frame.downTubeLen = 400
      })
      expect(invalidFit.fit.frame.clearance.downTubeValid).toBe(false)
      const invalidView = render(<FittingStage fit={invalidFit.fit} ghostFit={null} />)
      expect(
        invalidView.container.querySelector('[data-warning="down-tube-invalid"]')?.textContent,
      ).toContain('下管长度无效')
      const invalidSvg = invalidView.container.querySelector(
        'svg[viewBox="0 0 1160 820"]',
      ) as SVGSVGElement | null
      expect(invalidSvg).not.toBeNull()
      if (!invalidSvg) return
      expect(exportSvgFile(invalidSvg, 'invalid.svg')).toBe(true)
      expect(blobs).toHaveLength(1)
      const invalidDoc = new DOMParser().parseFromString(await blobs[0].text(), 'image/svg+xml')
      expect(invalidDoc.querySelector('parsererror')).toBeNull()
      expect(invalidDoc.querySelector('[data-export-exclude="true"]')).toBeNull()
      expect(invalidDoc.querySelector('[data-layer="handles"]')).toBeNull()
      const invalidWarnings = invalidDoc.querySelector('[data-layer="export-warnings"]')
      expect(invalidWarnings?.getAttribute('data-export-only')).toBe('true')
      expect(invalidWarnings?.getAttribute('display')).toBe('inline')
      expect(invalidWarnings?.textContent).toContain('下管长度无效')
      expectWarningBoundsInsideViewBox(invalidWarnings)
      invalidView.unmount()

      const tireFit = makeFit((config) => {
        config.frame.downTubeLen = 520
        config.frame.htLen = 90
        config.frame.hta = 76
        config.frame.bbDrop = 90
        config.frame.forkLen = 430
        config.frame.forkRake = 45
      })
      expect(tireFit.fit.frame.clearance.downTubeValid).toBe(true)
      expect(tireFit.fit.frame.clearance.downTubeOK).toBe(false)
      const tireView = render(<FittingStage fit={tireFit.fit} ghostFit={null} />)
      expect(tireView.container.querySelector('[data-warning="down-tube"]')?.textContent).toContain(
        '前胎与下管干涉',
      )
      const tireSvg = tireView.container.querySelector(
        'svg[viewBox="0 0 1160 820"]',
      ) as SVGSVGElement | null
      expect(tireSvg).not.toBeNull()
      if (!tireSvg) return
      expect(exportSvgFile(tireSvg, 'tire.svg')).toBe(true)
      expect(blobs).toHaveLength(2)
      const tireDoc = new DOMParser().parseFromString(await blobs[1].text(), 'image/svg+xml')
      expect(tireDoc.querySelector('parsererror')).toBeNull()
      expect(tireDoc.querySelector('[data-export-exclude="true"]')).toBeNull()
      const tireWarnings = tireDoc.querySelector('[data-layer="export-warnings"]')
      expect(tireWarnings?.getAttribute('data-export-only')).toBe('true')
      expect(tireWarnings?.getAttribute('display')).toBe('inline')
      expect(tireWarnings?.textContent).toContain('前胎与下管干涉')
      expectWarningBoundsInsideViewBox(tireWarnings)
      tireView.unmount()

      const forkInvalidFit = makeFit((config) => {
        config.frame.forkLen = 45
      })
      expect(forkInvalidFit.fit.frame.clearance.forkValid).toBe(false)
      const forkView = render(<FittingStage fit={forkInvalidFit.fit} ghostFit={null} />)
      expect(forkView.container.querySelector('[data-warning="fork-invalid"]')?.textContent).toContain(
        '前叉长度无效',
      )
      const forkSvg = forkView.container.querySelector(
        'svg[viewBox="0 0 1160 820"]',
      ) as SVGSVGElement | null
      expect(forkSvg).not.toBeNull()
      if (!forkSvg) return
      expect(exportSvgFile(forkSvg, 'fork.svg')).toBe(true)
      expect(blobs).toHaveLength(3)
      const forkDoc = new DOMParser().parseFromString(await blobs[2].text(), 'image/svg+xml')
      expect(forkDoc.querySelector('parsererror')).toBeNull()
      expect(forkDoc.querySelector('[data-export-exclude="true"]')).toBeNull()
      const forkWarnings = forkDoc.querySelector('[data-layer="export-warnings"]')
      expect(forkWarnings?.getAttribute('data-export-only')).toBe('true')
      expect(forkWarnings?.getAttribute('display')).toBe('inline')
      expect(forkWarnings?.textContent).toContain('前叉长度无效')
      expectWarningBoundsInsideViewBox(forkWarnings)
    } finally {
      clickSpy.mockRestore()
      if (originalCreateObjectURL) {
        Object.defineProperty(URL, 'createObjectURL', {
          configurable: true,
          writable: true,
          value: originalCreateObjectURL,
        })
      } else {
        Reflect.deleteProperty(URL, 'createObjectURL')
      }
      if (originalRevokeObjectURL) {
        Object.defineProperty(URL, 'revokeObjectURL', {
          configurable: true,
          writable: true,
          value: originalRevokeObjectURL,
        })
      } else {
        Reflect.deleteProperty(URL, 'revokeObjectURL')
      }
    }
  })

  it('marks drag chrome as export-excluded and keeps export-only warnings hidden live', () => {
    const { fit } = makeFit((config) => {
      config.frame.forkLen = 330
    })
    const { container } = render(<FittingStage fit={fit} ghostFit={null} />)
    const handles = container.querySelector('[data-layer="handles"]')
    expect(handles).toHaveAttribute('data-export-exclude', 'true')
    const exportWarnings = container.querySelector('svg [data-layer="export-warnings"]')
    expect(exportWarnings).not.toBeNull()
    expect(exportWarnings).toHaveAttribute('data-export-only', 'true')
    expect(exportWarnings).toHaveAttribute('display', 'none')
    expect(exportWarnings?.textContent).toContain('前胎与前叉肩部干涉')
  })

  it('commits an active drag batch if the stage unmounts mid-gesture', () => {
    const { fit } = makeFit()
    const camera = computeCamera(fit, null, DEFAULT_VIEWBOX)
    const { container, unmount } = render(<FittingStage fit={fit} ghostFit={null} />)
    const svg = container.querySelector('svg[viewBox="0 0 1160 820"]')
    expect(svg).not.toBeNull()
    if (!svg) return
    mockRect(svg)

    const targetModelPoint = { x: 0, y: -200 }
    const targetScreen = projectPoint(camera, targetModelPoint)
    const handle = svg.querySelector('[data-handle="pedal"]')
    expect(handle).not.toBeNull()
    if (!handle) return
    const startScreen = projectPoint(camera, fit.frame.pedal)

    fireEvent.pointerDown(handle, {
      pointerId: 2,
      pointerType: 'mouse',
      button: 0,
      clientX: startScreen.x,
      clientY: startScreen.y,
    })
    fireEvent.pointerMove(svg, {
      pointerId: 2,
      pointerType: 'mouse',
      clientX: targetScreen.x,
      clientY: targetScreen.y,
    })
    expect(useFittingStore.getState().configuration.drivetrain.crankAngle).toBe(270)
    expect(useFittingStore.getState().batchStart).not.toBeNull()

    unmount()
    const state = useFittingStore.getState()
    expect(state.batchStart).toBeNull()
    expect(state.history.past).toHaveLength(1)
    expect(state.configuration.drivetrain.crankAngle).toBe(270)
  })
})
