import { projectPoint } from '@/features/fitting/domain'
import type { Camera, FitSnapshot, Point } from '@/features/fitting/domain'
import { PHYSICAL_DIMS, dropBarPaths, saddlePaths, tubeGeometry } from './stageGeometry'
import type { ModelPoint } from './stageGeometry'
import type { StageDefsIds } from './StageDefs'

export interface TaperedTubeProps {
  /** Model-space start point (millimetres); projected once by `tubeGeometry`. */
  a: ModelPoint
  /** Model-space end point (millimetres); projected once by `tubeGeometry`. */
  b: ModelPoint
  widthA: number
  widthB: number
  camera: Camera
  fill: string
  body?: boolean
  /** Optional stable hook used by tests and tooling to address the tube. */
  part?: string
}

/** Reusable tapered SVG tube with rounded caps and a thin highlight edge. */
export function TaperedTube({
  a,
  b,
  widthA,
  widthB,
  camera,
  fill,
  body = false,
  part,
}: TaperedTubeProps) {
  const geometry = tubeGeometry(a, b, widthA, widthB, camera)

  return (
    <g data-part={part}>
      <polygon
        points={geometry.points}
        fill={fill}
        stroke={body ? '#ffb38c' : '#153d64'}
        strokeWidth={body ? 0.8 : 0.7}
        strokeOpacity={body ? 0.58 : 1}
        strokeLinejoin="round"
      />
      <circle cx={geometry.start.x} cy={geometry.start.y} r={geometry.startRadius} fill={fill} />
      <circle cx={geometry.end.x} cy={geometry.end.y} r={geometry.endRadius} fill={fill} />
      <line
        x1={geometry.highlight.x1}
        y1={geometry.highlight.y1}
        x2={geometry.highlight.x2}
        y2={geometry.highlight.y2}
        stroke={body ? '#ffd0b7' : '#d5ebff'}
        strokeWidth={body ? 1 : 0.9}
        strokeOpacity={body ? 0.22 : 0.34}
        strokeLinecap="round"
      />
    </g>
  )
}

export interface FrameLayerProps {
  fit: FitSnapshot
  camera: Camera
  ids: StageDefsIds
}

const f = (value: number): string => value.toFixed(1)

