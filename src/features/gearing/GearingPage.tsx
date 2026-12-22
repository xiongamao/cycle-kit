import { useRouter } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  buildGearingShareUrl,
  copyToClipboard,
} from '@/features/gearing/components/GearingToolbar'
import { formatCompactWheel } from '@/features/gearing/components/stage/stageLayout'
import {
  calculateClimbing,
  calculateGearing,
  compareClimbingRelative,
  compareGearingResults,
  decodeGearingFromQuery,
  solveTargetSpeed,
} from '@/features/gearing/domain'
import { useGearingStore } from '@/features/gearing/store/useGearingStore'
import { cn } from '@/lib/cn'
import { toast } from '@/stores/useToastStore'
import { GearingDetailView } from './views/GearingDetailView'
import { GearingQuickView } from './views/GearingQuickView'

export type GearingViewMode = 'quick' | 'detail'

export interface GearingPageProps {
  sharedCfg?: string
  initialView?: GearingViewMode
}

const MODE_BUTTON_CLASS = (active: boolean) =>
  cn(
    'inline-flex h-8 items-center justify-center rounded-lg px-3 font-mono text-[11px] font-semibold leading-none transition-colors duration-150',
    active
      ? 'border-ink bg-ink text-surface shadow-[0_4px_10px_-6px_rgba(17,25,22,0.55)]'
      : 'border border-transparent text-ink-soft hover:border-line hover:text-ink',
  )

