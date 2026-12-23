import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import {
  BIKE_GEARING_PRESETS,
  CASSETTE_PRESETS,
  CLIMBING_BOUNDS,
  CLIMBING_FITNESS_PRESETS,
  COG_BOUNDS,
  DEFAULT_GEARING_CONFIG,
  MAX_COMPARE_CADENCES,
  cloneClimbingConfig,
  generateGeometricCassette,
  getRimStandard,
  hasValidClimbingField,
  isClimbingEffortMode,
  isClimbingSurfaceId,
  isRimStandardId,
  matchBikePresetId,
  normalizeGearingConfig,
  sanitizeChainrings,
  sanitizeCogs,
  sanitizeCompareCadences,
  sanitizeWheelConfig,
} from '@/features/gearing/domain'
import type {
  BikePresetId,
  CassettePresetId,
  ClimbingEffortMode,
  ClimbingFitnessPresetId,
  ClimbingSurfaceId,
  DrivetrainMode,
  GearingConfiguration,
  RimStandardId,
  SpeedUnit,
  WheelConfig,
} from '@/features/gearing/domain'

export const GEARING_STORE_KEY = 'cycle-kit-gearing-v1'
export const MAX_HISTORY = 50
export const CADENCE_MIN = 40
export const CADENCE_MAX = 130

export type GearingStageView = 'spectrum' | 'curves' | 'climbing'

export type GearingPresetSelection = BikePresetId | 'custom'

export interface GearingBaseline {
  configuration: GearingConfiguration
  presetId: GearingPresetSelection
  pinnedAt: string
}

export interface GearingLoadOptions {
  recordHistory?: boolean
}

interface PersistedGearingState {
  configuration: GearingConfiguration
  selectedPresetId: GearingPresetSelection
  baseline: GearingBaseline | null
}

export interface GearingStore extends PersistedGearingState {
  past: GearingConfiguration[]
  future: GearingConfiguration[]
  batchStart: GearingConfiguration | null
  batchOwner: string | null
  selectedGearId: string | null
  hoveredGearId: string | null
  stageView: GearingStageView

  beginBatch: (owner?: string) => void
  commitBatch: (owner?: string) => void
  cancelBatch: (owner?: string) => void
  undo: () => void
  redo: () => void

  applyBikePreset: (presetId: BikePresetId) => void
  setDrivetrainMode: (mode: DrivetrainMode) => void
  setChainrings: (rings: number[]) => void
  setChainringAt: (index: number, teeth: number) => void
  applyCassettePreset: (presetId: CassettePresetId) => void
  setCogs: (cogs: number[]) => void
  addCog: (teeth?: number) => void
  removeCogAt: (index: number) => void
  updateCogAt: (index: number, teeth: number) => void
  generateCassette: (speeds: number, minCog: number, maxCog: number) => void
  setWheelRim: (rimId: RimStandardId) => void
  setWheelTireWidth: (mm: number) => void
  setWheelCustomCircumference: (mm: number | null) => void
  setReferenceWheel: (wheel: WheelConfig) => void
  setCadence: (rpm: number) => void
  setCadenceRange: (minRpm: number, maxRpm: number) => void
  setCompareCadences: (cadences: number[]) => void
  toggleCompareCadence: (rpm: number) => void
  setCompareCadenceSlot: (slotIndex: 0 | 1, rpm: number | null) => void
  setSpeedUnit: (unit: SpeedUnit) => void
  setDimCrossChain: (dim: boolean) => void
  setClimbingGradient: (gradientPct: number) => void
  applyClimbingFitnessPreset: (presetId: ClimbingFitnessPresetId) => void
  setClimbingWPerKg: (wPerKg: number) => void
  setClimbingFlatCruise: (kmh: number) => void
  setClimbingEffortMode: (mode: ClimbingEffortMode) => void
  setClimbingPowerW: (powerW: number) => void
  setClimbingTargetCadence: (rpm: number) => void
  setClimbingRiderWeight: (kg: number) => void
  setClimbingBikeWeight: (kg: number) => void
  setClimbingSurface: (surface: ClimbingSurfaceId) => void
  setClimbingCrankLength: (mm: number) => void
  loadConfiguration: (
    config: GearingConfiguration,
    options?: GearingLoadOptions,
  ) => void
  pinBaseline: () => void
  clearBaseline: () => void
  reset: () => void
  setSelectedGearId: (id: string | null) => void
  setHoveredGearId: (id: string | null) => void
  setStageView: (view: GearingStageView) => void
}

