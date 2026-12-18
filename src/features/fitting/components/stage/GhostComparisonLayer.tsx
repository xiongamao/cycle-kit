import { projectPoint } from '@/features/fitting/domain'
import type { Camera, FitSnapshot, Point } from '@/features/fitting/domain'
import {
  PHYSICAL_DIMS,
  dropBarPaths,
  neckEndPoint,
  saddlePaths,
  shoeSilhouettePath,
  wheelSpec,
} from './stageGeometry'

export interface GhostComparisonLayerProps {
  ghostFit: FitSnapshot
  camera: Camera
  showRider: boolean
}

/** Translucent dashed silhouette of the pinned baseline for visual diffing. */
export function GhostComparisonLayer({
  ghostFit,
  camera,
  showRider,
}: GhostComparisonLayerProps) {
  const frame = ghostFit.frame
  const j = frame.junctions
  const rider = ghostFit.rider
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
  const wheelRadius = wheelSpec(frame.R, camera).outerR
  const dropBar = dropBarPaths(frame.bar, frame.hoods, frame.drops, camera)
  const saddleProfile = saddlePaths(frame.saddle, camera)
  const headRadius = PHYSICAL_DIMS.headRadiusMm * camera.scale

  const hip = project(rider.hip)
  const shoulder = project(rider.shoulder)
  const elbow = project(rider.elbow)
  const hand = project(rider.hand)
  const handTarget = project(rider.handTarget)
  const knee = project(rider.knee)
  const foot = project(rider.foot)
  const footTarget = project(rider.footTarget)
  const head = project(rider.head)
  const neck = project(neckEndPoint(rider.shoulder, rider.head))
  const attainablePedal = rider.legOK
    ? frame.pedal
    : { x: rider.foot.x - 18, y: rider.foot.y - 26 }
  const ghostShoePath = shoeSilhouettePath(rider.foot, attainablePedal, camera)

  return (
    <g
      data-layer="ghost"
      opacity={0.58}
      fill="none"
      stroke="#d3e0da"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeDasharray="8 7"
      pointerEvents="none"
    >
      <circle data-part="ghost-wheel" cx={rear.x} cy={rear.y} r={wheelRadius} />
      <circle data-part="ghost-wheel" cx={front.x} cy={front.y} r={wheelRadius} />

      <line data-part="ghost-chainstay" x1={chainStayBB.x} y1={chainStayBB.y} x2={chainStayRear.x} y2={chainStayRear.y} />
      <line data-part="ghost-seatstay" x1={seatStaySeat.x} y1={seatStaySeat.y} x2={rear.x} y2={rear.y} />
      <line data-part="ghost-seat-tube" x1={chainStayBB.x} y1={chainStayBB.y} x2={seatTop.x} y2={seatTop.y} />
      <line data-part="ghost-top-tube" x1={topTubeSeat.x} y1={topTubeSeat.y} x2={topTubeHead.x} y2={topTubeHead.y} />
      <line data-part="ghost-down-tube" x1={downTubeBB.x} y1={downTubeBB.y} x2={downTubeHead.x} y2={downTubeHead.y} />
      <line data-part="ghost-head-tube" x1={headTop.x} y1={headTop.y} x2={headBottom.x} y2={headBottom.y} />
      <line data-part="ghost-fork" x1={forkCrown.x} y1={forkCrown.y} x2={front.x} y2={front.y} />

      <line x1={headTop.x} y1={headTop.y} x2={steerTop.x} y2={steerTop.y} />
      <line x1={steerTop.x} y1={steerTop.y} x2={bar.x} y2={bar.y} />
      <path data-part="ghost-drop-bar" d={dropBar.combinedPath} />

      <line x1={seatTop.x} y1={seatTop.y} x2={seatPostClamp.x} y2={seatPostClamp.y} />
      <line x1={seatPostClamp.x} y1={seatPostClamp.y} x2={saddleRailDatum.x} y2={saddleRailDatum.y} />
      <line
        data-part="ghost-saddle-rail"
        x1={saddleProfile.railStart.x}
        y1={saddleProfile.railStart.y}
        x2={saddleProfile.railEnd.x}
        y2={saddleProfile.railEnd.y}
        strokeDasharray="none"
        strokeWidth={2.2}
      />
      <path
        data-part="ghost-saddle"
        d={saddleProfile.outlinePath}
        strokeDasharray="none"
        strokeWidth={2.2}
      />

      <circle cx={saddle.x} cy={saddle.y} r={5} strokeDasharray="2 3" />
      <circle cx={hoods.x} cy={hoods.y} r={5} strokeDasharray="2 3" />

      {/* Baseline crank and pedal */}
      <g data-part="ghost-crank">
        <line data-part="ghost-crank-arm" x1={bb.x} y1={bb.y} x2={pedal.x} y2={pedal.y} />
        <circle data-part="ghost-pedal" cx={pedal.x} cy={pedal.y} r={PHYSICAL_DIMS.pedalHalfHeightMm * camera.scale} strokeDasharray="3 3" />
      </g>

      {/* Baseline rider posture */}
      {showRider ? (
        <g data-part="ghost-rider">
          <line data-part="ghost-rider-torso" x1={hip.x} y1={hip.y} x2={shoulder.x} y2={shoulder.y} strokeWidth={2.6} />
          <line data-part="ghost-rider-upper-arm" x1={shoulder.x} y1={shoulder.y} x2={elbow.x} y2={elbow.y} />
          <line data-part="ghost-rider-forearm" x1={elbow.x} y1={elbow.y} x2={hand.x} y2={hand.y} />
          <line data-part="ghost-rider-thigh" x1={hip.x} y1={hip.y} x2={knee.x} y2={knee.y} />
          <line data-part="ghost-rider-shin" x1={knee.x} y1={knee.y} x2={foot.x} y2={foot.y} />
          <path data-part="ghost-shoe" d={ghostShoePath} strokeDasharray="4 4" />
          <line data-part="ghost-rider-neck" x1={shoulder.x} y1={shoulder.y} x2={neck.x} y2={neck.y} />
          <circle data-part="ghost-rider-head" cx={head.x} cy={head.y} r={headRadius} strokeDasharray="5 5" />
          {!rider.legOK ? (
            <line
              data-part="ghost-leg-gap"
              x1={foot.x}
              y1={foot.y}
              x2={footTarget.x}
              y2={footTarget.y}
              strokeDasharray="3 4"
            />
          ) : null}
          {!rider.armOK ? (
            <line
              data-part="ghost-arm-gap"
              x1={hand.x}
              y1={hand.y}
              x2={handTarget.x}
              y2={handTarget.y}
              strokeDasharray="3 4"
            />
          ) : null}
        </g>
      ) : null}
    </g>
  )
}
