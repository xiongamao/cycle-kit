import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import {
  CONTROL_SECTIONS,
  FRAME_PRESETS,
  cloneConfiguration,
  createPresetConfiguration,
  getParameter,
  isLegacyConfigurationSource,
  migrateLegacyConfiguration,
  setParameter,
  withParameter,
} from '@/features/fitting/domain'
import type {
  BikeConfiguration,
  ControlPath,
  ControlSectionId,
} from '@/features/fitting/domain'

export const FITTING_STORE_KEY = 'cycle-kit-fitting-v1'
export const MAX_HISTORY = 50

export type LayerKey = 'showGrid' | 'showRider' | 'showAnnotations'

export interface FittingLayers {
  showGrid: boolean
  showRider: boolean
  showAnnotations: boolean
}

export interface BaselineState {
  configuration: BikeConfiguration
  presetId: string
}

export interface HistoryEntry {
  configuration: BikeConfiguration
  selectedPreset: string
}

export interface FittingHistory {
  past: HistoryEntry[]
  future: HistoryEntry[]
}

export interface ParameterUpdate {
  path: ControlPath
  value: number
}

interface PersistedFittingState {
  configuration: BikeConfiguration
  selectedPreset: string
  activeSection: ControlSectionId
  baseline: BaselineState | null
  layers: FittingLayers
}

export interface FittingStore extends PersistedFittingState {
  history: FittingHistory
  /** Pre-gesture snapshot for an active continuous edit (drag / batch). */
  batchStart: HistoryEntry | null
  /** Owner of the active batch so stale handlers cannot commit another gesture. */
  batchOwner: string | null

  beginBatch: (owner?: string) => void
  commitBatch: (owner?: string) => void
  cancelBatch: (owner?: string) => void
  setParameterValue: (
    path: ControlPath,
    value: number,
    options?: { recordHistory?: boolean },
  ) => void
  applyBatchParameters: (updates: readonly ParameterUpdate[]) => void
  selectPreset: (presetId: string) => void
  loadConfiguration: (
    config: BikeConfiguration,
    options?: { presetId?: string; recordHistory?: boolean },
  ) => void
  pinBaseline: () => void
  clearBaseline: () => void
  undo: () => void
  redo: () => void
  setActiveSection: (section: ControlSectionId) => void
  toggleLayer: (layer: LayerKey) => void
  reset: () => void
}

const DEFAULT_LAYERS: FittingLayers = {
  showGrid: true,
  showRider: true,
  showAnnotations: true,
}

const SECTION_IDS: readonly ControlSectionId[] = ['frame', 'setup', 'rider']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Defensively rebuild a configuration from untrusted data, clamping to control bounds. */
export function normalizeConfiguration(source: unknown): BikeConfiguration {
  if (isRecord(source) && isLegacyConfigurationSource(source)) {
    const migrated = migrateLegacyConfiguration(source)
    if (migrated) return migrated
  }

  const configuration = cloneConfiguration()
  if (!isRecord(source)) return configuration

  for (const section of CONTROL_SECTIONS) {
    for (const control of section.controls) {
      const separator = control.path.indexOf('.')
      const group = source[control.path.slice(0, separator)]
      if (!isRecord(group)) continue
      const value = group[control.path.slice(separator + 1)]
      if (typeof value === 'number' && Number.isFinite(value)) {
        setParameter(configuration, control.path, value)
      }
    }
  }
  return configuration
}

export function normalizePresetId(value: unknown): string {
  if (typeof value === 'string' && FRAME_PRESETS.some((preset) => preset.id === value)) {
    return value
  }
  return 'custom'
}

function normalizeSection(value: unknown): ControlSectionId {
  return SECTION_IDS.includes(value as ControlSectionId) ? (value as ControlSectionId) : 'frame'
}

function normalizeLayers(value: unknown): FittingLayers {
  if (!isRecord(value)) return { ...DEFAULT_LAYERS }
  return {
    showGrid: typeof value.showGrid === 'boolean' ? value.showGrid : DEFAULT_LAYERS.showGrid,
    showRider: typeof value.showRider === 'boolean' ? value.showRider : DEFAULT_LAYERS.showRider,
    showAnnotations:
      typeof value.showAnnotations === 'boolean'
        ? value.showAnnotations
        : DEFAULT_LAYERS.showAnnotations,
  }
}

const BIKE_GROUPS = new Set(['frame', 'saddle', 'cockpit', 'drivetrain'])

