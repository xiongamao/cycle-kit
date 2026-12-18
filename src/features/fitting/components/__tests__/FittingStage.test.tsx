import { act, fireEvent, render, screen } from '@testing-library/react'
import { useMemo } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_VIEWBOX,
  calculateFit,
  cloneConfiguration,
  computeCamera,
  createPresetConfiguration,
  neckEndPoint,
  projectPoint,
  withParameter,
} from '@/features/fitting/domain'
import type { BikeConfiguration } from '@/features/fitting/domain'
import i18n from '@/i18n'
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
    expect(live.start.y).toBeCloseTo(623.8, 0)
    expect(live.end.x).toBeCloseTo(345.1, 0)
    expect(live.end.y).toBeCloseTo(590.2, 0)

    expectClosePoint(live.start, ghost.start)
    expectClosePoint(live.end, ghost.end)
  })

  it('anchors the live top tube and down tube on the steering centerline like the ghost layer', () => {
    const { fit } = makeFit()
    const camera = computeCamera(fit, fit, DEFAULT_VIEWBOX)
    const { container } = render(<FittingStage fit={fit} ghostFit={fit} />)
    const svg = container.querySelector('svg[viewBox="0 0 1160 820"]')
    expect(svg).not.toBeNull()
    if (!svg) return

    const topTube = tubeEndpoints(svg, 'top-tube')
    const downTube = tubeEndpoints(svg, 'down-tube')
    const ghostTopTube = lineEndpoints(svg, 'ghost-top-tube')
    const ghostDownTube = lineEndpoints(svg, 'ghost-down-tube')

    const seatTop = projectPoint(camera, fit.frame.seatTop)
    const headTop = projectPoint(camera, fit.frame.T)
    const bb = projectPoint(camera, fit.frame.B)
    const headBottom = projectPoint(camera, fit.frame.HB)

    expectClosePoint(topTube.start, seatTop)
    expectClosePoint(topTube.end, headTop)
    expectClosePoint(downTube.start, bb)
    expectClosePoint(downTube.end, headBottom)

    expectClosePoint(topTube.start, ghostTopTube.start)
    expectClosePoint(topTube.end, ghostTopTube.end)
    expectClosePoint(downTube.start, ghostDownTube.start)
    expectClosePoint(downTube.end, ghostDownTube.end)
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
    expect(svg.textContent).toMatch(/膝 \d+°/)
    expect(svg.textContent).toContain('躯干 · 拖动')

    fireEvent.click(screen.getByRole('button', { name: '骑手' }))
    expect(useFittingStore.getState().layers.showRider).toBe(false)
    expect(svg.querySelector('[data-handle="torso"]')).toBeNull()
    expect(svg.querySelector('[data-part="rider-neck"]')).toBeNull()
    expect(svg.textContent).not.toMatch(/躯干 \d+°/)
    expect(svg.textContent).not.toMatch(/膝 \d+°/)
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

  it('shows the implied A2C readout and crown/down-tube interference warnings', () => {
    const { fit } = makeFit()
    const { container, rerender } = render(<FittingStage fit={fit} ghostFit={null} />)
    const a2c = container.querySelector('[data-part="a2c"]')
    expect(a2c).not.toBeNull()
    expect(a2c?.textContent).toContain('推算前叉肩高')
    expect(a2c?.textContent).toContain('370.9')
    expect(container.querySelector('[data-warning]')).toBeNull()

    const crownFit = calculateFit(withParameter(cloneConfiguration(), 'frame.htLen', 152))
    expect(crownFit.rider.armOK).toBe(true)
    expect(crownFit.rider.legOK).toBe(true)
    rerender(<FittingStage fit={crownFit} ghostFit={null} />)
    expect(container.querySelector('[data-warning="crown"]')?.textContent).toContain(
      '前胎与前叉肩部干涉',
    )
    expect(container.querySelector('[data-warning="down-tube"]')?.textContent).toContain(
      '前胎与下管干涉',
    )
    expect(container.querySelector('[data-warning="arm"]')).toBeNull()
    expect(container.querySelector('[data-warning="leg"]')).toBeNull()
    expect(container.querySelector('[data-part="a2c"] dd')?.className).toContain('text-[#ff8d8d]')
  })

  it('surfaces separate down-tube, rear seat-tube and rear-triangle warnings', () => {
    const downTubeConfig = cloneConfiguration()
    downTubeConfig.frame.stack = 510
    downTubeConfig.frame.reach = 350
    downTubeConfig.frame.hta = 76
    downTubeConfig.frame.bbDrop = 60
    downTubeConfig.frame.htLen = 100
    downTubeConfig.frame.forkRake = 40
    const { container, rerender } = render(
      <FittingStage fit={calculateFit(downTubeConfig)} ghostFit={null} />,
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
      config.frame.reach = 430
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
    expect(screen.getByText('手臂够不到车把')).toBeInTheDocument()
    expect(screen.getByText('腿够不到踏板')).toBeInTheDocument()
    expect(container.querySelector('[data-warning="arm"]')).not.toBeNull()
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
    expect(screen.getByText('手臂够不到车把')).toBeInTheDocument()
    expect(screen.getByText('腿够不到踏板')).toBeInTheDocument()
  })

  it('renders warnings and the live drag readout as responsive HTML overlays outside the SVG', () => {
    const { fit } = makeFit((config) => {
      config.frame.reach = 430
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

    const armWarning = container.querySelector('[data-warning="arm"]')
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
    expect(svg?.textContent).toMatch(/膝 \d+°/)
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

    fireEvent.pointerDown(handle, {
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
      clientX: 500,
      clientY: 500,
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

    fireEvent.pointerDown(handle, {
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
      clientX: 500,
      clientY: 500,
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

    fireEvent.pointerDown(handle, {
      pointerId: 2,
      pointerType: 'mouse',
      button: 0,
      clientX: 500,
      clientY: 500,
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
