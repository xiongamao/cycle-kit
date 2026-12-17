import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowUpRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/Badge'
import { TOOL_REGISTRY } from '@/tools/registry'

export const Route = createFileRoute('/')({
  component: HubPlaceholderPage,
})

const PLANNED_TOOLS = TOOL_REGISTRY.filter((tool) => tool.status === 'planned')

function HubPlaceholderPage() {
  const { t } = useTranslation('hub')
  const { t: tCommon } = useTranslation('common')

  return (
    <section className="grid flex-1 items-center gap-10 py-6 lg:grid-cols-[1.15fr_0.85fr]">
      <div className="max-w-2xl">
        <p className="flex items-center gap-2 font-mono text-[11px] font-semibold tracking-[0.22em] text-accent-ink">
          <span className="size-1.5 rounded-full bg-accent-ink" aria-hidden="true" />
          {t('eyebrow')}
        </p>
        <h1 className="mt-4 text-4xl font-extrabold leading-[1.08] tracking-tight text-ink sm:text-5xl">
          {t('hero.title')}
          <span className="text-accent-ink">{t('hero.highlight')}</span>
        </h1>
        <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-soft sm:text-lg">
          {t('hero.subtitle')}
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link
            to="/fitting"
            className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-sm font-semibold text-surface shadow-[0_10px_24px_-14px_rgba(17,25,22,0.7)] transition-colors hover:bg-stage-raised"
          >
            {t('featured.cta')}
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
          <Badge variant="live" dot>
            {tCommon('status.live')}
          </Badge>
        </div>
      </div>

      <aside className="rounded-3xl border border-stage-muted/15 bg-stage p-6 text-stage-ink shadow-[0_28px_64px_-34px_rgba(17,25,22,0.7)] sm:p-8">
        <div className="flex items-center justify-between gap-4">
          <span className="font-mono text-[11px] font-semibold tracking-[0.2em] text-stage-muted">
            {t('tools.eyebrow')}
          </span>
          <span className="font-mono text-[11px] font-medium tracking-[0.12em] text-accent">
            {t('tools.title')}
          </span>
        </div>
        <ul className="mt-6 space-y-3">
          {PLANNED_TOOLS.map((tool) => (
            <li
              key={tool.id}
              className="rounded-2xl border border-stage-muted/15 bg-stage-raised p-4"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-bold text-stage-ink">
                  {t(`tools.${tool.id}.title`)}
                </p>
                <Badge variant="stage">{t(`tools.${tool.id}.badge`)}</Badge>
              </div>
              <p className="mt-2 text-[13px] leading-relaxed text-stage-muted">
                {t(`tools.${tool.id}.description`)}
              </p>
            </li>
          ))}
        </ul>
      </aside>
    </section>
  )
}
