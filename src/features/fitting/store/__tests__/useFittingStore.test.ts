import { beforeEach, describe, expect, it } from 'vitest'
import {
  LEGACY_DEFAULT_COCKPIT,
  LEGACY_DEFAULT_FRAME,
  calculateFit,
  cloneConfiguration,
  createPresetConfiguration,
  withParameter,
} from '@/features/fitting/domain'
import type { BikeConfiguration, LegacyCockpitConfig, LegacyFrameConfig } from '@/features/fitting/domain'
import {
  FITTING_STORE_KEY,
  MAX_HISTORY,
  getInitialFittingState,
  useFittingStore,
} from '../useFittingStore'

function resetStore() {
  localStorage.removeItem(FITTING_STORE_KEY)
  useFittingStore.setState(getInitialFittingState())
  localStorage.removeItem(FITTING_STORE_KEY)
}

const closeTo = (actual: number, expected: number, epsilon = 0.1) => {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(epsilon)
}

const HISTORICAL_LEGACY_FRAME: Record<string, Partial<LegacyFrameConfig>> = {
  'madrid-490': { stack: 518.4, reach: 381.1, hta: 71.5, sta: 75, seatTube: 516, cs: 405, htLen: 120 },
  'madrid-510': { stack: 521.8, reach: 390.3, hta: 72.5, sta: 74.5, seatTube: 521, cs: 405, htLen: 120 },
  'madrid-530': { stack: 542.5, reach: 389.3, hta: 73, sta: 73.5, seatTube: 542, cs: 405, htLen: 140 },
}

const HISTORICAL_LEGACY_COCKPIT: Record<string, Partial<LegacyCockpitConfig>> = {
  'madrid-490': { stemLen: 90 },
  'madrid-510': { stemLen: 105 },
  'madrid-530': { stemLen: 120 },
}

function legacyConfiguration(
  presetId: keyof typeof HISTORICAL_LEGACY_FRAME,
  overrides: {
    frame?: Partial<LegacyFrameConfig>
    cockpit?: Partial<LegacyCockpitConfig>
    rider?: Partial<BikeConfiguration['rider']>
    saddle?: Partial<BikeConfiguration['saddle']>
    drivetrain?: Partial<BikeConfiguration['drivetrain']>
  } = {},
) {
  const base = cloneConfiguration()
  const frame: LegacyFrameConfig = {
    ...LEGACY_DEFAULT_FRAME,
    ...HISTORICAL_LEGACY_FRAME[presetId],
    ...overrides.frame,
  }
  const cockpit: LegacyCockpitConfig = {
    ...LEGACY_DEFAULT_COCKPIT,
    ...HISTORICAL_LEGACY_COCKPIT[presetId],
    ...overrides.cockpit,
  }
  return {
    frame,
    cockpit,
    saddle: { ...base.saddle, ...overrides.saddle },
    drivetrain: { ...base.drivetrain, ...overrides.drivetrain },
    rider: { ...base.rider, ...overrides.rider },
  }
}

