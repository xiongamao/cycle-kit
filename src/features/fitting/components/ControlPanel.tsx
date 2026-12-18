import { Info } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/Badge'
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/Select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs'
import {
  CONTROL_SECTIONS,
  FRAME_PRESETS,
  calculateFit,
  createPresetConfiguration,
  formatParameter,
} from '@/features/fitting/domain'
import type {
  ControlDescriptor,
  ControlGroupKey,
  ControlSectionDescriptor,
  ControlSectionId,
  FrameGeometry,
} from '@/features/fitting/domain'
import { useFittingStore } from '@/features/fitting/store/useFittingStore'
import { cn } from '@/lib/cn'
import { ParameterControl } from './ParameterControl'

interface ControlGroup {
  key: ControlGroupKey
  controls: ControlDescriptor[]
}

function groupControls(controls: readonly ControlDescriptor[]): ControlGroup[] {
  const groups = new Map<ControlGroupKey, ControlDescriptor[]>()
  for (const control of controls) {
    const existing = groups.get(control.groupKey)
    if (existing) existing.push(control)
    else groups.set(control.groupKey, [control])
  }
  return [...groups.entries()].map(([key, groupedControls]) => ({
    key,
    controls: groupedControls,
  }))
}

const PRESET_OPTIONS = FRAME_PRESETS.map((preset) => {
  const configuration = createPresetConfiguration(preset.id)
  const frame = calculateFit(configuration).frame
  return {
    id: preset.id,
    modelKey: preset.modelKey,
    size: preset.size,
    stack: formatParameter(frame.stack, 0.1),
    reach: formatParameter(frame.reach, 0.1),
  }
})

