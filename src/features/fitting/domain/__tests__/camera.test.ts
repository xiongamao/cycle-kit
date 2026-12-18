import { describe, expect, it } from 'vitest'
import {
  DEFAULT_VIEWBOX,
  LEGACY_DEFAULT_FRAME,
  calculateFit,
  cloneConfiguration,
  computeCamera,
  legacyFrameToMechanical,
  pointerToModel,
  projectPoint,
  projectX,
  projectY,
} from '@/features/fitting/domain'
import type { ViewBox } from '@/features/fitting/domain'

const closeTo = (actual: number, expected: number, epsilon = 1e-8) => {
  expect(Math.abs(actual - expected)).toBeLessThan(epsilon)
}

describe('fitting camera', () => {
  it('near-upright rider head stays inside the scene', () => {
    const configuration = cloneConfiguration()
    configuration.rider.torsoAng = 70
    const fit = calculateFit(configuration)
    const camera = computeCamera(fit)
    const screenY = projectY(camera, fit.rider.head.y)
    expect(screenY).toBeGreaterThanOrEqual(24)
    expect(screenY).toBeLessThanOrEqual(796)
  })

  it('tallest allowed rider and saddle still fit the scene', () => {
    const configuration = cloneConfiguration()
    configuration.frame.seatTube = 650
    configuration.frame.sta = 78
    configuration.saddle.saddleLen = 320
    configuration.rider.torso = 640
    configuration.rider.torsoAng = 70
    const fit = calculateFit(configuration)
    const camera = computeCamera(fit)
    const screenY = projectY(camera, fit.rider.head.y)
    expect(screenY).toBeGreaterThanOrEqual(24)
    expect(screenY).toBeLessThanOrEqual(796)
  })

  it('pointerToModel round-trips a projected point with the same camera', () => {
    const configuration = cloneConfiguration()
    configuration.rider.torsoAng = 70
    const fit = calculateFit(configuration)
    const camera = computeCamera(fit)
    const rect = { left: 20, top: 30, width: 580, height: 410 }
    const head = projectPoint(camera, fit.rider.head)
    const point = pointerToModel(camera, rect, {
      clientX: rect.left + head.x / 2,
      clientY: rect.top + head.y / 2,
    })
    closeTo(point.x, fit.rider.head.x)
    closeTo(point.y, fit.rider.head.y)
  })

  it('pointerToModel respects an explicit viewBox', () => {
    const viewBox: ViewBox = { width: 580, height: 410 }
    const fit = calculateFit(cloneConfiguration())
    const camera = computeCamera(fit, null, viewBox)
    const rect = { left: 0, top: 0, width: 580, height: 410 }
    const shoulder = projectPoint(camera, fit.rider.shoulder)
    const point = pointerToModel(
      camera,
      rect,
      { clientX: shoulder.x, clientY: shoulder.y },
      viewBox,
    )
    closeTo(point.x, fit.rider.shoulder.x)
    closeTo(point.y, fit.rider.shoulder.y)
  })

  it('keeps every visible bike and rider extent inside the viewBox for extreme configurations', () => {
    const cases: { name: string; mutate: (configuration: ReturnType<typeof cloneConfiguration>) => void }[] = [
      {
        name: 'upright rider',
        mutate: (configuration) => {
          configuration.rider.torsoAng = 70
        },
      },
      {
        name: 'tall baseline',
        mutate: (configuration) => {
          configuration.frame.seatTube = 650
          configuration.frame.sta = 78
          configuration.saddle.saddleLen = 320
          configuration.rider.torso = 640
          configuration.rider.torsoAng = 70
        },
      },
      {
        name: 'extreme cockpit',
        mutate: (configuration) => {
          configuration.frame = legacyFrameToMechanical({
            ...LEGACY_DEFAULT_FRAME,
            reach: 430,
            stack: 620,
            hta: 76,
          })
          configuration.cockpit.spacers = 80
          configuration.cockpit.stemLen = 150
          configuration.cockpit.stemAng = 25
          configuration.cockpit.barReach = 100
          configuration.cockpit.barDrop = 150
          configuration.rider.torsoAng = 70
        },
      },
      {
        name: 'long saddle',
        mutate: (configuration) => {
          configuration.frame.sta = 78
          configuration.saddle.saddleLen = 320
          configuration.saddle.setback = -40
        },
      },
    ]

    for (const { name, mutate } of cases) {
      const configuration = cloneConfiguration()
      mutate(configuration)
      const fit = calculateFit(configuration)
      const camera = computeCamera(fit)
      const g = fit.frame
      const r = fit.rider
      const viewBox = DEFAULT_VIEWBOX
      const check = (x: number, y: number, label: string) => {
        expect(x, `${name} ${label}.x`).toBeGreaterThanOrEqual(0)
        expect(x, `${name} ${label}.x`).toBeLessThanOrEqual(viewBox.width)
        expect(y, `${name} ${label}.y`).toBeGreaterThanOrEqual(0)
        expect(y, `${name} ${label}.y`).toBeLessThanOrEqual(viewBox.height)
      }
      const checkModel = (x: number, y: number, label: string) =>
        check(projectX(camera, x), projectY(camera, y), label)

      // Wheels and ground.
      checkModel(g.rear.x - g.R, g.rear.y, `${name} rear-left`)
      checkModel(g.rear.x + g.R, g.rear.y, `${name} rear-right`)
      checkModel(g.front.x - g.R, g.front.y, `${name} front-left`)
      checkModel(g.front.x + g.R, g.front.y, `${name} front-right`)
      checkModel(g.rear.x, g.rear.y + g.R, `${name} rear-top`)
      checkModel(g.front.x, g.front.y + g.R, `${name} front-top`)
      checkModel(g.rear.x, g.groundY, `${name} ground-rear`)
      checkModel(g.front.x, g.groundY, `${name} ground-front`)

      for (const [label, point] of Object.entries({
        B: g.B,
        T: g.T,
        HB: g.HB,
        steerTop: g.steerTop,
        bar: g.bar,
        hoods: g.hoods,
        drops: g.drops,
        saddleTail: { x: g.saddle.x - 92, y: g.saddle.y },
        saddleNose: { x: g.saddle.x + 34, y: g.saddle.y },
        pedal: g.pedal,
        head: r.head,
        hip: r.hip,
        shoulder: r.shoulder,
        elbow: r.elbow,
        hand: r.hand,
        knee: r.knee,
        foot: r.foot,
        footTarget: r.footTarget,
      })) {
        checkModel(point.x, point.y, label)
      }
      checkModel(r.head.x, r.head.y + 35, `${name} head-top`)
      checkModel(r.head.x, r.head.y - 35, `${name} head-bottom`)
    }
  })

  it('includeRider false excludes rider extents while includeRider true expands for them', () => {
    const baseFit = calculateFit(cloneConfiguration())
    const uprightConfiguration = cloneConfiguration()
    uprightConfiguration.rider.torso = 640
    uprightConfiguration.rider.torsoAng = 70
    const uprightFit = calculateFit(uprightConfiguration)

    const bikeOnlyCamera = computeCamera(baseFit, null, DEFAULT_VIEWBOX, {
      includeRider: false,
    })
    const uprightBikeOnlyCamera = computeCamera(uprightFit, null, DEFAULT_VIEWBOX, {
      includeRider: false,
    })
    expect(uprightBikeOnlyCamera).toEqual(bikeOnlyCamera)

    const withRiderCamera = computeCamera(uprightFit, null, DEFAULT_VIEWBOX, {
      includeRider: true,
    })
    expect(withRiderCamera).not.toEqual(bikeOnlyCamera)
    const head = projectPoint(bikeOnlyCamera, uprightFit.rider.head)
    expect(head.y < 0 || head.y > DEFAULT_VIEWBOX.height || head.x < 0 || head.x > DEFAULT_VIEWBOX.width).toBe(
      true,
    )

    const ghostBikeOnly = computeCamera(baseFit, uprightFit, DEFAULT_VIEWBOX, {
      includeRider: false,
    })
    expect(ghostBikeOnly).toEqual(bikeOnlyCamera)
  })

  it('computeCamera expands bounds to include a ghost fit', () => {    const tallConfiguration = cloneConfiguration()
    tallConfiguration.frame.seatTube = 650
    tallConfiguration.frame.sta = 78
    tallConfiguration.saddle.saddleLen = 320
    tallConfiguration.rider.torso = 640
    tallConfiguration.rider.torsoAng = 70

    const baseFit = calculateFit(cloneConfiguration())
    const ghostFit = calculateFit(tallConfiguration)
    const single = computeCamera(baseFit)
    const combined = computeCamera(baseFit, ghostFit)

    expect(combined.scale).toBeLessThan(single.scale)
    expect(projectY(single, ghostFit.rider.head.y)).toBeLessThan(24)

    for (const fit of [baseFit, ghostFit]) {
      const headY = projectY(combined, fit.rider.head.y)
      expect(headY).toBeGreaterThanOrEqual(24)
      expect(headY).toBeLessThanOrEqual(796)
    }

    expect(computeCamera(baseFit, null)).toEqual(single)
  })

  it('projectX, projectY and projectPoint share one projection', () => {
    const fit = calculateFit(cloneConfiguration())
    const camera = computeCamera(fit)
    const point = fit.frame.front
    expect(DEFAULT_VIEWBOX).toEqual({ width: 1160, height: 820 })
    expect(projectPoint(camera, point)).toEqual({
      x: projectX(camera, point.x),
      y: projectY(camera, point.y),
    })
  })

  it('computeCamera keeps a strictly positive scale for miniature viewBoxes', () => {
    const fit = calculateFit(cloneConfiguration())
    const viewBoxes: ViewBox[] = [
      { width: 320, height: 180 },
      { width: 120, height: 90 },
      { width: 40, height: 24 },
      { width: 0, height: 0 },
    ]
    for (const viewBox of viewBoxes) {
      const camera = computeCamera(fit, null, viewBox)
      expect(camera.scale).toBeGreaterThanOrEqual(1e-4)
      expect(Number.isFinite(camera.scale)).toBe(true)
      expect(Number.isFinite(camera.originX)).toBe(true)
      expect(Number.isFinite(camera.originY)).toBe(true)
      expect(Number.isFinite(projectX(camera, fit.frame.front.x))).toBe(true)
      expect(Number.isFinite(projectY(camera, fit.rider.head.y))).toBe(true)
    }
  })

  it('pointerToModel returns the origin for a collapsed element rect', () => {
    const fit = calculateFit(cloneConfiguration())
    const camera = computeCamera(fit)
    const collapsedRects = [
      { left: 10, top: 20, width: 0, height: 200 },
      { left: 10, top: 20, width: 200, height: 0 },
      { left: 0, top: 0, width: -10, height: -20 },
    ]
    for (const rect of collapsedRects) {
      expect(pointerToModel(camera, rect, { clientX: 50, clientY: 60 })).toEqual({ x: 0, y: 0 })
    }
  })

  it('pointerToModel accounts for xMidYMid meet letterboxing', () => {
    const fit = calculateFit(cloneConfiguration())
    const camera = computeCamera(fit)
    const viewBox = DEFAULT_VIEWBOX
    // Square element: the 1160×820 viewBox is width-limited and letterboxed vertically.
    const rect = { left: 40, top: 25, width: 800, height: 800 }
    const fitScale = Math.min(rect.width / viewBox.width, rect.height / viewBox.height)
    const offsetX = (rect.width - viewBox.width * fitScale) / 2
    const offsetY = (rect.height - viewBox.height * fitScale) / 2
    expect(offsetX).toBe(0)
    expect(offsetY).toBeGreaterThan(0)

    const target = fit.rider.head
    const screen = projectPoint(camera, target)
    const point = pointerToModel(camera, rect, {
      clientX: rect.left + offsetX + screen.x * fitScale,
      clientY: rect.top + offsetY + screen.y * fitScale,
    })
    closeTo(point.x, target.x)
    closeTo(point.y, target.y)

    // The visual centre of the letterboxed scene maps to the viewBox centre.
    const center = pointerToModel(camera, rect, {
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height / 2,
    })
    closeTo(center.x, (viewBox.width / 2 - camera.originX) / camera.scale)
    closeTo(center.y, (camera.originY - viewBox.height / 2) / camera.scale)
  })
})
