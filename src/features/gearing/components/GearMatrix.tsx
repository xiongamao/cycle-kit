import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { calculateClimbing, kmhToUnit } from '@/features/gearing/domain'
import type {
  ClimbingResult,
  ClimbingZone,
  GearEntry,
  GearingResult,
  SpeedUnit,
  TargetSpeedSolution,
} from '@/features/gearing/domain'
import { useGearingStore } from '@/features/gearing/store/useGearingStore'
import { cn } from '@/lib/cn'
import { trackColorFor } from './stage/stageLayout'

type MatrixMetric =
  | 'speed'
  | 'ratio'
  | 'development'
  | 'gearInches'
  | 'equivalentRatio'
  | 'stepPct'
  | 'climbCadence'

const MATRIX_METRICS: readonly MatrixMetric[] = [
  'speed',
  'ratio',
  'development',
  'gearInches',
  'equivalentRatio',
  'stepPct',
  'climbCadence',
]

const CLIMB_ZONE_CELL_CLASSES: Record<ClimbingZone, string> = {
  comfortable: 'border-good/35 bg-good/12 text-good hover:border-good/60',
  steady: 'border-[#d99b1e]/35 bg-[#f5b942]/12 text-[#8a5d06] hover:border-[#d99b1e]/60',
  standing: 'border-[#e76624]/35 bg-[#e76624]/12 text-[#a13b14] hover:border-[#e76624]/60',
  grinding: 'border-critical/35 bg-critical/12 text-critical hover:border-critical/60',
  spinningOut: 'border-[#258bb3]/35 bg-[#56d4ff]/12 text-[#0f5d7a] hover:border-[#258bb3]/60',
}

type RecommendationState = 'in-band' | 'out-of-band' | 'out-of-range' | 'empty'

const RECOMMENDATION_CLASSES: Record<RecommendationState, string> = {
  'in-band': 'border-good/30 bg-good/10 text-good',
  'out-of-band': 'border-[#e76624]/30 bg-[#e76624]/10 text-[#a13b14]',
  'out-of-range': 'border-critical/30 bg-critical/10 text-critical',
  empty: 'border-line bg-surface-soft text-muted',
}

function formatMetric(
  gear: GearEntry,
  metric: MatrixMetric,
  unit: SpeedUnit,
  climbingResult: ClimbingResult,
): string {
  switch (metric) {
    case 'speed':
      return kmhToUnit(gear.speedKmh, unit).toFixed(1)
    case 'ratio':
      return gear.ratio.toFixed(2)
    case 'development':
      return gear.developmentM.toFixed(2)
    case 'gearInches':
      return gear.gearInches.toFixed(1)
    case 'equivalentRatio':
      return gear.equivalentRatio.toFixed(2)
    case 'stepPct':
      if (gear.cogIndex === 0 || gear.stepPctToNextHarder === null) return '—'
      return `${gear.stepPctToNextHarder.toFixed(1)}%`
    case 'climbCadence': {
      const rpm = climbingResult.byGearId[gear.id]?.requiredCadenceRpm ?? 0
      return rpm > 200 ? '>200' : String(Math.round(rpm))
    }
  }
}

export interface GearMatrixProps {
  result: GearingResult
  climbingResult?: ClimbingResult
  targetSpeedInput: string
  onTargetSpeedInputChange: (val: string) => void
  targetSpeedSolution: TargetSpeedSolution | null
}

