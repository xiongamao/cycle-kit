import { projectPoint } from '@/features/fitting/domain'
import type { Camera, FitSnapshot, Point } from '@/features/fitting/domain'
import { tubeGeometry } from './stageGeometry'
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
  const project = (point: Point) => projectPoint(camera, point)

  const seatTop = project(frame.seatTop)
  const seatPostTop = project(frame.seatPostTop)
  const saddle = project(frame.saddle)
  const headBottom = project(frame.HB)
  const stemBase = project(frame.stemBase)
  const bar = project(frame.bar)
  const hoods = project(frame.hoods)
  const drops = project(frame.drops)
  const frameFill = `url(#${ids.frameGradient})`

  const barTopPath = `M ${f(bar.x)} ${f(bar.y)} L ${f(hoods.x - 12)} ${f(bar.y)} Q ${f(hoods.x)} ${f(bar.y)} ${f(hoods.x)} ${f(hoods.y)}`
  const barDropPath = `M ${f(hoods.x)} ${f(hoods.y)} C ${f(hoods.x + 26)} ${f(hoods.y + 22)} ${f(drops.x + 30)} ${f(drops.y - 24)} ${f(drops.x)} ${f(drops.y)}`
  const barTailPath = `M ${f(drops.x)} ${f(drops.y)} L ${f(drops.x - 26)} ${f(drops.y + 6)}`
  const hoodPath = `M ${f(hoods.x - 3)} ${f(hoods.y - 4)} Q ${f(hoods.x + 5)} ${f(hoods.y - 8)} ${f(hoods.x + 11)} ${f(hoods.y - 1)} L ${f(hoods.x + 17)} ${f(hoods.y + 17)} Q ${f(hoods.x + 17)} ${f(hoods.y + 23)} ${f(hoods.x + 12)} ${f(hoods.y + 24)} L ${f(hoods.x + 7)} ${f(hoods.y + 22)} Q ${f(hoods.x + 10)} ${f(hoods.y + 12)} ${f(hoods.x + 3)} ${f(hoods.y + 6)} Q ${f(hoods.x - 4)} ${f(hoods.y + 3)} ${f(hoods.x - 3)} ${f(hoods.y - 4)} Z`

  const sx = saddle.x
  const sy = saddle.y
  const saddlePath = `M ${f(sx - 44)} ${f(sy - 2)} Q ${f(sx - 46)} ${f(sy + 4)} ${f(sx - 33)} ${f(sy + 5)} L ${f(sx + 7)} ${f(sy + 2)} Q ${f(sx + 17)} ${f(sy + 1)} ${f(sx + 16)} ${f(sy - 2)} Q ${f(sx)} ${f(sy - 7)} ${f(sx - 44)} ${f(sy - 2)} Z`
  const saddleHighlightPath = `M ${f(sx - 39)} ${f(sy - 1)} Q ${f(sx - 9)} ${f(sy - 5)} ${f(sx + 11)} ${f(sy - 2)}`

  return (
    <g data-layer="frame">
      <g filter={`url(#${ids.frameShadow})`}>
        <TaperedTube
          a={frame.B}
          b={frame.rear}
          widthA={12}
          widthB={9}
          camera={camera}
          fill={frameFill}
          part="chainstay"
        />
        <TaperedTube
          a={frame.seatTop}
          b={frame.rear}
          widthA={10}
          widthB={8}
          camera={camera}
          fill={frameFill}
          part="seatstay"
        />
        <TaperedTube
          a={frame.B}
          b={frame.seatTop}
          widthA={16}
          widthB={12}
          camera={camera}
          fill={frameFill}
          part="seat-tube"
        />
        <TaperedTube
          a={frame.B}
          b={frame.HB}
          widthA={15}
          widthB={20}
          camera={camera}
          fill={frameFill}
          part="down-tube"
        />
        <TaperedTube
          a={frame.seatTop}
          b={frame.T}
          widthA={11}
          widthB={13}
          camera={camera}
          fill={frameFill}
          part="top-tube"
        />
        <TaperedTube
          a={frame.T}
          b={frame.HB}
          widthA={19}
          widthB={19}
          camera={camera}
          fill={frameFill}
          part="head-tube"
        />
        <TaperedTube
          a={frame.HB}
          b={frame.front}
          widthA={12}
          widthB={8}
          camera={camera}
          fill={frameFill}
          part="fork"
        />
        <circle cx={headBottom.x} cy={headBottom.y} r={7} fill="#338ced" />
        <TaperedTube
          a={frame.T}
          b={frame.steerTop}
          widthA={8}
          widthB={8}
          camera={camera}
          fill={frameFill}
          part="steerer"
        />
        <TaperedTube
          a={frame.stemBase}
          b={frame.bar}
          widthA={10}
          widthB={9}
          camera={camera}
          fill={frameFill}
          part="stem"
        />
        <circle cx={stemBase.x} cy={stemBase.y} r={4} fill="#8ac2fc" stroke="#121a17" strokeWidth={2} />
      </g>

      {/* Drop bar and brake hoods */}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={barTopPath} stroke="#153d64" strokeWidth={7} />
        <path d={barTopPath} stroke="#78baff" strokeWidth={4} />
        <path d={barDropPath} stroke="#153d64" strokeWidth={7} />
        <path d={barDropPath} stroke="#68aef6" strokeWidth={4.2} />
        <path d={barTailPath} stroke="#68aef6" strokeWidth={4} />
      </g>
      <path d={hoodPath} fill={frameFill} stroke="#c7e3fc" strokeWidth={0.7} />

      {/* Seatpost and sculpted saddle */}
      <line
        x1={seatTop.x}
        y1={seatTop.y}
        x2={seatPostTop.x}
        y2={seatPostTop.y}
        stroke="#9ab0a7"
        strokeWidth={3}
        strokeLinecap="round"
      />
      <line
        x1={seatPostTop.x}
        y1={seatPostTop.y}
        x2={saddle.x}
        y2={saddle.y}
        stroke="#9ab0a7"
        strokeWidth={2.5}
        strokeLinecap="round"
      />
      <path d={saddlePath} fill={`url(#${ids.saddleGradient})`} stroke="#8ba2ab" strokeWidth={0.8} />
      <path
        d={saddleHighlightPath}
        fill="none"
        stroke="#d5e2e7"
        strokeWidth={0.9}
        strokeOpacity={0.62}
        strokeLinecap="round"
      />
    </g>
  )
}
