import {
  CADENCE_BOUNDS,
  classifyClimbingZone,
  computeMaxRingForRatio,
  computeMinCogForRatio,
  getClimbingZoneThresholds,
  kmhToUnit,
  pickEasiestUsableGear,
  sampleGearCadenceCurve,
} from '@/features/gearing/domain'
import type {
  ClimbingResult,
  ClimbingZone,
  ClimbingZoneThresholds,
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
export const CLIMBING_STAGE_HEIGHT = 500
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

export const CLIMBING_PLOT_MARGINS = CURVES_PLOT_MARGINS
export const CLIMBING_PLOT_RECT: PlotRect = PLOT_RECT

export const CLIMBING_ZONE_COLORS: Record<ClimbingZone, string> = {
  comfortable: '#c9f56a',
  steady: '#f5b942',
  standing: '#e76624',
  grinding: '#f26d6d',
  spinningOut: '#56d4ff',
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

export interface ClimbingPlotCurve {
  id: string
  ringIndex: number
  ringTeeth: number
  cogIndex: number
  cogTeeth: number
  crossChain: boolean
  points: CurvePoint[]
  polylinePoints: string
  dot: {
    x: number
    y: number
    cadenceRpm: number
    zone: ClimbingZone
    visible: boolean
  }
}

export interface ClimbingPlotGeometry {
  plotRect: PlotRect
  maxGradientPct: number
  cadenceMin: number
  cadenceMax: number
  zeroY: number
  comfortBandY: { top: number; height: number }
  steadyFloorRpm: number
  standingFloorRpm: number
  showSteadyLine: boolean
  showStandingLine: boolean
  steadyLineY: number
  standingLineY: number
  cursorX: number
  curves: ClimbingPlotCurve[]
  baselineCurve: {
    points: CurvePoint[]
    polylinePoints: string
  } | null
}

function distancePointToSegment(
  px: number,
  py: number,
  a: CurvePoint,
  b: CurvePoint,
): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lenSq = dx * dx + dy * dy
  if (lenSq <= 1e-12) return Math.hypot(px - a.x, py - a.y)
  const t = clamp(((px - a.x) * dx + (py - a.y) * dy) / lenSq, 0, 1)
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy))
}

export function distancePointToPolyline(
  px: number,
  py: number,
  points: readonly CurvePoint[],
): number {
  if (points.length === 0) return Number.POSITIVE_INFINITY
  if (points.length === 1) return Math.hypot(px - points[0].x, py - points[0].y)
  let best = Number.POSITIVE_INFINITY
  for (let index = 1; index < points.length; index += 1) {
    const d = distancePointToSegment(px, py, points[index - 1], points[index])
    if (d < best) best = d
  }
  return best
}

export function findNearestClimbingCurve(
  px: number,
  py: number,
  curves: readonly ClimbingPlotCurve[],
  options?: { maxDistance?: number; dimCrossChain?: boolean },
): ClimbingPlotCurve | null {
  if (!isFiniteNumber(px) || !isFiniteNumber(py)) return null
  const maxDistance =
    options?.maxDistance !== undefined && isFiniteNumber(options.maxDistance)
      ? options.maxDistance
      : 12
  const dimCrossChain = options?.dimCrossChain ?? true

  let best: ClimbingPlotCurve | null = null
  let bestDist = maxDistance
  let bestDimmed = true

  for (const curve of curves) {
    if (curve.points.length < 2) continue
    const dist = distancePointToPolyline(px, py, curve.points)
    if (dist > maxDistance) continue
    const dimmed = curve.crossChain && dimCrossChain
    if (!best) {
      best = curve
      bestDist = dist
      bestDimmed = dimmed
      continue
    }
    const diff = dist - bestDist
    if (Math.abs(diff) <= 0.5) {
      if (dimmed !== bestDimmed) {
        if (!dimmed) {
          best = curve
          bestDist = dist
          bestDimmed = dimmed
        }
        continue
      }
    }
    if (
      diff < -1e-6 ||
      (Math.abs(diff) <= 1e-6 &&
        (curve.ringIndex < best.ringIndex ||
          (curve.ringIndex === best.ringIndex && curve.cogIndex < best.cogIndex)))
    ) {
      best = curve
      bestDist = dist
      bestDimmed = dimmed
    }
  }
  return best
}

