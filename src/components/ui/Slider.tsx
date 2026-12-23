import * as SliderPrimitive from '@radix-ui/react-slider'
import { forwardRef, type ComponentPropsWithoutRef, type ElementRef } from 'react'
import { cn } from '@/lib/cn'

type SliderRootProps = ComponentPropsWithoutRef<typeof SliderPrimitive.Root>

export interface SliderProps extends Omit<SliderRootProps, 'className'> {
  className?: string
  trackClassName?: string
  rangeClassName?: string
  thumbClassName?: string
  thumbLabel?: string | string[]
  'aria-label'?: string
  'aria-labelledby'?: string
  ariaValueText?: string
}

export const Slider = forwardRef<ElementRef<typeof SliderPrimitive.Root>, SliderProps>(
  function Slider(
    {
      className,
      trackClassName,
      rangeClassName,
      thumbClassName,
      thumbLabel,
      'aria-label': ariaLabel,
      'aria-labelledby': ariaLabelledBy,
      ariaValueText,
      value,
      defaultValue,
      ...props
    },
    ref,
  ) {
    const thumbs = Array.isArray(value) ? value : Array.isArray(defaultValue) ? defaultValue : [0]

    return (
      <SliderPrimitive.Root
        ref={ref}
        value={value}
        defaultValue={defaultValue}
        className={cn('relative flex h-6 w-full touch-none select-none items-center', className)}
        {...props}
      >
        <SliderPrimitive.Track
          className={cn(
            'relative h-[3px] w-full grow overflow-hidden rounded-full bg-line-strong',
            trackClassName,
          )}
        >
          <SliderPrimitive.Range
            className={cn('absolute h-full rounded-full bg-ink', rangeClassName)}
          />
        </SliderPrimitive.Track>
        {thumbs.map((_, index) => {
          const explicitLabel = Array.isArray(thumbLabel) ? thumbLabel[index] : thumbLabel
          return (
            <SliderPrimitive.Thumb
              key={index}
              aria-label={explicitLabel ?? ariaLabel}
              aria-labelledby={ariaLabelledBy}
              aria-valuetext={ariaValueText}
              className={cn(
                'block size-[18px] rounded-full border-2 border-stage bg-accent shadow-[0_0_0_2px_#ffffff,0_3px_8px_rgba(17,25,22,0.28)] transition-[transform,box-shadow] duration-150 ease-out hover:scale-110 focus-visible:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-frame-blue active:scale-105 disabled:pointer-events-none disabled:opacity-50',
                thumbClassName,
              )}
            />
          )
        })}
      </SliderPrimitive.Root>
    )
  },
)
