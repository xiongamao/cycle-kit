import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { kmhToUnit, speedAtCadenceKmh } from '@/features/gearing/domain'
import type {
  GearingComparison,
  GearingResult,
  TargetSpeedSolution,
} from '@/features/gearing/domain'
import { useGearingStore } from '@/features/gearing/store/useGearingStore'
import type { GearingStageDefsIds } from './GearingStageDefs'
import {
  BASELINE_TRACK_COLOR,
  STAGE_ACCENT_LIME,
  STAGE_AXIS_TEXT,
  STAGE_BACKGROUND,
  STAGE_INK,
  STAGE_RAISED,
  compareCadenceColorFor,
  computeLabelRows,
  computeSpectrumLayout,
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
  const layout = computeSpectrumLayout(
    result.tracks.length,
    baseline?.tracks.length ?? 0,
  )
  const plotLeft = layout.plotLeft
  const plotTop = layout.plotTop
  const plotWidth = layout.plotWidth
  const railHeight = layout.rowHeight
  const baselineTop = layout.baselineTop
  const baselineBandHeight = layout.baselineBandHeight
  const gridBottom = layout.gridBottom
  const xForSpeed = (speed: number) =>
    projectSpeedX(
      speed,
      bounds.min,
      bounds.max,
      plotLeft,
      plotWidth,
      scaleMode,
    )

  const hasBaseline = Boolean(baseline)
  const targetBestId = targetSpeedSolution?.bestMatch?.reachable
    ? targetSpeedSolution.bestMatch.gear.id
    : null
  const dimCrossChain = result.config.dimCrossChain

  const trackLayouts = result.tracks.map((track, trackIndex) => {
    const color = trackColorFor(result.config.drivetrainMode, trackIndex)
    const railY = plotTop + railHeight * (trackIndex + 0.5)
    const points = track.gears.map((gear) => ({
      id: gear.id,
      x: xForSpeed(kmhToUnit(gear.speedKmh, unit)),
    }))
    const labelRows = computeLabelRows(points, 24)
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
        effectiveRow === 0 ? railY + 34 : effectiveRow === 1 ? railY - 22 : null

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
        hitRadius: 13,
      }
    })
    for (let index = 0; index < gears.length; index += 1) {
      let nearest = Number.POSITIVE_INFINITY
      for (let other = 0; other < gears.length; other += 1) {
        if (other === index) continue
        nearest = Math.min(nearest, Math.abs(gears[other].nodeX - gears[index].nodeX))
      }
      gears[index].hitRadius = Number.isFinite(nearest)
        ? Math.max(3.5, Math.min(13, nearest / 2 - 0.25))
        : 13
    }
    return { track, trackIndex, color, railY, gears }
  })

  const compareSpans = result.compareCadences.map((scenario, resultIndex) => {
    const slotIndexRaw = result.config.compareCadencesRpm.indexOf(scenario.cadenceRpm)
    const slotIndex = slotIndexRaw >= 0 ? slotIndexRaw : resultIndex
    const xMin = xForSpeed(kmhToUnit(scenario.minSpeedKmh, unit))
    const xMax = xForSpeed(kmhToUnit(scenario.maxSpeedKmh, unit))
    return {
      scenario,
      color: compareCadenceColorFor(slotIndex),
      xMin,
      width: Math.max(4, xMax - xMin),
    }
  })

  const activeGearId = hoveredGearId ?? focusedGearId ?? selectedGearId
  let activeGearMarker: {
    gear: (typeof result.gears)[number]
    nodeX: number
    railY: number
    color: string
  } | null = null
  for (const trackLayout of trackLayouts) {
    const found = trackLayout.gears.find(
      (entry) => entry.gear.id === activeGearId,
    )
    if (!found) continue
    activeGearMarker = {
      gear: found.gear,
      nodeX: found.nodeX,
      railY: trackLayout.railY,
      color: trackLayout.color,
    }
    break
  }

  const CALLOUT_PILL_WIDTH = 82
  const activeCompareMarkers = activeGearMarker
    ? (() => {
        const markerY = activeGearMarker.railY - 14
        const laneBoxes: Array<Array<{ left: number; right: number }>> = [[], []]
        return result.compareCadences.map((scenario, resultIndex) => {
          const slotIndexRaw = result.config.compareCadencesRpm.indexOf(scenario.cadenceRpm)
          const slotIndex = slotIndexRaw >= 0 ? slotIndexRaw : resultIndex
          const color = compareCadenceColorFor(slotIndex)
          const speed = kmhToUnit(
            speedAtCadenceKmh(activeGearMarker.gear.developmentM, scenario.cadenceRpm),
            unit,
          )
          const x = xForSpeed(speed)
          const centerX = Math.min(
            Math.max(x, plotLeft + CALLOUT_PILL_WIDTH / 2),
            plotLeft + plotWidth - CALLOUT_PILL_WIDTH / 2,
          )
          const left = centerX - CALLOUT_PILL_WIDTH / 2
          const right = centerX + CALLOUT_PILL_WIDTH / 2
          let lane = 0
          while (
            lane < laneBoxes.length &&
            laneBoxes[lane].some(
              (box) => left < box.right + 4 && right > box.left - 4,
            )
          ) {
            lane += 1
          }
          if (lane >= laneBoxes.length) lane = laneBoxes.length - 1
          laneBoxes[lane].push({ left, right })
          return {
            scenario,
            color,
            x,
            markerY,
            centerX,
            lane,
            calloutY: activeGearMarker.railY + (lane === 0 ? -44 : 54),
            label: t('stage.compareCallout', {
              cadence: scenario.cadenceRpm,
              speed: speed.toFixed(1),
            }),
          }
        })
      })()
    : []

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
          x={plotLeft - 96}
          y={baselineTop - 10}
          width={plotWidth + 106}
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
          x={plotLeft}
          y={plotTop - 44}
          fill={STAGE_AXIS_TEXT}
          fontSize={16}
          fontFamily="var(--ck-mono, monospace)"
          fontWeight={600}
          letterSpacing="0.06em"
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
                y1={plotTop}
                x2={x}
                y2={gridBottom}
                stroke="#2b3b34"
                strokeWidth={1}
                strokeDasharray="2 6"
                opacity={0.8}
              />
              <text
                x={x}
                y={plotTop - 16}
                textAnchor="middle"
                fill={STAGE_AXIS_TEXT}
                fontSize={16}
                fontFamily="var(--ck-mono, monospace)"
                fontWeight={700}
              >
                {formatTick(tick)}
              </text>
            </g>
          )
        })}
        <line
          x1={plotLeft}
          y1={plotTop}
          x2={plotLeft}
          y2={gridBottom}
          stroke="#31433b"
          strokeWidth={1}
        />
        <line
          x1={plotLeft + plotWidth}
          y1={plotTop}
          x2={plotLeft + plotWidth}
          y2={gridBottom}
          stroke="#31433b"
          strokeWidth={1}
        />
      </g>

      {compareSpans.length > 0 ? (
        <g data-layer="spectrum-compare-spans" pointerEvents="none">
          {compareSpans.map(({ scenario, color, xMin, width }) => (
            <rect
              key={scenario.cadenceRpm}
              data-part="compare-speed-span"
              data-compare-cadence={scenario.cadenceRpm}
              x={xMin}
              y={plotTop - 8}
              width={width}
              height={4}
              rx={2}
              fill={color}
              fillOpacity={0.62}
              pointerEvents="none"
            />
          ))}
        </g>
      ) : null}

      <g data-layer="spectrum-decor" pointerEvents="none">
        {trackLayouts.map(({ track, trackIndex, color, railY, gears }) => (
          <g
            key={track.ringIndex}
            data-layer="spectrum-track"
            data-ring-index={trackIndex}
          >
            <line
              x1={plotLeft}
              y1={railY}
              x2={plotLeft + plotWidth}
              y2={railY}
              stroke={color}
              strokeOpacity={0.22}
              strokeWidth={1}
              pointerEvents="none"
            />
            <g data-part="track-badge" pointerEvents="none">
              <rect
                x={plotLeft - 92}
                y={railY - 16}
                width={76}
                height={32}
                rx={16}
                fill={color}
                fillOpacity={0.18}
                stroke={color}
                strokeOpacity={0.55}
                pointerEvents="none"
              />
              <text
                x={plotLeft - 54}
                y={railY + 6}
                textAnchor="middle"
                fill={color}
                fontSize={16}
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
                y={railY - 10}
                width={barWidth}
                height={20}
                rx={10}
                fill={color}
                fillOpacity={dimmed ? 0.14 : 0.3}
                stroke={color}
                strokeOpacity={dimmed ? 0.24 : 0.5}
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
                  fillOpacity={dimmed ? 0.45 : 0.92}
                  fontSize={15}
                  fontFamily="var(--ck-mono, monospace)"
                  fontWeight={700}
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
                      r={20}
                      fill={`url(#${ids.nodeGlow})`}
                      pointerEvents="none"
                    />
                    <circle
                      data-part="gear-halo"
                      cx={nodeX}
                      cy={railY}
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
                    data-part="gear-focus-ring"
                    cx={nodeX}
                    cy={railY}
                    r={15}
                    fill="none"
                    stroke={STAGE_INK}
                    strokeWidth={2}
                    strokeDasharray="3 2"
                    pointerEvents="none"
                  />
                ) : null}
                <circle
                  data-part="gear-node"
                  cx={nodeX}
                  cy={railY}
                  r={isActive ? 7.5 : 6.2}
                  fill={color}
                  fillOpacity={dimmed ? 0.42 : 1}
                  stroke={STAGE_BACKGROUND}
                  strokeWidth={1.6}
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

      {activeGearMarker && activeCompareMarkers.length > 0 ? (
        <g data-layer="spectrum-compare-markers" pointerEvents="none">
          {activeCompareMarkers.map((marker) => (
            <g
              key={marker.scenario.cadenceRpm}
              data-part="compare-cadence-marker"
              data-compare-cadence={marker.scenario.cadenceRpm}
              data-gear-id={activeGearMarker.gear.id}
              data-lane={marker.lane}
            >
              <line
                data-part="compare-cadence-stem"
                x1={activeGearMarker.nodeX}
                y1={marker.markerY}
                x2={marker.x}
                y2={marker.markerY}
                stroke={marker.color}
                strokeWidth={1.2}
                strokeDasharray="3 3"
                opacity={0.72}
                pointerEvents="none"
              />
              <circle
                data-part="compare-cadence-node"
                cx={marker.x}
                cy={marker.markerY}
                r={4.2}
                fill={STAGE_BACKGROUND}
                stroke={marker.color}
                strokeWidth={1.6}
                pointerEvents="none"
              />
              <text
                data-part="compare-cadence-callout"
                x={marker.centerX}
                y={marker.calloutY}
                textAnchor="middle"
                fill={marker.color}
                fontSize={14}
                fontFamily="var(--ck-mono, monospace)"
                fontWeight={700}
                pointerEvents="none"
              >
                {marker.label}
              </text>
            </g>
          ))}
        </g>
      ) : null}

      {baseline ? (
        <g data-layer="baseline-spectrum">
          <text
            x={plotLeft - 88}
            y={baselineTop + 10}
            fill={STAGE_AXIS_TEXT}
            fontSize={14}
            fontFamily="var(--ck-mono, monospace)"
            fontWeight={700}
            letterSpacing="0.08em"
          >
            {t('stage.baselineBadge')}
          </text>
          {baseline.tracks.map((track, trackIndex) => {
            const rowStep = (baselineBandHeight - 32) / Math.max(1, baseline.tracks.length)
            const railY = baselineTop + 28 + rowStep * (trackIndex + 0.5)
            return (
              <g
                key={track.ringIndex}
                data-layer="baseline-track"
                data-ring-index={track.ringIndex}
              >
                <line
                  x1={plotLeft}
                  y1={railY}
                  x2={plotLeft + plotWidth}
                  y2={railY}
                  stroke={BASELINE_TRACK_COLOR}
                  strokeOpacity={0.32}
                  strokeWidth={1}
                  strokeDasharray="5 5"
                />
                <g data-part="baseline-badge">
                  <rect
                    x={plotLeft - 92}
                    y={railY - 12}
                    width={76}
                    height={24}
                    rx={12}
                    fill={BASELINE_TRACK_COLOR}
                    fillOpacity={0.14}
                    stroke={BASELINE_TRACK_COLOR}
                    strokeOpacity={0.42}
                    strokeDasharray="3 3"
                  />
                  <text
                    x={plotLeft - 54}
                    y={railY + 5}
                    textAnchor="middle"
                    fill={STAGE_AXIS_TEXT}
                    fontSize={14}
                    fontFamily="var(--ck-mono, monospace)"
                    fontWeight={700}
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
                        y={railY - 6}
                        width={Math.max(2, x2 - x1)}
                        height={12}
                        rx={6}
                        fill={BASELINE_TRACK_COLOR}
                        fillOpacity={0.16}
                        stroke={BASELINE_TRACK_COLOR}
                        strokeOpacity={0.44}
                        strokeWidth={0.9}
                        strokeDasharray="4 3"
                      />
                      <circle
                        cx={nodeX}
                        cy={railY}
                        r={4}
                        fill={STAGE_AXIS_TEXT}
                        fillOpacity={0.8}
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
