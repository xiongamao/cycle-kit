import { RouterProvider, createMemoryHistory, createRouter } from '@tanstack/react-router'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster } from '@/components/ui/Toaster'
import {
  calculateFit,
  cloneConfiguration,
  decodeConfigFromQuery,
  encodeConfigToQuery,
  serializeFittingJson,
  withParameter,
} from '@/features/fitting/domain'
import i18n from '@/i18n'
import { routeTree } from '@/routeTree.gen'
import {
  FITTING_STORE_KEY,
  getInitialFittingState,
  useFittingStore,
} from '@/features/fitting/store/useFittingStore'
import { useToastStore } from '@/stores/useToastStore'
import { FittingPage } from '../FittingPage'

function resetAll() {
  localStorage.removeItem(FITTING_STORE_KEY)
  useFittingStore.setState(getInitialFittingState())
  useToastStore.getState().clearToasts()
  localStorage.removeItem(FITTING_STORE_KEY)
}

function rearInterferenceConfig() {
  return withParameter(
    withParameter(withParameter(cloneConfiguration(), 'frame.cs', 390), 'frame.bbDrop', 90),
    'frame.sta',
    70,
  )
}

function renderPage(sharedCfg?: string) {
  return render(
    <>
      <FittingPage sharedCfg={sharedCfg} />
      <Toaster />
    </>,
  )
}

