import { useId, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  calculateFit,
  computeCamera,
  createPresetConfiguration,
  formatParameter,
  neckEndPoint,
  projectPoint,
  projectY,
} from '@/features/fitting/domain'
import type { Point } from '@/features/fitting/domain'
import {
  PHYSICAL_DIMS,
  dropBarPaths,
  saddlePaths,
  wheelSpec,
} from '@/features/fitting/components/stage/stageGeometry'
import type { WheelSpec } from '@/features/fitting/components/stage/stageGeometry'
import { cn } from '@/lib/cn'

const FRAME_BLUE = '#338ced'
const RIDER_TERRACOTTA = '#e76624'
const CONTACT_LIME = '#c9f56a'

interface StrokeProps {
  a: Point
  b: Point
  width: number
  color: string
  opacity?: number
  part?: string
}

function Stroke({ a, b, width, color, opacity = 1, part }: StrokeProps) {
  return (
    <line
      data-part={part}
      x1={a.x}
      y1={a.y}
      x2={b.x}
      y2={b.y}
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
      opacity={opacity}
    />
  )
}

function PreviewWheel({ center, spec }: { center: Point; spec: WheelSpec }) {
  const spokes = Array.from({ length: 12 }, (_, index) => {
    const angle = (index * Math.PI * 2) / 12
    return {
      x: center.x + Math.cos(angle) * spec.rimInnerR,
      y: center.y + Math.sin(angle) * spec.rimInnerR,
    }
  })

  return (
    <g data-part="preview-wheel">
      <circle
        data-part="preview-tire"
        cx={center.x}
        cy={center.y}
        r={spec.tireCenterR}
        fill="none"
        stroke="#050b09"
        strokeWidth={Math.max(1, spec.tireStroke)}
      />
      <circle
        cx={center.x}
        cy={center.y}
        r={spec.rimCenterR}
        fill="none"
        stroke="#93a89f"
        strokeWidth={Math.max(0.8, spec.rimStroke)}
        opacity={0.72}
      />
      <circle
        cx={center.x}
        cy={center.y}
        r={spec.rimInnerR}
        fill="none"
        stroke="#2f423a"
        strokeWidth={1.6}
      />
      {spokes.map((end, index) => (
        <line
          key={index}
          data-part="preview-spoke"
          x1={center.x}
          y1={center.y}
          x2={end.x}
          y2={end.y}
          stroke="#5f756b"
          strokeWidth={0.55}
          opacity={0.55}
        />
      ))}
      <circle
        cx={center.x}
        cy={center.y}
        r={Math.max(1, spec.hubR)}
        fill="#18241f"
        stroke="#8ba198"
        strokeWidth={0.8}
      />
      <circle
        cx={center.x}
        cy={center.y}
        r={Math.max(0.5, spec.axleR)}
        fill="#c8d6cf"
        opacity={0.85}
      />
    </g>
  )
}

function ContactNode({ point }: { point: Point }) {
  return (
    <g>
      <circle cx={point.x} cy={point.y} r={8.5} fill={CONTACT_LIME} opacity={0.16} />
      <circle
        cx={point.x}
        cy={point.y}
        r={4.2}
        fill={CONTACT_LIME}
        stroke="#111916"
        strokeWidth={1.5}
      />
    </g>
  )
}

export interface MiniBikePreviewProps {
  className?: string
}

