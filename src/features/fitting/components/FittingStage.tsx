import { Bike, LayoutGrid, Move, Tags, TriangleAlert } from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import {
  DEFAULT_VIEWBOX,
  FRAME_PRESETS,
  calculateFit,
  computeCamera,
  crankAngleFromPoint,
  formatParameter,
  pointerToModel,
  projectPoint,
  saddlePlacementFromPoint,
  torsoAngleFromPoint,
} from '@/features/fitting/domain'
import type { Camera, FitSnapshot, Point } from '@/features/fitting/domain'
import { useFittingStore, type LayerKey } from '@/features/fitting/store/useFittingStore'
import { cn } from '@/lib/cn'
import { AnnotationsLayer } from './stage/AnnotationsLayer'
import { BackdropLayer } from './stage/BackdropLayer'
import { DragHandlesLayer, type DragHandleId } from './stage/DragHandlesLayer'
import { DrivetrainFrontLayer, DrivetrainRearLayer } from './stage/DrivetrainLayer'
import { FrameLayer } from './stage/FrameLayer'
import { GhostComparisonLayer } from './stage/GhostComparisonLayer'
import { RiderLayer } from './stage/RiderLayer'
import { StageDefs, stageDefsIds } from './stage/StageDefs'
import { WheelsLayer } from './stage/WheelsLayer'

const LAYER_TOGGLES = [
  { key: 'showGrid', labelKey: 'stage.toolbar.grid', Icon: LayoutGrid },
  { key: 'showRider', labelKey: 'stage.toolbar.rider', Icon: Bike },
  { key: 'showAnnotations', labelKey: 'stage.toolbar.labels', Icon: Tags },
] as const satisfies readonly {
  key: LayerKey
  labelKey: 'stage.toolbar.grid' | 'stage.toolbar.rider' | 'stage.toolbar.labels'
  Icon: typeof LayoutGrid
}[]

const WARNING_BADGE_CLASS =
  'inline-flex items-center gap-1.5 rounded-full border border-[#ff8d8d]/35 bg-[#2a1416]/90 px-2.5 py-1.5 text-[11px] font-semibold leading-none text-[#ffc2c2] shadow-[0_10px_24px_-14px_rgba(0,0,0,0.8)] backdrop-blur-md'

function formatSignedDelta(value: number): string {
  const rounded = Number(value.toFixed(1))
  return `${rounded >= 0 ? '+' : '-'}${Math.abs(rounded).toFixed(1)}`
}

interface ActiveDrag {
  handle: DragHandleId
  pointerId: number
  camera: Camera
  owner: string
  grabOffset: Point
  startPointerModel: Point
}

export interface FittingStageProps {
  fit: FitSnapshot
  ghostFit: FitSnapshot | null
  svgRef?: RefObject<SVGSVGElement | null>
}