describe('useFittingStore', () => {
  beforeEach(() => {
    resetStore()
  })

  it('clamps values, marks custom and records undo history', () => {
    useFittingStore.getState().setParameterValue('frame.htLen', 999)
    let state = useFittingStore.getState()
    expect(state.configuration.frame.htLen).toBe(220)
    expect(state.selectedPreset).toBe('custom')
    expect(state.history.past).toHaveLength(1)
    expect(state.history.past[0].configuration.frame.htLen).toBe(120)
    expect(state.history.past[0].selectedPreset).toBe('custom')

    // No-op and non-finite updates never add history entries.
    useFittingStore.getState().setParameterValue('frame.htLen', 999)
    useFittingStore.getState().setParameterValue('frame.htLen', Number.NaN)
    expect(useFittingStore.getState().history.past).toHaveLength(1)

    // recordHistory: false updates state without pushing undo history.
    useFittingStore
      .getState()
      .setParameterValue('frame.downTubeLen', 620, { recordHistory: false })
    state = useFittingStore.getState()
    expect(state.configuration.frame.downTubeLen).toBe(620)
    expect(state.history.past).toHaveLength(1)

    useFittingStore
      .getState()
      .setParameterValue('frame.downTubeLen', 620.7000122070312, { recordHistory: false })
    expect(useFittingStore.getState().configuration.frame.downTubeLen).toBe(620.7)
  })

  it('selects presets while preserving the rider measurements', () => {
    useFittingStore.getState().setParameterValue('rider.torso', 600)
    useFittingStore.getState().setParameterValue('rider.torsoAng', 42)
    useFittingStore.getState().setParameterValue('rider.inseam', 850)
    useFittingStore.getState().setParameterValue('saddle.saddleLen', 230)
    useFittingStore.getState().setParameterValue('drivetrain.crankLen', 175)
    const historyBefore = useFittingStore.getState().history.past.length

    useFittingStore.getState().selectPreset('madrid-470')
    const state = useFittingStore.getState()
    const preset = createPresetConfiguration('madrid-470')

    expect(state.selectedPreset).toBe('madrid-470')
    expect(state.configuration.frame).toEqual(preset.frame)
    expect(state.configuration.saddle).toEqual(preset.saddle)
    expect(state.configuration.cockpit).toEqual(preset.cockpit)
    expect(state.configuration.drivetrain).toEqual(preset.drivetrain)
    expect(state.configuration.rider).toEqual({
      torso: 600,
      torsoAng: 42,
      upperArm: 335,
      foreArm: 305,
      inseam: 850,
    })
    expect(state.history.past).toHaveLength(historyBefore + 1)
    expect(state.history.past.at(-1)?.configuration.saddle.saddleLen).toBe(230)

    useFittingStore.getState().undo()
    expect(useFittingStore.getState().configuration.saddle.saddleLen).toBe(230)
    expect(useFittingStore.getState().configuration.rider.torso).toBe(600)
    expect(useFittingStore.getState().selectedPreset).toBe('custom')

    useFittingStore.getState().selectPreset('rc500-m')
    expect(useFittingStore.getState().configuration.rider.torso).toBe(600)
    closeTo(calculateFit(useFittingStore.getState().configuration).frame.stack, 569, 0.1)

    const historyBeforeCustom = useFittingStore.getState().history.past.length
    useFittingStore.getState().selectPreset('custom')
    const customState = useFittingStore.getState()
    expect(customState.selectedPreset).toBe('custom')
    closeTo(calculateFit(customState.configuration).frame.stack, 569, 0.1)
    expect(customState.history.past).toHaveLength(historyBeforeCustom)
  })

  it('coalesces a continuous batch drag into a single undo entry', () => {
    useFittingStore.getState().beginBatch()
    useFittingStore.getState().applyBatchParameters([{ path: 'saddle.saddleLen', value: 220 }])
    useFittingStore.getState().applyBatchParameters([
      { path: 'saddle.saddleLen', value: 230 },
      { path: 'saddle.setback', value: -10 },
    ])

    const mid = useFittingStore.getState()
    expect(mid.history.past).toHaveLength(0)
    expect(mid.configuration.saddle.saddleLen).toBe(230)
    expect(mid.configuration.saddle.setback).toBe(-10)

    // A second beginBatch must not overwrite the pre-gesture snapshot.
    useFittingStore.getState().beginBatch()
    useFittingStore.getState().applyBatchParameters([{ path: 'saddle.saddleLen', value: 240 }])
    useFittingStore.getState().commitBatch()

    const state = useFittingStore.getState()
    expect(state.history.past).toHaveLength(1)
    expect(state.history.past[0].configuration.saddle.saddleLen).toBe(180)
    expect(state.history.past[0].configuration.saddle.setback).toBe(25)
    expect(state.batchStart).toBeNull()
    expect(state.selectedPreset).toBe('custom')

    useFittingStore.getState().undo()
    expect(useFittingStore.getState().configuration.saddle.saddleLen).toBe(180)
    expect(useFittingStore.getState().configuration.saddle.setback).toBe(25)

    useFittingStore.getState().redo()
    expect(useFittingStore.getState().configuration.saddle.saddleLen).toBe(240)
    expect(useFittingStore.getState().configuration.saddle.setback).toBe(-10)

    const historyLength = useFittingStore.getState().history.past.length
    useFittingStore.getState().beginBatch()
    useFittingStore.getState().commitBatch()
    expect(useFittingStore.getState().history.past).toHaveLength(historyLength)
  })

  it('coalesces setParameterValue calls made during a batch and handles standalone multi-updates', () => {
    useFittingStore.getState().beginBatch()
    useFittingStore.getState().setParameterValue('frame.htLen', 140)
    useFittingStore.getState().setParameterValue('frame.htLen', 160)
    useFittingStore.getState().commitBatch()

    expect(useFittingStore.getState().history.past).toHaveLength(1)
    expect(useFittingStore.getState().history.past[0].configuration.frame.htLen).toBe(120)
    expect(useFittingStore.getState().configuration.frame.htLen).toBe(160)

    useFittingStore.getState().applyBatchParameters([
      { path: 'cockpit.spacers', value: 20 },
      { path: 'drivetrain.crankAngle', value: 15 },
    ])
    expect(useFittingStore.getState().history.past).toHaveLength(2)
    expect(useFittingStore.getState().configuration.cockpit.spacers).toBe(20)
    expect(useFittingStore.getState().configuration.drivetrain.crankAngle).toBe(15)
  })

  it('records no history when a drag returns to its starting configuration', () => {
    useFittingStore.getState().selectPreset('madrid-510')
    const before = useFittingStore.getState()
    expect(before.history.past).toHaveLength(1)
    expect(before.selectedPreset).toBe('madrid-510')
    const startingHtLen = before.configuration.frame.htLen

    useFittingStore.getState().beginBatch()
    useFittingStore.getState().applyBatchParameters([{ path: 'frame.htLen', value: 140 }])
    expect(useFittingStore.getState().configuration.frame.htLen).toBe(140)
    useFittingStore
      .getState()
      .applyBatchParameters([{ path: 'frame.htLen', value: startingHtLen }])
    useFittingStore.getState().commitBatch()

    const after = useFittingStore.getState()
    expect(after.configuration).toEqual(before.configuration)
    expect(after.selectedPreset).toBe('madrid-510')
    expect(after.history.past).toHaveLength(1)
    expect(after.history.future).toHaveLength(0)
    expect(after.batchStart).toBeNull()
  })

  it('applies step-by-step htLen batch updates identically to a single jump', () => {
    const baseFit = calculateFit(cloneConfiguration())
    useFittingStore.getState().beginBatch()
    for (let htLen = 121; htLen <= 160; htLen += 1) {
      useFittingStore.getState().applyBatchParameters([{ path: 'frame.htLen', value: htLen }])
    }
    const mid = useFittingStore.getState()
    expect(mid.batchStart).not.toBeNull()
    expect(mid.history.past).toHaveLength(0)
    expect(mid.configuration.frame.htLen).toBe(160)
    expect(mid.configuration.frame.forkLen).toBe(cloneConfiguration().frame.forkLen)
    const midFit = calculateFit(mid.configuration)
    closeTo(midFit.frame.stack, 560.1834, 1e-3)
    closeTo(midFit.frame.reach, 377.9227, 1e-3)
    expect(midFit.frame.HB).toEqual(baseFit.frame.HB)
    expect(midFit.frame.junctions.forkCrown).toEqual(baseFit.frame.junctions.forkCrown)
    expect(midFit.frame.front).toEqual(baseFit.frame.front)
    expect(midFit.frame.wheelbase).toBeCloseTo(baseFit.frame.wheelbase, 9)
    expect(midFit.frame.trail).toBeCloseTo(baseFit.frame.trail, 9)
    expect(midFit.frame.impliedA2C).toBeCloseTo(baseFit.frame.impliedA2C, 9)
    expect(mid.configuration).toEqual(
      withParameter(cloneConfiguration(), 'frame.htLen', 160),
    )
    expect(mid.configuration.saddle).toEqual(cloneConfiguration().saddle)

    useFittingStore.getState().commitBatch()
    const committed = useFittingStore.getState()
    expect(committed.batchStart).toBeNull()
    expect(committed.history.past).toHaveLength(1)
    expect(committed.history.past[0].configuration.frame.htLen).toBe(120)

    const jumped = (() => {
      useFittingStore.setState(getInitialFittingState())
      useFittingStore.getState().setParameterValue('frame.htLen', 160)
      return useFittingStore.getState().configuration
    })()
    expect(jumped).toEqual(mid.configuration)

    useFittingStore.setState(getInitialFittingState())
    useFittingStore.getState().setParameterValue('frame.htLen', 160)
    useFittingStore.getState().undo()
    const undone = useFittingStore.getState()
    expect(undone.configuration.frame.htLen).toBe(120)
    closeTo(calculateFit(undone.configuration).frame.stack, 522.0347, 1e-3)
    closeTo(calculateFit(undone.configuration).frame.reach, 389.951, 1e-3)
  })

  it('keeps step-by-step htLen setParameterValue calls in a batch drift-free', () => {
    useFittingStore.getState().beginBatch()
    for (let htLen = 121; htLen <= 160; htLen += 1) {
      useFittingStore.getState().setParameterValue('frame.htLen', htLen)
    }
    const mid = useFittingStore.getState()
    expect(mid.history.past).toHaveLength(0)
    closeTo(calculateFit(mid.configuration).frame.stack, 560.1834, 1e-3)
    closeTo(calculateFit(mid.configuration).frame.reach, 377.9227, 1e-3)
    expect(mid.configuration.frame.htLen).toBe(160)

    useFittingStore.getState().commitBatch()
    expect(useFittingStore.getState().history.past).toHaveLength(1)
  })

  it('restores the exact starting snapshot and preset id when htLen returns to start', () => {
    useFittingStore.getState().selectPreset('madrid-490')
    const before = useFittingStore.getState()
    expect(before.history.past).toHaveLength(1)
    const startingConfiguration = before.configuration

    useFittingStore.getState().beginBatch()
    for (let htLen = 121; htLen <= 150; htLen += 1) {
      useFittingStore.getState().applyBatchParameters([{ path: 'frame.htLen', value: htLen }])
    }
    expect(useFittingStore.getState().configuration.frame.htLen).toBe(150)
    expect(useFittingStore.getState().selectedPreset).toBe('custom')

    useFittingStore.getState().applyBatchParameters([{ path: 'frame.htLen', value: 120 }])
    expect(useFittingStore.getState().configuration).toEqual(startingConfiguration)
    useFittingStore.getState().commitBatch()

    const after = useFittingStore.getState()
    expect(after.configuration).toEqual(startingConfiguration)
    expect(after.selectedPreset).toBe('madrid-490')
    expect(after.history.past).toHaveLength(1)
    expect(after.history.future).toHaveLength(0)
    expect(after.batchStart).toBeNull()
  })

  it('reverts htLen and derived Stack/Reach atomically with one undo entry', () => {
    useFittingStore.getState().setParameterValue('frame.htLen', 160)
    let state = useFittingStore.getState()
    expect(state.configuration.frame.htLen).toBe(160)
    closeTo(calculateFit(state.configuration).frame.stack, 560.1834, 1e-3)
    closeTo(calculateFit(state.configuration).frame.reach, 377.9227, 1e-3)
    expect(state.history.past).toHaveLength(1)
    expect(state.history.past[0].configuration.frame.htLen).toBe(120)

    useFittingStore.getState().undo()
    state = useFittingStore.getState()
    expect(state.configuration.frame.htLen).toBe(120)
    closeTo(calculateFit(state.configuration).frame.stack, 522.0347, 1e-3)
    closeTo(calculateFit(state.configuration).frame.reach, 389.951, 1e-3)
    expect(state.history.past).toHaveLength(0)
  })

  it('loads mechanical htLen configurations without touching the fork crown or wheelbase', () => {
    const base = calculateFit(cloneConfiguration())
    const edited = withParameter(cloneConfiguration(), 'frame.htLen', 220)
    useFittingStore.getState().loadConfiguration(edited)
    const state = useFittingStore.getState()
    expect(state.configuration.frame.htLen).toBe(220)
    const fit = calculateFit(state.configuration)
    expect(fit.frame.HB).toEqual(base.frame.HB)
    expect(fit.frame.junctions.forkCrown).toEqual(base.frame.junctions.forkCrown)
    expect(fit.frame.front).toEqual(base.frame.front)
    expect(fit.frame.wheelbase).toBeCloseTo(base.frame.wheelbase, 9)
    expect(fit.frame.stack).toBeGreaterThan(base.frame.stack)
    expect(fit.frame.reach).toBeLessThan(base.frame.reach)
  })

  it('commits a different owner batch before starting a new owner batch', () => {
    useFittingStore.getState().beginBatch('numeric:frame.htLen')
    useFittingStore.getState().setParameterValue('frame.htLen', 140)
    expect(useFittingStore.getState().batchOwner).toBe('numeric:frame.htLen')

    useFittingStore.getState().beginBatch('slider:frame.htLen')
    let state = useFittingStore.getState()
    expect(state.batchOwner).toBe('slider:frame.htLen')
    expect(state.batchStart?.configuration.frame.htLen).toBe(140)
    expect(state.history.past).toHaveLength(1)
    expect(state.history.past[0].configuration.frame.htLen).toBe(120)

    useFittingStore.getState().applyBatchParameters([{ path: 'frame.htLen', value: 160 }])
    // A stale owner cannot commit or clear the active slider batch.
    useFittingStore.getState().commitBatch('numeric:frame.htLen')
    state = useFittingStore.getState()
    expect(state.batchOwner).toBe('slider:frame.htLen')
    expect(state.batchStart).not.toBeNull()
    expect(state.configuration.frame.htLen).toBe(160)

    useFittingStore.getState().commitBatch('slider:frame.htLen')
    state = useFittingStore.getState()
    expect(state.batchStart).toBeNull()
    expect(state.batchOwner).toBeNull()
    expect(state.history.past).toHaveLength(2)
    expect(state.history.past[1].configuration.frame.htLen).toBe(140)
    closeTo(calculateFit(state.configuration).frame.stack, 560.1834, 1e-3)
  })

  it('preserves unrelated updates when frame.htLen appears in a batch', () => {
    useFittingStore.getState().beginBatch()
    useFittingStore.getState().applyBatchParameters([
      { path: 'saddle.setback', value: 50 },
      { path: 'frame.htLen', value: 160 },
    ])
    let state = useFittingStore.getState()
    expect(state.configuration.saddle.setback).toBe(50)
    expect(state.configuration.frame.htLen).toBe(160)
    closeTo(calculateFit(state.configuration).frame.stack, 560.1834, 1e-3)
    closeTo(calculateFit(state.configuration).frame.reach, 377.9227, 1e-3)

    useFittingStore.getState().applyBatchParameters([{ path: 'saddle.setback', value: 40 }])
    useFittingStore.getState().setParameterValue('frame.htLen', 150)
    state = useFittingStore.getState()
    expect(state.configuration.saddle.setback).toBe(40)
    expect(state.configuration.frame.htLen).toBe(150)
    const expectedFit = calculateFit(withParameter(cloneConfiguration(), 'frame.htLen', 150))
    closeTo(calculateFit(state.configuration).frame.stack, expectedFit.frame.stack, 1e-9)
    closeTo(calculateFit(state.configuration).frame.reach, expectedFit.frame.reach, 1e-9)
  })

  it('restores the exact pre-edit snapshot without history when cancelBatch matches the owner', () => {
    useFittingStore.getState().selectPreset('madrid-490')
    const before = useFittingStore.getState().configuration
    const historyBefore = useFittingStore.getState().history.past.length

    useFittingStore.getState().beginBatch('numeric:frame.htLen')
    useFittingStore.getState().setParameterValue('frame.htLen', 160)
    expect(useFittingStore.getState().configuration.frame.htLen).toBe(160)
    expect(useFittingStore.getState().selectedPreset).toBe('custom')

    useFittingStore.getState().cancelBatch('slider:frame.htLen')
    expect(useFittingStore.getState().batchStart).not.toBeNull()
    expect(useFittingStore.getState().configuration.frame.htLen).toBe(160)

    useFittingStore.getState().cancelBatch('numeric:frame.htLen')
    const state = useFittingStore.getState()
    expect(state.configuration).toEqual(before)
    expect(state.selectedPreset).toBe('madrid-490')
    expect(state.history.past).toHaveLength(historyBefore)
    expect(state.history.future).toHaveLength(0)
    expect(state.batchStart).toBeNull()
    expect(state.batchOwner).toBeNull()
  })

  it('preserves selectedPreset when editing only rider parameters', () => {
    useFittingStore.getState().selectPreset('madrid-510')
    useFittingStore.getState().setParameterValue('rider.torso', 600)
    expect(useFittingStore.getState().selectedPreset).toBe('madrid-510')
    useFittingStore.getState().setParameterValue('rider.inseam', 850)
    expect(useFittingStore.getState().selectedPreset).toBe('madrid-510')

    useFittingStore.getState().beginBatch()
    useFittingStore.getState().applyBatchParameters([
      { path: 'rider.upperArm', value: 350 },
      { path: 'rider.foreArm', value: 320 },
    ])
    useFittingStore.getState().commitBatch()
    expect(useFittingStore.getState().selectedPreset).toBe('madrid-510')

    useFittingStore.getState().beginBatch()
    useFittingStore.getState().applyBatchParameters([
      { path: 'rider.torsoAng', value: 42 },
      { path: 'frame.downTubeLen', value: 620 },
    ])
    expect(useFittingStore.getState().selectedPreset).toBe('custom')
    useFittingStore.getState().commitBatch()
  })

  it('reconciles mismatched preset ids on loadConfiguration', () => {
    const defaultConfig = cloneConfiguration()
    useFittingStore.getState().loadConfiguration(defaultConfig, { presetId: 'madrid-510' })
    let state = useFittingStore.getState()
    expect(state.selectedPreset).toBe('custom')
    expect(state.configuration).toEqual(defaultConfig)

    useFittingStore
      .getState()
      .loadConfiguration(createPresetConfiguration('madrid-470'), { presetId: 'madrid-470' })
    state = useFittingStore.getState()
    expect(state.selectedPreset).toBe('madrid-470')

    useFittingStore
      .getState()
      .loadConfiguration(createPresetConfiguration('madrid-470'), { presetId: 'madrid-530' })
    state = useFittingStore.getState()
    expect(state.selectedPreset).toBe('custom')
  })

  it('clears batch ownership on selectPreset, loadConfiguration, undo and reset', () => {
    useFittingStore.getState().beginBatch('numeric:frame.htLen')
    useFittingStore.getState().selectPreset('madrid-470')
    expect(useFittingStore.getState().batchOwner).toBeNull()
    expect(useFittingStore.getState().batchStart).toBeNull()

    useFittingStore.getState().beginBatch('numeric:frame.htLen')
    useFittingStore
      .getState()
      .loadConfiguration(useFittingStore.getState().configuration, { recordHistory: false })
    expect(useFittingStore.getState().batchOwner).toBeNull()
    expect(useFittingStore.getState().batchStart).toBeNull()

    useFittingStore.getState().beginBatch('numeric:frame.htLen')
    useFittingStore.getState().undo()
    expect(useFittingStore.getState().batchOwner).toBeNull()
    expect(useFittingStore.getState().batchStart).toBeNull()

    useFittingStore.getState().beginBatch('numeric:frame.htLen')
    useFittingStore.getState().redo()
    expect(useFittingStore.getState().batchOwner).toBeNull()
    expect(useFittingStore.getState().batchStart).toBeNull()

    useFittingStore.getState().beginBatch('numeric:frame.htLen')
    useFittingStore.getState().reset()
    expect(useFittingStore.getState().batchOwner).toBeNull()
    expect(useFittingStore.getState().batchStart).toBeNull()
  })

  it('cancels an active batch before undo and redo without corrupting history', () => {
    useFittingStore.getState().setParameterValue('frame.htLen', 140)
    useFittingStore.getState().beginBatch()
    useFittingStore.getState().applyBatchParameters([{ path: 'frame.htLen', value: 160 }])
    expect(useFittingStore.getState().configuration.frame.htLen).toBe(160)

    useFittingStore.getState().undo()
    let state = useFittingStore.getState()
    expect(state.batchStart).toBeNull()
    expect(state.configuration.frame.htLen).toBe(120)
    expect(state.history.past).toHaveLength(0)
    expect(state.history.future).toHaveLength(1)
    expect(state.history.future[0].configuration.frame.htLen).toBe(140)

    useFittingStore.getState().redo()
    state = useFittingStore.getState()
    expect(state.configuration.frame.htLen).toBe(140)
    expect(state.history.past).toHaveLength(1)
    expect(state.history.future).toHaveLength(0)

    // Without past history, undo cancels the active drag back to its start.
    useFittingStore.setState({ history: { past: [], future: [] } })
    const startingHtLen = useFittingStore.getState().configuration.frame.htLen
    useFittingStore.getState().beginBatch()
    useFittingStore.getState().applyBatchParameters([{ path: 'frame.htLen', value: 180 }])
    useFittingStore.getState().undo()
    state = useFittingStore.getState()
    expect(state.batchStart).toBeNull()
    expect(state.configuration.frame.htLen).toBe(startingHtLen)
    expect(state.history.past).toHaveLength(0)
    expect(state.history.future).toHaveLength(0)
  })

  it('clears stale redo history when loading a configuration without recording history', () => {
    useFittingStore.getState().setParameterValue('frame.htLen', 140)
    useFittingStore.getState().setParameterValue('frame.downTubeLen', 620)
    useFittingStore.getState().undo()
    expect(useFittingStore.getState().history.past).toHaveLength(1)
    expect(useFittingStore.getState().history.future).toHaveLength(1)

    const imported = cloneConfiguration()
    useFittingStore.getState().loadConfiguration(imported, { recordHistory: false })
    const state = useFittingStore.getState()
    expect(state.configuration).toEqual(imported)
    expect(state.selectedPreset).toBe('custom')
    expect(state.history.past).toHaveLength(1)
    expect(state.history.future).toHaveLength(0)
  })

  it('steps undo and redo cleanly and clears redo history on new edits', () => {
    useFittingStore.getState().setParameterValue('frame.htLen', 140)
    useFittingStore.getState().setParameterValue('frame.downTubeLen', 620)
    let state = useFittingStore.getState()
    expect(state.history.past).toHaveLength(2)
    expect(state.history.future).toHaveLength(0)

    useFittingStore.getState().undo()
    state = useFittingStore.getState()
    expect(state.configuration.frame.htLen).toBe(140)
    expect(state.configuration.frame.downTubeLen).toBe(600.6)
    expect(state.history.future).toHaveLength(1)

    useFittingStore.getState().undo()
    state = useFittingStore.getState()
    expect(state.configuration.frame.htLen).toBe(120)
    expect(state.history.past).toHaveLength(0)
    expect(state.history.future).toHaveLength(2)

    useFittingStore.getState().redo()
    state = useFittingStore.getState()
    expect(state.configuration.frame.htLen).toBe(140)
    expect(state.configuration.frame.downTubeLen).toBe(600.6)
    expect(state.history.future).toHaveLength(1)

    useFittingStore.getState().setParameterValue('frame.hta', 73)
    state = useFittingStore.getState()
    expect(state.history.future).toHaveLength(0)
    expect(state.configuration.frame.htLen).toBe(140)
    expect(state.configuration.frame.hta).toBe(73)
  })

  it('caps undo history at MAX_HISTORY entries', () => {
    for (let index = 0; index < MAX_HISTORY + 12; index += 1) {
      useFittingStore
        .getState()
        .setParameterValue('frame.downTubeLen', 520 + index * 0.5, { recordHistory: true })
    }
    const state = useFittingStore.getState()
    expect(state.history.past).toHaveLength(MAX_HISTORY)
    expect(state.configuration.frame.downTubeLen).toBe(520 + (MAX_HISTORY + 11) * 0.5)
  })

  it('pins a deep-cloned baseline and clears it', () => {
    useFittingStore.getState().setParameterValue('frame.htLen', 140)
    useFittingStore.getState().selectPreset('madrid-490')
    useFittingStore.getState().pinBaseline()

    const baseline = useFittingStore.getState().baseline
    expect(baseline).not.toBeNull()
    expect(baseline?.presetId).toBe('madrid-490')
    expect(baseline?.configuration.frame.htLen).toBe(120)
    closeTo(calculateFit(baseline!.configuration).frame.stack, 518.4, 0.1)
    expect(baseline?.configuration).not.toBe(useFittingStore.getState().configuration)

    useFittingStore.getState().setParameterValue('frame.htLen', 160)
    expect(useFittingStore.getState().baseline?.configuration.frame.htLen).toBe(120)
    expect(baseline?.configuration.frame.htLen).toBe(120)

    useFittingStore.getState().clearBaseline()
    expect(useFittingStore.getState().baseline).toBeNull()
  })

  it('toggles layers and switches the active section', () => {
    expect(useFittingStore.getState().layers).toEqual({
      showGrid: true,
      showRider: true,
      showAnnotations: true,
    })

    useFittingStore.getState().toggleLayer('showGrid')
    useFittingStore.getState().toggleLayer('showRider')
    expect(useFittingStore.getState().layers).toEqual({
      showGrid: false,
      showRider: false,
      showAnnotations: true,
    })

    useFittingStore.getState().toggleLayer('showGrid')
    expect(useFittingStore.getState().layers.showGrid).toBe(true)

    useFittingStore.getState().setActiveSection('rider')
    expect(useFittingStore.getState().activeSection).toBe('rider')
  })

  it('resets configuration and rider to defaults with an undoable snapshot', () => {
    useFittingStore.getState().setParameterValue('frame.htLen', 140)
    useFittingStore.getState().setParameterValue('rider.torso', 620)
    useFittingStore.getState().selectPreset('rc500-m')
    const before = useFittingStore.getState().configuration
    const historyBefore = useFittingStore.getState().history.past.length

    useFittingStore.getState().reset()
    const state = useFittingStore.getState()
    expect(state.configuration).toEqual(cloneConfiguration())
    expect(state.selectedPreset).toBe('custom')
    expect(state.history.past).toHaveLength(historyBefore + 1)

    useFittingStore.getState().undo()
    expect(useFittingStore.getState().configuration).toEqual(before)
    expect(useFittingStore.getState().selectedPreset).toBe('rc500-m')
  })

  it('normalizes loaded configurations for import or URL hydration', () => {
    const corrupt = {
      ...cloneConfiguration(),
      frame: { ...cloneConfiguration().frame, forkLen: 9999, downTubeLen: 1 },
      rider: { ...cloneConfiguration().rider, torso: 'oops' },
    } as unknown as BikeConfiguration

    useFittingStore.getState().loadConfiguration(corrupt)
    let state = useFittingStore.getState()
    expect(state.configuration.frame.forkLen).toBe(430)
    expect(state.configuration.frame.downTubeLen).toBe(520)
    expect(state.configuration.rider.torso).toBe(560)
    expect(state.selectedPreset).toBe('custom')
    expect(state.history.past).toHaveLength(1)

    const presetConfig = createPresetConfiguration('madrid-510')
    useFittingStore
      .getState()
      .loadConfiguration(presetConfig, { presetId: 'madrid-510', recordHistory: false })
    state = useFittingStore.getState()
    expect(state.selectedPreset).toBe('madrid-510')
    expect(state.configuration).toEqual(presetConfig)
    expect(state.history.past).toHaveLength(1)

    useFittingStore
      .getState()
      .loadConfiguration(presetConfig, { presetId: 'not-a-preset', recordHistory: false })
    state = useFittingStore.getState()
    expect(state.selectedPreset).toBe('custom')
    expect(state.history.past).toHaveLength(1)
  })

  it('persists only configuration, selectedPreset, activeSection, baseline and layers', () => {
    useFittingStore.getState().setParameterValue('frame.htLen', 140)
    useFittingStore.getState().setParameterValue('rider.torso', 600)
    useFittingStore.getState().setActiveSection('setup')
    useFittingStore.getState().toggleLayer('showGrid')
    useFittingStore.getState().pinBaseline()
    useFittingStore.getState().setParameterValue('frame.downTubeLen', 620)

    const raw = localStorage.getItem(FITTING_STORE_KEY)
    expect(raw).not.toBeNull()
    const persisted = JSON.parse(raw ?? '{}') as { state?: Record<string, unknown>; version?: number }
    expect(persisted.version).toBe(2)
    expect(Object.keys(persisted.state ?? {}).sort()).toEqual([
      'activeSection',
      'baseline',
      'configuration',
      'layers',
      'selectedPreset',
    ])
    expect(persisted.state?.history).toBeUndefined()
    expect(persisted.state?.batchStart).toBeUndefined()
    expect((persisted.state?.configuration as BikeConfiguration).frame.htLen).toBe(140)
    expect((persisted.state?.configuration as BikeConfiguration).frame.downTubeLen).toBe(620)
    expect((persisted.state?.configuration as BikeConfiguration).rider.torso).toBe(600)
    expect(persisted.state?.selectedPreset).toBe('custom')
    expect(persisted.state?.activeSection).toBe('setup')
    expect((persisted.state?.layers as Record<string, unknown>).showGrid).toBe(false)
    expect((persisted.state?.baseline as { presetId: string }).presetId).toBe('custom')
  })

  it('safely normalizes corrupted persisted state on rehydration', async () => {
    localStorage.setItem(
      FITTING_STORE_KEY,
      JSON.stringify({
        state: {
          configuration: {
            frame: { stack: 99999, reach: 'broken', hta: 120 },
            rider: { torso: 123456, upperArm: null, inseam: -50 },
          },
          selectedPreset: 'ghost-preset',
          activeSection: 'bogus',
          baseline: {
            configuration: { frame: { stack: -50 }, saddle: { setback: 999 } },
            presetId: 'ghost-preset',
          },
          layers: { showGrid: false, showRider: 'yes', showAnnotations: null },
          history: { past: [{ configuration: {}, selectedPreset: 'x' }], future: [] },
        },
        version: 0,
      }),
    )

    await useFittingStore.persist.rehydrate()
    const state = useFittingStore.getState()
    expect(state.configuration.frame.forkLen).toBe(430)
    expect(state.configuration.frame.downTubeLen).toBe(700)
    expect(state.configuration.frame.hta).toBe(76)
    expect(state.configuration.frame.htLen).toBe(120)
    expect(state.configuration.rider.torso).toBe(640)
    expect(state.configuration.rider.upperArm).toBe(335)
    expect(state.configuration.rider.inseam).toBe(720)
    expect(state.selectedPreset).toBe('custom')
    expect(state.activeSection).toBe('frame')
    expect(state.baseline).not.toBeNull()
    expect(state.baseline?.configuration.frame.forkLen).toBe(370.9)
    expect(state.baseline?.configuration.frame.downTubeLen).toBe(520)
    expect(state.baseline?.configuration.saddle.setback).toBe(60)
    expect(state.baseline?.presetId).toBe('custom')
    expect(state.layers).toEqual({ showGrid: false, showRider: true, showAnnotations: true })
    expect(state.history.past).toHaveLength(0)
    expect(state.history.future).toHaveLength(0)
  })

  it('reconciles persisted preset ids and drops an empty baseline on rehydration', async () => {
    const presetConfig = createPresetConfiguration('madrid-510')
    const withCustomRider: BikeConfiguration = {
      ...presetConfig,
      rider: { ...presetConfig.rider, torso: 600 },
    }
    localStorage.setItem(
      FITTING_STORE_KEY,
      JSON.stringify({
        state: {
          configuration: withCustomRider,
          selectedPreset: 'madrid-510',
          activeSection: 'setup',
          baseline: { configuration: {}, presetId: 'madrid-470' },
          layers: { showGrid: true, showRider: false, showAnnotations: true },
        },
        version: 0,
      }),
    )

    await useFittingStore.persist.rehydrate()
    const state = useFittingStore.getState()
    expect(state.configuration).toEqual(withCustomRider)
    expect(state.selectedPreset).toBe('madrid-510')
    expect(state.activeSection).toBe('setup')
    expect(state.layers).toEqual({ showGrid: true, showRider: false, showAnnotations: true })
    expect(state.baseline).toBeNull()
  })

  it('falls back to custom when persisted preset ids do not match their configuration', async () => {
    localStorage.setItem(
      FITTING_STORE_KEY,
      JSON.stringify({
        state: {
          configuration: { frame: { stack: 530 } },
          selectedPreset: 'madrid-510',
          baseline: {
            configuration: cloneConfiguration(),
            presetId: 'madrid-470',
          },
        },
        version: 0,
      }),
    )

    await useFittingStore.persist.rehydrate()
    const state = useFittingStore.getState()
    closeTo(calculateFit(state.configuration).frame.stack, 530, 0.1)
    closeTo(calculateFit(state.configuration).frame.reach, 390, 0.1)
    expect(state.selectedPreset).toBe('custom')
    expect(state.activeSection).toBe('frame')
    expect(state.layers).toEqual({ showGrid: true, showRider: true, showAnnotations: true })
    expect(state.baseline).not.toBeNull()
    expect(state.baseline?.configuration).toEqual(cloneConfiguration())
    expect(state.baseline?.presetId).toBe('custom')

    // A baseline whose dimensions match its preset keeps that preset id.
    localStorage.setItem(
      FITTING_STORE_KEY,
      JSON.stringify({
        state: {
          configuration: cloneConfiguration(),
          selectedPreset: 'custom',
          baseline: {
            configuration: createPresetConfiguration('rc500-m'),
            presetId: 'rc500-m',
          },
        },
        version: 0,
      }),
    )
    await useFittingStore.persist.rehydrate()
    expect(useFittingStore.getState().baseline?.presetId).toBe('rc500-m')
  })

  it('migrates persisted v1 state, baseline and preset ids while preserving rider, layers and section', async () => {
    const legacyConfig = legacyConfiguration('madrid-530', {
      rider: { torso: 600 },
    })
    const legacyBaseline = legacyConfiguration('madrid-490')

    for (const [index, version] of [0, undefined].entries()) {
      localStorage.setItem(
        FITTING_STORE_KEY,
        JSON.stringify({
          state: {
            configuration: legacyConfig,
            selectedPreset: 'madrid-530',
            activeSection: 'setup',
            baseline: { configuration: legacyBaseline, presetId: 'madrid-490' },
            layers: { showGrid: false, showRider: true, showAnnotations: false },
          },
          ...(version === undefined ? {} : { version }),
        }),
      )

      await useFittingStore.persist.rehydrate()
      const state = useFittingStore.getState()
      expect(state.configuration.frame, `case ${index} frame`).toEqual(
        createPresetConfiguration('madrid-530').frame,
      )
      expect(state.configuration.cockpit.spacers, `case ${index} spacers`).toBe(40)
      expect(state.configuration.rider.torso, `case ${index} rider`).toBe(600)
      expect(state.selectedPreset, `case ${index} preset`).toBe('madrid-530')
      expect(state.activeSection, `case ${index} section`).toBe('setup')
      expect(state.layers, `case ${index} layers`).toEqual({
        showGrid: false,
        showRider: true,
        showAnnotations: false,
      })
      expect(state.baseline?.configuration, `case ${index} baseline`).toEqual(
        createPresetConfiguration('madrid-490'),
      )
      expect(state.baseline?.presetId, `case ${index} baseline preset`).toBe('madrid-490')
      expect(state.history.past).toHaveLength(0)

      if (version !== undefined) {
        const persisted = JSON.parse(localStorage.getItem(FITTING_STORE_KEY) ?? '{}') as {
          version?: number
        }
        expect(persisted.version, `case ${index} persisted version`).toBe(2)
      }
    }
  })

  it('preserves non-frame measurements and reconciles a custom migrated preset id', async () => {
    const legacyConfig = legacyConfiguration('madrid-510', {
      cockpit: { stemLen: 100 },
      saddle: { saddleLen: 220 },
      drivetrain: { crankLen: 175 },
      rider: { torso: 600 },
    })
    localStorage.setItem(
      FITTING_STORE_KEY,
      JSON.stringify({
        state: {
          configuration: legacyConfig,
          selectedPreset: 'madrid-510',
          activeSection: 'rider',
          baseline: null,
          layers: { showGrid: true, showRider: false, showAnnotations: true },
        },
        version: 1,
      }),
    )

    await useFittingStore.persist.rehydrate()
    const state = useFittingStore.getState()
    expect(state.configuration.frame).toEqual(createPresetConfiguration('madrid-510').frame)
    expect(state.configuration.cockpit.spacers).toBe(40)
    expect(state.configuration.cockpit.stemLen).toBe(100)
    expect(state.configuration.saddle.saddleLen).toBe(220)
    expect(state.configuration.drivetrain.crankLen).toBe(175)
    expect(state.configuration.rider.torso).toBe(600)
    expect(state.selectedPreset).toBe('custom')
    expect(state.activeSection).toBe('rider')
    expect(state.layers).toEqual({ showGrid: true, showRider: false, showAnnotations: true })
  })

  it('does not throw when persisted JSON is malformed', async () => {
    localStorage.setItem(FITTING_STORE_KEY, '{not valid json')
    await expect(useFittingStore.persist.rehydrate()).resolves.toBeUndefined()
    const state = useFittingStore.getState()
    expect(state.configuration).toEqual(cloneConfiguration())
    expect(state.selectedPreset).toBe('custom')
    expect(state.history.past).toHaveLength(0)
  })
})
