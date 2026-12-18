import { RouterProvider, createMemoryHistory, createRouter } from '@tanstack/react-router'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  calculateFit,
  computeCamera,
  createPresetConfiguration,
  neckEndPoint,
  projectPoint,
} from '@/features/fitting/domain'
import {
  PHYSICAL_DIMS,
  dropBarPaths,
  saddlePaths,
  wheelSpec,
} from '@/features/fitting/components/stage/stageGeometry'
import { MiniBikePreview } from '@/features/hub/components/MiniBikePreview'
import i18n from '@/i18n'
import { routeTree } from '@/routeTree.gen'
import { TOOL_REGISTRY } from '@/tools/registry'

function renderHub() {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  return render(<RouterProvider router={router} />)
}

describe('HubPage', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('zh-CN')
  })

  afterEach(async () => {
    await i18n.changeLanguage('zh-CN')
  })

  it('renders the hero, featured Fitting Studio card and all planned tool cards', async () => {
    renderHub()

    expect(
      await screen.findByRole('heading', { level: 1, name: /把每一个毫米.*变成看得见的姿态/ }),
    ).toBeInTheDocument()
    expect(screen.getByText('CYCLE KIT / PRECISION CYCLING TOOLBOX')).toBeInTheDocument()
    expect(screen.getByText('本地运算 · 零后端')).toBeInTheDocument()

    expect(screen.getByRole('heading', { level: 2, name: 'Fitting Studio' })).toBeInTheDocument()
    const cta = screen.getByRole('link', { name: '进入工作台' })
    expect(cta.getAttribute('href')).toMatch(/(#\/|\/)fitting$/)
    expect(screen.getByText('LIVE MODEL')).toBeInTheDocument()
    expect(screen.getByText('STACK 521.8 · REACH 390.3')).toBeInTheDocument()

    const plannedTools = TOOL_REGISTRY.filter((tool) => tool.status === 'planned')
    expect(plannedTools).toHaveLength(3)
    for (const tool of plannedTools) {
      const title = i18n.t(`tools.${tool.id}.title`, { ns: 'hub' })
      const heading = screen.getByRole('heading', { level: 3, name: title })
      const card = heading.closest('article')
      expect(card).not.toBeNull()
      if (!card) continue
      expect(within(card).getByText('PLANNED')).toBeInTheDocument()
      expect(
        within(card).getByText(i18n.t(`tools.${tool.id}.description`, { ns: 'hub' })),
      ).toBeInTheDocument()
      expect(within(card).queryByRole('link')).toBeNull()
      expect(within(card).queryByRole('button')).toBeNull()
    }

    for (const principleTitle of [
      '毫米坐标精度',
      '共享车架预设',
      '开放 JSON 配置',
      '本地隐私计算',
    ]) {
      expect(screen.getByRole('heading', { level: 3, name: principleTitle })).toBeInTheDocument()
    }
    expect(document.title).toBe('Cycle Kit — 精密骑行工具箱')
  })

  it('renders MiniBikePreview as a decorative SVG stage with finite coordinates', () => {
    const { container } = render(<MiniBikePreview />)
    const root = container.firstElementChild
    expect(root).toHaveAttribute('aria-hidden', 'true')

    const svg = container.querySelector('svg')
    expect(svg).not.toBeNull()
    if (!svg) return

    expect(svg).toHaveAttribute('viewBox', '0 0 560 360')
    expect(svg.querySelector('pattern')).toHaveAttribute('width', '36')
    expect(svg.querySelector('pattern')).toHaveAttribute('height', '36')

    const shapes = svg.querySelectorAll('line, circle, ellipse, rect')
    expect(shapes.length).toBeGreaterThan(40)
    const numericAttributes = [
      'x',
      'y',
      'x1',
      'y1',
      'x2',
      'y2',
      'cx',
      'cy',
      'r',
      'rx',
      'ry',
      'width',
      'height',
    ]
    for (const shape of shapes) {
      for (const attribute of numericAttributes) {
        if (!shape.hasAttribute(attribute)) continue
        const raw = shape.getAttribute(attribute)
        expect(raw, `${shape.tagName} ${attribute}`).not.toBeNull()
        expect(Number.isFinite(Number(raw)), `${shape.tagName} ${attribute}=${raw}`).toBe(true)
      }
    }
    for (const path of svg.querySelectorAll('path')) {
      expect(path.getAttribute('d')).not.toMatch(/NaN|Infinity/)
    }

    expect(svg.querySelectorAll('[stroke="#338ced"]').length).toBeGreaterThanOrEqual(8)
    expect(svg.querySelectorAll('[stroke="#e76624"]').length).toBeGreaterThanOrEqual(5)
    expect(svg.querySelectorAll('[fill="#c9f56a"]').length).toBeGreaterThanOrEqual(3)

    expect(screen.getByText('LIVE MODEL')).toBeInTheDocument()
    expect(screen.getByText('STACK 521.8 · REACH 390.3')).toBeInTheDocument()
  })

  it('connects the MiniBikePreview rider neck inside the scaled head perimeter', () => {
    const { container } = render(<MiniBikePreview />)
    const svg = container.querySelector('svg')
    expect(svg).not.toBeNull()
    if (!svg) return

    const fit = calculateFit(createPresetConfiguration('madrid-510'))
    const camera = computeCamera(fit, null, { width: 560, height: 360 })
    const expectedNeck = projectPoint(camera, neckEndPoint(fit.rider.shoulder, fit.rider.head))
    const headCenter = projectPoint(camera, fit.rider.head)
    const shoulder = projectPoint(camera, fit.rider.shoulder)

    const neck = svg.querySelector('[data-part="preview-rider-neck"]')
    const head = svg.querySelector('[data-part="preview-rider-head"]')
    expect(neck).not.toBeNull()
    expect(head).not.toBeNull()
    if (!neck || !head) return

    expect(Number(neck.getAttribute('x1'))).toBeCloseTo(shoulder.x, 6)
    expect(Number(neck.getAttribute('y1'))).toBeCloseTo(shoulder.y, 6)
    expect(Number(neck.getAttribute('x2'))).toBeCloseTo(expectedNeck.x, 6)
    expect(Number(neck.getAttribute('y2'))).toBeCloseTo(expectedNeck.y, 6)
    expect(Number(head.getAttribute('cx'))).toBeCloseTo(headCenter.x, 6)
    expect(Number(head.getAttribute('cy'))).toBeCloseTo(headCenter.y, 6)

    const headRadius = Number(head.getAttribute('r'))
    const neckToHead = Math.hypot(expectedNeck.x - headCenter.x, expectedNeck.y - headCenter.y)
    expect(headRadius).toBeCloseTo(PHYSICAL_DIMS.headRadiusMm * camera.scale, 6)
    expect(neckToHead).toBeLessThan(headRadius)
  })

  it('reuses shared wheel, drop-bar and saddle geometry in MiniBikePreview', () => {
    const { container } = render(<MiniBikePreview />)
    const svg = container.querySelector('svg')
    expect(svg).not.toBeNull()
    if (!svg) return

    const fit = calculateFit(createPresetConfiguration('madrid-510'))
    const camera = computeCamera(fit, null, { width: 560, height: 360 })
    const expectedSpec = wheelSpec(fit.frame.R, camera)
    const tires = [...svg.querySelectorAll('[data-part="preview-tire"]')]
    expect(tires).toHaveLength(2)
    for (const tire of tires) {
      expect(Number(tire.getAttribute('r'))).toBeCloseTo(expectedSpec.tireCenterR, 6)
      expect(Number(tire.getAttribute('stroke-width'))).toBeCloseTo(expectedSpec.tireStroke, 6)
      expect(
        Number(tire.getAttribute('r')) + Number(tire.getAttribute('stroke-width')) / 2,
      ).toBeCloseTo(expectedSpec.outerR, 6)
    }
    const spokes = [...svg.querySelectorAll('[data-part="preview-spoke"]')]
    expect(spokes).toHaveLength(24)
    for (const spoke of spokes) {
      const x1 = Number(spoke.getAttribute('x1'))
      const y1 = Number(spoke.getAttribute('y1'))
      const x2 = Number(spoke.getAttribute('x2'))
      const y2 = Number(spoke.getAttribute('y2'))
      expect(Math.hypot(x2 - x1, y2 - y1)).toBeCloseTo(expectedSpec.rimInnerR, 6)
    }

    const dropBar = svg.querySelector('[data-part="preview-drop-bar"]')
    const expectedDropBar = dropBarPaths(
      fit.frame.bar,
      fit.frame.hoods,
      fit.frame.drops,
      camera,
    )
    expect(dropBar?.getAttribute('d')).toBe(expectedDropBar.combinedPath)

    const saddle = svg.querySelector('[data-part="preview-saddle"]')
    const expectedSaddle = saddlePaths(fit.frame.saddle, camera)
    expect(saddle?.getAttribute('d')).toBe(expectedSaddle.outlinePath)
  })

  it('renders MiniBikePreview frame tubes at exact projected mechanical junctions', () => {
    const { container } = render(<MiniBikePreview />)
    const svg = container.querySelector('svg')
    expect(svg).not.toBeNull()
    if (!svg) return

    const fit = calculateFit(createPresetConfiguration('madrid-510'))
    const camera = computeCamera(fit, null, { width: 560, height: 360 })
    const j = fit.frame.junctions
    const expectLine = (
      part: string,
      start: { x: number; y: number },
      end: { x: number; y: number },
    ) => {
      const line = svg.querySelector(`[data-part="${part}"]`)
      expect(line, part).not.toBeNull()
      if (!line) return
      const expectedStart = projectPoint(camera, start)
      const expectedEnd = projectPoint(camera, end)
      expect(Number(line.getAttribute('x1')), `${part}.x1`).toBeCloseTo(expectedStart.x, 6)
      expect(Number(line.getAttribute('y1')), `${part}.y1`).toBeCloseTo(expectedStart.y, 6)
      expect(Number(line.getAttribute('x2')), `${part}.x2`).toBeCloseTo(expectedEnd.x, 6)
      expect(Number(line.getAttribute('y2')), `${part}.y2`).toBeCloseTo(expectedEnd.y, 6)
    }

    expectLine('preview-top-tube', j.topTubeSeat, j.topTubeHead)
    expectLine('preview-down-tube', j.downTubeBB, j.downTubeHead)
    expectLine('preview-head-tube', j.T, j.HB)
    expectLine('preview-fork', j.forkCrown, j.front)
    expectLine('preview-seat-tube', j.chainStayBB, j.seatTop)
    expectLine('preview-chainstay', j.chainStayBB, j.chainStayRear)
    expectLine('preview-seatstay', j.seatStaySeat, j.rear)

    const crown = svg.querySelector('[data-part="preview-crown"]')
    const expectedCrown = projectPoint(camera, j.forkCrown)
    expect(Number(crown?.getAttribute('cx'))).toBeCloseTo(expectedCrown.x, 6)
    expect(Number(crown?.getAttribute('cy'))).toBeCloseTo(expectedCrown.y, 6)
  })

  it('prefixes SVG defs ids per mounted preview to avoid collisions', () => {
    const { container } = render(
      <>
        <MiniBikePreview />
        <MiniBikePreview />
      </>,
    )
    const svgs = [...container.querySelectorAll('svg')]
    expect(svgs).toHaveLength(2)
    const haloIds = svgs.map((svg) => svg.querySelector('radialGradient')?.id)
    const gridIds = svgs.map((svg) => svg.querySelector('pattern')?.id)
    expect(haloIds.every(Boolean)).toBe(true)
    expect(gridIds.every(Boolean)).toBe(true)
    expect(new Set(haloIds).size).toBe(2)
    expect(new Set(gridIds).size).toBe(2)

    svgs.forEach((svg, index) => {
      const fills = [...svg.querySelectorAll('[fill^="url(#"]')].map((node) =>
        node.getAttribute('fill'),
      )
      expect(fills).toEqual([`url(#${haloIds[index]})`, `url(#${gridIds[index]})`])
    })
  })

  it('updates document.title when navigating from Hub to Fitting Studio', async () => {
    renderHub()
    expect(
      await screen.findByRole('heading', { level: 1, name: /把每一个毫米/ }),
    ).toBeInTheDocument()
    expect(document.title).toBe('Cycle Kit — 精密骑行工具箱')

    fireEvent.click(screen.getByRole('link', { name: '进入工作台' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: /找到你的骑行姿态/ }),
    ).toBeInTheDocument()
    expect(document.title).toBe('Cycle Kit — Fitting Studio')
  })

  it('switches hub copy and document title cleanly between zh-CN and en', async () => {
    renderHub()

    expect(
      await screen.findByRole('heading', { level: 1, name: /把每一个毫米/ }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '进入工作台' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: '车架几何对比' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: '齿比与速度' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: '胎压计算器' })).toBeInTheDocument()
    expect(document.title).toBe('Cycle Kit — 精密骑行工具箱')

    await act(async () => {
      await i18n.changeLanguage('en')
    })

    const heading = await screen.findByRole('heading', {
      level: 1,
      name: /Turn every millimetre into/,
    })
    expect(heading).toHaveTextContent(/Turn every millimetre into\s+a position you can see\./)
    expect(screen.getByRole('link', { name: 'Open Studio' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Frame Geometry Compare' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Gear Ratio & Speed' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Tire Pressure Calculator' })).toBeInTheDocument()
    for (const principleTitle of [
      'Millimetre precision',
      'Shared frame presets',
      'Open JSON format',
      'Local by default',
    ]) {
      expect(screen.getByRole('heading', { level: 3, name: principleTitle })).toBeInTheDocument()
    }
    expect(document.title).toBe('Cycle Kit — Precision Cycling Toolbox')
  })
})
