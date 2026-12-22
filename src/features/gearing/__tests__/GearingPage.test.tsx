import { RouterProvider, createMemoryHistory, createRouter } from '@tanstack/react-router'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster } from '@/components/ui/Toaster'
import {
  DEFAULT_GEARING_CONFIG,
  cloneGearingConfig,
  decodeGearingFromQuery,
  encodeGearingToQuery,
  normalizeGearingConfig,
} from '@/features/gearing/domain'
import i18n from '@/i18n'
import { routeTree } from '@/routeTree.gen'
import {
  GEARING_STORE_KEY,
  getInitialGearingState,
  useGearingStore,
} from '@/features/gearing/store/useGearingStore'
import { useToastStore } from '@/stores/useToastStore'
import { GearingPage, type GearingPageProps } from '../GearingPage'

function resetAll() {
  localStorage.removeItem(GEARING_STORE_KEY)
  useGearingStore.setState(getInitialGearingState())
  useToastStore.getState().clearToasts()
  localStorage.removeItem(GEARING_STORE_KEY)
}

function g(key: string, options?: Record<string, unknown>): string {
  return String(i18n.t(key, { ns: 'gearing', ...options } as never))
}

function renderPage(props: GearingPageProps = {}) {
  return render(
    <>
      <GearingPage {...props} />
      <Toaster />
    </>,
  )
}

function renderRoute(initialUrl: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialUrl] }),
  })
  render(<RouterProvider router={router} />)
  return router
}

