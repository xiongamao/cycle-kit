import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Slider } from '../Slider'

describe('Slider', () => {
  it('forwards aria-label to the focusable thumb', () => {
    render(<Slider aria-label="Saddle height" defaultValue={[50]} min={0} max={100} />)
    const thumb = screen.getByRole('slider', { name: 'Saddle height' })
    expect(thumb).toBeInTheDocument()
    expect(thumb).toHaveAttribute('aria-label', 'Saddle height')
  })

  it('forwards aria-labelledby to the focusable thumb', () => {
    render(
      <>
        <span id="crank-length-label">Crank length</span>
        <Slider aria-labelledby="crank-length-label" defaultValue={[50]} min={0} max={100} />
      </>,
    )
    const thumb = screen.getByRole('slider', { name: 'Crank length' })
    expect(thumb).toBeInTheDocument()
    expect(thumb).toHaveAttribute('aria-labelledby', 'crank-length-label')
  })

  it('lets thumbLabel override aria-label', () => {
    render(
      <Slider
        aria-label="Saddle height"
        thumbLabel="Saddle height in millimetres"
        defaultValue={[50]}
        min={0}
        max={100}
      />,
    )
    expect(
      screen.getByRole('slider', { name: 'Saddle height in millimetres' }),
    ).toBeInTheDocument()
  })
})
