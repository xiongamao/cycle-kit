import { useRouter } from '@tanstack/react-router'
import { CheckCircle2, TriangleAlert } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { calculateFit, decodeConfigFromQuery } from '@/features/fitting/domain'
import { useFittingStore } from '@/features/fitting/store/useFittingStore'
import { cn } from '@/lib/cn'
import { toast } from '@/stores/useToastStore'
import { ControlPanel } from './components/ControlPanel'
import { FittingStage } from './components/FittingStage'
import { FittingToolbar } from './components/FittingToolbar'
import { MetricsStrip } from './components/MetricsStrip'
import { ModelNotes } from './components/ModelNotes'

export interface FittingPageProps {
  sharedCfg?: string
}

export function FittingPage({ sharedCfg }: FittingPageProps) {
  const { t, i18n } = useTranslation('fitting')
  const router = useRouter({ warn: false }) as ReturnType<typeof useRouter> | undefined
  const language = i18n.resolvedLanguage ?? i18n.language
  const configuration = useFittingStore((state) => state.configuration)
  const baseline = useFittingStore((state) => state.baseline)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const lastAppliedCfgRef = useRef<string | null>(null)

  const fit = useMemo(() => calculateFit(configuration), [configuration])
  const ghostFit = useMemo(
    () => (baseline ? calculateFit(baseline.configuration) : null),
    [baseline],
  )

  useEffect(() => {
    document.title = t('meta.title')
  }, [t, language])

  useEffect(() => {
    if (!sharedCfg) {
      lastAppliedCfgRef.current = null
      return
    }
    if (lastAppliedCfgRef.current === sharedCfg) return
    lastAppliedCfgRef.current = sharedCfg

    const decoded = decodeConfigFromQuery(sharedCfg)
    if (decoded) {
      useFittingStore.getState().loadConfiguration(decoded, { recordHistory: false })
      toast({ message: t('toasts.sharedLoaded'), tone: 'success' })
    } else {
      toast({ message: t('toasts.invalidShare'), tone: 'error' })
    }

    // Consume the one-shot share parameter so later edits survive a refresh.
    router?.navigate({ to: '/fitting', search: { cfg: undefined }, replace: true })
  }, [sharedCfg, t, router])

  const frameOK = fit.frame.clearance.frameOK
  const reachable = frameOK && fit.rider.armOK && fit.rider.legOK
  const reachabilityLabel = !frameOK
    ? t('status.frameProblem')
    : reachable
      ? t('status.reachable')
      : !fit.rider.armOK && !fit.rider.legOK
        ? t('status.bothUnreachable')
        : !fit.rider.armOK
          ? t('status.armUnreachable')
          : t('status.legUnreachable')

  return (
    <div className="mx-auto w-full min-w-0 max-w-[1720px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[348px_minmax(0,1fr)] lg:items-start">
        <div className="flex min-w-0 flex-col gap-5 lg:col-start-2 lg:row-start-1">
          <section aria-labelledby="fitting-hero-title" className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <p className="flex items-center gap-2.5 font-mono text-[11px] font-semibold tracking-[0.2em] text-accent-ink">
                <span
                  className="h-[2px] w-6 shrink-0 rounded-full bg-accent-ink"
                  aria-hidden="true"
                />
                {t('hero.eyebrow')}
              </p>
              <span
                data-part="reachability-status"
                data-state={reachable ? 'ok' : frameOK ? 'rider' : 'frame'}
                aria-live="polite"
                className={cn(
                  'inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1.5 font-mono text-[11px] font-semibold leading-none',
                  reachable
                    ? 'border-good/25 bg-good/10 text-good'
                    : 'border-critical/30 bg-critical/10 text-critical',
                )}
              >
                {reachable ? (
                  <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
                )}
                <span className="truncate">{reachabilityLabel}</span>
              </span>
            </div>

            <div>
              <h1
                id="fitting-hero-title"
                className="max-w-3xl text-balance text-[clamp(26px,2.6vw,38px)] font-extrabold leading-[1.08] tracking-[-0.03em] text-ink"
              >
                {t('hero.title')}
                <span className="text-muted">{t('hero.highlight')}</span>
              </h1>
              <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-ink-soft sm:text-[15px]">
                {t('hero.subtitle')}
              </p>
            </div>

            <FittingToolbar svgRef={svgRef} />
          </section>

          <FittingStage fit={fit} ghostFit={ghostFit} svgRef={svgRef} />
          <MetricsStrip fit={fit} ghostFit={ghostFit} />
          <ModelNotes />
        </div>

        <ControlPanel className="min-w-0 lg:col-start-1 lg:row-start-1" />
      </div>
    </div>
  )
}
