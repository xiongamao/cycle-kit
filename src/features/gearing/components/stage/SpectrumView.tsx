import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { kmhToUnit } from '@/features/gearing/domain'
import type {
  GearingComparison,
  GearingResult,
  TargetSpeedSolution,
} from '@/features/gearing/domain'
import { useGearingStore } from '@/features/gearing/store/useGearingStore'
import type { GearingStageDefsIds } from './GearingStageDefs'
import {
  BASELINE_TRACK_COLOR,
  PLOT_RECT,
  STAGE_ACCENT_LIME,
  STAGE_BACKGROUND,
  STAGE_INK,
  STAGE_MUTED,
  STAGE_RAISED,
  computeLabelRows,
  computeSpeedAxisBounds,
  generateNiceTicks,
  projectSpeedX,
  trackColorFor,
} from './stageLayout'
import type { ScaleMode } from './stageLayout'

export interface SpectrumViewProps {
  result: GearingResult
  baseline?: GearingResult | null
  comparison?: GearingComparison | null
  scaleMode: ScaleMode
  targetSpeedSolution?: TargetSpeedSolution | null
  ids: GearingStageDefsIds
}

function formatTick(value: number): string {
  const abs = Math.abs(value)
  const digits = abs >= 20 ? 0 : abs >= 5 ? 1 : 2
  return String(Number(value.toFixed(digits)))
}

