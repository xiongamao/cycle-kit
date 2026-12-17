import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'

export interface BrandMarkProps {
  className?: string
  wordmarkClassName?: string
}

export function BrandMark({ className, wordmarkClassName }: BrandMarkProps) {
  const { t } = useTranslation()
  const [brandLeft, brandRight] = t('brand.name').split('/')

  return (
    <span className={cn('inline-flex min-w-0 items-center gap-3', className)}>
      <span
        className="relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-[14px] bg-stage text-accent shadow-[0_8px_20px_-12px_rgba(17,25,22,0.7)]"
        aria-hidden="true"
      >
        <svg viewBox="0 0 42 42" className="size-7" fill="none">
          <g
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M8 28 17 11h9l8 17M12 23h18M17 11l5 17" />
            <circle cx="8" cy="30" r="5" />
            <circle cx="34" cy="30" r="5" />
          </g>
          <path d="M15.5 11h7" stroke="#e76624" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      </span>
      <span className={cn('flex min-w-0 flex-col leading-none', wordmarkClassName)}>
        <span className="whitespace-nowrap text-[15px] font-extrabold tracking-[0.12em] text-ink">
          {brandLeft}
          <span className="mx-0.5 text-accent-ink">/</span>
          {brandRight}
        </span>
        <span className="mt-1.5 whitespace-nowrap font-mono text-[11px] font-medium tracking-[0.18em] text-muted">
          {t('brand.subtitle')}
        </span>
      </span>
    </span>
  )
}
