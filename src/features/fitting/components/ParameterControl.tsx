import { useEffect, useId, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Slider } from '@/components/ui/Slider'
import {
  clampParameter,
  formatParameter,
  getCoupledHeadTubeBounds,
  getParameter,
} from '@/features/fitting/domain'
import type { BikeConfiguration, ControlDescriptor } from '@/features/fitting/domain'
import { useFittingStore } from '@/features/fitting/store/useFittingStore'
import { cn } from '@/lib/cn'

function resolveHeadTubeReference(
  configuration: BikeConfiguration,
  batchStart: { configuration: BikeConfiguration } | null,
  batchOwner: string | null,
): BikeConfiguration {
  const htLenOwnsBatch =
    batchStart !== null &&
    (batchOwner === 'numeric:frame.htLen' || batchOwner === 'slider:frame.htLen')
  return htLenOwnsBatch ? batchStart.configuration : configuration
}

type ControlWithNotePath =
  | 'frame.htLen'
  | 'frame.seatTube'
  | 'saddle.saddleLen'
  | 'saddle.setback'
  | 'cockpit.stemAng'
  | 'cockpit.barReach'
  | 'cockpit.barDrop'
  | 'rider.inseam'
  | 'rider.torso'
  | 'rider.torsoAng'
  | 'rider.upperArm'
  | 'rider.foreArm'

const NUMERIC_DRAFT_PATTERN = /^[+-]?(?:\d+\.?\d*|\.\d+)$/

/** Parse a complete number; partial input like "", "-", or "." returns null. */
function parseNumericDraft(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed || !NUMERIC_DRAFT_PATTERN.test(trimmed)) return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}

export interface ParameterControlProps {
  control: ControlDescriptor
}

