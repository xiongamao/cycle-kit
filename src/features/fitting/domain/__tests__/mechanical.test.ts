import { describe, expect, it } from 'vitest'
import {
  DOWN_TUBE_HEAD_OFFSET_MM,
  FRAME_PRESETS,
  HEADSET_LOWER_MM,
  TOP_TUBE_HEAD_OFFSET_MM,
  WHEEL_RADIUS_MM,
  calculateFit,
  cloneConfiguration,
  createPresetConfiguration,
  headTubeJunctionOffsets,
  legacyFrameToMechanical,
  solveMechanicalFrame,
  tryLegacyFrameToMechanical,
} from '@/features/fitting/domain'
import type {
  BikeConfiguration,
  FrameGeometry,
  MechanicalFrameConfig,
  Point,
} from '@/features/fitting/domain'

const closeTo = (actual: number, expected: number, epsilon = 1e-9, label?: string) => {
  expect(Math.abs(actual - expected), label).toBeLessThanOrEqual(epsilon)
}

const expectPointClose = (
  actual: Point,
  expected: Point,
  epsilon = 1e-9,
  label = 'point',
) => {
  closeTo(actual.x, expected.x, epsilon, `${label}.x`)
  closeTo(actual.y, expected.y, epsilon, `${label}.y`)
}

const assemblyOf = (configuration: BikeConfiguration) => ({
  ...configuration.saddle,
  ...configuration.cockpit,
  ...configuration.drivetrain,
})

const solveFor = (
  frame: MechanicalFrameConfig,
  configuration: BikeConfiguration,
): FrameGeometry => solveMechanicalFrame(frame, assemblyOf(configuration))

const frameCases = [
  { name: 'default', configuration: cloneConfiguration() },
  ...FRAME_PRESETS.map((preset) => ({
    name: preset.id,
    configuration: createPresetConfiguration(preset.id),
  })),
]

function expectAllNumbersFinite(fit: FrameGeometry) {
  const visit = (value: unknown, path: string) => {
    if (typeof value === 'number') {
      expect(Number.isFinite(value), path).toBe(true)
      return
    }
    if (value && typeof value === 'object') {
      for (const [key, nested] of Object.entries(value)) {
        visit(nested, `${path}.${key}`)
      }
    }
  }
  visit(fit, 'frame')
}