export function MiniBikePreview({ className }: MiniBikePreviewProps) {
  const { t } = useTranslation('hub')
  const idPrefix = `hub-preview-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const haloId = `${idPrefix}-halo`
  const gridId = `${idPrefix}-grid`

  const { fit, camera, stack, reach } = useMemo(() => {
    const configuration = createPresetConfiguration('madrid-510')
    const snapshot = calculateFit(configuration)
    return {
      fit: snapshot,
      camera: computeCamera(snapshot, null, { width: 560, height: 360 }),
      stack: formatParameter(snapshot.frame.stack, 0.1),
      reach: formatParameter(snapshot.frame.reach, 0.1),
    }
  }, [])

  const frame = fit.frame
  const j = frame.junctions
  const rider = fit.rider

  const project = (point: Point) => projectPoint(camera, point)

  const rear = project(j.rear)
  const front = project(j.front)
  const bb = project(frame.B)
  const chainStayBB = project(j.chainStayBB)
  const chainStayRear = project(j.chainStayRear)
  const seatStaySeat = project(j.seatStaySeat)
  const seatTop = project(j.seatTop)
  const seatPostClamp = project(j.seatPostClamp)
  const saddleRailDatum = project(j.saddleRailDatum)
  const saddle = project(frame.saddle)
  const headTop = project(j.T)
  const headBottom = project(j.HB)
  const topTubeSeat = project(j.topTubeSeat)
  const topTubeHead = project(j.topTubeHead)
  const downTubeBB = project(j.downTubeBB)
  const downTubeHead = project(j.downTubeHead)
  const forkCrown = project(j.forkCrown)
  const steerTop = project(frame.steerTop)
  const bar = project(frame.bar)
  const hoods = project(frame.hoods)
  const pedal = project(frame.pedal)

  const hip = project(rider.hip)
  const shoulder = project(rider.shoulder)
  const elbow = project(rider.elbow)
  const hand = project(rider.hand)
  const knee = project(rider.knee)
  const foot = project(rider.foot)
  const head = project(rider.head)
  const neck = project(neckEndPoint(rider.shoulder, rider.head))

  const groundY = projectY(camera, frame.groundY)
  const spec = wheelSpec(frame.R, camera)
  const wheelRadius = spec.outerR
  const chainringRadius = PHYSICAL_DIMS.chainringRadiusMm * camera.scale
  const innerChainringRadius = PHYSICAL_DIMS.innerChainringRadiusMm * camera.scale
  const dropBar = dropBarPaths(frame.bar, frame.hoods, frame.drops, camera)
  const saddleProfile = saddlePaths(frame.saddle, camera)
  const headRadius = PHYSICAL_DIMS.headRadiusMm * camera.scale

  return (
    <div
      aria-hidden="true"
      className={cn(
        'relative aspect-[560/360] w-full overflow-hidden rounded-2xl border border-stage-muted/20 bg-stage',
        className,
      )}
    >
      <svg viewBox="0 0 560 360" className="absolute inset-0 block h-full w-full" focusable="false">
        <defs>
          <radialGradient id={haloId} cx="54%" cy="40%" r="68%">
            <stop offset="0" stopColor="#284136" stopOpacity="0.62" />
            <stop offset="1" stopColor="#111916" stopOpacity="0" />
          </radialGradient>
          <pattern id={gridId} width="36" height="36" patternUnits="userSpaceOnUse">
            <path d="M 36 0 L 0 0 0 36" fill="none" stroke="#24352e" strokeWidth="0.7" />
          </pattern>
        </defs>

        <rect width="560" height="360" fill="#111916" />
        <rect width="560" height="360" fill={`url(#${haloId})`} />
        <rect width="560" height="360" fill={`url(#${gridId})`} opacity="0.72" />

        {/* Ground plane and soft contact shadows */}
        <line x1={0} y1={groundY} x2={560} y2={groundY} stroke="#50675e" strokeWidth={1} opacity={0.62} />
        <ellipse
          cx={rear.x}
          cy={groundY + 2}
          rx={wheelRadius * 0.8}
          ry={5}
          fill="#050b09"
          opacity={0.55}
        />
        <ellipse
          cx={front.x}
          cy={groundY + 2}
          rx={wheelRadius * 0.8}
          ry={5}
          fill="#050b09"
          opacity={0.55}
        />

        <PreviewWheel center={rear} spec={spec} />
        <PreviewWheel center={front} spec={spec} />

        {/* Chainring */}
        <circle
          cx={bb.x}
          cy={bb.y}
          r={chainringRadius}
          fill="none"
          stroke={FRAME_BLUE}
          strokeWidth={1.6}
          opacity={0.5}
        />
        <circle
          cx={bb.x}
          cy={bb.y}
          r={innerChainringRadius}
          fill="none"
          stroke={FRAME_BLUE}
          strokeWidth={1.2}
          opacity={0.35}
          strokeDasharray="2 3"
        />

        {/* Frame, fork, cockpit and crank in cobalt blue */}
        <g>
          <Stroke a={chainStayBB} b={chainStayRear} width={3} color={FRAME_BLUE} part="preview-chainstay" />
          <Stroke a={seatStaySeat} b={rear} width={2.6} color={FRAME_BLUE} part="preview-seatstay" />
          <Stroke a={chainStayBB} b={seatTop} width={3.4} color={FRAME_BLUE} part="preview-seat-tube" />
          <Stroke a={downTubeBB} b={downTubeHead} width={3.6} color={FRAME_BLUE} part="preview-down-tube" />
          <Stroke a={topTubeSeat} b={topTubeHead} width={3.2} color={FRAME_BLUE} part="preview-top-tube" />
          <Stroke a={headTop} b={headBottom} width={3.8} color={FRAME_BLUE} part="preview-head-tube" />
          <Stroke a={forkCrown} b={front} width={3} color={FRAME_BLUE} part="preview-fork" />
          <Stroke a={headTop} b={steerTop} width={2.4} color={FRAME_BLUE} part="preview-steerer" />
          <Stroke a={steerTop} b={bar} width={3} color={FRAME_BLUE} part="preview-stem" />
          <Stroke a={bb} b={pedal} width={3} color={FRAME_BLUE} part="preview-crank" />
          <circle data-part="preview-crown" cx={forkCrown.x} cy={forkCrown.y} r={3.6} fill={FRAME_BLUE} />
        </g>

        {/* Drop bar and hoods */}
        <g fill="none" stroke={FRAME_BLUE} strokeLinecap="round" strokeLinejoin="round">
          <path
            data-part="preview-drop-bar"
            d={dropBar.combinedPath}
            strokeWidth={2.8}
          />
        </g>

        {/* Seatpost and saddle */}
        <g>
          <Stroke a={seatTop} b={seatPostClamp} width={2} color="#93a89f" opacity={0.85} />
          <Stroke a={seatPostClamp} b={saddleRailDatum} width={2} color="#93a89f" opacity={0.85} />
          <line
            x1={saddleProfile.railStart.x}
            y1={saddleProfile.railStart.y}
            x2={saddleProfile.railEnd.x}
            y2={saddleProfile.railEnd.y}
            stroke="#cbd3cc"
            strokeWidth={3}
            strokeLinecap="round"
          />
          <path
            data-part="preview-saddle"
            d={saddleProfile.outlinePath}
            fill="none"
            stroke="#cbd3cc"
            strokeWidth={1.6}
          />
        </g>

        {/* Translucent terracotta rider silhouette */}
        <g opacity={0.14} stroke={RIDER_TERRACOTTA} strokeLinecap="round" fill="none">
          <line x1={hip.x} y1={hip.y} x2={shoulder.x} y2={shoulder.y} strokeWidth={15} />
          <line x1={hip.x} y1={hip.y} x2={knee.x} y2={knee.y} strokeWidth={14} />
          <line x1={knee.x} y1={knee.y} x2={foot.x} y2={foot.y} strokeWidth={12} />
          <line x1={shoulder.x} y1={shoulder.y} x2={elbow.x} y2={elbow.y} strokeWidth={10} />
          <line x1={elbow.x} y1={elbow.y} x2={hand.x} y2={hand.y} strokeWidth={9} />
        </g>
        <g>
          <Stroke a={hip} b={shoulder} width={7} color={RIDER_TERRACOTTA} opacity={0.62} />
          <Stroke a={shoulder} b={elbow} width={4.5} color={RIDER_TERRACOTTA} opacity={0.62} />
          <Stroke a={elbow} b={hand} width={3.8} color={RIDER_TERRACOTTA} opacity={0.62} />
          <Stroke a={hip} b={knee} width={6.5} color={RIDER_TERRACOTTA} opacity={0.62} />
          <Stroke a={knee} b={foot} width={5.2} color={RIDER_TERRACOTTA} opacity={0.62} />
          <Stroke
            a={shoulder}
            b={neck}
            width={4.2}
            color={RIDER_TERRACOTTA}
            opacity={0.62}
            part="preview-rider-neck"
          />
          <circle
            cx={head.x}
            cy={head.y}
            r={headRadius * 1.4}
            fill={RIDER_TERRACOTTA}
            opacity={0.14}
          />
          <circle
            data-part="preview-rider-head"
            cx={head.x}
            cy={head.y}
            r={headRadius}
            fill={RIDER_TERRACOTTA}
            fillOpacity={0.4}
            stroke={RIDER_TERRACOTTA}
            strokeOpacity={0.8}
            strokeWidth={1.3}
          />
        </g>

        {/* Acid-lime contact nodes */}
        <ContactNode point={saddle} />
        <ContactNode point={hoods} />
        <ContactNode point={pedal} />
      </svg>

      <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-stage-muted/20 bg-stage-raised/85 px-2.5 py-1 font-mono text-[11px] font-semibold leading-none tracking-[0.14em] text-stage-ink">
        <span className="relative flex size-1.5">
          <span className="absolute inline-flex size-full rounded-full bg-accent/60 motion-safe:animate-ping" />
          <span className="relative inline-flex size-1.5 rounded-full bg-accent" />
        </span>
        {t('preview.liveModel')}
      </span>
      <span className="tabular-nums absolute bottom-3 right-3 inline-flex items-center rounded-full border border-stage-muted/20 bg-stage-raised/85 px-2.5 py-1 font-mono text-[11px] font-semibold leading-none tracking-[0.04em] text-stage-ink">
        {t('preview.readout', { stack, reach })}
      </span>
    </div>
  )
}
