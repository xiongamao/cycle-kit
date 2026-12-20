import {
  CADENCE_BOUNDS,
  kmhToUnit,
} from '@/features/gearing/domain'
import type {
  DrivetrainMode,
  GearingComparison,
  GearingResult,
  RimStandardId,
  SpeedUnit,
  WheelConfig,
} from '@/features/gearing/domain'

export const STAGE_WIDTH = 1160
export const STAGE_HEIGHT = 540
export const CURVES_STAGE_HEIGHT = 500
export const SPECTRUM_MIN_HEIGHT = 240

export const CURVES_PLOT_MARGINS = {
  top: 86,
  right: 36,
  bottom: 74,
  left: 118,
} as const

export const PLOT_MARGINS = CURVES_PLOT_MARGINS

export const SPECTRUM_MARGINS = {
  top: 82,
  right: 36,
  bottom: 38,
  left: 116,
} as const

export interface PlotRect {
  x: number
  y: number
  width: number
  height: number
}

export const PLOT_RECT: PlotRect = {
  x: CURVES_PLOT_MARGINS.left,
  y: CURVES_PLOT_MARGINS.top,
  width: STAGE_WIDTH - CURVES_PLOT_MARGINS.left - CURVES_PLOT_MARGINS.right,
  height: CURVES_STAGE_HEIGHT - CURVES_PLOT_MARGINS.top - CURVES_PLOT_MARGINS.bottom,
}

export const TRACK_PALETTE = ['#338ced', '#c9f56a', '#e76624'] as const
export const COMPARE_CADENCE_COLORS = ['#f5b942', '#56d4ff'] as const
export const BASELINE_TRACK_COLOR = '#93a89f'
export const STAGE_BACKGROUND = '#111916'
export const STAGE_RAISED = '#18221e'
export const STAGE_INK = '#edf4f0'
export const STAGE_AXIS_TEXT = '#c5d7ce'
export const STAGE_MUTED = '#93a89f'
export const STAGE_ACCENT_LIME = '#c9f56a'

export type ScaleMode = 'linear' | 'log'
export type RingRole = 'single' | 'outer' | 'middle' | 'inner'

export function ringRoleFor(mode: DrivetrainMode, ringIndex: number): RingRole {
  if (mode === '1x') return 'single'
  if (ringIndex === 0) return 'outer'
  if (mode === '3x' && ringIndex === 1) return 'middle'
  return 'inner'
}

export function trackColorFor(mode: DrivetrainMode, ringIndex: number): string {
  const role = ringRoleFor(mode, ringIndex)
  if (role === 'single' || role === 'outer') return TRACK_PALETTE[0]
  if (role === 'middle') return TRACK_PALETTE[1]
  return TRACK_PALETTE[2]
}

export function compareCadenceColorFor(slotIndex: number): string {
  return slotIndex === 0 ? '#f5b942' : '#56d4ff'
}

export interface SpectrumLayout {
  stageHeight: number
  plotLeft: number
  plotTop: number
  plotWidth: number
  rowHeight: number
  mainHeight: number
  baselineGap: number
  baselineBandHeight: number
  baselineTop: number
  gridBottom: number
}

export function computeSpectrumLayout(
  trackCount: number,
  baselineTrackCount = 0,
): SpectrumLayout {
  const safeTracks = Math.max(1, Math.round(Number.isFinite(trackCount) ? trackCount : 1))
  const rowHeight = safeTracks <= 1 ? 118 : safeTracks === 2 ? 112 : 104
  const mainHeight = rowHeight * safeTracks
  const safeBaselineTracks = Math.max(
    0,
    Math.round(Number.isFinite(baselineTrackCount) ? baselineTrackCount : 0),
  )
  const baselineGap = safeBaselineTracks > 0 ? 18 : 0
  const baselineBandHeight =
    safeBaselineTracks > 0 ? Math.max(96, safeBaselineTracks * 34 + 38) : 0
  const stageHeight = Math.max(
    SPECTRUM_MIN_HEIGHT,
    SPECTRUM_MARGINS.top +
      SPECTRUM_MARGINS.bottom +
      mainHeight +
      baselineGap +
      baselineBandHeight,
  )
  const plotLeft = SPECTRUM_MARGINS.left
  const plotTop = SPECTRUM_MARGINS.top
  const plotWidth = STAGE_WIDTH - SPECTRUM_MARGINS.left - SPECTRUM_MARGINS.right
  const baselineTop = plotTop + mainHeight + baselineGap
  return {
    stageHeight,
    plotLeft,
    plotTop,
    plotWidth,
    rowHeight,
    mainHeight,
    baselineGap,
    baselineBandHeight,
    baselineTop,
    gridBottom: baselineTrackCount > 0 ? baselineTop + baselineBandHeight : plotTop + mainHeight,
  }
}

