import { useId, useMemo } from 'react'
import type { RefObject } from 'react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  calculateClimbing,
  compareClimbingRelative,
  getClimbingZoneThresholds,
  kmhToUnit,
  matchFitnessPresetId,
  solveSteadySpeedKmh,
  speedAtCadenceKmh,
} from '@/features/gearing/domain'
import type {
  ClimbingRelativeComparison,
  ClimbingResult,
  GearingComparison,
  GearingResult,
  TargetSpeedSolution,
} from '@/features/gearing/domain'
import { useGearingStore } from '@/features/gearing/store/useGearingStore'
import type { GearingStageView } from '@/features/gearing/store/useGearingStore'
import { cn } from '@/lib/cn'
import { ClimbingView } from './stage/ClimbingView'
import { CurvesView } from './stage/CurvesView'
import { GearingStageDefs, gearingStageDefsIds } from './stage/GearingStageDefs'
import { SpectrumView } from './stage/SpectrumView'
import {
  CLIMBING_STAGE_HEIGHT,
  CLIMBING_ZONE_COLORS,
  CURVES_STAGE_HEIGHT,
  STAGE_BACKGROUND,
  STAGE_WIDTH,
  compareCadenceColorFor,
  computeSpectrumHeight,
  formatClimbingCadence,
  formatCompactWheel,
  formatRequiredRatio,
  trackColorFor,
} from './stage/stageLayout'
import type { ScaleMode } from './stage/stageLayout'

export interface GearingStageProps {
  result: GearingResult
  baseline?: GearingResult | null
  comparison?: GearingComparison | null
  climbingResult?: ClimbingResult
  baselineClimbingResult?: ClimbingResult | null
  climbingRelative?: ClimbingRelativeComparison | null
  variant?: 'quick' | 'detail'
  svgRef?: RefObject<SVGSVGElement | null>
  targetSpeedSolution?: TargetSpeedSolution | null
}

function formatCadenceValue(value: number): string {
  if (!Number.isFinite(value)) return '0'
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(1)))
}

type InspectorSpeedRole = 'target' | 'compare'

type InspectorSpeedEntry = {
  key: string
  role: InspectorSpeedRole
  slotIndex: number | null
  cadenceRpm: number
  color: string
  valueText: string
}

type InspectorMetric = {
  stat: string
  label: string
  value: string
  accent: InspectorAccent
  ariaLabel?: string
}

function toggleClass(active: boolean): string {
  return cn(
    'inline-flex h-8 items-center justify-center rounded-lg px-3 font-mono text-xs font-semibold leading-none transition-colors duration-150',
    active
      ? 'bg-stage-raised text-stage-ink shadow-[0_2px_8px_-4px_rgba(0,0,0,0.8)]'
      : 'text-stage-muted hover:text-stage-ink',
  )
}

const INSPECTOR_ACCENTS = {
  cobalt: { label: '#7bb8ff', dot: '#7bb8ff', value: '#edf4f0' },
  neutral: { label: '#c5d7ce', dot: '#c5d7ce', value: '#edf4f0' },
  lime: { label: '#b6d87b', dot: '#b6d87b', value: '#edf4f0' },
  warm: { label: '#f09d72', dot: '#f09d72', value: '#edf4f0' },
} as const
type InspectorAccent = keyof typeof INSPECTOR_ACCENTS

function InspectorMetricCell({ metric }: { metric: InspectorMetric }) {
  const palette = INSPECTOR_ACCENTS[metric.accent]
  return (
    <div
      data-stat={metric.stat}
      data-accent={metric.accent}
      className="flex min-w-0 flex-col gap-0.5 rounded-lg border border-stage-muted/15 bg-stage-raised/55 px-2.5 py-1.5"
    >
      <dt
        className="flex min-w-0 items-center gap-1.5 font-mono text-[11px] font-medium leading-4"
        style={{ color: palette.label }}
      >
        <span
          data-part="inspector-stat-dot"
          className="size-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: palette.dot }}
          aria-hidden="true"
        />
        <span className="min-w-0 truncate">{metric.label}</span>
      </dt>
      <dd
        aria-label={metric.ariaLabel}
        className="min-w-0 truncate tabular-nums font-mono text-[13px] font-semibold leading-5 text-stage-ink"
        style={{ color: palette.value }}
      >
        {metric.value}
      </dd>
    </div>
  )
}