export function GearingPage({ sharedCfg, initialView }: GearingPageProps) {
  const { t, i18n } = useTranslation('gearing')
  const router = useRouter({ warn: false }) as ReturnType<typeof useRouter> | undefined
  const language = i18n.resolvedLanguage ?? i18n.language

  const configuration = useGearingStore((state) => state.configuration)
  const baseline = useGearingStore((state) => state.baseline)
  const [viewMode, setViewMode] = useState<GearingViewMode>(initialView ?? 'quick')
  const [targetSpeedInput, setTargetSpeedInput] = useState('')
  const lastAppliedCfgRef = useRef<string | null>(null)

  const result = useMemo(() => calculateGearing(configuration), [configuration])
  const baselineResult = useMemo(
    () => (baseline ? calculateGearing(baseline.configuration) : null),
    [baseline],
  )
  const comparison = useMemo(
    () => (baselineResult ? compareGearingResults(result, baselineResult) : null),
    [result, baselineResult],
  )
  const climbingResult = useMemo(() => calculateClimbing(result), [result])
  const baselineClimbingResult = useMemo(
    () =>
      baselineResult ? calculateClimbing(baselineResult, configuration.climbing) : null,
    [baselineResult, configuration.climbing],
  )
  const climbingRelative = useMemo(
    () =>
      baselineResult
        ? compareClimbingRelative(result, baselineResult, configuration.climbing.gradientPct)
        : null,
    [result, baselineResult, configuration.climbing.gradientPct],
  )
  const targetSpeedSolution = useMemo(() => {
    const trimmed = targetSpeedInput.trim()
    if (!trimmed) return null
    const parsed = Number(trimmed)
    if (!Number.isFinite(parsed) || parsed <= 0) return null
    return solveTargetSpeed(result, parsed, result.config.speedUnit)
  }, [result, targetSpeedInput])

  useEffect(() => {
    document.title = t('page.title')
  }, [t, language])

  useEffect(() => {
    setViewMode(initialView ?? 'quick')
  }, [initialView])

  useEffect(() => {
    if (sharedCfg === undefined) {
      lastAppliedCfgRef.current = null
      return
    }
    if (lastAppliedCfgRef.current === sharedCfg) return
    lastAppliedCfgRef.current = sharedCfg

    const decoded = decodeGearingFromQuery(sharedCfg)
    if (decoded) {
      useGearingStore.getState().loadConfiguration(decoded, { recordHistory: false })
      toast({ message: t('toasts.sharedLoaded'), tone: 'success' })
    } else {
      toast({ message: t('toasts.invalidShare'), tone: 'error' })
    }

    const nextView: GearingViewMode = initialView === 'detail' ? 'detail' : 'quick'
    setViewMode(nextView)
    router?.navigate({
      to: '/gearing',
      search: {
        cfg: undefined,
        view: nextView === 'detail' ? 'detail' : undefined,
      },
      replace: true,
    })
  }, [sharedCfg, t, router, initialView])

  const handleViewChange = (nextView: GearingViewMode) => {
    setViewMode(nextView)
    router?.navigate({
      to: '/gearing',
      search: { view: nextView === 'detail' ? 'detail' : undefined },
      replace: true,
    })
  }

  const handleShareQuick = async () => {
    try {
      const copied = await copyToClipboard(buildGearingShareUrl('quick'))
      toast({
        message: t(copied ? 'toasts.shareLinkCopied' : 'toolbar.errors.shareFailed'),
        tone: copied ? 'success' : 'error',
      })
    } catch {
      toast({ message: t('toolbar.errors.shareFailed'), tone: 'error' })
    }
  }

  const setupSummary = t('stage.topbar.summary', {
    mode: configuration.drivetrainMode,
    rings: configuration.chainrings.join('/'),
    cogs: `${configuration.cogs[0]}-${configuration.cogs[configuration.cogs.length - 1]}`,
    speeds: t('cassette.speedsShort', { count: configuration.cogs.length }),
    wheel: formatCompactWheel(configuration.wheel),
  })

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[1720px] flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
      <section aria-labelledby="gearing-hero-title" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <p className="flex items-center gap-2.5 font-mono text-[11px] font-semibold tracking-[0.2em] text-accent-ink">
            <span
              className="h-[2px] w-6 shrink-0 rounded-full bg-accent-ink"
              aria-hidden="true"
            />
            {t('page.eyebrow')}
          </p>

          <div
            role="group"
            aria-label={t('mode.label')}
            className="inline-flex items-center gap-0.5 rounded-xl border border-line bg-surface/85 p-1 shadow-[0_1px_2px_rgba(17,25,22,0.04)]"
          >
            {(['quick', 'detail'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={viewMode === mode}
                data-part={`mode-${mode}`}
                onClick={() => handleViewChange(mode)}
                className={MODE_BUTTON_CLASS(viewMode === mode)}
              >
                {t(`mode.${mode}`)}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between lg:gap-8">
          <div className="min-w-0">
            <h1
              id="gearing-hero-title"
              className="max-w-3xl text-balance text-[clamp(26px,2.6vw,38px)] font-extrabold leading-[1.08] tracking-[-0.03em] text-ink"
            >
              {t('page.heroTitle')}
              <span className="text-muted">{t('page.heroHighlight')}</span>
            </h1>
            <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-ink-soft sm:text-[15px]">
              {t('page.heroSubtitle')}
            </p>
          </div>

          <span
            data-part="page-setup"
            className="tabular-nums inline-flex min-w-0 max-w-full shrink-0 items-center gap-2 self-start rounded-full border border-line bg-surface px-3 py-1.5 font-mono text-[11px] font-semibold text-ink-soft lg:self-auto"
          >
            <span className="shrink-0 uppercase tracking-[0.12em] text-muted">
              {t('page.setupLabel')}
            </span>
            <span className="truncate text-ink">{setupSummary}</span>
          </span>
        </div>
      </section>

      {viewMode === 'detail' ? (
        <GearingDetailView
          result={result}
          baseline={baselineResult}
          comparison={comparison}
          climbingResult={climbingResult}
          baselineClimbingResult={baselineClimbingResult}
          climbingRelative={climbingRelative}
          targetSpeedInput={targetSpeedInput}
          onTargetSpeedInputChange={setTargetSpeedInput}
          targetSpeedSolution={targetSpeedSolution}
        />
      ) : (
        <GearingQuickView
          result={result}
          baseline={baselineResult}
          comparison={comparison}
          climbingResult={climbingResult}
          baselineClimbingResult={baselineClimbingResult}
          climbingRelative={climbingRelative}
          onOpenDetail={() => handleViewChange('detail')}
          onShareQuick={() => {
            void handleShareQuick()
          }}
        />
      )}
    </div>
  )
}