type GearingActions = Pick<
  GearingStore,
  | 'beginBatch'
  | 'commitBatch'
  | 'cancelBatch'
  | 'undo'
  | 'redo'
  | 'applyBikePreset'
  | 'setDrivetrainMode'
  | 'setChainrings'
  | 'setChainringAt'
  | 'applyCassettePreset'
  | 'setCogs'
  | 'addCog'
  | 'removeCogAt'
  | 'updateCogAt'
  | 'generateCassette'
  | 'setWheelRim'
  | 'setWheelTireWidth'
  | 'setWheelCustomCircumference'
  | 'setReferenceWheel'
  | 'setCadence'
  | 'setCadenceRange'
  | 'setCompareCadences'
  | 'toggleCompareCadence'
  | 'setCompareCadenceSlot'
  | 'setSpeedUnit'
  | 'setDimCrossChain'
  | 'setClimbingGradient'
  | 'applyClimbingFitnessPreset'
  | 'setClimbingWPerKg'
  | 'setClimbingFlatCruise'
  | 'setClimbingEffortMode'
  | 'setClimbingPowerW'
  | 'setClimbingTargetCadence'
  | 'setClimbingRiderWeight'
  | 'setClimbingBikeWeight'
  | 'setClimbingSurface'
  | 'setClimbingCrankLength'
  | 'loadConfiguration'
  | 'pinBaseline'
  | 'clearBaseline'
  | 'reset'
  | 'setSelectedGearId'
  | 'setHoveredGearId'
  | 'setStageView'
>

type GearingNonActionState = Omit<GearingStore, keyof GearingActions>

const MODE_DEFAULT_CHAINRINGS: Record<DrivetrainMode, readonly number[]> = {
  '1x': [48],
  '2x': [50, 34],
  '3x': [48, 36, 26],
}

const INITIAL_PRESET_ID: GearingPresetSelection =
  matchBikePresetId(DEFAULT_GEARING_CONFIG) ?? 'custom'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function wheelsEqual(a: WheelConfig, b: WheelConfig): boolean {
  return (
    a.rimId === b.rimId &&
    a.tireWidthMm === b.tireWidthMm &&
    a.customCircumferenceMm === b.customCircumferenceMm
  )
}

function numberArraysEqual(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] !== b[index]) return false
  }
  return true
}

function climbingEqual(
  a: GearingConfiguration['climbing'],
  b: GearingConfiguration['climbing'],
): boolean {
  return (
    a.gradientPct === b.gradientPct &&
    a.effortMode === b.effortMode &&
    a.riderWPerKg === b.riderWPerKg &&
    a.flatCruiseKmh === b.flatCruiseKmh &&
    a.customPowerW === b.customPowerW &&
    a.targetCadenceRpm === b.targetCadenceRpm &&
    a.riderWeightKg === b.riderWeightKg &&
    a.bikeWeightKg === b.bikeWeightKg &&
    a.surface === b.surface &&
    a.crankLengthMm === b.crankLengthMm
  )
}

export function areGearingConfigsEqual(
  a: GearingConfiguration,
  b: GearingConfiguration,
): boolean {
  return (
    a.drivetrainMode === b.drivetrainMode &&
    numberArraysEqual(a.chainrings, b.chainrings) &&
    numberArraysEqual(a.cogs, b.cogs) &&
    wheelsEqual(a.wheel, b.wheel) &&
    wheelsEqual(a.referenceWheel, b.referenceWheel) &&
    a.cadenceRpm === b.cadenceRpm &&
    a.cadenceMinRpm === b.cadenceMinRpm &&
    a.cadenceMaxRpm === b.cadenceMaxRpm &&
    numberArraysEqual(a.compareCadencesRpm, b.compareCadencesRpm) &&
    a.speedUnit === b.speedUnit &&
    a.dimCrossChain === b.dimCrossChain &&
    climbingEqual(a.climbing, b.climbing)
  )
}

function hasValidToothEntry(value: unknown): boolean {
  return Array.isArray(value) && value.some(isFiniteNumber)
}

function hasValidCompareCadencesField(value: unknown): boolean {
  if (!Array.isArray(value)) return false
  return value.length === 0 || value.some(isFiniteNumber)
}

