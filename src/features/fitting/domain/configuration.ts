import { tryLegacyFrameToMechanical } from './fitting'
import type {
  BikeConfiguration,
  ControlDescriptor,
  ControlPath,
  ControlSectionDescriptor,
  FramePreset,
  LegacyCockpitConfig,
  LegacyFrameConfig,
} from './types'

export const DEFAULT_CONFIGURATION: BikeConfiguration = {
  frame: {
    forkLen: 370.9,
    forkRake: 45,
    htLen: 120,
    hta: 72.5,
    downTubeLen: 600.6,
    seatTube: 521,
    sta: 74.5,
    cs: 405,
    bbDrop: 70,
  },
  saddle: {
    saddleLen: 180,
    setback: 25,
  },
  cockpit: {
    spacers: 40,
    stemLen: 105,
    stemAng: -7,
    barReach: 80,
    barDrop: 125,
  },
  drivetrain: {
    crankLen: 172.5,
    crankAngle: 0,
  },
  rider: {
    torso: 560,
    torsoAng: 35,
    upperArm: 335,
    foreArm: 305,
    inseam: 820,
  },
}

/** Legacy v1 frame defaults used to migrate old saved state, files and links. */
export const LEGACY_DEFAULT_FRAME: LegacyFrameConfig = {
  stack: 522,
  reach: 390,
  hta: 72.5,
  sta: 74.5,
  seatTube: 521,
  cs: 405,
  bbDrop: 70,
  htLen: 120,
  forkRake: 45,
}

/** Legacy v1 cockpit defaults used to migrate old saved state, files and links. */
export const LEGACY_DEFAULT_COCKPIT: LegacyCockpitConfig = {
  steerer: 30,
  spacers: 10,
  stemLen: 105,
  stemAng: -7,
  barReach: 80,
  barDrop: 125,
}

export const FRAME_PRESETS: readonly FramePreset[] = [
  {
    id: 'madrid-470',
    modelKey: 'madrid',
    size: '470',
    patch: {
      frame: {
        forkLen: 376.6,
        downTubeLen: 588.6,
        htLen: 110,
        hta: 70,
        sta: 75.5,
        seatTube: 507,
        cs: 405,
      },
      cockpit: { stemLen: 75 },
    },
  },
  {
    id: 'madrid-490',
    modelKey: 'madrid',
    size: '490',
    patch: {
      frame: {
        forkLen: 370.6,
        downTubeLen: 593.3,
        htLen: 120,
        hta: 71.5,
        sta: 75,
        seatTube: 516,
        cs: 405,
      },
      cockpit: { stemLen: 90 },
    },
  },
  {
    id: 'madrid-510',
    modelKey: 'madrid',
    size: '510',
    patch: {
      frame: {
        forkLen: 370.7,
        downTubeLen: 600.7,
        htLen: 120,
        hta: 72.5,
        sta: 74.5,
        seatTube: 521,
        cs: 405,
      },
      cockpit: { stemLen: 105 },
    },
  },
  {
    id: 'madrid-530',
    modelKey: 'madrid',
    size: '530',
    patch: {
      frame: {
        forkLen: 370.6,
        downTubeLen: 604.5,
        htLen: 140,
        hta: 73,
        sta: 73.5,
        seatTube: 542,
        cs: 405,
      },
      cockpit: { stemLen: 120 },
    },
  },
  {
    id: 'rc500-m',
    modelKey: 'rc500',
    size: 'M',
    patch: {
      frame: {
        forkLen: 388.9,
        downTubeLen: 612.1,
        htLen: 155,
        hta: 71.5,
        sta: 73.5,
        seatTube: 569,
        cs: 425,
        bbDrop: 70,
      },
      cockpit: { stemLen: 90 },
    },
  },
]

