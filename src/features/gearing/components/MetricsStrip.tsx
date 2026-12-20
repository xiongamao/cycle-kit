import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { kmhToUnit } from '@/features/gearing/domain'
import type {
  GearingComparison,
  GearingResult,
  SpeedUnit,
} from '@/features/gearing/domain'
import { formatCompactWheel } from './stage/stageLayout'

function formatSigned(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return (0).toFixed(digits)
  const rounded = Number(value.toFixed(digits))
  const magnitude = Math.abs(rounded).toFixed(digits)
  if (rounded > 0) return `+${magnitude}`
  if (rounded < 0) return `-${magnitude}`
  return `+${(0).toFixed(digits)}`
}

function nominalSpeedSpan(
  result: GearingResult,
  unit: SpeedUnit,
): { min: number; max: number } {
  if (result.gears.length === 0) return { min: 0, max: 0 }
  const speeds = result.gears.map((gear) => kmhToUnit(gear.speedKmh, unit))
  return { min: Math.min(...speeds), max: Math.max(...speeds) }
}

function formatCadenceValue(value: number): string {
  if (!Number.isFinite(value)) return '0'
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(1)))
}

interface MetricCardModel {
  key: string
  index: string
  label: string
  description: string
  valueText: string
  unit: string
  details: string[]
  deltaText: string | null
  deltaMinValue?: string
}

export interface MetricsStripProps {
  result: GearingResult
  baseline?: GearingResult | null
  comparison?: GearingComparison | null
  variant?: 'quick' | 'detail'
}

