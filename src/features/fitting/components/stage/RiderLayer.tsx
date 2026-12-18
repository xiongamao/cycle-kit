import { projectPoint } from '@/features/fitting/domain'
import type { Camera, FitSnapshot, Point } from '@/features/fitting/domain'
import { TaperedTube } from './FrameLayer'
import {
  PHYSICAL_DIMS,
  handHighlightPath,
  handSilhouettePath,
  neckEndPoint,
  shoeSilhouettePath,
  shoeSolePath,
  torsoHighlightPath,
  torsoSilhouettePath,
} from './stageGeometry'
import type { StageDefsIds } from './StageDefs'

export interface RiderLayerProps {
  fit: FitSnapshot
  camera: Camera
  ids: StageDefsIds
  showRider: boolean
}

const f = (value: number): string => value.toFixed(1)

export function RiderLayer({ fit, camera, ids, showRider }: RiderLayerProps) {
  if (!showRider) return null

  const frame = fit.frame
  const rider = fit.rider
  const project = (point: Point) => projectPoint(camera, point)
  const ref = (value: number): number => (value * camera.scale) / 0.48

  const hip = project(rider.hip)
  const shoulder = project(rider.shoulder)
  const elbow = project(rider.elbow)
  const hand = project(rider.hand)
  const handTarget = project(rider.handTarget)
  const knee = project(rider.knee)
  const foot = project(rider.foot)
  const footTarget = project(rider.footTarget)
  const head = project(rider.head)

  const attainablePedal = rider.legOK
    ? frame.pedal
    : { x: rider.foot.x - 18, y: rider.foot.y - 26 }
  const neckModel = neckEndPoint(rider.shoulder, rider.head)
  const neck = project(neckModel)
  const headRadius = PHYSICAL_DIMS.headRadiusMm * camera.scale
  const headScale = headRadius / 17

  const riderFill = `url(#${ids.riderGradient})`
  const torsoPath = torsoSilhouettePath(rider.hip, rider.shoulder, camera)
  const torsoHighlight = torsoHighlightPath(rider.hip, rider.shoulder, camera)
  const handPath = handSilhouettePath(rider.hand, rider.elbow, camera)
  const handCrease = handHighlightPath(rider.hand, rider.elbow, camera)
  const shoePath = shoeSilhouettePath(rider.foot, attainablePedal, camera)
  const shoeSole = shoeSolePath(attainablePedal, camera)

  const helmetPath = [
    `M ${f(head.x - 18 * headScale)} ${f(head.y - 2 * headScale)}`,
    `Q ${f(head.x - 15 * headScale)} ${f(head.y - 21 * headScale)} ${f(head.x + 2 * headScale)} ${f(head.y - 23 * headScale)}`,
    `Q ${f(head.x + 17 * headScale)} ${f(head.y - 22 * headScale)} ${f(head.x + 21 * headScale)} ${f(head.y - 8 * headScale)}`,
  ].join(' ')

  return (
    <g data-layer="rider">
      {/* Soft body glow */}
      <g filter={`url(#${ids.softGlow})`} opacity={0.2}>
        <line x1={hip.x} y1={hip.y} x2={shoulder.x} y2={shoulder.y} stroke="#ff8b52" strokeWidth={ref(23)} strokeLinecap="round" />
        <line x1={shoulder.x} y1={shoulder.y} x2={elbow.x} y2={elbow.y} stroke="#ff8b52" strokeWidth={ref(17)} strokeLinecap="round" />
        <line x1={elbow.x} y1={elbow.y} x2={hand.x} y2={hand.y} stroke="#ff8b52" strokeWidth={ref(15)} strokeLinecap="round" />
        <line x1={hip.x} y1={hip.y} x2={knee.x} y2={knee.y} stroke="#ff8b52" strokeWidth={ref(26)} strokeLinecap="round" />
        <line x1={knee.x} y1={knee.y} x2={foot.x} y2={foot.y} stroke="#ff8b52" strokeWidth={ref(21)} strokeLinecap="round" />
        <line x1={shoulder.x} y1={shoulder.y} x2={neck.x} y2={neck.y} stroke="#ff8b52" strokeWidth={ref(12)} strokeLinecap="round" />
        <circle cx={head.x} cy={head.y} r={headRadius * 1.35} fill="#ff8b52" />
      </g>

      {/* Restrained translucent cyclist silhouette */}
      <g opacity={0.62}>
        <TaperedTube
          a={rider.hip}
          b={rider.knee}
          widthA={PHYSICAL_DIMS.thighStartMm}
          widthB={PHYSICAL_DIMS.thighEndMm}
          camera={camera}
          fill={riderFill}
          body
          part="rider-thigh"
        />
        <TaperedTube
          a={rider.knee}
          b={rider.foot}
          widthA={PHYSICAL_DIMS.shinStartMm}
          widthB={PHYSICAL_DIMS.shinEndMm}
          camera={camera}
          fill={riderFill}
          body
          part="rider-shin"
        />

        <path
          className="rider-shoe"
          d={shoePath}
          fill={riderFill}
          stroke="#ffb38c"
          strokeWidth={0.9}
          strokeOpacity={0.72}
        />
        <path
          d={shoeSole}
          fill="none"
          stroke="#ffd0b7"
          strokeWidth={1.3}
          strokeLinecap="round"
          strokeOpacity={0.64}
        />

        <path
          d={torsoPath}
          fill={riderFill}
          stroke="#ffb38c"
          strokeWidth={0.8}
          strokeOpacity={0.58}
        />
        <path
          d={torsoHighlight}
          fill="none"
          stroke="#ffd0b7"
          strokeWidth={1.3}
          strokeLinecap="round"
          strokeOpacity={0.38}
        />

        <TaperedTube
          a={rider.shoulder}
          b={neckModel}
          widthA={PHYSICAL_DIMS.neckStartMm}
          widthB={PHYSICAL_DIMS.neckEndMm}
          camera={camera}
          fill={riderFill}
          body
          part="rider-neck"
        />
        <TaperedTube
          a={rider.shoulder}
          b={rider.elbow}
          widthA={PHYSICAL_DIMS.upperArmStartMm}
          widthB={PHYSICAL_DIMS.upperArmEndMm}
          camera={camera}
          fill={riderFill}
          body
          part="rider-upper-arm"
        />
        <TaperedTube
          a={rider.elbow}
          b={rider.hand}
          widthA={PHYSICAL_DIMS.foreArmStartMm}
          widthB={PHYSICAL_DIMS.foreArmEndMm}
          camera={camera}
          fill={riderFill}
          body
          part="rider-forearm"
        />

        <path
          className="rider-hand"
          d={handPath}
          fill={riderFill}
          stroke="#ffb38c"
          strokeWidth={0.8}
          strokeOpacity={0.7}
        />
        <path
          d={handCrease}
          fill="none"
          stroke="#ffd0b7"
          strokeWidth={1}
          strokeOpacity={0.5}
        />

        <circle
          data-part="rider-head"
          cx={head.x}
          cy={head.y}
          r={headRadius}
          fill={riderFill}
          fillOpacity={0.55}
          stroke="#ffc4a5"
          strokeWidth={1.2}
          strokeOpacity={0.85}
        />
        <path
          d={helmetPath}
          fill="none"
          stroke="#ffd0b7"
          strokeWidth={2.7}
          strokeLinecap="round"
          opacity={0.82}
        />
      </g>

      {/* Disconnected contact indicators: attainable joints vs target contact points */}
      <g
        data-layer="rider-gaps"
        fill="none"
        stroke="#ffd0b7"
        strokeWidth={ref(1.4)}
        strokeLinecap="round"
        strokeDasharray="4 4"
        opacity={0.85}
        pointerEvents="none"
      >
        {!rider.legOK ? (
          <line
            data-part="rider-leg-gap"
            x1={foot.x}
            y1={foot.y}
            x2={footTarget.x}
            y2={footTarget.y}
          />
        ) : null}
        {!rider.armOK ? (
          <line
            data-part="rider-arm-gap"
            x1={hand.x}
            y1={hand.y}
            x2={handTarget.x}
            y2={handTarget.y}
          />
        ) : null}
      </g>

      {/* Joint markers */}
      <g opacity={0.85}>
        <circle cx={hip.x} cy={hip.y} r={ref(4)} fill="#ffd0b7" stroke="#121a17" strokeWidth={ref(1.5)} />
        <circle cx={elbow.x} cy={elbow.y} r={ref(3.5)} fill="#ffd0b7" stroke="#121a17" strokeWidth={ref(1.5)} />
        <circle cx={knee.x} cy={knee.y} r={ref(4)} fill="#ffd0b7" stroke="#121a17" strokeWidth={ref(1.5)} />
      </g>
    </g>
  )
}
