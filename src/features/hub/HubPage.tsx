import { FileJson, Layers, Ruler, ShieldCheck, type LucideIcon } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { TOOL_REGISTRY, isLiveTool, isPlannedTool } from '@/tools/registry'
import { FeaturedToolCard } from './components/FeaturedToolCard'
import { PlannedToolCard } from './components/PlannedToolCard'

type PrincipleKey = 'precision' | 'presets' | 'json' | 'local'

const PRINCIPLES: readonly { key: PrincipleKey; Icon: LucideIcon }[] = [
  { key: 'precision', Icon: Ruler },
  { key: 'presets', Icon: Layers },
  { key: 'json', Icon: FileJson },
  { key: 'local', Icon: ShieldCheck },
]

const LIVE_TOOLS = TOOL_REGISTRY.filter(isLiveTool)
const PLANNED_TOOLS = TOOL_REGISTRY.filter(isPlannedTool)

export function HubPage() {
  const { t, i18n } = useTranslation('hub')
  const { t: tCommon } = useTranslation('common')
  const language = i18n.resolvedLanguage ?? i18n.language
  const liveCount = String(LIVE_TOOLS.length).padStart(2, '0')
  const plannedCount = String(PLANNED_TOOLS.length).padStart(2, '0')

  useEffect(() => {
    document.title = t('documentTitle')
  }, [t, language])

  return (
    <div className="flex flex-1 flex-col gap-12 pb-2 sm:gap-14">
      {/* Editorial hero */}
      <section
        aria-labelledby="hub-hero-title"
        className="grid gap-8 pt-2 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-12"
      >
        <div className="min-w-0">
          <p className="flex items-center gap-3 font-mono text-[11px] font-semibold tracking-[0.22em] text-accent-ink">
            <span className="h-[2px] w-7 shrink-0 rounded-full bg-accent-ink" aria-hidden="true" />
            {t('eyebrow')}
          </p>
          <h1
            id="hub-hero-title"
            className="mt-5 max-w-4xl text-balance text-[clamp(28px,3vw,44px)] font-extrabold leading-[1.06] tracking-[-0.03em] text-ink"
          >
            {t('hero.title')}
            <span className="text-muted">{t('hero.highlight')}</span>
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-ink-soft sm:text-[17px]">
            {t('hero.subtitle')}
          </p>
        </div>

        <aside
          aria-label={t('summary.ariaLabel')}
          className="flex w-full flex-col gap-2.5 lg:w-auto lg:items-end"
        >
          <div className="inline-flex w-full items-center justify-between gap-4 rounded-2xl border border-line bg-surface px-4 py-3 shadow-[0_1px_2px_rgba(17,25,22,0.04)] sm:w-auto sm:justify-start">
            <div className="flex items-baseline gap-2">
              <span className="tabular-nums font-mono text-xl font-bold leading-none text-ink">
                {liveCount}
              </span>
              <span className="font-mono text-[11px] font-semibold tracking-[0.16em] text-good">
                {tCommon('status.live')}
              </span>
            </div>
            <span className="h-5 w-px bg-line" aria-hidden="true" />
            <div className="flex items-baseline gap-2">
              <span className="tabular-nums font-mono text-xl font-bold leading-none text-ink/45">
                {plannedCount}
              </span>
              <span className="font-mono text-[11px] font-semibold tracking-[0.16em] text-muted">
                {tCommon('status.planned')}
              </span>
            </div>
          </div>

          <div className="flex w-full flex-col gap-1 rounded-2xl border border-line/80 bg-surface-soft px-4 py-3 sm:w-auto sm:min-w-[248px]">
            <div className="flex items-center gap-2 font-mono text-[11px] font-semibold leading-none text-ink-soft">
              <span className="relative flex size-1.5" aria-hidden="true">
                <span className="absolute inline-flex size-full rounded-full bg-good/50 motion-safe:animate-ping" />
                <span className="relative inline-flex size-1.5 rounded-full bg-good" />
              </span>
              {t('summary.localBadge')}
            </div>
            <p className="pl-3.5 text-[11px] leading-snug text-muted">{t('summary.localDetail')}</p>
          </div>
        </aside>
      </section>

      {/* Featured live tool */}
      <section aria-label={t('featured.title')} className="flex flex-col gap-5">
        {LIVE_TOOLS.map((tool) => (
          <FeaturedToolCard key={tool.id} tool={tool} />
        ))}
      </section>

      {/* Planned tools roadmap */}
      <section aria-labelledby="hub-tools-title" className="flex flex-col gap-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="flex items-center gap-3 font-mono text-[11px] font-semibold tracking-[0.2em] text-accent-ink">
              <span className="h-[2px] w-6 shrink-0 rounded-full bg-accent-ink" aria-hidden="true" />
              {t('tools.eyebrow')}
            </p>
            <h2
              id="hub-tools-title"
              className="mt-2 text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]"
            >
              {t('tools.title')}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft sm:text-[15px]">
              {t('tools.subtitle')}
            </p>
          </div>
          <span className="inline-flex h-7 w-fit shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface px-3 font-mono text-[11px] font-semibold tracking-[0.12em] text-muted">
            <span className="tabular-nums text-ink-soft">{plannedCount}</span>
            {tCommon('status.planned')}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {PLANNED_TOOLS.map((tool) => (
            <PlannedToolCard key={tool.id} tool={tool} />
          ))}
        </div>
      </section>

      {/* Engineering principles */}
      <section aria-labelledby="hub-principles-title" className="flex flex-col gap-5">
        <div>
          <p className="flex items-center gap-3 font-mono text-[11px] font-semibold tracking-[0.2em] text-accent-ink">
            <span className="h-[2px] w-6 shrink-0 rounded-full bg-accent-ink" aria-hidden="true" />
            {t('principles.eyebrow')}
          </p>
          <h2
            id="hub-principles-title"
            className="mt-2 text-xl font-extrabold tracking-tight text-ink sm:text-2xl"
          >
            {t('principles.title')}
          </h2>
        </div>

        <ul
          aria-label={t('principles.ariaLabel')}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
        >
          {PRINCIPLES.map(({ key, Icon }) => (
            <li
              key={key}
              className="flex items-start gap-3.5 rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(17,25,22,0.03)] sm:p-5"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-surface-soft text-ink">
                <Icon className="size-[18px]" strokeWidth={1.8} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="tabular-nums rounded-md border border-line bg-surface-soft px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none text-accent-ink">
                    {t(`principles.items.${key}.code`)}
                  </span>
                  <h3 className="text-sm font-bold tracking-tight text-ink">
                    {t(`principles.items.${key}.title`)}
                  </h3>
                </div>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-soft">
                  {t(`principles.items.${key}.description`)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