export function findNearestClimbingDot(
  px: number,
  py: number,
  curves: readonly ClimbingPlotCurve[],
  options?: { maxDistance?: number; dimCrossChain?: boolean },
): ClimbingPlotCurve | null {
  if (!isFiniteNumber(px) || !isFiniteNumber(py)) return null
  const maxDistance =
    options?.maxDistance !== undefined && isFiniteNumber(options.maxDistance)
      ? options.maxDistance
      : 12
  const dimCrossChain = options?.dimCrossChain ?? true

  let best: ClimbingPlotCurve | null = null
  let bestDist = maxDistance
  let bestDimmed = true

  for (const curve of curves) {
    if (!curve.dot.visible) continue
    const dist = Math.hypot(px - curve.dot.x, py - curve.dot.y)
    if (dist > maxDistance) continue
    const dimmed = curve.crossChain && dimCrossChain
    if (!best) {
      best = curve
      bestDist = dist
      bestDimmed = dimmed
      continue
    }
    const diff = dist - bestDist
    if (Math.abs(diff) <= 0.5) {
      if (dimmed !== bestDimmed) {
        if (!dimmed) {
          best = curve
          bestDist = dist
          bestDimmed = dimmed
        }
        continue
      }
    }
    if (
      diff < -1e-6 ||
      (Math.abs(diff) <= 1e-6 &&
        (curve.ringIndex < best.ringIndex ||
          (curve.ringIndex === best.ringIndex && curve.cogIndex < best.cogIndex)))
    ) {
      best = curve
      bestDist = dist
      bestDimmed = dimmed
    }
  }
  return best
}

function clipSegmentToCadence(
  a: { gradientPct: number; cadenceRpm: number },
  b: { gradientPct: number; cadenceRpm: number },
  cadenceMin: number,
  cadenceMax: number,
): [
  { gradientPct: number; cadenceRpm: number },
  { gradientPct: number; cadenceRpm: number },
] | null {
  const dg = b.gradientPct - a.gradientPct
  const dy = b.cadenceRpm - a.cadenceRpm
  let t0 = 0
  let t1 = 1

  const clip = (p: number, q: number): boolean => {
    if (p === 0) return q >= 0
    const r = q / p
    if (p < 0) {
      if (r > t1) return false
      if (r > t0) t0 = r
    } else {
      if (r < t0) return false
      if (r < t1) t1 = r
    }
    return true
  }

  if (!clip(-dy, a.cadenceRpm - cadenceMin)) return null
  if (!clip(dy, cadenceMax - a.cadenceRpm)) return null

  return [
    { gradientPct: a.gradientPct + dg * t0, cadenceRpm: a.cadenceRpm + dy * t0 },
    { gradientPct: a.gradientPct + dg * t1, cadenceRpm: a.cadenceRpm + dy * t1 },
  ]
}

function buildClippedCurvePoints(
  developmentM: number,
  powerW: number,
  totalMassKg: number,
  crr: number,
  maxGradientPct: number,
  cadenceMin: number,
  cadenceMax: number,
  xForGradient: (g: number) => number,
  yForCadence: (rpm: number) => number,
): CurvePoint[] {
  const sampled = sampleGearCadenceCurve(
    developmentM,
    powerW,
    totalMassKg,
    crr,
    maxGradientPct,
    0.5,
  )
  const out: CurvePoint[] = []
  for (let index = 1; index < sampled.length; index += 1) {
    const clipped = clipSegmentToCadence(
      sampled[index - 1],
      sampled[index],
      cadenceMin,
      cadenceMax,
    )
    if (!clipped) continue
    for (const end of clipped) {
      const point: CurvePoint = {
        x: xForGradient(end.gradientPct),
        y: yForCadence(end.cadenceRpm),
      }
      const prev = out[out.length - 1]
      if (!prev || Math.hypot(point.x - prev.x, point.y - prev.y) > 0.05) {
        out.push(point)
      }
    }
  }
  return out
}