export function MetricsStrip({
  result,
  baseline,
  comparison,
  variant = 'detail',
}: MetricsStripProps) {
  const { t } = useTranslation('gearing')
  const headingId = `gearing-metrics-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const summary = result.summary
  const unit = result.config.speedUnit
  const unitLabel = t(`cadence.units.${unit}`)

  const currentNominalSpeeds = nominalSpeedSpan(result, unit)
  const minSpeed = currentNominalSpeeds.min
  const maxSpeed = currentNominalSpeeds.max
  const baselineNominalSpeeds = baseline ? nominalSpeedSpan(baseline, unit) : null

  const ratioSpanPct =
    summary.minRatio > 0 ? Math.round((summary.maxRatio / summary.minRatio) * 100) : 0
  const speedDelta = comparison
    ? baselineNominalSpeeds
      ? currentNominalSpeeds.max - baselineNominalSpeeds.max
      : unit === 'mph'
        ? comparison.deltas.maxSpeedMph
        : comparison.deltas.maxSpeedKmh
    : null
  const speedMinDelta = comparison
    ? baselineNominalSpeeds
      ? currentNominalSpeeds.min - baselineNominalSpeeds.min
      : unit === 'mph'
        ? comparison.deltas.minSpeedMph
        : comparison.deltas.minSpeedKmh
    : null

  const cards: MetricCardModel[] = [
    {
      key: 'gearRange',
      index: '01',
      label: t('metrics.gearRange.label'),
      description: t('metrics.gearRange.description'),
      valueText: `${ratioSpanPct}%`,
      unit: '',
      details: [
        t('metrics.gearRange.ratio', {
          min: summary.minRatio.toFixed(2),
          max: summary.maxRatio.toFixed(2),
        }),
        t('metrics.gearRange.teeth', {
          easiest: `${summary.easiestGear.ringTeeth}×${summary.easiestGear.cogTeeth}T`,
          hardest: `${summary.hardestGear.ringTeeth}×${summary.hardestGear.cogTeeth}T`,
        }),
      ],
      deltaText: comparison
        ? t('metrics.delta', {
            value: `${formatSigned(comparison.deltas.rangePct, 1)}%`,
          })
        : null,
    },
    {
      key: 'speedSpan',
      index: '02',
      label: t('metrics.speedSpan.label'),
      description: t('metrics.speedSpan.description'),
      valueText: `${minSpeed.toFixed(1)} – ${maxSpeed.toFixed(1)}`,
      unit: unitLabel,
      details: [
        t('metrics.speedSpan.cadence', {
          cadence: formatCadenceValue(result.config.cadenceRpm),
        }),
        ...result.compareCadences.map((scenario) =>
          t('metrics.speedSpan.compare', {
            cadence: formatCadenceValue(scenario.cadenceRpm),
            min: kmhToUnit(scenario.minSpeedKmh, unit).toFixed(1),
            max: kmhToUnit(scenario.maxSpeedKmh, unit).toFixed(1),
            unit: unitLabel,
          }),
        ),
      ],
      deltaText:
        speedDelta !== null
          ? t('metrics.delta', {
              value: `${formatSigned(speedDelta, 1)} ${unitLabel}`,
            })
          : null,
      deltaMinValue:
        speedMinDelta !== null
          ? `${formatSigned(speedMinDelta, 1)} ${unitLabel}`
          : undefined,
    },
    {
      key: 'rollout',
      index: '03',
      label: t('metrics.rollout.label'),
      description: t('metrics.rollout.description'),
      valueText: `${summary.minDevelopmentM.toFixed(2)} – ${summary.maxDevelopmentM.toFixed(2)} m`,
      unit: '',
      details: [
        t('metrics.rollout.gearInches', {
          min: summary.minGearInches.toFixed(1),
          max: summary.maxGearInches.toFixed(1),
        }),
        t('metrics.rollout.equivalent', {
          reference: formatCompactWheel(result.referenceWheel),
          min: summary.minEquivalentRatio.toFixed(2),
          max: summary.maxEquivalentRatio.toFixed(2),
        }),
      ],
      deltaText: comparison
        ? t('metrics.delta', {
            value: `${formatSigned(comparison.deltas.maxDevelopmentM, 2)} m`,
          })
        : null,
    },
    {
      key: 'effective',
      index: '04',
      label: t('metrics.effective.label'),
      description: t('metrics.effective.description'),
      valueText: `${summary.effectiveGearCount} / ${summary.totalGears}`,
      unit: '',
      details: [
        t('metrics.effective.usable', { count: summary.usableGearCount }),
        t('metrics.effective.steps', {
          max: summary.maxAdjacentStepPct.toFixed(1),
          avg: summary.avgAdjacentStepPct.toFixed(1),
        }),
      ],
      deltaText: comparison
        ? t('metrics.delta', {
            value: formatSigned(comparison.deltas.effectiveGearCount, 0),
          })
        : null,
    },
  ]

  return (
    <section
      aria-labelledby={headingId}
      data-variant={variant}
      className="flex min-w-0 flex-col gap-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={headingId} className="text-lg font-bold tracking-tight text-ink">
          {t('metrics.sectionTitle')}
        </h2>
        <span className="font-mono text-[11px] font-medium tracking-[0.08em] text-muted">
          {t('metrics.sectionSubtitle', {
            state: baseline ? t('metrics.comparing') : t('metrics.live'),
          })}
        </span>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <article
            key={card.key}
            data-metric={card.key}
            className="relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface p-3.5 shadow-[0_1px_2px_rgba(17,25,22,0.04)] sm:p-4"
          >
            <span
              aria-hidden="true"
              className="tabular-nums pointer-events-none absolute -bottom-3 right-2 select-none font-mono text-[64px] font-bold leading-none tracking-[-0.08em] text-ink/[0.045]"
            >
              {card.index}
            </span>

            <div className="relative flex min-w-0 items-center gap-1.5">
              <span className="tabular-nums font-mono text-[11px] font-semibold leading-none text-accent-ink">
                {card.index}
              </span>
              <h3 className="min-w-0 text-[13px] font-semibold leading-snug text-ink">
                {card.label}
              </h3>
            </div>

            <div className="relative mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1.5">
              <p className="tabular-nums flex items-baseline gap-1 font-mono text-2xl font-bold leading-none tracking-tight text-ink xl:text-3xl">
                {card.valueText}
                {card.unit ? (
                  <span className="text-[11px] font-medium tracking-[0.06em] text-muted">
                    {card.unit}
                  </span>
                ) : null}
              </p>
              {card.deltaText ? (
                <span
                  data-part={`metric-delta-${card.key}`}
                  data-min-delta={card.deltaMinValue}
                  title={t('metrics.deltaAriaLabel')}
                  className="tabular-nums inline-flex items-center rounded-md border border-line bg-surface-soft px-2 py-1 font-mono text-[11px] font-semibold leading-none text-ink-soft"
                >
                  {card.deltaText}
                </span>
              ) : null}
            </div>

            <div className="relative mt-2.5 space-y-1">
              {card.details.map((detail) => (
                <p key={detail} className="tabular-nums text-[11px] leading-relaxed text-muted">
                  {detail}
                </p>
              ))}
            </div>

            <p className="relative mt-2 text-[11px] leading-relaxed text-muted">
              {card.description}
            </p>
          </article>
        ))}
      </div>
    </section>
  )
}