function hasValidWheelField(value: unknown): boolean {
  if (!isRecord(value)) return false
  if (isRimStandardId(value.rimId)) return true
  if (isFiniteNumber(value.tireWidthMm)) return true
  return value.customCircumferenceMm === null || isFiniteNumber(value.customCircumferenceMm)
}

function hasRecognizedGearingField(source: Record<string, unknown>): boolean {
  return (
    source.drivetrainMode === '1x' ||
    source.drivetrainMode === '2x' ||
    source.drivetrainMode === '3x' ||
    hasValidToothEntry(source.chainrings) ||
    hasValidToothEntry(source.cogs) ||
    hasValidWheelField(source.wheel) ||
    hasValidWheelField(source.referenceWheel) ||
    isFiniteNumber(source.cadenceRpm) ||
    isFiniteNumber(source.cadenceMinRpm) ||
    isFiniteNumber(source.cadenceMaxRpm) ||
    hasValidCompareCadencesField(source.compareCadencesRpm) ||
    source.speedUnit === 'kmh' ||
    source.speedUnit === 'mph' ||
    typeof source.dimCrossChain === 'boolean' ||
    hasValidClimbingField(source.climbing)
  )
}

function reconcilePresetId(configuration: GearingConfiguration): GearingPresetSelection {
  return matchBikePresetId(configuration) ?? 'custom'
}

function normalizeBaseline(value: unknown): GearingBaseline | null {
  if (!isRecord(value) || !isRecord(value.configuration)) return null
  if (!hasRecognizedGearingField(value.configuration)) return null
  const configuration = normalizeGearingConfig(value.configuration, DEFAULT_GEARING_CONFIG)
  const presetId = reconcilePresetId(configuration)
  const pinnedAt =
    typeof value.pinnedAt === 'string' && value.pinnedAt.trim().length > 0
      ? value.pinnedAt
      : new Date().toISOString()
  return { configuration, presetId, pinnedAt }
}

function upgradePersistedState(persistedState: unknown): PersistedGearingState {
  const raw = isRecord(persistedState) ? persistedState : {}
  const configuration = normalizeGearingConfig(raw.configuration, DEFAULT_GEARING_CONFIG)
  return {
    configuration,
    selectedPresetId: reconcilePresetId(configuration),
    baseline: normalizeBaseline(raw.baseline),
  }
}

function findNextCogTeeth(cogs: readonly number[]): number {
  const used = new Set(cogs)
  const largest = cogs.length > 0 ? Math.max(...cogs) : 11
  const preferred = clamp(largest + 4, 9, 60)
  if (!used.has(preferred)) return preferred

  for (let delta = 1; delta <= 51; delta += 1) {
    const lower = preferred - delta
    if (lower >= 9 && !used.has(lower)) return lower
    const upper = preferred + delta
    if (upper <= 60 && !used.has(upper)) return upper
  }
  return preferred
}

const INITIAL_STATE: GearingNonActionState = {
  configuration: structuredCloneSafe(DEFAULT_GEARING_CONFIG),
  selectedPresetId: INITIAL_PRESET_ID,
  baseline: null,
  past: [],
  future: [],
  batchStart: null,
  batchOwner: null,
  selectedGearId: null,
  hoveredGearId: null,
  stageView: 'spectrum',
}

function structuredCloneSafe(config: GearingConfiguration): GearingConfiguration {
  return {
    ...config,
    chainrings: [...config.chainrings],
    cogs: [...config.cogs],
    wheel: { ...config.wheel },
    referenceWheel: { ...config.referenceWheel },
    compareCadencesRpm: [...config.compareCadencesRpm],
    climbing: cloneClimbingConfig(config.climbing),
  }
}

function cloneConfig(config: GearingConfiguration): GearingConfiguration {
  return structuredCloneSafe(config)
}

function resolveSelectedGearPair(
  configuration: GearingConfiguration,
  gearId: string,
): { ringTeeth: number; cogTeeth: number } | null {
  const match = /^(\d+)-(\d+)$/.exec(gearId)
  if (!match) return null
  const ringIndex = Number(match[1])
  const cogIndex = Number(match[2])
  const ringTeeth = configuration.chainrings[ringIndex]
  const cogTeeth = configuration.cogs[cogIndex]
  if (ringTeeth === undefined || cogTeeth === undefined) return null
  return { ringTeeth, cogTeeth }
}