export function computeClimbingPlotGeometry(
  result: GearingResult,
  climbingResult: ClimbingResult,
  baseline: GearingResult | null | undefined,
  baselineClimbing: ClimbingResult | null | undefined,
  plotRect: PlotRect = CLIMBING_PLOT_RECT,
): ClimbingPlotGeometry {
  const rect: PlotRect = {
    x: isFiniteNumber(plotRect.x) ? plotRect.x : CLIMBING_PLOT_RECT.x,
    y: isFiniteNumber(plotRect.y) ? plotRect.y : CLIMBING_PLOT_RECT.y,
    width:
      isFiniteNumber(plotRect.width) && plotRect.width > 0
        ? plotRect.width
        : CLIMBING_PLOT_RECT.width,
    height:
      isFiniteNumber(plotRect.height) && plotRect.height > 0
        ? plotRect.height
        : CLIMBING_PLOT_RECT.height,
  }

  const maxGradientPct = climbingResult.config.gradientPct > 20 ? 25 : 20
  const cadenceMin = 30
  const cadenceMax = 120
  const cadenceSpan = cadenceMax - cadenceMin
  const zeroY = rect.y + rect.height

  const xForGradient = (gradientPct: number): number => {
    const safe = isFiniteNumber(gradientPct) ? gradientPct : 0
    return rect.x + clamp(safe / maxGradientPct, 0, 1) * rect.width
  }
  const yForCadence = (rpm: number): number => {
    const safe = isFiniteNumber(rpm) ? rpm : cadenceMin
    return rect.y + rect.height * (1 - clamp((safe - cadenceMin) / cadenceSpan, 0, 1))
  }

  const thresholds = getClimbingZoneThresholds(climbingResult.config.targetCadenceRpm)
  const bandTopRpm = Math.min(cadenceMax, thresholds.spinThresholdRpm)
  const bandBottomRpm = clamp(thresholds.targetCadenceRpm, cadenceMin, cadenceMax)
  const bandTopY = yForCadence(bandTopRpm)
  const bandBottomY = yForCadence(bandBottomRpm)
  const showSteadyLine = thresholds.steadyFloorRpm < thresholds.targetCadenceRpm
  const showStandingLine = thresholds.standingFloorRpm < thresholds.steadyFloorRpm
  const cursorX = xForGradient(climbingResult.config.gradientPct)

  const curves: ClimbingPlotCurve[] = result.gears.map((gear) => {
    const evaluation = climbingResult.byGearId[gear.id]
    const points = buildClippedCurvePoints(
      gear.developmentM,
      climbingResult.effectivePowerW,
      climbingResult.totalMassKg,
      climbingResult.crr,
      maxGradientPct,
      cadenceMin,
      cadenceMax,
      xForGradient,
      yForCadence,
    )
    const cadenceRpm = evaluation?.requiredCadenceRpm ?? 0
    return {
      id: gear.id,
      ringIndex: gear.ringIndex,
      ringTeeth: gear.ringTeeth,
      cogIndex: gear.cogIndex,
      cogTeeth: gear.cogTeeth,
      crossChain: gear.crossChain,
      points,
      polylinePoints: points.map(pointString).join(' '),
      dot: {
        x: cursorX,
        y: yForCadence(cadenceRpm),
        cadenceRpm,
        zone: evaluation?.zone ?? 'grinding',
        visible: cadenceRpm >= cadenceMin && cadenceRpm <= cadenceMax,
      },
    }
  })

  let baselineCurve: ClimbingPlotGeometry['baselineCurve'] = null
  if (baseline && baselineClimbing) {
    const baselineEasiest = pickEasiestUsableGear(baseline)
    const points = buildClippedCurvePoints(
      baselineEasiest.developmentM,
      baselineClimbing.effectivePowerW,
      baselineClimbing.totalMassKg,
      baselineClimbing.crr,
      maxGradientPct,
      cadenceMin,
      cadenceMax,
      xForGradient,
      yForCadence,
    )
    if (points.length >= 2) {
      baselineCurve = {
        points,
        polylinePoints: points.map(pointString).join(' '),
      }
    }
  }

  return {
    plotRect: rect,
    maxGradientPct,
    cadenceMin,
    cadenceMax,
    zeroY,
    comfortBandY: {
      top: bandTopY,
      height: Math.max(0, bandBottomY - bandTopY),
    },
    steadyFloorRpm: thresholds.steadyFloorRpm,
    standingFloorRpm: thresholds.standingFloorRpm,
    showSteadyLine,
    showStandingLine,
    steadyLineY: yForCadence(thresholds.steadyFloorRpm),
    standingLineY: yForCadence(thresholds.standingFloorRpm),
    cursorX,
    curves,
    baselineCurve,
  }
}

