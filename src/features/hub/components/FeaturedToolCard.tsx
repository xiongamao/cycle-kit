import { Link } from '@tanstack/react-router'
import { ArrowUpRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/Badge'
import type { LiveToolDefinition } from '@/tools/registry'
import { MiniBikePreview } from './MiniBikePreview'

const CAPABILITY_KEYS = ['live', 'posture', 'drag', 'baseline'] as const

export interface FeaturedToolCardProps {
  tool: LiveToolDefinition
}

export function FeaturedToolCard({ tool }: FeaturedToolCardProps) {
  const { t } = useTranslation('hub')
  const { t: tCommon } = useTranslation('common')

  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm transition hover:border-line-strong">
      <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_minmax(340px,1.08fr)] lg:items-center lg:gap-8 lg:p-8">
        <div className="flex min-w-0 flex-col items-start">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="tabular-nums inline-flex h-8 min-w-8 items-center justify-center rounded-lg border border-line bg-surface-soft px-2 font-mono text-xs font-bold leading-none text-ink">
              {tool.index}
            </span>
            <Badge variant="live" dot>
              {tCommon('status.live')}
            </Badge>
          </div>

          <h2 className="mt-5 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            {t(`${tool.i18nKey}.title`)}
          </h2>
          <p className="mt-2 text-sm font-semibold text-ink-soft sm:text-base">
            {t('featured.subtitle')}
          </p>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-soft sm:text-[15px]">
            {t('featured.description')}
          </p>

          <ul
            aria-label={t('featured.capabilitiesAriaLabel')}
            className="mt-6 flex flex-wrap gap-2"
          >
            {CAPABILITY_KEYS.map((key) => (
              <li
                key={key}
                className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-soft px-3 py-1.5 text-xs font-medium text-ink-soft"
              >
                <span className="size-1.5 rounded-full bg-accent-ink/80" aria-hidden="true" />
                {t(`featured.tags.${key}`)}
              </li>
            ))}
          </ul>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              to={tool.to}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-ink px-5 text-sm font-semibold text-surface shadow-[0_10px_24px_-14px_rgba(17,25,22,0.7)] transition-colors hover:bg-stage-raised"
            >
              {t('featured.cta')}
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <MiniBikePreview className="lg:self-center" />
      </div>
    </article>
  )
}