function remapSelectedGearId(
  previous: GearingConfiguration,
  next: GearingConfiguration,
  selectedGearId: string | null,
): string | null {
  if (selectedGearId === null) return null
  const pair = resolveSelectedGearPair(previous, selectedGearId)
  if (!pair) return null
  const nextRingIndex = next.chainrings.indexOf(pair.ringTeeth)
  const nextCogIndex = next.cogs.indexOf(pair.cogTeeth)
  if (nextRingIndex < 0 || nextCogIndex < 0) return null
  return `${nextRingIndex}-${nextCogIndex}`
}

function selectionPatchForTransition(
  previous: GearingConfiguration,
  next: GearingConfiguration,
  selectedGearId: string | null,
): Partial<GearingStore> {
  const topologyChanged =
    !numberArraysEqual(previous.chainrings, next.chainrings) ||
    !numberArraysEqual(previous.cogs, next.cogs)
  if (!topologyChanged) return {}
  return {
    hoveredGearId: null,
    selectedGearId: remapSelectedGearId(previous, next, selectedGearId),
  }
}

function pushPast(
  past: readonly GearingConfiguration[],
  configuration: GearingConfiguration,
): GearingConfiguration[] {
  return [...past, cloneConfig(configuration)].slice(-MAX_HISTORY)
}

