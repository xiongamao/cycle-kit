import { create } from 'zustand'

export type ToastTone = 'default' | 'success' | 'error'

export interface ToastItem {
  id: string
  message: string
  tone: ToastTone
  duration: number
}

export interface ToastInput {
  message: string
  tone?: ToastTone
  duration?: number
}

interface ToastStoreState {
  toasts: ToastItem[]
  pushToast: (input: ToastInput) => string
  dismissToast: (id: string) => void
  clearToasts: () => void
}

const DEFAULT_DURATION = 2800
const MAX_VISIBLE_TOASTS = 4
let toastCounter = 0

function nextToastId(): string {
  toastCounter += 1
  return `toast-${Date.now().toString(36)}-${toastCounter}`
}

export const useToastStore = create<ToastStoreState>()((set) => ({
  toasts: [],
  pushToast: (input) => {
    const toast: ToastItem = {
      id: nextToastId(),
      message: input.message,
      tone: input.tone ?? 'default',
      duration: input.duration ?? DEFAULT_DURATION,
    }
    set((state) => ({
      toasts: [...state.toasts.slice(-(MAX_VISIBLE_TOASTS - 1)), toast],
    }))
    return toast.id
  },
  dismissToast: (id) =>
    set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) })),
  clearToasts: () => set({ toasts: [] }),
}))

/** Imperative helper for non-React callers (event handlers, async flows). */
export function toast(input: string | ToastInput): string {
  return useToastStore.getState().pushToast(typeof input === 'string' ? { message: input } : input)
}
