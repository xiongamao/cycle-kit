import { ChevronDown } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/Collapsible'

const NOTES = [
  { key: 'saddle', index: '01' },
  { key: 'stem', index: '02' },
  { key: 'headTube', index: '03' },
  { key: 'angles', index: '04' },
] as const

export function ModelNotes() {
  const { t } = useTranslation('fitting')
  const baseId = `model-notes-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const headingId = `${baseId}-heading`

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 id={headingId} className="text-lg font-bold tracking-tight text-ink">
        {t('notes.title')}
      </h2>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {NOTES.map(({ key, index }) => (
          <Collapsible
            key={key}
            defaultOpen
            className="rounded-xl border border-line bg-surface/75 shadow-[0_1px_2px_rgba(17,25,22,0.03)]"
          >
            <CollapsibleTrigger className="group flex w-full items-start justify-between gap-3 rounded-xl px-4 py-3.5 text-left transition-colors hover:bg-surface-soft/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-frame-blue">
              <span className="flex min-w-0 items-start gap-2.5">
                <span className="tabular-nums mt-0.5 shrink-0 font-mono text-xs font-semibold leading-none text-accent-ink">
                  {index}
                </span>
                <span className="text-[13px] font-bold leading-snug text-ink">
                  {t(`notes.${key}.title`)}
                </span>
              </span>
              <ChevronDown
                className="mt-0.5 size-4 shrink-0 text-muted transition-transform duration-200 group-data-[state=open]:rotate-180"
                aria-hidden="true"
              />
            </CollapsibleTrigger>
            <CollapsibleContent className="px-4 pb-4 pl-[3.35rem] pr-5 text-[12px] leading-relaxed text-ink-soft">
              {t(`notes.${key}.body`)}
            </CollapsibleContent>
          </Collapsible>
        ))}
      </div>
    </section>
  )
}
