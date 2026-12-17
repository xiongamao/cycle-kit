import { CircleAlert, CircleCheck, Info, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'
import { useToastStore, type ToastItem } from '@/stores/useToastStore'

const TONE_ICON = {
  default: Info,
  success: CircleCheck,
  error: CircleAlert,
} as const

const TONE_CLASS = {
  default: 'text-stage-muted',
  success: 'text-accent',
  error: 'text-[#ff9b9b]',
} as const

function ToastRow({ toast }: { toast: ToastItem }) {
  const { t } = useTranslation()
  const dismissToast = useToastStore((state) => state.dismissToast)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const paused = hovered || focused
  const remainingRef = useRef(toast.duration)
  const startedAtRef = useRef(0)
  const Icon = TONE_ICON[toast.tone]

  useEffect(() => {
    if (paused) return
    startedAtRef.current = Date.now()
    const timer = window.setTimeout(() => dismissToast(toast.id), remainingRef.current)
    return () => {
      window.clearTimeout(timer)
      remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAtRef.current))
    }
  }, [paused, dismissToast, toast.id])

  return (
    <div
      role={toast.tone === 'error' ? 'alert' : 'status'}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false)
      }}
      className="pointer-events-auto flex max-w-md items-start gap-3 rounded-2xl border border-stage-muted/20 bg-stage px-4 py-3 text-sm font-medium leading-snug text-stage-ink shadow-[0_22px_54px_-20px_rgba(17,25,22,0.8)] animate-toast-in"
    >
      <Icon
        className={cn('mt-0.5 size-4 shrink-0', TONE_CLASS[toast.tone])}
        aria-hidden="true"
      />
      <p className="min-w-0 flex-1 break-words">{toast.message}</p>
      <button
        type="button"
        onClick={() => dismissToast(toast.id)}
        aria-label={t('actions.close')}
        className="-mr-1 -mt-1 grid size-7 shrink-0 place-items-center rounded-lg text-stage-muted transition-colors hover:bg-stage-raised hover:text-stage-ink"
      >
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  )
}

export function Toaster() {
  const toasts = useToastStore((state) => state.toasts)
  if (toasts.length === 0) return null

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed inset-x-0 bottom-5 z-[70] flex flex-col items-center gap-2 px-4 sm:bottom-7"
    >
      {toasts.map((toast) => (
        <ToastRow key={toast.id} toast={toast} />
      ))}
    </div>
  )
}
