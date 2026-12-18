import { describe, expect, it } from 'vitest'
import {
  CONTROL_SECTIONS,
  FRAME_PRESETS,
  LEGACY_DEFAULT_COCKPIT,
  LEGACY_DEFAULT_FRAME,
  calculateFit,
  clampParameter,
  cloneConfiguration,
  crankAngleFromPoint,
  createPresetConfiguration,
  formatParameter,
  getControl,
  getParameter,
  legacyFrameToMechanical,
  pointToSegmentDistance,
  saddlePlacementFromPoint,
  setParameter,
  torsoAngleFromPoint,
  withParameter,
} from '@/features/fitting/domain'
import type {
  BikeConfiguration,
  LegacyCockpitConfig,
  LegacyFrameConfig,
} from '@/features/fitting/domain'

const closeTo = (actual: number, expected: number, epsilon = 1e-8, label?: string) => {
  expect(Math.abs(actual - expected), label).toBeLessThan(epsilon)
}

/** Mechanical frame equivalent to a v1 editable frame (including partial overrides). */
const legacyFrame = (overrides: Partial<LegacyFrameConfig> = {}) =>
  legacyFrameToMechanical({ ...LEGACY_DEFAULT_FRAME, ...overrides })

/** Apply a v1 cockpit split (steerer + spacers) as a v2 unified cockpit. */
function setLegacyCockpit(
  configuration: BikeConfiguration,
  overrides: Partial<LegacyCockpitConfig> = {},
): void {
  const cockpit = { ...LEGACY_DEFAULT_COCKPIT, ...overrides }
  configuration.cockpit = {
    spacers: cockpit.steerer + cockpit.spacers,
    stemLen: cockpit.stemLen,
    stemAng: cockpit.stemAng,
    barReach: cockpit.barReach,
    barDrop: cockpit.barDrop,
  }
}

