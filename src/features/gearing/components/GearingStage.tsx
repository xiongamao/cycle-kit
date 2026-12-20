import { useId, useMemo, useState } from 'react'
import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { kmhToUnit, speedAtCadenceKmh } from '@/features/gearing/domain'
import type {
  GearEntry,
  GearingComparison,
  GearingResult,
  TargetSpeedSolution,
} from '@/features/gearing/domain'
import { useGearingStore } from '@/features/gearing/store/useGearingStore'
import { cn } from '@/lib/cn'
import { CurvesView } from './stage/CurvesView'
import { GearingStageDefs, gearingStageDefsIds } from './stage/GearingStageDefs'
import { SpectrumView } from './stage/SpectrumView'
import {
  CURVES_STAGE_HEIGHT,
  STAGE_BACKGROUND,
  STAGE_WIDTH,
  compareCadenceColorFor,
  computeSpectrumHeight,
  formatCompactWheel,
  trackColorFor,
} from './stage/stageLayout'
import type { ScaleMode } from './stage/stageLayout'

type StageView = 'spectrum' | 'curves'

export interface GearingStageProps {
  result: GearingResult
  baseline?: GearingResult | null
  comparison?: GearingComparison | null
  variant?: 'quick' | 'detail'
  svgRef?: RefObject<SVGSVGElement | null>
  targetSpeedSolution?: TargetSpeedSolution | null
}

function formatCadenceValue(value: number): string {
  if (!Number.isFinite(value)) return '0'
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(1)))
}

function maskSizerText(text: string): string {
  return text
    .replace(/[0-9]/g, '8')
    .replace(/[\u4e00-\u9fff]/g, '宽')
    .replace(/[A-Za-z]/g, 'M')
}

export function pickPreviewGear(result: GearingResult): GearEntry | null {
  const primaryCruising = result.gears.filter(
    (gear) => gear.ringIndex === 0 && !gear.crossChain,
  )
  const nonCrossChain = result.gears.filter((gear) => !gear.crossChain)
  const candidates =
    primaryCruising.length > 0
      ? primaryCruising
      : nonCrossChain.length > 0
        ? nonCrossChain
        : result.gears
  return candidates[Math.floor(candidates.length / 2)] ?? null
}

function toggleClass(active: boolean): string {
  return cn(
    'inline-flex h-8 items-center justify-center rounded-lg px-3 font-mono text-xs font-semibold leading-none transition-colors duration-150',
    active
      ? 'bg-stage-raised text-stage-ink shadow-[0_2px_8px_-4px_rgba(0,0,0,0.8)]'
      : 'text-stage-muted hover:text-stage-ink',
  )
}

const INSPECTOR_ACCENTS = {
  cobalt: { label: '#7bb8ff', dot: '#7bb8ff', value: '#edf4f0' },
  neutral: { label: '#c5d7ce', dot: '#c5d7ce', value: '#edf4f0' },
  lime: { label: '#b6d87b', dot: '#b6d87b', value: '#edf4f0' },
  warm: { label: '#f09d72', dot: '#f09d72', value: '#edf4f0' },
} as const
type InspectorAccent = keyof typeof INSPECTOR_ACCENTS

type InspectorSpeedPill = {
  key: string
  role: 'target' | 'compare'
  slotIndex: number | null
  cadenceRpm: number
  speed: number
  color: string
}

function InspectorStat({
  stat,
  label,
  value,
  accent,
}: {
  stat: string
  label: string
  value: string
  accent: InspectorAccent
}) {
  const palette = INSPECTOR_ACCENTS[accent]
  return (
    <div
      data-stat={stat}
      data-accent={accent}
      className="inline-flex max-w-full min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5 rounded-lg border border-stage-muted/15 bg-stage-raised/55 px-2.5 py-1"
    >
      <dt
        className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium leading-none tracking-[0.06em]"
        style={{ color: palette.label }}
      >
        <span
          data-part="inspector-stat-dot"
          className="size-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: palette.dot }}
          aria-hidden="true"
        />
        {label}
      </dt>
      <dd
        className="tabular-nums min-w-0 break-words font-mono text-[12px] font-semibold leading-none"
        style={{ color: palette.value }}
      >
        {value}
      </dd>
    </div>
  )
}

