import { ChevronDown } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/Badge'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/Collapsible'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/Select'
import { Switch } from '@/components/ui/Switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs'
import {
  BIKE_GEARING_PRESETS,
  CHAINRING_PRESETS,
  CLIMBING_BOUNDS,
  CLIMBING_FITNESS_PRESETS,
  CLIMBING_GRADE_SCENARIOS,
  CLIMBING_SURFACE_CRR,
  REFERENCE_WHEEL_PRESETS,
  RIM_STANDARDS,
  kmhToUnit,
  matchFitnessPresetId,
  resolveEffectivePowerW,
  resolveWheelMetrics,
  solveSteadySpeedKmh,
  splitCompareCadenceSlots,
  unitToKmh,
} from '@/features/gearing/domain'
import type {
  BikePresetId,
  ClimbingSurfaceId,
  DrivetrainMode,
  RimStandardId,
  SpeedUnit,
  WheelConfig,
} from '@/features/gearing/domain'
import {
  CADENCE_MAX,
  CADENCE_MIN,
  useGearingStore,
} from '@/features/gearing/store/useGearingStore'
import { cn } from '@/lib/cn'
import { compareCadenceColorFor } from './stage/stageLayout'
import { CassetteEditor, CassettePresetSelect } from './CassetteEditor'
import { GearingNumberInput } from './GearingNumberInput'
import { GearingSlider } from './GearingSlider'

const MODES: readonly DrivetrainMode[] = ['1x', '2x', '3x']
const SPEED_UNITS: readonly SpeedUnit[] = ['kmh', 'mph']
const QUICK_CADENCES = [70, 80, 90, 100] as const
const CLIMB_QUICK_CADENCES = [65, 75, 85] as const
const CLIMB_CRANK_LENGTHS = [165, 170, 172.5, 175] as const
const CLIMB_SURFACES: readonly ClimbingSurfaceId[] = ['asphalt', 'rough', 'gravel']
const COMPARE_CADENCE_PRESETS = [
  { cadence: 60, key: 'climb' },
  { cadence: 75, key: 'endurance' },
  { cadence: 110, key: 'sprint' },
] as const
const COMPARE_SLOT_DEFAULTS = [60, 110] as const

function nonCollidingSlotDefault(
  slotIndex: 0 | 1,
  otherSlotValue: number | null,
): number {
  const preferred = COMPARE_SLOT_DEFAULTS[slotIndex]
  if (otherSlotValue === null || otherSlotValue !== preferred) return preferred
  const fallback = COMPARE_CADENCE_PRESETS.find(
    (preset) => preset.cadence !== otherSlotValue,
  )
  return fallback?.cadence ?? (preferred === 60 ? 75 : 60)
}

type ReferenceWheelPresetId =
  | '700x25c'
  | '700x28c'
  | '700x32c'
  | '700x40c'
  | '650bx47'
  | '29x2.25'
  | '20-406x35'

type RingRole = 'single' | 'outer' | 'middle' | 'inner'

function ringRole(mode: DrivetrainMode, index: number): RingRole {
  if (mode === '1x') return 'single'
  if (mode === '2x') return index === 0 ? 'outer' : 'inner'
  if (index === 0) return 'outer'
  if (index === 1) return 'middle'
  return 'inner'
}

function sameNumberArray(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false
  return a.every((value, index) => value === b[index])
}

function sameWheel(a: WheelConfig, b: WheelConfig): boolean {
  return (
    a.rimId === b.rimId &&
    a.tireWidthMm === b.tireWidthMm &&
    a.customCircumferenceMm === b.customCircumferenceMm
  )
}

function segmentedButtonClass(active: boolean): string {
  return cn(
    'inline-flex h-8 min-w-0 flex-1 items-center justify-center gap-1 rounded-lg border px-2.5 font-mono text-[12px] font-semibold leading-none transition-colors duration-150',
    active
      ? 'border-ink bg-ink text-surface shadow-[0_4px_10px_-6px_rgba(17,25,22,0.55)]'
      : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink',
  )
}

