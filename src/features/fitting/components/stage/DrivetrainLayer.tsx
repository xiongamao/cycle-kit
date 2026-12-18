import { projectPoint } from '@/features/fitting/domain'
import type { Camera, FitSnapshot } from '@/features/fitting/domain'
import { PHYSICAL_DIMS, externalChainTangents, tubeGeometry } from './stageGeometry'
import type { StageDefsIds } from './StageDefs'

export interface DrivetrainLayerProps {
  fit: FitSnapshot
  camera: Camera
  ids: StageDefsIds
}

/** Chain spans and rear cassette, painted behind the frame. */
export function DrivetrainRearLayer({ fit, camera }: DrivetrainLayerProps) {
  const frame = fit.frame
  const rear = projectPoint(camera, frame.rear)
  const tangents = externalChainTangents(
    frame.rear,
    PHYSICAL_DIMS.cassetteRadiusMm,
    frame.B,
    PHYSICAL_DIMS.chainringRadiusMm,
  )
  const upperStart = projectPoint(camera, tangents.upper.a)
  const upperEnd = projectPoint(camera, tangents.upper.b)
  const lowerStart = projectPoint(camera, tangents.lower.a)
  const lowerEnd = projectPoint(camera, tangents.lower.b)
  const cassetteRadius = PHYSICAL_DIMS.cassetteRadiusMm * camera.scale

  return (
    <g data-layer="drivetrain" data-drivetrain="rear">
      <line
        data-part="chain-upper"
        x1={upperStart.x}
        y1={upperStart.y}
        x2={upperEnd.x}
        y2={upperEnd.y}
        stroke="#7c8e85"
        strokeWidth={1.3}
        opacity={0.62}
      />
      <line
        data-part="chain-lower"
        x1={lowerStart.x}
        y1={lowerStart.y}
        x2={lowerEnd.x}
        y2={lowerEnd.y}
        stroke="#7c8e85"
        strokeWidth={1.3}
        opacity={0.62}
      />
      <circle
        data-part="cassette"
        cx={rear.x}
        cy={rear.y}
        r={cassetteRadius}
        fill="#17231f"
        stroke="#8ba198"
        strokeWidth={1}
      />
      <circle
        cx={rear.x}
        cy={rear.y}
        r={Math.max(0.5, cassetteRadius * 0.58)}
        fill="none"
        stroke="#8ba198"
        strokeWidth={0.7}
        opacity={0.55}
      />
    </g>
  )
}

/** Chainring, crank arm and pedal, painted in front of the frame and behind the rider. */
export function DrivetrainFrontLayer({ fit, camera, ids }: DrivetrainLayerProps) {
  const frame = fit.frame
  const bb = projectPoint(camera, frame.B)
  const pedal = projectPoint(camera, frame.pedal)
  const crankAngle = Math.atan2(frame.pedal.y - frame.B.y, frame.pedal.x - frame.B.x)
  const chainringRadius = PHYSICAL_DIMS.chainringRadiusMm * camera.scale
  const innerRingRadius = PHYSICAL_DIMS.innerChainringRadiusMm * camera.scale
  const boltRadius = PHYSICAL_DIMS.chainringBoltRadiusMm * camera.scale
  const bolts = Array.from({ length: 5 }, (_, index) => {
    const angle = crankAngle + (index * Math.PI * 2) / 5 - Math.PI / 2
    return {
      x: bb.x + Math.cos(angle) * boltRadius,
      y: bb.y - Math.sin(angle) * boltRadius,
    }
  })

  const crank = tubeGeometry(
    frame.B,
    frame.pedal,
    PHYSICAL_DIMS.crankStartMm,
    PHYSICAL_DIMS.crankEndMm,
    camera,
  )
  const frameFill = `url(#${ids.frameGradient})`
  const pedalHalfWidth = PHYSICAL_DIMS.pedalHalfLengthMm * camera.scale
  const pedalHalfHeight = PHYSICAL_DIMS.pedalHalfHeightMm * camera.scale
  const boltRadiusPx = Math.max(1, 3 * camera.scale)

  return (
    <g data-layer="drivetrain-front" data-drivetrain="front">
      {/* Chainring and inner ring */}
      <circle
        data-part="chainring"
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
        data-part="chainring-inner"
        cx={bb.x}
        cy={bb.y}
        r={innerRingRadius}
        fill="none"
        stroke="#338ced"
        strokeWidth={2.5}
        strokeDasharray="2 2.5"
      />

      {/* Five-bolt spider rotating rigidly with the crank */}
      <g data-part="chainring-spider">
        {bolts.map((bolt, index) => (
          <g key={index}>
            <line
              x1={bb.x}
              y1={bb.y}
              x2={bolt.x}
              y2={bolt.y}
              stroke="#338ced"
              strokeWidth={1.1}
              opacity={0.65}
            />
            <circle
              data-part="chainring-bolt"
              cx={bolt.x}
              cy={bolt.y}
              r={boltRadiusPx}
              fill="#c4e2ff"
            />
          </g>
        ))}
      </g>

      {/* Tapered crank arm */}
      <g data-part="crank-arm">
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
      </g>

      {/* Physical-mm pedal body */}
      <rect
        data-part="pedal-body"
        x={pedal.x - pedalHalfWidth}
        y={pedal.y - pedalHalfHeight}
        width={pedalHalfWidth * 2}
        height={pedalHalfHeight * 2}
        rx={Math.max(0.5, 4 * camera.scale)}
        fill="#24372f"
        stroke="#b7c8c0"
        strokeWidth={0.8}
      />
      <line
        x1={pedal.x - pedalHalfWidth * 0.6}
        y1={pedal.y - pedalHalfHeight * 0.25}
        x2={pedal.x + pedalHalfWidth * 0.6}
        y2={pedal.y - pedalHalfHeight * 0.25}
        stroke="#71877e"
        strokeWidth={1}
      />
    </g>
  )
}

/** Composite drivetrain layer kept for external consumers. */
export function DrivetrainLayer(props: DrivetrainLayerProps) {
  return (
    <>
      <DrivetrainRearLayer {...props} />
      <DrivetrainFrontLayer {...props} />
    </>
  )
}
