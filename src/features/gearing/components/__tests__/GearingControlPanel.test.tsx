import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { CASSETTE_PRESETS } from '@/features/gearing/domain'
import {
  GEARING_STORE_KEY,
  getInitialGearingState,
  useGearingStore,
} from '@/features/gearing/store/useGearingStore'
import i18n from '@/i18n'
import { GearingControlPanel } from '../GearingControlPanel'

function resetStore() {
  localStorage.removeItem(GEARING_STORE_KEY)
  useGearingStore.setState(getInitialGearingState())
  localStorage.removeItem(GEARING_STORE_KEY)
}

function g(key: string, options?: Record<string, unknown>): string {
  return String(i18n.t(key, { ns: 'gearing', ...options } as never))
}

function mockSliderRect(root: HTMLElement, width = 90) {
  let capturedPointer: number | null = null
  root.setPointerCapture = (pointerId: number) => {
    capturedPointer = pointerId
  }
  root.hasPointerCapture = (pointerId: number) => capturedPointer === pointerId
  root.releasePointerCapture = (pointerId: number) => {
    if (capturedPointer === pointerId) capturedPointer = null
  }
  root.getBoundingClientRect = () =>
    ({
      left: 0,
      top: 0,
      right: width,
      bottom: 6,
      width,
      height: 6,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }) as DOMRect
}

async function chooseOption(trigger: HTMLElement, optionName: RegExp) {
  fireEvent.pointerDown(trigger, {
    button: 0,
    ctrlKey: false,
    pointerType: 'mouse',
  })
  const option = await screen.findByRole('option', { name: optionName })
  fireEvent.click(option)
}

