import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from 'react'
import { cn } from '@/lib/cn'

const NUMERIC_DRAFT_PATTERN = /^[+-]?(?:\d+\.?\d*|\.\d+)$/

function parseNumericDraft(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed || !NUMERIC_DRAFT_PATTERN.test(trimmed)) return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}

function formatNumericValue(value: number): string {
  if (!Number.isFinite(value)) return ''
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)))
}

export interface GearingNumberInputProps {
  value: number
  onCommit: (value: number) => void
  ariaLabel: string
  id?: string
  className?: string
  disabled?: boolean
  min?: number
  max?: number
  title?: string
}

/**
 * Draft-based numeric input shared by gearing controls. Local drafts only
 * commit on blur or Enter, Escape restores the store value, and an untouched
 * focus/blur cycle can never overwrite an external store update.
 */
export function GearingNumberInput({
  value,
  onCommit,
  ariaLabel,
  id,
  className,
  disabled = false,
  min,
  max,
  title,
}: GearingNumberInputProps) {
  const generatedId = useId()
  const inputId = id ?? `gearing-number-${generatedId.replace(/[^a-zA-Z0-9_-]/g, '')}`
  const [draft, setDraft] = useState<string | null>(null)
  const draftRef = useRef<string | null>(null)
  const editedRef = useRef(false)

  const updateDraft = (next: string | null) => {
    draftRef.current = next
    setDraft(next)
  }

  // External store changes (preset load, undo, sibling input) drop a stale draft.
  useEffect(() => {
    if (draftRef.current === null) return
    draftRef.current = null
    setDraft(null)
    editedRef.current = false
  }, [value])

  const commitDraft = () => {
    const currentDraft = draftRef.current
    if (currentDraft !== null && editedRef.current) {
      const parsed = parseNumericDraft(currentDraft)
      if (parsed !== null) onCommit(parsed)
    }
    updateDraft(null)
    editedRef.current = false
  }

  const handleFocus = () => {
    editedRef.current = false
    updateDraft(formatNumericValue(value))
  }

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    editedRef.current = true
    updateDraft(event.target.value)
  }

  const handleBlur = () => {
    commitDraft()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (event.key === 'Enter') {
      event.preventDefault()
      commitDraft()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      updateDraft(null)
      editedRef.current = false
      event.currentTarget.blur()
    }
  }

  return (
    <input
      id={inputId}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      spellCheck={false}
      aria-label={ariaLabel}
      title={title}
      disabled={disabled}
      data-min={min}
      data-max={max}
      value={draft ?? formatNumericValue(value)}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      className={cn(
        'h-8 w-full min-w-0 rounded-lg border border-line bg-surface-soft px-2 text-right font-mono text-[12px] font-semibold tabular-nums text-ink transition-colors hover:border-line-strong focus:border-ink/40 focus:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-frame-blue disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
    />
  )
}