function DerivedFrameSummary({ frame }: { frame: FrameGeometry }) {
  const { t } = useTranslation('fitting')
  const metrics = [
    { key: 'stack', labelKey: 'panel.derived.stack', value: frame.stack },
    { key: 'reach', labelKey: 'panel.derived.reach', value: frame.reach },
    { key: 'ett', labelKey: 'panel.derived.ett', value: frame.effectiveTopTube },
    { key: 'actualTopTube', labelKey: 'panel.derived.actualTopTube', value: frame.actualTopTube },
    { key: 'frontCenter', labelKey: 'panel.derived.frontCenter', value: frame.frontCenter },
  ] as const

  return (
    <div
      data-part="derived-frame-summary"
      className="mt-4 rounded-xl border border-line bg-surface-soft/70 px-3 py-2.5"
    >
      <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
        {t('panel.derived.title')}
      </p>
      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5">
        {metrics.map((metric) => (
          <div key={metric.key} className="flex items-baseline justify-between gap-2">
            <dt className="text-[11px] text-muted">{t(metric.labelKey)}</dt>
            <dd
              data-derived={metric.key}
              className="tabular-nums font-mono text-[11px] font-semibold text-ink"
            >
              {formatParameter(metric.value, 0.1)}
              <span className="ml-0.5 text-[10px] font-medium text-muted">mm</span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[10px] leading-snug text-muted">{t('panel.derived.caption')}</p>
    </div>
  )
}

function SectionControls({
  section,
  derivedFrame,
}: {
  section: ControlSectionDescriptor
  derivedFrame: FrameGeometry
}) {
  const { t } = useTranslation('fitting')
  const groups = groupControls(section.controls)

  return (
    <div>
      <h2 className="text-[15px] font-bold tracking-tight text-ink">
        {t(`sections.${section.id}.title`)}
      </h2>
      <p className="mt-1 text-[12px] leading-relaxed text-muted">
        {t(`sections.${section.id}.description`)}
      </p>

      {section.id === 'frame' ? <DerivedFrameSummary frame={derivedFrame} /> : null}

      <div className="mt-4 space-y-5">
        {groups.map((group) => {
          const headingId = `group-${section.id}-${group.key}`
          return (
            <section key={group.key} aria-labelledby={headingId}>
              <h3
                id={headingId}
                className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-soft"
              >
                <span className="size-2 shrink-0 rounded-[2px] bg-accent-ink" aria-hidden="true" />
                {t(`groups.${group.key}`)}
              </h3>
              <div className="mt-1 divide-y divide-line/80">
                {group.controls.map((control) => (
                  <ParameterControl key={control.path} control={control} />
                ))}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}

export interface ControlPanelProps {
  className?: string
}

export function ControlPanel({ className }: ControlPanelProps = {}) {
  const { t } = useTranslation('fitting')
  const selectedPreset = useFittingStore((state) => state.selectedPreset)
  const configuration = useFittingStore((state) => state.configuration)
  const activeSection = useFittingStore((state) => state.activeSection)
  const selectPreset = useFittingStore((state) => state.selectPreset)
  const setActiveSection = useFittingStore((state) => state.setActiveSection)
  const derivedFrame = useMemo(() => calculateFit(configuration).frame, [configuration])
  const configuredStack = derivedFrame.stack
  const configuredReach = derivedFrame.reach

  const presetCount = String(FRAME_PRESETS.length).padStart(2, '0')
  const customSpec = t('panel.spec', {
    stack: formatParameter(configuredStack, 0.1),
    reach: formatParameter(configuredReach, 0.1),
  })
  const selectedPresetOption = PRESET_OPTIONS.find((option) => option.id === selectedPreset)
  const selectedLabel = selectedPresetOption
    ? t('presets.optionLabel', {
        model: t(`presets.models.${selectedPresetOption.modelKey}`),
        size: selectedPresetOption.size,
      })
    : t('presets.custom')
  const selectedSpec = selectedPresetOption
    ? t('panel.spec', {
        stack: selectedPresetOption.stack,
        reach: selectedPresetOption.reach,
      })
    : customSpec

  return (
    <aside
      aria-label={t('panel.ariaLabel')}
      className={cn(
        'flex min-h-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_8px_26px_rgba(25,37,30,0.04)] lg:sticky lg:top-[84px] lg:max-h-[calc(100vh-104px)]',
        className,
      )}
    >
      <div className="shrink-0 px-4 pb-3 pt-4 sm:px-5 sm:pt-5">
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 font-mono text-[11px] font-semibold tracking-[0.18em] text-accent-ink">
            <span className="size-1.5 rounded-full bg-accent-ink" aria-hidden="true" />
            {t('presets.eyebrow')}
          </p>
          <Badge variant="neutral" className="tabular-nums h-5 px-2">
            {presetCount}
          </Badge>
        </div>

        <div className="mt-3">
          <Select value={selectedPreset} onValueChange={selectPreset}>
            <SelectTrigger aria-label={t('presets.selectLabel')} className="h-11">
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
                  {selectedLabel}
                </span>
                <span className="tabular-nums ml-auto shrink-0 font-mono text-[11px] font-medium text-muted">
                  {selectedSpec}
                </span>
              </span>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="custom">
                <span className="flex w-full min-w-0 items-center justify-between gap-3">
                  <span className="min-w-0 flex-1 truncate font-medium">{t('presets.custom')}</span>
                  <span className="tabular-nums shrink-0 font-mono text-[11px] font-medium text-muted">
                    {customSpec}
                  </span>
                </span>
              </SelectItem>
              {PRESET_OPTIONS.map((option) => (
                <SelectItem key={option.id} value={option.id}>
                  <span className="flex w-full min-w-0 items-center justify-between gap-3">
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {t('presets.optionLabel', {
                        model: t(`presets.models.${option.modelKey}`),
                        size: option.size,
                      })}
                    </span>
                    <span className="tabular-nums shrink-0 font-mono text-[11px] font-medium text-muted">
                      {t('panel.spec', { stack: option.stack, reach: option.reach })}
                    </span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <p className="mt-2.5 text-[12px] leading-relaxed text-muted">{t('presets.helper')}</p>
      </div>

      <Tabs
        value={activeSection}
        onValueChange={(value) => setActiveSection(value as ControlSectionId)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <TabsList
          aria-label={t('panel.tabsAriaLabel')}
          className="mx-4 mb-0 grid shrink-0 grid-cols-3 gap-0 border-b border-line sm:mx-5"
        >
          {CONTROL_SECTIONS.map((section) => (
            <TabsTrigger
              key={section.id}
              value={section.id}
              className="justify-center gap-1.5 px-2 text-[13px]"
            >
              <span className="tabular-nums font-mono text-[11px] font-medium text-muted">
                {section.number}
              </span>
              {t(`panel.tabs.${section.id}`)}
            </TabsTrigger>
          ))}
        </TabsList>

        {CONTROL_SECTIONS.map((section) => (
          <TabsContent
            key={section.id}
            value={section.id}
            className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5"
          >
            <SectionControls section={section} derivedFrame={derivedFrame} />
          </TabsContent>
        ))}
      </Tabs>

      <div className="shrink-0 border-t border-line bg-surface-soft px-4 py-3 sm:px-5">
        <div className="flex items-start gap-2 text-[11px] leading-relaxed text-muted">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <p>{t('panel.footnote')}</p>
        </div>
      </div>
    </aside>
  )
}