export const CONTROL_SECTIONS: readonly ControlSectionDescriptor[] = [
  {
    id: 'frame',
    number: '01',
    controls: [
      {
        path: 'frame.downTubeLen',
        groupKey: 'core',
        min: 520,
        max: 700,
        step: 0.1,
        unit: 'mm',
        hasNote: true,
      },
      {
        path: 'frame.htLen',
        groupKey: 'core',
        min: 90,
        max: 220,
        step: 1,
        unit: 'mm',
        hasNote: true,
      },
      {
        path: 'frame.seatTube',
        groupKey: 'core',
        min: 430,
        max: 650,
        step: 1,
        unit: 'mm',
        hasNote: true,
      },
      {
        path: 'frame.forkLen',
        groupKey: 'anglesFork',
        min: 350,
        max: 430,
        step: 0.1,
        unit: 'mm',
        hasNote: true,
      },
      { path: 'frame.forkRake', groupKey: 'anglesFork', min: 40, max: 50, step: 1, unit: 'mm' },
      { path: 'frame.hta', groupKey: 'anglesFork', min: 68, max: 76, step: 0.5, unit: '°' },
      { path: 'frame.sta', groupKey: 'anglesFork', min: 70, max: 78, step: 0.5, unit: '°' },
      { path: 'frame.cs', groupKey: 'rearTriangle', min: 390, max: 430, step: 1, unit: 'mm' },
      { path: 'frame.bbDrop', groupKey: 'rearTriangle', min: 60, max: 90, step: 1, unit: 'mm' },
    ],
  },
  {
    id: 'setup',
    number: '02',
    controls: [
      {
        path: 'saddle.saddleLen',
        groupKey: 'saddlePos',
        min: 80,
        max: 320,
        step: 1,
        unit: 'mm',
        hasNote: true,
      },
      {
        path: 'saddle.setback',
        groupKey: 'saddlePos',
        min: -40,
        max: 60,
        step: 1,
        unit: 'mm',
        hasNote: true,
      },
      {
        path: 'cockpit.spacers',
        groupKey: 'cockpitBar',
        min: 0,
        max: 80,
        step: 1,
        unit: 'mm',
        hasNote: true,
      },
      { path: 'cockpit.stemLen', groupKey: 'cockpitBar', min: 70, max: 150, step: 1, unit: 'mm' },
      {
        path: 'cockpit.stemAng',
        groupKey: 'cockpitBar',
        min: -25,
        max: 25,
        step: 1,
        unit: '°',
        hasNote: true,
      },
      {
        path: 'cockpit.barReach',
        groupKey: 'cockpitBar',
        min: 60,
        max: 100,
        step: 1,
        unit: 'mm',
        hasNote: true,
      },
      {
        path: 'cockpit.barDrop',
        groupKey: 'cockpitBar',
        min: 110,
        max: 150,
        step: 1,
        unit: 'mm',
        hasNote: true,
      },
      {
        path: 'drivetrain.crankLen',
        groupKey: 'pedaling',
        min: 150,
        max: 190,
        step: 0.5,
        unit: 'mm',
        options: [165, 170, 172.5, 175],
      },
      {
        path: 'drivetrain.crankAngle',
        groupKey: 'pedaling',
        min: 0,
        max: 360,
        step: 5,
        unit: '°',
        hasNote: true,
      },
    ],
  },
  {
    id: 'rider',
    number: '03',
    controls: [
      {
        path: 'rider.inseam',
        groupKey: 'lowerBody',
        min: 720,
        max: 960,
        step: 5,
        unit: 'mm',
        hasNote: true,
      },
      { path: 'rider.torso', groupKey: 'torso', min: 480, max: 640, step: 5, unit: 'mm', hasNote: true },
      {
        path: 'rider.torsoAng',
        groupKey: 'torso',
        min: 25,
        max: 70,
        step: 1,
        unit: '°',
        hasNote: true,
      },
      {
        path: 'rider.upperArm',
        groupKey: 'arms',
        min: 260,
        max: 380,
        step: 5,
        unit: 'mm',
        hasNote: true,
      },
      {
        path: 'rider.foreArm',
        groupKey: 'arms',
        min: 220,
        max: 340,
        step: 5,
        unit: 'mm',
        hasNote: true,
      },
    ],
  },
]

const CONTROLS: readonly ControlDescriptor[] = CONTROL_SECTIONS.flatMap((section) => section.controls)
const CONTROL_BY_PATH = new Map<ControlPath, ControlDescriptor>(
  CONTROLS.map((control) => [control.path, control]),
)

type NumericGroup = Record<string, number>

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function hasOwn(source: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(source, key)
}

function splitPath(path: ControlPath): [keyof BikeConfiguration, string] {
  const separator = path.indexOf('.')
  return [
    path.slice(0, separator) as keyof BikeConfiguration,
    path.slice(separator + 1),
  ]
}

function numericGroup(configuration: BikeConfiguration, group: keyof BikeConfiguration): NumericGroup {
  return configuration[group] as unknown as NumericGroup
}

function stepPrecision(step: number): number {
  return String(step).split('.')[1]?.length ?? 0
}

function clampToControl(control: ControlDescriptor, value: number): number {
  const clamped = Math.min(control.max, Math.max(control.min, value))
  return Number(clamped.toFixed(stepPrecision(control.step)))
}

export function cloneConfiguration(
  configuration: BikeConfiguration = DEFAULT_CONFIGURATION,
): BikeConfiguration {
  return {
    frame: { ...configuration.frame },
    saddle: { ...configuration.saddle },
    cockpit: { ...configuration.cockpit },
    drivetrain: { ...configuration.drivetrain },
    rider: { ...configuration.rider },
  }
}

export function createPresetConfiguration(id: string): BikeConfiguration {
  const preset = FRAME_PRESETS.find((item) => item.id === id)
  const configuration = cloneConfiguration()
  if (!preset) return configuration

  Object.assign(configuration.frame, preset.patch.frame)
  if (preset.patch.cockpit) {
    Object.assign(configuration.cockpit, preset.patch.cockpit)
  }
  return configuration
}

export function getParameter(configuration: BikeConfiguration, path: ControlPath): number {
  const [group, key] = splitPath(path)
  return numericGroup(configuration, group)[key]
}

