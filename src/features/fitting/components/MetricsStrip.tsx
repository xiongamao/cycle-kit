import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import type { FitSnapshot } from '@/features/fitting/domain'
import { cn } from '@/lib/cn'

type MetricKey = 'saddleToHood' | 'torsoAngle' | 'kneeAngle' | 'armMargin'
type MetricStatus = 'neutral' | 'good' | 'critical'
type DeltaKind = 'mm' | 'deg'

interface MetricCardModel {
  key: MetricKey
  index: string
  label: string
  description: string
  valueText: string
  unit: string
  status: MetricStatus
  statusLabel: string
  deltaKind: DeltaKind
  deltaValue: number | null
  hint?: string
}

const STATUS_CLASSES: Record<MetricStatus, string> = {
  neutral: 'border-line-strong bg-surface text-muted',
  good: 'border-good/25 bg-good/10 text-good',
  critical: 'border-critical/30 bg-critical/10 text-critical',
}

const DOT_CLASSES: Record<MetricStatus, string> = {
  neutral: 'bg-muted',
  good: 'bg-good',
  critical: 'bg-critical',
}

function formatFixed(value: number, digits = 0): string {
  return Number(value).toFixed(digits)
}

function formatSigned(value: number, digits = 0): string {
  const rounded = Number(value.toFixed(digits))
  const magnitude = Math.abs(rounded).toFixed(digits)
  return `${rounded >= 0 ? '+' : '-'}${magnitude}`
}

export interface MetricsStripProps {
  fit: FitSnapshot
  ghostFit: FitSnapshot | null
}

