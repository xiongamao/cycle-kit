import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '@/i18n'
import { useToastStore } from '@/stores/useToastStore'
import { Toaster } from '../Toaster'

describe('Toaster', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useToastStore.getState().clearToasts()
  })

  afterEach(() => {
    useToastStore.getState().clearToasts()
    vi.useRealTimers()
  })

  it('auto-dismisses after the toast duration', () => {
    render(<Toaster />)
    act(() => {
      useToastStore.getState().pushToast({ message: 'Saved', duration: 1000 })
    })
    expect(screen.getByText('Saved')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(999)
    })
    expect(screen.getByText('Saved')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(screen.queryByText('Saved')).not.toBeInTheDocument()
  })

  it('pauses auto-dismiss while hovered and resumes with remaining time', () => {
    render(<Toaster />)
    act(() => {
      useToastStore.getState().pushToast({ message: 'Hover me', duration: 1000 })
    })
    const row = screen.getByRole('status')

    act(() => {
      vi.advanceTimersByTime(600)
    })
    fireEvent.mouseEnter(row)
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(screen.getByText('Hover me')).toBeInTheDocument()

    fireEvent.mouseLeave(row)
    act(() => {
      vi.advanceTimersByTime(399)
    })
    expect(screen.getByText('Hover me')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(screen.queryByText('Hover me')).not.toBeInTheDocument()
  })

  it('pauses auto-dismiss while focus is inside the toast', () => {
    render(<Toaster />)
    act(() => {
      useToastStore.getState().pushToast({ message: 'Focus me', duration: 1000 })
    })
    const row = screen.getByRole('status')
    const closeButton = screen.getByRole('button')

    act(() => {
      vi.advanceTimersByTime(400)
    })
    act(() => {
      closeButton.focus()
    })
    expect(row.contains(document.activeElement)).toBe(true)
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(screen.getByText('Focus me')).toBeInTheDocument()

    act(() => {
      closeButton.blur()
    })
    act(() => {
      vi.advanceTimersByTime(599)
    })
    expect(screen.getByText('Focus me')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(screen.queryByText('Focus me')).not.toBeInTheDocument()
  })

  it('stays paused while focused even if the pointer leaves', () => {
    render(<Toaster />)
    act(() => {
      useToastStore.getState().pushToast({ message: 'Both', duration: 1000 })
    })
    const row = screen.getByRole('status')
    const closeButton = screen.getByRole('button')

    fireEvent.mouseEnter(row)
    act(() => {
      closeButton.focus()
    })
    fireEvent.mouseLeave(row)
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(screen.getByText('Both')).toBeInTheDocument()

    act(() => {
      closeButton.blur()
    })
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.queryByText('Both')).not.toBeInTheDocument()
  })
})