export function SpectrumView({
  result,
  baseline,
  comparison,
  scaleMode,
  targetSpeedSolution,
  ids,
}: SpectrumViewProps) {
  const { t } = useTranslation('gearing')
  const selectedGearId = useGearingStore((state) => state.selectedGearId)
  const hoveredGearId = useGearingStore((state) => state.hoveredGearId)
  const setHoveredGearId = useGearingStore((state) => state.setHoveredGearId)
  const [focusedGearId, setFocusedGearId] = useState<string | null>(null)
  const unit = result.config.speedUnit
  const unitLabel = t(`cadence.units.${unit}`)

  const bounds = useMemo(
    () => computeSpeedAxisBounds(result, baseline, comparison, unit),
    [result, baseline, comparison, unit],
  )
  const ticks = useMemo(
    () => generateNiceTicks(bounds.min, bounds.max, 7, scaleMode),
    [bounds, scaleMode],
  )
  const xForSpeed = (speed: number) =>
    projectSpeedX(
      speed,
      bounds.min,
      bounds.max,
      PLOT_RECT.x,
      PLOT_RECT.width,
      scaleMode,
    )

  const hasBaseline = Boolean(baseline)
  const baselineBandHeight = baseline
    ? Math.max(78, baseline.tracks.length * 24 + 34)
    : 0
  const baselineGap = hasBaseline ? 16 : 0
  const mainHeight = Math.max(
    120,
    PLOT_RECT.height - (hasBaseline ? baselineBandHeight + baselineGap : 0),
  )
  const mainTop = PLOT_RECT.y
  const baselineTop = mainTop + mainHeight + baselineGap
  const railHeight = mainHeight / Math.max(1, result.tracks.length)
  const targetBestId = targetSpeedSolution?.bestMatch?.reachable
    ? targetSpeedSolution.bestMatch.gear.id
    : null
  const dimCrossChain = result.config.dimCrossChain

  const trackLayouts = result.tracks.map((track, trackIndex) => {
    const color = trackColorFor(result.config.drivetrainMode, trackIndex)
    const railY = mainTop + railHeight * (trackIndex + 0.5)
    const points = track.gears.map((gear) => ({
      id: gear.id,
      x: xForSpeed(kmhToUnit(gear.speedKmh, unit)),
    }))
    const labelRows = computeLabelRows(points, 16)
    const gears = track.gears.map((gear) => {
      const speedMinUnit = kmhToUnit(gear.speedMinKmh, unit)
      const speedMaxUnit = kmhToUnit(gear.speedMaxKmh, unit)
      const speedUnit = kmhToUnit(gear.speedKmh, unit)
      const x1 = xForSpeed(speedMinUnit)
      const x2 = xForSpeed(speedMaxUnit)
      const nodeX = xForSpeed(speedUnit)
      const barWidth = Math.max(2, x2 - x1)
      const dimmed = gear.crossChain && dimCrossChain
      const isSelected = selectedGearId === gear.id
      const isHovered = hoveredGearId === gear.id
      const isFocused = focusedGearId === gear.id
      const isTarget = targetBestId === gear.id
      const isActive = isSelected || isHovered || isTarget
      const rawLabelRow = labelRows.get(gear.id)
      const labelRow = rawLabelRow === undefined ? null : rawLabelRow
      const showLabel =
        labelRow !== null || isSelected || isHovered || isFocused || isTarget
      const effectiveRow = labelRow ?? (showLabel ? 0 : null)
      const labelY =
        effectiveRow === 0 ? railY + 25 : effectiveRow === 1 ? railY - 18 : null

      return {
        gear,
        speedUnit,
        x1,
        barWidth,
        nodeX,
        dimmed,
        isSelected,
        isHovered,
        isFocused,
        isTarget,
        isActive,
        labelY,
        hitRadius: 11,
      }
    })
    for (let index = 0; index < gears.length; index += 1) {
      let nearest = Number.POSITIVE_INFINITY
      for (let other = 0; other < gears.length; other += 1) {
        if (other === index) continue
        nearest = Math.min(nearest, Math.abs(gears[other].nodeX - gears[index].nodeX))
      }
      gears[index].hitRadius = Number.isFinite(nearest)
        ? Math.max(3, Math.min(11, nearest / 2 - 0.25))
        : 11
    }
    return { track, trackIndex, color, railY, gears }
  })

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

  return (
    <g data-layer="spectrum">
      {hasBaseline ? (
        <rect
          x={PLOT_RECT.x - 78}
          y={baselineTop - 10}
          width={PLOT_RECT.width + 88}
          height={baselineBandHeight + 10}
          rx={12}
          fill={STAGE_RAISED}
          fillOpacity={0.55}
          stroke={BASELINE_TRACK_COLOR}
          strokeOpacity={0.18}
        />
      ) : null}

      <g data-layer="spectrum-grid">
        <text
          x={PLOT_RECT.x}
          y={PLOT_RECT.y - 34}
          fill={STAGE_MUTED}
          fontSize={11}
          fontFamily="var(--ck-mono, monospace)"
          fontWeight={600}
          letterSpacing="0.08em"
        >
          {t('stage.axis.speed', { unit: unitLabel })}
        </text>
        {ticks.map((tick) => {
          const x = xForSpeed(tick)
          return (
            <g key={tick} data-part="spectrum-tick">
              <line
                data-part="spectrum-gridline"
                x1={x}
                y1={PLOT_RECT.y}
                x2={x}
                y2={PLOT_RECT.y + PLOT_RECT.height}
                stroke="#2b3b34"
                strokeWidth={1}
                strokeDasharray="2 6"
                opacity={0.8}
              />
              <text
                x={x}
                y={PLOT_RECT.y - 12}
                textAnchor="middle"
                fill={STAGE_MUTED}
                fontSize={11}
                fontFamily="var(--ck-mono, monospace)"
                fontWeight={600}
              >
                {formatTick(tick)}
              </text>
            </g>
          )
        })}
        <line
          x1={PLOT_RECT.x}
          y1={PLOT_RECT.y}
          x2={PLOT_RECT.x}
          y2={PLOT_RECT.y + PLOT_RECT.height}
          stroke="#31433b"
          strokeWidth={1}
        />
        <line
          x1={PLOT_RECT.x + PLOT_RECT.width}
          y1={PLOT_RECT.y}
          x2={PLOT_RECT.x + PLOT_RECT.width}
          y2={PLOT_RECT.y + PLOT_RECT.height}
          stroke="#31433b"
          strokeWidth={1}
        />
      </g>

      <g data-layer="spectrum-decor" pointerEvents="none">
        {trackLayouts.map(({ track, trackIndex, color, railY, gears }) => (
          <g
            key={track.ringIndex}
            data-layer="spectrum-track"
            data-ring-index={trackIndex}
          >
            <line
              x1={PLOT_RECT.x}
              y1={railY}
              x2={PLOT_RECT.x + PLOT_RECT.width}
              y2={railY}
              stroke={color}
              strokeOpacity={0.22}
              strokeWidth={1}
              pointerEvents="none"
            />
            <g data-part="track-badge" pointerEvents="none">
              <rect
                x={PLOT_RECT.x - 76}
                y={railY - 11}
                width={62}
                height={22}
                rx={11}
                fill={color}
                fillOpacity={0.16}
                stroke={color}
                strokeOpacity={0.45}
                pointerEvents="none"
              />
              <text
                x={PLOT_RECT.x - 45}
                y={railY + 4}
                textAnchor="middle"
                fill={color}
                fontSize={11}
                fontFamily="var(--ck-mono, monospace)"
                fontWeight={700}
                pointerEvents="none"
              >
                {track.ringTeeth}T
              </text>
            </g>

            {gears.map(({ gear, x1, barWidth, dimmed }) => (
              <rect
                key={`bar-${gear.id}`}
                data-part="gear-range"
                data-range-id={gear.id}
                x={x1}
                y={railY - 8}
                width={barWidth}
                height={16}
                rx={8}
                fill={color}
                fillOpacity={dimmed ? 0.13 : 0.28}
                stroke={color}
                strokeOpacity={dimmed ? 0.2 : 0.45}
                strokeDasharray={dimmed ? '3 3' : undefined}
                pointerEvents="none"
              />
            ))}

            {gears.map(({ gear, nodeX, labelY, dimmed }) =>
              labelY !== null ? (
                <text
                  key={`label-${gear.id}`}
                  data-part="gear-label"
                  data-label-id={gear.id}
                  x={nodeX}
                  y={labelY}
                  textAnchor="middle"
                  fill={STAGE_INK}
                  fillOpacity={dimmed ? 0.35 : 0.78}
                  fontSize={11}
                  fontFamily="var(--ck-mono, monospace)"
                  fontWeight={600}
                  pointerEvents="none"
                >
                  {gear.cogTeeth}
                </text>
              ) : null,
            )}
          </g>
        ))}
      </g>

      <g data-layer="spectrum-nodes">
        {trackLayouts.map(({ color, railY, gears }) =>
          gears.map(
            ({
              gear,
              speedUnit,
              nodeX,
              dimmed,
              isSelected,
              isHovered,
              isFocused,
              isTarget,
              isActive,
              hitRadius,
            }) => (
              <g
                key={gear.id}
                role="button"
                tabIndex={0}
                data-gear-id={gear.id}
                data-layer="spectrum-gear"
                data-selected={isSelected ? 'true' : undefined}
                data-hovered={isHovered ? 'true' : undefined}
                data-focused={isFocused ? 'true' : undefined}
                data-target-match={isTarget ? 'true' : undefined}
                data-cross-chain={gear.crossChain ? 'true' : 'false'}
                data-dimmed={dimmed ? 'true' : 'false'}
                aria-label={t('stage.gearAria', {
                  ring: gear.ringTeeth,
                  cog: gear.cogTeeth,
                  ratio: gear.ratio.toFixed(2),
                  speed: speedUnit.toFixed(1),
                  unit: unitLabel,
                })}
                aria-pressed={isSelected}
                onMouseEnter={() => handleHoverEnter(gear.id)}
                onMouseLeave={() => handleHoverLeave(gear.id)}
                onFocus={() => setFocusedGearId(gear.id)}
                onBlur={() =>
                  setFocusedGearId((current) => (current === gear.id ? null : current))
                }
                onClick={() => handleActivate(gear.id)}
                onKeyDown={(event) => handleKeyDown(event, gear.id)}
                className="cursor-pointer outline-none"
              >
                {isActive ? (
                  <>
                    <circle
                      data-part="gear-halo-glow"
                      cx={nodeX}
                      cy={railY}
                      r={17}
                      fill={`url(#${ids.nodeGlow})`}
                      pointerEvents="none"
                    />
                    <circle
                      data-part="gear-halo"
                      cx={nodeX}
                      cy={railY}
                      r={10}
                      fill="none"
                      stroke={STAGE_ACCENT_LIME}
                      strokeWidth={isSelected ? 2.4 : 1.8}
                      opacity={0.95}
                      pointerEvents="none"
                    />
                  </>
                ) : null}
                {isFocused ? (
                  <circle
                    data-part="gear-focus-ring"
                    cx={nodeX}
                    cy={railY}
                    r={13}
                    fill="none"
                    stroke={STAGE_INK}
                    strokeWidth={1.8}
                    strokeDasharray="3 2"
                    pointerEvents="none"
                  />
                ) : null}
                <circle
                  data-part="gear-node"
                  cx={nodeX}
                  cy={railY}
                  r={isActive ? 6 : 5}
                  fill={color}
                  fillOpacity={dimmed ? 0.38 : 1}
                  stroke={STAGE_BACKGROUND}
                  strokeWidth={1.5}
                  pointerEvents="none"
                />
                <circle
                  data-part="gear-hit"
                  cx={nodeX}
                  cy={railY}
                  r={hitRadius}
                  fill="transparent"
                  stroke="transparent"
                  pointerEvents="all"
                />
              </g>
            ),
          ),
        )}
      </g>

      {baseline ? (
        <g data-layer="baseline-spectrum">
          <text
            x={PLOT_RECT.x - 70}
            y={baselineTop + 6}
            fill={BASELINE_TRACK_COLOR}
            fontSize={11}
            fontFamily="var(--ck-mono, monospace)"
            fontWeight={600}
            letterSpacing="0.1em"
          >
            {t('stage.baselineBadge')}
          </text>
          {baseline.tracks.map((track, trackIndex) => {
            const rowStep = (baselineBandHeight - 28) / Math.max(1, baseline.tracks.length)
            const railY = baselineTop + 24 + rowStep * (trackIndex + 0.5)
            return (
              <g
                key={track.ringIndex}
                data-layer="baseline-track"
                data-ring-index={track.ringIndex}
              >
                <line
                  x1={PLOT_RECT.x}
                  y1={railY}
                  x2={PLOT_RECT.x + PLOT_RECT.width}
                  y2={railY}
                  stroke={BASELINE_TRACK_COLOR}
                  strokeOpacity={0.28}
                  strokeWidth={1}
                  strokeDasharray="5 5"
                />
                <g data-part="baseline-badge">
                  <rect
                    x={PLOT_RECT.x - 76}
                    y={railY - 9}
                    width={62}
                    height={18}
                    rx={9}
                    fill={BASELINE_TRACK_COLOR}
                    fillOpacity={0.1}
                    stroke={BASELINE_TRACK_COLOR}
                    strokeOpacity={0.35}
                    strokeDasharray="3 3"
                  />
                  <text
                    x={PLOT_RECT.x - 45}
                    y={railY + 4}
                    textAnchor="middle"
                    fill={BASELINE_TRACK_COLOR}
                    fontSize={11}
                    fontFamily="var(--ck-mono, monospace)"
                    fontWeight={600}
                  >
                    B {track.ringTeeth}T
                  </text>
                </g>
                {track.gears.map((gear) => {
                  const x1 = xForSpeed(kmhToUnit(gear.speedMinKmh, unit))
                  const x2 = xForSpeed(kmhToUnit(gear.speedMaxKmh, unit))
                  const nodeX = xForSpeed(kmhToUnit(gear.speedKmh, unit))
                  return (
                    <g key={gear.id} data-baseline-gear={gear.id}>
                      <rect
                        x={x1}
                        y={railY - 5}
                        width={Math.max(2, x2 - x1)}
                        height={10}
                        rx={5}
                        fill={BASELINE_TRACK_COLOR}
                        fillOpacity={0.13}
                        stroke={BASELINE_TRACK_COLOR}
                        strokeOpacity={0.38}
                        strokeWidth={0.8}
                        strokeDasharray="4 3"
                      />
                      <circle
                        cx={nodeX}
                        cy={railY}
                        r={3.2}
                        fill={BASELINE_TRACK_COLOR}
                        fillOpacity={0.7}
                      />
                    </g>
                  )
                })}
              </g>
            )
          })}
        </g>
      ) : null}
    </g>
  )
}
