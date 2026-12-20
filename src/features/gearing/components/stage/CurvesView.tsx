import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { kmhToUnit, speedAtCadenceKmh } from '@/features/gearing/domain'
import type { GearingResult, TargetSpeedSolution } from '@/features/gearing/domain'
import { useGearingStore } from '@/features/gearing/store/useGearingStore'
import type { GearingStageDefsIds } from './GearingStageDefs'
import {
  BASELINE_TRACK_COLOR,
  PLOT_RECT,
  STAGE_ACCENT_LIME,
  STAGE_AXIS_TEXT,
  STAGE_BACKGROUND,
  STAGE_INK,
  STAGE_RAISED,
  compareCadenceColorFor,
  computeCurveGeometry,
  generateNiceTicks,
  trackColorFor,
} from './stageLayout'

export interface CurvesViewProps {
  result: GearingResult
  baseline?: GearingResult | null
  targetSpeedSolution?: TargetSpeedSolution | null
  ids: GearingStageDefsIds
}

function formatTick(value: number): string {
  const abs = Math.abs(value)
  const digits = abs >= 20 ? 0 : abs >= 5 ? 1 : 2
  return String(Number(value.toFixed(digits)))
}

export function CurvesView({
  result,
  baseline,
  targetSpeedSolution,
  ids,
}: CurvesViewProps) {
  const { t } = useTranslation('gearing')
  const selectedGearId = useGearingStore((state) => state.selectedGearId)
  const hoveredGearId = useGearingStore((state) => state.hoveredGearId)
  const setHoveredGearId = useGearingStore((state) => state.setHoveredGearId)
  const [focusedGearId, setFocusedGearId] = useState<string | null>(null)
  const unit = result.config.speedUnit
  const unitLabel = t(`cadence.units.${unit}`)

  const geometry = useMemo(
    () => computeCurveGeometry(result, baseline, unit, PLOT_RECT),
    [result, baseline, unit],
  )
  const plot = geometry.plotRect
  const zeroY = geometry.zeroY
  const yTicks = useMemo(
    () => generateNiceTicks(0, geometry.maxSpeed, 7, 'linear'),
    [geometry.maxSpeed],
  )
  const cadenceTicks = useMemo(() => {
    const ticks: number[] = []
    for (
      let cadence = geometry.cadenceMin;
      cadence <= geometry.cadenceMax;
      cadence += 10
    ) {
      ticks.push(cadence)
    }
    return ticks
  }, [geometry.cadenceMin, geometry.cadenceMax])

  const xForCadence = (cadence: number) => {
    const span = geometry.cadenceMax - geometry.cadenceMin
    const tValue = Math.min(1, Math.max(0, (cadence - geometry.cadenceMin) / span))
    return plot.x + tValue * plot.width
  }
  const yForSpeed = (speed: number) => {
    const ratio = Math.min(1, Math.max(0, speed / geometry.maxSpeed))
    return zeroY - ratio * plot.height
  }

  const targetBestId = targetSpeedSolution?.bestMatch?.reachable
    ? targetSpeedSolution.bestMatch.gear.id
    : null
  const dimCrossChain = result.config.dimCrossChain
  const gearById = useMemo(
    () => new Map(result.gears.map((gear) => [gear.id, gear])),
    [result.gears],
  )

  const handleHoverEnter = (gearId: string) => {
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
  const handleKeyDown = (event: ReactKeyboardEvent<SVGGElement>, gearId: string) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      handleActivate(gearId)
    } else if (event.key === 'Escape') {
      const store = useGearingStore.getState()
      if (store.selectedGearId === gearId) store.setSelectedGearId(null)
    }
  }

  const comfortWidth = Math.max(
    0,
    Math.abs(geometry.comfortBandX.x2 - geometry.comfortBandX.x1),
  )
  const comfortLeft = Math.min(geometry.comfortBandX.x1, geometry.comfortBandX.x2)

  const CADENCE_PILL_WIDTH = 88
  const CADENCE_PILL_LANE_STEP = 30
  const clampPillCenter = (rawX: number) =>
    Math.min(
      Math.max(rawX, plot.x + CADENCE_PILL_WIDTH / 2),
      plot.x + plot.width - CADENCE_PILL_WIDTH / 2,
    )
  const mainPillCenterX = clampPillCenter(geometry.cadenceMarkerX)
  const comparePillPlacements: Array<{
    cadenceRpm: number
    color: string
    rawX: number
    centerX: number
    lane: number
  }> = []
  {
    const occupied: Array<{ x: number; lane: number }> = [
      { x: mainPillCenterX, lane: 0 },
    ]
    result.compareCadences.forEach((scenario, resultIndex) => {
      const slotIndexRaw = result.config.compareCadencesRpm.indexOf(scenario.cadenceRpm)
      const slotIndex = slotIndexRaw >= 0 ? slotIndexRaw : resultIndex
      const rawX = xForCadence(scenario.cadenceRpm)
      const centerX = clampPillCenter(rawX)
      let lane = 0
      while (
        lane <= 2 &&
        occupied.some(
          (pill) =>
            pill.lane === lane &&
            Math.abs(pill.x - centerX) < CADENCE_PILL_WIDTH + 8,
        )
      ) {
        lane += 1
      }
      if (lane > 2) lane = 2
      occupied.push({ x: centerX, lane })
      comparePillPlacements.push({
        cadenceRpm: scenario.cadenceRpm,
        color: compareCadenceColorFor(slotIndex),
        rawX,
        centerX,
        lane,
      })
    })
  }

  return (
    <g data-layer="curves">
      <rect
        data-part="comfort-band"
        x={comfortLeft}
        y={plot.y}
        width={comfortWidth}
        height={plot.height}
        fill={STAGE_ACCENT_LIME}
        fillOpacity={0.06}
      />
      <line
        x1={comfortLeft}
        y1={plot.y}
        x2={comfortLeft}
        y2={zeroY}
        stroke={STAGE_ACCENT_LIME}
        strokeOpacity={0.2}
        strokeDasharray="4 4"
      />
      <line
        x1={comfortLeft + comfortWidth}
        y1={plot.y}
        x2={comfortLeft + comfortWidth}
        y2={zeroY}
        stroke={STAGE_ACCENT_LIME}
        strokeOpacity={0.2}
        strokeDasharray="4 4"
      />

      <g data-layer="curves-grid">
        <text
          x={plot.x}
          y={plot.y - 44}
          fill={STAGE_AXIS_TEXT}
          fontSize={16}
          fontFamily="var(--ck-mono, monospace)"
          fontWeight={600}
          letterSpacing="0.06em"
        >
          {t('stage.axis.speed', { unit: unitLabel })}
        </text>
        <text
          x={plot.x + plot.width}
          y={zeroY + 56}
          textAnchor="end"
          fill={STAGE_AXIS_TEXT}
          fontSize={16}
          fontFamily="var(--ck-mono, monospace)"
          fontWeight={600}
          letterSpacing="0.06em"
        >
          {t('stage.axis.cadence')}
        </text>

        {yTicks.map((tick) => {
          const y = yForSpeed(tick)
          return (
            <g key={tick} data-part="curves-y-tick">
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
                y={y + 5}
                textAnchor="end"
                fill={STAGE_AXIS_TEXT}
                fontSize={16}
                fontFamily="var(--ck-mono, monospace)"
                fontWeight={600}
              >
                {formatTick(tick)}
              </text>
            </g>
          )
        })}

        {cadenceTicks.map((cadence) => {
          const x = xForCadence(cadence)
          return (
            <g key={cadence} data-part="curves-x-tick">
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
                y={zeroY + 26}
                textAnchor="middle"
                fill={STAGE_AXIS_TEXT}
                fontSize={16}
                fontFamily="var(--ck-mono, monospace)"
                fontWeight={600}
              >
                {cadence}
              </text>
            </g>
          )
        })}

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

      {comparePillPlacements.length > 0 ? (
        <g data-layer="compare-cadence-lines" pointerEvents="none">
          {comparePillPlacements.map((placement) => (
            <line
              key={placement.cadenceRpm}
              data-part="compare-cadence-line"
              data-compare-cadence={placement.cadenceRpm}
              x1={placement.rawX}
              y1={plot.y}
              x2={placement.rawX}
              y2={zeroY}
              stroke={placement.color}
              strokeWidth={1.6}
              strokeDasharray="6 4"
              opacity={0.85}
            />
          ))}
        </g>
      ) : null}

      {geometry.baselineEnvelope ? (
        <g data-layer="baseline-envelope">
          <polygon
            data-part="baseline-envelope-polygon"
            points={geometry.baselineEnvelope.polygonPoints}
            fill={`url(#${ids.envelopeFill})`}
            stroke={BASELINE_TRACK_COLOR}
            strokeOpacity={0.25}
            strokeWidth={1.2}
            strokeDasharray="4 4"
          />
          <line
            data-part="baseline-min-ray"
            x1={geometry.baselineEnvelope.minRay.x1}
            y1={geometry.baselineEnvelope.minRay.y1}
            x2={geometry.baselineEnvelope.minRay.x2}
            y2={geometry.baselineEnvelope.minRay.y2}
            stroke={BASELINE_TRACK_COLOR}
            strokeWidth={1.4}
            strokeDasharray="6 5"
            opacity={0.65}
          />
          <line
            data-part="baseline-max-ray"
            x1={geometry.baselineEnvelope.maxRay.x1}
            y1={geometry.baselineEnvelope.maxRay.y1}
            x2={geometry.baselineEnvelope.maxRay.x2}
            y2={geometry.baselineEnvelope.maxRay.y2}
            stroke={BASELINE_TRACK_COLOR}
            strokeWidth={1.4}
            strokeDasharray="6 5"
            opacity={0.65}
          />
          <text
            x={plot.x + plot.width - 10}
            y={plot.y + 22}
            textAnchor="end"
            fill={STAGE_AXIS_TEXT}
            fontSize={14}
            fontFamily="var(--ck-mono, monospace)"
            fontWeight={700}
            letterSpacing="0.08em"
            opacity={0.9}
          >
            {t('stage.baselineBadge')}
          </text>
        </g>
      ) : null}

      <g data-layer="curve-rays">
        {geometry.rays.map((ray) => {
          const gear = gearById.get(ray.id)
          if (!gear) return null
          const color = trackColorFor(result.config.drivetrainMode, ray.ringIndex)
          const dimmed = ray.crossChain && dimCrossChain
          const isSelected = selectedGearId === ray.id
          const isHovered = hoveredGearId === ray.id
          const isFocused = focusedGearId === ray.id
          const isTarget = targetBestId === ray.id
          const isActive = isSelected || isHovered || isTarget

          return (
            <g
              key={ray.id}
              role="button"
              tabIndex={0}
              data-gear-id={ray.id}
              data-layer="curve-ray"
              data-selected={isSelected ? 'true' : undefined}
              data-hovered={isHovered ? 'true' : undefined}
              data-focused={isFocused ? 'true' : undefined}
              data-target-match={isTarget ? 'true' : undefined}
              data-cross-chain={ray.crossChain ? 'true' : 'false'}
              data-dimmed={dimmed ? 'true' : 'false'}
              aria-label={t('stage.gearAria', {
                ring: gear.ringTeeth,
                cog: gear.cogTeeth,
                ratio: gear.ratio.toFixed(2),
                speed: kmhToUnit(gear.speedKmh, unit).toFixed(1),
                unit: unitLabel,
              })}
              aria-pressed={isSelected}
              onMouseEnter={() => handleHoverEnter(ray.id)}
              onMouseLeave={() => handleHoverLeave(ray.id)}
              onFocus={() => setFocusedGearId(ray.id)}
              onBlur={() =>
                setFocusedGearId((current) => (current === ray.id ? null : current))
              }
              onClick={() => handleActivate(ray.id)}
              onKeyDown={(event) => handleKeyDown(event, ray.id)}
              className="cursor-pointer outline-none"
            >
              <line
                data-part="curve-ray-line"
                x1={ray.x1}
                y1={ray.y1}
                x2={ray.x2}
                y2={ray.y2}
                stroke={color}
                strokeOpacity={dimmed ? 0.24 : isActive ? 0.85 : 0.52}
                strokeWidth={isActive ? 2.6 : 1.6}
                strokeDasharray={dimmed ? '4 3' : undefined}
              />
              <line
                data-part="curve-hit-line"
                x1={ray.x1}
                y1={ray.y1}
                x2={ray.x2}
                y2={ray.y2}
                stroke="transparent"
                strokeWidth={12}
                pointerEvents="stroke"
              />
              {isActive ? (
                <>
                  <circle
                    cx={ray.dot.x}
                    cy={ray.dot.y}
                    r={20}
                    fill={`url(#${ids.nodeGlow})`}
                    pointerEvents="none"
                  />
                  <circle
                    data-part="curve-halo"
                    cx={ray.dot.x}
                    cy={ray.dot.y}
                    r={12}
                    fill="none"
                    stroke={STAGE_ACCENT_LIME}
                    strokeWidth={isSelected ? 2.6 : 2}
                    opacity={0.95}
                    pointerEvents="none"
                  />
                </>
              ) : null}
              {isFocused ? (
                <circle
                  data-part="curve-focus-ring"
                  cx={ray.dot.x}
                  cy={ray.dot.y}
                  r={14.5}
                  fill="none"
                  stroke={STAGE_INK}
                  strokeWidth={2}
                  strokeDasharray="3 2"
                  pointerEvents="none"
                />
              ) : null}
              <circle
                data-part="curve-dot"
                cx={ray.dot.x}
                cy={ray.dot.y}
                r={isActive ? 6.5 : 5}
                fill={color}
                fillOpacity={dimmed ? 0.42 : 1}
                stroke={STAGE_BACKGROUND}
                strokeWidth={1.6}
                pointerEvents="none"
              />
              {!dimmed
                ? result.compareCadences.map((scenario, resultIndex) => {
                    const slotIndexRaw =
                      result.config.compareCadencesRpm.indexOf(scenario.cadenceRpm)
                    const slotIndex = slotIndexRaw >= 0 ? slotIndexRaw : resultIndex
                    const speed = kmhToUnit(
                      speedAtCadenceKmh(gear.developmentM, scenario.cadenceRpm),
                      unit,
                    )
                    const emphasized = isActive || isFocused
                    return (
                      <circle
                        key={scenario.cadenceRpm}
                        data-part="curve-compare-dot"
                        data-compare-cadence={scenario.cadenceRpm}
                        cx={xForCadence(scenario.cadenceRpm)}
                        cy={yForSpeed(speed)}
                        r={emphasized ? 5.5 : 3.5}
                        fill={STAGE_BACKGROUND}
                        stroke={compareCadenceColorFor(slotIndex)}
                        strokeWidth={emphasized ? 2 : 1.3}
                        pointerEvents="none"
                      />
                    )
                  })
                : null}
            </g>
          )
        })}
      </g>

      <g data-layer="cadence-marker" pointerEvents="none">
        <line
          data-part="cadence-marker-line"
          x1={geometry.cadenceMarkerX}
          y1={plot.y}
          x2={geometry.cadenceMarkerX}
          y2={zeroY}
          stroke={STAGE_ACCENT_LIME}
          strokeWidth={1.6}
          opacity={0.68}
        />
        <rect
          data-part="cadence-marker-pill"
          data-lane={0}
          x={mainPillCenterX - CADENCE_PILL_WIDTH / 2}
          y={plot.y - 36}
          width={CADENCE_PILL_WIDTH}
          height={26}
          rx={13}
          fill={STAGE_RAISED}
          stroke={STAGE_ACCENT_LIME}
          strokeOpacity={0.5}
          strokeWidth={1}
        />
        <text
          data-part="cadence-marker-label"
          x={mainPillCenterX}
          y={plot.y - 18}
          textAnchor="middle"
          fill={STAGE_ACCENT_LIME}
          fontSize={15}
          fontFamily="var(--ck-mono, monospace)"
          fontWeight={700}
        >
          {result.config.cadenceRpm} rpm
        </text>
      </g>

      {comparePillPlacements.length > 0 ? (
        <g data-layer="compare-cadence-pills" pointerEvents="none">
          {comparePillPlacements.map((placement) => {
            const y = plot.y - 36 + placement.lane * CADENCE_PILL_LANE_STEP
            return (
              <g
                key={placement.cadenceRpm}
                data-part="compare-cadence-pill"
                data-compare-cadence={placement.cadenceRpm}
                data-lane={placement.lane}
              >
                <rect
                  x={placement.centerX - CADENCE_PILL_WIDTH / 2}
                  y={y}
                  width={CADENCE_PILL_WIDTH}
                  height={26}
                  rx={13}
                  fill={STAGE_RAISED}
                  stroke={placement.color}
                  strokeOpacity={0.85}
                  strokeWidth={1.2}
                />
                <text
                  x={placement.centerX}
                  y={y + 18}
                  textAnchor="middle"
                  fill={placement.color}
                  fontSize={14}
                  fontFamily="var(--ck-mono, monospace)"
                  fontWeight={700}
                >
                  {placement.cadenceRpm} rpm
                </text>
              </g>
            )
          })}
        </g>
      ) : null}
    </g>
  )
}
