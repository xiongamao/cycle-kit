import { projectPoint } from '@/features/fitting/domain'
import type { Camera, FitSnapshot, Point } from '@/features/fitting/domain'
import { wheelSpec } from './stageGeometry'
import type { WheelSpec } from './stageGeometry'

function Wheel({ center, spec }: { center: Point; spec: WheelSpec }) {
  const spokes = Array.from({ length: 20 }, (_, index) => {
    const angle = (index * Math.PI) / 10
    return {
      x: center.x + spec.rimInnerR * Math.cos(angle),
      y: center.y + spec.rimInnerR * Math.sin(angle),
      even: index % 2 === 0,
    }
  })
  const rimHighlightR = Math.max(
    0.5,
    spec.rimInnerR + spec.rimStroke * 0.28,
  )
  const rimHighlightWidth = Math.max(0.4, spec.rimStroke * 0.18)

  return (
    <g data-part="wheel">
      {/* Tire outer painted edge is exactly tireCenterR + tireStroke / 2 = outerR. */}
      <circle
        data-part="wheel-tire"
        cx={center.x}
        cy={center.y}
        r={spec.tireCenterR}
        fill="#121a17"
        fillOpacity={0.16}
        stroke="#080d0b"
        strokeWidth={spec.tireStroke}
      />
      {spokes.map((end, index) => (
        <line
          key={index}
          data-part="wheel-spoke"
          x1={center.x}
          y1={center.y}
          x2={end.x}
          y2={end.y}
          stroke={end.even ? '#52675e' : '#71877e'}
          strokeWidth={0.65}
          opacity={end.even ? 0.72 : 0.58}
        />
      ))}
      <circle
        data-part="wheel-rim"
        cx={center.x}
        cy={center.y}
        r={spec.rimCenterR}
        fill="none"
        stroke="#34483f"
        strokeWidth={spec.rimStroke}
      />
      <circle
        cx={center.x}
        cy={center.y}
        r={spec.rimInnerR}
        fill="none"
        stroke="#9aaea5"
        strokeWidth={1.2}
        opacity={0.82}
      />
      <circle
        cx={center.x}
        cy={center.y}
        r={rimHighlightR}
        fill="none"
        stroke="#b1c0b9"
        strokeWidth={rimHighlightWidth}
        opacity={0.5}
      />
      <circle
        data-part="wheel-hub"
        cx={center.x}
        cy={center.y}
        r={Math.max(0.5, spec.hubR)}
        fill="#1a2923"
        stroke="#8ba198"
        strokeWidth={1.2}
      />
      <circle
        data-part="wheel-axle"
        cx={center.x}
        cy={center.y}
        r={Math.max(0.5, spec.axleR)}
        fill="#d4e0da"
      />
    </g>
  )
}

export interface WheelsLayerProps {
  fit: FitSnapshot
  camera: Camera
}

export function WheelsLayer({ fit, camera }: WheelsLayerProps) {
  const frame = fit.frame
  const spec = wheelSpec(frame.R, camera)

  return (
    <g data-layer="wheels">
      <Wheel center={projectPoint(camera, frame.rear)} spec={spec} />
      <Wheel center={projectPoint(camera, frame.front)} spec={spec} />
    </g>
  )
}
