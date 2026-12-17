import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'stage' | 'accent'
export type ButtonSize = 'sm' | 'md' | 'icon'

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-ink text-surface shadow-[0_1px_0_rgba(255,255,255,0.08)_inset,0_10px_22px_-14px_rgba(17,25,22,0.6)] hover:bg-stage-raised active:bg-stage',
  secondary:
    'border border-line-strong bg-surface text-ink shadow-[0_1px_2px_rgba(17,25,22,0.06)] hover:border-ink/30 hover:bg-surface-soft active:bg-line/40',
  ghost: 'text-ink-soft hover:bg-ink/5 hover:text-ink active:bg-ink/10',
  stage:
    'border border-stage-muted/25 bg-stage-raised text-stage-ink hover:border-accent/45 hover:bg-stage active:bg-stage',
  accent:
    'border border-accent-ink/20 bg-accent text-accent-ink shadow-[0_1px_0_rgba(255,255,255,0.5)_inset,0_10px_22px_-14px_rgba(72,101,15,0.55)] hover:brightness-[1.04] active:brightness-95',
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 gap-1.5 rounded-lg px-3 text-xs',
  md: 'h-10 gap-2 rounded-xl px-4 text-sm',
  icon: 'size-10 rounded-xl',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = 'primary', size = 'md', type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap font-semibold leading-none transition-[background-color,border-color,color,box-shadow,filter,transform] duration-150 ease-out active:scale-[0.985] disabled:pointer-events-none disabled:opacity-45',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    />
  )
})
