import type {
  ReferenceWheelPreset,
  RimStandardDefinition,
  RimStandardId,
  WheelConfig,
  WheelMetrics,
} from './types'

export const TIRE_WIDTH_BOUNDS = { min: 18, max: 75 } as const
export const CUSTOM_CIRCUMFERENCE_BOUNDS = { min: 900, max: 2600 } as const

export const RIM_STANDARDS: readonly RimStandardDefinition[] = [
  {
    id: '700c',
    bsdMm: 622,
    defaultTireMm: 28,
    commonTiresMm: [23, 25, 28, 30, 32, 35, 38, 40, 45, 50, 54, 57, 60],
  },
  {
    id: '650b',
    bsdMm: 584,
    defaultTireMm: 42,
    commonTiresMm: [32, 38, 42, 47, 50, 54, 57, 60],
  },
  {
    id: '26in',
    bsdMm: 559,
    defaultTireMm: 50,
    commonTiresMm: [32, 38, 47, 50, 54, 57],
  },
  {
    id: '20-451',
    bsdMm: 451,
    defaultTireMm: 28,
    commonTiresMm: [23, 25, 28, 32, 35, 37],
  },
  {
    id: '20-406',
    bsdMm: 406,
    defaultTireMm: 35,
    commonTiresMm: [28, 32, 35, 40, 45, 50],
  },
  {
    id: '16-349',
    bsdMm: 349,
    defaultTireMm: 35,
    commonTiresMm: [32, 35, 37],
  },
  {
    id: '16-305',
    bsdMm: 305,
    defaultTireMm: 40,
    commonTiresMm: [35, 40, 47, 50],
  },
]

const RIM_STANDARD_IDS: readonly RimStandardId[] = RIM_STANDARDS.map((standard) => standard.id)

export const DEFAULT_REFERENCE_WHEEL: WheelConfig = {
  rimId: '700c',
  tireWidthMm: 28,
  customCircumferenceMm: null,
}

export const REFERENCE_WHEEL_PRESETS: readonly ReferenceWheelPreset[] = [
  {
    id: '700x25c',
    wheel: { rimId: '700c', tireWidthMm: 25, customCircumferenceMm: null },
  },
  {
    id: '700x28c',
    wheel: { rimId: '700c', tireWidthMm: 28, customCircumferenceMm: null },
  },
  {
    id: '700x32c',
    wheel: { rimId: '700c', tireWidthMm: 32, customCircumferenceMm: null },
  },
  {
    id: '700x40c',
    wheel: { rimId: '700c', tireWidthMm: 40, customCircumferenceMm: null },
  },
  {
    id: '650bx47',
    wheel: { rimId: '650b', tireWidthMm: 47, customCircumferenceMm: null },
  },
  {
    id: '29x2.25',
    wheel: { rimId: '700c', tireWidthMm: 57, customCircumferenceMm: null },
  },
  {
    id: '20-406x35',
    wheel: { rimId: '20-406', tireWidthMm: 35, customCircumferenceMm: null },
  },
]

export function isRimStandardId(value: unknown): value is RimStandardId {
  return typeof value === 'string' && (RIM_STANDARD_IDS as readonly string[]).includes(value)
}

export function getRimStandard(rimId: RimStandardId): RimStandardDefinition {
  const found = RIM_STANDARDS.find((standard) => standard.id === rimId)
  if (found) return found
  return RIM_STANDARDS[0]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function sanitizeTireWidth(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return clamp(Math.round(value), TIRE_WIDTH_BOUNDS.min, TIRE_WIDTH_BOUNDS.max)
  }
  return clamp(Math.round(fallback), TIRE_WIDTH_BOUNDS.min, TIRE_WIDTH_BOUNDS.max)
}

function sanitizeCustomCircumference(value: unknown, fallback: number | null): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return clamp(
      Math.round(value),
      CUSTOM_CIRCUMFERENCE_BOUNDS.min,
      CUSTOM_CIRCUMFERENCE_BOUNDS.max,
    )
  }
  if (value === null) return null
  if (typeof fallback === 'number' && Number.isFinite(fallback)) {
    return clamp(
      Math.round(fallback),
      CUSTOM_CIRCUMFERENCE_BOUNDS.min,
      CUSTOM_CIRCUMFERENCE_BOUNDS.max,
    )
  }
  return null
}

export function sanitizeWheelConfig(
  input: unknown,
  fallback: WheelConfig = DEFAULT_REFERENCE_WHEEL,
): WheelConfig {
  const source = isRecord(input) ? input : {}
  const fallbackRimId = isRimStandardId(fallback?.rimId)
    ? fallback.rimId
    : DEFAULT_REFERENCE_WHEEL.rimId
  const fallbackTire = sanitizeTireWidth(
    fallback?.tireWidthMm,
    DEFAULT_REFERENCE_WHEEL.tireWidthMm,
  )
  const fallbackCustom = sanitizeCustomCircumference(
    fallback?.customCircumferenceMm,
    DEFAULT_REFERENCE_WHEEL.customCircumferenceMm,
  )

  const rimId = isRimStandardId(source.rimId) ? source.rimId : fallbackRimId
  const tireWidthMm = sanitizeTireWidth(source.tireWidthMm, fallbackTire)
  const customCircumferenceMm =
    'customCircumferenceMm' in source
      ? sanitizeCustomCircumference(source.customCircumferenceMm, null)
      : fallbackCustom

  return { rimId, tireWidthMm, customCircumferenceMm }
}

export function resolveWheelMetrics(wheel: WheelConfig): WheelMetrics {
  const sanitized = sanitizeWheelConfig(wheel)
  const standard = getRimStandard(sanitized.rimId)
  const bsdMm = standard.bsdMm
  const etrtoLabel = `${sanitized.tireWidthMm}-${bsdMm}`

  if (sanitized.customCircumferenceMm !== null) {
    const circumferenceMm = sanitized.customCircumferenceMm
    return {
      rimId: sanitized.rimId,
      tireWidthMm: sanitized.tireWidthMm,
      bsdMm,
      outerDiameterMm: circumferenceMm / Math.PI,
      circumferenceMm,
      etrtoLabel,
      isCustomCircumference: true,
    }
  }

  const outerDiameterMm = bsdMm + 2 * sanitized.tireWidthMm
  return {
    rimId: sanitized.rimId,
    tireWidthMm: sanitized.tireWidthMm,
    bsdMm,
    outerDiameterMm,
    circumferenceMm: Math.PI * outerDiameterMm,
    etrtoLabel,
    isCustomCircumference: false,
  }
}
