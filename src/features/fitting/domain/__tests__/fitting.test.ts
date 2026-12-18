import { describe, expect, it } from 'vitest'
import {
  CONTROL_SECTIONS,
  FRAME_PRESETS,
  applyInteractiveParameter,
  calculateFit,
  clampParameter,
  cloneConfiguration,
  crankAngleFromPoint,
  createPresetConfiguration,
  formatParameter,
  getControl,
  getCoupledHeadTubeBounds,
  getParameter,
  pointToSegmentDistance,
  saddlePlacementFromPoint,
  setParameter,
  torsoAngleFromPoint,
  withParameter,
} from '@/features/fitting/domain'

const closeTo = (actual: number, expected: number, epsilon = 1e-8) => {
  expect(Math.abs(actual - expected)).toBeLessThan(epsilon)
}

describe('fitting domain', () => {
  it('default configuration produces the expected frame anchors and a finite rider', () => {
    const fit = calculateFit(cloneConfiguration())
    expect(fit.frame.B).toEqual({ x: 0, y: 0 })
    expect(fit.frame.T).toEqual({ x: 390, y: 522 })
    expect(fit.frame.rear.y).toBe(70)
    expect(fit.frame.front.y).toBe(70)
    closeTo(fit.frame.rear.x, -Math.sqrt(405 ** 2 - 70 ** 2))
    closeTo(Math.hypot(fit.frame.seatPostTop.x, fit.frame.seatPostTop.y), 521 + 180)
    for (const joint of ['hip', 'shoulder', 'elbow', 'hand', 'knee', 'foot', 'head'] as const) {
      expect(Number.isFinite(fit.rider[joint].x)).toBe(true)
      expect(Number.isFinite(fit.rider[joint].y)).toBe(true)
    }
  })

  it('seatpost exposure moves the saddle without changing frame geometry', () => {
    const beforeConfiguration = cloneConfiguration()
    const afterConfiguration = cloneConfiguration()
    afterConfiguration.saddle.saddleLen += 20
    const before = calculateFit(beforeConfiguration)
    const after = calculateFit(afterConfiguration)

    expect(after.frame.T).toEqual(before.frame.T)
    expect(after.frame.HB).toEqual(before.frame.HB)
    expect(after.frame.seatTop).toEqual(before.frame.seatTop)
    expect(after.frame.front).toEqual(before.frame.front)
    expect(after.metrics.wheelbase).toBe(before.metrics.wheelbase)
    closeTo(
      Math.hypot(
        after.frame.seatPostTop.x - before.frame.seatPostTop.x,
        after.frame.seatPostTop.y - before.frame.seatPostTop.y,
      ),
      20,
    )
  })

  it('positive setback moves the saddle backwards without changing its height', () => {
    const configuration = cloneConfiguration()
    const before = calculateFit(configuration)
    configuration.saddle.setback += 10
    const after = calculateFit(configuration)
    closeTo(after.frame.saddle.x, before.frame.saddle.x - 10)
    expect(after.frame.saddle.y).toBe(before.frame.saddle.y)
  })

  it('crank rotation preserves crank length and leaves the frame fixed', () => {
    const configuration = cloneConfiguration()
    const before = calculateFit(configuration)
    configuration.drivetrain.crankAngle = 90
    const after = calculateFit(configuration)
    closeTo(after.frame.pedal.x, 0)
    closeTo(after.frame.pedal.y, configuration.drivetrain.crankLen)
    closeTo(Math.hypot(after.frame.pedal.x, after.frame.pedal.y), configuration.drivetrain.crankLen)
    expect(after.frame.T).toEqual(before.frame.T)
    expect(after.frame.saddle).toEqual(before.frame.saddle)
  })

  it('arm reach and arm margin report the same reachability state', () => {
    const configuration = cloneConfiguration()
    configuration.frame.reach = 430
    configuration.cockpit.stemLen = 150
    configuration.cockpit.barReach = 100
    configuration.rider.torsoAng = 70
    configuration.rider.upperArm = 260
    configuration.rider.foreArm = 220
    const fit = calculateFit(configuration)
    expect(fit.rider.armOK).toBe(false)
    expect(fit.metrics.armMargin).toBeLessThan(0)
    expect(fit.rider.hand).not.toEqual(fit.rider.handTarget)
  })

  it('leg reach warning appears when the pedal is beyond inseam length', () => {
    const configuration = cloneConfiguration()
    configuration.rider.inseam = 720
    const fit = calculateFit(configuration)
    expect(fit.rider.legOK).toBe(false)
    expect(fit.rider.dLeg).toBeGreaterThan(configuration.rider.inseam)
  })

  it('saddle inverse calculation recovers saddle assembly parameters', () => {
    const configuration = cloneConfiguration()
    const fit = calculateFit(configuration)
    const placement = saddlePlacementFromPoint(configuration, fit.frame.saddle)
    closeTo(placement.saddleLen, configuration.saddle.saddleLen)
    closeTo(placement.setback, configuration.saddle.setback)
  })

  it('crank inverse calculation normalises angles and five-degree steps', () => {
    expect(crankAngleFromPoint({ x: 1, y: 0 })).toBe(0)
    expect(crankAngleFromPoint({ x: -1, y: 0 })).toBe(180)
    expect(crankAngleFromPoint({ x: 0, y: -1 })).toBe(270)
    expect(crankAngleFromPoint({ x: -0.1, y: -1 })).toBe(265)
  })

  it('torso inverse calculation recovers the shoulder angle around the hip', () => {
    for (const angle of [35, 70]) {
      const configuration = cloneConfiguration()
      configuration.rider.torsoAng = angle
      const fit = calculateFit(configuration)
      closeTo(torsoAngleFromPoint(fit.rider.hip, fit.rider.shoulder), angle)
    }
  })

  it('calculation does not mutate the configuration', () => {
    const configuration = cloneConfiguration()
    const snapshot = structuredClone(configuration)
    calculateFit(configuration)
    expect(configuration).toEqual(snapshot)
  })

  it('all presets produce finite geometry and independent configurations', () => {
    expect(FRAME_PRESETS).toHaveLength(5)
    for (const preset of FRAME_PRESETS) {
      const configuration = createPresetConfiguration(preset.id)
      const fit = calculateFit(configuration)
      expect(Number.isFinite(fit.metrics.wheelbase)).toBe(true)
      expect(Number.isFinite(fit.metrics.trail)).toBe(true)
      expect(Number.isFinite(fit.rider.kneeAng)).toBe(true)
      expect(configuration.frame.stack).toBe(preset.patch.frame.stack)
    }

    const first = createPresetConfiguration('madrid-470')
    const second = createPresetConfiguration('madrid-470')
    first.frame.stack = 600
    expect(second.frame.stack).not.toBe(600)
  })

  it('parameter updates clamp values and remove floating-point step noise', () => {
    const configuration = cloneConfiguration()
    setParameter(configuration, 'frame.stack', 560.7000122070312)
    expect(configuration.frame.stack).toBe(560.7)
    setParameter(configuration, 'frame.stack', 999)
    expect(configuration.frame.stack).toBe(620)
    setParameter(configuration, 'frame.stack', -10)
    expect(configuration.frame.stack).toBe(470)
  })

  it('withParameter returns a new normalized configuration without mutating the input', () => {
    const original = cloneConfiguration()
    const snapshot = structuredClone(original)

    const updated = withParameter(original, 'frame.stack', 560.7000122070312)
    expect(updated).not.toBe(original)
    expect(updated.frame).not.toBe(original.frame)
    expect(updated.frame.stack).toBe(560.7)
    expect(original).toEqual(snapshot)
    expect(updated.saddle).toEqual(original.saddle)

    const clamped = withParameter(original, 'frame.stack', 999)
    expect(clamped.frame.stack).toBe(620)
    expect(original.frame.stack).toBe(522)

    const unchanged = withParameter(original, 'frame.stack', Number.NaN)
    expect(unchanged).toEqual(original)
    expect(unchanged).not.toBe(original)
  })

  it('control metadata, parameter lookup and formatting helpers stay consistent', () => {
    const configuration = cloneConfiguration()

    expect(CONTROL_SECTIONS).toHaveLength(3)
    const paths = CONTROL_SECTIONS.flatMap((section) => section.controls.map((control) => control.path))
    expect(paths).toHaveLength(24)
    expect(new Set(paths).size).toBe(24)

    expect(getParameter(configuration, 'frame.stack')).toBe(522)
    expect(getControl('frame.stack')).toMatchObject({ min: 470, max: 620, step: 0.1, unit: 'mm' })
    expect(getControl('drivetrain.crankLen')?.options).toEqual([165, 170, 172.5, 175])
    expect(getControl('frame.seatTube')?.hasNote).toBe(true)
    expect(getControl('frame.htLen')?.hasNote).toBe(true)

    expect(clampParameter('frame.stack', 999)).toBe(620)
    expect(clampParameter('frame.stack', 560.7000122070312)).toBe(560.7)
    expect(clampParameter('frame.stack', Number.NaN)).toBeNaN()

    expect(formatParameter(560.7, 0.1)).toBe('560.7')
    expect(formatParameter(522, 1)).toBe('522')
    expect(formatParameter(172.5, 0.5)).toBe('172.5')
    expect(formatParameter(165, 0.5)).toBe('165')
  })

  it('derives implied A2C and three-zone tire clearances for the default frame', () => {
    const fit = calculateFit(cloneConfiguration())
    const { clearance } = fit.frame
    expect(fit.frame.axialForkLength).toBeCloseTo(368.12, 2)
    expect(fit.frame.impliedA2C).toBeCloseTo(370.86, 2)
    expect(fit.frame.impliedA2C).toBeCloseTo(370.8638, 3)
    expect(clearance.crownBelowAxle).toBe(false)
    expect(clearance.crownClearance).toBeCloseTo(30.86, 2)
    expect(clearance.crownOK).toBe(true)
    expect(clearance.downTubeClearance).toBeCloseTo(10.11, 2)
    expect(clearance.downTubeOK).toBe(true)
    expect(clearance.rearSeatTubeClearance).toBeCloseTo(25.69, 2)
    expect(clearance.rearSeatTubeOK).toBe(true)
    expect(clearance.rearTriangleValid).toBe(true)
    expect(clearance.frameOK).toBe(true)
  })

  it('computes point-to-segment distances and handles degenerate segments safely', () => {
    expect(pointToSegmentDistance({ x: 3, y: 4 }, { x: 0, y: 0 }, { x: 0, y: 0 })).toBe(5)
    expect(pointToSegmentDistance({ x: 2, y: 3 }, { x: 0, y: 0 }, { x: 4, y: 0 })).toBe(3)
    expect(pointToSegmentDistance({ x: -3, y: 4 }, { x: 0, y: 0 }, { x: 4, y: 0 })).toBe(5)
    expect(pointToSegmentDistance({ x: 7, y: 0 }, { x: 0, y: 0 }, { x: 4, y: 0 })).toBe(3)
  })

  it('flags crown interference for a literal htLen=152 while leaving stack and reach untouched', () => {
    const configuration = withParameter(cloneConfiguration(), 'frame.htLen', 152)
    expect(configuration.frame.stack).toBe(522)
    expect(configuration.frame.reach).toBe(390)
    const fit = calculateFit(configuration)
    expect(fit.frame.impliedA2C).toBeCloseTo(339.12, 2)
    expect(fit.frame.clearance.crownBelowAxle).toBe(false)
    expect(fit.frame.clearance.crownClearance).toBeCloseTo(-0.88, 2)
    expect(fit.frame.clearance.crownOK).toBe(false)
    expect(fit.frame.clearance.frameOK).toBe(false)
  })

  it('never passes crown clearance when the head tube extends past the axle axis', () => {
    const configuration = cloneConfiguration()
    configuration.frame.htLen = 520
    const fit = calculateFit(configuration)
    expect(fit.frame.axialForkLength).toBeLessThan(0)
    expect(fit.frame.clearance.crownBelowAxle).toBe(true)
    expect(fit.frame.clearance.crownClearance).toBeLessThan(0)
    expect(fit.frame.clearance.crownOK).toBe(false)
    expect(fit.frame.clearance.frameOK).toBe(false)
  })

  it('uses radial crown clearance, vertical crownBelowAxle and axialForkValid semantics', () => {
    const wheelRadius = 340
    const defaultConfig = cloneConfiguration()
    const defaultFit = calculateFit(defaultConfig)
    const longHeadTubeFit = calculateFit(withParameter(defaultConfig, 'frame.htLen', 152))

    const pastAxleConfig = cloneConfiguration()
    pastAxleConfig.frame.htLen = 520
    const pastAxleFit = calculateFit(pastAxleConfig)

    const axisLength = defaultFit.frame.axialForkLength + defaultConfig.frame.htLen
    const belowAxleConfig = cloneConfiguration()
    belowAxleConfig.frame.htLen = axisLength - 5
    const belowAxleFit = calculateFit(belowAxleConfig)

    const cases = [defaultFit, longHeadTubeFit, pastAxleFit, belowAxleFit]
    for (const fit of cases) {
      expect(fit.frame.clearance.crownClearance).toBeCloseTo(
        fit.frame.impliedA2C - wheelRadius,
        10,
      )
      expect(fit.frame.clearance.crownBelowAxle).toBe(fit.frame.HB.y <= fit.frame.front.y)
      expect(fit.frame.clearance.axialForkValid).toBe(fit.frame.axialForkLength > 0)
      expect(fit.frame.clearance.crownOK).toBe(
        fit.frame.clearance.axialForkValid &&
          !fit.frame.clearance.crownBelowAxle &&
          fit.frame.clearance.crownClearance >= 0,
      )
    }

    expect(defaultFit.frame.clearance.axialForkValid).toBe(true)
    expect(defaultFit.frame.clearance.crownBelowAxle).toBe(false)
    expect(defaultFit.frame.clearance.crownOK).toBe(true)

    // Between the tire limit and the axle plane the radial gap fails first.
    expect(longHeadTubeFit.frame.clearance.axialForkValid).toBe(true)
    expect(longHeadTubeFit.frame.clearance.crownBelowAxle).toBe(false)
    expect(longHeadTubeFit.frame.clearance.crownClearance).toBeCloseTo(-0.88, 2)
    expect(longHeadTubeFit.frame.clearance.crownOK).toBe(false)

    // Past the axle axis the crown is below the axle and axialForkValid fails.
    expect(pastAxleFit.frame.axialForkLength).toBeLessThanOrEqual(0)
    expect(pastAxleFit.frame.clearance.axialForkValid).toBe(false)
    expect(pastAxleFit.frame.clearance.crownBelowAxle).toBe(true)
    expect(pastAxleFit.frame.clearance.crownClearance).toBeCloseTo(
      pastAxleFit.frame.impliedA2C - wheelRadius,
      10,
    )
    expect(pastAxleFit.frame.clearance.crownOK).toBe(false)

    // Still above the axle axis (axialForkLength > 0), but HB sits below the axle plane.
    expect(belowAxleFit.frame.axialForkLength).toBeCloseTo(5, 6)
    expect(belowAxleFit.frame.clearance.axialForkValid).toBe(true)
    expect(belowAxleFit.frame.HB.y).toBeLessThanOrEqual(belowAxleFit.frame.front.y)
    expect(belowAxleFit.frame.clearance.crownBelowAxle).toBe(true)
    expect(belowAxleFit.frame.clearance.crownOK).toBe(false)
  })

  it('flags down-tube front-tire interference for a steep, short front end', () => {
    const configuration = cloneConfiguration()
    configuration.frame.stack = 510
    configuration.frame.reach = 350
    configuration.frame.hta = 76
    configuration.frame.bbDrop = 60
    configuration.frame.htLen = 100
    configuration.frame.forkRake = 40
    const fit = calculateFit(configuration)
    expect(fit.frame.clearance.crownClearance).toBeCloseTo(35.88, 2)
    expect(fit.frame.clearance.crownOK).toBe(true)
    expect(fit.frame.clearance.downTubeClearance).toBeCloseTo(-7.23, 2)
    expect(fit.frame.clearance.downTubeOK).toBe(false)
    expect(fit.frame.clearance.frameOK).toBe(false)
  })

  it('flags rear seat-tube interference for a slack seat angle and deep BB drop', () => {
    const configuration = cloneConfiguration()
    configuration.frame.cs = 390
    configuration.frame.bbDrop = 90
    configuration.frame.sta = 70
    const fit = calculateFit(configuration)
    expect(fit.frame.clearance.crownOK).toBe(true)
    expect(fit.frame.clearance.rearSeatTubeClearance).toBeCloseTo(-14.19, 2)
    expect(fit.frame.clearance.rearSeatTubeOK).toBe(false)
    expect(fit.frame.clearance.frameOK).toBe(false)
  })

  it('flags an invalid rear triangle when chainstay does not exceed BB drop', () => {
    const configuration = cloneConfiguration()
    configuration.frame.cs = 60
    configuration.frame.bbDrop = 70
    const fit = calculateFit(configuration)
    expect(fit.frame.clearance.rearTriangleValid).toBe(false)
    expect(fit.frame.clearance.frameOK).toBe(false)
  })

  it('reproduces literal A2C and clearance values for every frame preset', () => {
    const expected = {
      'madrid-470': {
        impliedA2C: 376.5704,
        crownClearance: 36.5704,
        downTubeClearance: 18.6957,
        rearSeatTubeClearance: 28.6721,
      },
      'madrid-490': {
        impliedA2C: 370.6331,
        crownClearance: 30.6331,
        downTubeClearance: 11.4542,
        rearSeatTubeClearance: 27.1951,
      },
      'madrid-510': {
        impliedA2C: 370.6557,
        crownClearance: 30.6557,
        downTubeClearance: 9.9978,
        rearSeatTubeClearance: 25.6901,
      },
      'madrid-530': {
        impliedA2C: 370.5895,
        crownClearance: 30.5895,
        downTubeClearance: 9.2262,
        rearSeatTubeClearance: 22.5967,
      },
      'rc500-m': {
        impliedA2C: 388.861,
        crownClearance: 48.861,
        downTubeClearance: 26.6951,
        rearSeatTubeClearance: 42.052,
      },
    } as const

    for (const preset of FRAME_PRESETS) {
      const fit = calculateFit(createPresetConfiguration(preset.id))
      const target = expected[preset.id as keyof typeof expected]
      expect(fit.frame.impliedA2C, preset.id).toBeCloseTo(target.impliedA2C, 3)
      expect(fit.frame.clearance.crownClearance, preset.id).toBeCloseTo(target.crownClearance, 3)
      expect(fit.frame.clearance.downTubeClearance, preset.id).toBeCloseTo(
        target.downTubeClearance,
        3,
      )
      expect(fit.frame.clearance.rearSeatTubeClearance, preset.id).toBeCloseTo(
        target.rearSeatTubeClearance,
        3,
      )
      expect(fit.frame.clearance.frameOK, preset.id).toBe(true)
    }
  })

  it('computes coupled head-tube bounds per preset while literal helpers stay uncoupled', () => {
    const cases = [
      [cloneConfiguration(), 220],
      [createPresetConfiguration('madrid-470'), 180],
      [createPresetConfiguration('madrid-490'), 218],
      [createPresetConfiguration('madrid-510'), 220],
      [createPresetConfiguration('madrid-530'), 220],
      [createPresetConfiguration('rc500-m'), 208],
    ] as const

    for (const [configuration, expectedMax] of cases) {
      const bounds = getCoupledHeadTubeBounds(configuration)
      expect(bounds.min).toBe(100)
      expect(bounds.max).toBe(expectedMax)
    }

    // Literal setters do not couple stack/reach.
    const literal = withParameter(cloneConfiguration(), 'frame.htLen', 220)
    expect(literal.frame.htLen).toBe(220)
    expect(literal.frame.stack).toBe(522)
    expect(literal.frame.reach).toBe(390)
    const patched = cloneConfiguration()
    setParameter(patched, 'frame.htLen', 220)
    expect(patched.frame.stack).toBe(522)
    expect(patched.frame.reach).toBe(390)
  })

  it('couples Stack and Reach when interactively editing head-tube length at fixed crown', () => {
    const before = calculateFit(cloneConfiguration())
    const next = applyInteractiveParameter(cloneConfiguration(), 'frame.htLen', 160)
    expect(next.frame.htLen).toBe(160)
    expect(next.frame.stack).toBe(560.1)
    expect(next.frame.reach).toBe(378)

    const after = calculateFit(next)
    expect(
      Math.hypot(after.frame.HB.x - before.frame.HB.x, after.frame.HB.y - before.frame.HB.y),
    ).toBeLessThanOrEqual(0.08)
    expect(Math.abs(after.frame.front.x - before.frame.front.x)).toBeLessThanOrEqual(0.08)
    expect(Math.abs(after.metrics.wheelbase - before.metrics.wheelbase)).toBeLessThanOrEqual(0.08)
    expect(Math.abs(after.metrics.trail - before.metrics.trail)).toBeLessThanOrEqual(0.08)
    expect(Math.abs(after.frame.impliedA2C - before.frame.impliedA2C)).toBeLessThanOrEqual(0.08)
    expect(after.frame.clearance.frameOK).toBe(true)
  })

  it('clamps interactive htLen edits to coupled bounds and leaves other paths literal', () => {
    expect(applyInteractiveParameter(cloneConfiguration(), 'frame.htLen', 999).frame.htLen).toBe(
      220,
    )
    expect(applyInteractiveParameter(cloneConfiguration(), 'frame.htLen', 50).frame.htLen).toBe(100)
    const madrid470 = createPresetConfiguration('madrid-470')
    expect(applyInteractiveParameter(madrid470, 'frame.htLen', 999).frame.htLen).toBe(180)
    expect(applyInteractiveParameter(madrid470, 'frame.htLen', 999).frame.stack).toBe(575.1)

    const literalStack = applyInteractiveParameter(
      applyInteractiveParameter(cloneConfiguration(), 'frame.htLen', 160),
      'frame.reach',
      400,
    )
    expect(literalStack.frame.htLen).toBe(160)
    expect(literalStack.frame.stack).toBe(560.1)
    expect(literalStack.frame.reach).toBe(400)

    const nan = applyInteractiveParameter(cloneConfiguration(), 'frame.htLen', Number.NaN)
    expect(nan).toEqual(cloneConfiguration())
    expect(nan).not.toBe(cloneConfiguration())
  })

  it('preserves exact leg and arm link lengths at every 5° crank position across default and all presets', () => {
    const configs = [
      cloneConfiguration(),
      ...FRAME_PRESETS.map((preset) => createPresetConfiguration(preset.id)),
    ]
    for (const baseConfig of configs) {
      const thigh = baseConfig.rider.inseam * 0.5
      const shin = baseConfig.rider.inseam * 0.5
      for (let crankAngle = 0; crankAngle < 360; crankAngle += 5) {
        const configuration = cloneConfiguration(baseConfig)
        configuration.drivetrain.crankAngle = crankAngle
        const fit = calculateFit(configuration)
        const hipKnee = Math.hypot(
          fit.rider.knee.x - fit.rider.hip.x,
          fit.rider.knee.y - fit.rider.hip.y,
        )
        const kneeFoot = Math.hypot(
          fit.rider.foot.x - fit.rider.knee.x,
          fit.rider.foot.y - fit.rider.knee.y,
        )
        expect(Math.abs(hipKnee - thigh), `hip-knee at ${crankAngle}°`).toBeLessThanOrEqual(1e-6)
        expect(Math.abs(kneeFoot - shin), `knee-foot at ${crankAngle}°`).toBeLessThanOrEqual(1e-6)

        if (fit.rider.legOK) {
          expect(fit.rider.foot, `foot at ${crankAngle}°`).toEqual(fit.rider.footTarget)
          expect(fit.rider.footGap).toBe(0)
          expect(fit.rider.legStatus).toBe('ok')
          expect(fit.rider.targetKneeAng).toBe(fit.rider.kneeAng)
        } else {
          expect(fit.rider.legStatus).toBe('too-far')
          expect(fit.rider.targetKneeAng).toBeNull()
          expect(fit.rider.footGap).toBeGreaterThan(0)
        }

        const shoulderElbow = Math.hypot(
          fit.rider.elbow.x - fit.rider.shoulder.x,
          fit.rider.elbow.y - fit.rider.shoulder.y,
        )
        const elbowHand = Math.hypot(
          fit.rider.hand.x - fit.rider.elbow.x,
          fit.rider.hand.y - fit.rider.elbow.y,
        )
        expect(Math.abs(shoulderElbow - configuration.rider.upperArm)).toBeLessThanOrEqual(1e-6)
        expect(Math.abs(elbowHand - configuration.rider.foreArm)).toBeLessThanOrEqual(1e-6)
      }
    }
  })

  it('reports the unreachable default 290° crank pose with foot gap and no target knee angle', () => {
    const configuration = cloneConfiguration()
    configuration.drivetrain.crankAngle = 290
    const fit = calculateFit(configuration)
    expect(fit.rider.legOK).toBe(false)
    expect(fit.rider.legStatus).toBe('too-far')
    expect(fit.rider.foot).not.toEqual(fit.rider.footTarget)
    expect(fit.rider.footGap).toBeCloseTo(38.03, 2)
    expect(fit.rider.targetKneeAng).toBeNull()
    expect(fit.rider.kneeAng).toBeCloseTo(180, 6)
    expect(fit.metrics.fullCycleLegOK).toBe(false)
    expect(fit.metrics.fullCycleLegMargin).toBeCloseTo(-38.03, 2)
  })

  it('reports signed arm reach margins for too-close and too-far hoods', () => {
    const reference = calculateFit(cloneConfiguration())
    const dx = reference.frame.hoods.x - reference.frame.hip.x
    const dy = reference.frame.hoods.y - reference.frame.hip.y
    const configuration = cloneConfiguration()
    configuration.rider.torso = Math.hypot(dx, dy) - 10.16
    configuration.rider.torsoAng = (Math.atan2(dy, dx) * 180) / Math.PI
    configuration.rider.upperArm = 380
    configuration.rider.foreArm = 220
    const closeFit = calculateFit(configuration)
    expect(closeFit.rider.dSH).toBeCloseTo(10.16, 4)
    expect(closeFit.rider.armOK).toBe(false)
    expect(closeFit.rider.armStatus).toBe('too-close')
    expect(closeFit.metrics.armMargin).toBeCloseTo(-149.84, 2)
    expect(closeFit.metrics.armExtensionReserve).toBeCloseTo(600 - closeFit.rider.dSH, 6)

    const far = cloneConfiguration()
    far.frame.reach = 430
    far.cockpit.stemLen = 150
    far.cockpit.barReach = 100
    far.rider.torsoAng = 70
    far.rider.upperArm = 260
    far.rider.foreArm = 220
    const farFit = calculateFit(far)
    expect(farFit.rider.armOK).toBe(false)
    expect(farFit.rider.armStatus).toBe('too-far')
    expect(farFit.metrics.armMargin).toBeLessThan(0)
    expect(farFit.metrics.armMargin).toBeCloseTo(260 + 220 - farFit.rider.dSH, 6)
  })

  it('keeps exact limb lengths on coincident shoulder/hood and hip/foot targets', () => {
    const reference = calculateFit(cloneConfiguration())
    const dx = reference.frame.hoods.x - reference.frame.hip.x
    const dy = reference.frame.hoods.y - reference.frame.hip.y
    const armConfiguration = cloneConfiguration()
    armConfiguration.rider.torso = Math.hypot(dx, dy)
    armConfiguration.rider.torsoAng = (Math.atan2(dy, dx) * 180) / Math.PI
    armConfiguration.rider.upperArm = 300
    armConfiguration.rider.foreArm = 300
    const armFit = calculateFit(armConfiguration)
    expect(armFit.rider.dSH).toBeLessThan(1e-6)
    expect(armFit.rider.armStatus).toBe('ok')
    expect(
      Math.hypot(
        armFit.rider.elbow.x - armFit.rider.shoulder.x,
        armFit.rider.elbow.y - armFit.rider.shoulder.y,
      ),
    ).toBeCloseTo(300, 6)
    expect(
      Math.hypot(
        armFit.rider.hand.x - armFit.rider.elbow.x,
        armFit.rider.hand.y - armFit.rider.elbow.y,
      ),
    ).toBeCloseTo(300, 6)
    // zero-distance fallback points downward deterministically
    expect(armFit.rider.elbow.y).toBeLessThan(armFit.rider.shoulder.y)

    const base = cloneConfiguration()
    const seatAngle = (90 * Math.PI) / 180
    const legConfiguration = cloneConfiguration()
    legConfiguration.frame.sta = 90
    legConfiguration.frame.seatTube = 0
    legConfiguration.saddle.saddleLen = 32
    legConfiguration.saddle.setback =
      -(32 * Math.cos(seatAngle)) - base.drivetrain.crankLen - 24
    legConfiguration.drivetrain.crankLen = base.drivetrain.crankLen
    legConfiguration.drivetrain.crankAngle = 0
    const legFit = calculateFit(legConfiguration)
    expect(legFit.rider.dLeg).toBeLessThan(1e-6)
    expect(legFit.rider.legOK).toBe(true)
    expect(legFit.rider.foot).toEqual(legFit.rider.footTarget)
    expect(
      Math.hypot(
        legFit.rider.knee.x - legFit.rider.hip.x,
        legFit.rider.knee.y - legFit.rider.hip.y,
      ),
    ).toBeCloseTo(410, 6)
    expect(
      Math.hypot(
        legFit.rider.foot.x - legFit.rider.knee.x,
        legFit.rider.foot.y - legFit.rider.knee.y,
      ),
    ).toBeCloseTo(410, 6)
    expect(legFit.rider.knee.y).toBeLessThan(legFit.rider.hip.y)
    expect(legFit.rider.foot.x).toBeCloseTo(18 + base.drivetrain.crankLen, 6)
    expect(legFit.rider.foot.y).toBeCloseTo(26, 6)
  })

  it('keeps the elbow branch continuous when the shoulder crosses the hand target', () => {
    const extreme = cloneConfiguration()
    extreme.frame.reach = 350
    extreme.frame.hta = 76
    extreme.cockpit.steerer = 0
    extreme.cockpit.spacers = 0
    extreme.cockpit.stemLen = 70
    extreme.cockpit.stemAng = -25
    extreme.cockpit.barReach = 60
    extreme.frame.seatTube = 430
    extreme.frame.sta = 78.8
    extreme.saddle.saddleLen = 80
    extreme.saddle.setback = -40
    extreme.rider.torsoAng = 0
    extreme.rider.upperArm = 340
    extreme.rider.foreArm = 340

    const fit540 = calculateFit({ ...extreme, rider: { ...extreme.rider, torso: 540 } })
    const fit545 = calculateFit({ ...extreme, rider: { ...extreme.rider, torso: 545 } })
    const jump = Math.hypot(
      fit545.rider.elbow.x - fit540.rider.elbow.x,
      fit545.rider.elbow.y - fit540.rider.elbow.y,
    )
    expect(jump).toBeLessThan(100)
    expect(fit540.rider.armOK).toBe(true)
    expect(fit545.rider.armOK).toBe(true)
  })

  it('clamps saddleLen before solving setback so vertical drags keep horizontal x', () => {
    const configuration = cloneConfiguration()
    const fit = calculateFit(configuration)
    const requested = { x: fit.frame.saddle.x, y: 1000 }
    const placement = saddlePlacementFromPoint(configuration, requested)
    expect(placement.saddleLen).toBe(320)
    expect(placement.setback).toBe(-12)
    const seatAngle = (configuration.frame.sta * Math.PI) / 180
    const achievedX =
      -(configuration.frame.seatTube + placement.saddleLen) * Math.cos(seatAngle) -
      placement.setback
    expect(Math.abs(achievedX - requested.x)).toBeLessThanOrEqual(1)
  })

  it('dead-zones and shortest-arc projects torso drags, and canonicalises crank angles', () => {
    const hip = { x: 100, y: 100 }
    expect(torsoAngleFromPoint(hip, { x: 105, y: 100 }, 42)).toBe(42)
    expect(torsoAngleFromPoint(hip, { x: 105, y: 100 })).toBe(25)

    const pointAt = (degrees: number, radius = 100) => ({
      x: hip.x + radius * Math.cos((degrees * Math.PI) / 180),
      y: hip.y + radius * Math.sin((degrees * Math.PI) / 180),
    })
    expect(torsoAngleFromPoint(hip, pointAt(40, 20))).toBeCloseTo(40, 6)
    expect(torsoAngleFromPoint(hip, pointAt(-170))).toBe(70)
    expect(torsoAngleFromPoint(hip, { x: hip.x - 100, y: hip.y })).toBe(70)
    expect(torsoAngleFromPoint(hip, pointAt(-10))).toBe(25)
    expect(torsoAngleFromPoint(hip, pointAt(150))).toBe(70)
    expect(torsoAngleFromPoint(hip, pointAt(-120))).toBe(25)

    const crankPointAt = (degrees: number, radius = 100) => ({
      x: radius * Math.cos((degrees * Math.PI) / 180),
      y: radius * Math.sin((degrees * Math.PI) / 180),
    })
    expect(crankAngleFromPoint({ x: 3, y: 4 }, 135)).toBe(135)
    expect(crankAngleFromPoint(crankPointAt(0), 90)).toBe(0)
    expect(crankAngleFromPoint(crankPointAt(359))).toBe(0)
    expect(crankAngleFromPoint(crankPointAt(-1))).toBe(0)
    expect(crankAngleFromPoint({ x: 2, y: -2 }, 90)).toBe(90)
  })

  it('unknown preset ids fall back to an independent default configuration', () => {
    const configuration = createPresetConfiguration('not-a-preset')
    expect(configuration).toEqual(cloneConfiguration())
    expect(configuration).not.toBe(cloneConfiguration())
  })

  it('arm reach fails when the hoods sit closer than the minimum two-link reach', () => {
    const configuration = cloneConfiguration()
    configuration.frame.reach = 350
    configuration.frame.hta = 68
    configuration.cockpit.steerer = 0
    configuration.cockpit.spacers = 0
    configuration.cockpit.stemLen = 70
    configuration.cockpit.stemAng = -25
    configuration.cockpit.barReach = 60
    configuration.rider.torso = 640
    configuration.rider.torsoAng = 0
    configuration.rider.upperArm = 380
    configuration.rider.foreArm = 220

    const fit = calculateFit(configuration)
    const { shoulder, elbow, hand, handTarget } = fit.rider
    const minReach = Math.abs(configuration.rider.upperArm - configuration.rider.foreArm)
    const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
      Math.hypot(a.x - b.x, a.y - b.y)
    const angleFromShoulder = (point: { x: number; y: number }) =>
      Math.atan2(point.y - shoulder.y, point.x - shoulder.x)
    const targetAngle = angleFromShoulder(handTarget)

    expect(fit.rider.dSH).toBeLessThan(minReach - 1e-6)
    expect(fit.rider.armOK).toBe(false)
    expect(fit.rider.hand).not.toEqual(handTarget)
    // Hand clamps to the minimum reachable radius, elbow stays collinear at exact link lengths.
    expect(distance(shoulder, hand)).toBeCloseTo(minReach, 10)
    expect(distance(shoulder, elbow)).toBeCloseTo(configuration.rider.upperArm, 10)
    expect(distance(elbow, hand)).toBeCloseTo(configuration.rider.foreArm, 10)
    expect(angleFromShoulder(hand)).toBeCloseTo(targetAngle, 10)
    expect(angleFromShoulder(elbow)).toBeCloseTo(targetAngle, 10)
    expect(Number.isFinite(fit.rider.elbowAng)).toBe(true)
  })

  it('folds the elbow behind the shoulder when the forearm is the longer link', () => {
    const configuration = cloneConfiguration()
    configuration.frame.stack = 620
    configuration.frame.reach = 350
    configuration.frame.hta = 68
    configuration.cockpit.steerer = 0
    configuration.cockpit.spacers = 0
    configuration.cockpit.stemLen = 70
    configuration.cockpit.stemAng = -25
    configuration.cockpit.barReach = 60
    configuration.rider.torso = 640
    configuration.rider.torsoAng = 0
    configuration.rider.upperArm = 220
    configuration.rider.foreArm = 340

    const fit = calculateFit(configuration)
    const { shoulder, elbow, hand } = fit.rider
    const minReach = Math.abs(configuration.rider.upperArm - configuration.rider.foreArm)
    const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
      Math.hypot(a.x - b.x, a.y - b.y)

    expect(fit.rider.dSH).toBeLessThan(minReach - 1e-6)
    expect(fit.rider.armOK).toBe(false)
    expect(distance(shoulder, hand)).toBeCloseTo(minReach, 10)
    expect(distance(shoulder, elbow)).toBeCloseTo(configuration.rider.upperArm, 10)
    expect(distance(elbow, hand)).toBeCloseTo(configuration.rider.foreArm, 10)
    // With forearm > upperArm, the folded elbow sits on the opposite side of the shoulder.
    expect((elbow.x - shoulder.x) * (hand.x - shoulder.x) + (elbow.y - shoulder.y) * (hand.y - shoulder.y)).toBeLessThan(0)
    expect(Number.isFinite(fit.rider.elbowAng)).toBe(true)
  })

  it('coincident shoulder and hoods keep arm joints and angles finite', () => {
    const configuration = cloneConfiguration()
    const base = calculateFit(configuration)
    const dx = base.frame.hoods.x - base.frame.hip.x
    const dy = base.frame.hoods.y - base.frame.hip.y
    configuration.rider.torso = Math.hypot(dx, dy)
    configuration.rider.torsoAng = (Math.atan2(dy, dx) * 180) / Math.PI
    configuration.rider.upperArm = 300
    configuration.rider.foreArm = 300

    const fit = calculateFit(configuration)
    expect(fit.rider.dSH).toBeLessThan(1e-6)
    for (const joint of ['shoulder', 'elbow', 'hand'] as const) {
      expect(Number.isFinite(fit.rider[joint].x)).toBe(true)
      expect(Number.isFinite(fit.rider[joint].y)).toBe(true)
    }
    expect(Number.isFinite(fit.rider.elbowAng)).toBe(true)
  })
})