export function FrameLayer({ fit, camera, ids }: FrameLayerProps) {
  const frame = fit.frame
  const j = frame.junctions
  const project = (point: Point) => projectPoint(camera, point)

  const seatTop = project(j.seatTop)
  const seatPostClamp = project(j.seatPostClamp)
  const saddleRailDatum = project(j.saddleRailDatum)
  const forkCrown = project(j.forkCrown)
  const stemBase = project(frame.stemBase)
  const hoods = project(frame.hoods)
  const frameFill = `url(#${ids.frameGradient})`
  const dropBar = dropBarPaths(frame.bar, frame.hoods, frame.drops, camera)
  const saddleProfile = saddlePaths(frame.saddle, camera)
  const barStroke = PHYSICAL_DIMS.dropBarWidth * camera.scale
  const roadBarHighlight = barStroke * 0.58
  const barTailStroke = barStroke * 0.55
  const seatpostStroke = PHYSICAL_DIMS.seatpostWidth * camera.scale
  const saddleRailStroke = Math.max(0.5, 3 * camera.scale)
  const steererLength = Math.hypot(
    frame.steerTop.x - j.T.x,
    frame.steerTop.y - j.T.y,
  )
  const spacerTicks: { a: Point; b: Point }[] = []
  let stemClamp: { a: Point; b: Point } | null = null
  if (steererLength >= 1e-6) {
    const steerAxis = {
      x: (frame.steerTop.x - j.T.x) / steererLength,
      y: (frame.steerTop.y - j.T.y) / steererLength,
    }
    const steerNormal = { x: -steerAxis.y, y: steerAxis.x }
    const tickHalfWidth = PHYSICAL_DIMS.steererStartMm * 0.42
    for (let distance = 5; distance < steererLength - 1e-6; distance += 5) {
      const center = {
        x: j.T.x + steerAxis.x * distance,
        y: j.T.y + steerAxis.y * distance,
      }
      spacerTicks.push({
        a: project({
          x: center.x - steerNormal.x * tickHalfWidth,
          y: center.y - steerNormal.y * tickHalfWidth,
        }),
        b: project({
          x: center.x + steerNormal.x * tickHalfWidth,
          y: center.y + steerNormal.y * tickHalfWidth,
        }),
      })
    }
    const clampHalfWidth = PHYSICAL_DIMS.steererEndMm * 0.7
    stemClamp = {
      a: project({
        x: frame.stemBase.x - steerNormal.x * clampHalfWidth,
        y: frame.stemBase.y - steerNormal.y * clampHalfWidth,
      }),
      b: project({
        x: frame.stemBase.x + steerNormal.x * clampHalfWidth,
        y: frame.stemBase.y + steerNormal.y * clampHalfWidth,
      }),
    }
  }
  const hoodScale = (value: number): number => (value * camera.scale) / 0.48
  const hx = hoods.x
  const hy = hoods.y
  const hoodPath = `M ${f(hx - hoodScale(3))} ${f(hy - hoodScale(4))} Q ${f(hx + hoodScale(5))} ${f(hy - hoodScale(8))} ${f(hx + hoodScale(11))} ${f(hy - hoodScale(1))} L ${f(hx + hoodScale(17))} ${f(hy + hoodScale(17))} Q ${f(hx + hoodScale(17))} ${f(hy + hoodScale(23))} ${f(hx + hoodScale(12))} ${f(hy + hoodScale(24))} L ${f(hx + hoodScale(7))} ${f(hy + hoodScale(22))} Q ${f(hx + hoodScale(10))} ${f(hy + hoodScale(12))} ${f(hx + hoodScale(3))} ${f(hy + hoodScale(6))} Q ${f(hx - hoodScale(4))} ${f(hy + hoodScale(3))} ${f(hx - hoodScale(3))} ${f(hy - hoodScale(4))} Z`

  return (
    <g data-layer="frame">
      <g filter={`url(#${ids.frameShadow})`}>
        <TaperedTube
          a={j.chainStayBB}
          b={j.chainStayRear}
          widthA={PHYSICAL_DIMS.chainstayStartMm}
          widthB={PHYSICAL_DIMS.chainstayEndMm}
          camera={camera}
          fill={frameFill}
          part="chainstay"
        />
        <TaperedTube
          a={j.seatStaySeat}
          b={j.rear}
          widthA={PHYSICAL_DIMS.seatstayStartMm}
          widthB={PHYSICAL_DIMS.seatstayEndMm}
          camera={camera}
          fill={frameFill}
          part="seatstay"
        />
        <TaperedTube
          a={j.chainStayBB}
          b={j.seatTop}
          widthA={PHYSICAL_DIMS.seatTubeStartMm}
          widthB={PHYSICAL_DIMS.seatTubeEndMm}
          camera={camera}
          fill={frameFill}
          part="seat-tube"
        />
        <TaperedTube
          a={j.downTubeBB}
          b={j.downTubeHead}
          widthA={PHYSICAL_DIMS.downTubeStartMm}
          widthB={PHYSICAL_DIMS.downTubeEndMm}
          camera={camera}
          fill={frameFill}
          part="down-tube"
        />
        <TaperedTube
          a={j.topTubeSeat}
          b={j.topTubeHead}
          widthA={PHYSICAL_DIMS.topTubeStartMm}
          widthB={PHYSICAL_DIMS.topTubeEndMm}
          camera={camera}
          fill={frameFill}
          part="top-tube"
        />
        <TaperedTube
          a={j.T}
          b={j.HB}
          widthA={PHYSICAL_DIMS.headTubeStartMm}
          widthB={PHYSICAL_DIMS.headTubeEndMm}
          camera={camera}
          fill={frameFill}
          part="head-tube"
        />
        <TaperedTube
          a={j.forkCrown}
          b={j.front}
          widthA={PHYSICAL_DIMS.forkBladeStartMm}
          widthB={PHYSICAL_DIMS.forkBladeEndMm}
          camera={camera}
          fill={frameFill}
          part="fork"
        />
        <circle
          data-part="crown"
          cx={forkCrown.x}
          cy={forkCrown.y}
          r={PHYSICAL_DIMS.crownRadius * camera.scale}
          fill="#338ced"
        />
        {steererLength >= 1e-6 ? (
          <>
            <TaperedTube
              a={j.T}
              b={frame.steerTop}
              widthA={PHYSICAL_DIMS.steererStartMm}
              widthB={PHYSICAL_DIMS.steererEndMm}
              camera={camera}
              fill={frameFill}
              part="steerer"
            />
            <g data-part="spacer-stack-details" pointerEvents="none">
              {spacerTicks.map((tick, index) => (
                <line
                  key={index}
                  data-part="spacer-tick"
                  x1={tick.a.x}
                  y1={tick.a.y}
                  x2={tick.b.x}
                  y2={tick.b.y}
                  stroke="#b8d9ff"
                  strokeOpacity={0.38}
                  strokeWidth={Math.max(0.55, 0.85 * camera.scale)}
                  strokeLinecap="round"
                />
              ))}
              {stemClamp ? (
                <line
                  data-part="stem-clamp"
                  x1={stemClamp.a.x}
                  y1={stemClamp.a.y}
                  x2={stemClamp.b.x}
                  y2={stemClamp.b.y}
                  stroke="#8ac2fc"
                  strokeOpacity={0.88}
                  strokeWidth={Math.max(1.2, 4.2 * camera.scale)}
                  strokeLinecap="round"
                />
              ) : null}
            </g>
          </>
        ) : null}
        <TaperedTube
          a={frame.stemBase}
          b={frame.bar}
          widthA={PHYSICAL_DIMS.stemStartMm}
          widthB={PHYSICAL_DIMS.stemEndMm}
          camera={camera}
          fill={frameFill}
          part="stem"
        />
        <circle
          cx={stemBase.x}
          cy={stemBase.y}
          r={8 * camera.scale}
          fill="#8ac2fc"
          stroke="#121a17"
          strokeWidth={2}
        />
      </g>

      {/* Drop bar and brake hoods */}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path data-part="drop-bar-top" d={dropBar.topPath} stroke="#153d64" strokeWidth={barStroke} />
        <path d={dropBar.topPath} stroke="#78baff" strokeWidth={roadBarHighlight} />
        <path data-part="drop-bar-drop" d={dropBar.dropPath} stroke="#153d64" strokeWidth={barStroke} />
        <path d={dropBar.dropPath} stroke="#68aef6" strokeWidth={roadBarHighlight} />
        <path data-part="drop-bar-tail" d={dropBar.tailPath} stroke="#68aef6" strokeWidth={barTailStroke} />
      </g>
      <path d={hoodPath} fill={frameFill} stroke="#c7e3fc" strokeWidth={0.7} />

      {/* Seatpost and sculpted saddle */}
      <line
        x1={seatTop.x}
        y1={seatTop.y}
        x2={seatPostClamp.x}
        y2={seatPostClamp.y}
        stroke="#9ab0a7"
        strokeWidth={seatpostStroke}
        strokeLinecap="round"
      />
      <line
        x1={seatPostClamp.x}
        y1={seatPostClamp.y}
        x2={saddleRailDatum.x}
        y2={saddleRailDatum.y}
        stroke="#9ab0a7"
        strokeWidth={seatpostStroke}
        strokeLinecap="round"
      />
      <line
        data-part="saddle-rail"
        x1={saddleProfile.railStart.x}
        y1={saddleProfile.railStart.y}
        x2={saddleProfile.railEnd.x}
        y2={saddleProfile.railEnd.y}
        stroke="#8ba2ab"
        strokeWidth={saddleRailStroke}
        strokeLinecap="round"
        opacity={0.8}
      />
      <path
        data-part="saddle"
        d={saddleProfile.outlinePath}
        fill={`url(#${ids.saddleGradient})`}
        stroke="#8ba2ab"
        strokeWidth={0.8}
      />
      <path
        data-part="saddle-highlight"
        d={saddleProfile.highlightPath}
        fill="none"
        stroke="#d5e2e7"
        strokeWidth={0.9}
        strokeOpacity={0.62}
        strokeLinecap="round"
      />
    </g>
  )
}