export function formatClimbingCadence(
  rpm: number,
  thresholds: ClimbingZoneThresholds,
): string {
  if (!Number.isFinite(rpm)) return '0'
  const safeRpm = Math.max(0, rpm)
  const target = thresholds.targetCadenceRpm
  const actualZone = classifyClimbingZone(safeRpm, target)
  const rounded = Math.round(safeRpm)
  if (classifyClimbingZone(rounded, target) === actualZone) {
    return String(rounded)
  }
  const oneDecimal = Number(safeRpm.toFixed(1))
  if (classifyClimbingZone(oneDecimal, target) === actualZone) {
    return oneDecimal.toFixed(1)
  }
  const floored = Math.floor(safeRpm * 10) / 10
  if (classifyClimbingZone(floored, target) === actualZone) {
    return floored.toFixed(1)
  }
  const ceiled = Math.ceil(safeRpm * 10) / 10
  if (classifyClimbingZone(ceiled, target) === actualZone) {
    return ceiled.toFixed(1)
  }
  return safeRpm.toFixed(2)
}

export interface FormatRequiredRatioOptions {
  minRing?: number
  maxCog?: number
}

export function formatRequiredRatio(
  requiredRatio: number,
  referenceRatio: number,
  isComfortable: boolean,
  options?: FormatRequiredRatioOptions,
): string {
  if (!Number.isFinite(requiredRatio)) return '0.00'
  const safeRatio = Math.max(0, requiredRatio)
  if (safeRatio === 0) return '0.00'

  const minRing =
    options?.minRing !== undefined && Number.isFinite(options.minRing) && options.minRing > 0
      ? options.minRing
      : undefined
  const maxCog =
    options?.maxCog !== undefined && Number.isFinite(options.maxCog) && options.maxCog > 0
      ? options.maxCog
      : undefined
  const targetMinCog =
    minRing !== undefined ? computeMinCogForRatio(safeRatio, minRing) : null
  const targetMaxRing =
    maxCog !== undefined ? computeMaxRingForRatio(safeRatio, maxCog) : null

  const preservesAll = (candidate: number): boolean => {
    if (candidate <= 0) return false
    if (Number.isFinite(referenceRatio) && referenceRatio > 0) {
      if (!isComfortable && candidate >= referenceRatio - 1e-9) return false
      if (isComfortable && candidate < referenceRatio - 1e-9) return false
    }
    if (minRing !== undefined && targetMinCog !== null) {
      const check = computeMinCogForRatio(candidate, minRing)
      if (
        check.exceedsCassetteBounds !== targetMinCog.exceedsCassetteBounds ||
        check.minCog !== targetMinCog.minCog
      ) {
        return false
      }
    }
    if (maxCog !== undefined && targetMaxRing !== null) {
      const check = computeMaxRingForRatio(candidate, maxCog)
      if (
        check.belowChainringBounds !== targetMaxRing.belowChainringBounds ||
        check.maxRing !== targetMaxRing.maxRing
      ) {
        return false
      }
    }
    return true
  }

  for (const decimals of [2, 3, 4] as const) {
    const rounded = Number(safeRatio.toFixed(decimals))
    if (preservesAll(rounded)) return rounded.toFixed(decimals)
  }
  for (const decimals of [4, 5] as const) {
    const factor = 10 ** decimals
    const floored = Math.floor(safeRatio * factor) / factor
    if (preservesAll(floored)) return floored.toFixed(decimals)
    const ceiled = Math.ceil(safeRatio * factor) / factor
    if (preservesAll(ceiled)) return ceiled.toFixed(decimals)
  }
  return safeRatio.toFixed(4)
}
