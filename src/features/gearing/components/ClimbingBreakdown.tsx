import { AlertTriangle, TrendingUp } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import {
  getClimbingZoneThresholds,
  kmhToUnit,
  matchFitnessPresetId,
  solveSteadySpeedKmh,
} from '@/features/gearing/domain'
import type {
  ClimbingRelativeComparison,
  ClimbingResult,
  ClimbingZone,
  GearingResult,
} from '@/features/gearing/domain'
import { cn } from '@/lib/cn'
import {
  formatClimbingCadence,
  formatCompactWheel,
  formatRequiredRatio,
} from './stage/stageLayout'

export interface ClimbingBreakdownProps {
  result: GearingResult
  climbingResult: ClimbingResult
  baseline?: GearingResult | null
  climbingRelative?: ClimbingRelativeComparison | null
  variant?: 'quick' | 'detail'
  onSelectGradient: (gradientPct: number) => void
}

const ZONE_BADGE_CLASSES: Record<ClimbingZone, string> = {
  comfortable: 'border-good/35 bg-good/12 text-good',
  steady: 'border-[#d99b1e]/35 bg-[#f5b942]/15 text-[#8a5d06]',
  standing: 'border-[#e76624]/35 bg-[#e76624]/12 text-[#a13b14]',
  grinding: 'border-critical/35 bg-critical/12 text-critical',
  spinningOut: 'border-[#258bb3]/35 bg-[#56d4ff]/15 text-[#0f5d7a]',
}

function formatSignedPct(value: number): string {
  if (!Number.isFinite(value)) return '0.0%'
  const rounded = Number(value.toFixed(1))
  if (rounded > 0) return `+${rounded.toFixed(1)}%`
  if (rounded < 0) return `${rounded.toFixed(1)}%`
  return '0.0%'
}