export function MetricsStrip({ fit, ghostFit }: MetricsStripProps) {
  const { t } = useTranslation('fitting')
  const headingId = `metrics-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const metrics = fit.metrics
  const rider = fit.rider
  const ghostMetrics = ghostFit?.metrics ?? null
  const kneeAvailable = rider.legOK
  const ghostKneeAvailable = ghostFit?.rider.legOK ?? false
  const armTooClose = rider.armStatus === 'too-close'

  const cards: MetricCardModel[] = [
    {
      key: 'saddleToHood',
      index: '01',
      label: t('kpis.saddleToHood.label'),
      description: t('kpis.saddleToHood.description'),
      valueText: formatFixed(metrics.saddleToHood),
      unit: t('kpis.saddleToHood.unit'),
      status: 'neutral',
      statusLabel: t('kpis.state.neutral'),
      deltaKind: 'mm',
      deltaValue: ghostMetrics ? metrics.saddleToHood - ghostMetrics.saddleToHood : null,
    },
    {
      key: 'torsoAngle',
      index: '02',
      label: t('kpis.torsoAngle.label'),
      description: t('kpis.torsoAngle.description'),
      valueText: formatFixed(metrics.torsoAngle),
      unit: t('kpis.torsoAngle.unit'),
      status: rider.armOK ? 'good' : 'critical',
      statusLabel: rider.armOK ? t('kpis.torsoAngle.good') : t('kpis.torsoAngle.critical'),
      deltaKind: 'deg',
      deltaValue: ghostMetrics ? metrics.torsoAngle - ghostMetrics.torsoAngle : null,
    },
    {
      key: 'kneeAngle',
      index: '03',
      label: t('kpis.kneeAngle.label'),
      description: t('kpis.kneeAngle.description'),
      valueText: kneeAvailable
        ? formatFixed(metrics.kneeAngle)
        : t('kpis.kneeAngle.unavailable'),
      unit: kneeAvailable ? t('kpis.kneeAngle.unit') : '',
      status: kneeAvailable ? 'good' : 'critical',
      statusLabel: kneeAvailable ? t('kpis.kneeAngle.good') : t('kpis.kneeAngle.critical'),
      deltaKind: 'deg',
      deltaValue:
        ghostMetrics && kneeAvailable && ghostKneeAvailable
          ? metrics.kneeAngle - ghostMetrics.kneeAngle
          : null,
      hint:
        kneeAvailable && !metrics.fullCycleLegOK ? t('kpis.kneeAngle.fullCycleHint') : undefined,
    },
    {
      key: 'armMargin',
      index: '04',
      label: t('kpis.armMargin.label'),
      description: t('kpis.armMargin.description'),
      valueText: formatSigned(metrics.armMargin),
      unit: t('kpis.armMargin.unit'),
      status: rider.armOK ? 'good' : 'critical',
      statusLabel: rider.armOK
        ? t('kpis.armMargin.good')
        : armTooClose
          ? t('kpis.armMargin.tooClose')
          : t('kpis.armMargin.critical'),
      deltaKind: 'mm',
      deltaValue: ghostMetrics ? metrics.armMargin - ghostMetrics.armMargin : null,
    },
  ]

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={headingId} className="text-lg font-bold tracking-tight text-ink">
          {t('kpis.sectionTitle')}
        </h2>
        <span className="font-mono text-[11px] font-medium tracking-[0.08em] text-muted">
          {t('kpis.sectionSubtitle')}
        </span>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {cards.map((card) => {
          const deltaText =
            card.deltaValue !== null
              ? t(card.deltaKind === 'mm' ? 'kpis.deltaMm' : 'kpis.deltaDeg', {
                  value: formatSigned(card.deltaValue),
                })
              : null

          return (
            <article
              key={card.key}
              data-metric={card.key}
              className={cn(
                'relative flex min-w-0 flex-col overflow-hidden rounded-2xl border p-3.5 shadow-[0_1px_2px_rgba(17,25,22,0.04)] transition-colors sm:p-4',
                card.status === 'critical'
                  ? 'border-critical/35 bg-critical/[0.045]'
                  : 'border-line bg-surface',
              )}
            >
              <span
                aria-hidden="true"
                className="tabular-nums pointer-events-none absolute -bottom-3 right-2 select-none font-mono text-[64px] font-bold leading-none tracking-[-0.08em] text-ink/[0.045]"
              >
                {card.index}
              </span>

              <div className="relative flex flex-wrap items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="tabular-nums font-mono text-[11px] font-semibold leading-none text-accent-ink">
                    {card.index}
                  </span>
                  <h3 className="min-w-0 text-[13px] font-semibold leading-snug text-ink">
                    {card.label}
                  </h3>
                </div>
                <span
                  className={cn(
                    'inline-flex max-w-full items-center gap-1.5 rounded-full border px-2 py-1 font-mono text-[11px] font-semibold leading-none',
                    STATUS_CLASSES[card.status],
                  )}
                >
                  <span
                    className={cn('size-1.5 shrink-0 rounded-full', DOT_CLASSES[card.status])}
                    aria-hidden="true"
                  />
                  <span className="truncate">{card.statusLabel}</span>
                </span>
              </div>

              <div className="relative mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1.5">
                <p
                  className={cn(
                    'tabular-nums flex items-baseline gap-1 font-mono text-3xl font-bold leading-none tracking-tight',
                    card.status === 'critical' ? 'text-critical' : 'text-ink',
                  )}
                >
                  {card.valueText}
                  {card.unit ? (
                    <span className="text-[11px] font-medium tracking-[0.06em] text-muted">
                      {card.unit}
                    </span>
                  ) : null}
                </p>
                {deltaText ? (
                  <span
                    data-part={`metric-delta-${card.key}`}
                    title={t('kpis.deltaAriaLabel')}
                    className="tabular-nums inline-flex items-center rounded-md border border-line bg-surface-soft px-2 py-1 font-mono text-[11px] font-semibold leading-none text-ink-soft"
                  >
                    {deltaText}
                  </span>
                ) : null}
              </div>

              <p className="relative mt-2.5 text-[11px] leading-relaxed text-muted">
                {card.description}
              </p>
              {card.hint ? (
                <p
                  data-part={`metric-hint-${card.key}`}
                  className="relative mt-1.5 text-[11px] font-medium leading-snug text-critical"
                >
                  {card.hint}
                </p>
              ) : null}
            </article>
          )
        })}
      </div>
    </section>
  )
}