function bikeDimensionsMatchPreset(configuration: BikeConfiguration, presetId: string): boolean {
  const presetConfiguration = createPresetConfiguration(presetId)
  for (const section of CONTROL_SECTIONS) {
    for (const control of section.controls) {
      const group = control.path.slice(0, control.path.indexOf('.'))
      if (!BIKE_GROUPS.has(group)) continue
      if (getParameter(configuration, control.path) !== getParameter(presetConfiguration, control.path)) {
        return false
      }
    }
  }
  return true
}

function reconcilePresetId(presetId: string, configuration: BikeConfiguration): string {
  if (presetId === 'custom') return 'custom'
  if (!FRAME_PRESETS.some((preset) => preset.id === presetId)) return 'custom'
  return bikeDimensionsMatchPreset(configuration, presetId) ? presetId : 'custom'
}

function hasValidNumericParameter(source: unknown): boolean {
  if (!isRecord(source)) return false
  if (isLegacyConfigurationSource(source)) {
    return migrateLegacyConfiguration(source) !== null
  }
  for (const section of CONTROL_SECTIONS) {
    for (const control of section.controls) {
      const separator = control.path.indexOf('.')
      const group = source[control.path.slice(0, separator)]
      if (!isRecord(group)) continue
      const value = group[control.path.slice(separator + 1)]
      if (typeof value === 'number' && Number.isFinite(value)) return true
    }
  }
  return false
}

function normalizeBaseline(value: unknown): BaselineState | null {
  if (!isRecord(value) || !isRecord(value.configuration)) return null
  if (!hasValidNumericParameter(value.configuration)) return null
  const configuration = normalizeConfiguration(value.configuration)
  return {
    configuration,
    presetId: reconcilePresetId(normalizePresetId(value.presetId), configuration),
  }
}

function configurationsEqual(a: BikeConfiguration, b: BikeConfiguration): boolean {
  for (const section of CONTROL_SECTIONS) {
    for (const control of section.controls) {
      if (getParameter(a, control.path) !== getParameter(b, control.path)) return false
    }
  }
  return true
}

function createSnapshot(state: {
  configuration: BikeConfiguration
  selectedPreset: string
}): HistoryEntry {
  return {
    configuration: cloneConfiguration(state.configuration),
    selectedPreset: state.selectedPreset,
  }
}

function pushHistory(history: FittingHistory, entry: HistoryEntry): FittingHistory {
  return {
    past: [...history.past, entry].slice(-MAX_HISTORY),
    future: [],
  }
}

interface UpgradedPersistedState {
  configuration: BikeConfiguration
  selectedPreset: string
  baseline: BaselineState | null
  raw: Record<string, unknown>
}

/**
 * Upgrade persisted state from unversioned/v1 shapes to v2. Legacy v1
 * configurations (current and baseline) are migrated through the mechanical
 * conversion, and preset ids are reconciled against the migrated v2 presets.
 */
function upgradePersistedState(persistedState: unknown): UpgradedPersistedState {
  const raw = isRecord(persistedState) ? persistedState : {}
  const configuration = normalizeConfiguration(raw.configuration)
  const selectedPreset = reconcilePresetId(normalizePresetId(raw.selectedPreset), configuration)
  const baseline = normalizeBaseline(raw.baseline)
  return { configuration, selectedPreset, baseline, raw }
}

const INITIAL_STATE: Omit<FittingStore, keyof FittingActions> = {
  configuration: cloneConfiguration(),
  selectedPreset: 'custom',
  activeSection: 'frame',
  baseline: null,
  layers: { ...DEFAULT_LAYERS },
  history: { past: [], future: [] },
  batchStart: null,
  batchOwner: null,
}

type FittingActions = Pick<
  FittingStore,
  | 'beginBatch'
  | 'commitBatch'
  | 'cancelBatch'
  | 'setParameterValue'
  | 'applyBatchParameters'
  | 'selectPreset'
  | 'loadConfiguration'
  | 'pinBaseline'
  | 'clearBaseline'
  | 'undo'
  | 'redo'
  | 'setActiveSection'
  | 'toggleLayer'
  | 'reset'
>

