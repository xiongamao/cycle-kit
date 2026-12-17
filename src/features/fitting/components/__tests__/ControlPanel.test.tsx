import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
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
    expect(useFittingStore.getState().configuration.frame.stack).toBe(521.8)
    expect(input).toHaveValue('521.8')
    fireEvent.blur(input)
    expect(useFittingStore.getState().configuration.frame.stack).toBe(521.8)
  })

  it('commits an active batch on lost pointer capture and on unmount', () => {
    const { unmount } = render(<ControlPanel />)
    const thumb = screen.getByRole('slider', { name: 'Stack 堆高' })
    const sliderRoot = thumb.parentElement
    expect(sliderRoot).not.toBeNull()

    act(() => {
      useFittingStore.getState().beginBatch()
      useFittingStore.getState().applyBatchParameters([{ path: 'frame.stack', value: 540 }])
    })
    expect(useFittingStore.getState().batchStart).not.toBeNull()
    if (sliderRoot) fireEvent.lostPointerCapture(sliderRoot)
    expect(useFittingStore.getState().batchStart).toBeNull()
    expect(useFittingStore.getState().history.past).toHaveLength(1)
    expect(useFittingStore.getState().history.past[0].configuration.frame.stack).toBe(522)

    act(() => {
      useFittingStore.getState().beginBatch()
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