export function ParameterControl({ control }: ParameterControlProps) {
  const { t } = useTranslation('fitting')
  const value = useFittingStore((state) => getParameter(state.configuration, control.path))
  const gestureReference = useFittingStore((state) =>
    control.path === 'frame.htLen'
      ? resolveHeadTubeReference(state.configuration, state.batchStart, state.batchOwner)
      : null,
  )
  const setParameterValue = useFittingStore((state) => state.setParameterValue)
  const applyBatchParameters = useFittingStore((state) => state.applyBatchParameters)
  const beginBatch = useFittingStore((state) => state.beginBatch)
  const commitBatch = useFittingStore((state) => state.commitBatch)
  const cancelBatch = useFittingStore((state) => state.cancelBatch)

  const [draft, setDraft] = useState<string | null>(null)
  const draftRef = useRef<string | null>(null)
  const dirtyRef = useRef(false)
  const editedRef = useRef(false)
  const lastAppliedValueRef = useRef<number | null>(null)
  const inputId = `control-${control.path.replace('.', '-')}-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`

  const numericOwner = `numeric:${control.path}`
  const sliderOwner = `slider:${control.path}`
  const isHeadTube = control.path === 'frame.htLen'
  const coupledBounds = gestureReference ? getCoupledHeadTubeBounds(gestureReference) : null
  const isSliderLocked = coupledBounds !== null && coupledBounds.min >= coupledBounds.max
  const sliderMin = coupledBounds && !isSliderLocked ? coupledBounds.min : control.min
  const sliderMax = coupledBounds && !isSliderLocked ? coupledBounds.max : control.max
  const stepPrecision = String(control.step).split('.')[1]?.length ?? 0
  const headAngle = gestureReference ? (gestureReference.frame.hta * Math.PI) / 180 : 0
  const couplingStack = (10 * Math.sin(headAngle)).toFixed(1)
  const couplingReach = (10 * Math.cos(headAngle)).toFixed(1)
  const showCoupledLimit =
    coupledBounds !== null &&
    (coupledBounds.max < control.max || coupledBounds.min > control.min)

  const label = t(`controls.${control.path}.label`)
  const note = control.hasNote
    ? t(`controls.${control.path as ControlWithNotePath}.note`)
    : null
  const formattedValue = formatParameter(value, control.step)

  const clampCandidate = (
    candidate: number,
    bounds: { min: number; max: number } | null = coupledBounds,
  ) => {
    if (!bounds) return clampParameter(control.path, candidate)
    const clamped = Math.min(bounds.max, Math.max(bounds.min, candidate))
    return Number(clamped.toFixed(stepPrecision))
  }

  // If the store value changes from outside this input (preset change, undo/redo,
  // slider drag), drop any local draft so blur never overwrites the newer value.
  useEffect(() => {
    if (draftRef.current === null) return
    if (editedRef.current && lastAppliedValueRef.current === value) return
    draftRef.current = null
    setDraft(null)
    editedRef.current = false
    dirtyRef.current = false
    lastAppliedValueRef.current = null
  }, [value])

  // Never strand an active batch owned by this control, without touching
  // another control's or the stage's batch on unmount.
  useEffect(() => {
    return () => {
      const store = useFittingStore.getState()
      store.commitBatch(numericOwner)
      store.commitBatch(sliderOwner)
    }
  }, [numericOwner, sliderOwner])

  const updateDraft = (next: string | null) => {
    draftRef.current = next
    setDraft(next)
  }

  const applyNumericCandidate = (candidate: number) => {
    const state = useFittingStore.getState()
    const current = getParameter(state.configuration, control.path)
    const bounds = isHeadTube
      ? getCoupledHeadTubeBounds(
          resolveHeadTubeReference(state.configuration, state.batchStart, state.batchOwner),
        )
      : null
    const clamped = clampCandidate(candidate, bounds)
    if (clamped === current) return
    lastAppliedValueRef.current = clamped
    setParameterValue(control.path, candidate, { recordHistory: !dirtyRef.current })
    dirtyRef.current = true
  }

  const handleFocus = () => {
    dirtyRef.current = false
    editedRef.current = false
    lastAppliedValueRef.current = null
    updateDraft(formatParameter(value, control.step))
  }

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextDraft = event.target.value
    editedRef.current = true
    beginBatch(numericOwner)
    updateDraft(nextDraft)
    const parsed = parseNumericDraft(nextDraft)
    if (parsed !== null) applyNumericCandidate(parsed)
  }

  const commitDraft = () => {
    const currentDraft = draftRef.current
    if (currentDraft !== null && editedRef.current) {
      const parsed = parseNumericDraft(currentDraft)
      if (parsed !== null) applyNumericCandidate(parsed)
    }
    updateDraft(null)
    dirtyRef.current = false
    editedRef.current = false
    lastAppliedValueRef.current = null
    commitBatch(numericOwner)
  }

  const handleBlur = () => {
    commitDraft()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      commitDraft()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      updateDraft(null)
      dirtyRef.current = false
      editedRef.current = false
      lastAppliedValueRef.current = null
      cancelBatch(numericOwner)
      event.currentTarget.blur()
    }
  }

  const handleSliderValueChange = (next: number[]) => {
    if (isSliderLocked) return
    const nextValue = next[0]
    if (typeof nextValue !== 'number' || !Number.isFinite(nextValue)) return
    const store = useFittingStore.getState()
    if (store.batchStart && store.batchOwner === sliderOwner) {
      applyBatchParameters([{ path: control.path, value: nextValue }])
    } else {
      setParameterValue(control.path, nextValue)
    }
  }

  const handleSliderCommit = (next: number[]) => {
    if (isSliderLocked) return
    const nextValue = next[0]
    if (typeof nextValue === 'number' && Number.isFinite(nextValue)) {
      const initialStore = useFittingStore.getState()
      if (initialStore.batchStart && initialStore.batchOwner === sliderOwner) {
        applyBatchParameters([{ path: control.path, value: nextValue }])
      }
      const state = useFittingStore.getState()
      const bounds = isHeadTube
        ? getCoupledHeadTubeBounds(
            resolveHeadTubeReference(state.configuration, state.batchStart, state.batchOwner),
          )
        : null
      const current = getParameter(state.configuration, control.path)
      if (clampCandidate(nextValue, bounds) !== current) {
        setParameterValue(control.path, nextValue)
      }
    }
    commitBatch(sliderOwner)
  }

  const handleSliderPointerEnd = () => {
    commitBatch(sliderOwner)
  }

  return (
    <div className="py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <label htmlFor={inputId} className="block text-[13px] font-medium leading-snug text-ink">
            {label}
          </label>
          {note ? <p className="mt-0.5 text-[11px] leading-snug text-muted">{note}</p> : null}
          {isHeadTube && coupledBounds ? (
            <div className="mt-1 space-y-0.5 text-[11px] leading-snug text-muted">
              <p data-part="htlen-coupling-hint">
                {t('controls.frame.htLen.coupling', {
                  stack: couplingStack,
                  reach: couplingReach,
                })}
              </p>
              {showCoupledLimit ? (
                <p data-part="htlen-coupling-limit">
                  {t('controls.frame.htLen.limit', {
                    min: formatParameter(coupledBounds.min, 1),
                    max: formatParameter(coupledBounds.max, 1),
                  })}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <input
            id={inputId}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            value={draft ?? formattedValue}
            onFocus={handleFocus}
            onChange={handleChange}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            className="h-8 w-[72px] rounded-lg border border-line bg-surface-soft px-2 text-right font-mono text-[13px] font-semibold tabular-nums text-ink transition-colors hover:border-line-strong focus:border-ink/40 focus:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-frame-blue"
          />
          <span className="min-w-5 font-mono text-[11px] text-muted">{control.unit}</span>
        </div>
      </div>

      <div className="mt-2.5">
        <Slider
          aria-label={label}
          min={sliderMin}
          max={sliderMax}
          step={control.step}
          value={[value]}
          disabled={isSliderLocked}
          onPointerDown={() => {
            if (!isSliderLocked) beginBatch(sliderOwner)
          }}
          onPointerUp={handleSliderPointerEnd}
          onPointerCancel={handleSliderPointerEnd}
          onLostPointerCapture={handleSliderPointerEnd}
          onValueChange={handleSliderValueChange}
          onValueCommit={handleSliderCommit}
        />
      </div>

      {control.options && control.options.length > 0 ? (
        <div className="mt-2 grid grid-cols-4 gap-1.5">
          {control.options.map((option) => {
            const active = Math.abs(value - option) < 1e-9
            return (
              <button
                key={option}
                type="button"
                aria-pressed={active}
                onClick={() => setParameterValue(control.path, option)}
                className={cn(
                  'inline-flex h-8 items-center justify-center rounded-lg border px-2 font-mono text-xs font-semibold tabular-nums leading-none transition-colors duration-150',
                  active
                    ? 'border-ink bg-ink text-surface shadow-[0_4px_10px_-6px_rgba(17,25,22,0.55)]'
                    : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink',
                )}
              >
                {formatParameter(option, control.step)}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
