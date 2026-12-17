import { ArrowLeftRight, Cog, Gauge } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/Badge'
import type { PlannedToolDefinition, PlannedToolId } from '@/tools/registry'

const CARD_META = {
  compare: {
    Icon: ArrowLeftRight,
    tagKeys: [
      'tools.compare.tags.geometry',
      'tools.compare.tags.balance',
      'tools.compare.tags.compare',
    ],
  },
  gearing: {
    Icon: Cog,
    tagKeys: [
      'tools.gearing.tags.ratio',
      'tools.gearing.tags.speed',
      'tools.gearing.tags.cadence',
    ],
  },
  'tire-pressure': {
    Icon: Gauge,
    tagKeys: [
      'tools.tire-pressure.tags.weight',
      'tools.tire-pressure.tags.width',
      'tools.tire-pressure.tags.surface',
    ],
  },
} as const satisfies Record<PlannedToolId, { Icon: typeof ArrowLeftRight; tagKeys: readonly string[] }>

export interface PlannedToolCardProps {
  tool: PlannedToolDefinition
}

export function PlannedToolCard({ tool }: PlannedToolCardProps) {
  const { t } = useTranslation('hub')
  const { t: tCommon } = useTranslation('common')
  const { Icon, tagKeys } = CARD_META[tool.id]

  return (
    <article className="relative flex min-h-[236px] flex-col overflow-hidden rounded-2xl border border-line bg-surface p-5 shadow-sm transition-colors duration-200 hover:border-line-strong sm:p-6">
      <span
        aria-hidden="true"
        className="tabular-nums pointer-events-none absolute -bottom-4 right-2 select-none font-mono text-[68px] font-bold leading-none tracking-[-0.08em] text-ink/[0.05]"
      >
        {tool.index}
      </span>

      <div className="relative flex items-start justify-between gap-3">
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-soft text-ink shadow-[0_1px_2px_rgba(17,25,22,0.04)]">
          <Icon className="size-5" strokeWidth={1.8} aria-hidden="true" />
        </span>
        <Badge variant="planned" dot>
          {tCommon('status.planned')}
        </Badge>
      </div>

      <div className="relative mt-5">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
          {t(`tools.${tool.id}.category`)}
        </p>
        <h3 className="mt-1.5 text-lg font-bold tracking-tight text-ink">
          {t(`tools.${tool.id}.title`)}
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">
          {t(`tools.${tool.id}.description`)}
        </p>
      </div>

      <div className="relative mt-auto pt-5">
        <ul className="flex flex-wrap gap-1.5">
          {tagKeys.map((tagKey) => (
            <li
              key={tagKey}
              className="inline-flex items-center rounded-md border border-line bg-surface-soft px-2 py-1 font-mono text-[11px] font-medium leading-none text-ink-soft"
            >
              {t(tagKey)}
            </li>
          ))}
        </ul>
        <p className="mt-3 font-mono text-[11px] font-medium tracking-[0.08em] text-muted">
          {t(`tools.${tool.id}.meta`)}
        </p>
      </div>
    </article>
  )
}