export function clampParameter(path: ControlPath, value: number): number {
  if (!Number.isFinite(value)) return value
  const control = getControl(path)
  if (!control) return value
  return clampToControl(control, value)
}

/** In-place normalization helper. Invalid paths and non-finite values are ignored. */
export function setParameter(configuration: BikeConfiguration, path: ControlPath, value: number): void {
  if (!Number.isFinite(value)) return
  const control = getControl(path)
  if (!control) return
  const [group, key] = splitPath(path)
  numericGroup(configuration, group)[key] = clampToControl(control, value)
}

/** Immutable update helper for React and Zustand state. */
export function withParameter(
  configuration: BikeConfiguration,
  path: ControlPath,
  value: number,
): BikeConfiguration {
  const next = cloneConfiguration(configuration)
  setParameter(next, path, value)
  return next
}

export function getControl(path: ControlPath): ControlDescriptor | undefined {
  return CONTROL_BY_PATH.get(path)
}

export function formatParameter(value: number, step = 1): string {
  return Number(value)
    .toFixed(step < 1 ? 1 : 0)
    .replace(/\.0$/, '')
}

const LEGACY_FRAME_KEYS = [
  'stack',
  'reach',
  'hta',
  'sta',
  'seatTube',
  'cs',
  'bbDrop',
  'htLen',
  'forkRake',
] as const satisfies readonly (keyof LegacyFrameConfig)[]

const LEGACY_COCKPIT_KEYS = [
  'steerer',
  'spacers',
  'stemLen',
  'stemAng',
  'barReach',
  'barDrop',
] as const satisfies readonly (keyof LegacyCockpitConfig)[]

/** True when a raw payload carries any v1 editable-frame/cockpit key. */
export function isLegacyConfigurationSource(source: unknown): boolean {
  if (!isRecord(source)) return false
  if (isRecord(source.frame) && (hasOwn(source.frame, 'stack') || hasOwn(source.frame, 'reach'))) {
    return true
  }
  return isRecord(source.cockpit) && hasOwn(source.cockpit, 'steerer')
}

/**
 * Migrate a v1 Stack/Reach configuration (full or partial, overlaid on the v1
 * defaults) into the v2 mechanical configuration. Returns null when the source
 * is not a legacy payload or contains no recognized finite numeric values.
 */
export function migrateLegacyConfiguration(source: unknown): BikeConfiguration | null {
  if (!isRecord(source)) return null

  let recognizedCount = 0
  const readFinite = (value: unknown): number | undefined => {
    if (typeof value === 'number' && Number.isFinite(value)) {
      recognizedCount += 1
      return value
    }
    return undefined
  }

  const legacyFrame: LegacyFrameConfig = { ...LEGACY_DEFAULT_FRAME }
  if (isRecord(source.frame)) {
    for (const key of LEGACY_FRAME_KEYS) {
      const value = readFinite(source.frame[key])
      if (value !== undefined) legacyFrame[key] = value
    }
  }

  const legacyCockpit: LegacyCockpitConfig = { ...LEGACY_DEFAULT_COCKPIT }
  if (isRecord(source.cockpit)) {
    for (const key of LEGACY_COCKPIT_KEYS) {
      const value = readFinite(source.cockpit[key])
      if (value !== undefined) legacyCockpit[key] = value
    }
  }

  const configuration = cloneConfiguration()
  for (const section of CONTROL_SECTIONS) {
    for (const control of section.controls) {
      const group = splitPath(control.path)[0]
      if (group !== 'saddle' && group !== 'drivetrain' && group !== 'rider') continue
      const groupSource = source[group]
      if (!isRecord(groupSource)) continue
      const value = readFinite(groupSource[splitPath(control.path)[1]])
      if (value !== undefined) setParameter(configuration, control.path, value)
    }
  }

  if (recognizedCount === 0) return null

  const conversion = tryLegacyFrameToMechanical(legacyFrame)
  setParameter(configuration, 'frame.forkLen', conversion.config.forkLen)
  setParameter(configuration, 'frame.forkRake', conversion.config.forkRake)
  setParameter(configuration, 'frame.htLen', conversion.config.htLen)
  setParameter(configuration, 'frame.hta', conversion.config.hta)
  setParameter(configuration, 'frame.downTubeLen', conversion.config.downTubeLen)
  setParameter(configuration, 'frame.seatTube', conversion.config.seatTube)
  setParameter(configuration, 'frame.sta', conversion.config.sta)
  setParameter(configuration, 'frame.cs', conversion.config.cs)
  setParameter(configuration, 'frame.bbDrop', conversion.config.bbDrop)

  setParameter(configuration, 'cockpit.spacers', legacyCockpit.steerer + legacyCockpit.spacers)
  setParameter(configuration, 'cockpit.stemLen', legacyCockpit.stemLen)
  setParameter(configuration, 'cockpit.stemAng', legacyCockpit.stemAng)
  setParameter(configuration, 'cockpit.barReach', legacyCockpit.barReach)
  setParameter(configuration, 'cockpit.barDrop', legacyCockpit.barDrop)

  return configuration
}