export function GearingStage({
  result,
  baseline,
  comparison,
  variant = 'detail',
  svgRef,
  targetSpeedSolution,
}: GearingStageProps) {
  const { t } = useTranslation('gearing')
  const idPrefix = `gearing-stage-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const ids = useMemo(() => gearingStageDefsIds(idPrefix), [idPrefix])
  const titleId = `${idPrefix}-title`

  const [view, setView] = useState<StageView>('spectrum')
  const [scaleMode, setScaleMode] = useState<ScaleMode>('linear')
  const selectedGearId = useGearingStore((state) => state.selectedGearId)
  const hoveredGearId = useGearingStore((state) => state.hoveredGearId)

  const config = result.config
  const unit = config.speedUnit
  const unitLabel = t(`cadence.units.${unit}`)
  const ringsText = config.chainrings.join('/')
  const cogsText = `${config.cogs[0]}-${config.cogs[config.cogs.length - 1]}`
  const speedsText = t('cassette.speedsShort', { count: config.cogs.length })
  const wheelText = formatCompactWheel(config.wheel)
  const setupSummary = t('stage.topbar.summary', {
    mode: config.drivetrainMode,
    rings: ringsText,
    cogs: cogsText,
    speeds: speedsText,
    wheel: wheelText,
  })

  const activeView: StageView = variant === 'quick' ? 'spectrum' : view
  const activeStageHeight =
    activeView === 'curves'
      ? CURVES_STAGE_HEIGHT
      : computeSpectrumHeight(result.tracks.length, baseline?.tracks.length ?? 0)
  const activeId = hoveredGearId ?? selectedGearId
  const activeGear = activeId
    ? result.gears.find((gear) => gear.id === activeId) ?? null
    : null
  const previewGear = useMemo(() => pickPreviewGear(result), [result])
  const displayedGear = activeGear ?? previewGear
  const isPreview = activeGear === null && previewGear !== null

  const worstCaseSizer = useMemo(() => {
    const gears = result.gears
    const longest = (values: string[]) =>
      values.reduce((best, value) => (value.length > best.length ? value : best), '')
    const activeCadences = [
      ...result.compareCadences.map((scenario, resultIndex) => {
        const slotIndexRaw = config.compareCadencesRpm.indexOf(scenario.cadenceRpm)
        return {
          role: 'compare' as const,
          slotIndex: slotIndexRaw >= 0 ? slotIndexRaw : resultIndex,
          cadenceRpm: scenario.cadenceRpm,
        }
      }),
      {
        role: 'target' as const,
        slotIndex: null as number | null,
        cadenceRpm: config.cadenceRpm,
      },
    ].sort((a, b) => a.cadenceRpm - b.cadenceRpm)

    const speedPills = activeCadences.map((cadence, index) => {
      const longestSpeedText = longest(
        gears.map(
          (gear) =>
            `${kmhToUnit(
              speedAtCadenceKmh(gear.developmentM, cadence.cadenceRpm),
              unit,
            ).toFixed(1)} ${unitLabel}`,
        ),
      )
      return {
        key: `${cadence.role}-${cadence.cadenceRpm}-${index}`,
        isTarget: cadence.role === 'target',
        cadenceText: maskSizerText(
          `${formatCadenceValue(cadence.cadenceRpm)} rpm · `,
        ),
        speedText: maskSizerText(longestSpeedText),
      }
    })

    const stepTexts = gears.map(
      (gear) =>
        [
          gear.stepPctToNextHarder !== null
            ? t('stage.inspector.stepHarder', {
                value: gear.stepPctToNextHarder.toFixed(1),
              })
            : null,
          gear.stepPctToNextEasier !== null
            ? t('stage.inspector.stepEasier', {
                value: gear.stepPctToNextEasier.toFixed(1),
              })
            : null,
        ]
          .filter((part): part is string => part !== null)
          .join(' · ') || '—',
    )

    const previewLabel = maskSizerText(t('stage.inspector.preview'))
    const crossChainLabel = maskSizerText(t('stage.inspector.crossChain'))
    const badgeLabel =
      previewLabel.length > crossChainLabel.length ? previewLabel : crossChainLabel

    return {
      gearLabel: maskSizerText(
        longest(gears.map((gear) => `${gear.ringTeeth}×${gear.cogTeeth}T`)),
      ),
      hasAnyCrossChain: gears.some((gear) => gear.crossChain),
      badgeLabel,
      speedLabel: maskSizerText(t('stage.inspector.speed')),
      speedPills,
      chips: [
        {
          label: maskSizerText(t('stage.inspector.ratio')),
          value: maskSizerText(longest(gears.map((gear) => gear.ratio.toFixed(2)))),
        },
        {
          label: maskSizerText(t('stage.inspector.rollout')),
          value: maskSizerText(
            longest(gears.map((gear) => `${gear.developmentM.toFixed(2)} m`)),
          ),
        },
        {
          label: maskSizerText(t('stage.inspector.gearInches')),
          value: maskSizerText(
            longest(gears.map((gear) => `${gear.gearInches.toFixed(1)}"`)),
          ),
        },
        {
          label: maskSizerText(t('stage.inspector.equivalentRatio')),
          value: maskSizerText(
            longest(gears.map((gear) => gear.equivalentRatio.toFixed(2))),
          ),
        },
        {
          label: maskSizerText(t('stage.inspector.band')),
          value: maskSizerText(
            longest(
              gears.map(
                (gear) =>
                  `${kmhToUnit(gear.speedMinKmh, unit).toFixed(1)}–${kmhToUnit(
                    gear.speedMaxKmh,
                    unit,
                  ).toFixed(1)} ${unitLabel}`,
              ),
            ),
          ),
        },
        {
          label: maskSizerText(t('stage.inspector.adjacentStep')),
          value: maskSizerText(longest(stepTexts)),
        },
      ],
    }
  }, [
    config.cadenceRpm,
    config.compareCadencesRpm,
    result.compareCadences,
    result.gears,
    t,
    unit,
    unitLabel,
  ])

  const stepText = displayedGear
    ? [
        displayedGear.stepPctToNextHarder !== null
          ? t('stage.inspector.stepHarder', {
              value: displayedGear.stepPctToNextHarder.toFixed(1),
            })
          : null,
        displayedGear.stepPctToNextEasier !== null
          ? t('stage.inspector.stepEasier', {
              value: displayedGear.stepPctToNextEasier.toFixed(1),
            })
          : null,
      ]
        .filter((part): part is string => part !== null)
        .join(' · ') || '—'
    : '—'

  const displayedSpeedUnit = displayedGear ? kmhToUnit(displayedGear.speedKmh, unit) : 0
  const displayedBandMin = displayedGear ? kmhToUnit(displayedGear.speedMinKmh, unit) : 0
  const displayedBandMax = displayedGear ? kmhToUnit(displayedGear.speedMaxKmh, unit) : 0
  const displayedGearColor = displayedGear
    ? trackColorFor(config.drivetrainMode, displayedGear.ringIndex)
    : '#c5d7ce'
  const displayedSpeedPills: InspectorSpeedPill[] = displayedGear
    ? [
        ...result.compareCadences.map((scenario, resultIndex) => {
          const slotIndexRaw = config.compareCadencesRpm.indexOf(scenario.cadenceRpm)
          const slotIndex = slotIndexRaw >= 0 ? slotIndexRaw : resultIndex
          return {
            key: `compare-${scenario.cadenceRpm}-${slotIndex}`,
            role: 'compare' as const,
            slotIndex,
            cadenceRpm: scenario.cadenceRpm,
            speed: kmhToUnit(
              speedAtCadenceKmh(displayedGear.developmentM, scenario.cadenceRpm),
              unit,
            ),
            color: compareCadenceColorFor(slotIndex),
          }
        }),
        {
          key: 'target',
          role: 'target' as const,
          slotIndex: null,
          cadenceRpm: config.cadenceRpm,
          speed: displayedSpeedUnit,
          color: '#c9f56a',
        },
      ].sort((a, b) => a.cadenceRpm - b.cadenceRpm)
    : []

  return (
    <section
      aria-label={t('stage.ariaLabel')}
      className="overflow-hidden rounded-2xl border border-stage-muted/20 bg-stage text-stage-ink shadow-[0_26px_60px_-32px_rgba(17,25,22,0.75)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-stage-muted/15 bg-stage-raised/40 px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-medium tracking-[0.18em] text-stage-muted">
            {t('stage.kicker')}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2
              data-part="stage-setup"
              className="truncate text-base font-bold tracking-tight text-stage-ink sm:text-lg"
            >
              {setupSummary}
            </h2>
            {baseline ? (
              <span
                data-part="baseline-badge"
                className="inline-flex h-6 items-center rounded-full border border-stage-muted/25 bg-stage-raised px-2.5 font-mono text-[11px] font-semibold leading-none text-stage-muted"
              >
                {t('stage.baselineBadge')}
              </span>
            ) : null}
          </div>
        </div>

        {variant === 'detail' ? (
          <div
            role="group"
            aria-label={t('stage.viewControls')}
            className="flex flex-wrap items-center gap-2"
          >
            <div
              role="group"
              aria-label={t('stage.views.label')}
              className="inline-flex items-center gap-0.5 rounded-xl border border-stage-muted/20 bg-stage/60 p-1"
            >
              {(['spectrum', 'curves'] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={activeView === item}
                  onClick={() => setView(item)}
                  className={toggleClass(activeView === item)}
                >
                  {t(`stage.views.${item}`)}
                </button>
              ))}
            </div>
            {activeView === 'spectrum' ? (
              <div
                role="group"
                aria-label={t('stage.scale.label')}
                className="inline-flex items-center gap-0.5 rounded-xl border border-stage-muted/20 bg-stage/60 p-1"
              >
                {(['linear', 'log'] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={scaleMode === item}
                    onClick={() => setScaleMode(item)}
                    className={toggleClass(scaleMode === item)}
                  >
                    {t(`stage.scale.${item}`)}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[#24322c] bg-[#141d19] px-4 py-2 sm:px-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-[0.12em] text-accent">
            <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
            {t('stage.liveBadge')}
          </span>
          <span className="hidden h-3.5 w-px bg-stage-muted/25 sm:block" aria-hidden="true" />
          <span
            data-part="stage-etrto"
            className="tabular-nums font-mono text-[11px] font-semibold text-stage-ink"
          >
            {result.wheel.etrtoLabel} · {Math.round(result.wheel.circumferenceMm)} mm
          </span>
          <span className="hidden h-3.5 w-px bg-stage-muted/25 sm:block" aria-hidden="true" />
          <span
            data-part="stage-cadence-band"
            className="tabular-nums inline-flex items-baseline gap-1.5 font-mono text-[11px]"
          >
            <span className="font-medium tracking-[0.08em] text-stage-muted">
              {t('cadence.comfortBand')}
            </span>
            <span className="font-semibold text-stage-ink">
              {formatCadenceValue(config.cadenceMinRpm)}–
              {formatCadenceValue(config.cadenceMaxRpm)} rpm
            </span>
          </span>
          {result.compareCadences.length > 0 ? (
            <>
              <span
                className="hidden h-3.5 w-px bg-stage-muted/25 sm:block"
                aria-hidden="true"
              />
              <span
                role="group"
                aria-label={t('stage.compareCadences')}
                data-part="stage-compare-cadences"
                className="flex flex-wrap items-center gap-1.5"
              >
                {result.compareCadences.map((scenario, resultIndex) => {
                  const slotIndexRaw = config.compareCadencesRpm.indexOf(scenario.cadenceRpm)
                  const slotIndex = slotIndexRaw >= 0 ? slotIndexRaw : resultIndex
                  const color = compareCadenceColorFor(slotIndex)
                  return (
                    <span
                      key={scenario.cadenceRpm}
                      data-part="stage-compare-cadence"
                      data-compare-cadence={scenario.cadenceRpm}
                      style={{
                        borderColor: color,
                        color,
                        backgroundColor: `${color}1a`,
                      }}
                      className="tabular-nums inline-flex h-5 items-center rounded-full border px-2 font-mono text-[11px] font-semibold leading-none"
                    >
                      {t('cadence.compare.pill', { cadence: scenario.cadenceRpm })}
                    </span>
                  )
                })}
              </span>
            </>
          ) : null}
        </div>

        <div
          role="group"
          aria-label={t('stage.legend.ariaLabel')}
          className="flex flex-wrap items-center gap-x-3 gap-y-1.5 font-mono text-[11px] font-medium text-stage-muted"
        >
          {result.tracks.map((track, index) => (
            <span
              key={track.ringIndex}
              data-part="stage-legend-track"
              className="inline-flex items-center gap-1.5"
            >
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: trackColorFor(config.drivetrainMode, index) }}
                aria-hidden="true"
              />
              {track.ringTeeth}T
            </span>
          ))}
          {baseline ? (
            <span
              data-part="stage-legend-baseline"
              className="inline-flex items-center gap-1.5"
            >
              <span
                className="h-0 w-4 border-t-2 border-dashed border-stage-muted"
                aria-hidden="true"
              />
              {t('stage.legend.baseline')}
            </span>
          ) : null}
        </div>
      </div>

      <div className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${STAGE_WIDTH} ${activeStageHeight}`}
          role="group"
          aria-labelledby={titleId}
          className="block h-auto w-full select-none"
        >
          <title id={titleId}>{t('stage.svg.title')}</title>
          <desc>{t('stage.svg.description')}</desc>
          <GearingStageDefs ids={ids} />
          <rect width={STAGE_WIDTH} height={activeStageHeight} fill={STAGE_BACKGROUND} />
          <rect width={STAGE_WIDTH} height={activeStageHeight} fill={`url(#${ids.halo})`} />
          <rect
            width={STAGE_WIDTH}
            height={activeStageHeight}
            fill={`url(#${ids.grid})`}
            opacity={0.45}
          />
          {activeView === 'curves' ? (
            <CurvesView
              result={result}
              baseline={baseline}
              targetSpeedSolution={targetSpeedSolution}
              ids={ids}
            />
          ) : (
            <SpectrumView
              result={result}
              baseline={baseline}
              comparison={comparison}
              scaleMode={scaleMode}
              targetSpeedSolution={targetSpeedSolution}
              ids={ids}
            />
          )}
        </svg>
      </div>

      <div
        role="region"
        aria-label={t('stage.inspector.ariaLabel')}
        data-part="gear-inspector"
        data-inspector-mode={isPreview ? 'preview' : activeGear ? 'active' : 'empty'}
        className="grid min-w-0 border-t border-stage-muted/15 bg-stage-raised/30 px-4 py-3 sm:px-5"
      >
        <div
          aria-hidden="true"
          data-part="inspector-height-sizer"
          className="col-start-1 row-start-1 invisible pointer-events-none select-none flex min-w-0 flex-col gap-2.5"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-3 gap-y-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="tabular-nums inline-flex h-7 items-center rounded-full border px-2.5 font-mono text-sm font-bold leading-none">
                {worstCaseSizer.gearLabel}
              </span>
              {previewGear !== null ||
              config.drivetrainMode !== '1x' ||
              worstCaseSizer.hasAnyCrossChain ? (
                <span className="inline-flex h-5 items-center rounded-full border border-stage-muted/25 bg-stage-raised/70 px-2 font-mono text-[11px] font-semibold leading-none text-stage-muted">
                  {worstCaseSizer.badgeLabel}
                </span>
              ) : null}
            </div>

            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
              <span className="font-mono text-[11px] font-medium tracking-[0.06em] text-stage-muted">
                {worstCaseSizer.speedLabel}
              </span>
              {worstCaseSizer.speedPills.map((pill) => {
                const isTarget = pill.isTarget
                return (
                  <span
                    key={pill.key}
                    className={cn(
                      'tabular-nums inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-full border font-mono leading-none',
                      isTarget
                        ? 'h-7 px-2.5 shadow-[0_0_0_1px_rgba(201,245,106,0.12)]'
                        : 'h-6 px-2',
                    )}
                  >
                    <span className="size-1.5 shrink-0 rounded-full" />
                    <span
                      className={cn(
                        'font-semibold',
                        isTarget ? 'text-[12px]' : 'text-[11px]',
                      )}
                    >
                      {pill.cadenceText}
                    </span>
                    <span
                      className={cn(
                        'font-bold',
                        isTarget ? 'text-[13px]' : 'text-[12px]',
                      )}
                    >
                      {pill.speedText}
                    </span>
                  </span>
                )
              })}
            </div>
          </div>

          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
            {worstCaseSizer.chips.map((chip, index) => (
              <div
                key={index}
                className="inline-flex max-w-full min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5 rounded-lg border border-stage-muted/15 bg-stage-raised/55 px-2.5 py-1"
              >
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium leading-none tracking-[0.06em]">
                  <span className="size-1.5 shrink-0 rounded-full" />
                  {chip.label}
                </span>
                <span className="tabular-nums min-w-0 break-words font-mono text-[12px] font-semibold leading-none">
                  {chip.value}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="col-start-1 row-start-1 flex min-w-0 flex-col justify-center gap-2.5">
        {displayedGear ? (
          <>
            <div
              data-part="inspector-row-main"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-x-3 gap-y-2"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span
                  data-part="inspector-gear"
                  className="tabular-nums inline-flex h-7 items-center rounded-full border px-2.5 font-mono text-sm font-bold leading-none"
                  style={{
                    borderColor: displayedGearColor,
                    color: displayedGearColor,
                    backgroundColor: `${displayedGearColor}24`,
                  }}
                >
                  {displayedGear.ringTeeth}×{displayedGear.cogTeeth}T
                </span>
                {isPreview ? (
                  <span
                    data-part="inspector-preview-badge"
                    className="inline-flex h-5 items-center rounded-full border border-stage-muted/25 bg-stage-raised/70 px-2 font-mono text-[11px] font-semibold leading-none text-stage-muted"
                  >
                    {t('stage.inspector.preview')}
                  </span>
                ) : displayedGear.crossChain ? (
                  <span
                    data-part="inspector-cross-chain"
                    className="inline-flex h-5 items-center rounded-full border border-[#e76624]/35 bg-[#e76624]/10 px-2 font-mono text-[11px] font-semibold leading-none text-[#ffb48a]"
                  >
                    {t('stage.inspector.crossChain')}
                  </span>
                ) : null}
              </div>

              <div
                data-stat="speed"
                aria-label={t('stage.inspector.speed')}
                className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
              >
                <span
                  data-part="inspector-speed-label"
                  className="font-mono text-[11px] font-medium tracking-[0.06em] text-stage-muted"
                >
                  {t('stage.inspector.speed')}
                </span>
                {displayedSpeedPills.map((pill) => {
                  const isTarget = pill.role === 'target'
                  const cadenceColor = isTarget ? '#c9f56a' : pill.color
                  return (
                    <span
                      key={pill.key}
                      data-part="inspector-speed-pill"
                      data-cadence-role={pill.role}
                      data-cadence={pill.cadenceRpm}
                      data-compare-slot={pill.slotIndex ?? undefined}
                      style={{
                        borderColor: isTarget ? '#c9f56a' : pill.color,
                        backgroundColor: isTarget
                          ? 'rgba(201, 245, 106, 0.14)'
                          : `${pill.color}1a`,
                      }}
                      className={cn(
                        'tabular-nums inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-full border font-mono leading-none',
                        isTarget
                          ? 'h-7 px-2.5 shadow-[0_0_0_1px_rgba(201,245,106,0.12)]'
                          : 'h-6 px-2',
                      )}
                    >
                      <span
                        data-part="inspector-speed-dot"
                        className="size-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: cadenceColor }}
                        aria-hidden="true"
                      />
                      <span
                        data-part="inspector-speed-cadence"
                        className={cn(
                          'font-semibold',
                          isTarget ? 'text-[12px]' : 'text-[11px]',
                        )}
                        style={{ color: cadenceColor }}
                      >
                        {`${formatCadenceValue(pill.cadenceRpm)} rpm · `}
                      </span>
                      <span
                        data-part="inspector-speed-value"
                        className={cn(
                          'font-bold',
                          isTarget ? 'text-[13px]' : 'text-[12px]',
                        )}
                        style={{ color: '#edf4f0' }}
                      >
                        {`${pill.speed.toFixed(1)} ${unitLabel}`}
                      </span>
                    </span>
                  )
                })}
              </div>
            </div>

            <dl
              data-part="inspector-stats"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
            >
              <InspectorStat
                stat="ratio"
                accent="cobalt"
                label={t('stage.inspector.ratio')}
                value={displayedGear.ratio.toFixed(2)}
              />
              <InspectorStat
                stat="development"
                accent="neutral"
                label={t('stage.inspector.rollout')}
                value={`${displayedGear.developmentM.toFixed(2)} m`}
              />
              <InspectorStat
                stat="gearInches"
                accent="neutral"
                label={t('stage.inspector.gearInches')}
                value={`${displayedGear.gearInches.toFixed(1)}"`}
              />
              <InspectorStat
                stat="equivalentRatio"
                accent="cobalt"
                label={t('stage.inspector.equivalentRatio')}
                value={displayedGear.equivalentRatio.toFixed(2)}
              />
              <InspectorStat
                stat="band"
                accent="lime"
                label={t('stage.inspector.band')}
                value={`${displayedBandMin.toFixed(1)}–${displayedBandMax.toFixed(1)} ${unitLabel}`}
              />
              <InspectorStat
                stat="step"
                accent="warm"
                label={t('stage.inspector.adjacentStep')}
                value={stepText}
              />
            </dl>
          </>
        ) : (
          <p data-part="inspector-hint" className="text-[11px] leading-snug text-stage-muted">
            {t('stage.inspector.hint')}
          </p>
        )}
        </div>
      </div>
    </section>
  )
}