function ModeSegmented() {
  const { t } = useTranslation('gearing')
  const mode = useGearingStore((state) => state.configuration.drivetrainMode)
  const setDrivetrainMode = useGearingStore((state) => state.setDrivetrainMode)

  return (
    <div>
      <p className="text-[12px] font-medium text-ink-soft">{t('drivetrain.modeLabel')}</p>
      <div
        role="group"
        aria-label={t('drivetrain.modeLabel')}
        className="mt-1.5 flex min-w-0 gap-1.5"
      >
        {MODES.map((item) => {
          const active = item === mode
          return (
            <button
              key={item}
              type="button"
              aria-pressed={active}
              onClick={() => setDrivetrainMode(item)}
              className={segmentedButtonClass(active)}
            >
              {t(`drivetrain.modes.${item}`)}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function ChainringControls() {
  const { t } = useTranslation('gearing')
  const mode = useGearingStore((state) => state.configuration.drivetrainMode)
  const chainrings = useGearingStore((state) => state.configuration.chainrings)
  const setChainrings = useGearingStore((state) => state.setChainrings)
  const setChainringAt = useGearingStore((state) => state.setChainringAt)
  const presets = CHAINRING_PRESETS[mode]

  return (
    <div className="mt-3.5 min-w-0">
      <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
        {t('drivetrain.chainringPresets')}
      </p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {presets.map((rings) => {
          const active = sameNumberArray(rings, chainrings)
          const label = rings.join('/')
          return (
            <button
              key={label}
              type="button"
              aria-pressed={active}
              onClick={() => setChainrings([...rings])}
              className={cn(
                'inline-flex h-8 items-center justify-center rounded-lg border px-2.5 font-mono text-[12px] font-semibold tabular-nums leading-none transition-colors duration-150',
                active
                  ? 'border-ink bg-ink text-surface'
                  : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink',
              )}
            >
              {label}
            </button>
          )
        })}
      </div>

      <div className="mt-2.5 grid grid-cols-3 gap-2">
        {chainrings.map((teeth, index) => {
          const role = ringRole(mode, index)
          const roleLabel = t(`drivetrain.ringRoles.${role}`)
          const ariaLabel = t('drivetrain.ringInputAria', { role: roleLabel })
          return (
            <label key={`${role}-${index}`} className="min-w-0">
              <span className="block truncate text-[11px] text-muted">{roleLabel}</span>
              <span className="mt-1 flex min-w-0 items-center gap-1.5">
                <GearingNumberInput
                  value={teeth}
                  min={20}
                  max={70}
                  ariaLabel={ariaLabel}
                  onCommit={(value) => setChainringAt(index, value)}
                />
                <span className="shrink-0 font-mono text-[11px] text-muted">T</span>
              </span>
            </label>
          )
        })}
      </div>
    </div>
  )
}

function TireWidthControls() {
  const { t } = useTranslation('gearing')
  const wheel = useGearingStore((state) => state.configuration.wheel)
  const setWheelTireWidth = useGearingStore((state) => state.setWheelTireWidth)
  const standard = RIM_STANDARDS.find((item) => item.id === wheel.rimId) ?? RIM_STANDARDS[0]

  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] font-medium text-ink-soft">{t('wheel.tireWidth')}</p>
        <span className="tabular-nums font-mono text-[12px] font-semibold text-ink">
          {wheel.tireWidthMm} mm
        </span>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {standard.commonTiresMm.map((width) => {
          const active = width === wheel.tireWidthMm
          return (
            <button
              key={width}
              type="button"
              aria-label={t('wheel.tireWidthChipAria', { width })}
              aria-pressed={active}
              onClick={() => setWheelTireWidth(width)}
              className={cn(
                'inline-flex h-8 min-w-10 items-center justify-center rounded-lg border px-2 font-mono text-[12px] font-semibold tabular-nums leading-none transition-colors duration-150',
                active
                  ? 'border-ink bg-ink text-surface'
                  : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink',
              )}
            >
              {width}
            </button>
          )
        })}
      </div>
      <div className="mt-2.5">
        <GearingSlider
          owner="slider:wheelTireWidth"
          value={wheel.tireWidthMm}
          min={18}
          max={75}
          ariaLabel={t('wheel.tireWidthLabel')}
          onApply={setWheelTireWidth}
        />
      </div>
    </div>
  )
}

function TargetCadenceControls() {
  const { t } = useTranslation('gearing')
  const cadenceRpm = useGearingStore((state) => state.configuration.cadenceRpm)
  const setCadence = useGearingStore((state) => state.setCadence)

  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] font-medium text-ink-soft">{t('cadence.target')}</p>
        <div className="flex w-24 shrink-0 items-center gap-1.5">
          <GearingNumberInput
            value={cadenceRpm}
            min={CADENCE_MIN}
            max={CADENCE_MAX}
            ariaLabel={t('cadence.targetLabel')}
            onCommit={setCadence}
          />
          <span className="shrink-0 font-mono text-[11px] text-muted">rpm</span>
        </div>
      </div>
      <div className="mt-2">
        <GearingSlider
          owner="slider:cadenceRpm"
          value={cadenceRpm}
          min={CADENCE_MIN}
          max={CADENCE_MAX}
          ariaLabel={t('cadence.targetLabel')}
          onApply={setCadence}
        />
      </div>
      <div
        role="group"
        aria-label={t('cadence.quickPillsLabel')}
        className="mt-2 grid grid-cols-4 gap-1.5"
      >
        {QUICK_CADENCES.map((cadence) => {
          const active = Math.abs(cadenceRpm - cadence) < 1e-9
          return (
            <button
              key={cadence}
              type="button"
              aria-pressed={active}
              onClick={() => setCadence(cadence)}
              className={segmentedButtonClass(active)}
            >
              {cadence}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function CompareCadenceSlots({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation('gearing')
  const compareCadences = useGearingStore(
    (state) => state.configuration.compareCadencesRpm,
  )
  const setCompareCadenceSlot = useGearingStore((state) => state.setCompareCadenceSlot)
  const slots = splitCompareCadenceSlots(compareCadences)

  return (
    <div
      className={cn(
        'min-w-0',
        compact ? 'mt-1.5 space-y-2.5' : 'mt-3 space-y-3',
      )}
      data-part="compare-cadence-slots"
    >
      {([0, 1] as const).map((slotIndex) => {
        if (slotIndex === 1 && slots[0] === null) return null
        const enabled = slots[slotIndex] !== null
        const otherSlotValue = slots[slotIndex === 0 ? 1 : 0]
        const value =
          slots[slotIndex] ?? nonCollidingSlotDefault(slotIndex, otherSlotValue)
        const color = compareCadenceColorFor(slotIndex)
        const label = t(
          slotIndex === 0 ? 'cadence.compare.slotOne' : 'cadence.compare.slotTwo',
        )
        const handleToggle = (checked: boolean) => {
          if (checked) {
            setCompareCadenceSlot(slotIndex, value)
          } else {
            setCompareCadenceSlot(slotIndex, null)
          }
        }

        return (
          <div
            key={slotIndex}
            data-part={`compare-cadence-slot-${slotIndex}`}
            className={cn(
              'rounded-xl border border-line bg-surface-soft/60',
              compact ? 'p-2.5' : 'p-3',
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: color }}
                  aria-hidden="true"
                />
                <p className="min-w-0 truncate text-[12px] font-semibold text-ink">
                  {label}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {enabled ? (
                  <>
                    <div className="w-[68px] shrink-0">
                      <GearingNumberInput
                        value={value}
                        min={CADENCE_MIN}
                        max={CADENCE_MAX}
                        ariaLabel={t('cadence.compare.slotInputAria', {
                          slot: slotIndex + 1,
                        })}
                        onCommit={(nextValue) =>
                          setCompareCadenceSlot(slotIndex, nextValue)
                        }
                      />
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-muted">
                      rpm
                    </span>
                  </>
                ) : (
                  <span
                    data-part={`compare-cadence-off-${slotIndex}`}
                    className="font-mono text-[11px] text-muted"
                  >
                    {t('cadence.compare.off')}
                  </span>
                )}
                <Switch
                  aria-label={t('cadence.compare.slotToggleAria', {
                    slot: slotIndex + 1,
                  })}
                  checked={enabled}
                  onCheckedChange={handleToggle}
                />
              </div>
            </div>

            {enabled ? (
              <>
                <div className="mt-2.5">
                  <GearingSlider
                    owner={`slider:compareCadence-${slotIndex}`}
                    value={value}
                    min={CADENCE_MIN}
                    max={CADENCE_MAX}
                    ariaLabel={t('cadence.compare.slotSliderAria', {
                      slot: slotIndex + 1,
                    })}
                    onApply={(nextValue) => {
                      if (otherSlotValue !== null && nextValue === otherSlotValue) {
                        const delta = nextValue >= value ? 1 : -1
                        const skipped = nextValue + delta
                        if (
                          skipped >= CADENCE_MIN &&
                          skipped <= CADENCE_MAX &&
                          skipped !== otherSlotValue
                        ) {
                          setCompareCadenceSlot(slotIndex, skipped)
                        }
                        return
                      }
                      setCompareCadenceSlot(slotIndex, nextValue)
                    }}
                  />
                </div>

                <div
                  role="group"
                  aria-label={t('cadence.compare.slotPresetsAria', {
                    slot: slotIndex + 1,
                  })}
                  className="mt-2 grid grid-cols-3 gap-1.5"
                >
                  {COMPARE_CADENCE_PRESETS.map((preset) => {
                    const active = value === preset.cadence
                    const blocked = otherSlotValue === preset.cadence
                    const name = t(`cadence.compare.presets.${preset.key}`)
                    return (
                      <button
                        key={preset.cadence}
                        type="button"
                        aria-pressed={active}
                        aria-label={t('cadence.compare.presetOption', {
                          name,
                          cadence: preset.cadence,
                        })}
                        disabled={blocked}
                        onClick={() =>
                          setCompareCadenceSlot(slotIndex, preset.cadence)
                        }
                        style={
                          active
                            ? {
                                borderColor: color,
                                color,
                                backgroundColor: `${color}1a`,
                              }
                            : undefined
                        }
                        className={cn(
                          'inline-flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border px-1.5 py-1.5 leading-none transition-colors duration-150 disabled:pointer-events-none disabled:opacity-35',
                          active
                            ? 'border-ink bg-surface'
                            : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink',
                        )}
                      >
                        <span className="max-w-full truncate text-[11px] font-semibold">
                          {name}
                        </span>
                        <span className="tabular-nums font-mono text-[12px] font-bold">
                          {preset.cadence}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}

function SpeedUnitToggle() {
  const { t } = useTranslation('gearing')
  const speedUnit = useGearingStore((state) => state.configuration.speedUnit)
  const setSpeedUnit = useGearingStore((state) => state.setSpeedUnit)

  return (
    <div className="min-w-0">
      <p className="text-[12px] font-medium text-ink-soft">{t('cadence.speedUnit')}</p>
      <div
        role="group"
        aria-label={t('cadence.speedUnit')}
        className="mt-1.5 flex min-w-0 gap-1.5"
      >
        {SPEED_UNITS.map((unit) => {
          const active = speedUnit === unit
          return (
            <button
              key={unit}
              type="button"
              aria-pressed={active}
              onClick={() => setSpeedUnit(unit)}
              className={segmentedButtonClass(active)}
            >
              {t(`cadence.units.${unit}`)}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function ClimbingGradientControls() {
  const { t } = useTranslation('gearing')
  const gradientPct = useGearingStore((state) => state.configuration.climbing.gradientPct)
  const setClimbingGradient = useGearingStore((state) => state.setClimbingGradient)

  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] font-medium text-ink-soft">
          {t('climbing.gradientLabel')}
        </p>
        <div className="flex w-24 shrink-0 items-center gap-1.5">
          <GearingNumberInput
            value={gradientPct}
            min={CLIMBING_BOUNDS.gradientPct.min}
            max={CLIMBING_BOUNDS.gradientPct.max}
            ariaLabel={t('climbing.gradientInputAria')}
            onCommit={setClimbingGradient}
          />
          <span className="shrink-0 font-mono text-[11px] text-muted">%</span>
        </div>
      </div>
      <div className="mt-1.5">
        <GearingSlider
          owner="slider:climbingGradient"
          value={gradientPct}
          min={CLIMBING_BOUNDS.gradientPct.min}
          max={CLIMBING_BOUNDS.gradientPct.max}
          step={0.5}
          ariaLabel={t('climbing.gradientSliderAria')}
          onApply={setClimbingGradient}
        />
      </div>
      <div
        role="group"
        aria-label={t('climbing.scenariosAriaLabel')}
        className="mt-2 grid grid-cols-2 gap-1.5"
      >
        {CLIMBING_GRADE_SCENARIOS.map((scenario) => {
          const active = Math.abs(gradientPct - scenario.gradientPct) < 0.01
          return (
            <button
              key={scenario.id}
              type="button"
              aria-pressed={active}
              onClick={() => setClimbingGradient(scenario.gradientPct)}
              className={cn(
                'inline-flex h-8 min-w-0 items-center justify-center rounded-lg border px-2 font-mono text-[11px] font-semibold tabular-nums leading-none transition-colors duration-150',
                active
                  ? 'border-ink bg-ink text-surface'
                  : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink',
              )}
            >
              <span className="truncate">{t(`climbing.scenarios.${scenario.id}`)}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function ClimbingFitnessControls({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation('gearing')
  const climbing = useGearingStore((state) => state.configuration.climbing)
  const speedUnit = useGearingStore((state) => state.configuration.speedUnit)
  const applyClimbingFitnessPreset = useGearingStore(
    (state) => state.applyClimbingFitnessPreset,
  )
  const setClimbingWPerKg = useGearingStore((state) => state.setClimbingWPerKg)
  const setClimbingFlatCruise = useGearingStore((state) => state.setClimbingFlatCruise)
  const unitLabel = t(`cadence.units.${speedUnit}`)
  const activePreset = matchFitnessPresetId(climbing)
  const totalMassKg = climbing.riderWeightKg + climbing.bikeWeightKg
  const crr = CLIMBING_SURFACE_CRR[climbing.surface]
  const displayFlatSpeed = Number(kmhToUnit(climbing.flatCruiseKmh, speedUnit).toFixed(1))
  const flatInputBounds = {
    min: Number(kmhToUnit(CLIMBING_BOUNDS.flatCruiseKmh.min, speedUnit).toFixed(1)),
    max: Number(kmhToUnit(CLIMBING_BOUNDS.flatCruiseKmh.max, speedUnit).toFixed(1)),
  }

  return (
    <div className="min-w-0">
      <p className="text-[12px] font-medium text-ink-soft">{t('climbing.fitness.label')}</p>
      {!compact ? (
        <p className="mt-0.5 text-[11px] leading-snug text-muted">
          {t('climbing.fitness.hint')}
        </p>
      ) : null}
      <div
        role="group"
        aria-label={t('climbing.fitness.groupAriaLabel')}
        className="mt-2 grid grid-cols-2 gap-1.5"
      >
        {CLIMBING_FITNESS_PRESETS.map((preset) => {
          const active = activePreset === preset.id
          const refSpeedKmh = solveSteadySpeedKmh(
            preset.riderWPerKg * climbing.riderWeightKg,
            8,
            totalMassKg,
            crr,
          )
          const speedLabel = kmhToUnit(refSpeedKmh, speedUnit).toFixed(1)
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={active}
              onClick={() => applyClimbingFitnessPreset(preset.id)}
              className={cn(
                'flex min-w-0 flex-col items-start rounded-lg border px-2.5 py-1.5 text-left transition-colors duration-150',
                active
                  ? 'border-ink bg-ink text-surface'
                  : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink',
              )}
            >
              <span className="truncate text-[12px] font-semibold leading-tight">
                {t(`climbing.fitness.presets.${preset.id}.name`)}
              </span>
              <span
                className={cn(
                  'tabular-nums truncate font-mono text-[11px] leading-tight',
                  active ? 'text-surface/75' : 'text-muted',
                )}
              >
                {t(`climbing.fitness.presets.${preset.id}.subtitle`, {
                  speed: speedLabel,
                  unit: unitLabel,
                })}
              </span>
            </button>
          )
        })}
      </div>

      {!compact && climbing.effortMode === 'flatSpeed' ? (
        <div className="mt-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[12px] font-medium text-ink-soft">
              {t('climbing.fitness.flatSpeedLabel')}
            </p>
            <div className="flex w-28 shrink-0 items-center gap-1.5">
              <GearingNumberInput
                value={displayFlatSpeed}
                min={flatInputBounds.min}
                max={flatInputBounds.max}
                ariaLabel={t('climbing.fitness.flatSpeedInputAria', { unit: unitLabel })}
                onCommit={(value) => setClimbingFlatCruise(unitToKmh(value, speedUnit))}
              />
              <span className="shrink-0 font-mono text-[11px] text-muted">{unitLabel}</span>
            </div>
          </div>
          <div className="mt-1.5">
            <GearingSlider
              owner="slider:climbingFlatCruise"
              value={climbing.flatCruiseKmh}
              min={CLIMBING_BOUNDS.flatCruiseKmh.min}
              max={CLIMBING_BOUNDS.flatCruiseKmh.max}
              step={0.5}
              ariaLabel={t('climbing.fitness.flatSpeedSliderAria')}
              ariaValueText={`${displayFlatSpeed} ${unitLabel}`}
              onApply={setClimbingFlatCruise}
            />
          </div>
        </div>
      ) : null}

      {!compact && climbing.effortMode === 'wPerKg' ? (
        <div className="mt-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[12px] font-medium text-ink-soft">
              {t('climbing.fitness.wPerKgLabel')}
            </p>
            <div className="flex w-28 shrink-0 items-center gap-1.5">
              <GearingNumberInput
                value={climbing.riderWPerKg}
                min={CLIMBING_BOUNDS.riderWPerKg.min}
                max={CLIMBING_BOUNDS.riderWPerKg.max}
                ariaLabel={t('climbing.fitness.wPerKgInputAria')}
                onCommit={setClimbingWPerKg}
              />
              <span className="shrink-0 font-mono text-[11px] text-muted">W/kg</span>
            </div>
          </div>
          <div className="mt-1.5">
            <GearingSlider
              owner="slider:climbingWPerKg"
              value={climbing.riderWPerKg}
              min={CLIMBING_BOUNDS.riderWPerKg.min}
              max={CLIMBING_BOUNDS.riderWPerKg.max}
              step={0.1}
              ariaLabel={t('climbing.fitness.wPerKgSliderAria')}
              onApply={setClimbingWPerKg}
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}

function QuickClimbingControls() {
  const { t } = useTranslation('gearing')
  return (
    <section
      aria-labelledby="gearing-quick-climbing"
      data-part="quick-climbing-controls"
      className="space-y-3.5 border-b border-line pb-4"
    >
      <h2
        id="gearing-quick-climbing"
        className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft"
      >
        {t('climbing.quickTitle')}
      </h2>
      <ClimbingGradientControls />
      <ClimbingFitnessControls compact />
    </section>
  )
}

function ClimbingDetailTab() {
  const { t } = useTranslation('gearing')
  const climbing = useGearingStore((state) => state.configuration.climbing)
  const setClimbingTargetCadence = useGearingStore(
    (state) => state.setClimbingTargetCadence,
  )
  const setClimbingEffortMode = useGearingStore((state) => state.setClimbingEffortMode)
  const setClimbingPowerW = useGearingStore((state) => state.setClimbingPowerW)
  const setClimbingRiderWeight = useGearingStore((state) => state.setClimbingRiderWeight)
  const setClimbingBikeWeight = useGearingStore((state) => state.setClimbingBikeWeight)
  const setClimbingSurface = useGearingStore((state) => state.setClimbingSurface)
  const setClimbingCrankLength = useGearingStore((state) => state.setClimbingCrankLength)
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const effectivePowerW = Math.round(resolveEffectivePowerW(climbing))
  const effectiveWPerKg = (
    resolveEffectivePowerW(climbing) / Math.max(1, climbing.riderWeightKg)
  ).toFixed(2)
  const totalMassKg = Number((climbing.riderWeightKg + climbing.bikeWeightKg).toFixed(1))

  return (
    <TabsContent value="climbing" className="mt-4 space-y-5">
      <section aria-labelledby="gearing-detail-climbing">
        <h2
          id="gearing-detail-climbing"
          className="text-[13px] font-bold tracking-tight text-ink"
        >
          {t('climbing.sectionTitle')}
        </h2>
        <p className="mt-1 text-[11px] leading-relaxed text-muted">
          {t('climbing.sectionDescription')}
        </p>
        <div className="mt-3 space-y-4">
          <ClimbingGradientControls />
          <ClimbingFitnessControls />
        </div>
      </section>

      <section className="border-t border-line pt-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[12px] font-medium text-ink-soft">
            {t('climbing.targetCadence.label')}
          </p>
          <div className="flex w-24 shrink-0 items-center gap-1.5">
            <GearingNumberInput
              value={climbing.targetCadenceRpm}
              min={CLIMBING_BOUNDS.targetCadenceRpm.min}
              max={CLIMBING_BOUNDS.targetCadenceRpm.max}
              ariaLabel={t('climbing.targetCadence.inputAria')}
              onCommit={setClimbingTargetCadence}
            />
            <span className="shrink-0 font-mono text-[11px] text-muted">rpm</span>
          </div>
        </div>
        <div className="mt-1.5">
          <GearingSlider
            owner="slider:climbingTargetCadence"
            value={climbing.targetCadenceRpm}
            min={CLIMBING_BOUNDS.targetCadenceRpm.min}
            max={CLIMBING_BOUNDS.targetCadenceRpm.max}
            ariaLabel={t('climbing.targetCadence.sliderAria')}
            onApply={setClimbingTargetCadence}
          />
        </div>
        <div
          role="group"
          aria-label={t('climbing.targetCadence.quickAria')}
          className="mt-2 flex gap-1.5"
        >
          {CLIMB_QUICK_CADENCES.map((rpm) => {
            const active = climbing.targetCadenceRpm === rpm
            return (
              <button
                key={rpm}
                type="button"
                aria-pressed={active}
                onClick={() => setClimbingTargetCadence(rpm)}
                className={segmentedButtonClass(active)}
              >
                {rpm}
              </button>
            )
          })}
        </div>
      </section>

      <section className="border-t border-line pt-4">
        <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
          <CollapsibleTrigger className="inline-flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-line bg-surface-soft/70 px-3 text-[12px] font-semibold text-ink-soft transition-colors hover:border-line-strong hover:text-ink">
            <span className="truncate">{t('climbing.advanced.toggle')}</span>
            <ChevronDown
              className={cn(
                'size-3.5 shrink-0 transition-transform duration-150',
                advancedOpen ? 'rotate-180' : '',
              )}
              aria-hidden="true"
            />
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-3 space-y-4">
            <p className="text-[11px] leading-relaxed text-muted">
              {t('climbing.advanced.description')}
            </p>

            <div>
              <p className="text-[12px] font-medium text-ink-soft">
                {t('climbing.advanced.effortModeLabel')}
              </p>
              <div
                role="group"
                aria-label={t('climbing.advanced.effortModeLabel')}
                className="mt-1.5 flex flex-wrap gap-1.5"
              >
                {(['wPerKg', 'flatSpeed', 'watts'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={climbing.effortMode === mode}
                    onClick={() => setClimbingEffortMode(mode)}
                    className={segmentedButtonClass(climbing.effortMode === mode)}
                  >
                    {t(`climbing.advanced.modes.${mode}`)}
                  </button>
                ))}
              </div>
            </div>

            {climbing.effortMode === 'watts' ? (
              <div className="min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[12px] font-medium text-ink-soft">
                    {t('climbing.advanced.powerLabel')}
                  </p>
                  <div className="flex w-24 shrink-0 items-center gap-1.5">
                    <GearingNumberInput
                      value={climbing.customPowerW}
                      min={CLIMBING_BOUNDS.customPowerW.min}
                      max={CLIMBING_BOUNDS.customPowerW.max}
                      ariaLabel={t('climbing.advanced.powerAria')}
                      onCommit={setClimbingPowerW}
                    />
                    <span className="shrink-0 font-mono text-[11px] text-muted">W</span>
                  </div>
                </div>
                <div className="mt-1.5">
                  <GearingSlider
                    owner="slider:climbingPowerW"
                    value={climbing.customPowerW}
                    min={CLIMBING_BOUNDS.customPowerW.min}
                    max={CLIMBING_BOUNDS.customPowerW.max}
                    ariaLabel={t('climbing.advanced.powerSliderAria')}
                    onApply={setClimbingPowerW}
                  />
                </div>
              </div>
            ) : null}

            <div className="min-w-0">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12px] font-medium text-ink-soft">
                  {t('climbing.advanced.riderWeight')}
                </p>
                <div className="flex w-24 shrink-0 items-center gap-1.5">
                  <GearingNumberInput
                    value={climbing.riderWeightKg}
                    min={CLIMBING_BOUNDS.riderWeightKg.min}
                    max={CLIMBING_BOUNDS.riderWeightKg.max}
                    ariaLabel={t('climbing.advanced.riderWeightAria')}
                    onCommit={setClimbingRiderWeight}
                  />
                  <span className="shrink-0 font-mono text-[11px] text-muted">kg</span>
                </div>
              </div>
              <div className="mt-1.5">
                <GearingSlider
                  owner="slider:climbingRiderWeight"
                  value={climbing.riderWeightKg}
                  min={CLIMBING_BOUNDS.riderWeightKg.min}
                  max={CLIMBING_BOUNDS.riderWeightKg.max}
                  ariaLabel={t('climbing.advanced.riderWeightSliderAria')}
                  onApply={setClimbingRiderWeight}
                />
              </div>
            </div>

            <div className="min-w-0">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12px] font-medium text-ink-soft">
                  {t('climbing.advanced.bikeWeight')}
                </p>
                <div className="flex w-24 shrink-0 items-center gap-1.5">
                  <GearingNumberInput
                    value={climbing.bikeWeightKg}
                    min={CLIMBING_BOUNDS.bikeWeightKg.min}
                    max={CLIMBING_BOUNDS.bikeWeightKg.max}
                    ariaLabel={t('climbing.advanced.bikeWeightAria')}
                    onCommit={setClimbingBikeWeight}
                  />
                  <span className="shrink-0 font-mono text-[11px] text-muted">kg</span>
                </div>
              </div>
              <div className="mt-1.5">
                <GearingSlider
                  owner="slider:climbingBikeWeight"
                  value={climbing.bikeWeightKg}
                  min={CLIMBING_BOUNDS.bikeWeightKg.min}
                  max={CLIMBING_BOUNDS.bikeWeightKg.max}
                  step={0.5}
                  ariaLabel={t('climbing.advanced.bikeWeightSliderAria')}
                  onApply={setClimbingBikeWeight}
                />
              </div>
            </div>

            <div>
              <p className="text-[12px] font-medium text-ink-soft">
                {t('climbing.advanced.surfaceLabel')}
              </p>
              <div
                role="group"
                aria-label={t('climbing.advanced.surfaceLabel')}
                className="mt-1.5 flex gap-1.5"
              >
                {CLIMB_SURFACES.map((surface) => (
                  <button
                    key={surface}
                    type="button"
                    aria-pressed={climbing.surface === surface}
                    onClick={() => setClimbingSurface(surface)}
                    className={segmentedButtonClass(climbing.surface === surface)}
                  >
                    {t(`climbing.advanced.surfaces.${surface}`)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12px] font-medium text-ink-soft">
                  {t('climbing.advanced.crankLength')}
                </p>
                <div className="flex w-24 shrink-0 items-center gap-1.5">
                  <GearingNumberInput
                    value={climbing.crankLengthMm}
                    min={CLIMBING_BOUNDS.crankLengthMm.min}
                    max={CLIMBING_BOUNDS.crankLengthMm.max}
                    ariaLabel={t('climbing.advanced.crankLengthAria')}
                    onCommit={setClimbingCrankLength}
                  />
                  <span className="shrink-0 font-mono text-[11px] text-muted">mm</span>
                </div>
              </div>
              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                {CLIMB_CRANK_LENGTHS.map((mm) => (
                  <button
                    key={mm}
                    type="button"
                    aria-pressed={climbing.crankLengthMm === mm}
                    onClick={() => setClimbingCrankLength(mm)}
                    className={cn(
                      'inline-flex h-7 items-center justify-center rounded-lg border px-1 font-mono text-[11px] font-semibold tabular-nums transition-colors duration-150',
                      climbing.crankLengthMm === mm
                        ? 'border-ink bg-ink text-surface'
                        : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink',
                    )}
                  >
                    {mm}
                  </button>
                ))}
              </div>
            </div>

            <p className="tabular-nums rounded-xl border border-line bg-surface-soft/70 px-3 py-2 font-mono text-[11px] font-medium text-ink-soft">
              {t('climbing.advanced.effectivePowerHint', {
                watts: effectivePowerW,
                wPerKg: effectiveWPerKg,
                mass: totalMassKg,
              })}
            </p>
          </CollapsibleContent>
        </Collapsible>
      </section>
    </TabsContent>
  )
}

function QuickPanel() {
  const { t } = useTranslation('gearing')
  const wheel = useGearingStore((state) => state.configuration.wheel)
  const stageView = useGearingStore((state) => state.stageView)
  const setWheelRim = useGearingStore((state) => state.setWheelRim)
  const metrics = useMemo(() => resolveWheelMetrics(wheel), [wheel])
  const [cassetteOpen, setCassetteOpen] = useState(false)

  const handleRimChange = (value: string) => {
    if (!RIM_STANDARDS.some((standard) => standard.id === value)) return
    setWheelRim(value as RimStandardId)
  }

  return (
    <div className="space-y-5">
      {stageView === 'climbing' ? <QuickClimbingControls /> : null}
      <section aria-labelledby="gearing-quick-drivetrain">
        <h2
          id="gearing-quick-drivetrain"
          className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft"
        >
          {t('panel.sections.drivetrain.title')}
        </h2>
        <div className="mt-2">
          <ModeSegmented />
          <ChainringControls />
        </div>
      </section>

      <section aria-labelledby="gearing-quick-cassette" className="border-t border-line pt-4">
        <h2
          id="gearing-quick-cassette"
          className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft"
        >
          {t('panel.sections.cassette.title')}
        </h2>
        <CassettePresetSelect className="mt-2" />
        <Collapsible
          className="mt-2.5 min-w-0"
          open={cassetteOpen}
          onOpenChange={setCassetteOpen}
        >
          <CollapsibleTrigger className="inline-flex h-8 w-full items-center justify-between gap-2 rounded-lg border border-line bg-surface-soft/70 px-2.5 text-[12px] font-semibold text-ink-soft transition-colors hover:border-line-strong hover:text-ink">
            <span>{t('cassette.customToggle')}</span>
            <ChevronDown
              className="size-3.5 shrink-0 transition-transform duration-150 group-data-[state=open]:rotate-180"
              aria-hidden="true"
            />
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-3">
            <CassetteEditor showPresetSelect={false} />
          </CollapsibleContent>
        </Collapsible>
      </section>

      <section aria-labelledby="gearing-quick-wheel" className="border-t border-line pt-4">
        <h2
          id="gearing-quick-wheel"
          className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft"
        >
          {t('panel.sections.wheel.title')}
        </h2>
        <div className="mt-2">
          <p className="text-[12px] font-medium text-ink-soft">{t('wheel.rimLabel')}</p>
          <Select value={wheel.rimId} onValueChange={handleRimChange}>
            <SelectTrigger aria-label={t('wheel.rimLabel')} className="mt-1.5">
              <span className="min-w-0 flex-1 truncate text-left text-[13px] font-semibold text-ink">
                {t(`wheel.rims.${wheel.rimId}`)}
              </span>
            </SelectTrigger>
            <SelectContent>
              {RIM_STANDARDS.map((standard) => (
                <SelectItem key={standard.id} value={standard.id}>
                  {t('wheel.rimOption', {
                    rim: t(`wheel.rims.${standard.id}`),
                    bsd: standard.bsdMm,
                  })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="mt-3">
          <TireWidthControls />
        </div>
        <p
          data-part="wheel-readout"
          className="tabular-nums mt-2.5 rounded-xl border border-line bg-surface-soft/70 px-3 py-2 font-mono text-[11px] font-semibold text-ink"
        >
          {t('wheel.readout', {
            etrto: metrics.etrtoLabel,
            circumference: Math.round(metrics.circumferenceMm),
          })}
        </p>
      </section>

      <section aria-labelledby="gearing-quick-cadence" className="border-t border-line pt-4">
        <h2
          id="gearing-quick-cadence"
          className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft"
        >
          {t('panel.sections.cadence.title')}
        </h2>
        <div className="mt-2 space-y-3.5">
          <TargetCadenceControls />
          <div data-part="quick-compare-cadences" className="min-w-0">
            <p className="text-[12px] font-medium text-ink-soft">
              {t('cadence.compare.quickLabel')}
            </p>
            <CompareCadenceSlots compact />
          </div>
          <SpeedUnitToggle />
        </div>
      </section>
    </div>
  )
}

function DetailPanel() {
  const { t } = useTranslation('gearing')
  const wheel = useGearingStore((state) => state.configuration.wheel)
  const referenceWheel = useGearingStore((state) => state.configuration.referenceWheel)
  const cadenceMinRpm = useGearingStore((state) => state.configuration.cadenceMinRpm)
  const cadenceMaxRpm = useGearingStore((state) => state.configuration.cadenceMaxRpm)
  const dimCrossChain = useGearingStore((state) => state.configuration.dimCrossChain)
  const setWheelRim = useGearingStore((state) => state.setWheelRim)
  const setWheelCustomCircumference = useGearingStore(
    (state) => state.setWheelCustomCircumference,
  )
  const setReferenceWheel = useGearingStore((state) => state.setReferenceWheel)
  const setCadenceRange = useGearingStore((state) => state.setCadenceRange)
  const setDimCrossChain = useGearingStore((state) => state.setDimCrossChain)

  const manualSwitchId = useId()
  const crossChainSwitchId = useId()
  const metrics = useMemo(() => resolveWheelMetrics(wheel), [wheel])
  const nominalMetrics = useMemo(
    () => resolveWheelMetrics({ ...wheel, customCircumferenceMm: null }),
    [wheel],
  )
  const manualEnabled = wheel.customCircumferenceMm !== null

  const matchedReference = REFERENCE_WHEEL_PRESETS.find((preset) =>
    sameWheel(preset.wheel, referenceWheel),
  )
  const referenceValue = matchedReference?.id ?? 'custom'
  const referenceLabel = matchedReference
    ? t(`presets.referenceWheels.${matchedReference.id as ReferenceWheelPresetId}`)
    : t('presets.custom')

  const handleReferenceChange = (value: string) => {
    const preset = REFERENCE_WHEEL_PRESETS.find((item) => item.id === value)
    if (!preset) return
    setReferenceWheel({ ...preset.wheel })
  }

  const handleManualToggle = (checked: boolean) => {
    if (checked) {
      setWheelCustomCircumference(Math.round(nominalMetrics.circumferenceMm))
    } else {
      setWheelCustomCircumference(null)
    }
  }

  const applyCadenceMin = (value: number) => {
    const clamped = Math.min(Math.max(value, CADENCE_MIN), cadenceMaxRpm)
    setCadenceRange(clamped, cadenceMaxRpm)
  }

  const applyCadenceMax = (value: number) => {
    const clamped = Math.max(Math.min(value, CADENCE_MAX), cadenceMinRpm)
    setCadenceRange(cadenceMinRpm, clamped)
  }

  return (
    <Tabs defaultValue="drivetrain" className="min-w-0">
      <TabsList aria-label={t('panel.tabsAriaLabel')} className="w-full">
        <TabsTrigger value="drivetrain" className="min-w-0 flex-1 whitespace-nowrap px-1.5 text-[12px]">
          {t('panel.tabs.drivetrain')}
        </TabsTrigger>
        <TabsTrigger value="wheel" className="min-w-0 flex-1 whitespace-nowrap px-1.5 text-[12px]">
          {t('panel.tabs.wheel')}
        </TabsTrigger>
        <TabsTrigger value="cadence" className="min-w-0 flex-1 whitespace-nowrap px-1.5 text-[12px]">
          {t('panel.tabs.cadence')}
        </TabsTrigger>
        <TabsTrigger value="climbing" className="min-w-0 flex-1 whitespace-nowrap px-1.5 text-[12px]">
          {t('panel.tabs.climbing')}
        </TabsTrigger>
      </TabsList>

      <TabsContent value="drivetrain" className="mt-4 space-y-5">
        <section aria-labelledby="gearing-detail-drivetrain">
          <h2
            id="gearing-detail-drivetrain"
            className="text-[13px] font-bold tracking-tight text-ink"
          >
            {t('panel.sections.drivetrain.title')}
          </h2>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            {t('panel.sections.drivetrain.description')}
          </p>
          <div className="mt-3">
            <ModeSegmented />
            <ChainringControls />
          </div>
        </section>

        <section aria-labelledby="gearing-detail-cassette" className="border-t border-line pt-4">
          <h2
            id="gearing-detail-cassette"
            className="text-[13px] font-bold tracking-tight text-ink"
          >
            {t('panel.sections.cassette.title')}
          </h2>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            {t('panel.sections.cassette.description')}
          </p>
          <div className="mt-3">
            <CassetteEditor />
          </div>
        </section>
      </TabsContent>

      <TabsContent value="wheel" className="mt-4 space-y-5">
        <section aria-labelledby="gearing-detail-rim">
          <h2
            id="gearing-detail-rim"
            className="text-[13px] font-bold tracking-tight text-ink"
          >
            {t('panel.sections.wheel.title')}
          </h2>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            {t('panel.sections.wheel.description')}
          </p>
          <div
            role="group"
            aria-label={t('wheel.rimLabel')}
            className="mt-2.5 grid grid-cols-2 gap-1.5"
          >
            {RIM_STANDARDS.map((standard) => {
              const active = standard.id === wheel.rimId
              return (
                <button
                  key={standard.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setWheelRim(standard.id)}
                  className={cn(
                    'inline-flex min-w-0 items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-left font-mono text-[11px] font-semibold transition-colors duration-150',
                    active
                      ? 'border-ink bg-ink text-surface'
                      : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink',
                  )}
                >
                  <span className="min-w-0 truncate">{t(`wheel.rims.${standard.id}`)}</span>
                  <span
                    className={cn(
                      'tabular-nums shrink-0 text-[11px]',
                      active ? 'text-surface/75' : 'text-muted',
                    )}
                  >
                    {standard.bsdMm}
                  </span>
                </button>
              )
            })}
          </div>
        </section>

        <section className="border-t border-line pt-4">
          <TireWidthControls />

          <div
            className="mt-3 rounded-xl border border-line bg-surface-soft/70 p-3"
            data-part="wheel-summary"
          >
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
              {t('wheel.summaryTitle')}
            </p>
            <dl className="mt-2 grid grid-cols-3 gap-2">
              <div className="min-w-0">
                <dt className="text-[11px] text-muted">{t('wheel.etrto')}</dt>
                <dd className="tabular-nums mt-0.5 font-mono text-[12px] font-semibold text-ink">
                  {metrics.etrtoLabel}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[11px] text-muted">{t('wheel.outerDiameter')}</dt>
                <dd className="tabular-nums mt-0.5 font-mono text-[12px] font-semibold text-ink">
                  {Math.round(metrics.outerDiameterMm * 10) / 10} mm
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[11px] text-muted">{t('wheel.circumference')}</dt>
                <dd className="tabular-nums mt-0.5 font-mono text-[12px] font-semibold text-ink">
                  {Math.round(metrics.circumferenceMm)} mm
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-3 flex items-start justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-2.5">
            <div className="min-w-0">
              <label
                htmlFor={manualSwitchId}
                className="block text-[12px] font-medium text-ink"
              >
                {t('wheel.manualCircumference')}
              </label>
              <p className="mt-0.5 text-[11px] leading-snug text-muted">
                {t('wheel.manualCircumferenceLabel')}
              </p>
            </div>
            <Switch
              id={manualSwitchId}
              aria-label={t('wheel.manualCircumference')}
              checked={manualEnabled}
              onCheckedChange={handleManualToggle}
            />
          </div>

          {manualEnabled ? (
            <div className="mt-2 flex min-w-0 items-center gap-2">
              <div className="min-w-0 flex-1">
                <GearingNumberInput
                  value={
                    wheel.customCircumferenceMm ??
                    Math.round(nominalMetrics.circumferenceMm)
                  }
                  min={900}
                  max={2600}
                  ariaLabel={t('wheel.manualCircumferenceLabel')}
                  onCommit={setWheelCustomCircumference}
                />
              </div>
              <span className="shrink-0 font-mono text-[11px] text-muted">mm</span>
            </div>
          ) : null}
        </section>

        <section className="border-t border-line pt-4">
          <h3 className="text-[12px] font-semibold text-ink">
            {t('panel.sections.referenceWheel.title')}
          </h3>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            {t('panel.sections.referenceWheel.description')}
          </p>
          <Select value={referenceValue} onValueChange={handleReferenceChange}>
            <SelectTrigger
              aria-label={t('wheel.referenceWheelLabel')}
              className="mt-2"
            >
              <span className="min-w-0 flex-1 truncate text-left text-[13px] font-semibold text-ink">
                {referenceLabel}
              </span>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="custom">{t('presets.custom')}</SelectItem>
              {REFERENCE_WHEEL_PRESETS.map((preset) => (
                <SelectItem key={preset.id} value={preset.id}>
                  {t(`presets.referenceWheels.${preset.id as ReferenceWheelPresetId}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </section>
      </TabsContent>

      <TabsContent value="cadence" className="mt-4 space-y-5">
        <section>
          <TargetCadenceControls />
        </section>

        <section className="border-t border-line pt-4">
          <h3 className="text-[13px] font-bold tracking-tight text-ink">
            {t('cadence.comfortBand')}
          </h3>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            {t('panel.sections.comfortBand.description')}
          </p>
          <div className="mt-3 space-y-3">
            <div className="min-w-0">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12px] font-medium text-ink-soft">{t('cadence.min')}</p>
                <div className="flex w-24 shrink-0 items-center gap-1.5">
                  <GearingNumberInput
                    value={cadenceMinRpm}
                    min={CADENCE_MIN}
                    max={CADENCE_MAX}
                    ariaLabel={t('cadence.minLabel')}
                    onCommit={applyCadenceMin}
                  />
                  <span className="shrink-0 font-mono text-[11px] text-muted">rpm</span>
                </div>
              </div>
              <div className="mt-1.5">
                <GearingSlider
                  owner="slider:cadenceMinRpm"
                  value={cadenceMinRpm}
                  min={CADENCE_MIN}
                  max={CADENCE_MAX}
                  ariaLabel={t('cadence.minLabel')}
                  onApply={applyCadenceMin}
                />
              </div>
            </div>

            <div className="min-w-0">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12px] font-medium text-ink-soft">{t('cadence.max')}</p>
                <div className="flex w-24 shrink-0 items-center gap-1.5">
                  <GearingNumberInput
                    value={cadenceMaxRpm}
                    min={CADENCE_MIN}
                    max={CADENCE_MAX}
                    ariaLabel={t('cadence.maxLabel')}
                    onCommit={applyCadenceMax}
                  />
                  <span className="shrink-0 font-mono text-[11px] text-muted">rpm</span>
                </div>
              </div>
              <div className="mt-1.5">
                <GearingSlider
                  owner="slider:cadenceMaxRpm"
                  value={cadenceMaxRpm}
                  min={CADENCE_MIN}
                  max={CADENCE_MAX}
                  ariaLabel={t('cadence.maxLabel')}
                  onApply={applyCadenceMax}
                />
              </div>
            </div>
          </div>
        </section>

        <section
          className="border-t border-line pt-4"
          aria-labelledby="gearing-detail-compare-cadences"
        >
          <h3
            id="gearing-detail-compare-cadences"
            className="text-[13px] font-bold tracking-tight text-ink"
          >
            {t('cadence.compare.title')}
          </h3>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            {t('cadence.compare.description')}
          </p>
          <CompareCadenceSlots />
        </section>

        <section className="border-t border-line pt-4">
          <SpeedUnitToggle />
        </section>

        <section className="border-t border-line pt-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <label
                htmlFor={crossChainSwitchId}
                className="block text-[12px] font-medium text-ink"
              >
                {t('cadence.dimCrossChain')}
              </label>
              <p className="mt-0.5 text-[11px] leading-snug text-muted">
                {t('panel.sections.crossChain.description')}
              </p>
            </div>
            <Switch
              id={crossChainSwitchId}
              aria-label={t('cadence.dimCrossChain')}
              checked={dimCrossChain}
              onCheckedChange={setDimCrossChain}
            />
          </div>
        </section>
      </TabsContent>

      <ClimbingDetailTab />
    </Tabs>
  )
}

export interface GearingControlPanelProps {
  variant?: 'quick' | 'detail'
  className?: string
}

export function GearingControlPanel({
  variant = 'quick',
  className,
}: GearingControlPanelProps) {
  const { t } = useTranslation('gearing')
  const configuration = useGearingStore((state) => state.configuration)
  const selectedPresetId = useGearingStore((state) => state.selectedPresetId)
  const applyBikePreset = useGearingStore((state) => state.applyBikePreset)

  const selectedBikePreset = BIKE_GEARING_PRESETS.find(
    (preset) => preset.id === selectedPresetId,
  )
  const selectedPresetLabel = selectedBikePreset
    ? t(`presets.bike.${selectedBikePreset.id}.name`)
    : t('presets.custom')

  const summary = t('panel.summary', {
    mode: t(`drivetrain.modes.${configuration.drivetrainMode}`),
    speeds: t('cassette.speedsShort', { count: configuration.cogs.length }),
    wheel: t('wheel.compactWheel', {
      rim: t(`wheel.rims.${configuration.wheel.rimId}`),
      width: configuration.wheel.tireWidthMm,
    }),
  })

  const handleBikePresetChange = (value: string) => {
    if (value === 'custom') return
    if (!BIKE_GEARING_PRESETS.some((preset) => preset.id === value)) return
    applyBikePreset(value as BikePresetId)
  }

  return (
    <aside
      aria-label={t('panel.ariaLabel')}
      data-variant={variant}
      className={cn(
        'flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_8px_26px_rgba(25,37,30,0.04)]',
        className,
      )}
    >
      <header className="shrink-0 border-b border-line px-4 pb-4 pt-4 sm:px-5">
        <div className="flex items-center justify-between gap-2">
          <p className="flex min-w-0 items-center gap-2 font-mono text-[11px] font-semibold tracking-[0.16em] text-accent-ink">
            <span className="size-1.5 shrink-0 rounded-full bg-accent-ink" aria-hidden="true" />
            <span className="truncate">{t('panel.eyebrow')}</span>
          </p>
          <Badge
            variant="stage"
            data-part="drivetrain-summary"
            className="tabular-nums min-w-0 max-w-[68%] truncate"
          >
            {summary}
          </Badge>
        </div>

        <div className="mt-3 flex min-w-0 items-center gap-2">
          <Select value={selectedPresetId} onValueChange={handleBikePresetChange}>
            <SelectTrigger
              aria-label={t('presets.selectLabel')}
              className="h-11 min-w-0 flex-1"
            >
              <span className="min-w-0 flex-1 truncate text-left text-[13px] font-semibold text-ink">
                {selectedPresetLabel}
              </span>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="custom">{t('presets.custom')}</SelectItem>
              {BIKE_GEARING_PRESETS.map((preset) => (
                <SelectItem key={preset.id} value={preset.id}>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-[13px] font-semibold text-ink">
                      {t(`presets.bike.${preset.id}.name`)}
                    </span>
                    <span className="truncate text-[11px] text-muted">
                      {t(`presets.bike.${preset.id}.subtitle`)}
                    </span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {selectedPresetId === 'custom' ? (
            <Badge variant="neutral" className="shrink-0">
              {t('presets.custom')}
            </Badge>
          ) : null}
        </div>
      </header>

      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
        {variant === 'detail' ? <DetailPanel /> : <QuickPanel />}
      </div>
    </aside>
  )
}
