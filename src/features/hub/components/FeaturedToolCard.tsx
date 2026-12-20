import { Link } from '@tanstack/react-router'
import { ArrowUpRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/Badge'
import type { LiveToolDefinition } from '@/tools/registry'
import { MiniBikePreview } from './MiniBikePreview'
import { MiniGearingPreview } from './MiniGearingPreview'

const FITTING_CAPABILITY_KEYS = ['live', 'posture', 'drag', 'baseline'] as const
const GEARING_CAPABILITY_KEYS = ['ratio', 'cassette', 'speed', 'baseline'] as const

export interface FeaturedToolCardProps {
  tool: LiveToolDefinition
}

export function FeaturedToolCard({ tool }: FeaturedToolCardProps) {
  const { t } = useTranslation('hub')
  const { t: tCommon } = useTranslation('common')
  const isGearing = tool.id === 'gearing'
  const copyPrefix = isGearing ? 'featuredGearing' : 'featured'
  const capabilityLabels = isGearing
    ? GEARING_CAPABILITY_KEYS.map((key) => t(`featuredGearing.tags.${key}`))
    : FITTING_CAPABILITY_KEYS.map((key) => t(`featured.tags.${key}`))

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
            {t(`${copyPrefix}.subtitle`)}
          </p>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-soft sm:text-[15px]">
            {t(`${copyPrefix}.description`)}
          </p>

          <ul
            aria-label={t(`${copyPrefix}.capabilitiesAriaLabel`)}
            className="mt-6 flex flex-wrap gap-2"
          >
            {capabilityLabels.map((label) => (
              <li
                key={label}
                className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-soft px-3 py-1.5 text-xs font-medium text-ink-soft"
              >
                <span className="size-1.5 rounded-full bg-accent-ink/80" aria-hidden="true" />
                {label}
              </li>
            ))}
          </ul>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              to={tool.to}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-ink px-5 text-sm font-semibold text-surface shadow-[0_10px_24px_-14px_rgba(17,25,22,0.7)] transition-colors hover:bg-stage-raised"
            >
              {t(`${copyPrefix}.cta`)}
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {isGearing ? (
          <MiniGearingPreview className="lg:self-center" />
        ) : (
          <MiniBikePreview className="lg:self-center" />
        )}
      </div>
    </article>
  )
}
