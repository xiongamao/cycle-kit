import { describe, expect, it } from 'vitest'
import {
  DEFAULT_VIEWBOX,
  calculateFit,
  cloneConfiguration,
  computeCamera,
  projectPoint,
} from '@/features/fitting/domain'
import type { Camera } from '@/features/fitting/domain'
import {
  PHYSICAL_DIMS,
  dropBarPaths,
  externalChainTangents,
  saddlePaths,
  tubeGeometry,
  wheelSpec,
} from '../stageGeometry'

function parsePointPairs(value: string): [number, number][] {
  return value.split(' ').map((pair) => {
    const [x, y] = pair.split(',').map(Number)
    return [x, y]
  })
}

function parseNumbers(value: string): number[] {
  return (value.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number)
}

describe('stageGeometry physical scaling', () => {
  it('keeps the tire outer edge exactly at outerR and rim/spoke radii consistent', () => {
    for (const scale of [0.48, 0.3, 0.18, 0.1]) {
      const camera: Camera = { scale, originX: 12, originY: 340 }
      const spec = wheelSpec(340, camera)
      expect(spec.outerR).toBeCloseTo(340 * scale, 10)
      expect(spec.tireStroke).toBeCloseTo(PHYSICAL_DIMS.tireDepthMm * scale, 10)
      expect(spec.tireCenterR + spec.tireStroke / 2).toBeCloseTo(spec.outerR, 10)
      expect(spec.rimStroke).toBeCloseTo(PHYSICAL_DIMS.rimDepthMm * scale, 10)
      expect(spec.rimCenterR + spec.rimStroke / 2).toBeCloseTo(
        spec.outerR - spec.tireStroke,
        10,
      )
      expect(spec.rimInnerR).toBeCloseTo(spec.outerR - spec.tireStroke - spec.rimStroke, 10)
      expect(spec.hubR).toBeCloseTo(PHYSICAL_DIMS.hubRadiusMm * scale, 10)
      expect(spec.axleR).toBeCloseTo(PHYSICAL_DIMS.axleRadiusMm * scale, 10)
    }
  })

  it('treats tube widths as physical millimetres at every zoom and handles zero length', () => {
    const a = { x: 0, y: 0 }
    const b = { x: 400, y: 100 }
    for (const scale of [0.48, 0.24, 0.1]) {
      const camera: Camera = { scale, originX: 100, originY: 700 }
      const geometry = tubeGeometry(a, b, 24, 18, camera)
      expect((geometry.startRadius * 2) / scale).toBeCloseTo(24, 10)
      expect((geometry.endRadius * 2) / scale).toBeCloseTo(18, 10)
      const pairs = parsePointPairs(geometry.points)
      expect(pairs).toHaveLength(4)
      const startWidth = Math.hypot(pairs[0][0] - pairs[3][0], pairs[0][1] - pairs[3][1])
      const endWidth = Math.hypot(pairs[1][0] - pairs[2][0], pairs[1][1] - pairs[2][1])
      expect(startWidth / scale).toBeCloseTo(24, 1)
      expect(endWidth / scale).toBeCloseTo(18, 1)
    }

    const camera: Camera = { scale: 0.48, originX: 0, originY: 0 }
    const degenerate = tubeGeometry({ x: 100, y: 200 }, { x: 100, y: 200 }, 16, 16, camera)
    expect(degenerate.points).not.toMatch(/NaN|Infinity/)
    for (const value of [...parseNumbers(degenerate.points), degenerate.startRadius]) {
      expect(Number.isFinite(value)).toBe(true)
    }
    // Deterministic downward normal (0, -1): width offsets are vertical only.
    const pairs = parsePointPairs(degenerate.points)
    expect(pairs[0][0]).toBeCloseTo(pairs[3][0], 3)
    expect(degenerate.points).toBe(
      tubeGeometry({ x: 100, y: 200 }, { x: 100, y: 200 }, 16, 16, camera).points,
    )
  })

  it('solves exact external chain tangents to both pitch circles', () => {
    const fit = calculateFit(cloneConfiguration())
    const tangents = externalChainTangents(
      fit.frame.rear,
      PHYSICAL_DIMS.cassetteRadiusMm,
      fit.frame.B,
      PHYSICAL_DIMS.chainringRadiusMm,
    )
    for (const segment of [tangents.upper, tangents.lower]) {
      const rearRadius = Math.hypot(
        segment.a.x - fit.frame.rear.x,
        segment.a.y - fit.frame.rear.y,
      )
      const bbRadius = Math.hypot(segment.b.x - fit.frame.B.x, segment.b.y - fit.frame.B.y)
      expect(rearRadius).toBeCloseTo(PHYSICAL_DIMS.cassetteRadiusMm, 10)
      expect(bbRadius).toBeCloseTo(PHYSICAL_DIMS.chainringRadiusMm, 10)

      const dx = segment.b.x - segment.a.x
      const dy = segment.b.y - segment.a.y
      const length = Math.hypot(dx, dy)
      const radiusX = segment.a.x - fit.frame.rear.x
      const radiusY = segment.a.y - fit.frame.rear.y
      expect((dx * radiusX + dy * radiusY) / (length * rearRadius)).toBeCloseTo(0, 10)
    }
    expect(tangents.upper.a.y).toBeGreaterThan(tangents.lower.a.y)
    expect(tangents.upper.b.y).toBeGreaterThan(tangents.lower.b.y)
  })

  it('builds finite shared drop-bar and saddle paths that scale physically', () => {
    const fit = calculateFit(cloneConfiguration())
    const camera = computeCamera(fit, null, DEFAULT_VIEWBOX)
    const dropBar = dropBarPaths(fit.frame.bar, fit.frame.hoods, fit.frame.drops, camera)
    expect(dropBar.combinedPath).not.toMatch(/NaN|Infinity/)
    expect(dropBar.combinedPath).toContain(dropBar.dropPath.slice(dropBar.dropPath.indexOf('C')))

    const saddle = saddlePaths(fit.frame.saddle, camera)
    expect(saddle.outlinePath).not.toMatch(/NaN|Infinity/)
    expect(saddle.highlightPath).not.toMatch(/NaN|Infinity/)
    for (const point of [saddle.railStart, saddle.railEnd]) {
      expect(Number.isFinite(point.x)).toBe(true)
      expect(Number.isFinite(point.y)).toBe(true)
    }

    const halfCamera: Camera = { ...camera, scale: camera.scale / 2 }
    const halfSaddle = saddlePaths(fit.frame.saddle, halfCamera)
    const spanX = (path: string) => {
      const numbers = parseNumbers(path)
      const xs = numbers.filter((_, index) => index % 2 === 0)
      return Math.max(...xs) - Math.min(...xs)
    }
    const spanY = (path: string) => {
      const numbers = parseNumbers(path)
      const ys = numbers.filter((_, index) => index % 2 === 1)
      return Math.max(...ys) - Math.min(...ys)
    }
    expect(spanX(saddle.outlinePath) / camera.scale).toBeCloseTo(
      spanX(halfSaddle.outlinePath) / halfCamera.scale,
      0,
    )
    expect(spanY(saddle.outlinePath) / camera.scale).toBeCloseTo(
      spanY(halfSaddle.outlinePath) / halfCamera.scale,
      0,
    )
    // Physical saddle extents: tail -92 mm, nose +34 mm around the anchor.
    const saddleAnchor = projectPoint(camera, fit.frame.saddle)
    const outlineNumbers = parseNumbers(saddle.outlinePath)
    const outlineXs = outlineNumbers.filter((_, index) => index % 2 === 0)
    expect(Math.min(...outlineXs) - saddleAnchor.x).toBeCloseTo(-92 * camera.scale, 0)
    expect(Math.max(...outlineXs) - saddleAnchor.x).toBeCloseTo(34 * camera.scale, 0)
  })
})