export function ClimbingBreakdown({
  result,
  climbingResult,
  baseline,
  climbingRelative,
  variant = 'detail',
  onSelectGradient,
}: ClimbingBreakdownProps) {
  const { t } = useTranslation('gearing')
  const headingId = `gearing-climbing-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`

  const unit = result.config.speedUnit
  const unitLabel = t(`cadence.units.${unit}`)
  const speedValue = kmhToUnit(climbingResult.speedKmh, unit)
  const gradeText = Number.isInteger(climbingResult.config.gradientPct)
    ? String(climbingResult.config.gradientPct)
    : climbingResult.config.gradientPct.toFixed(1)
  const matchedPreset = matchFitnessPresetId(climbingResult.config)
  const refSpeed8 = kmhToUnit(
    solveSteadySpeedKmh(
      climbingResult.effectivePowerW,
      8,
      climbingResult.totalMassKg,
      climbingResult.crr,
    ),
    unit,
  ).toFixed(1)
  const effortSummary =
    climbingResult.config.effortMode === 'watts'
      ? t('climbing.fitness.wattsSummary', {
          watts: Math.round(climbingResult.effectivePowerW),
        })
      : climbingResult.config.effortMode === 'flatSpeed'
        ? t('climbing.fitness.pillSummary', {
            speed: Math.round(kmhToUnit(climbingResult.config.flatCruiseKmh, unit)),
            unit: unitLabel,
          })
        : matchedPreset
          ? t('climbing.fitness.presetSummary', {
              name: t(`climbing.fitness.presets.${matchedPreset}.name`),
              speed: refSpeed8,
              unit: unitLabel,
            })
          : t('climbing.fitness.wPerKgSummary', {
              value: climbingResult.config.riderWPerKg.toFixed(1),
            })

  const thresholds = getClimbingZoneThresholds(climbingResult.config.targetCadenceRpm)
  const zoneLegendText =
    thresholds.standingFloorRpm < thresholds.steadyFloorRpm &&
    thresholds.steadyFloorRpm < thresholds.targetCadenceRpm
      ? t('climbing.breakdown.table.zoneLegend', {
          spin: thresholds.spinThresholdRpm,
          target: thresholds.targetCadenceRpm,
          steady: thresholds.steadyFloorRpm,
          steadyHigh: thresholds.targetCadenceRpm - 1,
          standing: thresholds.standingFloorRpm,
          standingHigh: thresholds.steadyFloorRpm - 1,
        })
      : thresholds.steadyFloorRpm < thresholds.targetCadenceRpm
        ? t('climbing.breakdown.table.zoneLegendThree', {
            spin: thresholds.spinThresholdRpm,
            target: thresholds.targetCadenceRpm,
            steady: thresholds.steadyFloorRpm,
            steadyHigh: thresholds.targetCadenceRpm - 1,
          })
        : t('climbing.breakdown.table.zoneLegendTwo', {
            spin: thresholds.spinThresholdRpm,
            target: thresholds.targetCadenceRpm,
          })
  const setupSummaryText = `${result.config.chainrings.join('/')} · ${result.config.cogs[0]}–${result.config.cogs[result.config.cogs.length - 1]}`

  const easiest = climbingResult.easiestGear
  const rec = climbingResult.recommendation
  const minRing = Math.min(...result.config.chainrings)
  const maxCog = Math.max(...result.config.cogs)

  const upgradeLines: string[] = rec.isComfortable
    ? [
        t('climbing.breakdown.upgradeCard.alreadyEasy', {
          value: Math.abs(rec.gapPct).toFixed(1),
        }),
      ]
    : [
        rec.exceedsCassetteBounds
          ? t('climbing.breakdown.upgradeCard.keepRingTooLarge', { ring: minRing })
          : t('climbing.breakdown.upgradeCard.keepRingCog', {
              ring: minRing,
              cog: rec.minCogForSmallestRing,
            }),
        rec.belowChainringBounds
          ? t('climbing.breakdown.upgradeCard.keepCogTooSmall', { cog: maxCog })
          : t('climbing.breakdown.upgradeCard.keepCogRing', {
              cog: maxCog,
              ring: rec.maxRingForLargestCog,
            }),
      ]

  return (
    <section
      aria-labelledby={headingId}
      data-part="climbing-breakdown"
      data-variant={variant}
      className="flex min-w-0 flex-col gap-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={headingId} className="text-lg font-bold tracking-tight text-ink">
          {t('climbing.breakdown.title')}
        </h2>
        <span className="tabular-nums font-mono text-[11px] font-medium text-muted">
          {t('climbing.breakdown.subtitle', {
            grade: gradeText,
            wheel: formatCompactWheel(result.config.wheel),
          })}
        </span>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
        <article
          data-part="climbing-card-speed"
          className="flex min-w-0 flex-col rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(17,25,22,0.04)]"
        >
          <p className="text-[12px] font-semibold text-ink-soft">
            {t('climbing.breakdown.speedCard.label')}
          </p>
          <p className="tabular-nums mt-2 flex items-baseline gap-1 font-mono text-2xl font-bold leading-none tracking-tight text-ink sm:text-3xl">
            {speedValue.toFixed(1)}
            <span className="text-[11px] font-medium text-muted">{unitLabel}</span>
          </p>
          <p className="tabular-nums mt-2 text-[11px] leading-relaxed text-muted">
            {t('climbing.breakdown.speedCard.meta', {
              vam: Math.round(climbingResult.vamMh),
              effort: effortSummary,
            })}
          </p>
          {climbingResult.balanceWarning || climbingResult.speedKmh < 5.5 ? (
            <p
              data-part="climbing-balance-warning"
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-critical/30 bg-critical/10 px-2 py-1 text-[11px] font-semibold text-critical"
            >
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{t('climbing.balanceWarning')}</span>
            </p>
          ) : (
            <p className="mt-2 text-[11px] text-good">
              {t('climbing.breakdown.speedCard.safeHint')}
            </p>
          )}
        </article>

        <article
          data-part="climbing-card-gear"
          className="flex min-w-0 flex-col rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(17,25,22,0.04)]"
        >
          <p className="text-[12px] font-semibold text-ink-soft">
            {t('climbing.breakdown.gearCard.label')}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <p className="tabular-nums font-mono text-2xl font-bold leading-none tracking-tight text-ink sm:text-3xl">
              {`${easiest.gear.ringTeeth}×${easiest.gear.cogTeeth}T`}
            </p>
            <span
              className={cn(
                'inline-flex h-6 items-center rounded-full border px-2 font-mono text-[11px] font-semibold leading-none',
                ZONE_BADGE_CLASSES[easiest.zone],
              )}
            >
              {t(`climbing.zones.${easiest.zone}`)}
            </span>
          </div>
          <p className="tabular-nums mt-2 text-[11px] leading-relaxed text-muted">
            {t('climbing.breakdown.gearCard.meta', {
              rpm: formatClimbingCadence(easiest.requiredCadenceRpm, thresholds),
              easy: easiest.maxComfortableGradientPct.toFixed(1),
              standing: easiest.maxStandingGradientPct.toFixed(1),
            })}
          </p>
        </article>

        <article
          data-part="climbing-card-upgrade"
          className="flex min-w-0 flex-col rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(17,25,22,0.04)]"
        >
          <p className="text-[12px] font-semibold text-ink-soft">
            {t('climbing.breakdown.upgradeCard.label')}
          </p>
          <p className="tabular-nums mt-2 font-mono text-xl font-bold leading-tight tracking-tight text-ink sm:text-2xl">
            {t('climbing.breakdown.upgradeCard.ratioText', {
              ratio: formatRequiredRatio(
                rec.requiredRatio,
                easiest.gear.ratio,
                rec.isComfortable,
                !rec.isComfortable ? { minRing, maxCog } : undefined,
              ),
            })}
          </p>
          <div className="mt-2 space-y-1">
            {upgradeLines.map((line) => (
              <p key={line} className="tabular-nums text-[11px] leading-relaxed text-muted">
                {line}
              </p>
            ))}
          </div>
        </article>
      </div>

      {baseline && climbingRelative ? (
        <article
          data-part="climbing-relative-card"
          className="min-w-0 rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(17,25,22,0.04)] sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="size-4 shrink-0 text-accent-ink" aria-hidden="true" />
              <h3 className="text-sm font-bold tracking-tight text-ink">
                {t('climbing.breakdown.baselineCard.title')}
              </h3>
            </div>
            <span className="tabular-nums font-mono text-[11px] font-medium text-muted">
              {t('climbing.breakdown.baselineCard.subtitle', {
                current: `${climbingRelative.currentEasiest.ringTeeth}×${climbingRelative.currentEasiest.cogTeeth}T`,
                baseline: `${climbingRelative.baselineEasiest.ringTeeth}×${climbingRelative.baselineEasiest.cogTeeth}T`,
              })}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="rounded-xl border border-line bg-surface-soft/70 px-3 py-2.5">
              <p className="text-[11px] text-muted">
                {t('climbing.breakdown.baselineCard.cadenceGain')}
              </p>
              <p className="tabular-nums mt-1 font-mono text-xl font-bold text-ink">
                {formatSignedPct(climbingRelative.cadenceGainPct)}
              </p>
            </div>
            <div className="rounded-xl border border-line bg-surface-soft/70 px-3 py-2.5">
              <p className="text-[11px] text-muted">
                {t('climbing.breakdown.baselineCard.forceDelta')}
              </p>
              <p className="tabular-nums mt-1 font-mono text-xl font-bold text-ink">
                {formatSignedPct(climbingRelative.pedalForceDeltaPct)}
              </p>
            </div>
            <div className="rounded-xl border border-line bg-surface-soft/70 px-3 py-2.5">
              <p className="text-[11px] text-muted">
                {t('climbing.breakdown.baselineCard.equivGrade')}
              </p>
              <p className="tabular-nums mt-1 font-mono text-xl font-bold text-ink">
                {t('climbing.breakdown.baselineCard.equivGradeValue', {
                  from: gradeText,
                  to: climbingRelative.equivalentGradientPct.toFixed(1),
                })}
              </p>
            </div>
          </div>

          <p className="mt-2.5 text-[11px] text-muted">
            {t('climbing.breakdown.baselineCard.note')}
          </p>
        </article>
      ) : null}

      <div className="min-w-0 overflow-hidden rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(17,25,22,0.04)] sm:p-5">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-base font-bold tracking-tight text-ink">
              {t('climbing.breakdown.table.title')}
            </h3>
            <span className="tabular-nums text-[11px] text-muted">
              {t('climbing.breakdown.table.subtitlePremise', {
                effort: effortSummary,
                setup: setupSummaryText,
              })}
            </span>
          </div>
          <p className="tabular-nums text-[11px] text-muted">{zoneLegendText}</p>
        </div>

        <div
          className="mt-3 min-w-0 max-w-full overflow-x-auto rounded-xl border border-line"
          data-part="climbing-grade-table-scroll"
        >
          <table className="w-full min-w-[560px] border-collapse text-[12px]">
            <thead>
              <tr className="border-b border-line bg-surface-soft text-left font-mono text-[11px] font-semibold tracking-[0.04em] text-muted">
                <th scope="col" className="px-3 py-2">
                  {t('climbing.breakdown.table.gradeCol')}
                </th>
                <th scope="col" className="px-3 py-2">
                  {t('climbing.breakdown.table.speedCol')}
                </th>
                <th scope="col" className="px-3 py-2">
                  {t('climbing.breakdown.table.gearCadenceCol')}
                </th>
                <th scope="col" className="px-3 py-2">
                  {t('climbing.breakdown.table.zoneCol')}
                </th>
                <th scope="col" className="px-3 py-2">
                  {t('climbing.breakdown.table.targetRatioCol', {
                    target: climbingResult.config.targetCadenceRpm,
                  })}
                </th>
              </tr>
            </thead>
            <tbody>
              {climbingResult.gradeTable.map((row) => {
                const active = Math.abs(row.gradientPct - climbingResult.config.gradientPct) < 0.01
                const rowSpeed = kmhToUnit(row.speedKmh, unit).toFixed(1)
                const gearRpm = formatClimbingCadence(
                  row.bestGear.requiredCadenceRpm,
                  thresholds,
                )
                const rowReqRatio = formatRequiredRatio(
                  row.requiredRatio,
                  row.easiestGear.gear.ratio,
                  row.isComfortable,
                  !row.isComfortable ? { minRing } : undefined,
                )
                const gearLabel = `${row.bestGear.gear.ringTeeth}×${row.bestGear.gear.cogTeeth}T`
                const targetRatioText = row.isComfortable
                  ? t('climbing.breakdown.table.ratioCovered', {
                      ratio: rowReqRatio,
                    })
                  : row.exceedsCassetteBounds
                    ? t('climbing.breakdown.table.ratioNeedOver', {
                        ratio: rowReqRatio,
                      })
                    : t('climbing.breakdown.table.ratioNeedCog', {
                        ratio: rowReqRatio,
                        ring: minRing,
                        cog: row.minCogForSmallestRing,
                      })
                return (
                  <tr
                    key={row.gradientPct}
                    data-part="climbing-grade-row"
                    data-gradient={row.gradientPct}
                    aria-current={active ? 'true' : undefined}
                    onClick={() => onSelectGradient(row.gradientPct)}
                    className={cn(
                      'cursor-pointer border-b border-line/70 transition-colors duration-150 last:border-b-0',
                      active
                        ? 'bg-accent/25 font-semibold'
                        : 'hover:bg-surface-soft/75',
                    )}
                  >
                    <td className="tabular-nums px-3 py-2.5 font-mono font-bold text-ink">
                      <button
                        type="button"
                        aria-current={active ? 'true' : undefined}
                        aria-label={t('climbing.breakdown.table.rowAria', {
                          grade: row.gradientPct,
                          speed: rowSpeed,
                          unit: unitLabel,
                          ring: row.bestGear.gear.ringTeeth,
                          cog: row.bestGear.gear.cogTeeth,
                          cadence: gearRpm,
                        })}
                        onClick={(event) => {
                          event.stopPropagation()
                          onSelectGradient(row.gradientPct)
                        }}
                        className="tabular-nums rounded px-1 py-0.5 font-mono text-[12px] font-bold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-frame-blue"
                      >
                        {`${row.gradientPct}%`}
                      </button>
                    </td>
                    <td className="tabular-nums whitespace-nowrap px-3 py-2.5 font-mono text-ink-soft">
                      {`${rowSpeed} ${unitLabel}`}
                    </td>
                    <td className="tabular-nums whitespace-nowrap px-3 py-2.5 font-mono text-ink">
                      <span className="inline-flex items-center gap-1.5">
                        <span>{`${gearLabel} · ${gearRpm} rpm`}</span>
                        {row.atEasiestGear ? (
                          <span
                            data-part="table-at-easiest"
                            className="inline-flex h-5 items-center rounded border border-line-strong/60 bg-surface-soft px-1.5 font-sans text-[11px] font-medium leading-none text-muted"
                          >
                            {t('climbing.breakdown.table.atEasiestTag')}
                          </span>
                        ) : null}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      {row.balanceWarning ? (
                        <span
                          data-part="table-balance-risk"
                          className="inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full border border-critical/35 bg-critical/12 px-2 font-mono text-[11px] font-semibold leading-none text-critical"
                        >
                          <AlertTriangle className="size-3 shrink-0" aria-hidden="true" />
                          <span>{t('climbing.zones.balanceRisk')}</span>
                        </span>
                      ) : (
                        <span
                          className={cn(
                            'inline-flex h-6 items-center whitespace-nowrap rounded-full border px-2 font-mono text-[11px] font-semibold leading-none',
                            ZONE_BADGE_CLASSES[row.bestGear.zone],
                          )}
                        >
                          {t(`climbing.zones.${row.bestGear.zone}`)}
                        </span>
                      )}
                    </td>
                    <td
                      className={cn(
                        'tabular-nums whitespace-nowrap px-3 py-2.5 font-mono text-[11px]',
                        row.isComfortable ? 'text-good' : 'text-ink-soft',
                      )}
                    >
                      {targetRatioText}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}