export function GearMatrix({
  result,
  climbingResult,
  targetSpeedInput,
  onTargetSpeedInputChange,
  targetSpeedSolution,
}: GearMatrixProps) {
  const { t } = useTranslation('gearing')
  const [metric, setMetric] = useState<MatrixMetric>('speed')
  const selectedGearId = useGearingStore((state) => state.selectedGearId)
  const hoveredGearId = useGearingStore((state) => state.hoveredGearId)
  const setHoveredGearId = useGearingStore((state) => state.setHoveredGearId)

  const resolvedClimbing = useMemo(
    () => climbingResult ?? calculateClimbing(result),
    [climbingResult, result],
  )

  const unit = result.config.speedUnit
  const unitLabel = t(`cadence.units.${unit}`)
  const metricLabel = t(`matrix.metrics.${metric}`)
  const targetBestId = targetSpeedSolution?.bestMatch?.reachable
    ? targetSpeedSolution.bestMatch.gear.id
    : null
  const anyReachableTarget =
    targetSpeedSolution?.matches.some((match) => match.reachable) ?? false
  const bestReachableMatch =
    targetSpeedSolution?.bestMatch?.reachable
      ? targetSpeedSolution.bestMatch
      : targetSpeedSolution?.matches.find((match) => match.reachable) ?? null
  const dimCrossChain = result.config.dimCrossChain

  let recommendationText: string
  let recommendationState: RecommendationState
  if (!targetSpeedSolution) {
    if (targetSpeedInput.trim().length === 0) {
      recommendationText = t('matrix.target.hint')
      recommendationState = 'empty'
    } else {
      recommendationText = t('matrix.target.invalid')
      recommendationState = 'out-of-range'
    }
  } else if (!anyReachableTarget || !bestReachableMatch) {
    recommendationText = t('matrix.target.outOfRange')
    recommendationState = 'out-of-range'
  } else {
    recommendationText = t('matrix.target.recommendation', {
      ring: bestReachableMatch.gear.ringTeeth,
      cog: bestReachableMatch.gear.cogTeeth,
      cadence: bestReachableMatch.requiredCadenceRpm.toFixed(1),
    })
    recommendationState = bestReachableMatch.inComfortBand ? 'in-band' : 'out-of-band'
  }

  const handleHoverLeave = (gearId: string) => {
    const store = useGearingStore.getState()
    if (store.hoveredGearId === gearId) store.setHoveredGearId(null)
  }
  const handleActivate = (gearId: string) => {
    const store = useGearingStore.getState()
    store.setSelectedGearId(store.selectedGearId === gearId ? null : gearId)
  }

  return (
    <section
      aria-label={t('matrix.ariaLabel')}
      className="min-w-0 overflow-hidden rounded-2xl border border-line bg-surface p-4 shadow-[0_8px_26px_rgba(25,37,30,0.04)] sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold tracking-tight text-ink">{t('matrix.title')}</h2>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            {t('matrix.subtitle')}
          </p>
        </div>
      </div>

      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label={t('matrix.metricLabel')}
          className="flex min-w-0 flex-wrap gap-1.5"
        >
          {MATRIX_METRICS.map((item) => {
            const active = item === metric
            return (
              <button
                key={item}
                type="button"
                aria-pressed={active}
                onClick={() => setMetric(item)}
                className={cn(
                  'inline-flex h-8 items-center justify-center rounded-lg border px-2.5 text-[11px] font-semibold transition-colors duration-150',
                  active
                    ? 'border-ink bg-ink text-surface'
                    : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink',
                )}
              >
                {t(`matrix.metrics.${item}`)}
              </button>
            )
          })}
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <label className="flex min-w-0 items-center gap-1.5">
            <span className="shrink-0 text-[11px] font-medium text-ink-soft">
              {t('matrix.target.label')}
            </span>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              spellCheck={false}
              aria-label={t('matrix.target.inputLabel', { unit: unitLabel })}
              placeholder={t('matrix.target.placeholder')}
              value={targetSpeedInput}
              onChange={(event) => onTargetSpeedInputChange(event.target.value)}
              className="h-8 w-24 min-w-0 rounded-lg border border-line bg-surface-soft px-2 text-right font-mono text-[12px] font-semibold tabular-nums text-ink transition-colors hover:border-line-strong focus:border-ink/40 focus:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-frame-blue"
            />
            <span className="shrink-0 font-mono text-[11px] text-muted">{unitLabel}</span>
          </label>
          <Button
            variant="secondary"
            size="sm"
            disabled={targetSpeedInput.length === 0}
            onClick={() => onTargetSpeedInputChange('')}
          >
            {t('matrix.target.clear')}
          </Button>
        </div>
      </div>

      <div className="mt-3">
        <span
          data-part="target-recommendation"
          data-state={recommendationState}
          className={cn(
            'tabular-nums inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1.5 font-mono text-[11px] font-semibold leading-none',
            RECOMMENDATION_CLASSES[recommendationState],
          )}
        >
          {recommendationText}
        </span>
      </div>

      <div
        className="mt-3.5 min-w-0 max-w-full overflow-x-auto rounded-xl border border-line"
        data-part="gear-matrix-scroll"
        tabIndex={0}
        aria-label={t('matrix.scrollAriaLabel')}
      >
        <table className="w-full min-w-max border-collapse text-[11px]">
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-10 border-b border-line bg-surface-soft px-2.5 py-2 text-left font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-muted"
              >
                {t('matrix.headers.ring')}
              </th>
              {result.config.cogs.map((cog) => (
                <th
                  key={cog}
                  scope="col"
                  className="tabular-nums border-b border-line bg-surface-soft px-1.5 py-2 text-center font-mono text-[11px] font-semibold text-ink-soft"
                >
                  {cog}T
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {result.tracks.map((track, trackIndex) => (
              <tr key={track.ringIndex}>
                <th
                  scope="row"
                  className="sticky left-0 z-10 border-b border-line/70 bg-surface px-2.5 py-1.5 text-left"
                >
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-[11px] font-semibold text-ink">
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{
                        backgroundColor: trackColorFor(result.config.drivetrainMode, trackIndex),
                      }}
                      aria-hidden="true"
                    />
                    {track.ringTeeth}T
                  </span>
                </th>
                {track.gears.map((gear) => {
                  const value = formatMetric(gear, metric, unit, resolvedClimbing)
                  const climbEval = resolvedClimbing.byGearId[gear.id]
                  const dimmed = gear.crossChain && dimCrossChain
                  const isSelected = selectedGearId === gear.id
                  const isHovered = hoveredGearId === gear.id
                  const isTarget = targetBestId === gear.id
                  const showHatch = dimmed && !isSelected && !isTarget
                  const ariaValue =
                    metric === 'climbCadence' && climbEval
                      ? `${Math.round(climbEval.requiredCadenceRpm)} rpm`
                      : value

                  return (
                    <td key={gear.id} className="border-b border-line/70 p-0.5">
                      <button
                        type="button"
                        data-gear-id={gear.id}
                        data-selected={isSelected ? 'true' : undefined}
                        data-hovered={isHovered ? 'true' : undefined}
                        data-target-match={isTarget ? 'true' : undefined}
                        data-cross-chain={gear.crossChain ? 'true' : 'false'}
                        data-dimmed={dimmed ? 'true' : 'false'}
                        data-climb-zone={metric === 'climbCadence' ? climbEval?.zone : undefined}
                        aria-label={t('matrix.cellAria', {
                          ring: gear.ringTeeth,
                          cog: gear.cogTeeth,
                          metric: metricLabel,
                          value: ariaValue,
                        })}
                        aria-pressed={isSelected}
                        onClick={() => handleActivate(gear.id)}
                        onMouseEnter={() => setHoveredGearId(gear.id)}
                        onMouseLeave={() => handleHoverLeave(gear.id)}
                        onFocus={() => setHoveredGearId(gear.id)}
                        onBlur={() => handleHoverLeave(gear.id)}
                        style={
                          showHatch
                            ? {
                                backgroundImage:
                                  'repeating-linear-gradient(135deg, rgba(147,168,159,0.16) 0px, rgba(147,168,159,0.16) 1.5px, transparent 1.5px, transparent 5px)',
                              }
                            : undefined
                        }
                        className={cn(
                          'tabular-nums h-9 w-full min-w-[54px] rounded-lg border px-1.5 font-mono text-[11px] font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-frame-blue',
                          isSelected
                            ? 'border-ink bg-ink text-surface'
                            : isTarget
                              ? 'border-accent-ink bg-accent/45 text-accent-ink ring-1 ring-accent-ink'
                              : isHovered
                                ? 'border-ink/40 bg-accent/25 text-ink'
                                : metric === 'climbCadence' && climbEval && !dimmed
                                  ? CLIMB_ZONE_CELL_CLASSES[climbEval.zone]
                                  : dimmed
                                    ? 'border-line/60 bg-surface-soft/40 text-muted/70 hover:border-line-strong hover:text-ink'
                                    : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:bg-surface-soft hover:text-ink',
                        )}
                      >
                        {value}
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