describe('mechanical frame model', () => {
  it('exposes the named mechanical constants', () => {
    expect(WHEEL_RADIUS_MM).toBe(340)
    expect(HEADSET_LOWER_MM).toBe(0)
    expect(TOP_TUBE_HEAD_OFFSET_MM).toBe(22)
    expect(DOWN_TUBE_HEAD_OFFSET_MM).toBe(24)
  })

  describe('headTubeJunctionOffsets', () => {
    it('caps both offsets on full-length head tubes and scales them down on short ones', () => {
      expect(headTubeJunctionOffsets(120)).toEqual({ topOffset: 22, downOffset: 24 })
      expect(headTubeJunctionOffsets(220)).toEqual({ topOffset: 22, downOffset: 24 })
      const short = headTubeJunctionOffsets(40)
      closeTo(short.topOffset, 10)
      closeTo(short.downOffset, 11.2)
      expect(headTubeJunctionOffsets(0)).toEqual({ topOffset: 0, downOffset: 0 })
      expect(headTubeJunctionOffsets(-20)).toEqual({ topOffset: 0, downOffset: 0 })
    })

    it('keeps topOffset + downOffset strictly below htLen for every positive length', () => {
      for (let htLen = 0.5; htLen <= 260; htLen += 0.5) {
        const { topOffset, downOffset } = headTubeJunctionOffsets(htLen)
        expect(topOffset, `topOffset@${htLen}`).toBeGreaterThanOrEqual(0)
        expect(downOffset, `downOffset@${htLen}`).toBeGreaterThanOrEqual(0)
        expect(topOffset, `topOffset cap@${htLen}`).toBeLessThanOrEqual(TOP_TUBE_HEAD_OFFSET_MM)
        expect(downOffset, `downOffset cap@${htLen}`).toBeLessThanOrEqual(
          DOWN_TUBE_HEAD_OFFSET_MM,
        )
        expect(topOffset + downOffset, `sum@${htLen}`).toBeLessThan(htLen)
      }
    })
  })

  describe('legacy v1 -> v2 inversion round-trip', () => {
    for (const { name, configuration } of frameCases) {
      it(`round-trips ${name} geometry within 1e-6 mm`, () => {
        const legacy = configuration.frame
        const conversion = tryLegacyFrameToMechanical(legacy)
        expect(conversion.forkBackSolveValid, `${name} fork`).toBe(true)
        expect(conversion.downTubeBackSolveValid, `${name} down tube`).toBe(true)
        expect(legacyFrameToMechanical(legacy)).toEqual(conversion.config)

        const mechanical = conversion.config
        expect(mechanical.forkLen).toBeGreaterThan(Math.abs(mechanical.forkRake))

        const legacyFit = calculateFit(configuration)
        const mechanicalFit = solveFor(mechanical, configuration)

        closeTo(mechanicalFit.stack, legacy.stack, 1e-6, `${name} stack`)
        closeTo(mechanicalFit.reach, legacy.reach, 1e-6, `${name} reach`)
        closeTo(mechanicalFit.stack, legacyFit.frame.stack, 1e-6, `${name} legacy stack`)
        closeTo(mechanicalFit.reach, legacyFit.frame.reach, 1e-6, `${name} legacy reach`)
        expectPointClose(mechanicalFit.T, legacyFit.frame.T, 1e-6, `${name} T`)
        expectPointClose(mechanicalFit.HB, legacyFit.frame.HB, 1e-6, `${name} HB`)
        expectPointClose(mechanicalFit.front, legacyFit.frame.front, 1e-6, `${name} front`)
        expectPointClose(mechanicalFit.rear, legacyFit.frame.rear, 1e-6, `${name} rear`)
        closeTo(mechanicalFit.wheelbase, legacyFit.frame.wheelbase, 1e-6, `${name} wheelbase`)
        closeTo(mechanicalFit.trail, legacyFit.frame.trail, 1e-6, `${name} trail`)
        closeTo(
          mechanicalFit.effectiveTopTube,
          legacyFit.frame.effectiveTopTube,
          1e-6,
          `${name} effectiveTopTube`,
        )
        closeTo(mechanicalFit.impliedA2C, legacyFit.frame.impliedA2C, 1e-6, `${name} impliedA2C`)
        closeTo(mechanicalFit.impliedA2C, mechanical.forkLen, 1e-9, `${name} impliedA2C=forkLen`)
        closeTo(mechanicalFit.actualTopTube, legacyFit.frame.actualTopTube, 1e-6, `${name} actualTopTube`)
        closeTo(mechanicalFit.frontCenter, legacyFit.frame.frontCenter, 1e-6, `${name} frontCenter`)
        closeTo(
          mechanicalFit.trail,
          legacyFit.frame.trail,
          1e-6,
          `${name} derived trail`,
        )

        const junctionKeys = Object.keys(mechanicalFit.junctions) as Array<
          keyof FrameGeometry['junctions']
        >
        expect(junctionKeys).toHaveLength(15)
        for (const key of junctionKeys) {
          expectPointClose(
            mechanicalFit.junctions[key],
            legacyFit.frame.junctions[key],
            1e-6,
            `${name} junctions.${key}`,
          )
        }

        expect(mechanicalFit.clearance.forkValid).toBe(true)
        expect(mechanicalFit.clearance.downTubeValid).toBe(true)
        expect(mechanicalFit.clearance.crownOK).toBe(true)
        expect(mechanicalFit.clearance.downTubeOK).toBe(true)
        expect(mechanicalFit.clearance.frameOK).toBe(true)
      })

      it(`keeps ${name} stack and reach within 0.1 mm after rounding saved lengths to 0.1 mm`, () => {
        const legacy = configuration.frame
        const mechanical = legacyFrameToMechanical(legacy)
        const rounded: MechanicalFrameConfig = {
          ...mechanical,
          forkLen: Number(mechanical.forkLen.toFixed(1)),
          downTubeLen: Number(mechanical.downTubeLen.toFixed(1)),
        }
        const fit = solveFor(rounded, configuration)
        expect(Math.abs(fit.stack - legacy.stack), `${name} rounded stack`).toBeLessThanOrEqual(0.1)
        expect(Math.abs(fit.reach - legacy.reach), `${name} rounded reach`).toBeLessThanOrEqual(0.1)
      })
    }

    it('flags impossible legacy frames while still returning finite mechanical dimensions', () => {
      const impossibleFork = cloneConfiguration()
      impossibleFork.frame.stack = 100
      const forkConversion = tryLegacyFrameToMechanical(impossibleFork.frame)
      expect(forkConversion.forkBackSolveValid).toBe(false)
      expect(Number.isFinite(forkConversion.config.forkLen)).toBe(true)
      expect(forkConversion.config.forkLen).toBe(
        Math.max(Math.abs(impossibleFork.frame.forkRake) + 1, 370.9),
      )
      expect(forkConversion.config.forkLen).toBeGreaterThan(
        Math.abs(forkConversion.config.forkRake),
      )
      expect(forkConversion.downTubeBackSolveValid).toBe(true)
      expect(legacyFrameToMechanical(impossibleFork.frame)).toEqual(forkConversion.config)

      const run = solveFor(forkConversion.config, impossibleFork)
      expect(run.clearance.forkValid).toBe(true)
      expectAllNumbersFinite(run)

      const impossibleDownTube = cloneConfiguration()
      impossibleDownTube.frame.reach = -100
      const downTubeConversion = tryLegacyFrameToMechanical(impossibleDownTube.frame)
      expect(downTubeConversion.forkBackSolveValid).toBe(true)
      expect(downTubeConversion.downTubeBackSolveValid).toBe(false)
      expect(Number.isFinite(downTubeConversion.config.downTubeLen)).toBe(true)
      expect(legacyFrameToMechanical(impossibleDownTube.frame)).toEqual(downTubeConversion.config)

      const pastAxle = cloneConfiguration()
      pastAxle.frame.htLen = 520
      const pastAxleConversion = tryLegacyFrameToMechanical(pastAxle.frame)
      expect(pastAxleConversion.forkBackSolveValid).toBe(false)
      expect(pastAxleConversion.config.forkLen).toBeGreaterThan(
        Math.abs(pastAxleConversion.config.forkRake),
      )
      expect(Number.isFinite(pastAxleConversion.config.forkLen)).toBe(true)
    })
  })

  describe('legacy conversion input hardening', () => {
    it('always returns nine finite fields with cleared flags for non-finite or malformed inputs', () => {
      const numericFields = [
        'stack',
        'reach',
        'hta',
        'htLen',
        'forkRake',
        'bbDrop',
        'seatTube',
        'sta',
        'cs',
      ] as const
      const malformedValues = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]

      for (const field of numericFields) {
        for (const badValue of malformedValues) {
          const legacy = { ...cloneConfiguration().frame, [field]: badValue }
          const conversion = tryLegacyFrameToMechanical(legacy)
          const entries = Object.entries(conversion.config)
          expect(entries, `${field}=${badValue} fields`).toHaveLength(9)
          for (const [key, value] of entries) {
            expect(Number.isFinite(value), `${field}=${badValue} -> ${key}`).toBe(true)
          }
          expect(conversion.forkBackSolveValid, `${field}=${badValue} fork`).toBe(false)
          expect(conversion.downTubeBackSolveValid, `${field}=${badValue} downTube`).toBe(false)
        }
      }

      for (const malformedAngle of [0, 180]) {
        const legacy = { ...cloneConfiguration().frame, hta: malformedAngle }
        const conversion = tryLegacyFrameToMechanical(legacy)
        expect(Object.keys(conversion.config)).toHaveLength(9)
        for (const value of Object.values(conversion.config)) {
          expect(Number.isFinite(value), `hta=${malformedAngle}`).toBe(true)
        }
        expect(conversion.forkBackSolveValid, `hta=${malformedAngle} fork`).toBe(false)
        expect(conversion.downTubeBackSolveValid, `hta=${malformedAngle} downTube`).toBe(false)
      }

      const negativeDownTubeHead = {
        ...cloneConfiguration().frame,
        reach: -100,
        stack: 100,
      }
      const fullFailure = tryLegacyFrameToMechanical(negativeDownTubeHead)
      expect(Object.keys(fullFailure.config)).toHaveLength(9)
      for (const value of Object.values(fullFailure.config)) {
        expect(Number.isFinite(value)).toBe(true)
      }
      expect(fullFailure.forkBackSolveValid).toBe(false)
      expect(fullFailure.downTubeBackSolveValid).toBe(false)

      // A valid fork survives independently when only the down-tube back-solve fails.
      const onlyDownTubeInvalid = { ...cloneConfiguration().frame, reach: -100 }
      const partialFailure = tryLegacyFrameToMechanical(onlyDownTubeInvalid)
      expect(partialFailure.forkBackSolveValid).toBe(true)
      expect(partialFailure.downTubeBackSolveValid).toBe(false)
      expect(Object.keys(partialFailure.config)).toHaveLength(9)
      for (const value of Object.values(partialFailure.config)) {
        expect(Number.isFinite(value)).toBe(true)
      }
    })

    it('keeps derived trail and effectiveTopTube finite at degenerate angles', () => {
      const configuration = cloneConfiguration()
      const baseFrame = legacyFrameToMechanical(configuration.frame)
      for (const frame of [
        { ...baseFrame, hta: 0 },
        { ...baseFrame, hta: 180 },
        { ...baseFrame, sta: 0 },
        { ...baseFrame, sta: 180 },
      ]) {
        const fit = solveFor(frame, configuration)
        expect(Number.isFinite(fit.trail)).toBe(true)
        expect(Number.isFinite(fit.effectiveTopTube)).toBe(true)
      }
    })
  })

  describe('mechanical invariants', () => {
    const configuration = cloneConfiguration()
    const baseFrame = legacyFrameToMechanical(configuration.frame)
    const baseFit = solveFor(baseFrame, configuration)

    it('keeps lower frame anchors fixed when head-tube length changes at capped offsets', () => {
      const theta = (baseFrame.hta * Math.PI) / 180
      const nextFrame = { ...baseFrame, htLen: baseFrame.htLen + 40 }
      const nextFit = solveFor(nextFrame, configuration)

      expectPointClose(nextFit.HB, baseFit.HB, 1e-9, 'HB')
      expectPointClose(nextFit.junctions.forkCrown, baseFit.junctions.forkCrown, 1e-9, 'forkCrown')
      expectPointClose(nextFit.front, baseFit.front, 1e-9, 'front')
      expectPointClose(
        nextFit.junctions.downTubeHead,
        baseFit.junctions.downTubeHead,
        1e-9,
        'downTubeHead',
      )
      closeTo(nextFit.wheelbase, baseFit.wheelbase, 1e-9, 'wheelbase')
      closeTo(nextFit.frontCenter, baseFit.frontCenter, 1e-9, 'frontCenter')
      closeTo(nextFit.trail, baseFit.trail, 1e-9, 'trail')
      closeTo(nextFit.impliedA2C, baseFit.impliedA2C, 1e-9, 'impliedA2C')

      closeTo(nextFit.stack - baseFit.stack, 40 * Math.sin(theta), 1e-9, 'stack delta')
      closeTo(nextFit.reach - baseFit.reach, -40 * Math.cos(theta), 1e-9, 'reach delta')
    })

    it('leaves the front triangle untouched when seatTube or sta changes', () => {
      const invarianceFields = (fit: FrameGeometry) => ({
        T: fit.T,
        HB: fit.HB,
        forkCrown: fit.junctions.forkCrown,
        front: fit.front,
        stack: fit.stack,
        reach: fit.reach,
        wheelbase: fit.wheelbase,
        frontCenter: fit.frontCenter,
      })
      const baseline = invarianceFields(baseFit)

      const longerSeatTube = solveFor({ ...baseFrame, seatTube: baseFrame.seatTube + 30 }, configuration)
      expect(invarianceFields(longerSeatTube)).toEqual(baseline)

      const slackerSeatAngle = solveFor({ ...baseFrame, sta: baseFrame.sta + 2 }, configuration)
      expect(invarianceFields(slackerSeatAngle)).toEqual(baseline)
    })

    it('adds fork length directly to crown clearance and keeps |front - forkCrown| equal to forkLen', () => {
      const longerFork = solveFor({ ...baseFrame, forkLen: baseFrame.forkLen + 10 }, configuration)
      closeTo(
        longerFork.clearance.crownClearance - baseFit.clearance.crownClearance,
        10,
        1e-9,
        'crownClearance delta',
      )
      closeTo(
        Math.hypot(longerFork.front.x - longerFork.junctions.forkCrown.x, longerFork.front.y - longerFork.junctions.forkCrown.y),
        baseFrame.forkLen + 10,
        1e-9,
        '|front - forkCrown|',
      )
      closeTo(
        Math.hypot(baseFit.front.x - baseFit.junctions.forkCrown.x, baseFit.front.y - baseFit.junctions.forkCrown.y),
        baseFrame.forkLen,
        1e-9,
        'base |front - forkCrown|',
      )
    })

    it('keeps |downTubeHead - B| equal to downTubeLen for every valid frame', () => {
      const frames = [
        baseFrame,
        ...frameCases.map(({ configuration: item }) => legacyFrameToMechanical(item.frame)),
        { ...baseFrame, downTubeLen: 450 },
        { ...baseFrame, downTubeLen: 700 },
      ]
      for (const frame of frames) {
        const fit = solveFor(frame, configuration)
        expect(fit.clearance.downTubeValid).toBe(true)
        closeTo(
          Math.hypot(fit.junctions.downTubeHead.x - fit.B.x, fit.junctions.downTubeHead.y - fit.B.y),
          frame.downTubeLen,
          1e-9,
          `downTubeLen ${frame.downTubeLen}`,
        )
      }
    })

    it('keeps topTubeHead on segment T -> HB and strictly above downTubeHead across htLen 90..220', () => {
      for (let htLen = 90; htLen <= 220; htLen += 1) {
        const frame = { ...baseFrame, htLen }
        const fit = solveFor(frame, configuration)
        const { T, HB, topTubeHead, downTubeHead } = fit.junctions
        const segmentX = HB.x - T.x
        const segmentY = HB.y - T.y
        const offsetX = topTubeHead.x - T.x
        const offsetY = topTubeHead.y - T.y
        const segmentLengthSquared = segmentX ** 2 + segmentY ** 2
        const t = (offsetX * segmentX + offsetY * segmentY) / segmentLengthSquared
        const cross = segmentX * offsetY - segmentY * offsetX

        expect(t, `t@${htLen}`).toBeGreaterThan(0)
        expect(t, `t@${htLen}`).toBeLessThan(1)
        closeTo(cross, 0, 1e-8, `collinearity@${htLen}`)
        expect(topTubeHead.y - downTubeHead.y, `vertical separation@${htLen}`).toBeGreaterThan(1e-6)
        expect(Math.hypot(offsetX, offsetY), `T->topTubeHead@${htLen}`).toBeGreaterThan(0)
      }
    })
  })

  describe('invalid geometry guards', () => {
    const configuration = cloneConfiguration()
    const baseFrame = legacyFrameToMechanical(configuration.frame)
    const validFit = solveFor(baseFrame, configuration)

    it('guards forkLen <= |forkRake| with finite coordinates', () => {
      const invalidForks = [
        { ...baseFrame, forkLen: Math.abs(baseFrame.forkRake) },
        { ...baseFrame, forkLen: Math.abs(baseFrame.forkRake) - 10 },
        { ...baseFrame, forkLen: -baseFrame.forkLen },
        { ...baseFrame, forkLen: Number.NaN },
      ]
      for (const frame of invalidForks) {
        const fit = solveFor(frame, configuration)
        expect(fit.clearance.forkValid).toBe(false)
        expect(fit.clearance.axialForkValid).toBe(false)
        expect(fit.clearance.crownOK).toBe(false)
        expect(fit.clearance.frameOK).toBe(false)
        expect(fit.axialForkLength).toBe(0)
        expect(fit.clearance.downTubeValid).toBe(true)
        expectAllNumbersFinite(fit)
      }
    })

    it('guards downTubeLen <= downTubeHeadY with finite coordinates', () => {
      const downTubeHeadY = validFit.junctions.downTubeHead.y
      const invalidDownTubes = [
        { ...baseFrame, downTubeLen: downTubeHeadY },
        { ...baseFrame, downTubeLen: downTubeHeadY - 10 },
        { ...baseFrame, downTubeLen: Number.NaN },
      ]
      for (const frame of invalidDownTubes) {
        const fit = solveFor(frame, configuration)
        expect(fit.clearance.downTubeValid).toBe(false)
        expect(fit.clearance.downTubeOK).toBe(false)
        expect(fit.clearance.frameOK).toBe(false)
        expect(fit.clearance.crownOK).toBe(true)
        expect(fit.clearance.rearSeatTubeOK).toBe(true)
        expectAllNumbersFinite(fit)
      }
    })

    it('guards cs <= |bbDrop| with finite coordinates', () => {
      const invalidRearTriangles = [
        { ...baseFrame, cs: Math.abs(baseFrame.bbDrop) },
        { ...baseFrame, cs: Math.abs(baseFrame.bbDrop) - 10 },
        { ...baseFrame, cs: 0 },
      ]
      for (const frame of invalidRearTriangles) {
        const fit = solveFor(frame, configuration)
        expect(fit.clearance.rearTriangleValid).toBe(false)
        expect(fit.clearance.frameOK).toBe(false)
        expect(fit.clearance.crownOK).toBe(true)
        expect(fit.clearance.downTubeOK).toBe(true)
        expectAllNumbersFinite(fit)
      }
    })
  })

  describe('legacy additive fields', () => {
    it('populates derived metrics and junctions on the current calculateFrame output', () => {
      const configuration = cloneConfiguration()
      const { frame } = calculateFit(configuration)
      const seatAngle = (configuration.frame.sta * Math.PI) / 180

      expect(frame.stack).toBe(522)
      expect(frame.reach).toBe(390)
      closeTo(
        frame.effectiveTopTube,
        configuration.frame.reach + configuration.frame.stack / Math.tan(seatAngle),
        1e-9,
      )
      closeTo(
        frame.actualTopTube,
        Math.hypot(
          frame.junctions.topTubeHead.x - frame.junctions.topTubeSeat.x,
          frame.junctions.topTubeHead.y - frame.junctions.topTubeSeat.y,
        ),
        1e-9,
      )
      closeTo(frame.frontCenter, Math.hypot(frame.front.x, frame.front.y), 1e-9)

      expect(frame.junctions.T).toEqual(frame.T)
      expect(frame.junctions.HB).toEqual(frame.HB)
      expect(frame.junctions.forkCrown).toEqual(frame.HB)
      expect(frame.junctions.front).toEqual(frame.front)
      expect(frame.junctions.rear).toEqual(frame.rear)
      expect(frame.junctions.chainStayRear).toEqual(frame.rear)
      expect(frame.junctions.downTubeBB).toEqual(frame.B)
      expect(frame.junctions.chainStayBB).toEqual(frame.B)
      expect(frame.junctions.topTubeSeat).toEqual(frame.seatTop)
      expect(frame.junctions.seatStaySeat).toEqual(frame.seatTop)
      expect(frame.junctions.seatPostClamp).toEqual(frame.seatPostTop)
      expect(frame.junctions.saddleRailDatum).toEqual(frame.saddle)
      expect(frame.clearance.forkValid).toBe(true)
      expect(frame.clearance.downTubeValid).toBe(true)
    })

    it('flags invalid legacy fork and down-tube constraints consistently with the converter', () => {
      const pastAxle = cloneConfiguration()
      pastAxle.frame.htLen = 520
      const pastAxleFit = calculateFit(pastAxle)
      expect(tryLegacyFrameToMechanical(pastAxle.frame).forkBackSolveValid).toBe(false)
      expect(pastAxleFit.frame.clearance.forkValid).toBe(false)
      expect(pastAxleFit.frame.clearance.axialForkValid).toBe(false)

      const behindBb = cloneConfiguration()
      behindBb.frame.reach = -100
      const behindBbFit = calculateFit(behindBb)
      expect(tryLegacyFrameToMechanical(behindBb.frame).downTubeBackSolveValid).toBe(false)
      expect(behindBbFit.frame.clearance.downTubeValid).toBe(false)
    })
  })
})
