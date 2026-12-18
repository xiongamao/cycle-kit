import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cloneConfiguration } from '@/features/fitting/domain'
import i18n from '@/i18n'
import {
  FITTING_STORE_KEY,
  getInitialFittingState,
  useFittingStore,
} from '@/features/fitting/store/useFittingStore'
import { ControlPanel } from '../ControlPanel'

function resetStore() {
  localStorage.removeItem(FITTING_STORE_KEY)
  useFittingStore.setState(getInitialFittingState())
  localStorage.removeItem(FITTING_STORE_KEY)
}

describe('ControlPanel', () => {
  beforeEach(async () => {
    resetStore()
    await i18n.changeLanguage('zh-CN')
  })

  afterEach(async () => {
    resetStore()
    await i18n.changeLanguage('zh-CN')
  })

  it('selects a preset from the frame library while preserving rider dimensions', async () => {
    useFittingStore.getState().setParameterValue('rider.torso', 600)
    render(<ControlPanel />)

    const trigger = screen.getByRole('combobox', { name: '车型与尺码' })
    expect(trigger).toHaveTextContent('自定义配置')
    expect(trigger).toHaveTextContent('522 / 390')

    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: 'mouse' })
    const option = await screen.findByRole('option', { name: /马德里 · 470/ })
    expect(option).toHaveTextContent('509.3 / 374.2')
    fireEvent.click(option)

    await waitFor(() => {
      expect(useFittingStore.getState().selectedPreset).toBe('madrid-470')
    })
    expect(useFittingStore.getState().configuration.frame.stack).toBe(509.3)
    expect(useFittingStore.getState().configuration.rider.torso).toBe(600)
    expect(trigger).toHaveTextContent('马德里 · 470')
    expect(trigger).toHaveTextContent('509.3 / 374.2')
  })

  it('switches parameter sections through Radix tabs', () => {
    render(<ControlPanel />)

    expect(screen.getByRole('tab', { name: /车架/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel')).toHaveTextContent('车架几何')
    expect(screen.getByRole('textbox', { name: 'Stack 堆高' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: '曲柄长度' })).not.toBeInTheDocument()

    fireEvent.mouseDown(screen.getByRole('tab', { name: /装配/ }), { button: 0 })
    expect(useFittingStore.getState().activeSection).toBe('setup')
    expect(screen.getByRole('tabpanel')).toHaveTextContent('装配设定')
    expect(screen.getByRole('textbox', { name: '曲柄长度' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Stack 堆高' })).not.toBeInTheDocument()

    fireEvent.mouseDown(screen.getByRole('tab', { name: /人体/ }), { button: 0 })
    expect(useFittingStore.getState().activeSection).toBe('rider')
    expect(screen.getByRole('tabpanel')).toHaveTextContent('人体尺寸')
    expect(screen.getByRole('textbox', { name: '跨高' })).toBeInTheDocument()
  })

  it('keeps a local numeric draft while editing and clamps on blur and Enter', () => {
    render(<ControlPanel />)
    const input = screen.getByRole('textbox', { name: 'Stack 堆高' })
    expect(input).toHaveValue('522')

    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '' } })
    expect(input).toHaveValue('')
    expect(useFittingStore.getState().configuration.frame.stack).toBe(522)

    fireEvent.change(input, { target: { value: '-' } })
    expect(input).toHaveValue('-')
    expect(useFittingStore.getState().configuration.frame.stack).toBe(522)

    fireEvent.change(input, { target: { value: '560.7' } })
    expect(input).toHaveValue('560.7')
    expect(useFittingStore.getState().configuration.frame.stack).toBe(560.7)
    expect(useFittingStore.getState().selectedPreset).toBe('custom')
    fireEvent.blur(input)
    expect(input).toHaveValue('560.7')
    expect(useFittingStore.getState().history.past).toHaveLength(1)

    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '999' } })
    expect(input).toHaveValue('999')
    expect(useFittingStore.getState().configuration.frame.stack).toBe(620)
    fireEvent.blur(input)
    expect(input).toHaveValue('620')
    expect(useFittingStore.getState().history.past).toHaveLength(2)

    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '500.5' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(input).toHaveValue('500.5')
    expect(useFittingStore.getState().configuration.frame.stack).toBe(500.5)
    expect(useFittingStore.getState().history.past).toHaveLength(3)
  })

  it('shows coupled head-tube bounds and hint, updating bounds per preset', () => {
    render(<ControlPanel />)
    const input = screen.getByRole('textbox', { name: '头管长度' })
    expect(input).toBeInTheDocument()
    expect(screen.getByText('固定前叉肩高 · 联动 Stack / Reach')).toBeInTheDocument()
    expect(screen.getByText('+10 mm → +9.5 mm Stack，−3.0 mm Reach')).toBeInTheDocument()
    expect(screen.queryByText('联动范围 100–220 mm')).not.toBeInTheDocument()

    const defaultSlider = screen.getByRole('slider', { name: '头管长度' })
    expect(defaultSlider).toHaveAttribute('aria-valuemin', '100')
    expect(defaultSlider).toHaveAttribute('aria-valuemax', '220')

    act(() => {
      useFittingStore.getState().selectPreset('madrid-470')
    })
    const presetSlider = screen.getByRole('slider', { name: '头管长度' })
    expect(presetSlider).toHaveAttribute('aria-valuemin', '100')
    expect(presetSlider).toHaveAttribute('aria-valuemax', '180')
    expect(screen.getByText('联动范围 100–180 mm')).toBeInTheDocument()
    expect(screen.getByText('+10 mm → +9.4 mm Stack，−3.4 mm Reach')).toBeInTheDocument()
    expect(input).toHaveValue('110')
  })

  it('couples stack and reach cleanly when typing 160 into head-tube length', () => {
    render(<ControlPanel />)
    const input = screen.getByRole('textbox', { name: '头管长度' })
    expect(input).toHaveValue('120')

    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '1' } })
    expect(useFittingStore.getState().configuration.frame.htLen).toBe(100)
    expect(useFittingStore.getState().batchStart).not.toBeNull()

    fireEvent.change(input, { target: { value: '16' } })
    expect(useFittingStore.getState().configuration.frame.htLen).toBe(100)

    fireEvent.change(input, { target: { value: '160' } })
    const mid = useFittingStore.getState()
    expect(mid.configuration.frame.htLen).toBe(160)
    expect(mid.configuration.frame.stack).toBe(560.1)
    expect(mid.configuration.frame.reach).toBe(378)
    expect(mid.history.past).toHaveLength(0)
    expect(input).toHaveValue('160')

    fireEvent.blur(input)
    const after = useFittingStore.getState()
    expect(after.batchStart).toBeNull()
    expect(after.history.past).toHaveLength(1)
    expect(after.configuration.frame.htLen).toBe(160)
    expect(after.configuration.frame.stack).toBe(560.1)
    expect(after.configuration.frame.reach).toBe(378)
    expect(after.history.past[0].configuration.frame).toMatchObject({
      htLen: 120,
      stack: 522,
      reach: 390,
    })

    useFittingStore.getState().undo()
    expect(useFittingStore.getState().configuration.frame).toMatchObject({
      htLen: 120,
      stack: 522,
      reach: 390,
    })
  })

  it('typing htLen 140 then dragging the slider to 160 yields 2 undo entries and stack 560.2', () => {
    render(<ControlPanel />)
    const input = screen.getByRole('textbox', { name: '头管长度' })
    const slider = screen.getByRole('slider', { name: '头管长度' })
    const sliderRoot = slider.parentElement?.parentElement
    expect(sliderRoot).not.toBeNull()
    if (!sliderRoot) return

    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '140' } })
    expect(useFittingStore.getState().configuration.frame.htLen).toBe(140)
    expect(useFittingStore.getState().configuration.frame.stack).toBe(541.1)
    expect(useFittingStore.getState().batchOwner).toBe('numeric:frame.htLen')
    expect(useFittingStore.getState().history.past).toHaveLength(0)

    let capturedPointer: number | null = null
    sliderRoot.setPointerCapture = (pointerId: number) => {
      capturedPointer = pointerId
    }
    sliderRoot.hasPointerCapture = (pointerId: number) => capturedPointer === pointerId
    sliderRoot.releasePointerCapture = (pointerId: number) => {
      if (capturedPointer === pointerId) capturedPointer = null
    }
    sliderRoot.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        right: 120,
        bottom: 6,
        width: 120,
        height: 6,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }) as DOMRect

    // Pointer-down commits the numeric batch and starts the slider batch.
    fireEvent.pointerDown(sliderRoot, {
      pointerId: 7,
      pointerType: 'mouse',
      button: 0,
      clientX: 40,
      clientY: 0,
    })
    expect(useFittingStore.getState().batchOwner).toBe('slider:frame.htLen')
    expect(useFittingStore.getState().history.past).toHaveLength(1)
    expect(useFittingStore.getState().history.past[0].configuration.frame).toMatchObject({
      htLen: 120,
      stack: 522,
      reach: 390,
    })

    // Blurring the input must not commit or clear the slider owner's batch.
    fireEvent.blur(input)
    expect(useFittingStore.getState().batchOwner).toBe('slider:frame.htLen')
    expect(useFittingStore.getState().history.past).toHaveLength(1)

    for (let htLen = 141; htLen <= 160; htLen += 1) {
      fireEvent.pointerMove(sliderRoot, {
        pointerId: 7,
        pointerType: 'mouse',
        clientX: htLen - 100,
        clientY: 0,
      })
    }
    const mid = useFittingStore.getState()
    expect(mid.configuration.frame.htLen).toBe(160)
    expect(mid.configuration.frame.stack).toBe(560.2)
    expect(mid.history.past).toHaveLength(1)

    fireEvent.pointerUp(sliderRoot, {
      pointerId: 7,
      pointerType: 'mouse',
      clientX: 60,
      clientY: 0,
    })
    const after = useFittingStore.getState()
    expect(after.batchStart).toBeNull()
    expect(after.batchOwner).toBeNull()
    expect(after.configuration.frame.htLen).toBe(160)
    expect(after.configuration.frame.stack).toBe(560.2)
    expect(after.configuration.frame.reach).toBe(378)
    expect(after.history.past).toHaveLength(2)
    expect(after.history.past[0].configuration.frame.htLen).toBe(120)
    expect(after.history.past[1].configuration.frame).toMatchObject({
      htLen: 140,
      stack: 541.1,
      reach: 384,
    })
  })

  it('renders the htLen slider disabled without NaN when coupled bounds lock', () => {
    const locked = cloneConfiguration()
    locked.frame.stack = 620
    locked.frame.reach = 430
    act(() => {
      useFittingStore.getState().loadConfiguration(locked, { recordHistory: false })
    })
    expect(useFittingStore.getState().configuration.frame.htLen).toBe(120)

    const { container } = render(<ControlPanel />)
    const slider = screen.getByRole('slider', { name: '头管长度' })
    const sliderRoot = slider.parentElement?.parentElement
    expect(slider).toHaveAttribute('data-disabled', '')
    expect(slider).toHaveAttribute('aria-valuemin', '100')
    expect(slider).toHaveAttribute('aria-valuemax', '220')
    expect(slider).toHaveAttribute('aria-valuenow', '120')
    expect(sliderRoot).toHaveAttribute('aria-disabled', 'true')
    expect(sliderRoot).toHaveAttribute('data-disabled', '')
    expect(container.innerHTML).not.toContain('NaN')
    expect(screen.getByText('联动范围 120–120 mm')).toBeInTheDocument()

    if (sliderRoot) {
      let capturedPointer: number | null = null
      sliderRoot.setPointerCapture = (pointerId: number) => {
        capturedPointer = pointerId
      }
      sliderRoot.hasPointerCapture = (pointerId: number) => capturedPointer === pointerId
      sliderRoot.releasePointerCapture = (pointerId: number) => {
        if (capturedPointer === pointerId) capturedPointer = null
      }
      sliderRoot.getBoundingClientRect = () =>
        ({
          left: 0,
          top: 0,
          right: 120,
          bottom: 6,
          width: 120,
          height: 6,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        }) as DOMRect
      fireEvent.pointerDown(sliderRoot, {
        pointerId: 3,
        pointerType: 'mouse',
        button: 0,
        clientX: 60,
        clientY: 0,
      })
      fireEvent.pointerMove(sliderRoot, {
        pointerId: 3,
        pointerType: 'mouse',
        clientX: 80,
        clientY: 0,
      })
      fireEvent.pointerUp(sliderRoot, {
        pointerId: 3,
        pointerType: 'mouse',
        clientX: 80,
        clientY: 0,
      })
    }
    expect(useFittingStore.getState().batchStart).toBeNull()
    expect(useFittingStore.getState().configuration.frame.htLen).toBe(120)

    const input = screen.getByRole('textbox', { name: '头管长度' })
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '140' } })
    expect(useFittingStore.getState().configuration.frame.htLen).toBe(120)
    fireEvent.blur(input)
    expect(input).toHaveValue('120')
    expect(useFittingStore.getState().history.past).toHaveLength(0)
  })

  it('rolls back live numeric edits on Escape with zero history entries', () => {
    render(<ControlPanel />)
    const stackInput = screen.getByRole('textbox', { name: 'Stack 堆高' })
    fireEvent.focus(stackInput)
    fireEvent.change(stackInput, { target: { value: '560' } })
    expect(useFittingStore.getState().configuration.frame.stack).toBe(560)
    expect(useFittingStore.getState().batchStart).not.toBeNull()

    fireEvent.keyDown(stackInput, { key: 'Escape' })
    expect(useFittingStore.getState().configuration.frame.stack).toBe(522)
    expect(useFittingStore.getState().history.past).toHaveLength(0)
    expect(useFittingStore.getState().batchStart).toBeNull()
    expect(stackInput).toHaveValue('522')

    const htInput = screen.getByRole('textbox', { name: '头管长度' })
    fireEvent.focus(htInput)
    fireEvent.change(htInput, { target: { value: '160' } })
    expect(useFittingStore.getState().configuration.frame).toMatchObject({
      htLen: 160,
      stack: 560.1,
      reach: 378,
    })
    fireEvent.keyDown(htInput, { key: 'Escape' })
    expect(useFittingStore.getState().configuration.frame).toMatchObject({
      htLen: 120,
      stack: 522,
      reach: 390,
    })
    expect(useFittingStore.getState().history.past).toHaveLength(0)
    expect(useFittingStore.getState().batchStart).toBeNull()
    expect(htInput).toHaveValue('120')
  })

  it('leaves zero history when numeric edits round-trip to the starting value', () => {
    render(<ControlPanel />)
    const stackInput = screen.getByRole('textbox', { name: 'Stack 堆高' })
    fireEvent.focus(stackInput)
    fireEvent.change(stackInput, { target: { value: '560' } })
    expect(useFittingStore.getState().configuration.frame.stack).toBe(560)
    fireEvent.change(stackInput, { target: { value: '522' } })
    expect(useFittingStore.getState().configuration.frame.stack).toBe(522)
    fireEvent.blur(stackInput)
    expect(useFittingStore.getState().history.past).toHaveLength(0)
    expect(useFittingStore.getState().batchStart).toBeNull()
    expect(useFittingStore.getState().selectedPreset).toBe('custom')

    const htInput = screen.getByRole('textbox', { name: '头管长度' })
    fireEvent.focus(htInput)
    fireEvent.change(htInput, { target: { value: '160' } })
    fireEvent.change(htInput, { target: { value: '120' } })
    expect(useFittingStore.getState().configuration.frame).toMatchObject({
      htLen: 120,
      stack: 522,
      reach: 390,
    })
    fireEvent.blur(htInput)
    expect(useFittingStore.getState().history.past).toHaveLength(0)
    expect(useFittingStore.getState().history.future).toHaveLength(0)
    expect(htInput).toHaveValue('120')
  })

  it('unlocks the htLen slider from live Stack edits owned by another batch', () => {
    const locked = cloneConfiguration()
    locked.frame.stack = 470
    locked.frame.reach = 350
    act(() => {
      useFittingStore.getState().loadConfiguration(locked, { recordHistory: false })
    })
    render(<ControlPanel />)
    const initialSlider = screen.getByRole('slider', { name: '头管长度' })
    expect(initialSlider).toHaveAttribute('data-disabled', '')
    expect(initialSlider).toHaveAttribute('aria-valuemin', '100')
    expect(initialSlider).toHaveAttribute('aria-valuemax', '220')
    expect(screen.getByText('联动范围 120–120 mm')).toBeInTheDocument()

    const stackInput = screen.getByRole('textbox', { name: 'Stack 堆高' })
    fireEvent.focus(stackInput)
    fireEvent.change(stackInput, { target: { value: '522' } })
    // No blur: the Stack batch is still active, but htLen bounds use live config.
    expect(useFittingStore.getState().batchOwner).toBe('numeric:frame.stack')
    expect(useFittingStore.getState().configuration.frame.stack).toBe(522)
    expect(useFittingStore.getState().configuration.frame.htLen).toBe(120)

    const liveSlider = screen.getByRole('slider', { name: '头管长度' })
    expect(liveSlider).not.toHaveAttribute('data-disabled')
    expect(liveSlider).toHaveAttribute('aria-valuemin', '100')
    expect(liveSlider).toHaveAttribute('aria-valuemax', '120')
    expect(liveSlider.parentElement?.parentElement).not.toHaveAttribute('aria-disabled')
    expect(screen.getByText('联动范围 100–120 mm')).toBeInTheDocument()
  })

  it('renders quick crank length pills and accessible slider thumbs', () => {
    render(<ControlPanel />)

    expect(screen.getAllByRole('slider')).toHaveLength(9)
    expect(screen.getByRole('slider', { name: 'Stack 堆高' })).toBeInTheDocument()
    expect(screen.getByRole('slider', { name: 'Reach 前伸' })).toBeInTheDocument()
    expect(screen.getByRole('slider', { name: '前叉 Offset' })).toBeInTheDocument()

    fireEvent.mouseDown(screen.getByRole('tab', { name: /装配/ }), { button: 0 })
    expect(useFittingStore.getState().activeSection).toBe('setup')

    const crankPills = ['165', '170', '172.5', '175'].map((label) =>
      screen.getByRole('button', { name: label }),
    )
    expect(crankPills.map((pill) => pill.getAttribute('aria-pressed'))).toEqual([
      'false',
      'false',
      'true',
      'false',
    ])

    fireEvent.click(crankPills[1])
    expect(useFittingStore.getState().configuration.drivetrain.crankLen).toBe(170)
    expect(crankPills[1]).toHaveAttribute('aria-pressed', 'true')
    expect(crankPills[2]).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('slider', { name: '曲柄长度' })).toBeInTheDocument()
  })

  it('records one clean undo step for keyboard slider adjustments', () => {
    render(<ControlPanel />)
    const stackSlider = screen.getByRole('slider', { name: 'Stack 堆高' })

    fireEvent.keyDown(stackSlider, { key: 'ArrowRight' })
    expect(useFittingStore.getState().configuration.frame.stack).toBe(522.1)
    expect(useFittingStore.getState().history.past).toHaveLength(1)
    expect(useFittingStore.getState().history.past[0].configuration.frame.stack).toBe(522)

    useFittingStore.getState().undo()
    expect(useFittingStore.getState().configuration.frame.stack).toBe(522)
  })

  it('never overwrites a newer store value with a stale or untouched focused draft', () => {
    render(<ControlPanel />)
    const input = screen.getByRole('textbox', { name: 'Stack 堆高' })

    fireEvent.focus(input)
    act(() => {
      useFittingStore.getState().selectPreset('madrid-510')
    })
    expect(input).toHaveValue('521.8')
    fireEvent.blur(input)
    expect(useFittingStore.getState().configuration.frame.stack).toBe(521.8)

    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '560.7' } })
    expect(useFittingStore.getState().configuration.frame.stack).toBe(560.7)
    act(() => {
      useFittingStore.getState().undo()
    })
    expect(useFittingStore.getState().configuration.frame.stack).toBe(522)
    expect(input).toHaveValue('522')
    fireEvent.blur(input)
    expect(useFittingStore.getState().configuration.frame.stack).toBe(522)
  })

  it('commits an active batch on lost pointer capture and on unmount', () => {
    const { unmount } = render(<ControlPanel />)
    const thumb = screen.getByRole('slider', { name: 'Stack 堆高' })
    const sliderRoot = thumb.parentElement
    expect(sliderRoot).not.toBeNull()

    act(() => {
      useFittingStore.getState().beginBatch('slider:frame.stack')
      useFittingStore.getState().applyBatchParameters([{ path: 'frame.stack', value: 540 }])
    })
    expect(useFittingStore.getState().batchStart).not.toBeNull()
    if (sliderRoot) fireEvent.lostPointerCapture(sliderRoot)
    expect(useFittingStore.getState().batchStart).toBeNull()
    expect(useFittingStore.getState().history.past).toHaveLength(1)
    expect(useFittingStore.getState().history.past[0].configuration.frame.stack).toBe(522)

    act(() => {
      useFittingStore.getState().beginBatch('slider:frame.stack')
      useFittingStore.getState().applyBatchParameters([{ path: 'frame.stack', value: 560 }])
    })
    expect(useFittingStore.getState().batchStart).not.toBeNull()
    unmount()
    const state = useFittingStore.getState()
    expect(state.batchStart).toBeNull()
    expect(state.configuration.frame.stack).toBe(560)
    expect(state.history.past).toHaveLength(2)
    expect(state.history.past[1].configuration.frame.stack).toBe(540)
  })

  it('commits only its own owners on unmount, preserving another control or stage batch', () => {
    const { unmount } = render(<ControlPanel />)
    act(() => {
      useFittingStore.getState().beginBatch('default')
      useFittingStore.getState().applyBatchParameters([{ path: 'frame.stack', value: 540 }])
    })
    unmount()
    const state = useFittingStore.getState()
    expect(state.batchStart).not.toBeNull()
    expect(state.batchOwner).toBe('default')
    expect(state.configuration.frame.stack).toBe(540)
  })

  it('updates panel copy cleanly when switching between zh-CN and en', async () => {
    render(<ControlPanel />)

    expect(screen.getByText('FRAME LIBRARY')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: '车型与尺码' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /车架/ })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Stack 堆高' })).toBeInTheDocument()
    expect(screen.getByText('车架几何')).toBeInTheDocument()
    expect(screen.getByText('核心尺寸')).toBeInTheDocument()
    expect(
      screen.getByText('二维简化模型用于相对比较，不替代专业 Bike Fit。'),
    ).toBeInTheDocument()

    await act(async () => {
      await i18n.changeLanguage('en')
    })

    expect(await screen.findByRole('combobox', { name: 'Model and size' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Frame/ })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Stack height' })).toBeInTheDocument()
    expect(screen.getByText('Frame geometry')).toBeInTheDocument()
    expect(screen.getByText('Core dimensions')).toBeInTheDocument()
    expect(
      screen.getByText(
        'A simplified 2D model for relative comparison; it is not a substitute for a professional bike fit.',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Stack 堆高' })).not.toBeInTheDocument()

    await act(async () => {
      await i18n.changeLanguage('zh-CN')
    })
    expect(await screen.findByRole('textbox', { name: 'Stack 堆高' })).toBeInTheDocument()
  })
})
