import type {
  BikeConfiguration,
  ControlDescriptor,
  ControlPath,
  ControlSectionDescriptor,
  FramePreset,
} from './types'

export const DEFAULT_CONFIGURATION: BikeConfiguration = {
  frame: {
    stack: 522,
    reach: 390,
    hta: 72.5,
    sta: 74.5,
    seatTube: 521,
    cs: 405,
    bbDrop: 70,
    htLen: 120,
    forkRake: 45,
  },
  saddle: {
    saddleLen: 180,
    setback: 25,
  },
  cockpit: {
    steerer: 30,
    spacers: 10,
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

export const FRAME_PRESETS: readonly FramePreset[] = [
  {
    id: 'madrid-470',
    modelKey: 'madrid',
    size: '470',
    patch: {
      frame: { stack: 509.3, reach: 374.2, hta: 70, sta: 75.5, seatTube: 507, cs: 405, htLen: 110 },
      cockpit: { stemLen: 75 },
    },
  },
  {
    id: 'madrid-490',
    modelKey: 'madrid',
    size: '490',
    patch: {
      frame: { stack: 518.4, reach: 381.1, hta: 71.5, sta: 75, seatTube: 516, cs: 405, htLen: 120 },
      cockpit: { stemLen: 90 },
    },
  },
  {
    id: 'madrid-510',
    modelKey: 'madrid',
    size: '510',
    patch: {
      frame: { stack: 521.8, reach: 390.3, hta: 72.5, sta: 74.5, seatTube: 521, cs: 405, htLen: 120 },
      cockpit: { stemLen: 105 },
    },
  },
  {
    id: 'madrid-530',
    modelKey: 'madrid',
    size: '530',
    patch: {
      frame: { stack: 542.5, reach: 389.3, hta: 73, sta: 73.5, seatTube: 542, cs: 405, htLen: 140 },
      cockpit: { stemLen: 120 },
    },
  },
  {
    id: 'rc500-m',
    modelKey: 'rc500',
    size: 'M',
    patch: {
      frame: {
        stack: 569,
        reach: 379,
        hta: 71.5,
        sta: 73.5,
        seatTube: 569,
        cs: 425,
        bbDrop: 70,
        htLen: 155,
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
      { path: 'frame.stack', groupKey: 'core', min: 470, max: 620, step: 0.1, unit: 'mm' },
      { path: 'frame.reach', groupKey: 'core', min: 350, max: 430, step: 0.1, unit: 'mm' },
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
        path: 'frame.htLen',
        groupKey: 'core',
        min: 100,
        max: 220,
        step: 1,
        unit: 'mm',
        hasNote: true,
      },
      { path: 'frame.hta', groupKey: 'anglesFork', min: 68, max: 76, step: 0.5, unit: '°' },
      { path: 'frame.sta', groupKey: 'anglesFork', min: 70, max: 78, step: 0.5, unit: '°' },
      { path: 'frame.forkRake', groupKey: 'anglesFork', min: 40, max: 50, step: 1, unit: 'mm' },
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
      { path: 'cockpit.steerer', groupKey: 'cockpitBar', min: 0, max: 60, step: 1, unit: 'mm' },
      { path: 'cockpit.spacers', groupKey: 'cockpitBar', min: 0, max: 40, step: 1, unit: 'mm' },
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

const COUPLED_HT_EPSILON = 1e-9

/**
 * Feasible head-tube length range for fixed-crown editing. Moving the head-tube
 * top along the steering axis by ΔH moves Stack by +ΔH·sin(HTA) and Reach by
 * −ΔH·cos(HTA), so every coupled control must stay inside its own limits.
 */
export function getCoupledHeadTubeBounds(reference: BikeConfiguration): {
  min: number
  max: number
} {
  const htControl = getControl('frame.htLen')
  const stackControl = getControl('frame.stack')
  const reachControl = getControl('frame.reach')
  if (!htControl || !stackControl || !reachControl) {
    const fallback = reference.frame.htLen
    return { min: fallback, max: fallback }
  }

  const headTubeLength = reference.frame.htLen
  const stack = reference.frame.stack
  const reach = reference.frame.reach
  const headAngle = (reference.frame.hta * Math.PI) / 180
  const sin = Math.sin(headAngle)
  const cos = Math.cos(headAngle)
  const deltaMin = Math.max(
    htControl.min - headTubeLength,
    (stackControl.min - stack) / sin,
    (reach - reachControl.max) / cos,
  )
  const deltaMax = Math.min(
    htControl.max - headTubeLength,
    (stackControl.max - stack) / sin,
    (reach - reachControl.min) / cos,
  )

  const precision = stepPrecision(htControl.step)
  const roundToStep = (value: number, direction: 'up' | 'down'): number => {
    const units = value / htControl.step
    const rounded =
      direction === 'up'
        ? Math.ceil(units - COUPLED_HT_EPSILON)
        : Math.floor(units + COUPLED_HT_EPSILON)
    return Number((rounded * htControl.step).toFixed(precision))
  }

  const min = roundToStep(headTubeLength + deltaMin, 'up')
  const max = roundToStep(headTubeLength + deltaMax, 'down')
  if (min > max) {
    const fallback = clampParameter('frame.htLen', headTubeLength)
    return { min: fallback, max: fallback }
  }
  return { min, max }
}

/**
 * Apply an interactive UI edit. Only `frame.htLen` is coupled: it holds the
 * implied fork crown (A2C) fixed by moving Stack and Reach along the steering
 * axis. Literal/import/storage paths must keep using `setParameter`/`withParameter`.
 */
export function applyInteractiveParameter(
  reference: BikeConfiguration,
  path: ControlPath,
  value: number,
): BikeConfiguration {
  if (!Number.isFinite(value)) return cloneConfiguration(reference)
  if (path !== 'frame.htLen') return withParameter(reference, path, value)

  const htControl = getControl('frame.htLen')
  const precision = stepPrecision(htControl?.step ?? 1)
  const { min, max } = getCoupledHeadTubeBounds(reference)
  const clamped = Math.min(max, Math.max(min, value))
  const nextHeadTubeLength = Number(clamped.toFixed(precision))
  const currentHeadTubeLength = reference.frame.htLen
  if (nextHeadTubeLength === currentHeadTubeLength) return cloneConfiguration(reference)

  const headAngle = (reference.frame.hta * Math.PI) / 180
  const deltaHeadTube = nextHeadTubeLength - currentHeadTubeLength
  const next = cloneConfiguration(reference)
  setParameter(next, 'frame.htLen', nextHeadTubeLength)
  setParameter(next, 'frame.stack', reference.frame.stack + deltaHeadTube * Math.sin(headAngle))
  setParameter(next, 'frame.reach', reference.frame.reach - deltaHeadTube * Math.cos(headAngle))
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
