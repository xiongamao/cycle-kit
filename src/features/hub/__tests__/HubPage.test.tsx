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
import { MiniGearingPreview } from '@/features/hub/components/MiniGearingPreview'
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

  it('renders the hero, both live tool cards and the two remaining planned tool cards', async () => {
    renderHub()

    expect(
      await screen.findByRole('heading', { level: 1, name: /把每一个毫米.*变成看得见的姿态/ }),
    ).toBeInTheDocument()
    expect(screen.getByText('CYCLE KIT / PRECISION CYCLING TOOLBOX')).toBeInTheDocument()
    expect(screen.getByText('本地运算 · 零后端')).toBeInTheDocument()

    expect(screen.getByRole('heading', { level: 2, name: 'Fitting Studio' })).toBeInTheDocument()
    const fittingCta = screen.getByRole('link', { name: '进入工作台' })
    expect(fittingCta.getAttribute('href')).toMatch(/(#\/|\/)fitting$/)
    expect(screen.getByText('STACK 521.8 · REACH 390.3')).toBeInTheDocument()

    expect(screen.getByRole('heading', { level: 2, name: '齿比与速度' })).toBeInTheDocument()
    const gearingCta = screen.getByRole('link', { name: '打开齿比工具' })
    expect(gearingCta.getAttribute('href')).toMatch(/(#\/|\/)gearing$/)
    const gearingCard = gearingCta.closest('article')
    expect(gearingCard).not.toBeNull()
    if (gearingCard) {
      expect(
        within(gearingCard).getByText(
          i18n.t('featuredGearing.subtitle', { ns: 'hub' }),
        ),
      ).toBeInTheDocument()
      expect(within(gearingCard).getByText('齿比范围')).toBeInTheDocument()
      expect(within(gearingCard).getByText('自定义飞轮')).toBeInTheDocument()
      expect(within(gearingCard).getByText('速度谱与曲线')).toBeInTheDocument()
      expect(within(gearingCard).getByText('基准对比')).toBeInTheDocument()
      expect(within(gearingCard).getByText('LIVE MODEL')).toBeInTheDocument()
    }
    expect(screen.getByText('455% 范围 · 11.5–52.3 km/h')).toBeInTheDocument()
    expect(screen.getAllByText('LIVE MODEL').length).toBeGreaterThanOrEqual(2)

    const plannedTools = TOOL_REGISTRY.filter((tool) => tool.status === 'planned')
    expect(plannedTools.map((tool) => tool.id)).toEqual(['compare', 'tire-pressure'])
    expect(plannedTools).toHaveLength(2)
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
    expect(
      screen.queryByRole('heading', { level: 3, name: '齿比与速度' }),
    ).not.toBeInTheDocument()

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

  it('uses responsive short mobile nav labels for the three header pills', async () => {
    renderHub()
    await screen.findByRole('heading', { level: 1, name: /把每一个毫米/ })

    const nav = screen.getByRole('navigation', {
      name: i18n.t('nav.ariaLabel', { ns: 'common' }),
    })
    const links = within(nav).getAllByRole('link')
    expect(links).toHaveLength(3)
    expect(links[0]).toHaveTextContent(i18n.t('nav.hub', { ns: 'common' }))
    const gearingLink = within(nav).getByRole('link', {
      name: i18n.t('tools.gearing.title', { ns: 'common' }),
    })
    const gearingSpans = [...gearingLink.querySelectorAll('span')]
    expect(gearingSpans.map((span) => span.textContent)).toEqual([
      i18n.t('tools.gearing.shortTitle', { ns: 'common' }),
      i18n.t('tools.gearing.title', { ns: 'common' }),
    ])
    expect(gearingSpans[0].className).toContain('md:hidden')
    expect(gearingSpans[1].className).toContain('hidden md:inline')

    const home = screen.getByRole('link', {
      name: i18n.t('brand.homeLabel', { ns: 'common' }),
    })
    expect(home.querySelector('[class*="min-[640px]:flex"]')).not.toBeNull()
  })

  it('renders MiniGearingPreview as a decorative SVG with finite coordinates, spectrum colors and unique useId defs', () => {
    const { container } = render(
      <>
        <MiniGearingPreview />
        <MiniGearingPreview />
      </>,
    )
    const roots = [...container.querySelectorAll('[data-part="mini-gearing-preview"]')]
    expect(roots).toHaveLength(2)
    for (const root of roots) {
      expect(root).toHaveAttribute('aria-hidden', 'true')
      expect(within(root as HTMLElement).getByText('LIVE MODEL')).toBeInTheDocument()
      expect(
        within(root as HTMLElement).getByText('455% 范围 · 11.5–52.3 km/h'),
      ).toBeInTheDocument()
    }

    const svgs = [...container.querySelectorAll('svg')]
    expect(svgs).toHaveLength(2)
    const haloIds: string[] = []
    const gridIds: string[] = []
    for (const svg of svgs) {
      expect(svg).toHaveAttribute('viewBox', '0 0 560 360')
      expect(svg.querySelector('pattern')).toHaveAttribute('width', '36')
      expect(svg.querySelector('pattern')).toHaveAttribute('height', '36')
      const defIds = [...svg.querySelectorAll('defs [id]')].map((node) => node.id)
      expect(defIds.length).toBe(2)
      for (const id of defIds) expect(id.startsWith('hub-gearing-preview-')).toBe(true)
      haloIds.push(svg.querySelector('radialGradient')?.id ?? '')
      gridIds.push(svg.querySelector('pattern')?.id ?? '')

      const shapes = svg.querySelectorAll('line, circle, rect, polygon')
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
        'width',
        'height',
      ]
      for (const shape of shapes) {
        for (const attribute of numericAttributes) {
          if (!shape.hasAttribute(attribute)) continue
          const raw = shape.getAttribute(attribute)
          expect(Number.isFinite(Number(raw)), `${shape.tagName} ${attribute}=${raw}`).toBe(true)
        }
      }
      expect(svg.querySelectorAll('[stroke="#338ced"]').length).toBeGreaterThanOrEqual(10)
      expect(svg.querySelectorAll('[stroke="#e76624"]').length).toBeGreaterThanOrEqual(10)
      expect(svg.querySelectorAll('[fill="#c9f56a"]').length).toBeGreaterThanOrEqual(20)
    }
    expect(new Set(haloIds).size).toBe(2)
    expect(new Set(gridIds).size).toBe(2)
    expect(haloIds.every(Boolean)).toBe(true)
    expect(gridIds.every(Boolean)).toBe(true)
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

  it('updates document.title when navigating from Hub to Gear Ratio & Speed', async () => {
    renderHub()
    expect(
      await screen.findByRole('heading', { level: 1, name: /把每一个毫米/ }),
    ).toBeInTheDocument()
    expect(document.title).toBe('Cycle Kit — 精密骑行工具箱')

    fireEvent.click(screen.getByRole('link', { name: '打开齿比工具' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: /把每一档齿比/ }),
    ).toBeInTheDocument()
    expect(document.title).toBe('Cycle Kit — 齿比与速度')
  })

  it('switches hub copy and document title cleanly between zh-CN and en', async () => {
    renderHub()

    expect(
      await screen.findByRole('heading', { level: 1, name: /把每一个毫米/ }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '进入工作台' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '打开齿比工具' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: '齿比与速度' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 3, name: '齿比与速度' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: '车架几何对比' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: '胎压计算器' })).toBeInTheDocument()
    expect(screen.getByText('455% 范围 · 11.5–52.3 km/h')).toBeInTheDocument()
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
    expect(screen.getByRole('link', { name: 'Open gearing tool' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Gear Ratio & Speed' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Frame Geometry Compare' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Tire Pressure Calculator' })).toBeInTheDocument()
    expect(screen.getByText('455% RANGE · 11.5–52.3 KM/H')).toBeInTheDocument()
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
