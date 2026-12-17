import { describe, expect, it } from 'vitest'
import {
  CONTROL_SECTIONS,
  FRAME_PRESETS,
  calculateFit,
  clampParameter,
  cloneConfiguration,
  crankAngleFromPoint,
  createPresetConfiguration,
  formatParameter,
  getControl,
  getParameter,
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
    expect(getControl('frame.htLen')?.hasNote).toBeUndefined()

    expect(clampParameter('frame.stack', 999)).toBe(620)
    expect(clampParameter('frame.stack', 560.7000122070312)).toBe(560.7)
    expect(clampParameter('frame.stack', Number.NaN)).toBeNaN()

    expect(formatParameter(560.7, 0.1)).toBe('560.7')
    expect(formatParameter(522, 1)).toBe('522')
    expect(formatParameter(172.5, 0.5)).toBe('172.5')
    expect(formatParameter(165, 0.5)).toBe('165')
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