export const useGearingStore = create<GearingStore>()(
  persist(
    (set, get) => {
      const applyUpdate = (
        updater: (current: GearingConfiguration) => GearingConfiguration,
      ): boolean => {
        const state = get()
        const current = state.configuration
        const candidate = normalizeGearingConfig(
          updater(cloneConfig(current)),
          DEFAULT_GEARING_CONFIG,
        )
        const reconciled = reconcilePresetId(candidate)

        if (areGearingConfigsEqual(current, candidate)) {
          if (state.selectedPresetId !== reconciled) {
            set({ selectedPresetId: reconciled })
          }
          return false
        }

        const patch: Partial<GearingStore> = {
          configuration: candidate,
          selectedPresetId: reconciled,
          ...selectionPatchForTransition(current, candidate, state.selectedGearId),
        }
        if (state.batchStart === null) {
          patch.past = pushPast(state.past, current)
          patch.future = []
        }
        set(patch)
        return true
      }

      return {
        ...INITIAL_STATE,

        beginBatch: (owner) => {
          const nextOwner = owner ?? 'default'
          const state = get()
          if (state.batchStart) {
            if (state.batchOwner === nextOwner) return
            if (areGearingConfigsEqual(state.batchStart, state.configuration)) {
              set({
                batchStart: cloneConfig(state.configuration),
                batchOwner: nextOwner,
              })
              return
            }
            set({
              batchStart: cloneConfig(state.configuration),
              batchOwner: nextOwner,
              past: pushPast(state.past, state.batchStart),
              future: [],
            })
            return
          }
          set({
            batchStart: cloneConfig(state.configuration),
            batchOwner: nextOwner,
          })
        },

        commitBatch: (owner) => {
          const state = get()
          if (!state.batchStart) return
          if (owner !== undefined && state.batchOwner !== owner) return
          if (areGearingConfigsEqual(state.batchStart, state.configuration)) {
            set({ batchStart: null, batchOwner: null })
            return
          }
          set({
            batchStart: null,
            batchOwner: null,
            past: pushPast(state.past, state.batchStart),
            future: [],
          })
        },

        cancelBatch: (owner) => {
          const state = get()
          if (!state.batchStart) return
          if (owner !== undefined && state.batchOwner !== owner) return
          const restored = cloneConfig(state.batchStart)
          set({
            configuration: restored,
            selectedPresetId: reconcilePresetId(restored),
            ...selectionPatchForTransition(
              state.configuration,
              restored,
              state.selectedGearId,
            ),
            batchStart: null,
            batchOwner: null,
          })
        },

        undo: () => {
          let state = get()
          if (state.batchStart) {
            const restored = cloneConfig(state.batchStart)
            set({
              configuration: restored,
              selectedPresetId: reconcilePresetId(restored),
              ...selectionPatchForTransition(
                state.configuration,
                restored,
                state.selectedGearId,
              ),
              batchStart: null,
              batchOwner: null,
            })
            state = get()
          } else if (state.batchOwner !== null) {
            set({ batchOwner: null })
            state = get()
          }

          const entry = state.past[state.past.length - 1]
          if (!entry) return
          const restored = cloneConfig(entry)
          set({
            configuration: restored,
            selectedPresetId: reconcilePresetId(restored),
            ...selectionPatchForTransition(
              state.configuration,
              restored,
              state.selectedGearId,
            ),
            batchStart: null,
            batchOwner: null,
            past: state.past.slice(0, -1),
            future: [...state.future, cloneConfig(state.configuration)].slice(-MAX_HISTORY),
          })
        },

        redo: () => {
          let state = get()
          if (state.batchStart) {
            const restored = cloneConfig(state.batchStart)
            set({
              configuration: restored,
              selectedPresetId: reconcilePresetId(restored),
              ...selectionPatchForTransition(
                state.configuration,
                restored,
                state.selectedGearId,
              ),
              batchStart: null,
              batchOwner: null,
            })
            state = get()
          } else if (state.batchOwner !== null) {
            set({ batchOwner: null })
            state = get()
          }

          const entry = state.future[state.future.length - 1]
          if (!entry) return
          const restored = cloneConfig(entry)
          set({
            configuration: restored,
            selectedPresetId: reconcilePresetId(restored),
            ...selectionPatchForTransition(
              state.configuration,
              restored,
              state.selectedGearId,
            ),
            batchStart: null,
            batchOwner: null,
            past: pushPast(state.past, state.configuration),
            future: state.future.slice(0, -1),
          })
        },

        applyBikePreset: (presetId) => {
          const preset = BIKE_GEARING_PRESETS.find((item) => item.id === presetId)
          if (!preset) return
          applyUpdate((current) => ({
            ...current,
            drivetrainMode: preset.drivetrainMode,
            chainrings: [...preset.chainrings],
            cogs: [...preset.cogs],
            wheel: { ...preset.wheel },
          }))
        },

        setDrivetrainMode: (mode) => {
          if (mode !== '1x' && mode !== '2x' && mode !== '3x') return
          const state = get()
          if (state.configuration.drivetrainMode === mode) return
          applyUpdate((current) => ({
            ...current,
            drivetrainMode: mode,
            chainrings: [...MODE_DEFAULT_CHAINRINGS[mode]],
          }))
        },

        setChainrings: (rings) => {
          applyUpdate((current) => ({
            ...current,
            chainrings: sanitizeChainrings(rings, current.drivetrainMode),
          }))
        },

        setChainringAt: (index, teeth) => {
          const state = get()
          const current = state.configuration
          if (!Number.isInteger(index) || index < 0 || index >= current.chainrings.length) {
            return
          }
          if (!Number.isFinite(teeth)) return
          applyUpdate((config) => ({
            ...config,
            chainrings: sanitizeChainrings(
              config.chainrings.map((value, ringIndex) =>
                ringIndex === index ? teeth : value,
              ),
              config.drivetrainMode,
            ),
          }))
        },

        applyCassettePreset: (presetId) => {
          const preset = CASSETTE_PRESETS.find((item) => item.id === presetId)
          if (!preset) return
          applyUpdate((current) => ({
            ...current,
            cogs: [...preset.cogs],
          }))
        },

        setCogs: (cogs) => {
          applyUpdate((current) => ({
            ...current,
            cogs: sanitizeCogs(cogs),
          }))
        },

        addCog: (teeth) => {
          const state = get()
          const current = state.configuration
          if (current.cogs.length >= 15) return
          if (teeth !== undefined && !Number.isFinite(teeth)) return
          const nextTeeth =
            teeth === undefined
              ? findNextCogTeeth(current.cogs)
              : clamp(Math.round(teeth), 9, 60)
          applyUpdate((config) => ({
            ...config,
            cogs: sanitizeCogs([...config.cogs, nextTeeth]),
          }))
        },

        removeCogAt: (index) => {
          const state = get()
          const current = state.configuration
          if (current.cogs.length <= 1) return
          if (!Number.isInteger(index) || index < 0 || index >= current.cogs.length) return
          applyUpdate((config) => ({
            ...config,
            cogs: sanitizeCogs(config.cogs.filter((_, cogIndex) => cogIndex !== index)),
          }))
        },

        updateCogAt: (index, teeth) => {
          const state = get()
          const current = state.configuration
          if (!Number.isInteger(index) || index < 0 || index >= current.cogs.length) return
          if (!Number.isFinite(teeth)) return
          const clampedTeeth = clamp(
            Math.round(teeth),
            COG_BOUNDS.min,
            COG_BOUNDS.max,
          )
          const collides = current.cogs.some(
            (cog, cogIndex) => cogIndex !== index && cog === clampedTeeth,
          )
          if (collides) return
          applyUpdate((config) => {
            const nextCogs = config.cogs.map((value, cogIndex) =>
              cogIndex === index ? clampedTeeth : value,
            )
            nextCogs.sort((a, b) => a - b)
            return {
              ...config,
              cogs: nextCogs,
            }
          })
        },

        generateCassette: (speeds, minCog, maxCog) => {
          applyUpdate((current) => ({
            ...current,
            cogs: sanitizeCogs(generateGeometricCassette(speeds, minCog, maxCog)),
          }))
        },

        setWheelRim: (rimId) => {
          if (!isRimStandardId(rimId)) return
          const standard = getRimStandard(rimId)
          applyUpdate((current) => ({
            ...current,
            wheel: {
              ...current.wheel,
              rimId,
              tireWidthMm: standard.defaultTireMm,
              customCircumferenceMm: null,
            },
          }))
        },

        setWheelTireWidth: (mm) => {
          if (!Number.isFinite(mm)) return
          applyUpdate((current) => ({
            ...current,
            wheel: sanitizeWheelConfig(
              {
                ...current.wheel,
                tireWidthMm: mm,
                customCircumferenceMm: null,
              },
              current.wheel,
            ),
          }))
        },

        setWheelCustomCircumference: (mm) => {
          const customCircumferenceMm =
            typeof mm === 'number' && Number.isFinite(mm)
              ? clamp(Math.round(mm), 900, 2600)
              : null
          applyUpdate((current) => ({
            ...current,
            wheel: {
              ...current.wheel,
              customCircumferenceMm,
            },
          }))
        },

        setReferenceWheel: (wheel) => {
          applyUpdate((current) => ({
            ...current,
            referenceWheel: sanitizeWheelConfig(wheel, current.referenceWheel),
          }))
        },

        setCadence: (rpm) => {
          if (!Number.isFinite(rpm)) return
          applyUpdate((current) => ({
            ...current,
            cadenceRpm: clamp(rpm, CADENCE_MIN, CADENCE_MAX),
          }))
        },

        setCadenceRange: (minRpm, maxRpm) => {
          const state = get()
          const current = state.configuration
          let nextMin = isFiniteNumber(minRpm)
            ? clamp(minRpm, CADENCE_MIN, CADENCE_MAX)
            : current.cadenceMinRpm
          let nextMax = isFiniteNumber(maxRpm)
            ? clamp(maxRpm, CADENCE_MIN, CADENCE_MAX)
            : current.cadenceMaxRpm
          if (nextMin > nextMax) {
            const swapped = nextMin
            nextMin = nextMax
            nextMax = swapped
          }
          applyUpdate((config) => ({
            ...config,
            cadenceMinRpm: nextMin,
            cadenceMaxRpm: nextMax,
          }))
        },

        setCompareCadences: (cadences) => {
          applyUpdate((current) => ({
            ...current,
            compareCadencesRpm: sanitizeCompareCadences(
              cadences,
              current.compareCadencesRpm,
            ),
          }))
        },

        toggleCompareCadence: (rpm) => {
          if (!Number.isFinite(rpm)) return
          const target = clamp(Math.round(rpm), CADENCE_MIN, CADENCE_MAX)
          applyUpdate((current) => {
            const existing = current.compareCadencesRpm
            if (existing.includes(target)) {
              return {
                ...current,
                compareCadencesRpm: existing.filter((value) => value !== target),
              }
            }
            if (existing.length >= MAX_COMPARE_CADENCES) return current
            return {
              ...current,
              compareCadencesRpm: sanitizeCompareCadences(
                [...existing, target],
                existing,
              ),
            }
          })
        },

        setCompareCadenceSlot: (slotIndex, rpm) => {
          if (slotIndex !== 0 && slotIndex !== 1) return
          if (rpm !== null && !Number.isFinite(rpm)) return
          applyUpdate((current) => {
            const existing = current.compareCadencesRpm
            if (rpm === null) {
              if (slotIndex >= existing.length) return current
              return {
                ...current,
                compareCadencesRpm: existing.filter((_, index) => index !== slotIndex),
              }
            }

            const target = clamp(Math.round(rpm), CADENCE_MIN, CADENCE_MAX)
            const otherIndex = slotIndex === 0 ? 1 : 0
            if (existing[otherIndex] === target) return current

            // Both slots off: enabling Scenario 2 cleanly activates a lone value.
            if (slotIndex === 1 && existing.length === 0) {
              return {
                ...current,
                compareCadencesRpm: [target],
              }
            }

            const next = [...existing]
            if (slotIndex < next.length) next[slotIndex] = target
            else if (slotIndex === next.length) next.push(target)
            else return current
            return {
              ...current,
              compareCadencesRpm: next,
            }
          })
        },

        setSpeedUnit: (unit) => {
          if (unit !== 'kmh' && unit !== 'mph') return
          applyUpdate((current) => ({
            ...current,
            speedUnit: unit,
          }))
        },

        setDimCrossChain: (dim) => {
          if (typeof dim !== 'boolean') return
          applyUpdate((current) => ({
            ...current,
            dimCrossChain: dim,
          }))
        },

        setClimbingGradient: (gradientPct) => {
          if (!Number.isFinite(gradientPct)) return
          applyUpdate((current) => ({
            ...current,
            climbing: {
              ...current.climbing,
              gradientPct: clamp(
                gradientPct,
                CLIMBING_BOUNDS.gradientPct.min,
                CLIMBING_BOUNDS.gradientPct.max,
              ),
            },
          }))
        },

        applyClimbingFitnessPreset: (presetId) => {
          const preset = CLIMBING_FITNESS_PRESETS.find((item) => item.id === presetId)
          if (!preset) return
          applyUpdate((current) => ({
            ...current,
            climbing: {
              ...current.climbing,
              effortMode: 'wPerKg',
              riderWPerKg: preset.riderWPerKg,
            },
          }))
        },

        setClimbingWPerKg: (wPerKg) => {
          if (!Number.isFinite(wPerKg)) return
          applyUpdate((current) => ({
            ...current,
            climbing: {
              ...current.climbing,
              effortMode: 'wPerKg',
              riderWPerKg: clamp(
                wPerKg,
                CLIMBING_BOUNDS.riderWPerKg.min,
                CLIMBING_BOUNDS.riderWPerKg.max,
              ),
            },
          }))
        },

        setClimbingFlatCruise: (kmh) => {
          if (!Number.isFinite(kmh)) return
          applyUpdate((current) => ({
            ...current,
            climbing: {
              ...current.climbing,
              effortMode: 'flatSpeed',
              flatCruiseKmh: clamp(
                kmh,
                CLIMBING_BOUNDS.flatCruiseKmh.min,
                CLIMBING_BOUNDS.flatCruiseKmh.max,
              ),
            },
          }))
        },

        setClimbingEffortMode: (mode) => {
          if (!isClimbingEffortMode(mode)) return
          applyUpdate((current) => ({
            ...current,
            climbing: {
              ...current.climbing,
              effortMode: mode,
            },
          }))
        },

        setClimbingPowerW: (powerW) => {
          if (!Number.isFinite(powerW)) return
          applyUpdate((current) => ({
            ...current,
            climbing: {
              ...current.climbing,
              effortMode: 'watts',
              customPowerW: clamp(
                powerW,
                CLIMBING_BOUNDS.customPowerW.min,
                CLIMBING_BOUNDS.customPowerW.max,
              ),
            },
          }))
        },

        setClimbingTargetCadence: (rpm) => {
          if (!Number.isFinite(rpm)) return
          applyUpdate((current) => ({
            ...current,
            climbing: {
              ...current.climbing,
              targetCadenceRpm: clamp(
                rpm,
                CLIMBING_BOUNDS.targetCadenceRpm.min,
                CLIMBING_BOUNDS.targetCadenceRpm.max,
              ),
            },
          }))
        },

        setClimbingRiderWeight: (kg) => {
          if (!Number.isFinite(kg)) return
          applyUpdate((current) => ({
            ...current,
            climbing: {
              ...current.climbing,
              riderWeightKg: clamp(
                kg,
                CLIMBING_BOUNDS.riderWeightKg.min,
                CLIMBING_BOUNDS.riderWeightKg.max,
              ),
            },
          }))
        },

        setClimbingBikeWeight: (kg) => {
          if (!Number.isFinite(kg)) return
          applyUpdate((current) => ({
            ...current,
            climbing: {
              ...current.climbing,
              bikeWeightKg: clamp(
                kg,
                CLIMBING_BOUNDS.bikeWeightKg.min,
                CLIMBING_BOUNDS.bikeWeightKg.max,
              ),
            },
          }))
        },

        setClimbingSurface: (surface) => {
          if (!isClimbingSurfaceId(surface)) return
          applyUpdate((current) => ({
            ...current,
            climbing: {
              ...current.climbing,
              surface,
            },
          }))
        },

        setClimbingCrankLength: (mm) => {
          if (!Number.isFinite(mm)) return
          applyUpdate((current) => ({
            ...current,
            climbing: {
              ...current.climbing,
              crankLengthMm: clamp(
                mm,
                CLIMBING_BOUNDS.crankLengthMm.min,
                CLIMBING_BOUNDS.crankLengthMm.max,
              ),
            },
          }))
        },

        loadConfiguration: (config, options) => {
          const recordHistory = options?.recordHistory !== false
          const state = get()
          const nextConfiguration = normalizeGearingConfig(config, DEFAULT_GEARING_CONFIG)
          const nextPresetId = reconcilePresetId(nextConfiguration)
          const changed =
            nextPresetId !== state.selectedPresetId ||
            !areGearingConfigsEqual(state.configuration, nextConfiguration)

          if (!changed) {
            if (!recordHistory && state.future.length > 0) {
              set({
                batchStart: null,
                batchOwner: null,
                future: [],
              })
            } else if (state.batchStart !== null || state.batchOwner !== null) {
              set({ batchStart: null, batchOwner: null })
            }
            return
          }

          const patch: Partial<GearingStore> = {
            configuration: nextConfiguration,
            selectedPresetId: nextPresetId,
            ...selectionPatchForTransition(
              state.configuration,
              nextConfiguration,
              state.selectedGearId,
            ),
            batchStart: null,
            batchOwner: null,
          }
          if (recordHistory) {
            patch.past = pushPast(state.past, state.configuration)
            patch.future = []
          } else {
            patch.future = []
          }
          set(patch)
        },

        pinBaseline: () => {
          const state = get()
          set({
            baseline: {
              configuration: cloneConfig(state.configuration),
              presetId: state.selectedPresetId,
              pinnedAt: new Date().toISOString(),
            },
          })
        },

        clearBaseline: () => set({ baseline: null }),

        reset: () => {
          const state = get()
          const defaults = cloneConfig(DEFAULT_GEARING_CONFIG)
          const defaultPresetId = reconcilePresetId(defaults)
          if (areGearingConfigsEqual(state.configuration, defaults)) {
            if (
              state.batchStart !== null ||
              state.batchOwner !== null ||
              state.selectedPresetId !== defaultPresetId
            ) {
              set({
                selectedPresetId: defaultPresetId,
                batchStart: null,
                batchOwner: null,
              })
            }
            return
          }
          set({
            configuration: defaults,
            selectedPresetId: defaultPresetId,
            ...selectionPatchForTransition(
              state.configuration,
              defaults,
              state.selectedGearId,
            ),
            batchStart: null,
            batchOwner: null,
            past: pushPast(state.past, state.configuration),
            future: [],
          })
        },

        setSelectedGearId: (id) => set({ selectedGearId: id }),
        setHoveredGearId: (id) => set({ hoveredGearId: id }),
        setStageView: (view) => {
          if (view !== 'spectrum' && view !== 'curves' && view !== 'climbing') return
          set({ stageView: view })
        },
      }
    },
    {
      name: GEARING_STORE_KEY,
      storage: createJSONStorage(() => localStorage),
      version: 1,
      migrate: (persistedState) => persistedState as PersistedGearingState,
      partialize: (state): PersistedGearingState => ({
        configuration: state.configuration,
        selectedPresetId: state.selectedPresetId,
        baseline: state.baseline,
      }),
      merge: (persistedState, currentState): GearingStore => {
        const upgraded = upgradePersistedState(persistedState)
        return {
          ...currentState,
          configuration: upgraded.configuration,
          selectedPresetId: upgraded.selectedPresetId,
          baseline: upgraded.baseline,
          past: [],
          future: [],
          batchStart: null,
          batchOwner: null,
          selectedGearId: null,
          hoveredGearId: null,
          stageView: 'spectrum',
        }
      },
    },
  ),
)

export function getInitialGearingState(): GearingNonActionState {
  return {
    ...INITIAL_STATE,
    configuration: cloneConfig(DEFAULT_GEARING_CONFIG),
    past: [],
    future: [],
    batchStart: null,
    batchOwner: null,
    selectedGearId: null,
    hoveredGearId: null,
    stageView: 'spectrum',
  }
}