export function FittingStage({ fit, ghostFit, svgRef }: FittingStageProps) {
  const { t } = useTranslation('fitting')
  const idPrefix = `fitting-stage-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const ids = useMemo(() => stageDefsIds(idPrefix), [idPrefix])
  const titleId = `${idPrefix}-title`

  const layers = useFittingStore((state) => state.layers)
  const toggleLayer = useFittingStore((state) => state.toggleLayer)
  const selectedPreset = useFittingStore((state) => state.selectedPreset)
  const configuration = useFittingStore((state) => state.configuration)
  const batchOwner = useFittingStore((state) => state.batchOwner)

  const computedCamera = useMemo(
    () =>
      computeCamera(fit, ghostFit, DEFAULT_VIEWBOX, { includeRider: layers.showRider }),
    [fit, ghostFit, layers.showRider],
  )
  const computedCameraRef = useRef(computedCamera)
  computedCameraRef.current = computedCamera

  const [activeDrag, setActiveDrag] = useState<ActiveDrag | null>(null)
  const activeDragRef = useRef<ActiveDrag | null>(null)

  // The camera stays frozen for the whole gesture so a stationary pointer can
  // never drift as the fit refits around the moving rider.
  const activeCamera = activeDrag?.camera ?? computedCamera

  useEffect(() => {
    return () => {
      const drag = activeDragRef.current
      if (!drag) return
      activeDragRef.current = null
      useFittingStore.getState().commitBatch(drag.owner)
    }
  }, [])

  // An external undo/redo/reset/selectPreset replaces the batch owner; drop the
  // drag state immediately so guides/pill hide and the camera unfreezes.
  useEffect(() => {
    const drag = activeDragRef.current
    if (drag && batchOwner !== drag.owner) {
      activeDragRef.current = null
      setActiveDrag(null)
    }
  }, [batchOwner])

  const finishDrag = useCallback((event?: ReactPointerEvent<SVGSVGElement>) => {
    const drag = activeDragRef.current
    if (!drag) return
    if (event && event.pointerId !== drag.pointerId) return
    activeDragRef.current = null
    setActiveDrag(null)
    useFittingStore.getState().commitBatch(drag.owner)
  }, [])

  // Hiding the rider mid-drag removes the torso handle, so commit that gesture.
  useEffect(() => {
    if (layers.showRider) return
    const drag = activeDragRef.current
    if (drag?.handle !== 'torso') return
    activeDragRef.current = null
    setActiveDrag(null)
    useFittingStore.getState().commitBatch(drag.owner)
  }, [layers.showRider])

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<SVGGElement>, handle: DragHandleId) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return
      if (activeDragRef.current) return
      event.preventDefault()
      event.stopPropagation()

      const svg = event.currentTarget.ownerSVGElement
      if (svg && typeof svg.setPointerCapture === 'function') {
        try {
          svg.setPointerCapture(event.pointerId)
        } catch {
          // Synthetic pointer events in tests may not support capture.
        }
      }

      const camera = computedCameraRef.current
      const anchorModel =
        handle === 'saddle'
          ? fit.frame.saddle
          : handle === 'pedal'
            ? fit.frame.pedal
            : fit.rider.shoulder
      const rect = svg?.getBoundingClientRect()
      const pointerModel =
        svg && rect && rect.width > 0 && rect.height > 0
          ? pointerToModel(camera, rect, event, DEFAULT_VIEWBOX)
          : anchorModel
      const owner = `stage:${handle}`
      const drag: ActiveDrag = {
        handle,
        pointerId: event.pointerId,
        camera,
        owner,
        grabOffset: {
          x: anchorModel.x - pointerModel.x,
          y: anchorModel.y - pointerModel.y,
        },
        startPointerModel: pointerModel,
      }
      activeDragRef.current = drag
      setActiveDrag(drag)
      useFittingStore.getState().beginBatch(owner)
    },
    [fit],
  )

  const handlePointerMove = useCallback((event: ReactPointerEvent<SVGSVGElement>) => {
    const drag = activeDragRef.current
    if (!drag || event.pointerId !== drag.pointerId) return

    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return

    // Fresh configuration/fit for the inverse maths, frozen camera for pointer mapping.
    const store = useFittingStore.getState()
    if (store.batchOwner !== drag.owner) {
      // An external undo/redo/reset/selectPreset replaced the drag batch.
      activeDragRef.current = null
      setActiveDrag(null)
      return
    }
    const currentConfiguration = store.configuration
    const modelPoint = pointerToModel(drag.camera, rect, event, DEFAULT_VIEWBOX)
    if (
      Math.hypot(
        modelPoint.x - drag.startPointerModel.x,
        modelPoint.y - drag.startPointerModel.y,
      ) < 1e-6
    ) {
      // Back at the exact grab origin (or never left it): reapply the gesture's
      // starting values so no-op drags stay exact and away-then-back restores
      // the batchStart snapshot without recording history.
      const startConfig = store.batchStart?.configuration
      if (startConfig) {
        if (drag.handle === 'saddle') {
          store.applyBatchParameters([
            { path: 'saddle.saddleLen', value: startConfig.saddle.saddleLen },
            { path: 'saddle.setback', value: startConfig.saddle.setback },
          ])
        } else if (drag.handle === 'pedal') {
          store.applyBatchParameters([
            { path: 'drivetrain.crankAngle', value: startConfig.drivetrain.crankAngle },
          ])
        } else {
          store.applyBatchParameters([
            { path: 'rider.torsoAng', value: startConfig.rider.torsoAng },
          ])
        }
      }
      return
    }
    const currentFit = calculateFit(currentConfiguration)
    const targetModel = {
      x: modelPoint.x + drag.grabOffset.x,
      y: modelPoint.y + drag.grabOffset.y,
    }

    if (drag.handle === 'saddle') {
      const placement = saddlePlacementFromPoint(currentConfiguration, targetModel)
      store.applyBatchParameters([
        { path: 'saddle.saddleLen', value: placement.saddleLen },
        { path: 'saddle.setback', value: placement.setback },
      ])
    } else if (drag.handle === 'pedal') {
      store.applyBatchParameters([
        {
          path: 'drivetrain.crankAngle',
          value: crankAngleFromPoint(targetModel, currentConfiguration.drivetrain.crankAngle),
        },
      ])
    } else {
      store.applyBatchParameters([
        {
          path: 'rider.torsoAng',
          value: torsoAngleFromPoint(
            currentFit.frame.hip,
            targetModel,
            currentConfiguration.rider.torsoAng,
          ),
        },
      ])
    }
  }, [])

  const preset = FRAME_PRESETS.find((item) => item.id === selectedPreset)
  const stageTitle = preset
    ? t('presets.optionLabel', {
        model: t(`presets.models.${preset.modelKey}`),
        size: preset.size,
      })
    : t('stage.customTitle')

  const stackValue = formatParameter(fit.frame.stack, 0.1)
  const reachValue = formatParameter(fit.frame.reach, 0.1)
  const stackDelta = ghostFit ? fit.frame.stack - ghostFit.frame.stack : null
  const reachDelta = ghostFit ? fit.frame.reach - ghostFit.frame.reach : null

  const dragPillText = activeDrag
    ? activeDrag.handle === 'saddle'
      ? t('stage.dragPills.saddle', {
          saddleLen: formatParameter(configuration.saddle.saddleLen, 0.1),
          setback: formatParameter(configuration.saddle.setback, 0.1),
        })
      : activeDrag.handle === 'pedal'
        ? t('stage.dragPills.pedal', {
            angle: formatParameter(configuration.drivetrain.crankAngle, 0.1),
          })
        : t('stage.dragPills.torso', {
            angle: formatParameter(configuration.rider.torsoAng, 0.1),
          })
    : null

  const dragAnchorModel =
    activeDrag?.handle === 'saddle'
      ? fit.frame.saddle
      : activeDrag?.handle === 'pedal'
        ? fit.frame.pedal
        : activeDrag?.handle === 'torso'
          ? fit.rider.shoulder
          : null
  const dragAnchorScreen = dragAnchorModel
    ? projectPoint(activeCamera, dragAnchorModel)
    : null
  const dragPillLeft = dragAnchorScreen
    ? Math.min(Math.max((dragAnchorScreen.x / DEFAULT_VIEWBOX.width) * 100, 14), 86)
    : 50
  const dragPillTop = dragAnchorScreen
    ? Math.min(Math.max((dragAnchorScreen.y / DEFAULT_VIEWBOX.height) * 100, 2), 96)
    : 50
  const dragPillBelow = dragPillTop < 14
  const clearance = fit.frame.clearance
  const warningItems: { key: string; text: string }[] = []
  if (!fit.rider.armOK) {
    const armTooClose = fit.rider.armStatus === 'too-close'
    warningItems.push({
      key: armTooClose ? 'arm-too-close' : 'arm-too-far',
      text: t(armTooClose ? 'stage.warnings.armTooClose' : 'stage.warnings.armTooFar'),
    })
  }
  if (!fit.rider.legOK) warningItems.push({ key: 'leg', text: t('stage.warnings.leg') })
  if (!clearance.forkValid) {
    warningItems.push({ key: 'fork-invalid', text: t('stage.warnings.forkInvalid') })
  } else if (!clearance.crownOK) {
    warningItems.push({ key: 'crown', text: t('stage.warnings.crown') })
  }
  if (!clearance.downTubeValid) {
    warningItems.push({ key: 'down-tube-invalid', text: t('stage.warnings.downTubeInvalid') })
  } else if (!clearance.downTubeOK) {
    warningItems.push({ key: 'down-tube', text: t('stage.warnings.downTube') })
  }
  if (!clearance.rearSeatTubeOK) {
    warningItems.push({ key: 'rear-seat-tube', text: t('stage.warnings.rearSeatTube') })
  }
  if (!clearance.rearTriangleValid) {
    warningItems.push({ key: 'rear-triangle', text: t('stage.warnings.rearTriangle') })
  }
  const hasAnyWarning = warningItems.length > 0

  return (
    <section
      aria-label={t('stage.ariaLabel')}
      className="overflow-hidden rounded-2xl border border-stage-muted/20 bg-stage text-stage-ink shadow-[0_26px_60px_-32px_rgba(17,25,22,0.75)]"
    >
      {/* Topbar */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-stage-muted/15 bg-stage-raised/40 px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-medium tracking-[0.18em] text-stage-muted">
            {t('stage.kicker')}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2 className="truncate text-base font-bold tracking-tight text-stage-ink sm:text-lg">
              {stageTitle}
            </h2>
            {ghostFit ? (
              <span
                data-part="ghost-badge"
                className="inline-flex h-6 items-center rounded-full border border-stage-muted/25 bg-stage-raised px-2.5 font-mono text-[11px] font-medium leading-none text-stage-ink"
              >
                {t('stage.vsBaseline', { name: t('ghost.baseline') })}
              </span>
            ) : null}
          </div>
        </div>

        <dl className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-baseline gap-1.5">
            <dt className="font-mono text-[11px] font-semibold tracking-[0.12em] text-stage-muted">
              {t('stage.hud.stack')}
            </dt>
            <dd className="tabular-nums font-mono text-sm font-semibold text-stage-ink">
              {stackValue}
              <span className="ml-0.5 text-[11px] font-medium text-stage-muted">
                {t('stage.units.mm')}
              </span>
            </dd>
            {stackDelta !== null ? (
              <span
                data-part="stack-delta"
                className="tabular-nums font-mono text-[11px] font-semibold text-accent"
              >
                {t('stage.delta', { value: formatSignedDelta(stackDelta) })}
              </span>
            ) : null}
          </div>
          <span className="hidden h-4 w-px bg-stage-muted/20 sm:block" aria-hidden="true" />
          <div className="flex items-baseline gap-1.5">
            <dt className="font-mono text-[11px] font-semibold tracking-[0.12em] text-stage-muted">
              {t('stage.hud.reach')}
            </dt>
            <dd className="tabular-nums font-mono text-sm font-semibold text-stage-ink">
              {reachValue}
              <span className="ml-0.5 text-[11px] font-medium text-stage-muted">
                {t('stage.units.mm')}
              </span>
            </dd>
            {reachDelta !== null ? (
              <span
                data-part="reach-delta"
                className="tabular-nums font-mono text-[11px] font-semibold text-accent"
              >
                {t('stage.delta', { value: formatSignedDelta(reachDelta) })}
              </span>
            ) : null}
          </div>
        </dl>
      </div>

      {/* Stage sub-bar: live status, layer toggles and derived telemetry */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[#24322c] bg-[#141d19] px-4 py-2 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-stage-muted/25 bg-stage/80 px-2.5 py-1 font-mono text-[11px] font-semibold leading-none tracking-[0.14em] text-accent">
            <span className="relative flex size-1.5" aria-hidden="true">
              <span className="absolute inline-flex size-full rounded-full bg-accent/60 motion-safe:animate-ping" />
              <span className="relative inline-flex size-1.5 rounded-full bg-accent" />
            </span>
            {t('stage.liveBadge')}
          </span>

          <div
            role="group"
            aria-label={t('stage.toolbar.ariaLabel')}
            className="inline-flex flex-wrap items-center gap-1"
          >
            {LAYER_TOGGLES.map(({ key, labelKey, Icon }) => {
              const pressed = layers[key]
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => toggleLayer(key)}
                  className={cn(
                    'inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 font-mono text-[11px] font-semibold leading-none tracking-[0.04em] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
                    pressed
                      ? 'border-[#384d43] bg-[#1e2c26] text-stage-ink'
                      : 'border-transparent bg-transparent text-stage-muted hover:bg-white/5 hover:text-stage-ink',
                  )}
                >
                  <span
                    className={cn(
                      'h-1.5 w-1.5 shrink-0 rounded-full',
                      pressed ? 'bg-accent' : 'bg-[#41534a]',
                    )}
                    aria-hidden="true"
                  />
                  <Icon className="size-3.5" aria-hidden="true" />
                  {t(labelKey)}
                </button>
              )
            })}
          </div>
        </div>

        <dl
          aria-label={t('stage.hud.ariaLabel')}
          className="flex flex-wrap items-center gap-x-4 gap-y-1"
        >
          <div data-part="hud-wheelbase" className="flex items-baseline gap-1.5">
            <dt className="font-mono text-[11px] font-medium leading-none tracking-[0.12em] text-stage-muted">
              {t('stage.hud.wheelbase')}
            </dt>
            <dd className="tabular-nums font-mono text-[11px] font-semibold leading-none text-stage-ink">
              {formatParameter(fit.frame.wheelbase, 1)}
              <span className="ml-0.5 text-[11px] font-medium text-stage-muted">
                {t('stage.units.mm')}
              </span>
            </dd>
          </div>
          <div data-part="hud-front-center" className="flex items-baseline gap-1.5">
            <dt className="font-mono text-[11px] font-medium leading-none tracking-[0.12em] text-stage-muted">
              {t('stage.hud.frontCenter')}
            </dt>
            <dd className="tabular-nums font-mono text-[11px] font-semibold leading-none text-stage-ink">
              {formatParameter(fit.frame.frontCenter, 1)}
              <span className="ml-0.5 text-[11px] font-medium text-stage-muted">
                {t('stage.units.mm')}
              </span>
            </dd>
          </div>
          <div data-part="hud-ett" className="flex items-baseline gap-1.5">
            <dt className="font-mono text-[11px] font-medium leading-none tracking-[0.12em] text-stage-muted">
              {t('stage.hud.ett')}
            </dt>
            <dd className="tabular-nums font-mono text-[11px] font-semibold leading-none text-stage-ink">
              {formatParameter(fit.frame.effectiveTopTube, 1)}
              <span className="ml-0.5 text-[11px] font-medium text-stage-muted">
                {t('stage.units.mm')}
              </span>
            </dd>
          </div>
          <div data-part="hud-trail" className="flex items-baseline gap-1.5">
            <dt className="font-mono text-[11px] font-medium leading-none tracking-[0.12em] text-stage-muted">
              {t('stage.hud.trail')}
            </dt>
            <dd className="tabular-nums font-mono text-[11px] font-semibold leading-none text-stage-ink">
              {formatParameter(fit.frame.trail, 1)}
              <span className="ml-0.5 text-[11px] font-medium text-stage-muted">
                {t('stage.units.mm')}
              </span>
            </dd>
          </div>
          <div data-part="a2c" className="flex items-baseline gap-1.5">
            <dt className="font-mono text-[11px] font-medium leading-none tracking-[0.12em] text-stage-muted">
              {t('stage.hud.a2c')}
            </dt>
            <dd
              className={cn(
                'tabular-nums font-mono text-[11px] font-semibold leading-none',
                clearance.crownOK ? 'text-stage-ink' : 'text-[#ff8d8d]',
              )}
            >
              {formatParameter(fit.frame.impliedA2C, 0.1)}
              <span className="ml-0.5 text-[11px] font-medium text-stage-muted">
                {t('stage.units.mm')}
              </span>
            </dd>
          </div>
          <div data-part="hud-stem-angle" className="flex items-baseline gap-1.5">
            <dt className="font-mono text-[11px] font-medium leading-none tracking-[0.12em] text-stage-muted">
              {t('stage.hud.stemAngle')}
            </dt>
            <dd className="tabular-nums font-mono text-[11px] font-semibold leading-none text-stage-ink">
              {formatParameter(fit.frame.stemPitch, 0.1)}
              <span className="ml-0.5 text-[11px] font-medium text-stage-muted">
                {t('stage.units.deg')}
              </span>
            </dd>
          </div>
        </dl>
      </div>

      {/* Interactive SVG canvas */}
      <div className="relative">
        <svg
          ref={svgRef}
          viewBox="0 0 1160 820"
          aria-labelledby={titleId}
          className="block h-auto w-full touch-none select-none"
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          onLostPointerCapture={finishDrag}
        >
          <title id={titleId}>{t('svg.title')}</title>
          <desc>{t('svg.description')}</desc>
          <StageDefs idPrefix={idPrefix} />
          <BackdropLayer fit={fit} camera={activeCamera} ids={ids} showGrid={layers.showGrid} />
          <WheelsLayer fit={fit} camera={activeCamera} />
          <DrivetrainRearLayer fit={fit} camera={activeCamera} ids={ids} />
          <FrameLayer fit={fit} camera={activeCamera} ids={ids} />
          <DrivetrainFrontLayer fit={fit} camera={activeCamera} ids={ids} />
          <RiderLayer
            fit={fit}
            camera={activeCamera}
            ids={ids}
            showRider={layers.showRider}
          />
          {ghostFit ? (
            <GhostComparisonLayer
              ghostFit={ghostFit}
              camera={activeCamera}
              showRider={layers.showRider}
            />
          ) : null}
          <AnnotationsLayer
            fit={fit}
            camera={activeCamera}
            showAnnotations={layers.showAnnotations}
            showRider={layers.showRider}
          />
          <g data-layer="export-warnings" data-export-only="true" display="none">
            {warningItems.map((warning, index) => {
              const width = Math.max(190, warning.text.length * 14 + 58)
              const x = 1140 - width
              const y = 28 + index * 38
              return (
                <g
                  key={warning.key}
                  data-export-warning={warning.key}
                  transform={`translate(${x} ${y})`}
                >
                  <rect
                    width={width}
                    height={30}
                    rx={15}
                    fill="#2a1416"
                    fillOpacity={0.94}
                    stroke="#ff8d8d"
                    strokeOpacity={0.45}
                    strokeWidth={1}
                  />
                  <circle cx={17} cy={15} r={5} fill="#ff8d8d" />
                  <text
                    x={width - 16}
                    y={19}
                    textAnchor="end"
                    fill="#ffc2c2"
                    fontSize={12}
                    fontWeight={600}
                    fontFamily="inherit"
                    className="scene-annotation tabular-nums"
                  >
                    {warning.text}
                  </text>
                </g>
              )
            })}
          </g>
          <DragHandlesLayer
            fit={fit}
            configuration={configuration}
            camera={activeCamera}
            activeHandle={activeDrag?.handle ?? null}
            showRider={layers.showRider}
            onPointerDown={handlePointerDown}
          />
        </svg>

        {/* Responsive HTML overlay: critical reachability and frame warnings */}
        {hasAnyWarning ? (
          <div
            role="group"
            aria-label={t('stage.warnings.ariaLabel')}
            className="pointer-events-none absolute bottom-3 left-3 z-10 flex max-w-[calc(100%-1.5rem)] flex-col items-start gap-1.5 sm:bottom-4 sm:left-4"
          >
            {warningItems.map((warning) => (
              <span
                key={warning.key}
                data-warning={warning.key}
                className={WARNING_BADGE_CLASS}
              >
                <TriangleAlert className="size-3.5 shrink-0 text-[#ff8d8d]" aria-hidden="true" />
                {warning.text}
              </span>
            ))}
          </div>
        ) : null}

        {/* Responsive HTML overlay: live drag readout */}
        {activeDrag && dragPillText ? (
          <div
            data-drag-pill={activeDrag.handle}
            style={{
              left: `${dragPillLeft}%`,
              top: `${dragPillTop}%`,
              transform: dragPillBelow
                ? 'translate(-50%, 14px)'
                : 'translate(-50%, calc(-100% - 14px))',
            }}
            className="tabular-nums pointer-events-none absolute z-20 whitespace-nowrap rounded-full border border-stage-muted/30 bg-stage-raised/95 px-3 py-1.5 font-mono text-[11px] font-semibold leading-none text-stage-ink shadow-[0_12px_28px_-14px_rgba(0,0,0,0.8)] backdrop-blur-md"
          >
            {dragPillText}
          </div>
        ) : null}
      </div>

      {/* Footer legend + drag hint */}
      <div className="flex flex-col gap-2 border-t border-stage-muted/15 bg-stage-raised/30 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div
          role="group"
          aria-label={t('stage.legend.ariaLabel')}
          className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-[11px] font-medium text-stage-muted"
        >
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[3px] w-4 rounded-full bg-frame-blue" aria-hidden="true" />
            {t('stage.legend.frame')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-[3px] w-4 rounded-full bg-rider-terracotta" aria-hidden="true" />
            {t('stage.legend.rider')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-accent ring-2 ring-stage" aria-hidden="true" />
            {t('stage.legend.handle')}
          </span>
          {ghostFit ? (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-0 w-4 border-t-2 border-dashed border-stage-muted"
                aria-hidden="true"
              />
              {t('ghost.baseline')}
            </span>
          ) : null}
        </div>

        <p className="flex items-center gap-1.5 text-[11px] leading-snug text-stage-muted">
          <Move className="size-3.5 shrink-0" aria-hidden="true" />
          {t('stage.dragHint')}
        </p>
      </div>
    </section>
  )
}