describe('GearingControlPanel', () => {
  beforeEach(async () => {
    resetStore()
    await i18n.changeLanguage('zh-CN')
  })

  afterEach(async () => {
    resetStore()
    await i18n.changeLanguage('zh-CN')
  })

  it('centers tab triggers and renders native select scrolling without scroll buttons', async () => {
    render(<GearingControlPanel variant="detail" />)
    const tabs = screen.getAllByRole('tab')
    expect(tabs).toHaveLength(4)
    for (const tab of tabs) {
      expect(tab).toHaveClass('justify-center')
    }

    const trigger = screen.getByRole('combobox', { name: g('cassette.presetLabel') })
    fireEvent.pointerDown(trigger, {
      button: 0,
      ctrlKey: false,
      pointerType: 'mouse',
    })
    await screen.findByRole('option', { name: /11–32 · 8 速/ })
    const viewport = document.querySelector('[data-radix-select-viewport]') as HTMLElement | null
    expect(viewport).not.toBeNull()
    expect(viewport).toHaveClass(
      'max-h-[min(22rem,var(--radix-select-content-available-height))]',
      'overflow-y-auto',
      'p-1.5',
    )
    const scrollButtons = [
      ...document.querySelectorAll('[data-radix-popper-content-wrapper] [aria-hidden="true"]'),
    ].filter((element) => (element as HTMLElement).style.flexShrink === '0')
    expect(scrollButtons).toHaveLength(0)
  })

  it('renders the quick header, summary pill and bike preset select while preserving cadence preferences', async () => {
    act(() => {
      useGearingStore.getState().setCadence(95)
      useGearingStore.getState().setSpeedUnit('mph')
    })
    const { container } = render(<GearingControlPanel />)
    const summary = container.querySelector('[data-part="drivetrain-summary"]')
    expect(summary).not.toBeNull()
    expect(summary?.textContent).toContain('2×')
    expect(summary?.textContent).toContain('12速')
    expect(summary?.textContent).toContain('700C')
    expect(summary?.textContent).toContain('28mm')

    const trigger = screen.getByRole('combobox', { name: g('presets.selectLabel') })
    expect(trigger).toHaveTextContent(g('presets.bike.road-compact-2x.name'))

    await chooseOption(trigger, /气动单盘 14 速/)
    await waitFor(() => {
      expect(useGearingStore.getState().selectedPresetId).toBe('aero-1x-14s')
    })
    const state = useGearingStore.getState()
    expect(state.configuration.drivetrainMode).toBe('1x')
    expect(state.configuration.chainrings).toEqual([50])
    expect(state.configuration.cogs).toEqual(CASSETTE_PRESETS.find((preset) => preset.id === '10-52-14s')?.cogs)
    expect(state.configuration.wheel).toEqual({
      rimId: '700c',
      tireWidthMm: 28,
      customCircumferenceMm: null,
    })
    expect(state.configuration.cadenceRpm).toBe(95)
    expect(state.configuration.speedUnit).toBe('mph')
    expect(summary?.textContent).toContain('1×')
    expect(summary?.textContent).toContain('14速')
  })

  it('switches drivetrain modes and chainring presets from quick controls', () => {
    render(<GearingControlPanel />)

    const threeX = screen.getByRole('button', { name: g('drivetrain.modes.3x') })
    expect(threeX).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(threeX)
    let state = useGearingStore.getState()
    expect(state.configuration.drivetrainMode).toBe('3x')
    expect(state.configuration.chainrings).toEqual([48, 36, 26])
    expect(state.past).toHaveLength(1)
    expect(threeX).toHaveAttribute('aria-pressed', 'true')
    expect(state.selectedPresetId).toBe('custom')

    fireEvent.click(screen.getByRole('button', { name: '50/39/30' }))
    state = useGearingStore.getState()
    expect(state.configuration.chainrings).toEqual([50, 39, 30])
    expect(screen.getByRole('button', { name: '50/39/30' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('commits chainring input drafts on blur and rollbacks on Escape without stale overwrites', async () => {
    render(<GearingControlPanel />)
    const outerLabel = g('drivetrain.ringInputAria', {
      role: g('drivetrain.ringRoles.outer'),
    })
    const input = screen.getByRole('textbox', { name: outerLabel })
    expect(input).toHaveValue('50')

    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '60' } })
    expect(useGearingStore.getState().configuration.chainrings).toEqual([50, 34])
    fireEvent.blur(input)
    expect(useGearingStore.getState().configuration.chainrings).toEqual([60, 34])
    expect(useGearingStore.getState().past).toHaveLength(1)
    expect(input).toHaveValue('60')

    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '40' } })
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(input).toHaveValue('60')
    expect(useGearingStore.getState().configuration.chainrings).toEqual([60, 34])
    expect(useGearingStore.getState().past).toHaveLength(1)

    fireEvent.focus(input)
    act(() => {
      useGearingStore.getState().applyBikePreset('road-race-2x')
    })
    expect(input).toHaveValue('52')
    fireEvent.blur(input)
    expect(useGearingStore.getState().configuration.chainrings).toEqual([52, 36])
    expect(useGearingStore.getState().selectedPresetId).toBe('road-race-2x')
  })

  it('selects cassette presets and expands the quick custom cassette editor', async () => {
    const { container } = render(<GearingControlPanel />)
    const trigger = screen.getByRole('combobox', { name: g('cassette.presetLabel') })
    expect(trigger).toHaveTextContent(g('presets.cassettes.11-34-12s'))

    await chooseOption(trigger, /11–28 · 10 速/)
    await waitFor(() => {
      expect(useGearingStore.getState().configuration.cogs).toEqual([
        11, 12, 13, 14, 15, 17, 19, 21, 24, 28,
      ])
    })
    expect(trigger).toHaveTextContent(g('presets.cassettes.11-28-10s'))
    expect(useGearingStore.getState().selectedPresetId).toBe('custom')

    expect(container.querySelector('[data-part="cassette-editor"]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: g('cassette.customToggle') }))
    await waitFor(() => {
      expect(container.querySelector('[data-part="cassette-editor"]')).not.toBeNull()
    })
    expect(screen.getAllByRole('textbox', { name: /片飞轮齿数/ })).toHaveLength(10)
  })

  it('groups cassette presets by speed with labels and separators and selects new 8s and 11s presets', async () => {
    render(<GearingControlPanel />)
    const trigger = screen.getByRole('combobox', { name: g('cassette.presetLabel') })
    fireEvent.pointerDown(trigger, {
      button: 0,
      ctrlKey: false,
      pointerType: 'mouse',
    })
    await screen.findByRole('option', { name: /11–32 · 8 速/ })

    const labels = [...document.querySelectorAll('[data-part="cassette-speed-label"]')]
    expect(labels.map((label) => label.textContent)).toEqual(
      [7, 8, 9, 10, 11, 12, 13, 14].map((count) =>
        g('cassette.speedGroupLabel', { count }),
      ),
    )
    const groups = [...document.querySelectorAll('[data-part="cassette-speed-group"]')]
    expect(groups.map((group) => group.getAttribute('data-speed'))).toEqual([
      '7', '8', '9', '10', '11', '12', '13', '14',
    ])
    const separators = [...document.querySelectorAll('[data-part="cassette-speed-separator"]')]
    expect(separators).toHaveLength(8)

    fireEvent.click(screen.getByRole('option', { name: /11–32 · 8 速/ }))
    await waitFor(() => {
      expect(useGearingStore.getState().configuration.cogs).toEqual([
        11, 13, 15, 18, 21, 24, 28, 32,
      ])
    })
    expect(trigger).toHaveTextContent(g('presets.cassettes.11-32-8s'))

    await chooseOption(trigger, /11–30 · 11 速/)
    await waitFor(() => {
      expect(useGearingStore.getState().configuration.cogs).toEqual([
        11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30,
      ])
    })
    expect(trigger).toHaveTextContent(g('presets.cassettes.11-30-11s'))
  })

  it('updates wheel rim, tire width chips, slider and live ETRTO readout', () => {
    const { container } = render(<GearingControlPanel />)
    const readout = () => container.querySelector('[data-part="wheel-readout"]')?.textContent ?? ''
    expect(readout()).toContain('28-622')
    expect(readout()).toContain('2130')

    const rimTrigger = screen.getByRole('combobox', { name: g('wheel.rimLabel') })
    return chooseOption(rimTrigger, /650B/).then(() => {
      const state = useGearingStore.getState()
      expect(state.configuration.wheel).toEqual({
        rimId: '650b',
        tireWidthMm: 42,
        customCircumferenceMm: null,
      })
      expect(readout()).toContain('42-584')
      expect(readout()).toContain('2099')

      fireEvent.click(
        screen.getByRole('button', { name: g('wheel.tireWidthChipAria', { width: 47 }) }),
      )
      expect(useGearingStore.getState().configuration.wheel.tireWidthMm).toBe(47)
      expect(readout()).toContain('47-584')
      expect(readout()).toContain('2130')

      const slider = screen.getByRole('slider', { name: g('wheel.tireWidthLabel') })
      expect(slider).toHaveAttribute('aria-valuemin', '18')
      expect(slider).toHaveAttribute('aria-valuemax', '75')
      fireEvent.keyDown(slider, { key: 'ArrowRight' })
      expect(useGearingStore.getState().configuration.wheel.tireWidthMm).toBe(48)
    })
  })

  it('updates cadence through quick pills, speed units and an owner-aware slider drag', () => {
    render(<GearingControlPanel />)
    const slider = screen.getByRole('slider', { name: g('cadence.targetLabel') })
    expect(slider).toHaveAttribute('aria-valuemin', '40')
    expect(slider).toHaveAttribute('aria-valuemax', '130')
    expect(slider).toHaveAttribute('aria-valuenow', '90')

    const pill80 = screen.getByRole('button', { name: '80' })
    fireEvent.click(pill80)
    expect(useGearingStore.getState().configuration.cadenceRpm).toBe(80)
    expect(pill80).toHaveAttribute('aria-pressed', 'true')
    expect(useGearingStore.getState().past).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: '90' }))
    expect(useGearingStore.getState().configuration.cadenceRpm).toBe(90)

    const mphButton = screen.getByRole('button', { name: g('cadence.units.mph') })
    fireEvent.click(mphButton)
    expect(useGearingStore.getState().configuration.speedUnit).toBe('mph')
    expect(mphButton).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: g('cadence.units.kmh') })).toHaveAttribute(
      'aria-pressed',
      'false',
    )

    const sliderRoot = slider.parentElement?.parentElement
    expect(sliderRoot).not.toBeNull()
    if (!sliderRoot) return
    mockSliderRect(sliderRoot, 90)

    fireEvent.pointerDown(sliderRoot, {
      pointerId: 7,
      pointerType: 'mouse',
      button: 0,
      clientX: 50,
      clientY: 0,
    })
    expect(useGearingStore.getState().batchOwner).toBe('slider:cadenceRpm')
    const historyBeforeDrag = useGearingStore.getState().past.length
    for (let cadence = 91; cadence <= 100; cadence += 1) {
      fireEvent.pointerMove(sliderRoot, {
        pointerId: 7,
        pointerType: 'mouse',
        clientX: cadence - 40,
        clientY: 0,
      })
    }
    expect(useGearingStore.getState().configuration.cadenceRpm).toBe(100)
    expect(useGearingStore.getState().past).toHaveLength(historyBeforeDrag)

    fireEvent.pointerUp(sliderRoot, {
      pointerId: 7,
      pointerType: 'mouse',
      clientX: 60,
      clientY: 0,
    })
    const state = useGearingStore.getState()
    expect(state.batchStart).toBeNull()
    expect(state.batchOwner).toBeNull()
    expect(state.configuration.cadenceRpm).toBe(100)
    expect(state.past).toHaveLength(historyBeforeDrag + 1)
    expect(state.past.at(-1)?.cadenceRpm).toBe(90)
  })

  it('exposes accessible labels on every quick slider thumb', () => {
    render(<GearingControlPanel />)
    const sliders = screen.getAllByRole('slider')
    expect(sliders).toHaveLength(4)
    for (const slider of sliders) {
      expect(slider.getAttribute('aria-label')).toBeTruthy()
    }
    expect(screen.getByRole('slider', { name: g('wheel.tireWidthLabel') })).toBeInTheDocument()
    expect(screen.getByRole('slider', { name: g('cadence.targetLabel') })).toBeInTheDocument()
    expect(
      screen.getByRole('slider', { name: g('cadence.compare.slotSliderAria', { slot: 1 }) }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('slider', { name: g('cadence.compare.slotSliderAria', { slot: 2 }) }),
    ).toBeInTheDocument()
  })

  it('edits, removes and adds cogs in the expanded detail cassette editor', () => {
    const { container } = render(<GearingControlPanel variant="detail" />)
    const cogGrid = container.querySelector('[data-part="cassette-cog-grid"]') as HTMLElement | null
    expect(cogGrid).not.toBeNull()
    expect(cogGrid).toHaveClass('grid-cols-2', 'gap-2')
    expect(cogGrid).not.toHaveClass('sm:grid-cols-3')
    const cogOne = screen.getByRole('textbox', {
      name: g('cassette.cogInputAria', { index: 1 }),
    })
    expect(cogOne).toHaveValue('11')
    expect(cogOne).toHaveClass(
      'w-14',
      'min-w-[56px]',
      'px-2',
      'text-center',
      'text-[13px]',
      'tabular-nums',
    )

    fireEvent.focus(cogOne)
    fireEvent.change(cogOne, { target: { value: '9' } })
    expect(useGearingStore.getState().configuration.cogs[0]).toBe(11)
    fireEvent.blur(cogOne)
    expect(useGearingStore.getState().configuration.cogs).toEqual([
      9, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34,
    ])
    expect(useGearingStore.getState().past).toHaveLength(1)

    const cogTwoLabel = g('cassette.cogInputAria', { index: 2 })
    const cogTwo = screen.getByRole('textbox', { name: cogTwoLabel })
    expect(cogTwo).toHaveValue('12')
    fireEvent.focus(cogTwo)
    fireEvent.change(cogTwo, { target: { value: '40' } })
    fireEvent.keyDown(cogTwo, { key: 'Escape' })
    expect(cogTwo).toHaveValue('12')
    expect(useGearingStore.getState().configuration.cogs).toEqual([
      9, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34,
    ])
    expect(useGearingStore.getState().past).toHaveLength(1)

    const removeFirst = screen.getByRole('button', {
      name: g('cassette.removeCogAria', { index: 1, teeth: 9 }),
    })
    fireEvent.click(removeFirst)
    expect(useGearingStore.getState().configuration.cogs).not.toContain(9)
    expect(useGearingStore.getState().configuration.cogs).toHaveLength(11)

    const addButton = screen.getByRole('button', { name: /添加飞轮片/ })
    fireEvent.click(addButton)
    expect(useGearingStore.getState().configuration.cogs).toContain(38)
    expect(useGearingStore.getState().configuration.cogs).toHaveLength(12)

    act(() => {
      useGearingStore.getState().setCogs([11])
    })
    expect(
      screen.getByRole('button', { name: g('cassette.removeCogAria', { index: 1, teeth: 11 }) }),
    ).toBeDisabled()

    const fullRange = Array.from({ length: 15 }, (_, index) => 9 + index)
    act(() => {
      useGearingStore.getState().setCogs(fullRange)
    })
    expect(screen.getByRole('button', { name: /添加飞轮片/ })).toBeDisabled()
  })

  it('reverts a colliding cassette cog edit and preserves cassette speed count', () => {
    render(<GearingControlPanel variant="detail" />)
    const cogTwoLabel = g('cassette.cogInputAria', { index: 2 })
    const cogTwo = screen.getByRole('textbox', { name: cogTwoLabel })
    expect(cogTwo).toHaveValue('12')

    fireEvent.focus(cogTwo)
    fireEvent.change(cogTwo, { target: { value: '11' } })
    fireEvent.keyDown(cogTwo, { key: 'Enter' })
    expect(cogTwo).toHaveValue('12')
    let state = useGearingStore.getState()
    expect(state.configuration.cogs).toHaveLength(12)
    expect(state.configuration.cogs).toEqual([
      11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34,
    ])
    expect(state.past).toHaveLength(0)

    fireEvent.focus(cogTwo)
    fireEvent.change(cogTwo, { target: { value: '11' } })
    fireEvent.blur(cogTwo)
    expect(cogTwo).toHaveValue('12')
    state = useGearingStore.getState()
    expect(state.configuration.cogs).toHaveLength(12)
    expect(state.past).toHaveLength(0)
  })

  it('parses pasted cassette text and reports all localized error codes', () => {
    render(<GearingControlPanel variant="detail" />)
    const input = screen.getByRole('textbox', { name: g('cassette.pasteLabel') })
    const apply = screen.getByRole('button', { name: g('cassette.pasteApply') })

    fireEvent.change(input, { target: { value: '' } })
    fireEvent.click(apply)
    expect(screen.getByRole('alert')).toHaveTextContent(g('cassette.errors.EMPTY'))

    fireEvent.change(input, { target: { value: '11, x' } })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    fireEvent.click(apply)
    expect(screen.getByRole('alert')).toHaveTextContent(g('cassette.errors.INVALID_TOKEN'))

    fireEvent.change(input, { target: { value: '8, 11' } })
    fireEvent.click(apply)
    expect(screen.getByRole('alert')).toHaveTextContent(g('cassette.errors.OUT_OF_RANGE'))

    const sixteen = Array.from({ length: 16 }, (_, index) => 9 + index).join(', ')
    fireEvent.change(input, { target: { value: sixteen } })
    fireEvent.click(apply)
    expect(screen.getByRole('alert')).toHaveTextContent(g('cassette.errors.TOO_MANY_COGS'))

    fireEvent.change(input, { target: { value: '11, 12, 13' } })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    fireEvent.click(apply)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(useGearingStore.getState().configuration.cogs).toEqual([11, 12, 13])
  })

  it('generates a geometric cassette from the generator row', () => {
    render(<GearingControlPanel variant="detail" />)
    const speedsInput = screen.getByRole('textbox', {
      name: g('cassette.generator.speeds'),
    })
    const minInput = screen.getByRole('textbox', { name: g('cassette.generator.min') })
    const maxInput = screen.getByRole('textbox', { name: g('cassette.generator.max') })

    expect(speedsInput).toHaveValue('12')
    expect(minInput).toHaveValue('11')
    expect(maxInput).toHaveValue('34')

    fireEvent.focus(speedsInput)
    fireEvent.change(speedsInput, { target: { value: '7' } })
    fireEvent.blur(speedsInput)
    fireEvent.focus(maxInput)
    fireEvent.change(maxInput, { target: { value: '28' } })
    fireEvent.blur(maxInput)

    fireEvent.click(screen.getByRole('button', { name: g('cassette.generator.generate') }))
    expect(useGearingStore.getState().configuration.cogs).toEqual([
      11, 13, 15, 18, 21, 24, 28,
    ])
  })

  it('exposes all detail wheel controls including rim standards, measured circumference and reference wheel', async () => {
    const { container } = render(<GearingControlPanel variant="detail" />)
    const wheelTab = screen.getByRole('tab', { name: g('panel.tabs.wheel') })
    fireEvent.mouseDown(wheelTab, { button: 0 })
    expect(wheelTab).toHaveAttribute('aria-selected', 'true')

    const rimGroup = screen.getByRole('group', { name: g('wheel.rimLabel') })
    expect(within(rimGroup).getAllByRole('button')).toHaveLength(7)
    fireEvent.click(within(rimGroup).getByRole('button', { name: /650B/ }))

    const summary = () => container.querySelector('[data-part="wheel-summary"]')?.textContent ?? ''
    expect(summary()).toContain('42-584')
    expect(summary()).toContain('668')
    expect(summary()).toContain('2099')

    fireEvent.click(
      screen.getByRole('button', { name: g('wheel.tireWidthChipAria', { width: 47 }) }),
    )
    expect(summary()).toContain('47-584')
    expect(summary()).toContain('678')
    expect(summary()).toContain('2130')

    const manualSwitch = screen.getByRole('switch', {
      name: g('wheel.manualCircumference'),
    })
    expect(manualSwitch).not.toBeChecked()
    fireEvent.click(manualSwitch)
    expect(manualSwitch).toBeChecked()
    const manualInput = screen.getByRole('textbox', {
      name: g('wheel.manualCircumferenceLabel'),
    })
    expect(manualInput).toHaveValue('2130')
    fireEvent.focus(manualInput)
    fireEvent.change(manualInput, { target: { value: '2150' } })
    fireEvent.blur(manualInput)
    expect(useGearingStore.getState().configuration.wheel.customCircumferenceMm).toBe(2150)
    expect(summary()).toContain('2150')

    fireEvent.click(manualSwitch)
    expect(manualSwitch).not.toBeChecked()
    expect(
      screen.queryByRole('textbox', { name: g('wheel.manualCircumferenceLabel') }),
    ).not.toBeInTheDocument()
    expect(useGearingStore.getState().configuration.wheel.customCircumferenceMm).toBeNull()

    const referenceTrigger = screen.getByRole('combobox', {
      name: g('wheel.referenceWheelLabel'),
    })
    expect(referenceTrigger).toHaveTextContent(g('presets.referenceWheels.700x28c'))
    await chooseOption(referenceTrigger, /20×406（35c）/)
    await waitFor(() => {
      expect(useGearingStore.getState().configuration.referenceWheel).toEqual({
        rimId: '20-406',
        tireWidthMm: 35,
        customCircumferenceMm: null,
      })
    })
    expect(useGearingStore.getState().configuration.wheel.rimId).toBe('650b')
  })

  it('exposes detail cadence controls with comfort band inputs, sliders and cross-chain switch', () => {
    render(<GearingControlPanel variant="detail" />)
    const cadenceTab = screen.getByRole('tab', { name: g('panel.tabs.cadence') })
    fireEvent.mouseDown(cadenceTab, { button: 0 })
    expect(cadenceTab).toHaveAttribute('aria-selected', 'true')

    expect(screen.getByRole('slider', { name: g('cadence.targetLabel') })).toBeInTheDocument()
    expect(screen.getByRole('slider', { name: g('cadence.minLabel') })).toBeInTheDocument()
    expect(screen.getByRole('slider', { name: g('cadence.maxLabel') })).toBeInTheDocument()

    const minInput = screen.getByRole('textbox', { name: g('cadence.minLabel') })
    const maxInput = screen.getByRole('textbox', { name: g('cadence.maxLabel') })
    expect(minInput).toHaveValue('80')
    expect(maxInput).toHaveValue('100')

    fireEvent.focus(maxInput)
    fireEvent.change(maxInput, { target: { value: '120' } })
    fireEvent.blur(maxInput)
    expect(useGearingStore.getState().configuration.cadenceMaxRpm).toBe(120)

    fireEvent.focus(minInput)
    fireEvent.change(minInput, { target: { value: '90' } })
    fireEvent.blur(minInput)
    let state = useGearingStore.getState()
    expect(state.configuration.cadenceMinRpm).toBe(90)
    expect(state.configuration.cadenceMaxRpm).toBe(120)

    // The UI clamps min into the current max instead of inverting the band.
    fireEvent.focus(minInput)
    fireEvent.change(minInput, { target: { value: '140' } })
    fireEvent.blur(minInput)
    state = useGearingStore.getState()
    expect(state.configuration.cadenceMinRpm).toBe(120)
    expect(state.configuration.cadenceMaxRpm).toBe(120)

    fireEvent.click(screen.getByRole('button', { name: g('cadence.units.mph') }))
    expect(useGearingStore.getState().configuration.speedUnit).toBe('mph')

    const crossChainSwitch = screen.getByRole('switch', { name: g('cadence.dimCrossChain') })
    expect(crossChainSwitch).toBeChecked()
    fireEvent.click(crossChainSwitch)
    expect(crossChainSwitch).not.toBeChecked()
    expect(useGearingStore.getState().configuration.dimCrossChain).toBe(false)
  })

  it('renders full unified compare cadence controls in quick mode with sliders, inputs and 3 curated presets', () => {
    const { container } = render(<GearingControlPanel />)
    const slotEl = (slotIndex: 0 | 1) =>
      container.querySelector(`[data-part="compare-cadence-slot-${slotIndex}"]`) as HTMLElement
    const presetNameKey = {
      60: 'climb',
      75: 'endurance',
      110: 'sprint',
    } as const
    const presetLabel = (cadence: 60 | 75 | 110) =>
      g('cadence.compare.presetOption', {
        name: g(`cadence.compare.presets.${presetNameKey[cadence]}`),
        cadence,
      })

    for (const slotIndex of [0, 1] as const) {
      const slot = slotEl(slotIndex)
      expect(slot).not.toBeNull()
      const slider = within(slot).getByRole('slider', {
        name: g('cadence.compare.slotSliderAria', { slot: slotIndex + 1 }),
      })
      expect(slider).toHaveAttribute('aria-valuemin', '40')
      expect(slider).toHaveAttribute('aria-valuemax', '130')
      expect(
        within(slot).getByRole('textbox', {
          name: g('cadence.compare.slotInputAria', { slot: slotIndex + 1 }),
        }),
      ).toHaveValue(slotIndex === 0 ? '60' : '110')
      const presetGroup = within(slot).getByRole('group', {
        name: g('cadence.compare.slotPresetsAria', { slot: slotIndex + 1 }),
      })
      const presetButtons = within(presetGroup).getAllByRole('button')
      expect(presetButtons.map((button) => button.getAttribute('aria-label'))).toEqual([
        presetLabel(60),
        presetLabel(75),
        presetLabel(110),
      ])
    }

    const group0 = within(slotEl(0)).getByRole('group', {
      name: g('cadence.compare.slotPresetsAria', { slot: 1 }),
    })
    const group1 = within(slotEl(1)).getByRole('group', {
      name: g('cadence.compare.slotPresetsAria', { slot: 2 }),
    })
    // Presets colliding with the other active slot are disabled.
    expect(within(group0).getByRole('button', { name: presetLabel(110) })).toBeDisabled()
    expect(within(group1).getByRole('button', { name: presetLabel(60) })).toBeDisabled()
    expect(within(group0).getByRole('button', { name: presetLabel(75) })).not.toBeDisabled()

    fireEvent.click(within(group0).getByRole('button', { name: presetLabel(75) }))
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([75, 110])
    expect(within(slotEl(0)).getByRole('textbox', { name: g('cadence.compare.slotInputAria', { slot: 1 }) })).toHaveValue('75')

    // Target cadence also supports direct numeric editing with Escape rollback.
    const targetInput = screen.getByRole('textbox', { name: g('cadence.targetLabel') })
    expect(targetInput).toHaveValue('90')
    fireEvent.focus(targetInput)
    fireEvent.change(targetInput, { target: { value: '105' } })
    fireEvent.blur(targetInput)
    expect(useGearingStore.getState().configuration.cadenceRpm).toBe(105)
    fireEvent.focus(targetInput)
    fireEvent.change(targetInput, { target: { value: '120' } })
    fireEvent.keyDown(targetInput, { key: 'Escape' })
    expect(targetInput).toHaveValue('105')

    // Toggling slot 2 off collapses its slider/presets and keeps slot 1 intact.
    const switch1 = within(slotEl(1)).getByRole('switch', {
      name: g('cadence.compare.slotToggleAria', { slot: 2 }),
    })
    fireEvent.click(switch1)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([75])
    expect(
      within(slotEl(1)).queryByRole('slider', {
        name: g('cadence.compare.slotSliderAria', { slot: 2 }),
      }),
    ).not.toBeInTheDocument()
    expect(
      within(slotEl(1)).queryByRole('textbox', {
        name: g('cadence.compare.slotInputAria', { slot: 2 }),
      }),
    ).not.toBeInTheDocument()
    expect(within(slotEl(1)).getByText(g('cadence.compare.off'))).toBeInTheDocument()

    // Turning slot 2 back on restores its non-colliding default (110 != 75).
    fireEvent.click(switch1)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([75, 110])
    expect(
      within(slotEl(1)).getByRole('textbox', {
        name: g('cadence.compare.slotInputAria', { slot: 2 }),
      }),
    ).toHaveValue('110')
  })

  it('edits comparison cadence slots with explicit order, duplicate no-op, presets and Escape rollback', () => {
    const { container } = render(<GearingControlPanel variant="detail" />)
    fireEvent.mouseDown(screen.getByRole('tab', { name: g('panel.tabs.cadence') }), {
      button: 0,
    })

    const slot0 = container.querySelector('[data-part="compare-cadence-slot-0"]') as HTMLElement
    const slot1 = container.querySelector('[data-part="compare-cadence-slot-1"]') as HTMLElement
    expect(slot0).not.toBeNull()
    expect(slot1).not.toBeNull()
    if (!slot0 || !slot1) return

    const switch0 = within(slot0).getByRole('switch', {
      name: g('cadence.compare.slotToggleAria', { slot: 1 }),
    })
    const switch1 = within(slot1).getByRole('switch', {
      name: g('cadence.compare.slotToggleAria', { slot: 2 }),
    })
    const input0 = within(slot0).getByRole('textbox', {
      name: g('cadence.compare.slotInputAria', { slot: 1 }),
    })
    const input1 = within(slot1).getByRole('textbox', {
      name: g('cadence.compare.slotInputAria', { slot: 2 }),
    })
    expect(switch0).toBeChecked()
    expect(switch1).toBeChecked()
    expect(input0).toHaveValue('60')
    expect(input1).toHaveValue('110')
    expect(
      within(slot0).getByRole('slider', {
        name: g('cadence.compare.slotSliderAria', { slot: 1 }),
      }),
    ).toBeInTheDocument()
    expect(
      within(slot1).getByRole('slider', {
        name: g('cadence.compare.slotSliderAria', { slot: 2 }),
      }),
    ).toBeInTheDocument()
    expect(
      within(
        within(slot0).getByRole('group', {
          name: g('cadence.compare.slotPresetsAria', { slot: 1 }),
        }),
      ).getAllByRole('button'),
    ).toHaveLength(3)

    // Editing slot 0 to the value already used by slot 1 is a no-op and resets the draft.
    const historyBeforeDuplicate = useGearingStore.getState().past.length
    fireEvent.focus(input0)
    fireEvent.change(input0, { target: { value: '110' } })
    fireEvent.blur(input0)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([60, 110])
    expect(useGearingStore.getState().past).toHaveLength(historyBeforeDuplicate)
    expect(input0).toHaveValue('60')

    // Explicit slot order: editing slot 0 to 95 keeps it as slot 0.
    fireEvent.focus(input0)
    fireEvent.change(input0, { target: { value: '95' } })
    fireEvent.blur(input0)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([95, 110])
    expect(input0).toHaveValue('95')

    // Editing slot 0 above slot 1 does not sort it into slot 1.
    fireEvent.focus(input0)
    fireEvent.change(input0, { target: { value: '120' } })
    fireEvent.blur(input0)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([120, 110])
    expect(input0).toHaveValue('120')

    fireEvent.focus(input0)
    fireEvent.change(input0, { target: { value: '82' } })
    fireEvent.keyDown(input0, { key: 'Escape' })
    expect(input0).toHaveValue('120')
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([120, 110])

    fireEvent.click(switch1)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([120])
    expect(switch1).not.toBeChecked()
    expect(
      within(slot1).queryByRole('textbox', {
        name: g('cadence.compare.slotInputAria', { slot: 2 }),
      }),
    ).not.toBeInTheDocument()
    expect(within(slot1).getByText(g('cadence.compare.off'))).toBeInTheDocument()
    fireEvent.click(switch1)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([120, 110])
    expect(switch1).toBeChecked()

    act(() => {
      useGearingStore.getState().setCompareCadences([])
    })
    expect(switch0).not.toBeChecked()
    expect(
      within(slot0).queryByRole('textbox', {
        name: g('cadence.compare.slotInputAria', { slot: 1 }),
      }),
    ).not.toBeInTheDocument()
    expect(
      container.querySelector('[data-part="compare-cadence-slot-1"]'),
    ).toBeNull()
    fireEvent.click(switch0)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([60])
    expect(switch0).toBeChecked()
    const revealedSlot1 = container.querySelector(
      '[data-part="compare-cadence-slot-1"]',
    ) as HTMLElement | null
    expect(revealedSlot1).not.toBeNull()
    if (!revealedSlot1) return
    expect(
      within(revealedSlot1).getByRole('switch', {
        name: g('cadence.compare.slotToggleAria', { slot: 2 }),
      }),
    ).not.toBeChecked()
    const preset75 = within(
      within(slot0).getByRole('group', {
        name: g('cadence.compare.slotPresetsAria', { slot: 1 }),
      }),
    ).getByRole('button', {
      name: g('cadence.compare.presetOption', {
        name: g('cadence.compare.presets.endurance'),
        cadence: 75,
      }),
    })
    fireEvent.click(preset75)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([75])
    expect(
      within(slot0).getByRole('textbox', {
        name: g('cadence.compare.slotInputAria', { slot: 1 }),
      }),
    ).toHaveValue('75')
  })

  it('drags compare cadence slot 0 smoothly across slot 1 value in one batched undo step', () => {
    act(() => {
      useGearingStore.getState().setCompareCadences([109, 110])
    })
    render(<GearingControlPanel variant="detail" />)
    fireEvent.mouseDown(screen.getByRole('tab', { name: g('panel.tabs.cadence') }), {
      button: 0,
    })
    const slider = screen.getByRole('slider', {
      name: g('cadence.compare.slotSliderAria', { slot: 1 }),
    })
    expect(slider).toHaveAttribute('aria-valuenow', '109')
    const sliderRoot = slider.parentElement?.parentElement
    expect(sliderRoot).not.toBeNull()
    if (!sliderRoot) return
    mockSliderRect(sliderRoot, 90)
    const historyBefore = useGearingStore.getState().past.length

    // value = 40 + clientX when width === 90 and range === 40..130.
    fireEvent.pointerDown(sliderRoot, {
      pointerId: 7,
      pointerType: 'mouse',
      button: 0,
      clientX: 69,
      clientY: 0,
    })
    expect(useGearingStore.getState().batchOwner).toBe('slider:compareCadence-0')

    fireEvent.pointerMove(sliderRoot, {
      pointerId: 7,
      pointerType: 'mouse',
      clientX: 70,
      clientY: 0,
    })
    // 110 collides with slot 1: slider skips cleanly to 111, slot 1 remains enabled.
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([111, 110])
    expect(useGearingStore.getState().past).toHaveLength(historyBefore)
    expect(
      screen.getByRole('switch', { name: g('cadence.compare.slotToggleAria', { slot: 2 }) }),
    ).toBeChecked()

    fireEvent.pointerMove(sliderRoot, {
      pointerId: 7,
      pointerType: 'mouse',
      clientX: 71,
      clientY: 0,
    })
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([111, 110])
    expect(useGearingStore.getState().past).toHaveLength(historyBefore)

    fireEvent.pointerUp(sliderRoot, {
      pointerId: 7,
      pointerType: 'mouse',
      clientX: 71,
      clientY: 0,
    })
    const state = useGearingStore.getState()
    expect(state.batchStart).toBeNull()
    expect(state.batchOwner).toBeNull()
    expect(state.configuration.compareCadencesRpm).toEqual([111, 110])
    expect(state.past).toHaveLength(historyBefore + 1)
    expect(state.past.at(-1)?.compareCadencesRpm).toEqual([109, 110])
    expect(
      screen.getByRole('switch', { name: g('cadence.compare.slotToggleAria', { slot: 2 }) }),
    ).toBeChecked()
  })

  it('progressively reveals Scenario 2 only after Scenario 1 is enabled', () => {
    const { container } = render(<GearingControlPanel variant="detail" />)
    fireEvent.mouseDown(screen.getByRole('tab', { name: g('panel.tabs.cadence') }), {
      button: 0,
    })
    act(() => {
      useGearingStore.getState().setCompareCadences([])
    })
    const slot0 = container.querySelector(
      '[data-part="compare-cadence-slot-0"]',
    ) as HTMLElement
    expect(slot0).not.toBeNull()
    expect(
      container.querySelector('[data-part="compare-cadence-slot-1"]'),
    ).toBeNull()
    const switch0 = within(slot0).getByRole('switch', {
      name: g('cadence.compare.slotToggleAria', { slot: 1 }),
    })
    expect(switch0).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(switch0)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([60])
    expect(switch0).toHaveAttribute('aria-checked', 'true')
    const slot1 = container.querySelector(
      '[data-part="compare-cadence-slot-1"]',
    ) as HTMLElement | null
    expect(slot1).not.toBeNull()
    if (!slot1) return
    const switch1 = within(slot1).getByRole('switch', {
      name: g('cadence.compare.slotToggleAria', { slot: 2 }),
    })
    expect(switch1).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(switch1)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([60, 110])
    expect(switch1).toHaveAttribute('aria-checked', 'true')
  })

  it('skips an occupied slider value with arrow keys', () => {
    const { container } = render(<GearingControlPanel variant="detail" />)
    fireEvent.mouseDown(screen.getByRole('tab', { name: g('panel.tabs.cadence') }), {
      button: 0,
    })
    act(() => {
      useGearingStore.getState().setCompareCadences([109, 110])
    })
    const slider0 = within(
      container.querySelector('[data-part="compare-cadence-slot-0"]') as HTMLElement,
    ).getByRole('slider', {
      name: g('cadence.compare.slotSliderAria', { slot: 1 }),
    })
    expect(slider0).toHaveAttribute('aria-valuenow', '109')
    fireEvent.keyDown(slider0, { key: 'ArrowRight' })
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([111, 110])
    expect(slider0).toHaveAttribute('aria-valuenow', '111')
    fireEvent.keyDown(slider0, { key: 'ArrowLeft' })
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([109, 110])
    expect(slider0).toHaveAttribute('aria-valuenow', '109')
  })

  it('renders a lone 110 rpm comparison cadence with slot-0 amber in the detail panel', () => {
    const { container } = render(<GearingControlPanel variant="detail" />)
    fireEvent.mouseDown(screen.getByRole('tab', { name: g('panel.tabs.cadence') }), {
      button: 0,
    })
    act(() => {
      useGearingStore.getState().setCompareCadences([110])
    })
    const slot0 = container.querySelector('[data-part="compare-cadence-slot-0"]') as HTMLElement
    const slot1 = container.querySelector('[data-part="compare-cadence-slot-1"]') as HTMLElement
    expect(slot0).not.toBeNull()
    expect(slot1).not.toBeNull()
    if (!slot0 || !slot1) return

    const dot0 = slot0.querySelector('span[aria-hidden="true"]') as HTMLElement | null
    const dot1 = slot1.querySelector('span[aria-hidden="true"]') as HTMLElement | null
    expect(dot0?.style.backgroundColor).toBe('rgb(245, 185, 66)')
    expect(dot1?.style.backgroundColor).toBe('rgb(86, 212, 255)')
    expect(
      within(slot0).getByRole('textbox', {
        name: g('cadence.compare.slotInputAria', { slot: 1 }),
      }),
    ).toHaveValue('110')
    const switch1 = within(slot1).getByRole('switch', {
      name: g('cadence.compare.slotToggleAria', { slot: 2 }),
    })
    expect(switch1).not.toBeChecked()
    fireEvent.click(switch1)
    expect(useGearingStore.getState().configuration.compareCadencesRpm).toEqual([110, 60])
    expect(
      within(slot1).getByRole('textbox', {
        name: g('cadence.compare.slotInputAria', { slot: 2 }),
      }),
    ).toHaveValue('60')
  })

  it('keeps detail quick pills and target cadence in sync', () => {
    render(<GearingControlPanel variant="detail" />)
    fireEvent.mouseDown(screen.getByRole('tab', { name: g('panel.tabs.cadence') }), {
      button: 0,
    })
    fireEvent.click(screen.getByRole('button', { name: '100' }))
    expect(useGearingStore.getState().configuration.cadenceRpm).toBe(100)
    expect(screen.getByRole('button', { name: '100' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('renders detail climbing tab with scenarios, fitness presets and collapsible advanced physics', () => {
    render(<GearingControlPanel variant="detail" />)
    fireEvent.mouseDown(screen.getByRole('tab', { name: g('panel.tabs.climbing') }), {
      button: 0,
    })

    fireEvent.click(screen.getByRole('button', { name: g('climbing.scenarios.steepRamp') }))
    expect(useGearingStore.getState().configuration.climbing.gradientPct).toBe(10)

    fireEvent.click(screen.getByRole('button', { name: new RegExp(g('climbing.fitness.presets.trained.name')) }))
    expect(useGearingStore.getState().configuration.climbing.flatCruiseKmh).toBe(32)
    expect(useGearingStore.getState().configuration.climbing.effortMode).toBe('flatSpeed')

    fireEvent.click(screen.getByRole('button', { name: '85' }))
    expect(useGearingStore.getState().configuration.climbing.targetCadenceRpm).toBe(85)

    // Advanced physics starts collapsed
    expect(
      screen.queryByRole('button', { name: g('climbing.advanced.modes.watts') }),
    ).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: g('climbing.advanced.toggle') }))
    fireEvent.click(screen.getByRole('button', { name: g('climbing.advanced.modes.watts') }))
    expect(useGearingStore.getState().configuration.climbing.effortMode).toBe('watts')

    fireEvent.click(screen.getByRole('button', { name: g('climbing.advanced.surfaces.gravel') }))
    expect(useGearingStore.getState().configuration.climbing.surface).toBe('gravel')
  })

  it('shows compact climbing controls in quick mode only when stageView is climbing', () => {
    const { container } = render(<GearingControlPanel variant="quick" />)
    expect(container.querySelector('[data-part="quick-climbing-controls"]')).toBeNull()

    act(() => {
      useGearingStore.getState().setStageView('climbing')
    })
    expect(container.querySelector('[data-part="quick-climbing-controls"]')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: g('climbing.scenarios.wall') }))
    expect(useGearingStore.getState().configuration.climbing.gradientPct).toBe(14)
  })

  it('steps flat-cruise slider in canonical km/h with mph aria-valuetext and ignores composing Enter', () => {
    act(() => {
      useGearingStore.getState().setSpeedUnit('mph')
      useGearingStore.getState().setClimbingFlatCruise(15)
    })
    render(<GearingControlPanel variant="detail" />)
    fireEvent.mouseDown(screen.getByRole('tab', { name: g('panel.tabs.climbing') }), {
      button: 0,
    })

    const flatSlider = screen.getByRole('slider', {
      name: g('climbing.fitness.flatSpeedSliderAria'),
    })
    expect(flatSlider).toHaveAttribute('aria-valuenow', '15')
    expect(flatSlider).toHaveAttribute('aria-valuemin', '15')
    expect(flatSlider).toHaveAttribute('aria-valuetext', '9.3 mph')
    fireEvent.keyDown(flatSlider, { key: 'Home' })
    expect(useGearingStore.getState().configuration.climbing.flatCruiseKmh).toBe(15)

    const gradeInput = screen.getByRole('textbox', {
      name: g('climbing.gradientInputAria'),
    })
    fireEvent.focus(gradeInput)
    fireEvent.change(gradeInput, { target: { value: '13' } })
    fireEvent.keyDown(gradeInput, { key: 'Enter', isComposing: true })
    expect(useGearingStore.getState().configuration.climbing.gradientPct).toBe(8)
    fireEvent.keyDown(gradeInput, { key: 'Enter', keyCode: 229 })
    expect(useGearingStore.getState().configuration.climbing.gradientPct).toBe(8)
    fireEvent.keyDown(gradeInput, { key: 'Enter' })
    expect(useGearingStore.getState().configuration.climbing.gradientPct).toBe(13)
  })
})
