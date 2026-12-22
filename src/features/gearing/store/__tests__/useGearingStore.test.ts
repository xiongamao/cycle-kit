import { beforeEach, describe, expect, it } from 'vitest'
import {
  CASSETTE_PRESETS,
  DEFAULT_GEARING_CONFIG,
  DEFAULT_REFERENCE_WHEEL,
  cloneGearingConfig,
  normalizeGearingConfig,
} from '@/features/gearing/domain'
import type { GearingConfiguration } from '@/features/gearing/domain'
import {
  GEARING_STORE_KEY,
  MAX_HISTORY,
  areGearingConfigsEqual,
  getInitialGearingState,
  useGearingStore,
} from '../useGearingStore'

function resetStore() {
  localStorage.removeItem(GEARING_STORE_KEY)
  useGearingStore.setState(getInitialGearingState())
  localStorage.removeItem(GEARING_STORE_KEY)
}

const DEFAULT_COGS = [11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34]

describe('useGearingStore', () => {
  beforeEach(() => {
    resetStore()
  })

  it('starts from the road compact default configuration with clean history and selection state', () => {
    const state = useGearingStore.getState()
    expect(state.configuration).toEqual(DEFAULT_GEARING_CONFIG)
    expect(state.selectedPresetId).toBe('road-compact-2x')
    expect(state.baseline).toBeNull()
    expect(state.past).toHaveLength(0)
    expect(state.future).toHaveLength(0)
    expect(state.batchStart).toBeNull()
    expect(state.batchOwner).toBeNull()
    expect(state.selectedGearId).toBeNull()
    expect(state.hoveredGearId).toBeNull()
    expect(areGearingConfigsEqual(state.configuration, cloneGearingConfig(DEFAULT_GEARING_CONFIG))).toBe(true)
  })

  it('applies bike presets while preserving cadence, units, reference wheel and cross-chain settings', () => {
    const store = useGearingStore.getState()
    store.setCadence(95)
    store.setCadenceRange(75, 105)
    store.setSpeedUnit('mph')
    store.setReferenceWheel({ rimId: '20-406', tireWidthMm: 35, customCircumferenceMm: null })
    store.setDimCrossChain(false)
    const historyBefore = useGearingStore.getState().past.length
    const previousConfig = cloneGearingConfig(useGearingStore.getState().configuration)

    useGearingStore.getState().applyBikePreset('gravel-1x')
    let state = useGearingStore.getState()
    expect(state.configuration.drivetrainMode).toBe('1x')
    expect(state.configuration.chainrings).toEqual([42])
    expect(state.configuration.cogs).toEqual([10, 12, 14, 16, 18, 21, 24, 28, 32, 36, 40, 45])
    expect(state.configuration.wheel).toEqual({
      rimId: '700c',
      tireWidthMm: 40,
      customCircumferenceMm: null,
    })
    expect(state.configuration.cadenceRpm).toBe(95)
    expect(state.configuration.cadenceMinRpm).toBe(75)
    expect(state.configuration.cadenceMaxRpm).toBe(105)
    expect(state.configuration.speedUnit).toBe('mph')
    expect(state.configuration.referenceWheel).toEqual({
      rimId: '20-406',
      tireWidthMm: 35,
      customCircumferenceMm: null,
    })
    expect(state.configuration.dimCrossChain).toBe(false)
    expect(state.selectedPresetId).toBe('gravel-1x')
    expect(state.past).toHaveLength(historyBefore + 1)
    expect(state.past.at(-1)).toEqual(previousConfig)

    useGearingStore.getState().applyBikePreset('gravel-1x')
    state = useGearingStore.getState()
    expect(state.past).toHaveLength(historyBefore + 1)

    useGearingStore.getState().applyBikePreset('mtb-1x-eagle')
    expect(useGearingStore.getState().configuration.wheel.tireWidthMm).toBe(57)
    expect(useGearingStore.getState().selectedPresetId).toBe('mtb-1x-eagle')
  })

  it('switches drivetrain modes with clean mode defaults when the mode actually changes', () => {
    useGearingStore.getState().setDrivetrainMode('2x')
    expect(useGearingStore.getState().past).toHaveLength(0)

    useGearingStore.getState().setDrivetrainMode('3x')
    let state = useGearingStore.getState()
    expect(state.configuration.drivetrainMode).toBe('3x')
    expect(state.configuration.chainrings).toEqual([48, 36, 26])
    expect(state.configuration.cogs).toEqual(DEFAULT_COGS)
    expect(state.selectedPresetId).toBe('custom')
    expect(state.past).toHaveLength(1)

    useGearingStore.getState().setDrivetrainMode('1x')
    state = useGearingStore.getState()
    expect(state.configuration.drivetrainMode).toBe('1x')
    expect(state.configuration.chainrings).toEqual([48])

    useGearingStore.getState().setDrivetrainMode('2x')
    state = useGearingStore.getState()
    expect(state.configuration.chainrings).toEqual([50, 34])
    expect(state.selectedPresetId).toBe('road-compact-2x')
    expect(state.past).toHaveLength(3)
  })

  it('normalizes chainring arrays and individual chainring edits', () => {
    useGearingStore.getState().setChainrings([53, 39])
    let state = useGearingStore.getState()
    expect(state.configuration.chainrings).toEqual([53, 39])
    expect(state.selectedPresetId).toBe('custom')
    expect(state.past).toHaveLength(1)

    useGearingStore.getState().setChainrings([53, 39])
    expect(useGearingStore.getState().past).toHaveLength(1)

    useGearingStore.getState().setChainrings([50])
    state = useGearingStore.getState()
    expect(state.configuration.chainrings).toEqual([50, 34])
    expect(state.selectedPresetId).toBe('road-compact-2x')

    useGearingStore.getState().setChainringAt(0, 60)
    expect(useGearingStore.getState().configuration.chainrings).toEqual([60, 34])

    const historyBefore = useGearingStore.getState().past.length
    useGearingStore.getState().setChainringAt(0, Number.NaN)
    useGearingStore.getState().setChainringAt(9, 50)
    expect(useGearingStore.getState().past).toHaveLength(historyBefore)
  })

  it('applies cassette presets and normalizes cogs', () => {
    useGearingStore.getState().applyCassettePreset('10-52-14s')
    let state = useGearingStore.getState()
    expect(state.configuration.cogs).toEqual(
      CASSETTE_PRESETS.find((preset) => preset.id === '10-52-14s')?.cogs,
    )
    expect(state.past).toHaveLength(1)
    expect(state.selectedPresetId).toBe('custom')

    useGearingStore.getState().applyCassettePreset('10-52-14s')
    expect(useGearingStore.getState().past).toHaveLength(1)

    useGearingStore.getState().setCogs([11, 11, 99, Number.NaN])
    state = useGearingStore.getState()
    expect(state.configuration.cogs).toEqual([11, 60])
    expect(state.past).toHaveLength(2)
  })

  it('adds, removes and updates cogs within bounds', () => {
    useGearingStore.getState().addCog()
    let state = useGearingStore.getState()
    expect(state.configuration.cogs).toEqual([...DEFAULT_COGS, 38])
    expect(state.past).toHaveLength(1)

    useGearingStore.getState().addCog(50)
    expect(useGearingStore.getState().configuration.cogs).toEqual([...DEFAULT_COGS, 38, 50])

    useGearingStore.getState().addCog(34)
    expect(useGearingStore.getState().configuration.cogs).toEqual([...DEFAULT_COGS, 38, 50])

    useGearingStore.getState().addCog(120)
    expect(useGearingStore.getState().configuration.cogs).toEqual([
      ...DEFAULT_COGS,
      38,
      50,
      60,
    ])

    const beforeRemove = useGearingStore.getState().past.length
    useGearingStore.getState().removeCogAt(0)
    state = useGearingStore.getState()
    expect(state.configuration.cogs).not.toContain(11)
    expect(state.past).toHaveLength(beforeRemove + 1)

    useGearingStore.getState().removeCogAt(99)
    useGearingStore.getState().updateCogAt(0, Number.NaN)
    expect(useGearingStore.getState().past).toHaveLength(beforeRemove + 1)

    useGearingStore.getState().updateCogAt(0, 30)
    expect(useGearingStore.getState().configuration.cogs).toContain(30)

    useGearingStore.getState().setCogs([11])
    const singleHistory = useGearingStore.getState().past.length
    useGearingStore.getState().removeCogAt(0)
    expect(useGearingStore.getState().configuration.cogs).toEqual([11])
    expect(useGearingStore.getState().past).toHaveLength(singleHistory)

    const fullRange = Array.from({ length: 15 }, (_, index) => 9 + index)
    useGearingStore.getState().setCogs(fullRange)
    const fullHistory = useGearingStore.getState().past.length
    useGearingStore.getState().addCog()
    expect(useGearingStore.getState().configuration.cogs).toHaveLength(15)
    expect(useGearingStore.getState().past).toHaveLength(fullHistory)
  })

  it('rejects duplicate cog edits without shrinking the cassette and sorts unique edits', () => {
    const originalCogs = [...DEFAULT_COGS]
    useGearingStore.getState().updateCogAt(1, 11)
    let state = useGearingStore.getState()
    expect(state.configuration.cogs).toEqual(originalCogs)
    expect(state.configuration.cogs).toHaveLength(12)
    expect(state.past).toHaveLength(0)

    useGearingStore.getState().updateCogAt(1, 16)
    state = useGearingStore.getState()
    expect(state.configuration.cogs).toEqual([
      11, 13, 14, 15, 16, 17, 19, 21, 24, 27, 30, 34,
    ])
    expect(state.configuration.cogs).toHaveLength(12)
    expect(state.past).toHaveLength(1)
  })

  it('picks the nearest unused tooth count when the preferred add-cog value is taken', () => {
    useGearingStore.getState().setCogs([55, 56, 57, 58, 59, 60])
    useGearingStore.getState().addCog()
    expect(useGearingStore.getState().configuration.cogs).toEqual([54, 55, 56, 57, 58, 59, 60])
  })

  it('generates geometric cassettes through the store action', () => {
    useGearingStore.getState().generateCassette(7, 11, 28)
    let state = useGearingStore.getState()
    expect(state.configuration.cogs).toEqual([11, 13, 15, 18, 21, 24, 28])
    expect(state.past).toHaveLength(1)

    useGearingStore.getState().generateCassette(7, 11, 28)
    expect(useGearingStore.getState().past).toHaveLength(1)

    useGearingStore.getState().generateCassette(99, 28, 11)
    state = useGearingStore.getState()
    expect(state.configuration.cogs).toHaveLength(15)
    expect(state.configuration.cogs[0]).toBe(11)
    expect(state.configuration.cogs[14]).toBe(28)
  })

  it('updates wheel settings and clears or clamps the custom circumference', () => {
    useGearingStore.getState().setWheelRim('650b')
    let state = useGearingStore.getState()
    expect(state.configuration.wheel).toEqual({
      rimId: '650b',
      tireWidthMm: 42,
      customCircumferenceMm: null,
    })
    expect(state.configuration.referenceWheel).toEqual(DEFAULT_REFERENCE_WHEEL)
    expect(state.past).toHaveLength(1)

    useGearingStore.getState().setWheelCustomCircumference(2100.4)
    expect(useGearingStore.getState().configuration.wheel.customCircumferenceMm).toBe(2100)

    useGearingStore.getState().setWheelTireWidth(32.4)
    state = useGearingStore.getState()
    expect(state.configuration.wheel.tireWidthMm).toBe(32)
    expect(state.configuration.wheel.customCircumferenceMm).toBeNull()

    useGearingStore.getState().setWheelTireWidth(999)
    expect(useGearingStore.getState().configuration.wheel.tireWidthMm).toBe(75)

    useGearingStore.getState().setWheelCustomCircumference(100)
    expect(useGearingStore.getState().configuration.wheel.customCircumferenceMm).toBe(900)
    useGearingStore.getState().setWheelCustomCircumference(9999)
    expect(useGearingStore.getState().configuration.wheel.customCircumferenceMm).toBe(2600)
    useGearingStore.getState().setWheelCustomCircumference(Number.NaN)
    expect(useGearingStore.getState().configuration.wheel.customCircumferenceMm).toBeNull()

    const historyBefore = useGearingStore.getState().past.length
    useGearingStore.getState().setWheelRim('bogus' as never)
    useGearingStore.getState().setWheelTireWidth(Number.NaN)
    expect(useGearingStore.getState().past).toHaveLength(historyBefore)

    useGearingStore.getState().setReferenceWheel({
      rimId: '20-406',
      tireWidthMm: 35,
      customCircumferenceMm: null,
    })
    state = useGearingStore.getState()
    expect(state.configuration.referenceWheel).toEqual({
      rimId: '20-406',
      tireWidthMm: 35,
      customCircumferenceMm: null,
    })
    expect(state.configuration.wheel.rimId).toBe('650b')
  })

  it('clamps cadence, keeps the comfort band ordered and toggles speed units and cross-chain dimming', () => {
    useGearingStore.getState().setCadence(200)
    expect(useGearingStore.getState().configuration.cadenceRpm).toBe(130)
    useGearingStore.getState().setCadence(10)
    expect(useGearingStore.getState().configuration.cadenceRpm).toBe(40)
    useGearingStore.getState().setCadence(90)
    expect(useGearingStore.getState().configuration.cadenceRpm).toBe(90)

    useGearingStore.getState().setCadenceRange(120, 60)
    let state = useGearingStore.getState()
    expect(state.configuration.cadenceMinRpm).toBe(60)
    expect(state.configuration.cadenceMaxRpm).toBe(120)

    useGearingStore.getState().setCadenceRange(20, 200)
    state = useGearingStore.getState()
    expect(state.configuration.cadenceMinRpm).toBe(40)
    expect(state.configuration.cadenceMaxRpm).toBe(130)

    useGearingStore.getState().setCadenceRange(Number.NaN, 100)
    expect(useGearingStore.getState().configuration.cadenceMinRpm).toBe(40)
    expect(useGearingStore.getState().configuration.cadenceMaxRpm).toBe(100)

    const historyBefore = useGearingStore.getState().past.length
    useGearingStore.getState().setSpeedUnit('mph')
    state = useGearingStore.getState()
    expect(state.configuration.speedUnit).toBe('mph')
    expect(state.selectedPresetId).toBe('road-compact-2x')
    expect(state.past).toHaveLength(historyBefore + 1)

    useGearingStore.getState().setSpeedUnit('mph')
    expect(useGearingStore.getState().past).toHaveLength(historyBefore + 1)

    useGearingStore.getState().setDimCrossChain(false)
    expect(useGearingStore.getState().configuration.dimCrossChain).toBe(false)
    expect(useGearingStore.getState().selectedPresetId).toBe('road-compact-2x')
  })

  it('manages up to two comparison cadences with slots, clamping, deduplication and selection preservation', () => {
    useGearingStore.getState().setSelectedGearId('0-0')
    useGearingStore.getState().setHoveredGearId('1-0')

    useGearingStore.getState().setCompareCadences([105.4, 65.4, 65.4, 200])
    let state = useGearingStore.getState()
    expect(state.configuration.compareCadencesRpm).toEqual([105, 65])
    expect(state.selectedGearId).toBe('0-0')
    expect(state.hoveredGearId).toBe('1-0')
    expect(state.past).toHaveLength(1)
    expect(state.past[0].compareCadencesRpm).toEqual([60, 110])

    const historyBeforeNoop = state.past.length
    useGearingStore.getState().setCompareCadences([105, 65])
    expect(useGearingStore.getState().past).toHaveLength(historyBeforeNoop)

    useGearingStore.getState().setCompareCadences([])
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([])

    useGearingStore.getState().toggleCompareCadence(60)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([60])
    useGearingStore.getState().toggleCompareCadence(110)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([60, 110])
    const historyAtMax = useGearingStore.getState().past.length
    useGearingStore.getState().toggleCompareCadence(75)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([60, 110])
    expect(useGearingStore.getState().past).toHaveLength(historyAtMax)
    useGearingStore.getState().toggleCompareCadence(60)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([110])
    useGearingStore.getState().toggleCompareCadence(110)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([])
    useGearingStore.getState().toggleCompareCadence(20)
    useGearingStore.getState().toggleCompareCadence(200)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([40, 130])
    useGearingStore.getState().toggleCompareCadence(Number.NaN)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([40, 130])

    useGearingStore.getState().setCompareCadences([60, 110])
    useGearingStore.getState().setCompareCadenceSlot(0, 95)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([95, 110])
    useGearingStore.getState().setCompareCadenceSlot(0, 120)
    // Explicit slot order is preserved instead of sorting after edits.
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([120, 110])

    const historyBeforeDuplicate = useGearingStore.getState().past.length
    useGearingStore.getState().setCompareCadenceSlot(0, 110)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([120, 110])
    expect(useGearingStore.getState().past).toHaveLength(historyBeforeDuplicate)

    useGearingStore.getState().setCompareCadenceSlot(1, null)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([120])
    useGearingStore.getState().setCompareCadenceSlot(0, 95)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([95])

    // Enabling slot 0 from [] keeps the value in slot 0 (no 85 rpm heuristic).
    useGearingStore.getState().setCompareCadences([])
    useGearingStore.getState().setCompareCadenceSlot(0, 95)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([95])
    useGearingStore.getState().setCompareCadenceSlot(1, 110)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([95, 110])

    useGearingStore.getState().setCompareCadenceSlot(1, null)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([95])
    useGearingStore.getState().setCompareCadenceSlot(0, null)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([])

    // Enabling Scenario 2 from an all-off state also works cleanly.
    useGearingStore.getState().setCompareCadenceSlot(1, 110.4)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([110])
    state = useGearingStore.getState()
    expect(state.selectedGearId).toBe('0-0')
    expect(state.hoveredGearId).toBe('1-0')
  })

  it('preserves comparison cadences across presets and supports undo/redo', () => {
    useGearingStore.getState().setCompareCadences([65, 105])
    let state = useGearingStore.getState()
    expect(state.configuration.compareCadencesRpm).toEqual([65, 105])

    useGearingStore.getState().applyBikePreset('gravel-1x')
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([65, 105])

    useGearingStore.getState().setDrivetrainMode('3x')
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([65, 105])

    useGearingStore.getState().undo()
    useGearingStore.getState().undo()
    state = useGearingStore.getState()
    expect(state.configuration.compareCadencesRpm).toEqual([65, 105])
    expect(state.selectedPresetId).toBe('road-compact-2x')

    useGearingStore.getState().undo()
    state = useGearingStore.getState()
    expect(state.configuration.compareCadencesRpm).toEqual([60, 110])
    useGearingStore.getState().redo()
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([65, 105])
  })

  it('loads normalized configurations, reconciles preset ids and manages history/future', () => {
    const imported = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    imported.drivetrainMode = '1x'
    imported.chainrings = [48]
    imported.cogs = [52, 10, 12]
    imported.wheel = { rimId: '650b', tireWidthMm: 47, customCircumferenceMm: null }

    useGearingStore.getState().loadConfiguration(imported)
    let state = useGearingStore.getState()
    expect(state.configuration).toEqual(
      normalizeGearingConfig(imported, DEFAULT_GEARING_CONFIG),
    )
    expect(state.selectedPresetId).toBe('custom')
    expect(state.past).toHaveLength(1)

    useGearingStore.getState().undo()
    state = useGearingStore.getState()
    expect(state.configuration).toEqual(DEFAULT_GEARING_CONFIG)
    expect(state.selectedPresetId).toBe('road-compact-2x')
    expect(state.future).toHaveLength(1)

    useGearingStore.getState().redo()
    expect(useGearingStore.getState().selectedPresetId).toBe('custom')

    useGearingStore.getState().setCadence(95)
    useGearingStore.getState().setCogs([11, 12, 13, 15])
    useGearingStore.getState().undo()
    expect(useGearingStore.getState().future).toHaveLength(1)
    const pastBeforeImport = useGearingStore.getState().past.length

    const replacement = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    replacement.speedUnit = 'mph'
    useGearingStore.getState().loadConfiguration(replacement, { recordHistory: false })
    state = useGearingStore.getState()
    expect(state.configuration.speedUnit).toBe('mph')
    expect(state.selectedPresetId).toBe('road-compact-2x')
    expect(state.past).toHaveLength(pastBeforeImport)
    expect(state.future).toHaveLength(0)

    useGearingStore.getState().beginBatch('owner')
    useGearingStore.getState().setCadence(85)
    useGearingStore.getState().loadConfiguration(replacement)
    state = useGearingStore.getState()
    expect(state.batchStart).toBeNull()
    expect(state.batchOwner).toBeNull()

    const corrupt = {
      drivetrainMode: '1x',
      chainrings: [999],
      cogs: [],
      wheel: { rimId: 'not-a-rim', tireWidthMm: 999 },
      cadenceRpm: 999,
      speedUnit: 'furlong',
    } as unknown as GearingConfiguration
    useGearingStore.getState().loadConfiguration(corrupt)
    state = useGearingStore.getState()
    expect(state.configuration.drivetrainMode).toBe('1x')
    expect(state.configuration.chainrings).toEqual([70])
    expect(state.configuration.cogs).toEqual(DEFAULT_COGS)
    expect(state.configuration.wheel.rimId).toBe('700c')
    expect(state.configuration.wheel.tireWidthMm).toBe(75)
    expect(state.configuration.cadenceRpm).toBe(130)
    expect(state.configuration.speedUnit).toBe('kmh')
    expect(state.selectedPresetId).toBe('custom')
  })

  it('pins a deep-cloned baseline with a timestamp and clears it', () => {
    useGearingStore.getState().setCogs([11, 12, 13, 15])
    useGearingStore.getState().pinBaseline()
    const baseline = useGearingStore.getState().baseline
    expect(baseline).not.toBeNull()
    expect(baseline?.presetId).toBe('custom')
    expect(baseline?.configuration.cogs).toEqual([11, 12, 13, 15])
    expect(baseline?.configuration).not.toBe(useGearingStore.getState().configuration)
    expect(baseline?.configuration.cogs).not.toBe(useGearingStore.getState().configuration.cogs)
    expect(baseline?.pinnedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)

    useGearingStore.getState().setCogs([11, 13, 15, 17])
    expect(useGearingStore.getState().baseline?.configuration.cogs).toEqual([11, 12, 13, 15])
    expect(baseline?.configuration.cogs).toEqual([11, 12, 13, 15])

    useGearingStore.getState().clearBaseline()
    expect(useGearingStore.getState().baseline).toBeNull()
  })

  it('resets to defaults undoably and avoids duplicate reset history', () => {
    useGearingStore.getState().setCogs([11, 12, 15])
    useGearingStore.getState().setCadence(100)
    const beforeReset = cloneGearingConfig(useGearingStore.getState().configuration)
    const historyBefore = useGearingStore.getState().past.length

    useGearingStore.getState().reset()
    let state = useGearingStore.getState()
    expect(state.configuration).toEqual(DEFAULT_GEARING_CONFIG)
    expect(state.selectedPresetId).toBe('road-compact-2x')
    expect(state.past).toHaveLength(historyBefore + 1)

    useGearingStore.getState().reset()
    expect(useGearingStore.getState().past).toHaveLength(historyBefore + 1)

    useGearingStore.getState().undo()
    state = useGearingStore.getState()
    expect(state.configuration).toEqual(beforeReset)
    expect(state.selectedPresetId).toBe('custom')
  })

  it('updates selected and hovered gear ids without touching history', () => {
    useGearingStore.getState().setSelectedGearId('0-1')
    useGearingStore.getState().setHoveredGearId('1-2')
    let state = useGearingStore.getState()
    expect(state.selectedGearId).toBe('0-1')
    expect(state.hoveredGearId).toBe('1-2')
    expect(state.past).toHaveLength(0)

    useGearingStore.getState().setSelectedGearId(null)
    useGearingStore.getState().setHoveredGearId(null)
    state = useGearingStore.getState()
    expect(state.selectedGearId).toBeNull()
    expect(state.hoveredGearId).toBeNull()
  })

  it('preserves selected gear on non-topology edits and remaps or clears it on topology changes', () => {
    useGearingStore.getState().setSelectedGearId('0-0')
    useGearingStore.getState().setHoveredGearId('1-2')

    useGearingStore.getState().setCadence(95)
    useGearingStore.getState().setWheelRim('650b')
    useGearingStore
      .getState()
      .setReferenceWheel({ rimId: '20-406', tireWidthMm: 35, customCircumferenceMm: null })
    useGearingStore.getState().setSpeedUnit('mph')
    useGearingStore.getState().setDimCrossChain(false)

    let state = useGearingStore.getState()
    expect(state.selectedGearId).toBe('0-0')
    expect(state.hoveredGearId).toBe('1-2')

    // Adding a smaller 9T cog shifts 11T from index 0 to index 1.
    useGearingStore
      .getState()
      .setCogs([9, 11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34])
    state = useGearingStore.getState()
    expect(state.selectedGearId).toBe('0-1')
    expect(state.hoveredGearId).toBeNull()

    useGearingStore.getState().setHoveredGearId('1-2')
    useGearingStore
      .getState()
      .setCogs([12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34])
    state = useGearingStore.getState()
    expect(state.selectedGearId).toBeNull()
    expect(state.hoveredGearId).toBeNull()

    useGearingStore.getState().setSelectedGearId('1-1')
    useGearingStore.getState().setHoveredGearId('0-1')
    useGearingStore.getState().removeCogAt(0)
    state = useGearingStore.getState()
    // Removing 11T shifts 12T on the 34T ring from index 1 to index 0.
    expect(state.selectedGearId).toBe('1-0')
    expect(state.hoveredGearId).toBeNull()
  })

  it('clears selected gear when bike presets or drivetrain mode changes remove its tooth pair', () => {
    useGearingStore.getState().setSelectedGearId('0-0')
    useGearingStore.getState().setHoveredGearId('1-0')
    useGearingStore.getState().applyBikePreset('gravel-1x')
    let state = useGearingStore.getState()
    expect(state.selectedGearId).toBeNull()
    expect(state.hoveredGearId).toBeNull()

    useGearingStore.getState().applyBikePreset('road-compact-2x')
    useGearingStore.getState().setSelectedGearId('0-0')
    useGearingStore.getState().setHoveredGearId('1-0')
    useGearingStore.getState().setDrivetrainMode('3x')
    state = useGearingStore.getState()
    expect(state.selectedGearId).toBeNull()
    expect(state.hoveredGearId).toBeNull()
  })

  it('remaps selection through undo, redo, cancelBatch, loadConfiguration and reset topology transitions', () => {
    useGearingStore.getState().setSelectedGearId('1-1')
    useGearingStore
      .getState()
      .setCogs([9, 11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34])
    expect(useGearingStore.getState().selectedGearId).toBe('1-2')

    useGearingStore.getState().undo()
    let state = useGearingStore.getState()
    expect(state.selectedGearId).toBe('1-1')
    expect(state.hoveredGearId).toBeNull()

    useGearingStore.getState().redo()
    state = useGearingStore.getState()
    expect(state.selectedGearId).toBe('1-2')
    expect(state.hoveredGearId).toBeNull()

    useGearingStore.getState().setHoveredGearId('0-2')
    useGearingStore.getState().beginBatch('batch')
    useGearingStore
      .getState()
      .setCogs([9, 10, 11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34])
    state = useGearingStore.getState()
    expect(state.selectedGearId).toBe('1-3')
    expect(state.hoveredGearId).toBeNull()
    useGearingStore.getState().cancelBatch('batch')
    state = useGearingStore.getState()
    expect(state.selectedGearId).toBe('1-2')
    expect(state.hoveredGearId).toBeNull()

    const wheelOnly = cloneGearingConfig(useGearingStore.getState().configuration)
    wheelOnly.wheel = { rimId: '650b', tireWidthMm: 47, customCircumferenceMm: null }
    useGearingStore.getState().setHoveredGearId('0-2')
    useGearingStore.getState().loadConfiguration(wheelOnly, { recordHistory: false })
    state = useGearingStore.getState()
    expect(state.selectedGearId).toBe('1-2')
    expect(state.hoveredGearId).toBe('0-2')

    const shifted = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    shifted.cogs = [9, 10, 11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34]
    useGearingStore.getState().loadConfiguration(shifted)
    state = useGearingStore.getState()
    expect(state.selectedGearId).toBe('1-3')
    expect(state.hoveredGearId).toBeNull()

    useGearingStore.getState().setHoveredGearId('0-1')
    useGearingStore.getState().reset()
    state = useGearingStore.getState()
    expect(state.selectedGearId).toBe('1-1')
    expect(state.hoveredGearId).toBeNull()
  })

  it('coalesces owner-aware batches into one history entry', () => {
    useGearingStore.getState().beginBatch('slider:cadenceRpm')
    useGearingStore.getState().setCadence(95)
    useGearingStore.getState().setCadence(100)
    useGearingStore.getState().beginBatch('slider:cadenceRpm')

    let state = useGearingStore.getState()
    expect(state.past).toHaveLength(0)
    expect(state.configuration.cadenceRpm).toBe(100)
    expect(state.batchStart?.cadenceRpm).toBe(90)

    useGearingStore.getState().commitBatch('other-owner')
    expect(useGearingStore.getState().batchStart).not.toBeNull()

    useGearingStore.getState().commitBatch('slider:cadenceRpm')
    state = useGearingStore.getState()
    expect(state.batchStart).toBeNull()
    expect(state.batchOwner).toBeNull()
    expect(state.past).toHaveLength(1)
    expect(state.past[0].cadenceRpm).toBe(90)
    expect(state.future).toHaveLength(0)

    useGearingStore.getState().undo()
    expect(useGearingStore.getState().configuration.cadenceRpm).toBe(90)
    useGearingStore.getState().redo()
    expect(useGearingStore.getState().configuration.cadenceRpm).toBe(100)
  })

  it('records no history when a batch returns to its starting configuration', () => {
    useGearingStore.getState().setCadence(95)
    const before = useGearingStore.getState()
    useGearingStore.getState().beginBatch('slider:cadenceRpm')
    useGearingStore.getState().setCadence(110)
    useGearingStore.getState().setCadence(95)
    useGearingStore.getState().commitBatch('slider:cadenceRpm')
    const after = useGearingStore.getState()
    expect(after.configuration).toEqual(before.configuration)
    expect(after.selectedPresetId).toBe(before.selectedPresetId)
    expect(after.past).toHaveLength(before.past.length)
    expect(after.future).toHaveLength(0)
    expect(after.batchStart).toBeNull()
  })

  it('auto-commits a changed batch owned by another owner before starting a new batch', () => {
    useGearingStore.getState().beginBatch('numeric:cadence')
    useGearingStore.getState().setCadence(95)
    expect(useGearingStore.getState().batchOwner).toBe('numeric:cadence')

    useGearingStore.getState().beginBatch('slider:cadenceRpm')
    let state = useGearingStore.getState()
    expect(state.batchOwner).toBe('slider:cadenceRpm')
    expect(state.batchStart?.cadenceRpm).toBe(95)
    expect(state.past).toHaveLength(1)
    expect(state.past[0].cadenceRpm).toBe(90)

    useGearingStore.getState().setCadence(100)
    useGearingStore.getState().commitBatch('numeric:cadence')
    expect(useGearingStore.getState().batchOwner).toBe('slider:cadenceRpm')

    useGearingStore.getState().commitBatch('slider:cadenceRpm')
    state = useGearingStore.getState()
    expect(state.past).toHaveLength(2)
    expect(state.past[1].cadenceRpm).toBe(95)
    expect(state.batchStart).toBeNull()

    useGearingStore.getState().beginBatch('owner-a')
    useGearingStore.getState().beginBatch('owner-b')
    state = useGearingStore.getState()
    expect(state.past).toHaveLength(2)
    expect(state.batchOwner).toBe('owner-b')
  })

  it('cancels batches only for the matching owner and restores the pre-batch state', () => {
    useGearingStore.getState().setCadence(95)
    const beforeConfig = cloneGearingConfig(useGearingStore.getState().configuration)
    const historyBefore = useGearingStore.getState().past.length

    useGearingStore.getState().beginBatch('numeric:cadence')
    useGearingStore.getState().setCadence(110)
    useGearingStore.getState().cancelBatch('slider:cadenceRpm')
    expect(useGearingStore.getState().configuration.cadenceRpm).toBe(110)
    expect(useGearingStore.getState().batchStart).not.toBeNull()

    useGearingStore.getState().cancelBatch('numeric:cadence')
    const state = useGearingStore.getState()
    expect(state.configuration).toEqual(beforeConfig)
    expect(state.selectedPresetId).toBe('road-compact-2x')
    expect(state.past).toHaveLength(historyBefore)
    expect(state.future).toHaveLength(0)
    expect(state.batchStart).toBeNull()
    expect(state.batchOwner).toBeNull()
  })

  it('cancels an active batch before undo and redo', () => {
    useGearingStore.getState().setCadence(85)
    useGearingStore.getState().beginBatch('slider:cadenceRpm')
    useGearingStore.getState().setCadence(100)
    useGearingStore.getState().undo()
    let state = useGearingStore.getState()
    expect(state.batchStart).toBeNull()
    expect(state.configuration.cadenceRpm).toBe(90)
    expect(state.past).toHaveLength(0)
    expect(state.future).toHaveLength(1)
    expect(state.future[0].cadenceRpm).toBe(85)

    useGearingStore.getState().redo()
    state = useGearingStore.getState()
    expect(state.configuration.cadenceRpm).toBe(85)
    expect(state.past).toHaveLength(1)
    expect(state.future).toHaveLength(0)

    useGearingStore.setState({ past: [], future: [] })
    useGearingStore.getState().beginBatch('slider:cadenceRpm')
    useGearingStore.getState().setCadence(130)
    useGearingStore.getState().undo()
    state = useGearingStore.getState()
    expect(state.configuration.cadenceRpm).toBe(85)
    expect(state.past).toHaveLength(0)
    expect(state.future).toHaveLength(0)
    expect(state.batchStart).toBeNull()
  })

  it('caps history at MAX_HISTORY and clears future on a new edit', () => {
    for (let index = 0; index < MAX_HISTORY + 12; index += 1) {
      useGearingStore.getState().setCadenceRange(40, 41 + index)
    }
    let state = useGearingStore.getState()
    expect(state.past).toHaveLength(MAX_HISTORY)
    expect(state.configuration.cadenceMaxRpm).toBe(41 + MAX_HISTORY + 11)

    useGearingStore.getState().undo()
    expect(useGearingStore.getState().future).toHaveLength(1)
    useGearingStore.getState().setCadence(77)
    state = useGearingStore.getState()
    expect(state.future).toHaveLength(0)
    expect(state.configuration.cadenceRpm).toBe(77)
  })

  it('persists only configuration, selectedPresetId and baseline', () => {
    useGearingStore.getState().setCogs([11, 12, 13, 15])
    useGearingStore.getState().setCadence(95)
    useGearingStore.getState().setSpeedUnit('mph')
    useGearingStore.getState().pinBaseline()
    useGearingStore.getState().setDimCrossChain(false)
    useGearingStore.getState().setSelectedGearId('0-0')
    useGearingStore.getState().setHoveredGearId('0-1')
    useGearingStore.getState().beginBatch('pending')

    const raw = localStorage.getItem(GEARING_STORE_KEY)
    expect(raw).not.toBeNull()
    const persisted = JSON.parse(raw ?? '{}') as {
      state?: Record<string, unknown>
      version?: number
    }
    expect(persisted.version).toBe(1)
    expect(Object.keys(persisted.state ?? {}).sort()).toEqual([
      'baseline',
      'configuration',
      'selectedPresetId',
    ])
    expect(persisted.state?.past).toBeUndefined()
    expect(persisted.state?.future).toBeUndefined()
    expect(persisted.state?.batchStart).toBeUndefined()
    expect(persisted.state?.batchOwner).toBeUndefined()
    expect(persisted.state?.selectedGearId).toBeUndefined()
    expect(persisted.state?.hoveredGearId).toBeUndefined()

    const persistedConfig = persisted.state?.configuration as GearingConfiguration
    expect(persistedConfig.cogs).toEqual([11, 12, 13, 15])
    expect(persistedConfig.cadenceRpm).toBe(95)
    expect(persistedConfig.speedUnit).toBe('mph')
    expect(persistedConfig.dimCrossChain).toBe(false)
    expect(persisted.state?.selectedPresetId).toBe('custom')
    const persistedBaseline = persisted.state?.baseline as {
      configuration: GearingConfiguration
      presetId: string
    }
    expect(persistedBaseline.configuration.dimCrossChain).toBe(true)
    expect(persistedBaseline.presetId).toBe('custom')
  })

  it('defensively normalizes corrupted persisted state on rehydration', async () => {
    localStorage.setItem(
      GEARING_STORE_KEY,
      JSON.stringify({
        state: {
          configuration: {
            drivetrainMode: '2x',
            chainrings: [999, 999, 50],
            cogs: [8, 999, 'x'],
            wheel: { rimId: 'bad', tireWidthMm: 999, customCircumferenceMm: 99999 },
            referenceWheel: { rimId: 'bad', tireWidthMm: -5 },
            cadenceRpm: 999,
            cadenceMinRpm: 200,
            cadenceMaxRpm: 10,
            speedUnit: 'furlong',
            dimCrossChain: 'yes',
          },
          selectedPresetId: 'ghost-preset',
          baseline: {
            configuration: { cadenceRpm: 95 },
            presetId: 'ghost-preset',
            pinnedAt: '2026-01-01T00:00:00.000Z',
          },
          past: [{ cadenceRpm: 999 }],
          future: [{ cadenceRpm: 999 }],
          batchStart: { cadenceRpm: 999 },
          batchOwner: 'ghost',
          selectedGearId: '0-0',
          hoveredGearId: '0-1',
        },
        version: 1,
      }),
    )

    await useGearingStore.persist.rehydrate()
    const state = useGearingStore.getState()
    expect(state.configuration.drivetrainMode).toBe('2x')
    expect(state.configuration.chainrings).toEqual([70, 50])
    expect(state.configuration.cogs).toEqual([9, 60])
    expect(state.configuration.wheel).toEqual({
      rimId: '700c',
      tireWidthMm: 75,
      customCircumferenceMm: 2600,
    })
    expect(state.configuration.referenceWheel).toEqual({
      rimId: '700c',
      tireWidthMm: 18,
      customCircumferenceMm: null,
    })
    expect(state.configuration.cadenceRpm).toBe(130)
    expect(state.configuration.cadenceMinRpm).toBe(40)
    expect(state.configuration.cadenceMaxRpm).toBe(130)
    expect(state.configuration.compareCadencesRpm).toEqual([60, 110])
    expect(state.configuration.speedUnit).toBe('kmh')
    expect(state.configuration.dimCrossChain).toBe(true)
    expect(state.selectedPresetId).toBe('custom')
    expect(state.past).toHaveLength(0)
    expect(state.future).toHaveLength(0)
    expect(state.batchStart).toBeNull()
    expect(state.batchOwner).toBeNull()
    expect(state.selectedGearId).toBeNull()
    expect(state.hoveredGearId).toBeNull()

    expect(state.baseline).not.toBeNull()
    expect(state.baseline?.configuration.cadenceRpm).toBe(95)
    expect(state.baseline?.configuration.drivetrainMode).toBe('2x')
    expect(state.baseline?.configuration.compareCadencesRpm).toEqual([60, 110])
    expect(state.baseline?.presetId).toBe('road-compact-2x')
    expect(state.baseline?.pinnedAt).toBe('2026-01-01T00:00:00.000Z')
  })

  it('reconciles persisted presets and drops empty or invalid baselines', async () => {
    localStorage.setItem(
      GEARING_STORE_KEY,
      JSON.stringify({
        state: {
          configuration: {
            drivetrainMode: '1x',
            chainrings: [50],
            cogs: [10, 11, 12, 13, 14, 16, 18, 20, 23, 27, 31, 36, 43, 52],
            wheel: { rimId: '700c', tireWidthMm: 28, customCircumferenceMm: null },
          },
          selectedPresetId: 'bogus',
          baseline: { configuration: {}, presetId: 'road-race-2x' },
        },
        version: 1,
      }),
    )

    await useGearingStore.persist.rehydrate()
    let state = useGearingStore.getState()
    expect(state.selectedPresetId).toBe('aero-1x-14s')
    expect(state.baseline).toBeNull()

    localStorage.setItem(
      GEARING_STORE_KEY,
      JSON.stringify({
        state: {
          configuration: DEFAULT_GEARING_CONFIG,
          selectedPresetId: 'road-race-2x',
          baseline: {
            configuration: { drivetrainMode: '1x', chainrings: [48], cogs: [10, 12, 52] },
            presetId: 'bogus',
          },
        },
        version: 1,
      }),
    )
    await useGearingStore.persist.rehydrate()
    state = useGearingStore.getState()
    expect(state.selectedPresetId).toBe('road-compact-2x')
    expect(state.baseline).not.toBeNull()
    expect(state.baseline?.configuration.drivetrainMode).toBe('1x')
    expect(state.baseline?.configuration.chainrings).toEqual([48])
    expect(state.baseline?.presetId).toBe('custom')
    expect(state.baseline?.pinnedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)

    localStorage.setItem(
      GEARING_STORE_KEY,
      JSON.stringify({
        state: {
          configuration: DEFAULT_GEARING_CONFIG,
          selectedPresetId: 'road-compact-2x',
          baseline: { configuration: { unknown: true }, presetId: 'road-compact-2x' },
        },
        version: 1,
      }),
    )
    await useGearingStore.persist.rehydrate()
    expect(useGearingStore.getState().baseline).toBeNull()
  })

  it('persists custom comparison cadences and defaults older persisted configs on rehydration', async () => {
    const custom = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    custom.compareCadencesRpm = [65, 105]
    localStorage.setItem(
      GEARING_STORE_KEY,
      JSON.stringify({
        state: { configuration: custom, selectedPresetId: 'custom', baseline: null },
        version: 1,
      }),
    )
    await useGearingStore.persist.rehydrate()
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([65, 105])

    const older = cloneGearingConfig(DEFAULT_GEARING_CONFIG) as unknown as Record<string, unknown>
    delete older.compareCadencesRpm
    localStorage.setItem(
      GEARING_STORE_KEY,
      JSON.stringify({
        state: { configuration: older, selectedPresetId: 'custom', baseline: null },
        version: 1,
      }),
    )
    await useGearingStore.persist.rehydrate()
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([60, 110])
  })

  it('drops persisted baselines with only an invalid compareCadencesRpm array and accepts empty arrays', async () => {
    localStorage.setItem(
      GEARING_STORE_KEY,
      JSON.stringify({
        state: {
          configuration: DEFAULT_GEARING_CONFIG,
          selectedPresetId: 'road-compact-2x',
          baseline: {
            configuration: { compareCadencesRpm: [null] },
            presetId: 'road-compact-2x',
          },
        },
        version: 1,
      }),
    )
    await useGearingStore.persist.rehydrate()
    expect(useGearingStore.getState().baseline).toBeNull()

    localStorage.setItem(
      GEARING_STORE_KEY,
      JSON.stringify({
        state: {
          configuration: DEFAULT_GEARING_CONFIG,
          selectedPresetId: 'road-compact-2x',
          baseline: {
            configuration: { compareCadencesRpm: [] },
            presetId: 'road-compact-2x',
          },
        },
        version: 1,
      }),
    )
    await useGearingStore.persist.rehydrate()
    const baseline = useGearingStore.getState().baseline
    expect(baseline).not.toBeNull()
    expect(baseline?.configuration.compareCadencesRpm).toEqual([])
  })

  it('does not throw when persisted JSON is malformed', async () => {
    localStorage.setItem(GEARING_STORE_KEY, '{not valid json')
    await expect(useGearingStore.persist.rehydrate()).resolves.toBeUndefined()
    const state = useGearingStore.getState()
    expect(state.configuration).toEqual(DEFAULT_GEARING_CONFIG)
    expect(state.selectedPresetId).toBe('road-compact-2x')
    expect(state.past).toHaveLength(0)
  })

  it('supports undoable climbing actions, non-persisted stageView and legacy climbing rehydration', async () => {
    useGearingStore.getState().setStageView('climbing')
    expect(useGearingStore.getState().stageView).toBe('climbing')
    useGearingStore.getState().setClimbingGradient(12)
    useGearingStore.getState().applyClimbingFitnessPreset('strong')
    useGearingStore.getState().setClimbingPowerW(240)
    useGearingStore.getState().setClimbingTargetCadence(82)
    useGearingStore.getState().setClimbingRiderWeight(72)
    useGearingStore.getState().setClimbingBikeWeight(8.5)
    useGearingStore.getState().setClimbingSurface('gravel')
    useGearingStore.getState().setClimbingCrankLength(165)

    let state = useGearingStore.getState()
    expect(state.configuration.climbing).toEqual({
      gradientPct: 12,
      effortMode: 'watts',
      riderWPerKg: 5.8,
      flatCruiseKmh: 28,
      customPowerW: 240,
      targetCadenceRpm: 82,
      riderWeightKg: 72,
      bikeWeightKg: 8.5,
      surface: 'gravel',
      crankLengthMm: 165,
    })

    // Climbing edits must not break matched bike preset
    expect(state.selectedPresetId).toBe('road-compact-2x')

    // Undo restores prior crank length before testing wPerKg undo
    useGearingStore.getState().undo()
    expect(useGearingStore.getState().configuration.climbing.crankLengthMm).toBe(170)

    useGearingStore.getState().setClimbingWPerKg(3.8)
    expect(useGearingStore.getState().configuration.climbing.effortMode).toBe('wPerKg')
    expect(useGearingStore.getState().configuration.climbing.riderWPerKg).toBe(3.8)

    // Batch coalescing works for climbing sliders
    const pastBefore = useGearingStore.getState().past.length
    useGearingStore.getState().beginBatch('slider:climbingGradient')
    useGearingStore.getState().setClimbingGradient(14)
    useGearingStore.getState().setClimbingGradient(16)
    useGearingStore.getState().commitBatch('slider:climbingGradient')
    expect(useGearingStore.getState().past).toHaveLength(pastBefore + 1)
    expect(useGearingStore.getState().configuration.climbing.gradientPct).toBe(16)

    // stageView is NOT persisted
    const persisted = JSON.parse(localStorage.getItem(GEARING_STORE_KEY) ?? '{}') as {
      state: Record<string, unknown>
    }
    expect(persisted.state).not.toHaveProperty('stageView')

    // Legacy persisted config without climbing rehydrates with default climbing and spectrum stageView
    const legacy = cloneGearingConfig(DEFAULT_GEARING_CONFIG) as unknown as Record<string, unknown>
    delete legacy.climbing
    localStorage.setItem(
      GEARING_STORE_KEY,
      JSON.stringify({
        state: { configuration: legacy, selectedPresetId: 'road-compact-2x', baseline: null },
        version: 1,
      }),
    )
    await useGearingStore.persist.rehydrate()
    state = useGearingStore.getState()
    expect(state.configuration.climbing).toEqual(DEFAULT_GEARING_CONFIG.climbing)
    expect(state.stageView).toBe('spectrum')
  })
})