export const useFittingStore = create<FittingStore>()(
  persist(
    (set, get) => ({
      ...INITIAL_STATE,

      beginBatch: (owner) => {
        const nextOwner = owner ?? 'default'
        const state = get()
        if (state.batchStart) {
          if (state.batchOwner === nextOwner) return
          // Commit the previous owner before starting a fresh gesture.
          if (configurationsEqual(state.batchStart.configuration, state.configuration)) {
            const nextSelectedPreset = state.batchStart.selectedPreset
            const nextSnapshot: HistoryEntry = {
              configuration: cloneConfiguration(state.configuration),
              selectedPreset: nextSelectedPreset,
            }
            set({
              batchStart: nextSnapshot,
              batchOwner: nextOwner,
              selectedPreset: nextSelectedPreset,
            })
            return
          }
          set({
            batchStart: createSnapshot(state),
            batchOwner: nextOwner,
            history: pushHistory(state.history, state.batchStart),
          })
          return
        }
        set({
          batchStart: createSnapshot(state),
          batchOwner: nextOwner,
        })
      },

      commitBatch: (owner) => {
        const state = get()
        if (!state.batchStart) return
        if (owner !== undefined && state.batchOwner !== owner) return
        if (configurationsEqual(state.batchStart.configuration, state.configuration)) {
          // Dragging away and back to the exact start value leaves no history noise.
          set({
            batchStart: null,
            batchOwner: null,
            selectedPreset: state.batchStart.selectedPreset,
          })
          return
        }
        set({
          batchStart: null,
          batchOwner: null,
          history: pushHistory(state.history, state.batchStart),
        })
      },

      cancelBatch: (owner) => {
        const state = get()
        if (!state.batchStart) return
        if (owner !== undefined && state.batchOwner !== owner) return
        set({
          configuration: cloneConfiguration(state.batchStart.configuration),
          selectedPreset: state.batchStart.selectedPreset,
          batchStart: null,
          batchOwner: null,
        })
      },

      setParameterValue: (path, value, options) => {
        if (!Number.isFinite(value)) return
        const state = get()
        const nextConfiguration = withParameter(state.configuration, path, value)
        if (configurationsEqual(state.configuration, nextConfiguration)) return

        const patch: Partial<FittingStore> = {
          configuration: nextConfiguration,
          selectedPreset: path.startsWith('rider.') ? state.selectedPreset : 'custom',
        }
        if (options?.recordHistory !== false && state.batchStart === null) {
          patch.history = pushHistory(state.history, createSnapshot(state))
        }
        set(patch)
      },

      applyBatchParameters: (updates) => {
        const state = get()
        let nextConfiguration = state.configuration

        for (const update of updates) {
          if (!Number.isFinite(update.value)) continue
          nextConfiguration = withParameter(nextConfiguration, update.path, update.value)
        }
        if (configurationsEqual(state.configuration, nextConfiguration)) return

        const riderOnly = updates.every((update) => update.path.startsWith('rider.'))
        const patch: Partial<FittingStore> = {
          configuration: nextConfiguration,
          selectedPreset: riderOnly ? state.selectedPreset : 'custom',
        }
        if (state.batchStart === null) {
          patch.history = pushHistory(state.history, createSnapshot(state))
        }
        set(patch)
      },

      selectPreset: (presetId) => {
        if (presetId === 'custom') {
          set({ selectedPreset: 'custom', batchStart: null, batchOwner: null })
          return
        }
        const preset = FRAME_PRESETS.find((item) => item.id === presetId)
        if (!preset) {
          set({ selectedPreset: 'custom', batchStart: null, batchOwner: null })
          return
        }

        const state = get()
        const presetConfiguration = createPresetConfiguration(presetId)
        // Keep the rider's own body measurements when comparing frame sizes.
        const nextConfiguration: BikeConfiguration = {
          frame: { ...presetConfiguration.frame },
          saddle: { ...presetConfiguration.saddle },
          cockpit: { ...presetConfiguration.cockpit },
          drivetrain: { ...presetConfiguration.drivetrain },
          rider: { ...state.configuration.rider },
        }
        if (
          state.selectedPreset === presetId &&
          configurationsEqual(state.configuration, nextConfiguration)
        ) {
          if (state.batchStart !== null || state.batchOwner !== null) {
            set({ batchStart: null, batchOwner: null })
          }
          return
        }

        set({
          configuration: nextConfiguration,
          selectedPreset: presetId,
          batchStart: null,
          batchOwner: null,
          history: pushHistory(state.history, createSnapshot(state)),
        })
      },

      loadConfiguration: (config, options) => {
        const { presetId = 'custom', recordHistory = true } = options ?? {}
        const state = get()
        const nextConfiguration = normalizeConfiguration(config)
        const nextPreset = reconcilePresetId(normalizePresetId(presetId), nextConfiguration)
        const changed =
          nextPreset !== state.selectedPreset ||
          !configurationsEqual(state.configuration, nextConfiguration)
        if (!changed) {
          if (!recordHistory && (state.history.future.length > 0 || state.batchStart !== null)) {
            set({
              batchStart: null,
              batchOwner: null,
              history: { past: state.history.past, future: [] },
            })
          } else if (state.batchStart !== null || state.batchOwner !== null) {
            set({ batchStart: null, batchOwner: null })
          }
          return
        }

        const patch: Partial<FittingStore> = {
          configuration: nextConfiguration,
          selectedPreset: nextPreset,
          batchStart: null,
          batchOwner: null,
        }
        if (recordHistory) {
          patch.history = pushHistory(state.history, createSnapshot(state))
        } else {
          patch.history = { past: state.history.past, future: [] }
        }
        set(patch)
      },

      pinBaseline: () => {
        const state = get()
        set({
          baseline: {
            configuration: cloneConfiguration(state.configuration),
            presetId: state.selectedPreset,
          },
        })
      },

      clearBaseline: () => set({ baseline: null }),

      undo: () => {
        let state = get()
        if (state.batchStart) {
          // Cancel any in-progress drag before stepping through committed history.
          set({
            configuration: cloneConfiguration(state.batchStart.configuration),
            selectedPreset: state.batchStart.selectedPreset,
            batchStart: null,
            batchOwner: null,
          })
          state = get()
        } else if (state.batchOwner !== null) {
          set({ batchOwner: null })
          state = get()
        }
        const entry = state.history.past[state.history.past.length - 1]
        if (!entry) return
        set({
          configuration: cloneConfiguration(entry.configuration),
          selectedPreset: entry.selectedPreset,
          batchStart: null,
          batchOwner: null,
          history: {
            past: state.history.past.slice(0, -1),
            future: [...state.history.future, createSnapshot(state)].slice(-MAX_HISTORY),
          },
        })
      },

      redo: () => {
        let state = get()
        if (state.batchStart) {
          // Cancel any in-progress drag before replaying the redo branch.
          set({
            configuration: cloneConfiguration(state.batchStart.configuration),
            selectedPreset: state.batchStart.selectedPreset,
            batchStart: null,
            batchOwner: null,
          })
          state = get()
        } else if (state.batchOwner !== null) {
          set({ batchOwner: null })
          state = get()
        }
        const entry = state.history.future[state.history.future.length - 1]
        if (!entry) return
        set({
          configuration: cloneConfiguration(entry.configuration),
          selectedPreset: entry.selectedPreset,
          batchStart: null,
          batchOwner: null,
          history: {
            past: [...state.history.past, createSnapshot(state)].slice(-MAX_HISTORY),
            future: state.history.future.slice(0, -1),
          },
        })
      },

      setActiveSection: (section) => set({ activeSection: section }),

      toggleLayer: (layer) =>
        set((state) => ({
          layers: { ...state.layers, [layer]: !state.layers[layer] },
        })),

      reset: () => {
        const state = get()
        const defaults = cloneConfiguration()
        if (
          state.selectedPreset === 'custom' &&
          configurationsEqual(state.configuration, defaults)
        ) {
          if (state.batchStart || state.batchOwner !== null) {
            set({ batchStart: null, batchOwner: null })
          }
          return
        }
        set({
          configuration: defaults,
          selectedPreset: 'custom',
          batchStart: null,
          batchOwner: null,
          history: pushHistory(state.history, createSnapshot(state)),
        })
      },
    }),
    {
      name: FITTING_STORE_KEY,
      storage: createJSONStorage(() => localStorage),
      version: 2,
      migrate: (persistedState): PersistedFittingState => {
        const upgraded = upgradePersistedState(persistedState)
        return {
          configuration: upgraded.configuration,
          selectedPreset: upgraded.selectedPreset,
          activeSection: normalizeSection(upgraded.raw.activeSection),
          baseline: upgraded.baseline,
          layers: normalizeLayers(upgraded.raw.layers),
        }
      },
      partialize: (state): PersistedFittingState => ({
        configuration: state.configuration,
        selectedPreset: state.selectedPreset,
        activeSection: state.activeSection,
        baseline: state.baseline,
        layers: state.layers,
      }),
      merge: (persistedState, currentState): FittingStore => {
        const upgraded = upgradePersistedState(persistedState)
        return {
          ...currentState,
          configuration: upgraded.configuration,
          selectedPreset: upgraded.selectedPreset,
          activeSection: normalizeSection(upgraded.raw.activeSection),
          baseline: upgraded.baseline,
          layers: normalizeLayers(upgraded.raw.layers),
          history: { past: [], future: [] },
          batchStart: null,
          batchOwner: null,
        }
      },
    },
  ),
)

/** Reset helper used by tests and non-persistent resets; keeps exported initial defaults consistent. */
export function getInitialFittingState(): Omit<FittingStore, keyof FittingActions> {
  return {
    ...INITIAL_STATE,
    configuration: cloneConfiguration(),
    layers: { ...DEFAULT_LAYERS },
    history: { past: [], future: [] },
    batchStart: null,
    batchOwner: null,
  }
}