export function computeSpectrumHeight(
  trackCount: number,
  baselineTrackCount = 0,
): number {
  return computeSpectrumLayout(trackCount, baselineTrackCount).stageHeight
}

const RIM_COMPACT_PREFIX: Record<RimStandardId, string> = {
  '700c': '700',
  '650b': '650B',
  '26in': '26',
  '20-451': '20×451',
  '20-406': '20×406',
  '16-349': '16×349',
  '16-305': '16×305',
}

export function formatCompactWheel(
  wheel: Pick<WheelConfig, 'rimId' | 'tireWidthMm'>,
): string {
  const prefix = RIM_COMPACT_PREFIX[wheel.rimId] ?? wheel.rimId
  if (wheel.rimId === '700c' || wheel.rimId === '650b' || wheel.rimId === '26in') {
    return `${prefix}×${wheel.tireWidthMm}c`
  }
  return `${prefix}·${wheel.tireWidthMm}c`
}

export interface SpeedAxisBounds {
  min: number
  max: number
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function niceStep(rawStep: number): number {
  if (!isFiniteNumber(rawStep) || rawStep <= 0) return 1
  const magnitude = 10 ** Math.floor(Math.log10(rawStep))
  const normalized = rawStep / magnitude
  let factor: number
  if (normalized <= 1) factor = 1
  else if (normalized <= 2) factor = 2
  else if (normalized <= 2.5) factor = 2.5
  else if (normalized <= 5) factor = 5
  else factor = 10
  return Number((factor * magnitude).toPrecision(12))
}

function roundTo(value: number, digits = 8): number {
  if (!Number.isFinite(value)) return 0
  return Number(value.toFixed(digits))
}

function collectSpeedExtremesKmh(
  result: GearingResult,
  values: { min: number; max: number },
): void {
  for (const gear of result.gears) {
    if (isFiniteNumber(gear.speedMinKmh)) {
      values.min = Math.min(values.min, gear.speedMinKmh)
    }
    if (isFiniteNumber(gear.speedMaxKmh)) {
      values.max = Math.max(values.max, gear.speedMaxKmh)
    }
    if (isFiniteNumber(gear.speedKmh)) {
      values.min = Math.min(values.min, gear.speedKmh)
      values.max = Math.max(values.max, gear.speedKmh)
    }
  }
  if (isFiniteNumber(result.summary.minSpeedKmh)) {
    values.min = Math.min(values.min, result.summary.minSpeedKmh)
  }
  if (isFiniteNumber(result.summary.maxSpeedKmh)) {
    values.max = Math.max(values.max, result.summary.maxSpeedKmh)
  }
  for (const scenario of result.compareCadences ?? []) {
    if (isFiniteNumber(scenario.minSpeedKmh)) {
      values.min = Math.min(values.min, scenario.minSpeedKmh)
    }
    if (isFiniteNumber(scenario.maxSpeedKmh)) {
      values.max = Math.max(values.max, scenario.maxSpeedKmh)
    }
  }
}

export function computeSpeedAxisBounds(
  result: GearingResult,
  baseline?: GearingResult | null,
  comparison?: GearingComparison | null,
  unit: SpeedUnit = result.config.speedUnit,
): SpeedAxisBounds {
  const extremes = {
    min: Number.POSITIVE_INFINITY,
    max: Number.NEGATIVE_INFINITY,
  }
  collectSpeedExtremesKmh(result, extremes)
  if (baseline) collectSpeedExtremesKmh(baseline, extremes)
  if (comparison) {
    const sharedMin = comparison.sharedAxis.minSpeedKmh
    const sharedMax = comparison.sharedAxis.maxSpeedKmh
    if (isFiniteNumber(sharedMin)) extremes.min = Math.min(extremes.min, sharedMin)
    if (isFiniteNumber(sharedMax)) extremes.max = Math.max(extremes.max, sharedMax)
  }

  const minUnit = isFiniteNumber(extremes.min)
    ? kmhToUnit(extremes.min, unit)
    : Number.NaN
  const maxUnit = isFiniteNumber(extremes.max)
    ? kmhToUnit(extremes.max, unit)
    : Number.NaN

  if (
    !isFiniteNumber(minUnit) ||
    !isFiniteNumber(maxUnit) ||
    maxUnit <= 0 ||
    !(maxUnit > 0)
  ) {
    return { min: 0.1, max: 10 }
  }

  const positiveMin = minUnit > 0 ? minUnit : maxUnit * 0.15
  const safeMax = Math.max(maxUnit, positiveMin + 0.5)
  const range = Math.max(safeMax - positiveMin, safeMax * 0.1, 0.5)
  const padding = range * 0.06
  const roundStep = niceStep(range / 20)

  let lower = Math.floor((positiveMin - padding) / roundStep) * roundStep
  let upper = Math.max(
    Math.ceil((safeMax + padding) / roundStep) * roundStep,
    safeMax + padding * 0.5,
  )

  if (!isFiniteNumber(lower) || lower <= 0 || lower >= positiveMin) {
    lower = Math.max(positiveMin - padding, positiveMin * 0.75, 0.05)
  }
  if (lower <= 0) lower = Math.max(0.05, positiveMin * 0.5)
  if (!(upper > safeMax) || !isFiniteNumber(upper)) {
    upper = safeMax + Math.max(padding, 0.5)
  }
  if (upper <= lower) upper = lower + 0.5

  return {
    min: roundTo(lower, 4),
    max: roundTo(upper, 4),
  }
}

export function generateNiceTicks(
  min: number,
  max: number,
  targetCount = 6,
  scaleMode: ScaleMode = 'linear',
): number[] {
  let low = isFiniteNumber(min) ? min : 0
  let high = isFiniteNumber(max) ? max : low + 1
  if (low > high) {
    const swapped = low
    low = high
    high = swapped
  }
  const count = Math.max(
    2,
    Math.round(isFiniteNumber(targetCount) ? targetCount : 6),
  )

  if (Math.abs(high - low) < 1e-9) {
    const pad = Math.max(Math.abs(high) * 0.1, 0.5)
    low -= pad
    high += pad
  }

  if (scaleMode === 'log' && low > 0 && high > low) {
    const candidates: number[] = []
    const startExp = Math.floor(Math.log10(low)) - 1
    const endExp = Math.ceil(Math.log10(high)) + 1
    const mantissas = [1, 2, 5]
    const epsilon = (high - low) * 1e-9
    for (let exp = startExp; exp <= endExp; exp += 1) {
      const magnitude = 10 ** exp
      for (const mantissa of mantissas) {
        const value = Number((mantissa * magnitude).toPrecision(12))
        if (value >= low - epsilon && value <= high + epsilon) {
          candidates.push(value)
        }
      }
    }
    const unique = Array.from(new Set(candidates)).sort((a, b) => a - b)
    if (unique.length >= 2) {
      if (unique.length > count + 2) {
        const stride = Math.ceil(unique.length / (count + 1))
        const sampled = new Set<number>()
        sampled.add(unique[0])
        sampled.add(unique[unique.length - 1])
        for (let index = 0; index < unique.length; index += stride) {
          sampled.add(unique[index])
        }
        return Array.from(sampled).sort((a, b) => a - b)
      }
      return unique
    }
  }

  const range = high - low
  const step = niceStep(range / Math.max(1, count - 1))
  const epsilon = range * 1e-9 + 1e-12
  const start = Math.ceil((low - epsilon) / step) * step
  const ticks: number[] = []
  for (let value = start; value <= high + epsilon; value += step) {
    const rounded = Number(value.toPrecision(12))
    if (ticks.length === 0 || rounded !== ticks[ticks.length - 1]) {
      ticks.push(rounded)
    }
    if (ticks.length > 120) break
  }

  if (ticks.length < 2) {
    const fallback = [roundTo(low, 6), roundTo(high, 6)]
    return fallback[0] === fallback[1] ? [fallback[0], fallback[1] + 1] : fallback
  }
  return ticks
}

export function projectSpeedX(
  value: number,
  min: number,
  max: number,
  plotLeft: number,
  plotWidth: number,
  scaleMode: ScaleMode,
): number {
  if (
    !isFiniteNumber(plotLeft) ||
    !isFiniteNumber(plotWidth) ||
    !isFiniteNumber(min) ||
    !isFiniteNumber(max) ||
    max <= min
  ) {
    return isFiniteNumber(plotLeft) ? plotLeft : 0
  }
  const safeValue = isFiniteNumber(value) ? value : min
  if (scaleMode === 'log' && min > 0 && max > 0) {
    const clamped = clamp(safeValue, min, max)
    const logMin = Math.log(min)
    const logMax = Math.log(max)
    const t = (Math.log(clamped) - logMin) / (logMax - logMin)
    if (!isFiniteNumber(t)) return plotLeft
    return plotLeft + clamp(t, 0, 1) * plotWidth
  }
  const t = (clamp(safeValue, min, max) - min) / (max - min)
  return plotLeft + clamp(t, 0, 1) * plotWidth
}

export interface LabelPoint {
  id: string
  x: number
}

export type LabelRowValue = 0 | 1 | null

export function computeLabelRows(
  points: readonly LabelPoint[],
  minSpacingPx: number,
): Map<string, LabelRowValue> {
  const spacing = isFiniteNumber(minSpacingPx) ? Math.max(0, minSpacingPx) : 0
  const rows = new Map<string, LabelRowValue>()
  const lastX: [number | null, number | null] = [null, null]

  const ordered = points
    .map((point, index) => ({ ...point, index }))
    .sort((a, b) => {
      const ax = isFiniteNumber(a.x) ? a.x : 0
      const bx = isFiniteNumber(b.x) ? b.x : 0
      if (ax !== bx) return ax - bx
      return a.index - b.index
    })

  for (const point of ordered) {
    const x = isFiniteNumber(point.x) ? point.x : 0
    let assigned: LabelRowValue = null
    for (const row of [0, 1] as const) {
      const previous = lastX[row]
      if (previous === null || x - previous >= spacing) {
        lastX[row] = x
        assigned = row
        break
      }
    }
    rows.set(point.id, assigned)
  }

  return rows
}

export interface CurvePoint {
  x: number
  y: number
}

export interface CurveRaySegment {
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface CurveRay extends CurveRaySegment {
  id: string
  ringIndex: number
  cogIndex: number
  crossChain: boolean
  dot: CurvePoint
  speedAtMin: number
  speedAtMax: number
  speedAtCadence: number
}

export interface CurveBaselineEnvelope {
  points: CurvePoint[]
  polygonPoints: string
  minRay: CurveRaySegment
  maxRay: CurveRaySegment
}

export interface CurveGeometry {
  maxSpeed: number
  plotRect: PlotRect
  zeroY: number
  cadenceMin: number
  cadenceMax: number
  comfortBandX: { x1: number; x2: number }
  cadenceMarkerX: number
  rays: CurveRay[]
  baselineEnvelope: CurveBaselineEnvelope | null
}

function pointString(point: CurvePoint): string {
  return `${roundTo(point.x, 2)},${roundTo(point.y, 2)}`
}

export function computeCurveGeometry(
  result: GearingResult,
  baseline: GearingResult | null | undefined,
  unit: SpeedUnit,
  plotRect: PlotRect,
): CurveGeometry {
  const rect: PlotRect = {
    x: isFiniteNumber(plotRect.x) ? plotRect.x : PLOT_RECT.x,
    y: isFiniteNumber(plotRect.y) ? plotRect.y : PLOT_RECT.y,
    width:
      isFiniteNumber(plotRect.width) && plotRect.width > 0
        ? plotRect.width
        : PLOT_RECT.width,
    height:
      isFiniteNumber(plotRect.height) && plotRect.height > 0
        ? plotRect.height
        : PLOT_RECT.height,
  }

  const cadenceMin = CADENCE_BOUNDS.min
  const cadenceMax = CADENCE_BOUNDS.max
  const cadenceSpan = cadenceMax - cadenceMin

  const cadenceX = (cadence: number): number => {
    const safeCadence = isFiniteNumber(cadence) ? cadence : cadenceMin
    const t = clamp((safeCadence - cadenceMin) / cadenceSpan, 0, 1)
    return rect.x + t * rect.width
  }

  const maxDevelopmentM = Math.max(
    0,
    ...result.gears.map((gear) => gear.developmentM),
    ...(baseline?.gears.map((gear) => gear.developmentM) ?? []),
  )
  const maxSpeedKmhAtMaxCadence = maxDevelopmentM * cadenceMax * 0.06
  const maxSpeedUnit = kmhToUnit(maxSpeedKmhAtMaxCadence, unit)
  const maxSpeed =
    isFiniteNumber(maxSpeedUnit) && maxSpeedUnit > 0 ? maxSpeedUnit * 1.04 : 1

  const speedY = (speed: number): number => {
    const safeSpeed = isFiniteNumber(speed) ? speed : 0
    const t = clamp(safeSpeed / maxSpeed, 0, 1)
    return rect.y + rect.height * (1 - t)
  }

  const zeroY = rect.y + rect.height
  const cadenceStartX = cadenceX(cadenceMin)
  const cadenceEndX = cadenceX(cadenceMax)

  const rays: CurveRay[] = result.gears.map((gear) => {
    const speedAtMin = kmhToUnit(
      gear.developmentM * cadenceMin * 0.06,
      unit,
    )
    const speedAtMax = kmhToUnit(
      gear.developmentM * cadenceMax * 0.06,
      unit,
    )
    const speedAtCadence = kmhToUnit(gear.speedKmh, unit)
    return {
      id: gear.id,
      ringIndex: gear.ringIndex,
      cogIndex: gear.cogIndex,
      crossChain: gear.crossChain,
      x1: cadenceStartX,
      y1: speedY(speedAtMin),
      x2: cadenceEndX,
      y2: speedY(speedAtMax),
      dot: {
        x: cadenceX(result.config.cadenceRpm),
        y: speedY(speedAtCadence),
      },
      speedAtMin,
      speedAtMax,
      speedAtCadence,
    }
  })

  let baselineEnvelope: CurveBaselineEnvelope | null = null
  if (baseline && baseline.gears.length > 0) {
    const developmentValues = baseline.gears.map((gear) => gear.developmentM)
    const minDev = Math.min(...developmentValues)
    const maxDev = Math.max(...developmentValues)
    const yMinStart = speedY(kmhToUnit(minDev * cadenceMin * 0.06, unit))
    const yMinEnd = speedY(kmhToUnit(minDev * cadenceMax * 0.06, unit))
    const yMaxStart = speedY(kmhToUnit(maxDev * cadenceMin * 0.06, unit))
    const yMaxEnd = speedY(kmhToUnit(maxDev * cadenceMax * 0.06, unit))
    const points: CurvePoint[] = [
      { x: cadenceStartX, y: yMinStart },
      { x: cadenceEndX, y: yMinEnd },
      { x: cadenceEndX, y: yMaxEnd },
      { x: cadenceStartX, y: yMaxStart },
    ]
    baselineEnvelope = {
      points,
      polygonPoints: points.map(pointString).join(' '),
      minRay: {
        x1: cadenceStartX,
        y1: yMinStart,
        x2: cadenceEndX,
        y2: yMinEnd,
      },
      maxRay: {
        x1: cadenceStartX,
        y1: yMaxStart,
        x2: cadenceEndX,
        y2: yMaxEnd,
      },
    }
  }

  return {
    maxSpeed,
    plotRect: rect,
    zeroY,
    cadenceMin,
    cadenceMax,
    comfortBandX: {
      x1: cadenceX(result.config.cadenceMinRpm),
      x2: cadenceX(result.config.cadenceMaxRpm),
    },
    cadenceMarkerX: cadenceX(result.config.cadenceRpm),
    rays,
    baselineEnvelope,
  }
}
