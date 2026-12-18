import { describe, expect, it } from 'vitest'
import {
  CONTROL_SECTIONS,
  DEFAULT_CONFIGURATION,
  DEFAULT_VIEWBOX,
  DOWN_TUBE_HEAD_OFFSET_MM,
  FRAME_PRESETS,
  HEADSET_LOWER_MM,
  LEGACY_DEFAULT_COCKPIT,
  LEGACY_DEFAULT_FRAME,
  TOP_TUBE_HEAD_OFFSET_MM,
  WHEEL_RADIUS_MM,
  calculateFit,
  cloneConfiguration,
  computeCamera,
  createPresetConfiguration,
  headTubeJunctionOffsets,
  legacyFrameToMechanical,
  projectX,
  projectY,
  setParameter,
  solveMechanicalFrame,
  tryLegacyFrameToMechanical,
} from '@/features/fitting/domain'
import type {
  BikeConfiguration,
  FrameGeometry,
  LegacyCockpitConfig,
  LegacyFrameConfig,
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

const HISTORICAL_STACK_REACH: Record<string, { stack: number; reach: number }> = {
  default: { stack: 522, reach: 390 },
  'madrid-470': { stack: 509.3, reach: 374.2 },
  'madrid-490': { stack: 518.4, reach: 381.1 },
  'madrid-510': { stack: 521.8, reach: 390.3 },
  'madrid-530': { stack: 542.5, reach: 389.3 },
  'rc500-m': { stack: 569, reach: 379 },
}

const HISTORICAL_LEGACY_FRAME: Record<string, Partial<LegacyFrameConfig>> = {
  'madrid-470': { stack: 509.3, reach: 374.2, hta: 70, sta: 75.5, seatTube: 507, cs: 405, htLen: 110 },
  'madrid-490': { stack: 518.4, reach: 381.1, hta: 71.5, sta: 75, seatTube: 516, cs: 405, htLen: 120 },
  'madrid-510': { stack: 521.8, reach: 390.3, hta: 72.5, sta: 74.5, seatTube: 521, cs: 405, htLen: 120 },
  'madrid-530': { stack: 542.5, reach: 389.3, hta: 73, sta: 73.5, seatTube: 542, cs: 405, htLen: 140 },
  'rc500-m': { stack: 569, reach: 379, hta: 71.5, sta: 73.5, seatTube: 569, cs: 425, bbDrop: 70, htLen: 155 },
}

const HISTORICAL_LEGACY_COCKPIT: Record<string, Partial<LegacyCockpitConfig>> = {
  'madrid-470': { stemLen: 75 },
  'madrid-490': { stemLen: 90 },
  'madrid-510': { stemLen: 105 },
  'madrid-530': { stemLen: 120 },
  'rc500-m': { stemLen: 90 },
}

const legacyCases = [
  {
    name: 'default',
    legacyFrame: LEGACY_DEFAULT_FRAME,
    configuration: cloneConfiguration(),
  },
  ...FRAME_PRESETS.map((preset) => ({
    name: preset.id,
    legacyFrame: { ...LEGACY_DEFAULT_FRAME, ...HISTORICAL_LEGACY_FRAME[preset.id] },
    configuration: createPresetConfiguration(preset.id),
  })),
]

const frameCases = [
  { name: 'default', configuration: cloneConfiguration() },
  ...FRAME_PRESETS.map((preset) => ({
    name: preset.id,
    configuration: createPresetConfiguration(preset.id),
  })),
]

function expectAllNumbersFinite(value: unknown, label = 'value') {
  const visit = (nested: unknown, path: string) => {
    if (typeof nested === 'number') {
      expect(Number.isFinite(nested), path).toBe(true)
      return
    }
    if (nested && typeof nested === 'object') {
      for (const [key, child] of Object.entries(nested)) {
        visit(child, `${path}.${key}`)
      }
    }
  }
  visit(value, label)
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
    it('default and all five presets reconstruct historical Stack and Reach within 0.1 mm', () => {
      for (const { name, configuration } of frameCases) {
        const fit = calculateFit(configuration)
        const historical = HISTORICAL_STACK_REACH[name]
        expect(
          Math.abs(fit.frame.stack - historical.stack),
          `${name} stack`,
        ).toBeLessThanOrEqual(0.1)
        expect(
          Math.abs(fit.frame.reach - historical.reach),
          `${name} reach`,
        ).toBeLessThanOrEqual(0.1)
      }
    })

    it('migrates historical legacy payloads to the exact v2 preset configurations', () => {
      for (const { name, legacyFrame, configuration } of legacyCases) {
        const legacyCockpit: LegacyCockpitConfig = {
          ...LEGACY_DEFAULT_COCKPIT,
          ...(HISTORICAL_LEGACY_COCKPIT[name] ?? {}),
        }
        const migrated = tryLegacyFrameToMechanical(legacyFrame)
        expect(migrated.forkBackSolveValid, `${name} fork`).toBe(true)
        expect(migrated.downTubeBackSolveValid, `${name} down tube`).toBe(true)

        const roundedMechanical: MechanicalFrameConfig = {
          ...migrated.config,
          forkLen: Number(migrated.config.forkLen.toFixed(1)),
          downTubeLen: Number(migrated.config.downTubeLen.toFixed(1)),
        }
        const frameFields = Object.keys(configuration.frame) as Array<keyof MechanicalFrameConfig>
        for (const field of frameFields) {
          expect(roundedMechanical[field], `${name} frame.${field}`).toBe(configuration.frame[field])
        }
        expect(configuration.cockpit.spacers).toBe(
          legacyCockpit.steerer + legacyCockpit.spacers,
        )
      }
    })

    for (const { name, legacyFrame, configuration } of legacyCases) {
      it(`round-trips ${name} geometry within 1e-6 mm`, () => {
        const conversion = tryLegacyFrameToMechanical(legacyFrame)
        expect(conversion.forkBackSolveValid, `${name} fork`).toBe(true)
        expect(conversion.downTubeBackSolveValid, `${name} down tube`).toBe(true)
        expect(legacyFrameToMechanical(legacyFrame)).toEqual(conversion.config)

        const mechanical = conversion.config
        const fit = solveFor(mechanical, configuration)
        const theta = (legacyFrame.hta * Math.PI) / 180
        const alpha = (legacyFrame.sta * Math.PI) / 180
        const u = { x: Math.cos(theta), y: -Math.sin(theta) }
        const v = { x: Math.sin(theta), y: Math.cos(theta) }
        const headTop = { x: legacyFrame.reach, y: legacyFrame.stack }
        const headBottom = {
          x: headTop.x + legacyFrame.htLen * u.x,
          y: headTop.y + legacyFrame.htLen * u.y,
        }
        const headTopToAxleAxis =
          (legacyFrame.stack -
            legacyFrame.bbDrop +
            legacyFrame.forkRake * Math.cos(theta)) /
          Math.sin(theta)
        const front = {
          x:
            legacyFrame.reach +
            headTopToAxleAxis * u.x +
            legacyFrame.forkRake * v.x,
          y: legacyFrame.bbDrop,
        }
        const rear = {
          x: -Math.sqrt(Math.max(0, legacyFrame.cs ** 2 - legacyFrame.bbDrop ** 2)),
          y: legacyFrame.bbDrop,
        }

        closeTo(fit.stack, legacyFrame.stack, 1e-6, `${name} stack`)
        closeTo(fit.reach, legacyFrame.reach, 1e-6, `${name} reach`)
        expectPointClose(fit.T, headTop, 1e-6, `${name} T`)
        expectPointClose(fit.HB, headBottom, 1e-6, `${name} HB`)
        expectPointClose(fit.front, front, 1e-6, `${name} front`)
        expectPointClose(fit.rear, rear, 1e-6, `${name} rear`)
        closeTo(fit.wheelbase, front.x - rear.x, 1e-6, `${name} wheelbase`)
        closeTo(
          fit.trail,
          (WHEEL_RADIUS_MM * Math.cos(theta) - legacyFrame.forkRake) / Math.sin(theta),
          1e-6,
          `${name} trail`,
        )
        closeTo(
          fit.effectiveTopTube,
          legacyFrame.reach + legacyFrame.stack / Math.tan(alpha),
          1e-6,
          `${name} effectiveTopTube`,
        )
        const axialFork = headTopToAxleAxis - legacyFrame.htLen - HEADSET_LOWER_MM
        closeTo(
          fit.impliedA2C,
          Math.hypot(axialFork, legacyFrame.forkRake),
          1e-6,
          `${name} impliedA2C`,
        )
        closeTo(fit.impliedA2C, mechanical.forkLen, 1e-9, `${name} impliedA2C=forkLen`)
        closeTo(
          fit.actualTopTube,
          Math.hypot(
            fit.junctions.topTubeHead.x - fit.junctions.topTubeSeat.x,
            fit.junctions.topTubeHead.y - fit.junctions.topTubeSeat.y,
          ),
          1e-9,
          `${name} actualTopTube`,
        )
        closeTo(
          fit.frontCenter,
          Math.hypot(front.x, front.y),
          1e-9,
          `${name} frontCenter`,
        )
        expectPointClose(fit.junctions.forkCrown, headBottom, 1e-6, `${name} forkCrown`)
        expect(fit.clearance.forkValid).toBe(true)
        expect(fit.clearance.downTubeValid).toBe(true)
        expect(fit.clearance.frameOK, `${name} frameOK`).toBe(true)
      })

      it(`keeps ${name} stack and reach within 0.1 mm after rounding saved lengths to 0.1 mm`, () => {
        const mechanical = legacyFrameToMechanical(legacyFrame)
        const rounded: MechanicalFrameConfig = {
          ...mechanical,
          forkLen: Number(mechanical.forkLen.toFixed(1)),
          downTubeLen: Number(mechanical.downTubeLen.toFixed(1)),
        }
        const fit = solveFor(rounded, configuration)
        expect(
          Math.abs(fit.stack - legacyFrame.stack),
          `${name} rounded stack`,
        ).toBeLessThanOrEqual(0.1)
        expect(
          Math.abs(fit.reach - legacyFrame.reach),
          `${name} rounded reach`,
        ).toBeLessThanOrEqual(0.1)
      })
    }

    it('flags impossible legacy frames while still returning finite mechanical dimensions', () => {
      const impossibleFork: LegacyFrameConfig = { ...LEGACY_DEFAULT_FRAME, stack: 100 }
      const forkConversion = tryLegacyFrameToMechanical(impossibleFork)
      expect(forkConversion.forkBackSolveValid).toBe(false)
      expect(Number.isFinite(forkConversion.config.forkLen)).toBe(true)
      expect(forkConversion.config.forkLen).toBe(
        Math.max(Math.abs(impossibleFork.forkRake) + 1, 370.9),
      )
      expect(forkConversion.config.forkLen).toBeGreaterThan(
        Math.abs(forkConversion.config.forkRake),
      )
      expect(forkConversion.downTubeBackSolveValid).toBe(true)
      expect(legacyFrameToMechanical(impossibleFork)).toEqual(forkConversion.config)

      const run = solveFor(forkConversion.config, cloneConfiguration())
      expect(run.clearance.forkValid).toBe(true)
      expectAllNumbersFinite(run)

      const impossibleDownTube: LegacyFrameConfig = { ...LEGACY_DEFAULT_FRAME, reach: -100 }
      const downTubeConversion = tryLegacyFrameToMechanical(impossibleDownTube)
      expect(downTubeConversion.forkBackSolveValid).toBe(true)
      expect(downTubeConversion.downTubeBackSolveValid).toBe(false)
      expect(Number.isFinite(downTubeConversion.config.downTubeLen)).toBe(true)
      expect(legacyFrameToMechanical(impossibleDownTube)).toEqual(downTubeConversion.config)

      const pastAxle: LegacyFrameConfig = { ...LEGACY_DEFAULT_FRAME, htLen: 520 }
      const pastAxleConversion = tryLegacyFrameToMechanical(pastAxle)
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
          const legacy = { ...LEGACY_DEFAULT_FRAME, [field]: badValue }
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
        const legacy = { ...LEGACY_DEFAULT_FRAME, hta: malformedAngle }
        const conversion = tryLegacyFrameToMechanical(legacy)
        expect(Object.keys(conversion.config)).toHaveLength(9)
        for (const value of Object.values(conversion.config)) {
          expect(Number.isFinite(value), `hta=${malformedAngle}`).toBe(true)
        }
        expect(conversion.forkBackSolveValid, `hta=${malformedAngle} fork`).toBe(false)
        expect(conversion.downTubeBackSolveValid, `hta=${malformedAngle} downTube`).toBe(false)
      }

      const negativeDownTubeHead: LegacyFrameConfig = {
        ...LEGACY_DEFAULT_FRAME,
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
      const onlyDownTubeInvalid: LegacyFrameConfig = { ...LEGACY_DEFAULT_FRAME, reach: -100 }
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
      const baseFrame = configuration.frame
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
    const baseFrame = configuration.frame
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

      const longerSeatTube = solveFor(
        { ...baseFrame, seatTube: baseFrame.seatTube + 30 },
        configuration,
      )
      expect(invarianceFields(longerSeatTube)).toEqual(baseline)

      const slackerSeatAngle = solveFor({ ...baseFrame, sta: baseFrame.sta + 2 }, configuration)
      expect(invarianceFields(slackerSeatAngle)).toEqual(baseline)
    })

    it('adds fork length directly to crown clearance and keeps |front - forkCrown| equal to forkLen', () => {
      const longerFork = solveFor(
        { ...baseFrame, forkLen: baseFrame.forkLen + 10 },
        configuration,
      )
      closeTo(
        longerFork.clearance.crownClearance - baseFit.clearance.crownClearance,
        10,
        1e-9,
        'crownClearance delta',
      )
      closeTo(
        Math.hypot(
          longerFork.front.x - longerFork.junctions.forkCrown.x,
          longerFork.front.y - longerFork.junctions.forkCrown.y,
        ),
        baseFrame.forkLen + 10,
        1e-9,
        '|front - forkCrown|',
      )
      closeTo(
        Math.hypot(
          baseFit.front.x - baseFit.junctions.forkCrown.x,
          baseFit.front.y - baseFit.junctions.forkCrown.y,
        ),
        baseFrame.forkLen,
        1e-9,
        'base |front - forkCrown|',
      )
    })

    it('keeps |downTubeHead - B| equal to downTubeLen for every valid frame', () => {
      const frames = [
        baseFrame,
        ...frameCases.map(({ configuration: item }) => item.frame),
        { ...baseFrame, downTubeLen: 450 },
        { ...baseFrame, downTubeLen: 700 },
      ]
      for (const frame of frames) {
        const fit = solveFor(frame, configuration)
        expect(fit.clearance.downTubeValid).toBe(true)
        closeTo(
          Math.hypot(
            fit.junctions.downTubeHead.x - fit.B.x,
            fit.junctions.downTubeHead.y - fit.B.y,
          ),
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
        expect(
          topTubeHead.y - downTubeHead.y,
          `vertical separation@${htLen}`,
        ).toBeGreaterThan(1e-6)
        expect(Math.hypot(offsetX, offsetY), `T->topTubeHead@${htLen}`).toBeGreaterThan(0)
      }
    })

    it('changing htLen through setParameter keeps the fork crown fixed while Stack and Reach derive', () => {
      const before = calculateFit(cloneConfiguration()).frame
      const edited = cloneConfiguration()
      setParameter(edited, 'frame.htLen', 160)
      const after = calculateFit(edited).frame

      expectPointClose(after.HB, before.HB, 1e-9, 'HB')
      expectPointClose(after.junctions.forkCrown, before.junctions.forkCrown, 1e-9, 'forkCrown')
      expectPointClose(after.front, before.front, 1e-9, 'front')
      closeTo(after.wheelbase, before.wheelbase, 1e-9, 'wheelbase')
      closeTo(after.trail, before.trail, 1e-9, 'trail')
      closeTo(after.impliedA2C, before.impliedA2C, 1e-9, 'impliedA2C')
      closeTo(
        after.stack - before.stack,
        40 * Math.sin((edited.frame.hta * Math.PI) / 180),
        1e-9,
        'stack delta',
      )
      closeTo(
        after.reach - before.reach,
        -40 * Math.cos((edited.frame.hta * Math.PI) / 180),
        1e-9,
        'reach delta',
      )
    })
  })

  describe('invalid geometry guards', () => {
    const configuration = cloneConfiguration()
    const baseFrame = configuration.frame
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

  describe('calculateFit derived outputs', () => {
    it('populates derived metrics, junctions and clearance flags on the solver output', () => {
      const configuration = cloneConfiguration()
      const { frame } = calculateFit(configuration)
      const alpha = (configuration.frame.sta * Math.PI) / 180

      closeTo(frame.stack, HISTORICAL_STACK_REACH.default.stack, 0.1, 'stack')
      closeTo(frame.reach, HISTORICAL_STACK_REACH.default.reach, 0.1, 'reach')
      closeTo(
        frame.effectiveTopTube,
        frame.reach + frame.stack / Math.tan(alpha),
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

      expect(DEFAULT_CONFIGURATION.frame.forkLen).toBe(370.9)
      expect(DEFAULT_CONFIGURATION.frame.downTubeLen).toBe(600.6)
      expect(DEFAULT_CONFIGURATION.cockpit.spacers).toBe(40)
    })
  })

  describe('parameter-envelope sweep and camera containment', () => {
    it('sweeps all 512 corners of the nine frame control bounds with finite outputs and consistent clearances', () => {
      const frameControls = CONTROL_SECTIONS.find((section) => section.id === 'frame')?.controls
      expect(frameControls).toHaveLength(9)

      for (let mask = 0; mask < 2 ** 9; mask += 1) {
        const configuration = cloneConfiguration()
        frameControls!.forEach((control, index) => {
          setParameter(configuration, control.path, mask & (1 << index) ? control.max : control.min)
        })

        const fit = calculateFit(configuration)
        const label = `corner ${mask}`
        expectAllNumbersFinite(fit, label)
        const frame = fit.frame
        const clearance = frame.clearance
        const config = configuration.frame

        expect(clearance.forkValid, `${label} forkValid`).toBe(
          config.forkLen > Math.abs(config.forkRake) + 1e-6,
        )
        expect(clearance.axialForkValid, `${label} axialForkValid`).toBe(
          clearance.forkValid && frame.axialForkLength > 0,
        )
        expect(clearance.crownBelowAxle, `${label} crownBelowAxle`).toBe(
          frame.junctions.forkCrown.y <= frame.front.y,
        )
        expect(clearance.crownOK, `${label} crownOK`).toBe(
          clearance.axialForkValid && !clearance.crownBelowAxle && clearance.crownClearance >= 0,
        )
        expect(clearance.downTubeValid, `${label} downTubeValid`).toBe(
          config.downTubeLen > Math.abs(frame.junctions.downTubeHead.y) + 1e-6,
        )
        expect(clearance.downTubeOK, `${label} downTubeOK`).toBe(
          clearance.downTubeValid && clearance.downTubeClearance >= 0,
        )
        expect(clearance.rearSeatTubeOK, `${label} rearSeatTubeOK`).toBe(
          clearance.rearSeatTubeClearance >= 0,
        )
        expect(clearance.rearTriangleValid, `${label} rearTriangleValid`).toBe(
          config.cs > Math.abs(config.bbDrop),
        )
        expect(clearance.frameOK, `${label} frameOK`).toBe(
          clearance.crownOK &&
            clearance.downTubeOK &&
            clearance.rearSeatTubeOK &&
            clearance.rearTriangleValid,
        )

        const camera = computeCamera(fit, null, DEFAULT_VIEWBOX)
        expectAllNumbersFinite(camera, `${label} camera`)
      }
    })

    it('keeps default and all presets valid with strictly positive clearances', () => {
      for (const { name, configuration } of frameCases) {
        const { clearance } = calculateFit(configuration).frame
        expect(clearance.forkValid, `${name} forkValid`).toBe(true)
        expect(clearance.downTubeValid, `${name} downTubeValid`).toBe(true)
        expect(clearance.crownOK, `${name} crownOK`).toBe(true)
        expect(clearance.downTubeOK, `${name} downTubeOK`).toBe(true)
        expect(clearance.rearSeatTubeOK, `${name} rearSeatTubeOK`).toBe(true)
        expect(clearance.rearTriangleValid, `${name} rearTriangleValid`).toBe(true)
        expect(clearance.frameOK, `${name} frameOK`).toBe(true)
        expect(clearance.crownClearance, `${name} crownClearance`).toBeGreaterThan(0)
        expect(clearance.downTubeClearance, `${name} downTubeClearance`).toBeGreaterThan(0)
        expect(clearance.rearSeatTubeClearance, `${name} rearSeatTubeClearance`).toBeGreaterThan(0)
      }
    })

    it('keeps every visible extent strictly inside the viewBox for the extreme geometry envelope', () => {
      const configuration = cloneConfiguration()
      setParameter(configuration, 'frame.downTubeLen', 700)
      setParameter(configuration, 'frame.forkLen', 430)
      setParameter(configuration, 'frame.htLen', 220)
      setParameter(configuration, 'cockpit.spacers', 80)
      setParameter(configuration, 'frame.seatTube', 650)
      setParameter(configuration, 'rider.torsoAng', 70)

      const fit = calculateFit(configuration)
      expectAllNumbersFinite(fit, 'extreme fit')
      const camera = computeCamera(fit, null, DEFAULT_VIEWBOX)
      expectAllNumbersFinite(camera, 'extreme camera')
      const g = fit.frame
      const r = fit.rider
      const j = g.junctions

      const checkModel = (point: Point, label: string) => {
        const x = projectX(camera, point.x)
        const y = projectY(camera, point.y)
        expect(x, `${label}.x`).toBeGreaterThan(0)
        expect(x, `${label}.x`).toBeLessThan(DEFAULT_VIEWBOX.width)
        expect(y, `${label}.y`).toBeGreaterThan(0)
        expect(y, `${label}.y`).toBeLessThan(DEFAULT_VIEWBOX.height)
      }
      const model = (x: number, y: number): Point => ({ x, y })

      // Wheels and ground plane.
      checkModel(model(g.rear.x - g.R, g.rear.y), 'rear wheel left')
      checkModel(model(g.rear.x + g.R, g.rear.y), 'rear wheel right')
      checkModel(model(g.front.x - g.R, g.front.y), 'front wheel left')
      checkModel(model(g.front.x + g.R, g.front.y), 'front wheel right')
      checkModel(model(g.rear.x, g.rear.y + g.R), 'rear wheel top')
      checkModel(model(g.front.x, g.front.y + g.R), 'front wheel top')
      checkModel(model(g.rear.x, g.groundY), 'rear ground')
      checkModel(model(g.front.x, g.groundY), 'front ground')

      // Shared mechanical junctions and cockpit/saddle extents.
      for (const [label, point] of Object.entries(j)) {
        checkModel(point, `junction ${label}`)
      }
      for (const [label, point] of Object.entries({
        steerTop: g.steerTop,
        stemBase: g.stemBase,
        bar: g.bar,
        hoods: g.hoods,
        drops: g.drops,
        saddleTail: model(g.saddle.x - 95, g.saddle.y - 20),
        saddleNose: model(g.saddle.x + 40, g.saddle.y + 20),
        pedal: g.pedal,
      })) {
        checkModel(point, label)
      }

      // Rider silhouette landmarks and head perimeter.
      for (const [label, point] of Object.entries({
        hip: r.hip,
        shoulder: r.shoulder,
        elbow: r.elbow,
        hand: r.hand,
        knee: r.knee,
        foot: r.foot,
        footTarget: r.footTarget,
        head: r.head,
      })) {
        checkModel(point, label)
      }
      checkModel(model(r.head.x, r.head.y + 35), 'head top')
      checkModel(model(r.head.x, r.head.y - 35), 'head bottom')
    })
  })
})
