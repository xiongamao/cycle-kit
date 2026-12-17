import { projectPoint } from '@/features/fitting/domain'
import type { Camera, FitSnapshot } from '@/features/fitting/domain'
import { tubeGeometry } from './stageGeometry'
import type { StageDefsIds } from './StageDefs'

export interface DrivetrainLayerProps {
  fit: FitSnapshot
  camera: Camera
  ids: StageDefsIds
}

export function DrivetrainLayer({ fit, camera, ids }: DrivetrainLayerProps) {
  const frame = fit.frame
  const rear = projectPoint(camera, frame.rear)
  const bb = projectPoint(camera, frame.B)
  const pedal = projectPoint(camera, frame.pedal)

  const chainUpperStart = projectPoint(camera, { x: frame.rear.x, y: frame.rear.y + 22 })
  const chainUpperEnd = projectPoint(camera, { x: 0, y: 42 })
  const chainLowerStart = projectPoint(camera, { x: frame.rear.x, y: frame.rear.y - 22 })
  const chainLowerEnd = projectPoint(camera, { x: 0, y: -42 })

  const chainringRadius = 47 * camera.scale
  const boltRadius = 18 * camera.scale
  const bolts = Array.from({ length: 5 }, (_, index) => {
    const angle = (index * Math.PI * 2) / 5 - Math.PI / 2
    return {
      x: bb.x + Math.cos(angle) * boltRadius,
      y: bb.y + Math.sin(angle) * boltRadius,
    }
  })

  const crank = tubeGeometry(frame.B, frame.pedal, 8, 6, camera)
  const frameFill = `url(#${ids.frameGradient})`

  return (
    <g data-layer="drivetrain">
      {/* Chain and cassette */}
      <line
        x1={chainUpperStart.x}
        y1={chainUpperStart.y}
        x2={chainUpperEnd.x}
        y2={chainUpperEnd.y}
        stroke="#7c8e85"
        strokeWidth={1.3}
        opacity={0.62}
      />
      <line
        x1={chainLowerStart.x}
        y1={chainLowerStart.y}
        x2={chainLowerEnd.x}
        y2={chainLowerEnd.y}
        stroke="#7c8e85"
        strokeWidth={1.3}
        opacity={0.62}
      />
      <circle cx={rear.x} cy={rear.y} r={8} fill="#17231f" stroke="#8ba198" strokeWidth={1} />

      {/* Five-bolt chainring */}
      <circle
        cx={bb.x}
        cy={bb.y}
        r={chainringRadius}
        fill="#121a17"
        stroke="#153d64"
        strokeWidth={4}
      />
      <circle
        cx={bb.x}
        cy={bb.y}
        r={chainringRadius}
        fill="none"
        stroke="#8ac2fc"
        strokeWidth={1.4}
      />
      <circle
        cx={bb.x}
        cy={bb.y}
        r={42 * camera.scale}
        fill="none"
        stroke="#338ced"
        strokeWidth={2.5}
        strokeDasharray="2 2.5"
      />
      <circle
        cx={bb.x}
        cy={bb.y}
        r={29 * camera.scale}
        fill="none"
        stroke="#338ced"
        strokeWidth={3.5}
      />
      {bolts.map((bolt, index) => (
        <circle key={index} cx={bolt.x} cy={bolt.y} r={1.4} fill="#c4e2ff" />
      ))}

      {/* Tapered crank arm */}
      <polygon
        points={crank.points}
        fill={frameFill}
        stroke="#153d64"
        strokeWidth={0.7}
        strokeLinejoin="round"
      />
      <circle cx={crank.start.x} cy={crank.start.y} r={crank.startRadius} fill={frameFill} />
      <circle cx={crank.end.x} cy={crank.end.y} r={crank.endRadius} fill={frameFill} />
      <line
        x1={crank.highlight.x1}
        y1={crank.highlight.y1}
        x2={crank.highlight.x2}
        y2={crank.highlight.y2}
        stroke="#d5ebff"
        strokeWidth={0.9}
        strokeOpacity={0.34}
        strokeLinecap="round"
      />

      {/* Pedal body */}
      <rect
        x={pedal.x - 10}
        y={pedal.y - 3.5}
        width={20}
        height={7}
        rx={2}
        fill="#24372f"
        stroke="#b7c8c0"
        strokeWidth={0.8}
      />
      <line
        x1={pedal.x - 7}
        y1={pedal.y - 1}
        x2={pedal.x + 7}
        y2={pedal.y - 1}
        stroke="#71877e"
        strokeWidth={1}
      />
    </g>
  )
}
