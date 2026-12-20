import { Fragment, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
} from '@/components/ui/Select'
import {
  CASSETTE_PRESETS,
  matchCassettePresetId,
  parseCassetteText,
} from '@/features/gearing/domain'
import type { CassetteParseErrorCode, CassettePresetId } from '@/features/gearing/domain'
import { useGearingStore } from '@/features/gearing/store/useGearingStore'
import { cn } from '@/lib/cn'
import { GearingNumberInput } from './GearingNumberInput'

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export interface CassettePresetSelectProps {
  className?: string
}

export function CassettePresetSelect({ className }: CassettePresetSelectProps = {}) {
  const { t } = useTranslation('gearing')
  const cogs = useGearingStore((state) => state.configuration.cogs)
  const applyCassettePreset = useGearingStore((state) => state.applyCassettePreset)
  const matchedPresetId = useMemo(() => matchCassettePresetId(cogs), [cogs])
  const selectedLabel = matchedPresetId
    ? t(`presets.cassettes.${matchedPresetId}`)
    : t('cassette.customOption')
  const presetGroups = useMemo(() => {
    const groups = new Map<number, (typeof CASSETTE_PRESETS)[number][]>()
    for (const preset of CASSETTE_PRESETS) {
      const speed = preset.cogs.length
      const group = groups.get(speed)
      if (group) group.push(preset)
      else groups.set(speed, [preset])
    }
    return [...groups.entries()]
      .sort(([a], [b]) => a - b)
      .map(([speed, presets]) => ({ speed, presets }))
  }, [])

  const handleValueChange = (value: string) => {
    if (value === 'custom') return
    if (!CASSETTE_PRESETS.some((preset) => preset.id === value)) return
    applyCassettePreset(value as CassettePresetId)
  }

  return (
    <div className={cn('min-w-0', className)} data-part="cassette-preset-select">
      <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
        {t('cassette.presetLabel')}
      </p>
      <Select value={matchedPresetId ?? 'custom'} onValueChange={handleValueChange}>
        <SelectTrigger aria-label={t('cassette.presetLabel')} className="mt-1.5">
          <span className="min-w-0 flex-1 truncate text-left text-[13px] font-semibold text-ink">
            {selectedLabel}
          </span>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="custom">{t('cassette.customOption')}</SelectItem>
          <SelectSeparator data-part="cassette-speed-separator" />
          {presetGroups.map((group, groupIndex) => (
            <Fragment key={group.speed}>
              <SelectGroup data-part="cassette-speed-group" data-speed={group.speed}>
                <SelectLabel data-part="cassette-speed-label">
                  {t('cassette.speedGroupLabel', { count: group.speed })}
                </SelectLabel>
                {group.presets.map((preset) => (
                  <SelectItem key={preset.id} value={preset.id}>
                    <span className="flex w-full min-w-0 items-center justify-between gap-3">
                      <span className="min-w-0 flex-1 truncate">
                        {t(`presets.cassettes.${preset.id}`)}
                      </span>
                      <span className="tabular-nums shrink-0 font-mono text-[11px] text-muted">
                        {preset.cogs[0]}–{preset.cogs[preset.cogs.length - 1]}T
                      </span>
                    </span>
                  </SelectItem>
                ))}
              </SelectGroup>
              {groupIndex < presetGroups.length - 1 ? (
                <SelectSeparator data-part="cassette-speed-separator" />
              ) : null}
            </Fragment>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

export interface CassetteEditorProps {
  className?: string
  showPresetSelect?: boolean
}

export function CassetteEditor({
  className,
  showPresetSelect = true,
}: CassetteEditorProps) {
  const { t } = useTranslation('gearing')
  const cogs = useGearingStore((state) => state.configuration.cogs)
  const setCogs = useGearingStore((state) => state.setCogs)
  const addCog = useGearingStore((state) => state.addCog)
  const removeCogAt = useGearingStore((state) => state.removeCogAt)
  const updateCogAt = useGearingStore((state) => state.updateCogAt)
  const generateCassette = useGearingStore((state) => state.generateCassette)

  const [pasteText, setPasteText] = useState('')
  const [pasteError, setPasteError] = useState<CassetteParseErrorCode | null>(null)

  const firstCog = cogs[0] ?? 11
  const lastCog = cogs[cogs.length - 1] ?? 34
  const [generatorSpeeds, setGeneratorSpeeds] = useState(cogs.length)
  const [generatorMin, setGeneratorMin] = useState(firstCog)
  const [generatorMax, setGeneratorMax] = useState(lastCog)

  useEffect(() => {
    setGeneratorSpeeds(cogs.length)
    setGeneratorMin(firstCog)
    setGeneratorMax(lastCog)
  }, [cogs.length, firstCog, lastCog])

  const handleApplyPaste = (event?: FormEvent) => {
    event?.preventDefault()
    const result = parseCassetteText(pasteText)
    if (!result.ok) {
      setPasteError(result.errorCode)
      return
    }
    setPasteError(null)
    setCogs(result.cogs)
  }

  const handlePasteChange = (next: string) => {
    setPasteText(next)
    if (pasteError !== null) setPasteError(null)
  }

  const handleGenerate = () => {
    generateCassette(generatorSpeeds, generatorMin, generatorMax)
  }

  return (
    <div className={cn('min-w-0 space-y-3.5', className)} data-part="cassette-editor">
      {showPresetSelect ? <CassettePresetSelect /> : null}

      <ul
        className="grid grid-cols-2 gap-2"
        aria-label={t('panel.sections.cassette.title')}
        data-part="cassette-cog-grid"
      >
        {cogs.map((cog, index) => (
          <li
            key={`${cog}-${index}`}
            className="flex min-w-0 items-center gap-1 rounded-lg border border-line bg-surface-soft/70 px-0.5 py-1.5 sm:gap-1.5 sm:px-2"
          >
            <span className="tabular-nums w-4 shrink-0 text-center font-mono text-[11px] text-muted">
              {index + 1}
            </span>
            <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-1.5">
              <GearingNumberInput
                value={cog}
                min={9}
                max={60}
                ariaLabel={t('cassette.cogInputAria', { index: index + 1 })}
                onCommit={(value) => updateCogAt(index, value)}
                className="h-8 w-14 min-w-[56px] px-2 text-center text-[13px] tabular-nums"
              />
              <span className="shrink-0 font-mono text-[11px] text-muted">T</span>
            </div>
            <button
              type="button"
              aria-label={t('cassette.removeCogAria', {
                index: index + 1,
                teeth: cog,
              })}
              disabled={cogs.length <= 1}
              onClick={() => removeCogAt(index)}
              className="inline-flex size-6 shrink-0 items-center justify-center rounded-md border border-transparent text-[14px] leading-none text-muted transition-colors duration-150 hover:border-line hover:bg-surface hover:text-ink disabled:pointer-events-none disabled:opacity-35"
            >
              ×
            </button>
          </li>
        ))}
      </ul>

      <Button
        variant="secondary"
        size="sm"
        disabled={cogs.length >= 15}
        onClick={() => addCog()}
        className="w-full sm:w-auto"
      >
        + {t('cassette.addCog')}
      </Button>

      <form className="min-w-0" onSubmit={handleApplyPaste}>
        <label
          htmlFor="gearing-cassette-paste"
          className="block text-[12px] font-medium text-ink-soft"
        >
          {t('cassette.pasteLabel')}
        </label>
        <div className="mt-1.5 flex min-w-0 items-center gap-2">
          <input
            id="gearing-cassette-paste"
            type="text"
            autoComplete="off"
            spellCheck={false}
            aria-label={t('cassette.pasteLabel')}
            placeholder={t('cassette.pastePlaceholder')}
            value={pasteText}
            onChange={(event) => handlePasteChange(event.target.value)}
            className="h-8 min-w-0 flex-1 rounded-lg border border-line bg-surface-soft px-2.5 font-mono text-[12px] tabular-nums text-ink transition-colors placeholder:text-muted/70 hover:border-line-strong focus:border-ink/40 focus:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-frame-blue"
          />
          <Button type="submit" variant="secondary" size="sm">
            {t('cassette.pasteApply')}
          </Button>
        </div>
        {pasteError ? (
          <p
            role="alert"
            data-part="cassette-error"
            className="mt-1.5 text-[11px] leading-snug text-critical"
          >
            {t(`cassette.errors.${pasteError}`)}
          </p>
        ) : null}
      </form>

      <div
        className="rounded-xl border border-line bg-surface-soft/70 p-3"
        data-part="cassette-generator"
      >
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
          {t('cassette.generator.title')}
        </p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          <label className="min-w-0">
            <span className="block truncate text-[11px] text-muted">
              {t('cassette.generator.speeds')}
            </span>
            <GearingNumberInput
              value={generatorSpeeds}
              min={1}
              max={15}
              ariaLabel={t('cassette.generator.speeds')}
              onCommit={(value) => setGeneratorSpeeds(clamp(Math.round(value), 1, 15))}
              className="mt-1"
            />
          </label>
          <label className="min-w-0">
            <span className="block truncate text-[11px] text-muted">
              {t('cassette.generator.min')}
            </span>
            <GearingNumberInput
              value={generatorMin}
              min={9}
              max={60}
              ariaLabel={t('cassette.generator.min')}
              onCommit={(value) => setGeneratorMin(clamp(Math.round(value), 9, 60))}
              className="mt-1"
            />
          </label>
          <label className="min-w-0">
            <span className="block truncate text-[11px] text-muted">
              {t('cassette.generator.max')}
            </span>
            <GearingNumberInput
              value={generatorMax}
              min={9}
              max={60}
              ariaLabel={t('cassette.generator.max')}
              onCommit={(value) => setGeneratorMax(clamp(Math.round(value), 9, 60))}
              className="mt-1"
            />
          </label>
        </div>
        <Button
          variant="secondary"
          size="sm"
          className="mt-2.5 w-full"
          onClick={handleGenerate}
        >
          {t('cassette.generator.generate')}
        </Button>
      </div>
    </div>
  )
}