describe('FittingPage', () => {
  beforeEach(async () => {
    resetAll()
    await i18n.changeLanguage('zh-CN')
  })

  afterEach(async () => {
    resetAll()
    await i18n.changeLanguage('zh-CN')
  })

  it('renders the full fitting studio layout', () => {
    const { container } = renderPage()

    expect(
      screen.getByRole('heading', { level: 1, name: /找到你的骑行姿态/ }),
    ).toBeInTheDocument()
    expect(screen.getByText('BIKE FITTING / LIVE MODEL')).toBeInTheDocument()
    expect(container.querySelector('[data-part="reachability-status"]')).toHaveTextContent(
      '接触点可及',
    )
    expect(screen.getByRole('combobox', { name: '车型与尺码' })).toBeInTheDocument()
    expect(container.querySelector('svg[viewBox="0 0 1160 820"]')).not.toBeNull()
    expect(screen.getByRole('toolbar', { name: '拟合工具栏' })).toBeInTheDocument()

    expect(screen.getByRole('heading', { level: 2, name: '关键读数' })).toBeInTheDocument()
    for (const label of ['手变落差', '躯干角', '膝角', '手臂余量']) {
      expect(screen.getByRole('heading', { level: 3, name: label })).toBeInTheDocument()
    }
    expect(
      screen.getByRole('heading', { level: 2, name: '如何阅读这张 fitting 图' }),
    ).toBeInTheDocument()
    expect(screen.getByText('座垫与车架分离')).toBeInTheDocument()
    expect(document.title).toBe('Cycle Kit — Fitting Studio')
  })

  it('flags impossible frame geometry in the hero status even when rider reach is OK', () => {
    const { container } = renderPage()
    const impossible = rearInterferenceConfig()
    act(() => {
      useFittingStore.getState().loadConfiguration(impossible)
    })

    const fit = calculateFit(useFittingStore.getState().configuration)
    expect(fit.rider.armOK).toBe(true)
    expect(fit.rider.legOK).toBe(true)
    expect(fit.frame.clearance.frameOK).toBe(false)

    const status = container.querySelector('[data-part="reachability-status"]')
    expect(status).toHaveAttribute('data-state', 'frame')
    expect(status).toHaveTextContent('车架几何干涉')
    expect(status).not.toHaveTextContent('接触点可及')
    expect(container.querySelector('[data-warning="rear-seat-tube"]')).not.toBeNull()
    expect(screen.getByText('固定前叉肩高编辑头管')).toBeInTheDocument()
  })

  it('shows — for an unreachable knee angle and surfaces the full-cycle hint', () => {
    const { container } = renderPage()
    const defaultKnee = container.querySelector('[data-metric="kneeAngle"]')
    expect(defaultKnee).not.toBeNull()
    expect(defaultKnee?.textContent).toMatch(/\d+\s*°/)
    expect(
      defaultKnee?.querySelector('[data-part="metric-hint-kneeAngle"]'),
    ).not.toBeNull()

    act(() => {
      useFittingStore.getState().setParameterValue('drivetrain.crankAngle', 290)
    })
    const kneeCard = container.querySelector('[data-metric="kneeAngle"]')
    expect(kneeCard).not.toBeNull()
    expect(kneeCard?.textContent).toContain('—')
    expect(kneeCard?.textContent).not.toContain('180')
    expect(kneeCard?.textContent).toContain('腿部不可及')
    expect(kneeCard?.querySelector('[data-part="metric-hint-kneeAngle"]')).toBeNull()
  })

  it('shows the too-close arm margin status label on the KPI card', () => {
    const reference = calculateFit(cloneConfiguration())
    const dx = reference.frame.hoods.x - reference.frame.hip.x
    const dy = reference.frame.hoods.y - reference.frame.hip.y
    const closeConfig = cloneConfiguration()
    closeConfig.rider.torso = Math.hypot(dx, dy) - 10.16
    closeConfig.rider.torsoAng = (Math.atan2(dy, dx) * 180) / Math.PI
    closeConfig.rider.upperArm = 380
    closeConfig.rider.foreArm = 220

    const { container } = renderPage()
    act(() => {
      useFittingStore.setState({ configuration: closeConfig, selectedPreset: 'custom' })
    })
    const card = container.querySelector('[data-metric="armMargin"]')
    expect(card).not.toBeNull()
    expect(card?.textContent).toContain('过近折叠')
    expect(card?.textContent).toContain('-150')
  })

  it('pins a baseline, shows delta badges after switching presets, and clears them', () => {
    const { container } = renderPage()
    const toolbar = screen.getByRole('toolbar', { name: '拟合工具栏' })

    fireEvent.click(within(toolbar).getByRole('button', { name: '固定对比' }))
    expect(useFittingStore.getState().baseline).not.toBeNull()
    expect(within(toolbar).getByRole('button', { name: '清除对比' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(container.querySelector('svg [data-layer="ghost"]')).not.toBeNull()
    const initialStackDelta = container.querySelector('[data-part="stack-delta"]')?.textContent
    expect(initialStackDelta).toBe('Δ +0.0 mm')
    expect(container.querySelectorAll('[data-part^="metric-delta-"]')).toHaveLength(4)

    act(() => {
      useFittingStore.getState().selectPreset('madrid-470')
    })

    expect(container.querySelector('svg [data-layer="ghost"]')).not.toBeNull()
    const updatedStackDelta = container.querySelector('[data-part="stack-delta"]')?.textContent
    expect(updatedStackDelta).toMatch(/Δ [+-]\d+\.\d mm/)
    expect(updatedStackDelta).not.toBe(initialStackDelta)
    expect(container.querySelector('[data-part="reach-delta"]')?.textContent).toMatch(
      /Δ [+-]\d+\.\d mm/,
    )
    const deltas = [...container.querySelectorAll('[data-part^="metric-delta-"]')]
    expect(deltas).toHaveLength(4)
    for (const delta of deltas) {
      expect(delta.textContent).toMatch(/^Δ [+-]\d+( mm|°)$/)
    }
    expect(deltas.some((delta) => delta.textContent !== 'Δ +0 mm' && delta.textContent !== 'Δ +0°')).toBe(true)

    fireEvent.click(within(toolbar).getByRole('button', { name: '清除对比' }))
    expect(useFittingStore.getState().baseline).toBeNull()
    expect(within(toolbar).getByRole('button', { name: '固定对比' })).toBeInTheDocument()
    expect(container.querySelector('svg [data-layer="ghost"]')).toBeNull()
    expect(container.querySelector('[data-part="stack-delta"]')).toBeNull()
    expect(container.querySelector('[data-part="reach-delta"]')).toBeNull()
    expect(container.querySelectorAll('[data-part^="metric-delta-"]')).toHaveLength(0)
  })

  it('supports undo and redo via toolbar buttons and keyboard shortcuts while ignoring inputs', () => {
    renderPage()
    const toolbar = screen.getByRole('toolbar', { name: '拟合工具栏' })
    const undoButton = within(toolbar).getByRole('button', { name: '撤销' })
    const redoButton = within(toolbar).getByRole('button', { name: '重做' })

    expect(undoButton).toBeDisabled()
    expect(redoButton).toBeDisabled()

    act(() => {
      useFittingStore.getState().setParameterValue('frame.downTubeLen', 620)
    })
    expect(useFittingStore.getState().configuration.frame.downTubeLen).toBe(620)
    expect(undoButton).not.toBeDisabled()
    expect(redoButton).toBeDisabled()

    fireEvent.click(undoButton)
    expect(useFittingStore.getState().configuration.frame.downTubeLen).toBe(600.6)
    expect(undoButton).toBeDisabled()
    expect(redoButton).not.toBeDisabled()

    fireEvent.click(redoButton)
    expect(useFittingStore.getState().configuration.frame.downTubeLen).toBe(620)

    // Ctrl+Z inside a focused number input must not hijack store undo.
    const downTubeInput = screen.getByRole('textbox', { name: '下管长度' })
    act(() => {
      downTubeInput.focus()
    })
    fireEvent.keyDown(downTubeInput, { key: 'z', ctrlKey: true })
    expect(useFittingStore.getState().configuration.frame.downTubeLen).toBe(620)
    act(() => {
      downTubeInput.blur()
    })

    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })
    expect(useFittingStore.getState().configuration.frame.downTubeLen).toBe(600.6)
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true, shiftKey: true })
    expect(useFittingStore.getState().configuration.frame.downTubeLen).toBe(620)
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })
    expect(useFittingStore.getState().configuration.frame.downTubeLen).toBe(600.6)
    fireEvent.keyDown(window, { key: 'y', ctrlKey: true })
    expect(useFittingStore.getState().configuration.frame.downTubeLen).toBe(620)
  })

  it('imports valid JSON and reports localized errors for invalid files', async () => {
    const { container } = renderPage()
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement | null
    expect(fileInput).not.toBeNull()
    if (!fileInput) return

    const importedConfig = withParameter(cloneConfiguration(), 'frame.downTubeLen', 620.4)
    const validFile = new File([serializeFittingJson(importedConfig)], 'fitting.json', {
      type: 'application/json',
    })
    fireEvent.change(fileInput, { target: { files: [validFile] } })
    expect(
      await screen.findByText('配置已导入，未包含的参数使用默认值'),
    ).toBeInTheDocument()
    expect(useFittingStore.getState().configuration.frame.downTubeLen).toBe(620.4)
    expect(useFittingStore.getState().selectedPreset).toBe('custom')
    act(() => {
      useToastStore.getState().clearToasts()
    })

    const invalidFile = new File(['{not json'], 'broken.json', { type: 'application/json' })
    fireEvent.change(fileInput, { target: { files: [invalidFile] } })
    expect(await screen.findByText('文件不是有效的 JSON。')).toBeInTheDocument()
    expect(useFittingStore.getState().configuration.frame.downTubeLen).toBe(620.4)
    act(() => {
      useToastStore.getState().clearToasts()
    })

    const emptyFile = new File(['{}'], 'empty.json', { type: 'application/json' })
    fireEvent.change(fileInput, { target: { files: [emptyFile] } })
    expect(
      await screen.findByText('文件中没有可识别的 fitting 参数。'),
    ).toBeInTheDocument()
    expect(useFittingStore.getState().configuration.frame.downTubeLen).toBe(620.4)
  })

  it('hydrates from a shared cfg and handles malformed links gracefully', async () => {
    const sharedConfig = withParameter(
      withParameter(cloneConfiguration(), 'frame.downTubeLen', 620.4),
      'frame.htLen',
      150,
    )
    const encoded = encodeConfigToQuery(sharedConfig)
    const { rerender } = renderPage(encoded)

    expect(await screen.findByText('已载入分享链接中的配置')).toBeInTheDocument()
    expect(useFittingStore.getState().configuration.frame.downTubeLen).toBe(620.4)
    expect(useFittingStore.getState().configuration.frame.htLen).toBe(150)
    expect(useFittingStore.getState().history.past).toHaveLength(0)

    // Re-rendering with the same cfg must not overwrite later edits.
    act(() => {
      useFittingStore.getState().setParameterValue('frame.downTubeLen', 560)
    })
    act(() => {
      useToastStore.getState().clearToasts()
    })
    rerender(
      <>
        <FittingPage sharedCfg={encoded} />
        <Toaster />
      </>,
    )
    expect(useFittingStore.getState().configuration.frame.downTubeLen).toBe(560)

    // Malformed share link reports an error and leaves the config untouched.
    act(() => {
      useFittingStore.setState(getInitialFittingState())
    })
    rerender(
      <>
        <FittingPage sharedCfg="!!!not-valid!!!" />
        <Toaster />
      </>,
    )
    expect(await screen.findByText('分享链接无效，已保持当前配置')).toBeInTheDocument()
    expect(useFittingStore.getState().configuration.frame.downTubeLen).toBe(600.6)
  })

  it('copies a clean share link that ignores outer query strings', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    const previousUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`
    window.history.replaceState(
      {},
      '',
      '/cycle-kit/fitting-page?campaign=spring&utm_source=test#/fitting',
    )

    try {
      renderPage()
      act(() => {
        useFittingStore.getState().setParameterValue('frame.downTubeLen', 620.7)
      })
      const expectedEncoded = encodeConfigToQuery(useFittingStore.getState().configuration)

      fireEvent.click(screen.getByRole('button', { name: '分享链接' }))

      expect(await screen.findByText('分享链接已复制到剪贴板')).toBeInTheDocument()
      expect(writeText).toHaveBeenCalledTimes(1)
      const shareUrl = writeText.mock.calls[0][0] as string
      expect(shareUrl).toBe(
        `${window.location.origin}/cycle-kit/fitting-page#/fitting?cfg=${encodeURIComponent(expectedEncoded)}`,
      )
      expect(shareUrl).not.toContain('campaign')
      expect(shareUrl).not.toContain('utm_source')
      const encoded = shareUrl.split('?cfg=')[1]
      expect(decodeConfigFromQuery(encoded)?.frame.downTubeLen).toBe(620.7)
    } finally {
      Reflect.deleteProperty(navigator, 'clipboard')
      window.history.replaceState({}, '', previousUrl)
    }
  })

  it('consumes a valid ?cfg= parameter with replace navigation after hydration', async () => {
    const sharedConfig = withParameter(cloneConfiguration(), 'frame.downTubeLen', 620.7)
    const encoded = encodeConfigToQuery(sharedConfig)
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: [`/fitting?cfg=${encoded}`] }),
    })
    render(<RouterProvider router={router} />)

    expect(await screen.findByText('已载入分享链接中的配置')).toBeInTheDocument()
    expect(useFittingStore.getState().configuration.frame.downTubeLen).toBe(620.7)

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/fitting')
      expect((router.state.location.search as { cfg?: string }).cfg).toBeUndefined()
      expect(router.state.location.href).not.toContain('cfg=')
    })
    expect(router.history.length).toBe(1)

    // With the one-shot param consumed, later edits are no longer overwritten.
    act(() => {
      useFittingStore.getState().setParameterValue('frame.downTubeLen', 560)
    })
    expect(useFittingStore.getState().configuration.frame.downTubeLen).toBe(560)
    expect((router.state.location.search as { cfg?: string }).cfg).toBeUndefined()
  })

  it('consumes an invalid ?cfg= parameter with replace navigation after rejection', async () => {
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: ['/fitting?cfg=!!!not-valid!!!'] }),
    })
    render(<RouterProvider router={router} />)

    expect(await screen.findByText('分享链接无效，已保持当前配置')).toBeInTheDocument()
    expect(useFittingStore.getState().configuration.frame.downTubeLen).toBe(600.6)
    await waitFor(() => {
      expect((router.state.location.search as { cfg?: string }).cfg).toBeUndefined()
      expect(router.state.location.href).not.toContain('cfg=')
    })
    expect(router.history.length).toBe(1)
  })

  it('ignores undo/redo shortcuts while an IME composition is active', () => {
    renderPage()
    act(() => {
      useFittingStore.getState().setParameterValue('frame.downTubeLen', 620)
    })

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
    expect(useFittingStore.getState().configuration.frame.downTubeLen).toBe(620)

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
    expect(useFittingStore.getState().configuration.frame.downTubeLen).toBe(620)

    act(() => {
      useFittingStore.getState().undo()
    })
    expect(useFittingStore.getState().configuration.frame.downTubeLen).toBe(600.6)

    const imeKeyCodeRedo = new KeyboardEvent('keydown', {
      key: 'y',
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    })
    Object.defineProperty(imeKeyCodeRedo, 'keyCode', { value: 229 })
    act(() => {
      window.dispatchEvent(imeKeyCodeRedo)
    })
    expect(useFittingStore.getState().configuration.frame.downTubeLen).toBe(600.6)
  })

  it('keeps the hidden import input out of the Tab order and orders mobile DOM correctly', () => {
    const { container } = renderPage()
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement | null
    expect(fileInput).not.toBeNull()
    if (!fileInput) return
    expect(fileInput).toHaveAttribute('hidden')
    expect(fileInput).toHaveAttribute('tabindex', '-1')
    expect(fileInput).toHaveAttribute('aria-hidden', 'true')
    expect(fileInput.tabIndex).toBe(-1)
    expect(fileInput).not.toBeVisible()

    const heading = screen.getByRole('heading', { level: 1 })
    const studioColumn = heading.closest('[class*="lg:col-start-2"]')
    const aside = container.querySelector('aside[aria-label="Fitting 参数"]')
    expect(studioColumn).not.toBeNull()
    expect(aside).not.toBeNull()
    if (!studioColumn || !aside) return
    expect(studioColumn.className).toContain('lg:col-start-2')
    expect(studioColumn.className).toContain('lg:row-start-1')
    expect(aside.className).toContain('lg:col-start-1')
    expect(aside.className).toContain('lg:row-start-1')
    expect(heading.compareDocumentPosition(aside) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('exports SVG without interactive chrome while revealing warnings and respecting layer toggles', async () => {
    const originalCreateObjectURL = URL.createObjectURL
    const originalRevokeObjectURL = URL.revokeObjectURL
    let capturedBlob: Blob | null = null
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn((blob: Blob) => {
        capturedBlob = blob
        return 'blob:fitting-export'
      }),
    })
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn(),
    })
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {})

    try {
      renderPage()
      const impossible = rearInterferenceConfig()
      act(() => {
        useFittingStore.getState().loadConfiguration(impossible, { recordHistory: false })
      })
      const liveSvg = document.querySelector('svg[viewBox="0 0 1160 820"]')
      expect(liveSvg).not.toBeNull()
      if (!liveSvg) return
      expect(liveSvg.querySelector('[data-layer="handles"]')).not.toBeNull()
      const liveWarnings = liveSvg.querySelector('[data-layer="export-warnings"]')
      expect(liveWarnings?.getAttribute('display')).toBe('none')
      expect(liveWarnings?.textContent).toContain('后胎与立管干涉')

      fireEvent.click(screen.getByRole('button', { name: '网格' }))
      fireEvent.click(screen.getByRole('button', { name: '骑手' }))
      fireEvent.click(screen.getByRole('button', { name: '标注' }))
      expect(useFittingStore.getState().layers).toEqual({
        showGrid: false,
        showRider: false,
        showAnnotations: false,
      })
      expect(liveSvg.querySelector('[data-layer="grid"]')).toBeNull()
      expect(liveSvg.querySelector('[data-layer="rider"]')).toBeNull()
      expect(liveSvg.querySelector('[data-layer="annotations"]')).toBeNull()

      fireEvent.click(screen.getByRole('button', { name: '导出 SVG' }))
      expect(capturedBlob).not.toBeNull()
      const markup = await capturedBlob!.text()
      const doc = new DOMParser().parseFromString(markup, 'image/svg+xml')
      expect(doc.querySelector('parsererror')).toBeNull()
      expect(markup).toContain('xmlns="http://www.w3.org/2000/svg"')
      expect(doc.querySelector('[data-export-exclude="true"]')).toBeNull()
      expect(doc.querySelector('[data-layer="handles"]')).toBeNull()
      expect(doc.querySelector('[data-layer="grid"]')).toBeNull()
      expect(doc.querySelector('[data-layer="rider"]')).toBeNull()
      expect(doc.querySelector('[data-layer="annotations"]')).toBeNull()

      const exportedWarnings = doc.querySelector('[data-layer="export-warnings"]')
      expect(exportedWarnings).not.toBeNull()
      expect(exportedWarnings?.getAttribute('display')).toBe('inline')
      expect(exportedWarnings?.textContent).toContain('后胎与立管干涉')
    } finally {
      clickSpy.mockRestore()
      if (originalCreateObjectURL) {
        Object.defineProperty(URL, 'createObjectURL', {
          configurable: true,
          writable: true,
          value: originalCreateObjectURL,
        })
      } else {
        Reflect.deleteProperty(URL, 'createObjectURL')
      }
      if (originalRevokeObjectURL) {
        Object.defineProperty(URL, 'revokeObjectURL', {
          configurable: true,
          writable: true,
          value: originalRevokeObjectURL,
        })
      } else {
        Reflect.deleteProperty(URL, 'revokeObjectURL')
      }
    }
  })

  it('updates FittingPage copy cleanly when switching between zh-CN and en', async () => {
    renderPage()

    expect(
      screen.getByRole('heading', { level: 1, name: /找到你的骑行姿态/ }),
    ).toBeInTheDocument()
    expect(screen.getByText('BIKE FITTING / LIVE MODEL')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '固定对比' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '分享链接' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: '躯干角' })).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 2, name: '如何阅读这张 fitting 图' }),
    ).toBeInTheDocument()
    expect(document.title).toBe('Cycle Kit — Fitting Studio')

    await act(async () => {
      await i18n.changeLanguage('en')
    })

    expect(
      await screen.findByRole('heading', { level: 1, name: /Find your riding position/ }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pin Compare' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Share Link' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Torso angle' })).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 2, name: 'How to read this fitting view' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Reachable')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Down tube length' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 3, name: '躯干角' })).not.toBeInTheDocument()
    expect(document.title).toBe('Cycle Kit — Fitting Studio')
  })
})
