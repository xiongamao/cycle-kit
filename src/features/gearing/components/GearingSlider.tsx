import { useEffect } from 'react'
import { Slider } from '@/components/ui/Slider'
import { useGearingStore } from '@/features/gearing/store/useGearingStore'

export interface GearingSliderProps {
  owner: string
  value: number
  min: number
  max: number
  step?: number
  ariaLabel: string
  ariaValueText?: string
  onApply: (value: number) => void
  disabled?: boolean
  className?: string
}

export function GearingSlider({
  owner,
  value,
  min,
  max,
  step = 1,
  ariaLabel,
  ariaValueText,
  onApply,
  disabled = false,
  className,
}: GearingSliderProps) {
  useEffect(() => {
    return () => {
      useGearingStore.getState().commitBatch(owner)
    }
  }, [owner])

  const handleValueChange = (next: number[]) => {
    const nextValue = next[0]
    if (typeof nextValue !== 'number' || !Number.isFinite(nextValue)) return
    onApply(nextValue)
  }

  const handleValueCommit = (next: number[]) => {
    const nextValue = next[0]
    if (typeof nextValue === 'number' && Number.isFinite(nextValue)) {
      onApply(nextValue)
    }
    useGearingStore.getState().commitBatch(owner)
  }

  const handlePointerEnd = () => {
    useGearingStore.getState().commitBatch(owner)
  }

  return (
    <Slider
      aria-label={ariaLabel}
      ariaValueText={ariaValueText}
      className={className}
      min={min}
      max={max}
      step={step}
      value={[value]}
      disabled={disabled}
      onPointerDown={() => useGearingStore.getState().beginBatch(owner)}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onLostPointerCapture={handlePointerEnd}
      onValueChange={handleValueChange}
      onValueCommit={handleValueCommit}
    />
  )
}