describe('fitting domain', () => {
  it('default configuration produces the expected frame anchors and a finite rider', () => {
    const fit = calculateFit(cloneConfiguration())
    expect(fit.frame.B).toEqual({ x: 0, y: 0 })
    closeTo(fit.frame.T.x, 390, 0.1)
    closeTo(fit.frame.T.y, 522, 0.1)
    closeTo(fit.frame.reach, fit.frame.T.x)
    closeTo(fit.frame.stack, fit.frame.T.y)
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
    configuration.frame = legacyFrame({ reach: 430 })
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
    const historical: Record<string, { stack: number; reach: number }> = {
      'madrid-470': { stack: 509.3, reach: 374.2 },
      'madrid-490': { stack: 518.4, reach: 381.1 },
      'madrid-510': { stack: 521.8, reach: 390.3 },
      'madrid-530': { stack: 542.5, reach: 389.3 },
      'rc500-m': { stack: 569, reach: 379 },
    }
    expect(FRAME_PRESETS).toHaveLength(5)
    for (const preset of FRAME_PRESETS) {
      const configuration = createPresetConfiguration(preset.id)
      const fit = calculateFit(configuration)
      expect(Number.isFinite(fit.metrics.wheelbase)).toBe(true)
      expect(Number.isFinite(fit.metrics.trail)).toBe(true)
      expect(Number.isFinite(fit.rider.kneeAng)).toBe(true)
      for (const [key, value] of Object.entries(preset.patch.frame)) {
        expect((configuration.frame as unknown as Record<string, number>)[key]).toBe(value)
      }
      const target = historical[preset.id]
      expect(Math.abs(fit.frame.stack - target.stack), `${preset.id} stack`).toBeLessThanOrEqual(0.1)
      expect(Math.abs(fit.frame.reach - target.reach), `${preset.id} reach`).toBeLessThanOrEqual(0.1)
    }

    const first = createPresetConfiguration('madrid-470')
    const second = createPresetConfiguration('madrid-470')
    first.frame.forkLen = 420
    expect(second.frame.forkLen).not.toBe(420)
  })

  it('parameter updates clamp values and remove floating-point step noise', () => {
    const configuration = cloneConfiguration()
    setParameter(configuration, 'frame.forkLen', 380.7000122070312)
    expect(configuration.frame.forkLen).toBe(380.7)
    setParameter(configuration, 'frame.forkLen', 999)
    expect(configuration.frame.forkLen).toBe(430)
    setParameter(configuration, 'frame.forkLen', 0)
    expect(configuration.frame.forkLen).toBe(350)
  })

  it('withParameter returns a new normalized configuration without mutating the input', () => {
    const original = cloneConfiguration()
    const snapshot = structuredClone(original)

    const updated = withParameter(original, 'frame.forkLen', 380.7000122070312)
    expect(updated).not.toBe(original)
    expect(updated.frame).not.toBe(original.frame)
    expect(updated.frame.forkLen).toBe(380.7)
    expect(original).toEqual(snapshot)
    expect(updated.saddle).toEqual(original.saddle)

    const clamped = withParameter(original, 'frame.forkLen', 999)
    expect(clamped.frame.forkLen).toBe(430)
    expect(original.frame.forkLen).toBe(370.9)

    const unchanged = withParameter(original, 'frame.forkLen', Number.NaN)
    expect(unchanged).toEqual(original)
    expect(unchanged).not.toBe(original)
  })

  it('control metadata, parameter lookup and formatting helpers stay consistent', () => {
    const configuration = cloneConfiguration()

    expect(CONTROL_SECTIONS).toHaveLength(3)
    const paths = CONTROL_SECTIONS.flatMap((section) => section.controls.map((control) => control.path))
    expect(paths).toHaveLength(23)
    expect(new Set(paths).size).toBe(23)
    expect(paths).not.toContain('frame.stack')
    expect(paths).not.toContain('frame.reach')
    expect(paths).not.toContain('cockpit.steerer')
    expect(paths).toEqual(
      expect.arrayContaining([
        'frame.downTubeLen',
        'frame.htLen',
        'frame.seatTube',
        'frame.forkLen',
        'frame.forkRake',
        'frame.hta',
        'frame.sta',
        'frame.cs',
        'frame.bbDrop',
        'cockpit.spacers',
      ]),
    )

    expect(getParameter(configuration, 'frame.forkLen')).toBe(370.9)
    expect(getParameter(configuration, 'frame.downTubeLen')).toBe(600.6)
    expect(getParameter(configuration, 'cockpit.spacers')).toBe(40)
    expect(getControl('frame.forkLen')).toMatchObject({ min: 350, max: 430, step: 0.1, unit: 'mm' })
    expect(getControl('frame.downTubeLen')).toMatchObject({
      min: 520,
      max: 700,
      step: 0.1,
      unit: 'mm',
      hasNote: true,
    })
    expect(getControl('frame.htLen')).toMatchObject({ min: 90, max: 220, hasNote: true })
    expect(getControl('cockpit.spacers')).toMatchObject({
      min: 0,
      max: 80,
      step: 1,
      unit: 'mm',
      hasNote: true,
    })
    expect(getControl('drivetrain.crankLen')?.options).toEqual([165, 170, 172.5, 175])
    expect(getControl('frame.seatTube')?.hasNote).toBe(true)

    expect(clampParameter('frame.forkLen', 999)).toBe(430)
    expect(clampParameter('frame.forkLen', 380.7000122070312)).toBe(380.7)
    expect(clampParameter('frame.forkLen', Number.NaN)).toBeNaN()

    expect(formatParameter(560.7, 0.1)).toBe('560.7')
    expect(formatParameter(522, 1)).toBe('522')
    expect(formatParameter(172.5, 0.5)).toBe('172.5')
    expect(formatParameter(165, 0.5)).toBe('165')
  })

  it('derives implied A2C and three-zone tire clearances for the default frame', () => {
    const fit = calculateFit(cloneConfiguration())
    const { clearance } = fit.frame
    expect(fit.frame.axialForkLength).toBeCloseTo(368.16, 2)
    expect(fit.frame.impliedA2C).toBeCloseTo(370.9, 2)
    expect(fit.frame.impliedA2C).toBeCloseTo(370.9, 6)
    expect(clearance.forkValid).toBe(true)
    expect(clearance.downTubeValid).toBe(true)
    expect(clearance.crownBelowAxle).toBe(false)
    expect(clearance.crownClearance).toBeCloseTo(30.9, 2)
    expect(clearance.crownOK).toBe(true)
    expect(clearance.downTubeClearance).toBeCloseTo(26.66, 2)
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

  it('keeps the fork crown fixed when htLen changes and derives Stack / Reach mechanically', () => {
    const before = calculateFit(cloneConfiguration())
    const configuration = withParameter(cloneConfiguration(), 'frame.htLen', 152)
    expect(configuration.frame.htLen).toBe(152)
    const after = calculateFit(configuration)
    const theta = (configuration.frame.hta * Math.PI) / 180
    const headDelta = 152 - 120

    expect(after.frame.HB).toEqual(before.frame.HB)
    expect(after.frame.junctions.forkCrown).toEqual(before.frame.junctions.forkCrown)
    expect(after.frame.front).toEqual(before.frame.front)
    closeTo(after.frame.stack - before.frame.stack, headDelta * Math.sin(theta), 1e-8)
    closeTo(after.frame.reach - before.frame.reach, -headDelta * Math.cos(theta), 1e-8)
    expect(after.frame.impliedA2C).toBeCloseTo(370.9, 6)
    expect(after.frame.clearance.crownClearance).toBeCloseTo(30.9, 6)
    expect(after.frame.clearance.crownOK).toBe(true)
    expect(after.frame.clearance.frameOK).toBe(true)
  })

  it('never passes crown clearance when the fork cannot form a valid blade', () => {
    const configuration = cloneConfiguration()
    configuration.frame.forkLen = 45
    const fit = calculateFit(configuration)
    expect(fit.frame.clearance.forkValid).toBe(false)
    expect(fit.frame.clearance.axialForkValid).toBe(false)
    expect(fit.frame.axialForkLength).toBe(0)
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

    const belowAxleConfig = cloneConfiguration()
    belowAxleConfig.frame.forkLen = 45.5
    const belowAxleFit = calculateFit(belowAxleConfig)

    const invalidForkConfig = cloneConfiguration()
    invalidForkConfig.frame.forkLen = 45
    const invalidForkFit = calculateFit(invalidForkConfig)

    const cases = [defaultFit, longHeadTubeFit, belowAxleFit, invalidForkFit]
    for (const fit of cases) {
      expect(fit.frame.clearance.crownClearance).toBeCloseTo(
        fit.frame.impliedA2C - wheelRadius,
        10,
      )
      expect(fit.frame.clearance.crownBelowAxle).toBe(fit.frame.HB.y <= fit.frame.front.y)
      expect(fit.frame.clearance.axialForkValid).toBe(
        fit.frame.clearance.forkValid && fit.frame.axialForkLength > 0,
      )
      expect(fit.frame.clearance.crownOK).toBe(
        fit.frame.clearance.axialForkValid &&
          !fit.frame.clearance.crownBelowAxle &&
          fit.frame.clearance.crownClearance >= 0,
      )
    }

    expect(defaultFit.frame.clearance.forkValid).toBe(true)
    expect(defaultFit.frame.clearance.axialForkValid).toBe(true)
    expect(defaultFit.frame.clearance.crownBelowAxle).toBe(false)
    expect(defaultFit.frame.clearance.crownOK).toBe(true)

    // Moving the head tube top keeps the fork crown fixed, so crown clearance is unchanged.
    expect(longHeadTubeFit.frame.clearance.axialForkValid).toBe(true)
    expect(longHeadTubeFit.frame.clearance.crownBelowAxle).toBe(false)
    expect(longHeadTubeFit.frame.clearance.crownClearance).toBeCloseTo(30.9, 6)
    expect(longHeadTubeFit.frame.clearance.crownOK).toBe(true)

    // A valid but very short fork still has an axial length, yet its crown sits below the axle plane.
    expect(belowAxleFit.frame.clearance.forkValid).toBe(true)
    expect(belowAxleFit.frame.axialForkLength).toBeGreaterThan(0)
    expect(belowAxleFit.frame.clearance.axialForkValid).toBe(true)
    expect(belowAxleFit.frame.HB.y).toBeLessThanOrEqual(belowAxleFit.frame.front.y)
    expect(belowAxleFit.frame.clearance.crownBelowAxle).toBe(true)
    expect(belowAxleFit.frame.clearance.crownClearance).toBeCloseTo(45.5 - wheelRadius, 6)
    expect(belowAxleFit.frame.clearance.crownOK).toBe(false)

    // forkLen <= |forkRake| zeroes the axial fork and fails every fork validity check.
    expect(invalidForkFit.frame.clearance.forkValid).toBe(false)
    expect(invalidForkFit.frame.axialForkLength).toBe(0)
    expect(invalidForkFit.frame.clearance.axialForkValid).toBe(false)
    expect(invalidForkFit.frame.clearance.crownBelowAxle).toBe(true)
    expect(invalidForkFit.frame.clearance.crownOK).toBe(false)
  })

  it('flags down-tube front-tire interference for a steep, short front end', () => {
    const configuration = cloneConfiguration()
    configuration.frame.downTubeLen = 520
    configuration.frame.htLen = 90
    configuration.frame.hta = 76
    configuration.frame.bbDrop = 90
    configuration.frame.forkLen = 430
    configuration.frame.forkRake = 45
    const fit = calculateFit(configuration)
    expect(fit.frame.clearance.crownClearance).toBeCloseTo(90, 6)
    expect(fit.frame.clearance.crownOK).toBe(true)
    expect(fit.frame.clearance.downTubeValid).toBe(true)
    expect(fit.frame.clearance.downTubeClearance).toBeLessThan(0)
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

  it('reproduces mechanical A2C and clearance values for every frame preset', () => {
    const expected = {
      'madrid-470': {
        impliedA2C: 376.6,
        crownClearance: 36.6,
        downTubeClearance: 35.64,
        rearSeatTubeClearance: 28.67,
      },
      'madrid-490': {
        impliedA2C: 370.6,
        crownClearance: 30.6,
        downTubeClearance: 28.17,
        rearSeatTubeClearance: 27.2,
      },
      'madrid-510': {
        impliedA2C: 370.7,
        crownClearance: 30.7,
        downTubeClearance: 26.57,
        rearSeatTubeClearance: 25.69,
      },
      'madrid-530': {
        impliedA2C: 370.6,
        crownClearance: 30.6,
        downTubeClearance: 25.7,
        rearSeatTubeClearance: 22.6,
      },
      'rc500-m': {
        impliedA2C: 388.9,
        crownClearance: 48.9,
        downTubeClearance: 43.1,
        rearSeatTubeClearance: 42.05,
      },
    } as const

    for (const preset of FRAME_PRESETS) {
      const fit = calculateFit(createPresetConfiguration(preset.id))
      const target = expected[preset.id as keyof typeof expected]
      closeTo(fit.frame.impliedA2C, target.impliedA2C, 1e-6, `${preset.id} impliedA2C`)
      closeTo(
        fit.frame.clearance.crownClearance,
        target.crownClearance,
        1e-6,
        `${preset.id} crownClearance`,
      )
      closeTo(
        fit.frame.clearance.downTubeClearance,
        target.downTubeClearance,
        0.01,
        `${preset.id} downTubeClearance`,
      )
      closeTo(
        fit.frame.clearance.rearSeatTubeClearance,
        target.rearSeatTubeClearance,
        0.01,
        `${preset.id} rearSeatTubeClearance`,
      )
      expect(fit.frame.clearance.frameOK, preset.id).toBe(true)
    }
  })

  it('derives Stack and Reach from pure mechanical frame fields without coupled-edit helpers', () => {
    const before = calculateFit(cloneConfiguration())
    const next = withParameter(cloneConfiguration(), 'frame.htLen', 160)
    expect(next.frame.htLen).toBe(160)
    expect(Object.prototype.hasOwnProperty.call(next.frame, 'stack')).toBe(false)
    expect(Object.prototype.hasOwnProperty.call(next.frame, 'reach')).toBe(false)

    const after = calculateFit(next)
    expect(after.frame.HB).toEqual(before.frame.HB)
    expect(after.frame.junctions.forkCrown).toEqual(before.frame.junctions.forkCrown)
    expect(after.frame.front).toEqual(before.frame.front)
    closeTo(after.frame.stack, 560.1834, 1e-3)
    closeTo(after.frame.reach, 377.9227, 1e-3)
    closeTo(after.frame.wheelbase, before.frame.wheelbase, 1e-9)
    closeTo(after.frame.trail, before.frame.trail, 1e-9)
    closeTo(after.frame.impliedA2C, before.frame.impliedA2C, 1e-9)
    expect(after.frame.clearance.frameOK).toBe(true)
  })

  it('clamps mechanical htLen edits through the shared parameter helpers', () => {
    expect(withParameter(cloneConfiguration(), 'frame.htLen', 999).frame.htLen).toBe(220)
    expect(withParameter(cloneConfiguration(), 'frame.htLen', 50).frame.htLen).toBe(90)
    const patched = cloneConfiguration()
    setParameter(patched, 'frame.htLen', 160)
    expect(patched.frame.htLen).toBe(160)
    const nan = withParameter(cloneConfiguration(), 'frame.htLen', Number.NaN)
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
    far.frame = legacyFrame({ reach: 430 })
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
    extreme.frame = legacyFrame({ reach: 350, hta: 76, seatTube: 430, sta: 78.8 })
    setLegacyCockpit(extreme, { steerer: 0, spacers: 0, stemLen: 70, stemAng: -25, barReach: 60 })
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
    configuration.frame = legacyFrame({ reach: 350, hta: 68 })
    setLegacyCockpit(configuration, {
      steerer: 0,
      spacers: 0,
      stemLen: 70,
      stemAng: -25,
      barReach: 60,
    })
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
    configuration.frame = legacyFrame({ stack: 620, reach: 350, hta: 68 })
    setLegacyCockpit(configuration, {
      steerer: 0,
      spacers: 0,
      stemLen: 70,
      stemAng: -25,
      barReach: 60,
    })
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
