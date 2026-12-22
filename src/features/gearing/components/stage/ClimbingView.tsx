import type {
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from 'react'
import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { kmhToUnit } from '@/features/gearing/domain'
import type { ClimbingResult, GearingResult } from '@/features/gearing/domain'
import { useGearingStore } from '@/features/gearing/store/useGearingStore'
import {
  BASELINE_TRACK_COLOR,
  CLIMBING_PLOT_RECT,
  CLIMBING_STAGE_HEIGHT,
  CLIMBING_ZONE_COLORS,
  STAGE_ACCENT_LIME,
  STAGE_AXIS_TEXT,
  STAGE_BACKGROUND,
  STAGE_INK,
  STAGE_RAISED,
  STAGE_WIDTH,
  computeClimbingPlotGeometry,
  findNearestClimbingCurve,
  findNearestClimbingDot,
  trackColorFor,
} from './stageLayout'

export interface ClimbingViewProps {
  result: GearingResult
  climbingResult: ClimbingResult
  baseline?: GearingResult | null
  baselineClimbing?: ClimbingResult | null
}

function formatGradeLabel(grade: number): string {
  return Number.isInteger(grade) ? `${grade}%` : `${grade.toFixed(1)}%`
}

export function ClimbingView({
  result,
  climbingResult,
  baseline,
  baselineClimbing,
}: ClimbingViewProps) {
  const { t } = useTranslation('gearing')
  const selectedGearId = useGearingStore((state) => state.selectedGearId)
  const hoveredGearId = useGearingStore((state) => state.hoveredGearId)
  const setHoveredGearId = useGearingStore((state) => state.setHoveredGearId)
  const [focusedGearId, setFocusedGearId] = useState<string | null>(null)
  const pendingPointerHitRef = useRef<{
    layer: 'dots' | 'curves'
    gearId: string | null
  } | null>(null)

  const unit = result.config.speedUnit
  const unitLabel = t(`cadence.units.${unit}`)
  const dimCrossChain = result.config.dimCrossChain

  const geometry = useMemo(
    () =>
      computeClimbingPlotGeometry(
        result,
        climbingResult,
        baseline,
        baselineClimbing,
        CLIMBING_PLOT_RECT,
      ),
    [result, climbingResult, baseline, baselineClimbing],
  )
  const plot = geometry.plotRect
  const zeroY = geometry.zeroY

  const xTicks = useMemo(() => {
    const ticks: number[] = []
    for (let g = 0; g <= geometry.maxGradientPct; g += 5) {
      ticks.push(g)
    }
    return ticks
  }, [geometry.maxGradientPct])
  const yTicks = [40, 60, 80, 100, 120] as const

  const xForGradient = (g: number) =>
    plot.x + Math.min(1, Math.max(0, g / geometry.maxGradientPct)) * plot.width
  const yForCadence = (rpm: number) => {
    const span = geometry.cadenceMax - geometry.cadenceMin
    const tVal = Math.min(1, Math.max(0, (rpm - geometry.cadenceMin) / span))
    return zeroY - tVal * plot.height
  }

  const pointerToSvgCoords = (
    event: ReactMouseEvent<SVGElement> | ReactPointerEvent<SVGElement>,
  ): { x: number; y: number } | null => {
    const svg = event.currentTarget.ownerSVGElement
    const rect = svg?.getBoundingClientRect()
    if (!svg || !rect || rect.width <= 0 || rect.height <= 0) return null
    const ctm = typeof svg.getScreenCTM === 'function' ? svg.getScreenCTM() : null
    if (ctm) {
      const inv = ctm.inverse()
      return {
        x: event.clientX * inv.a + event.clientY * inv.c + inv.e,
        y: event.clientX * inv.b + event.clientY * inv.d + inv.f,
      }
    }
    return {
      x: ((event.clientX - rect.left) / rect.width) * STAGE_WIDTH,
      y: ((event.clientY - rect.top) / rect.height) * CLIMBING_STAGE_HEIGHT,
    }
  }

  const resolveCurveFromPointer = (
    event: ReactMouseEvent<SVGElement> | ReactPointerEvent<SVGElement>,
  ): { resolved: boolean; gearId: string | null } => {
    const pt = pointerToSvgCoords(event)
    if (!pt) return { resolved: false, gearId: null }
    const nearest = findNearestClimbingCurve(pt.x, pt.y, geometry.curves, {
      maxDistance: 12,
      dimCrossChain,
    })
    return { resolved: true, gearId: nearest?.id ?? null }
  }

  const resolveDotFromPointer = (
    event: ReactMouseEvent<SVGElement> | ReactPointerEvent<SVGElement>,
  ): { resolved: boolean; gearId: string | null } => {
    const pt = pointerToSvgCoords(event)
    if (!pt) return { resolved: false, gearId: null }
    const nearest = findNearestClimbingDot(pt.x, pt.y, geometry.curves, {
      maxDistance: 12,
      dimCrossChain,
    })
    return { resolved: true, gearId: nearest?.id ?? null }
  }

  const handleDotsPointerMove = (
    event: ReactMouseEvent<SVGGElement> | ReactPointerEvent<SVGGElement>,
  ) => {
    const hit = resolveDotFromPointer(event)
    if (!hit.resolved) return
    const store = useGearingStore.getState()
    if (store.hoveredGearId !== hit.gearId) {
      setHoveredGearId(hit.gearId)
    }
  }
  const handleDotsPointerDown = () => {
    pendingPointerHitRef.current = null
  }
  const handleDotsPointerUp = (event: ReactPointerEvent<SVGGElement>) => {
    const hit = resolveDotFromPointer(event)
    pendingPointerHitRef.current = hit.resolved
      ? { layer: 'dots', gearId: hit.gearId }
      : null
  }
  const handleDotsLeave = () => {
    pendingPointerHitRef.current = null
    const store = useGearingStore.getState()
    if (store.hoveredGearId !== null) store.setHoveredGearId(null)
  }
  const handleDotsClick = (event: ReactMouseEvent<SVGGElement>) => {
    const pending = pendingPointerHitRef.current
    if (pending?.layer === 'dots') {
      pendingPointerHitRef.current = null
      if (pending.gearId) handleActivate(pending.gearId)
      return
    }
    const hit = resolveDotFromPointer(event)
    if (!hit.resolved || !hit.gearId) return
    handleActivate(hit.gearId)
  }
  const hasRealSvgGeometry = (element: SVGElement): boolean => {
    const rect = element.ownerSVGElement?.getBoundingClientRect()
    return Boolean(rect && rect.width > 0 && rect.height > 0)
  }

  const handleCurvesPointerMove = (
    event: ReactMouseEvent<SVGGElement> | ReactPointerEvent<SVGGElement>,
  ) => {
    const hit = resolveCurveFromPointer(event)
    if (!hit.resolved) return
    const store = useGearingStore.getState()
    if (store.hoveredGearId !== hit.gearId) {
      setHoveredGearId(hit.gearId)
    }
  }
  const handleCurvesPointerDown = () => {
    pendingPointerHitRef.current = null
  }
  const handleCurvesPointerUp = (event: ReactPointerEvent<SVGGElement>) => {
    const hit = resolveCurveFromPointer(event)
    pendingPointerHitRef.current = hit.resolved
      ? { layer: 'curves', gearId: hit.gearId }
      : null
  }
  const handleCurvesLeave = () => {
    pendingPointerHitRef.current = null
    const store = useGearingStore.getState()
    if (store.hoveredGearId !== null) store.setHoveredGearId(null)
  }
  const handleCurvesClick = (event: ReactMouseEvent<SVGGElement>) => {
    const pending = pendingPointerHitRef.current
    if (pending?.layer === 'curves') {
      pendingPointerHitRef.current = null
      if (pending.gearId) handleActivate(pending.gearId)
      return
    }
    const hit = resolveCurveFromPointer(event)
    if (!hit.resolved || !hit.gearId) return
    handleActivate(hit.gearId)
  }

  const handleHoverEnter = (gearId: string, element: SVGElement) => {
    if (hasRealSvgGeometry(element)) return
    setHoveredGearId(gearId)
  }
  const handleHoverLeave = (gearId: string) => {
    const store = useGearingStore.getState()
    if (store.hoveredGearId === gearId) store.setHoveredGearId(null)
  }
  const handleActivate = (gearId: string) => {
    const store = useGearingStore.getState()
    store.setSelectedGearId(store.selectedGearId === gearId ? null : gearId)
  }
  const handleCurveElementClick = (
    event: ReactMouseEvent<SVGGElement>,
    gearId: string,
  ) => {
    if (hasRealSvgGeometry(event.currentTarget)) return
    handleActivate(gearId)
  }
  const handleKeyDown = (event: ReactKeyboardEvent<SVGGElement>, gearId: string) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      handleActivate(gearId)
    } else if (event.key === 'Escape') {
      const store = useGearingStore.getState()
      if (store.selectedGearId === gearId) store.setSelectedGearId(null)
    }
  }

  const PILL_WIDTH = 176
  const PILL_HEIGHT = 30
  const PILL_TOP_Y = plot.y - 38
  const clampedPillCenter = Math.min(
    Math.max(geometry.cursorX, plot.x + PILL_WIDTH / 2),
    plot.x + plot.width - PILL_WIDTH / 2,
  )
  const currentSpeed = kmhToUnit(climbingResult.speedKmh, unit)
  const cursorLabel = `${formatGradeLabel(climbingResult.config.gradientPct)} · ${currentSpeed.toFixed(1)} ${unitLabel}`

  return (
    <g data-layer="climbing">
      <rect
        data-part="climbing-comfort-band"
        x={plot.x}
        y={geometry.comfortBandY.top}
        width={plot.width}
        height={geometry.comfortBandY.height}
        fill={STAGE_ACCENT_LIME}
        fillOpacity={0.07}
        pointerEvents="none"
      />

      <g data-layer="climbing-grid" pointerEvents="none">
        <text
          x={plot.x}
          y={plot.y - 52}
          fill={STAGE_AXIS_TEXT}
          fontSize={18}
          fontFamily="var(--ck-mono, monospace)"
          fontWeight={600}
          letterSpacing="0.06em"
        >
          {t('stage.axis.climbingCadence')}
        </text>
        <text
          x={plot.x + plot.width}
          y={zeroY + 60}
          textAnchor="end"
          fill={STAGE_AXIS_TEXT}
          fontSize={18}
          fontFamily="var(--ck-mono, monospace)"
          fontWeight={600}
          letterSpacing="0.06em"
        >
          {t('stage.axis.gradient')}
        </text>

        {yTicks.map((tick) => {
          const y = yForCadence(tick)
          return (
            <g key={tick} data-part="climbing-y-tick">
              <line
                x1={plot.x}
                y1={y}
                x2={plot.x + plot.width}
                y2={y}
                stroke="#2b3b34"
                strokeWidth={1}
                strokeDasharray="2 6"
                opacity={0.8}
              />
              <text
                x={plot.x - 16}
                y={y + 6}
                textAnchor="end"
                fill={STAGE_AXIS_TEXT}
                fontSize={18}
                fontFamily="var(--ck-mono, monospace)"
                fontWeight={600}
              >
                {tick}
              </text>
            </g>
          )
        })}

        {xTicks.map((grade) => {
          const x = xForGradient(grade)
          return (
            <g key={grade} data-part="climbing-x-tick">
              <line
                x1={x}
                y1={plot.y}
                x2={x}
                y2={zeroY}
                stroke="#2b3b34"
                strokeWidth={1}
                strokeDasharray="2 6"
                opacity={0.65}
              />
              <text
                x={x}
                y={zeroY + 28}
                textAnchor="middle"
                fill={STAGE_AXIS_TEXT}
                fontSize={18}
                fontFamily="var(--ck-mono, monospace)"
                fontWeight={600}
              >
                {`${grade}%`}
              </text>
            </g>
          )
        })}

        {geometry.showSteadyLine ? (
          <>
            <line
              data-part="climbing-steady-line"
              x1={plot.x}
              y1={geometry.steadyLineY}
              x2={plot.x + plot.width}
              y2={geometry.steadyLineY}
              stroke={CLIMBING_ZONE_COLORS.steady}
              strokeOpacity={0.35}
              strokeWidth={1.25}
              strokeDasharray="5 5"
            />
            <text
              x={plot.x + plot.width - 8}
              y={geometry.steadyLineY - 6}
              textAnchor="end"
              fill={CLIMBING_ZONE_COLORS.steady}
              fontSize={14}
              fontFamily="var(--ck-mono, monospace)"
              fontWeight={600}
              opacity={0.85}
            >
              {t('climbing.stage.steadyLine', { rpm: geometry.steadyFloorRpm })}
            </text>
          </>
        ) : null}

        {geometry.showStandingLine ? (
          <>
            <line
              data-part="climbing-standing-line"
              x1={plot.x}
              y1={geometry.standingLineY}
              x2={plot.x + plot.width}
              y2={geometry.standingLineY}
              stroke={CLIMBING_ZONE_COLORS.standing}
              strokeOpacity={0.4}
              strokeWidth={1.25}
              strokeDasharray="5 5"
            />
            <text
              x={plot.x + plot.width - 8}
              y={geometry.standingLineY + 18}
              textAnchor="end"
              fill={CLIMBING_ZONE_COLORS.standing}
              fontSize={14}
              fontFamily="var(--ck-mono, monospace)"
              fontWeight={600}
              opacity={0.9}
            >
              {t('climbing.stage.standingLine', { rpm: geometry.standingFloorRpm })}
            </text>
          </>
        ) : null}

        <line
          x1={plot.x}
          y1={zeroY}
          x2={plot.x + plot.width}
          y2={zeroY}
          stroke="#31433b"
          strokeWidth={1}
        />
        <line
          x1={plot.x}
          y1={plot.y}
          x2={plot.x}
          y2={zeroY}
          stroke="#31433b"
          strokeWidth={1}
        />
      </g>

      {geometry.baselineCurve ? (
        <g data-layer="climbing-baseline" pointerEvents="none">
          <polyline
            points={geometry.baselineCurve.polylinePoints}
            fill="none"
            stroke={BASELINE_TRACK_COLOR}
            strokeWidth={2.2}
            strokeDasharray="7 5"
            opacity={0.88}
          />
        </g>
      ) : null}

      <g
        data-layer="climbing-curves"
        onPointerMove={handleCurvesPointerMove}
        onPointerDown={handleCurvesPointerDown}
        onPointerUp={handleCurvesPointerUp}
        onPointerCancel={handleCurvesLeave}
        onMouseMove={handleCurvesPointerMove}
        onMouseLeave={handleCurvesLeave}
        onClick={handleCurvesClick}
      >
        {geometry.curves.map((curve) => {
          if (curve.points.length < 2) return null
          const color = trackColorFor(result.config.drivetrainMode, curve.ringIndex)
          const isSelected = selectedGearId === curve.id
          const isHovered = hoveredGearId === curve.id
          const isFocused = focusedGearId === curve.id
          const isEasiest = climbingResult.easiestGear.gear.id === curve.id
          const dimmed = curve.crossChain && dimCrossChain && !isSelected && !isHovered
          const strokeWidth =
            isSelected || isHovered ? 3.2 : isEasiest ? 2.4 : 1.75
          const opacity = dimmed ? 0.25 : isSelected || isHovered ? 1 : isEasiest ? 0.95 : 0.72

          return (
            <g
              key={curve.id}
              data-part="climbing-gear-curve"
              data-gear-id={curve.id}
              data-cross-chain={curve.crossChain ? 'true' : 'false'}
              role="button"
              tabIndex={0}
              aria-label={t('climbing.stage.curveAria', {
                ring: curve.ringTeeth,
                cog: curve.cogTeeth,
                grade: climbingResult.config.gradientPct.toFixed(1),
                cadence: Math.round(curve.dot.cadenceRpm),
              })}
              aria-pressed={isSelected}
              className="cursor-pointer outline-none"
              onMouseEnter={(event) => handleHoverEnter(curve.id, event.currentTarget)}
              onMouseLeave={() => handleHoverLeave(curve.id)}
              onFocus={() => setFocusedGearId(curve.id)}
              onBlur={() => setFocusedGearId((prev) => (prev === curve.id ? null : prev))}
              onClick={(event) => handleCurveElementClick(event, curve.id)}
              onKeyDown={(event) => handleKeyDown(event, curve.id)}
            >
              {isFocused ? (
                <polyline
                  points={curve.polylinePoints}
                  fill="none"
                  stroke={STAGE_INK}
                  strokeWidth={strokeWidth + 4}
                  strokeOpacity={0.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  pointerEvents="none"
                />
              ) : null}
              <polyline
                points={curve.polylinePoints}
                fill="none"
                stroke={color}
                strokeWidth={strokeWidth}
                strokeOpacity={opacity}
                strokeLinecap="round"
                strokeLinejoin="round"
                pointerEvents="none"
              />
              <polyline
                points={curve.polylinePoints}
                fill="none"
                stroke="transparent"
                strokeWidth={12}
                strokeLinecap="round"
                strokeLinejoin="round"
                pointerEvents="stroke"
              />
            </g>
          )
        })}
      </g>

      <g data-layer="climbing-cursor" pointerEvents="none">
        <line
          data-part="climbing-cursor-line"
          x1={geometry.cursorX}
          y1={plot.y}
          x2={geometry.cursorX}
          y2={zeroY}
          stroke={STAGE_ACCENT_LIME}
          strokeWidth={1.8}
          strokeDasharray="6 4"
          opacity={0.9}
        />
        <line
          x1={clampedPillCenter}
          y1={PILL_TOP_Y + PILL_HEIGHT}
          x2={geometry.cursorX}
          y2={plot.y}
          stroke={STAGE_ACCENT_LIME}
          strokeWidth={1.2}
          strokeOpacity={0.7}
        />
        <g data-part="climbing-cursor-pill">
          <rect
            x={clampedPillCenter - PILL_WIDTH / 2}
            y={PILL_TOP_Y}
            width={PILL_WIDTH}
            height={PILL_HEIGHT}
            rx={15}
            fill={STAGE_RAISED}
            stroke={STAGE_ACCENT_LIME}
            strokeWidth={1.5}
          />
          <text
            x={clampedPillCenter}
            y={PILL_TOP_Y + PILL_HEIGHT / 2 + 5}
            textAnchor="middle"
            fill={STAGE_ACCENT_LIME}
            fontSize={15}
            fontFamily="var(--ck-mono, monospace)"
            fontWeight={700}
            aria-label={t('climbing.stage.cursorAria', {
              grade: climbingResult.config.gradientPct.toFixed(1),
              speed: currentSpeed.toFixed(1),
              unit: unitLabel,
            })}
          >
            {cursorLabel}
          </text>
        </g>
      </g>

      <g
        data-layer="climbing-dots"
        onPointerMove={handleDotsPointerMove}
        onPointerDown={handleDotsPointerDown}
        onPointerUp={handleDotsPointerUp}
        onPointerCancel={handleDotsLeave}
        onMouseMove={handleDotsPointerMove}
        onMouseLeave={handleDotsLeave}
        onClick={handleDotsClick}
      >
        {geometry.curves.map((curve) => {
          if (!curve.dot.visible) return null
          const color = trackColorFor(result.config.drivetrainMode, curve.ringIndex)
          const isSelected = selectedGearId === curve.id
          const isHovered = hoveredGearId === curve.id
          const dimmed = curve.crossChain && dimCrossChain && !isSelected && !isHovered
          const radius = isSelected || isHovered ? 6.5 : 4.2
          return (
            <g
              key={`dot-${curve.id}`}
              data-part="climbing-gear-dot"
              data-gear-id={curve.id}
              data-zone={curve.dot.zone}
              className="cursor-pointer"
              onMouseEnter={(event) => handleHoverEnter(curve.id, event.currentTarget)}
              onMouseLeave={() => handleHoverLeave(curve.id)}
              onClick={(event) => handleCurveElementClick(event, curve.id)}
            >
              {isSelected || isHovered ? (
                <circle
                  cx={curve.dot.x}
                  cy={curve.dot.y}
                  r={radius + 4}
                  fill={STAGE_ACCENT_LIME}
                  fillOpacity={0.22}
                  stroke={STAGE_ACCENT_LIME}
                  strokeWidth={1.5}
                />
              ) : null}
              <circle
                cx={curve.dot.x}
                cy={curve.dot.y}
                r={radius}
                fill={dimmed ? STAGE_BACKGROUND : color}
                stroke={isSelected || isHovered ? STAGE_INK : STAGE_BACKGROUND}
                strokeWidth={1.5}
                opacity={dimmed ? 0.45 : 1}
              />
            </g>
          )
        })}
      </g>
    </g>
  )
}