export function GearingStage({
  result,
  baseline,
  comparison,
  climbingResult,
  baselineClimbingResult,
  climbingRelative,
  variant = 'detail',
  svgRef,
  targetSpeedSolution,
}: GearingStageProps) {
  const { t } = useTranslation('gearing')
  const idPrefix = `gearing-stage-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const ids = useMemo(() => gearingStageDefsIds(idPrefix), [idPrefix])
  const titleId = `${idPrefix}-title`

  const stageView = useGearingStore((state) => state.stageView)
  const setStageView = useGearingStore((state) => state.setStageView)
  const [scaleMode, setScaleMode] = useState<ScaleMode>('linear')
  const selectedGearId = useGearingStore((state) => state.selectedGearId)
  const hoveredGearId = useGearingStore((state) => state.hoveredGearId)

  const config = result.config
  const unit = config.speedUnit
  const unitLabel = t(`cadence.units.${unit}`)
  const ringsText = config.chainrings.join('/')
  const cogsText = `${config.cogs[0]}-${config.cogs[config.cogs.length - 1]}`
  const speedsText = t('cassette.speedsShort', { count: config.cogs.length })
  const wheelText = formatCompactWheel(config.wheel)
  const setupSummary = t('stage.topbar.summary', {
    mode: config.drivetrainMode,
    rings: ringsText,
    cogs: cogsText,
    speeds: speedsText,
    wheel: wheelText,
  })

  const activeView: GearingStageView =
    variant === 'quick' && stageView === 'curves' ? 'spectrum' : stageView
  const resolvedClimbing = useMemo(
    () => climbingResult ?? calculateClimbing(result),
    [climbingResult, result],
  )
  const resolvedBaselineClimbing = useMemo(() => {
    if (baselineClimbingResult !== undefined) return baselineClimbingResult
    if (!baseline) return null
    return calculateClimbing(baseline, result.config.climbing)
  }, [baselineClimbingResult, baseline, result.config.climbing])
  const resolvedClimbingRelative = useMemo(() => {
    if (climbingRelative !== undefined) return climbingRelative
    if (!baseline) return null
    return compareClimbingRelative(result, baseline, resolvedClimbing.config.gradientPct)
  }, [climbingRelative, baseline, result, resolvedClimbing.config.gradientPct])
  const activeStageHeight =
    activeView === 'curves'
      ? CURVES_STAGE_HEIGHT
      : activeView === 'climbing'
        ? CLIMBING_STAGE_HEIGHT
        : computeSpectrumHeight(result.tracks.length, baseline?.tracks.length ?? 0)
  const hoveredGear = hoveredGearId
    ? result.gears.find((gear) => gear.id === hoveredGearId) ?? null
    : null
  const selectedGear = selectedGearId
    ? result.gears.find((gear) => gear.id === selectedGearId) ?? null
    : null
  const showingHovered =
    hoveredGear !== null &&
    (selectedGear === null || hoveredGear.id !== selectedGear.id)
  const inspectorMode: 'summary' | 'hovered' | 'locked' = showingHovered
    ? 'hovered'
    : selectedGear
      ? 'locked'
      : 'summary'
  const displayedGear = showingHovered ? hoveredGear : selectedGear
  const hasAnyCrossChain = useMemo(
    () => result.gears.some((gear) => gear.crossChain),
    [result.gears],
  )
  const modeLabel = t(`stage.inspector.modes.${inspectorMode}`)
  const summary = result.summary
  const displayedGearColor = displayedGear
    ? trackColorFor(config.drivetrainMode, displayedGear.ringIndex)
    : '#c5d7ce'
  const displayedBandMin = displayedGear
    ? kmhToUnit(displayedGear.speedMinKmh, unit)
    : 0
  const displayedBandMax = displayedGear
    ? kmhToUnit(displayedGear.speedMaxKmh, unit)
    : 0
  const summaryBandMin = kmhToUnit(summary.easiestGear.speedMinKmh, unit)
  const summaryBandMax = kmhToUnit(summary.hardestGear.speedMaxKmh, unit)
  const harderPct = displayedGear ? displayedGear.stepPctToNextHarder : null
  const easierPct = displayedGear ? displayedGear.stepPctToNextEasier : null
  const stepHarderDisplay =
    harderPct !== null ? `+${harderPct.toFixed(1)}%` : '—'
  const stepEasierDisplay =
    easierPct !== null ? `-${easierPct.toFixed(1)}%` : '—'
  const activeStepDisplay = `${stepHarderDisplay} · ${stepEasierDisplay}`
  const activeStepAriaLabel = [
    harderPct !== null
      ? t('stage.inspector.stepHarder', { value: harderPct.toFixed(1) })
      : '—',
    easierPct !== null
      ? t('stage.inspector.stepEasier', { value: easierPct.toFixed(1) })
      : '—',
  ].join(' · ')

  const speedEntries: InspectorSpeedEntry[] = [
    ...result.compareCadences.map((scenario, resultIndex) => {
      const slotIndexRaw = config.compareCadencesRpm.indexOf(scenario.cadenceRpm)
      const slotIndex = slotIndexRaw >= 0 ? slotIndexRaw : resultIndex
      const minSpeed = kmhToUnit(scenario.minSpeedKmh, unit)
      const maxSpeed = kmhToUnit(scenario.maxSpeedKmh, unit)
      const activeSpeed = displayedGear
        ? kmhToUnit(
            speedAtCadenceKmh(displayedGear.developmentM, scenario.cadenceRpm),
            unit,
          )
        : null
      return {
        key: `compare-${scenario.cadenceRpm}-${slotIndex}`,
        role: 'compare' as const,
        slotIndex,
        cadenceRpm: scenario.cadenceRpm,
        color: compareCadenceColorFor(slotIndex),
        valueText:
          activeSpeed !== null
            ? activeSpeed.toFixed(1)
            : `${minSpeed.toFixed(1)}–${maxSpeed.toFixed(1)}`,
      }
    }),
    {
      key: 'target',
      role: 'target' as const,
      slotIndex: null,
      cadenceRpm: config.cadenceRpm,
      color: '#c9f56a',
      valueText: displayedGear
        ? kmhToUnit(displayedGear.speedKmh, unit).toFixed(1)
        : `${kmhToUnit(summary.easiestGear.speedKmh, unit).toFixed(1)}–${kmhToUnit(
            summary.hardestGear.speedKmh,
            unit,
          ).toFixed(1)}`,
    },
  ].sort((a, b) => a.cadenceRpm - b.cadenceRpm)
  const speedGridColsClass =
    speedEntries.length === 1
      ? 'grid-cols-1'
      : speedEntries.length === 2
        ? 'grid-cols-2'
        : 'grid-cols-1 @min-[30rem]:grid-cols-3'

  const metrics: InspectorMetric[] = [
    {
      stat: 'ratio',
      accent: 'cobalt',
      label: t('stage.inspector.ratio'),
      value: displayedGear
        ? displayedGear.ratio.toFixed(2)
        : `${summary.minRatio.toFixed(2)}–${summary.maxRatio.toFixed(2)}`,
    },
    {
      stat: 'development',
      accent: 'neutral',
      label: t('stage.inspector.development'),
      value: displayedGear
        ? `${displayedGear.developmentM.toFixed(2)} m`
        : `${summary.minDevelopmentM.toFixed(2)}–${summary.maxDevelopmentM.toFixed(
            2,
          )} m`,
    },
    {
      stat: 'gearInches',
      accent: 'neutral',
      label: t('stage.inspector.gearInches'),
      value: displayedGear
        ? `${displayedGear.gearInches.toFixed(1)}"`
        : `${summary.minGearInches.toFixed(1)}–${summary.maxGearInches.toFixed(1)}"`,
    },
    {
      stat: 'equivalentRatio',
      accent: 'cobalt',
      label: t('stage.inspector.equivalentRatio'),
      value: displayedGear
        ? displayedGear.equivalentRatio.toFixed(2)
        : `${summary.minEquivalentRatio.toFixed(2)}–${summary.maxEquivalentRatio.toFixed(
            2,
          )}`,
    },
    {
      stat: 'band',
      accent: 'lime',
      label: t('stage.inspector.band'),
      value: displayedGear
        ? `${displayedBandMin.toFixed(1)}–${displayedBandMax.toFixed(1)} ${unitLabel}`
        : `${summaryBandMin.toFixed(1)}–${summaryBandMax.toFixed(
            1,
          )} ${unitLabel}`,
    },
    {
      stat: 'step',
      accent: 'warm',
      label: t('stage.inspector.step'),
      value: displayedGear
        ? activeStepDisplay
        : t('stage.inspector.stepSummary', {
            max: summary.maxAdjacentStepPct.toFixed(1),
            avg: summary.avgAdjacentStepPct.toFixed(1),
          }),
      ariaLabel: displayedGear ? activeStepAriaLabel : undefined,
    },
  ]
  const scopePillText = displayedGear
    ? `${displayedGear.ringTeeth}×${displayedGear.cogTeeth}T`
    : `${config.drivetrainMode}·${config.cogs.length}s`

  const isClimbingView = activeView === 'climbing'
  const activeClimbEval =
    (displayedGear && resolvedClimbing.byGearId[displayedGear.id]) ||
    resolvedClimbing.easiestGear
  const activeClimbZoneColor = CLIMBING_ZONE_COLORS[activeClimbEval.zone]
  const climbRec = resolvedClimbing.recommendation
  const climbThresholds = getClimbingZoneThresholds(
    resolvedClimbing.config.targetCadenceRpm,
  )
  const climbMinRing = Math.min(...config.chainrings)
  const climbRequiredRatioText = formatRequiredRatio(
    climbRec.requiredRatio,
    resolvedClimbing.easiestGear.gear.ratio,
    climbRec.isComfortable,
    { minRing: climbMinRing },
  )
  const climbRequiredEquivRatioText =
    Math.abs(result.wheel.circumferenceMm - result.referenceWheel.circumferenceMm) <= 1e-6
      ? climbRequiredRatioText
      : formatRequiredRatio(
          climbRec.requiredEquivalentRatio,
          resolvedClimbing.easiestGear.gear.equivalentRatio,
          climbRec.isComfortable,
        )
  const climbGradeText = Number.isInteger(resolvedClimbing.config.gradientPct)
    ? String(resolvedClimbing.config.gradientPct)
    : resolvedClimbing.config.gradientPct.toFixed(1)
  const climbSpeedValue = kmhToUnit(resolvedClimbing.speedKmh, unit)
  const matchedClimbPreset = matchFitnessPresetId(resolvedClimbing.config)
  const climbRefSpeed8 = kmhToUnit(
    solveSteadySpeedKmh(
      resolvedClimbing.effectivePowerW,
      8,
      resolvedClimbing.totalMassKg,
      resolvedClimbing.crr,
    ),
    unit,
  ).toFixed(1)
  const climbEffortText =
    resolvedClimbing.config.effortMode === 'watts'
      ? t('climbing.fitness.wattsSummary', {
          watts: Math.round(resolvedClimbing.effectivePowerW),
        })
      : resolvedClimbing.config.effortMode === 'flatSpeed'
        ? t('climbing.fitness.pillSummary', {
            speed: Math.round(kmhToUnit(resolvedClimbing.config.flatCruiseKmh, unit)),
            unit: unitLabel,
          })
        : matchedClimbPreset
          ? t('climbing.fitness.presetSummary', {
              name: t(`climbing.fitness.presets.${matchedClimbPreset}.name`),
              speed: climbRefSpeed8,
              unit: unitLabel,
            })
          : t('climbing.fitness.wPerKgSummary', {
              value: resolvedClimbing.config.riderWPerKg.toFixed(1),
            })
  const activeGapPct =
    climbRec.requiredDevelopmentM > 0
      ? (activeClimbEval.gear.developmentM / climbRec.requiredDevelopmentM - 1) * 100
      : 0
  const activeIsComfortable =
    activeClimbEval.requiredCadenceRpm >= resolvedClimbing.config.targetCadenceRpm - 1e-6
  const climbGapText =
    Math.abs(activeGapPct) < 0.1
      ? t('climbing.inspector.gapExact')
      : activeGapPct < 0
        ? t('climbing.inspector.gapSpare', { value: Math.abs(activeGapPct).toFixed(1) })
        : t('climbing.inspector.gapHeavy', { value: activeGapPct.toFixed(1) })
  const climbSpeedPills = [
    {
      key: 'climb-speed',
      accent: '#c9f56a',
      label: t('climbing.inspector.speed'),
      value: `${climbGradeText}% · ${climbSpeedValue.toFixed(1)} ${unitLabel}`,
    },
    {
      key: 'climb-cadence',
      accent: activeClimbZoneColor,
      label: displayedGear
        ? t('climbing.inspector.cadence')
        : t('climbing.inspector.easiestCadence'),
      value: `${activeClimbEval.gear.ringTeeth}×${activeClimbEval.gear.cogTeeth}T · ${formatClimbingCadence(activeClimbEval.requiredCadenceRpm, climbThresholds)} rpm`,
    },
    {
      key: 'climb-target-ratio',
      accent: '#7bb8ff',
      label: t('climbing.inspector.recommendedRatio'),
      value: climbRec.exceedsCassetteBounds
        ? t('climbing.inspector.recommendedRatioOver', {
            ratio: climbRequiredRatioText,
          })
        : t('climbing.inspector.recommendedRatioShort', {
            ratio: climbRequiredRatioText,
            cog: climbRec.minCogForSmallestRing,
          }),
    },
  ]
  const climbMetrics: InspectorMetric[] = [
    {
      stat: 'maxEasyGrade',
      accent: 'lime',
      label: t('climbing.inspector.maxEasyGrade'),
      value: `${activeClimbEval.maxComfortableGradientPct.toFixed(1)}%`,
    },
    {
      stat: 'maxStandingGrade',
      accent: 'warm',
      label: t('climbing.inspector.maxStandingGrade'),
      value: `${activeClimbEval.maxStandingGradientPct.toFixed(1)}%`,
    },
    {
      stat: 'ratioGap',
      accent: activeIsComfortable ? 'lime' : 'warm',
      label: t('climbing.inspector.ratioGap'),
      value: climbGapText,
    },
    {
      stat: 'vam',
      accent: 'neutral',
      label: t('climbing.inspector.vam'),
      value: `${Math.round(resolvedClimbing.vamMh)} m/h`,
    },
    {
      stat: 'equivalentRatio',
      accent: 'cobalt',
      label: displayedGear
        ? t('climbing.inspector.equivActual')
        : t('climbing.inspector.equivTarget'),
      value: displayedGear
        ? displayedGear.equivalentRatio.toFixed(2)
        : `≤ ${climbRequiredEquivRatioText}`,
    },
    !displayedGear && resolvedClimbingRelative
      ? {
          stat: 'vsBaselineForce',
          accent: resolvedClimbingRelative.pedalForceDeltaPct <= 0 ? 'lime' : 'warm',
          label: t('climbing.inspector.vsBaselineForce'),
          value: `${resolvedClimbingRelative.pedalForceDeltaPct > 0 ? '+' : ''}${resolvedClimbingRelative.pedalForceDeltaPct.toFixed(1)}%`,
        }
      : {
          stat: 'pedalForce',
          accent: 'neutral',
          label: t('climbing.inspector.pedalForce'),
          value: t('climbing.inspector.forceValue', {
            value: activeClimbEval.pedalForceKgf.toFixed(1),
          }),
        },
  ]
  const viewOptions: readonly GearingStageView[] =
    variant === 'detail' ? ['spectrum', 'curves', 'climbing'] : ['spectrum', 'climbing']

  return (
    <section
      aria-label={t('stage.ariaLabel')}
      className="overflow-hidden rounded-2xl border border-stage-muted/20 bg-stage text-stage-ink shadow-[0_26px_60px_-32px_rgba(17,25,22,0.75)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-stage-muted/15 bg-stage-raised/40 px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-medium tracking-[0.18em] text-stage-muted">
            {t('stage.kicker')}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2
              data-part="stage-setup"
              className="truncate text-base font-bold tracking-tight text-stage-ink sm:text-lg"
            >
              {setupSummary}
            </h2>
            {baseline ? (
              <span
                data-part="baseline-badge"
                className="inline-flex h-6 items-center rounded-full border border-stage-muted/25 bg-stage-raised px-2.5 font-mono text-[11px] font-semibold leading-none text-stage-muted"
              >
                {t('stage.baselineBadge')}
              </span>
            ) : null}
          </div>
        </div>

        <div
          role="group"
          aria-label={t('stage.viewControls')}
          className="flex flex-wrap items-center gap-2"
        >
          <div
            role="group"
            aria-label={t('stage.views.label')}
            className="inline-flex items-center gap-0.5 rounded-xl border border-stage-muted/20 bg-stage/60 p-1"
          >
            {viewOptions.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={activeView === item}
                onClick={() => setStageView(item)}
                className={toggleClass(activeView === item)}
              >
                {t(`stage.views.${item}`)}
              </button>
            ))}
          </div>
          {variant === 'detail' && activeView === 'spectrum' ? (
            <div
              role="group"
              aria-label={t('stage.scale.label')}
              className="inline-flex items-center gap-0.5 rounded-xl border border-stage-muted/20 bg-stage/60 p-1"
            >
              {(['linear', 'log'] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={scaleMode === item}
                  onClick={() => setScaleMode(item)}
                  className={toggleClass(scaleMode === item)}
                >
                  {t(`stage.scale.${item}`)}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[#24322c] bg-[#141d19] px-4 py-2 sm:px-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-[0.12em] text-accent">
            <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
            {t('stage.liveBadge')}
          </span>
          <span className="hidden h-3.5 w-px bg-stage-muted/25 sm:block" aria-hidden="true" />
          {isClimbingView ? (
            <>
              <span
                data-part="stage-climbing-grade"
                className="tabular-nums font-mono text-[11px] font-semibold text-stage-ink"
              >
                {`${climbGradeText}% · ${climbSpeedValue.toFixed(1)} ${unitLabel}`}
              </span>
              <span className="hidden h-3.5 w-px bg-stage-muted/25 sm:block" aria-hidden="true" />
              <span
                data-part="stage-climbing-effort"
                className="tabular-nums font-mono text-[11px] font-medium text-stage-muted"
              >
                {climbEffortText}
              </span>
              {resolvedClimbing.balanceWarning ? (
                <span
                  data-part="stage-balance-warning"
                  className="inline-flex h-5 items-center rounded-full border border-rider-terracotta/50 bg-rider-terracotta/15 px-2 font-mono text-[11px] font-semibold leading-none text-rider-terracotta"
                >
                  {t('climbing.balanceWarning')}
                </span>
              ) : null}
            </>
          ) : (
            <>
              <span
                data-part="stage-etrto"
                className="tabular-nums font-mono text-[11px] font-semibold text-stage-ink"
              >
                {result.wheel.etrtoLabel} · {Math.round(result.wheel.circumferenceMm)} mm
              </span>
              <span className="hidden h-3.5 w-px bg-stage-muted/25 sm:block" aria-hidden="true" />
              <span
                data-part="stage-cadence-band"
                className="tabular-nums inline-flex items-baseline gap-1.5 font-mono text-[11px]"
              >
                <span className="font-medium tracking-[0.08em] text-stage-muted">
                  {t('cadence.comfortBand')}
                </span>
                <span className="font-semibold text-stage-ink">
                  {formatCadenceValue(config.cadenceMinRpm)}–
                  {formatCadenceValue(config.cadenceMaxRpm)} rpm
                </span>
              </span>
              {result.compareCadences.length > 0 ? (
                <>
                  <span
                    className="hidden h-3.5 w-px bg-stage-muted/25 sm:block"
                    aria-hidden="true"
                  />
                  <span
                    role="group"
                    aria-label={t('stage.compareCadences')}
                    data-part="stage-compare-cadences"
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    {result.compareCadences.map((scenario, resultIndex) => {
                      const slotIndexRaw = config.compareCadencesRpm.indexOf(scenario.cadenceRpm)
                      const slotIndex = slotIndexRaw >= 0 ? slotIndexRaw : resultIndex
                      const color = compareCadenceColorFor(slotIndex)
                      return (
                        <span
                          key={scenario.cadenceRpm}
                          data-part="stage-compare-cadence"
                          data-compare-cadence={scenario.cadenceRpm}
                          style={{
                            borderColor: color,
                            color,
                            backgroundColor: `${color}1a`,
                          }}
                          className="tabular-nums inline-flex h-5 items-center rounded-full border px-2 font-mono text-[11px] font-semibold leading-none"
                        >
                          {t('cadence.compare.pill', { cadence: scenario.cadenceRpm })}
                        </span>
                      )
                    })}
                  </span>
                </>
              ) : null}
            </>
          )}
        </div>

        <div
          role="group"
          aria-label={t('stage.legend.ariaLabel')}
          className="flex flex-wrap items-center gap-x-3 gap-y-1.5 font-mono text-[11px] font-medium text-stage-muted"
        >
          {result.tracks.map((track, index) => (
            <span
              key={track.ringIndex}
              data-part="stage-legend-track"
              className="inline-flex items-center gap-1.5"
            >
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: trackColorFor(config.drivetrainMode, index) }}
                aria-hidden="true"
              />
              {track.ringTeeth}T
            </span>
          ))}
          {baseline ? (
            <span
              data-part="stage-legend-baseline"
              className="inline-flex items-center gap-1.5"
            >
              <span
                className="h-0 w-4 border-t-2 border-dashed border-stage-muted"
                aria-hidden="true"
              />
              {t('stage.legend.baseline')}
            </span>
          ) : null}
        </div>
      </div>

      <div className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${STAGE_WIDTH} ${activeStageHeight}`}
          role="group"
          aria-labelledby={titleId}
          className="block h-auto w-full select-none"
        >
          <title id={titleId}>{t('stage.svg.title')}</title>
          <desc>{t('stage.svg.description')}</desc>
          <GearingStageDefs ids={ids} />
          <rect width={STAGE_WIDTH} height={activeStageHeight} fill={STAGE_BACKGROUND} />
          <rect width={STAGE_WIDTH} height={activeStageHeight} fill={`url(#${ids.halo})`} />
          <rect
            width={STAGE_WIDTH}
            height={activeStageHeight}
            fill={`url(#${ids.grid})`}
            opacity={0.45}
          />
          {activeView === 'curves' ? (
            <CurvesView
              result={result}
              baseline={baseline}
              targetSpeedSolution={targetSpeedSolution}
              ids={ids}
            />
          ) : activeView === 'climbing' ? (
            <ClimbingView
              result={result}
              climbingResult={resolvedClimbing}
              baseline={baseline}
              baselineClimbing={resolvedBaselineClimbing}
            />
          ) : (
            <SpectrumView
              result={result}
              baseline={baseline}
              comparison={comparison}
              scaleMode={scaleMode}
              targetSpeedSolution={targetSpeedSolution}
              ids={ids}
            />
          )}
        </svg>
      </div>

      <div
        role="region"
        aria-label={t('stage.inspector.ariaLabel')}
        data-part="gear-inspector"
        data-inspector-mode={inspectorMode}
        className="@container grid min-w-0 content-start items-start gap-2.5 border-t border-stage-muted/15 bg-stage-raised/30 px-4 py-3 sm:px-5"
      >
        {isClimbingView ? (
          <>
            <div
              data-band="header"
              className="grid min-w-0 grid-cols-[max-content_minmax(0,1fr)_max-content] items-center gap-2"
            >
              <span
                data-part="inspector-scope-pill"
                className={cn(
                  'tabular-nums inline-flex h-7 min-w-[8.5ch] items-center justify-center whitespace-nowrap rounded-full border px-2.5 font-mono text-[13px] font-bold leading-none',
                  displayedGear ? '' : 'border-stage-muted/35 bg-stage-raised/80 text-stage-ink',
                )}
                style={
                  displayedGear
                    ? {
                        borderColor: displayedGearColor,
                        color: displayedGearColor,
                        backgroundColor: `${displayedGearColor}24`,
                      }
                    : undefined
                }
              >
                {scopePillText}
              </span>
              <span
                data-part="inspector-mode-label"
                title={
                  displayedGear
                    ? modeLabel
                    : t('climbing.inspector.summaryMode')
                }
                className="min-w-0 truncate font-mono text-xs leading-7 text-stage-muted"
              >
                {displayedGear
                  ? modeLabel
                  : t('climbing.inspector.summaryMode')}
              </span>
              <span
                data-part="inspector-climb-zone"
                data-zone={activeClimbEval.zone}
                style={{
                  borderColor: activeClimbZoneColor,
                  color: activeClimbZoneColor,
                  backgroundColor: `${activeClimbZoneColor}1f`,
                }}
                className="inline-flex h-6 min-w-[5.5rem] items-center justify-center whitespace-nowrap rounded-full border px-2.5 font-mono text-[11px] font-semibold leading-none"
              >
                {t(`climbing.zones.${activeClimbEval.zone}`)}
              </span>
            </div>

            <div
              data-band="speed"
              className="grid min-w-0 grid-cols-1 gap-1.5 @min-[30rem]:grid-cols-3"
            >
              {climbSpeedPills.map((pill) => (
                <span
                  key={pill.key}
                  data-part="inspector-speed-pill"
                  style={{
                    borderColor: pill.accent,
                    backgroundColor: `${pill.accent}1a`,
                  }}
                  className="flex min-w-0 max-w-full flex-col items-start justify-center gap-0.5 overflow-hidden rounded-xl border px-2.5 py-1.5 font-mono leading-none @min-[48rem]:h-8 @min-[48rem]:flex-row @min-[48rem]:items-center @min-[48rem]:justify-between @min-[48rem]:gap-2 @min-[48rem]:px-3 @min-[48rem]:py-0"
                >
                  <span
                    className="inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap text-[11px] font-semibold leading-4"
                    style={{ color: pill.accent }}
                  >
                    <span
                      className="size-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: pill.accent }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{pill.label}</span>
                  </span>
                  <span
                    title={pill.value}
                    className="min-w-0 max-w-full truncate whitespace-nowrap tabular-nums text-[12px] font-bold leading-4 text-stage-ink @min-[48rem]:text-[13px]"
                    style={{ color: '#edf4f0' }}
                  >
                    {pill.value}
                  </span>
                </span>
              ))}
            </div>

            <dl
              data-band="metrics"
              className="grid min-w-0 grid-cols-2 gap-1.5 @min-[30rem]:grid-cols-3 @min-[62rem]:grid-cols-6"
            >
              {climbMetrics.map((metric) => (
                <InspectorMetricCell key={metric.stat} metric={metric} />
              ))}
            </dl>
          </>
        ) : (
          <>
            <div
              data-band="header"
              className={cn(
                'grid min-w-0 items-center gap-2',
                hasAnyCrossChain
                  ? 'grid-cols-[max-content_minmax(0,1fr)_max-content]'
                  : 'grid-cols-[max-content_minmax(0,1fr)]',
              )}
            >
              <span
                data-part="inspector-scope-pill"
                className={cn(
                  'tabular-nums inline-flex h-7 min-w-[8.5ch] items-center justify-center whitespace-nowrap rounded-full border px-2.5 font-mono text-[13px] font-bold leading-none',
                  displayedGear ? '' : 'border-stage-muted/35 bg-stage-raised/80 text-stage-ink',
                )}
                style={
                  displayedGear
                    ? {
                        borderColor: displayedGearColor,
                        color: displayedGearColor,
                        backgroundColor: `${displayedGearColor}24`,
                      }
                    : undefined
                }
              >
                {scopePillText}
              </span>
              <span
                data-part="inspector-mode-label"
                title={modeLabel}
                className="min-w-0 truncate font-mono text-xs leading-7 text-stage-muted"
              >
                {modeLabel}
              </span>
              {hasAnyCrossChain ? (
                <span
                  data-part="inspector-cross-chain"
                  aria-hidden={displayedGear?.crossChain ? undefined : 'true'}
                  className={cn(
                    'h-6 inline-flex items-center whitespace-nowrap rounded-full border border-rider-terracotta/40 bg-rider-terracotta/15 px-2.5 font-mono text-[11px] font-semibold leading-none text-rider-terracotta',
                    displayedGear?.crossChain ? '' : 'invisible',
                  )}
                >
                  {t('stage.inspector.crossChain')}
                </span>
              ) : null}
            </div>

            <div
              data-band="speed"
              data-stat="speed"
              aria-label={t('stage.inspector.speed')}
              className="grid min-w-0 grid-cols-1 gap-1.5 @min-[48rem]:grid-cols-[max-content_minmax(0,1fr)] @min-[48rem]:items-center @min-[48rem]:gap-2.5"
            >
              <span
                data-part="inspector-speed-label"
                className="font-mono text-xs font-medium whitespace-nowrap text-stage-muted"
              >
                {t('stage.inspector.speed')}
              </span>
              <div className={cn('grid min-w-0 gap-1.5', speedGridColsClass)}>
                {speedEntries.map((entry) => {
                  const isTarget = entry.role === 'target'
                  const accentColor = isTarget ? '#c9f56a' : entry.color
                  const fullValueText = `${entry.valueText} ${unitLabel}`
                  return (
                    <span
                      key={entry.key}
                      data-part="inspector-speed-pill"
                      data-cadence-role={entry.role}
                      data-cadence={entry.cadenceRpm}
                      data-compare-slot={entry.slotIndex ?? undefined}
                      style={{
                        borderColor: isTarget ? '#c9f56a' : entry.color,
                        backgroundColor: isTarget
                          ? 'rgba(201, 245, 106, 0.14)'
                          : `${entry.color}1a`,
                      }}
                      className="flex min-w-0 max-w-full flex-col items-start justify-center gap-0.5 overflow-hidden rounded-xl border px-2.5 py-1.5 font-mono leading-none @min-[48rem]:h-8 @min-[48rem]:flex-row @min-[48rem]:items-center @min-[48rem]:justify-between @min-[48rem]:gap-2 @min-[48rem]:px-3 @min-[48rem]:py-0"
                    >
                      <span
                        data-part="inspector-speed-cadence"
                        className="inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap leading-4 text-[11px] font-semibold"
                        style={{ color: accentColor }}
                      >
                        <span
                          data-part="inspector-speed-dot"
                          className="size-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: accentColor }}
                          aria-hidden="true"
                        />
                        {`${formatCadenceValue(entry.cadenceRpm)} rpm`}
                      </span>
                      <span
                        data-part="inspector-speed-value"
                        title={fullValueText}
                        className="min-w-0 max-w-full truncate whitespace-nowrap tabular-nums leading-4 text-[12px] font-bold text-stage-ink @min-[48rem]:text-[13px]"
                        style={{ color: '#edf4f0' }}
                      >
                        {fullValueText}
                      </span>
                    </span>
                  )
                })}
              </div>
            </div>

            <dl
              data-band="metrics"
              className="grid min-w-0 grid-cols-2 gap-1.5 @min-[30rem]:grid-cols-3 @min-[62rem]:grid-cols-6"
            >
              {metrics.map((metric) => (
                <InspectorMetricCell key={metric.stat} metric={metric} />
              ))}
            </dl>
          </>
        )}
      </div>
    </section>
  )
}
