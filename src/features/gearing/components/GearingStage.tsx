import { useId, useMemo, useState } from 'react'
import type { RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { kmhToUnit, speedAtCadenceKmh } from '@/features/gearing/domain'
import type {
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

function toggleClass(active: boolean): string {
  return cn(
    'inline-flex h-8 items-center justify-center rounded-lg px-3 font-mono text-xs font-semibold leading-none transition-colors duration-150',
    active
      ? 'bg-stage-raised text-stage-ink shadow-[0_2px_8px_-4px_rgba(0,0,0,0.8)]'
      : 'text-stage-muted hover:text-stage-ink',
  )
}

function InspectorStat({
  stat,
  label,
  value,
}: {
  stat: string
  label: string
  value: string
}) {
  return (
    <div data-stat={stat} className="flex items-baseline gap-1.5">
      <dt className="font-mono text-xs font-medium tracking-[0.06em] text-stage-muted">
        {label}
      </dt>
      <dd className="tabular-nums font-mono text-[13px] font-semibold text-stage-ink">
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

  const stepText = activeGear
    ? [
        activeGear.stepPctToNextHarder !== null
          ? t('stage.inspector.stepHarder', {
              value: activeGear.stepPctToNextHarder.toFixed(1),
            })
          : null,
        activeGear.stepPctToNextEasier !== null
          ? t('stage.inspector.stepEasier', {
              value: activeGear.stepPctToNextEasier.toFixed(1),
            })
          : null,
      ]
        .filter((part): part is string => part !== null)
        .join(' · ') || '—'
    : '—'

  const activeSpeedUnit = activeGear ? kmhToUnit(activeGear.speedKmh, unit) : 0
  const activeBandMin = activeGear ? kmhToUnit(activeGear.speedMinKmh, unit) : 0
  const activeBandMax = activeGear ? kmhToUnit(activeGear.speedMaxKmh, unit) : 0
  const activeSpeedSummaryValues = activeGear
    ? [
        ...result.compareCadences.map((scenario) => ({
          cadenceRpm: scenario.cadenceRpm,
          speed: kmhToUnit(
            speedAtCadenceKmh(activeGear.developmentM, scenario.cadenceRpm),
            unit,
          ),
        })),
        { cadenceRpm: config.cadenceRpm, speed: activeSpeedUnit },
      ].sort((a, b) => a.cadenceRpm - b.cadenceRpm)
    : []
  const activeSpeedSummary =
    activeSpeedSummaryValues.length > 0
      ? `${activeSpeedSummaryValues
          .map(
            (entry) =>
              `${formatCadenceValue(entry.cadenceRpm)} rpm: ${entry.speed.toFixed(1)}`,
          )
          .join(' · ')} ${unitLabel}`
      : ''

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
        className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-stage-muted/15 bg-stage-raised/30 px-4 py-3 sm:px-5"
      >
        {activeGear ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span
                data-part="inspector-gear"
                className="tabular-nums font-mono text-sm font-bold text-stage-ink"
              >
                {activeGear.ringTeeth}×{activeGear.cogTeeth}T
              </span>
              {activeGear.crossChain ? (
                <span
                  data-part="inspector-cross-chain"
                  className="inline-flex h-5 items-center rounded-full border border-[#e76624]/35 bg-[#e76624]/10 px-2 font-mono text-[11px] font-semibold leading-none text-[#ffb48a]"
                >
                  {t('stage.inspector.crossChain')}
                </span>
              ) : null}
            </div>
            <dl className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <InspectorStat
                stat="ratio"
                label={t('stage.inspector.ratio')}
                value={activeGear.ratio.toFixed(2)}
              />
              <InspectorStat
                stat="rollout"
                label={t('stage.inspector.rollout')}
                value={`${activeGear.developmentM.toFixed(2)} m`}
              />
              <InspectorStat
                stat="gearInches"
                label={t('stage.inspector.gearInches')}
                value={`${activeGear.gearInches.toFixed(1)}"`}
              />
              <InspectorStat
                stat="equivalentRatio"
                label={t('stage.inspector.equivalentRatio')}
                value={activeGear.equivalentRatio.toFixed(2)}
              />
              <InspectorStat
                stat="speed"
                label={t('stage.inspector.speed')}
                value={activeSpeedSummary}
              />
              <InspectorStat
                stat="band"
                label={t('stage.inspector.band')}
                value={`${activeBandMin.toFixed(1)}–${activeBandMax.toFixed(1)} ${unitLabel}`}
              />
              <InspectorStat
                stat="step"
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
    </section>
  )
}