describe('GearingPage', () => {
  beforeEach(async () => {
    resetAll()
    await i18n.changeLanguage('zh-CN')
  })

  afterEach(async () => {
    resetAll()
    await i18n.changeLanguage('zh-CN')
  })

  it('renders quick mode by default with localized title, studio-first DOM order and quick actions', () => {
    const { container } = renderPage()

    expect(
      screen.getByRole('heading', { level: 1, name: /把每一档齿比/ }),
    ).toBeInTheDocument()
    expect(document.title).toBe('Cycle Kit — 齿比与速度')
    expect(screen.getByRole('button', { name: g('mode.quick') })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', { name: g('mode.detail') })).toHaveAttribute(
      'aria-pressed',
      'false',
    )

    const actions = screen.getByRole('group', { name: g('quick.actionsAriaLabel') })
    expect(within(actions).getByRole('button', { name: g('quick.share') })).toBeInTheDocument()
    expect(within(actions).getByRole('button', { name: g('quick.reset') })).toBeInTheDocument()
    expect(
      within(actions).getByRole('button', { name: g('quick.openDetail') }),
    ).toBeInTheDocument()

    expect(container.querySelector('svg[viewBox="0 0 1160 344"]')).not.toBeNull()
    expect(container.querySelectorAll('[data-metric]')).toHaveLength(4)
    expect(screen.queryByRole('toolbar')).not.toBeInTheDocument()

    const studio = container.querySelector('[data-part="quick-studio"]')
    const panel = container.querySelector('[data-part="quick-panel"]')
    expect(studio).not.toBeNull()
    expect(panel).not.toBeNull()
    if (!studio || !panel) return
    expect(
      studio.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(studio.className).toContain('lg:col-start-2')
    expect(panel.className).toContain('lg:col-start-1')
    expect(container.querySelector('[data-part="page-setup"]')?.textContent).toContain('50/34')
  })

  it('switches between quick and detail modes while preserving live store configuration and studio-first order', () => {
    const { container } = renderPage()
    act(() => {
      useGearingStore.getState().setCadence(100)
      useGearingStore.getState().setCogs([11, 12, 13, 15])
    })

    fireEvent.click(screen.getByRole('button', { name: g('quick.openDetail') }))
    expect(screen.getByRole('button', { name: g('mode.detail') })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('toolbar', { name: g('toolbar.ariaLabel') })).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 2, name: g('matrix.title') }),
    ).toBeInTheDocument()
    expect(useGearingStore.getState().configuration.cadenceRpm).toBe(100)
    expect(useGearingStore.getState().configuration.cogs).toEqual([11, 12, 13, 15])

    const studio = container.querySelector('[data-part="detail-studio"]')
    const panel = container.querySelector('[data-part="detail-panel"]')
    expect(studio).not.toBeNull()
    expect(panel).not.toBeNull()
    if (!studio || !panel) return
    expect(
      studio.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(studio.className).toContain('lg:col-start-2')
    expect(panel.className).toContain('lg:col-start-1')

    fireEvent.click(screen.getByRole('button', { name: g('mode.quick') }))
    expect(screen.getByRole('button', { name: g('mode.quick') })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.queryByRole('toolbar')).not.toBeInTheDocument()
    expect(useGearingStore.getState().configuration.cadenceRpm).toBe(100)
    expect(useGearingStore.getState().configuration.cogs).toEqual([11, 12, 13, 15])
  })

  it('opens directly in detail mode when the ?view=detail route search is present', async () => {
    const router = renderRoute('/gearing?view=detail')
    expect(
      await screen.findByRole('toolbar', { name: g('toolbar.ariaLabel') }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: g('mode.detail') })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(document.title).toBe('Cycle Kit — 齿比与速度')
    expect((router.state.location.search as { view?: string }).view).toBe('detail')

    fireEvent.click(screen.getByRole('button', { name: g('mode.quick') }))
    expect(
      await screen.findByRole('group', { name: g('quick.actionsAriaLabel') }),
    ).toBeInTheDocument()
    await waitFor(() => {
      expect((router.state.location.search as { view?: string }).view).toBeUndefined()
    })

    fireEvent.click(screen.getByRole('button', { name: g('mode.detail') }))
    await waitFor(() => {
      expect((router.state.location.search as { view?: string }).view).toBe('detail')
    })
  })

  it('consumes valid ?cfg= with replace navigation while preserving view', async () => {
    const sharedConfig = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    sharedConfig.drivetrainMode = '1x'
    sharedConfig.chainrings = [48]
    sharedConfig.cogs = [10, 12, 52]
    sharedConfig.wheel = { rimId: '650b', tireWidthMm: 47, customCircumferenceMm: null }
    sharedConfig.cadenceRpm = 95
    const encoded = encodeGearingToQuery(sharedConfig)
    const router = renderRoute(`/gearing?cfg=${encoded}&view=detail`)

    expect(await screen.findByText(g('toasts.sharedLoaded'))).toBeInTheDocument()
    expect(useGearingStore.getState().configuration).toEqual(
      normalizeGearingConfig(sharedConfig, DEFAULT_GEARING_CONFIG),
    )
    expect(useGearingStore.getState().past).toHaveLength(0)
    expect(screen.getByRole('button', { name: g('mode.detail') })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/gearing')
      const search = router.state.location.search as { cfg?: string; view?: string }
      expect(search.cfg).toBeUndefined()
      expect(search.view).toBe('detail')
      expect(router.state.location.href).not.toContain('cfg=')
    })
    expect(router.history.length).toBe(1)
    expect(document.title).toBe('Cycle Kit — 齿比与速度')
  })

  it('consumes invalid ?cfg= with replace navigation after rejection', async () => {
    const router = renderRoute('/gearing?cfg=!!!not-valid!!!')
    expect(await screen.findByText(g('toasts.invalidShare'))).toBeInTheDocument()
    expect(useGearingStore.getState().configuration).toEqual(DEFAULT_GEARING_CONFIG)
    await waitFor(() => {
      const search = router.state.location.search as { cfg?: string }
      expect(search.cfg).toBeUndefined()
      expect(router.state.location.href).not.toContain('cfg=')
    })
    expect(router.history.length).toBe(1)
  })

  it('preserves incoming detail view when consuming cfg on same-route navigation from quick mode', async () => {
    const sharedConfig = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    sharedConfig.drivetrainMode = '1x'
    sharedConfig.chainrings = [48]
    sharedConfig.cogs = [10, 12, 52]
    const encoded = encodeGearingToQuery(sharedConfig)
    const router = renderRoute('/gearing')

    expect(
      await screen.findByRole('button', { name: g('mode.quick') }),
    ).toHaveAttribute('aria-pressed', 'true')

    await act(async () => {
      await router.navigate({
        to: '/gearing',
        search: { cfg: encoded, view: 'detail' },
      })
    })

    expect(await screen.findByText(g('toasts.sharedLoaded'))).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByRole('button', { name: g('mode.detail') })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      expect(screen.getByRole('toolbar', { name: g('toolbar.ariaLabel') })).toBeInTheDocument()
    })
    expect(useGearingStore.getState().configuration.drivetrainMode).toBe('1x')
    expect(useGearingStore.getState().configuration.chainrings).toEqual([48])

    await waitFor(() => {
      const search = router.state.location.search as { cfg?: string; view?: string }
      expect(search.cfg).toBeUndefined()
      expect(search.view).toBe('detail')
      expect(router.state.location.href).not.toContain('cfg=')
    })
  })

  it('falls back to quick mode when navigating from detail to cfg without an incoming view', async () => {
    const sharedConfig = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    sharedConfig.cadenceRpm = 95
    sharedConfig.cogs = [11, 12, 13, 15]
    const encoded = encodeGearingToQuery(sharedConfig)
    const router = renderRoute('/gearing?view=detail')

    expect(
      await screen.findByRole('toolbar', { name: g('toolbar.ariaLabel') }),
    ).toBeInTheDocument()

    await act(async () => {
      await router.navigate({
        to: '/gearing',
        search: { cfg: encoded },
      })
    })

    expect(await screen.findByText(g('toasts.sharedLoaded'))).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByRole('button', { name: g('mode.quick') })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      expect(screen.queryByRole('toolbar')).not.toBeInTheDocument()
    })
    expect(useGearingStore.getState().configuration.cadenceRpm).toBe(95)
    expect(useGearingStore.getState().configuration.cogs).toEqual([11, 12, 13, 15])

    await waitFor(() => {
      const search = router.state.location.search as { cfg?: string; view?: string }
      expect(search.cfg).toBeUndefined()
      expect(search.view).toBeUndefined()
      expect(router.state.location.href).not.toContain('cfg=')
      expect(router.state.location.href).not.toContain('view=detail')
    })
  })

  it('safely rejects a JSON-parsed object cfg with a null toString without throwing', async () => {
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({
        initialEntries: ['/gearing?cfg=%7B%22toString%22%3Anull%7D'],
      }),
    })
    render(<RouterProvider router={router} />)

    expect(await screen.findByText(g('toasts.invalidShare'))).toBeInTheDocument()
    expect(useGearingStore.getState().configuration).toEqual(DEFAULT_GEARING_CONFIG)
    await waitFor(() => {
      const search = router.state.location.search as { cfg?: string }
      expect(search.cfg).toBeUndefined()
      expect(router.state.location.href).not.toContain('cfg=')
    })
    expect(router.history.length).toBe(1)
  })

  it.each([
    ['empty cfg', '/gearing?cfg='],
    ['numeric coerced cfg', '/gearing?cfg=123'],
  ])('rejects %s as an invalid share and replace-clears cfg', async (_label, url) => {
    const router = renderRoute(url)
    expect(await screen.findByText(g('toasts.invalidShare'))).toBeInTheDocument()
    expect(useGearingStore.getState().configuration).toEqual(DEFAULT_GEARING_CONFIG)
    await waitFor(() => {
      const search = router.state.location.search as { cfg?: string }
      expect(search.cfg).toBeUndefined()
      expect(router.state.location.href).not.toContain('cfg=')
    })
    expect(router.history.length).toBe(1)
  })

  it('builds clean share links ignoring outer query strings, adding view=detail only in detail mode', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    const previousUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`
    window.history.replaceState(
      {},
      '',
      '/cycle-kit/gearing-page?campaign=spring&utm_source=test#/gearing',
    )

    try {
      const detail = renderPage({ initialView: 'detail' })
      act(() => {
        useGearingStore.getState().setCogs([11, 12, 13, 15])
      })
      const expectedEncoded = encodeGearingToQuery(useGearingStore.getState().configuration)

      fireEvent.click(
        within(screen.getByRole('toolbar')).getByRole('button', {
          name: g('toolbar.shareLink'),
        }),
      )
      expect(await screen.findByText(g('toasts.shareLinkCopied'))).toBeInTheDocument()
      expect(writeText).toHaveBeenCalledTimes(1)
      const detailUrl = writeText.mock.calls[0][0] as string
      expect(detailUrl).toBe(
        `${window.location.origin}/cycle-kit/gearing-page#/gearing?cfg=${encodeURIComponent(expectedEncoded)}&view=detail`,
      )
      expect(detailUrl).not.toContain('campaign')
      expect(detailUrl).not.toContain('utm_source')
      const encodedFromUrl = detailUrl.split('?cfg=')[1].split('&')[0]
      expect(decodeGearingFromQuery(encodedFromUrl)?.cogs).toEqual([11, 12, 13, 15])
      detail.unmount()

      writeText.mockClear()
      useToastStore.getState().clearToasts()
      const quick = renderPage({ initialView: 'quick' })
      fireEvent.click(
        within(screen.getByRole('group', { name: g('quick.actionsAriaLabel') })).getByRole(
          'button',
          { name: g('quick.share') },
        ),
      )
      expect(await screen.findByText(g('toasts.shareLinkCopied'))).toBeInTheDocument()
      const quickUrl = writeText.mock.calls[0][0] as string
      expect(quickUrl).toBe(
        `${window.location.origin}/cycle-kit/gearing-page#/gearing?cfg=${encodeURIComponent(expectedEncoded)}`,
      )
      expect(quickUrl).not.toContain('view=detail')
      quick.unmount()
    } finally {
      Reflect.deleteProperty(navigator, 'clipboard')
      window.history.replaceState({}, '', previousUrl)
    }
  })

  it('supports undo/redo shortcuts and buttons while ignoring inputs and IME composition', () => {
    const { container } = renderPage({ initialView: 'detail' })
    const toolbar = screen.getByRole('toolbar', { name: g('toolbar.ariaLabel') })
    const undoButton = within(toolbar).getByRole('button', { name: g('toolbar.undo') })
    const redoButton = within(toolbar).getByRole('button', { name: g('toolbar.redo') })
    expect(undoButton).toBeDisabled()
    expect(redoButton).toBeDisabled()

    act(() => {
      useGearingStore.getState().setCogs([11, 12, 13, 15])
    })
    expect(undoButton).not.toBeDisabled()
    fireEvent.click(undoButton)
    expect(useGearingStore.getState().configuration.cogs).toEqual(DEFAULT_GEARING_CONFIG.cogs)
    expect(redoButton).not.toBeDisabled()
    fireEvent.click(redoButton)
    expect(useGearingStore.getState().configuration.cogs).toEqual([11, 12, 13, 15])

    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })
    expect(useGearingStore.getState().configuration.cogs).toEqual(DEFAULT_GEARING_CONFIG.cogs)
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true, shiftKey: true })
    expect(useGearingStore.getState().configuration.cogs).toEqual([11, 12, 13, 15])
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })
    fireEvent.keyDown(window, { key: 'y', ctrlKey: true })
    expect(useGearingStore.getState().configuration.cogs).toEqual([11, 12, 13, 15])

    const historyBeforeInput = useGearingStore.getState().past.length
    const input = container.querySelector(
      '[data-part="detail-panel"] input[type="text"]',
    ) as HTMLInputElement | null
    expect(input).not.toBeNull()
    if (input) {
      act(() => input.focus())
      fireEvent.keyDown(input, { key: 'z', ctrlKey: true })
      expect(useGearingStore.getState().configuration.cogs).toEqual([11, 12, 13, 15])
      expect(useGearingStore.getState().past).toHaveLength(historyBeforeInput)
      act(() => input.blur())
    }

    const composingUndo = new KeyboardEvent('keydown', {
      key: 'z',
      ctrlKey: true,
      isComposing: true,
      bubbles: true,
      cancelable: true,
    })
    act(() => {
      window.dispatchEvent(composingUndo)
    })
    expect(useGearingStore.getState().configuration.cogs).toEqual([11, 12, 13, 15])

    const imeKeyCodeUndo = new KeyboardEvent('keydown', {
      key: 'z',
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    })
    Object.defineProperty(imeKeyCodeUndo, 'keyCode', { value: 229 })
    act(() => {
      window.dispatchEvent(imeKeyCodeUndo)
    })
    expect(useGearingStore.getState().configuration.cogs).toEqual([11, 12, 13, 15])
  })

  it('marks the hidden JSON import input as non-focusable and aria-hidden', () => {
    const { container } = renderPage({ initialView: 'detail' })
    const fileInput = container.querySelector('input[type="file"]')
    expect(fileInput).not.toBeNull()
    expect(fileInput).toHaveAttribute('tabindex', '-1')
    expect(fileInput).toHaveAttribute('aria-hidden', 'true')
    expect(fileInput).toHaveAttribute('accept', 'application/json,.json')
  })

  it('pins and clears the Baseline B end-to-end with toolbar, stage, metrics and toasts', async () => {
    const { container } = renderPage({ initialView: 'detail' })
    const toolbar = screen.getByRole('toolbar', { name: g('toolbar.ariaLabel') })
    const pinButton = within(toolbar).getByRole('button', { name: g('toolbar.pinCompare') })

    fireEvent.click(pinButton)
    expect(await screen.findByText(g('toasts.baselinePinned'))).toBeInTheDocument()
    expect(useGearingStore.getState().baseline).not.toBeNull()
    expect(
      within(toolbar).getByRole('button', { name: g('toolbar.clearCompare') }),
    ).toHaveAttribute('aria-pressed', 'true')
    expect(container.querySelector('[data-part="baseline-badge"]')).not.toBeNull()
    expect(container.querySelectorAll('[data-part^="metric-delta-"]')).toHaveLength(4)

    act(() => {
      useGearingStore.getState().setCogs([11, 12, 13, 15])
    })
    expect(container.querySelectorAll('[data-part^="metric-delta-"]')).toHaveLength(4)

    fireEvent.click(
      within(toolbar).getByRole('button', { name: g('toolbar.clearCompare') }),
    )
    expect(await screen.findByText(g('toasts.baselineCleared'))).toBeInTheDocument()
    expect(useGearingStore.getState().baseline).toBeNull()
    expect(
      within(toolbar).getByRole('button', { name: g('toolbar.pinCompare') }),
    ).toHaveAttribute('aria-pressed', 'false')
    expect(container.querySelector('[data-part="baseline-badge"]')).toBeNull()
    expect(container.querySelectorAll('[data-part^="metric-delta-"]')).toHaveLength(0)
  })

  it('switches into climbing view in quick and detail modes and round-trips climbing cfg links', async () => {
    const { container } = renderPage({ initialView: 'quick' })
    expect(container.querySelector('[data-part="climbing-breakdown"]')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: g('stage.views.climbing') }))
    expect(container.querySelector('[data-layer="climbing"]')).not.toBeNull()
    expect(container.querySelector('[data-part="climbing-breakdown"]')).not.toBeNull()
    expect(container.querySelector('[data-part="quick-climbing-controls"]')).not.toBeNull()

    fireEvent.click(screen.getByRole('button', { name: g('mode.detail') }))
    expect(container.querySelector('[data-layer="climbing"]')).not.toBeNull()
    expect(container.querySelector('[data-part="climbing-breakdown"]')).not.toBeNull()

    const custom = cloneGearingConfig(DEFAULT_GEARING_CONFIG)
    custom.climbing = {
      ...custom.climbing,
      gradientPct: 12,
      flatCruiseKmh: 32,
    }
    const encoded = encodeGearingToQuery(custom)
    const decoded = decodeGearingFromQuery(encoded)
    expect(decoded?.climbing.gradientPct).toBe(12)
    expect(decoded?.climbing.flatCruiseKmh).toBe(32)
  })

  it('rejects ?cfg= with invalid climbing diff and preserves existing state without history', async () => {
    act(() => {
      useGearingStore.getState().setClimbingGradient(11)
    })
    const pastBefore = useGearingStore.getState().past.length
    const badCfg = btoa(JSON.stringify({ v: 1, climbing: { gradientPct: 'bad' } }))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '')

    renderPage({ sharedCfg: badCfg })
    expect(await screen.findByText(g('toasts.invalidShare'))).toBeInTheDocument()
    expect(useGearingStore.getState().configuration.climbing.gradientPct).toBe(11)
    expect(useGearingStore.getState().past).toHaveLength(pastBefore)
  })
})
