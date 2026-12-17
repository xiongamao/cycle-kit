import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

export type BadgeVariant =
  | 'neutral'
  | 'live'
  | 'planned'
  | 'accent'
  | 'good'
  | 'critical'
  | 'stage'

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'border-line bg-surface-soft text-ink-soft',
  live: 'border-accent-ink/20 bg-accent/35 text-accent-ink',
  planned: 'border-line-strong bg-surface text-muted',
  accent: 'border-accent-ink/20 bg-accent text-accent-ink',
  good: 'border-good/20 bg-good/10 text-good',
  critical: 'border-critical/20 bg-critical/10 text-critical',
  stage: 'border-stage-muted/25 bg-stage-raised text-stage-ink',
}

const DOT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-muted',
  live: 'bg-accent-ink',
  planned: 'bg-muted',
  accent: 'bg-accent-ink',
  good: 'bg-good',
  critical: 'bg-critical',
  stage: 'bg-accent',
}

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant
  dot?: boolean
}

export function Badge({
  className,
  variant = 'neutral',
  dot = false,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 font-mono text-[11px] font-semibold leading-none tracking-[0.08em]',
        VARIANT_CLASSES[variant],
        className,
      )}
      {...props}
    >
      {dot ? (
        <span
          className={cn('size-1.5 rounded-full', DOT_CLASSES[variant])}
          aria-hidden="true"
        />
      ) : null}
      {children}
    </span>
  )
}
