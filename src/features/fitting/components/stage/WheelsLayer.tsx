import { projectPoint } from '@/features/fitting/domain'
import type { Camera, FitSnapshot, Point } from '@/features/fitting/domain'

function Wheel({ center, radius }: { center: Point; radius: number }) {
  const spokes = Array.from({ length: 20 }, (_, index) => {
    const angle = (index * Math.PI) / 10
    return {
      x: center.x + radius * 0.9 * Math.cos(angle),
      y: center.y + radius * 0.9 * Math.sin(angle),
      even: index % 2 === 0,
    }
  })

  return (
    <g>
      <circle
        cx={center.x}
        cy={center.y}
        r={radius}
        fill="#121a17"
        fillOpacity={0.16}
        stroke="#080d0b"
        strokeWidth={8}
      />
      {spokes.map((end, index) => (
        <line
          key={index}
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
        cx={center.x}
        cy={center.y}
        r={Math.max(1, radius - 9)}
        fill="none"
        stroke="#9aaea5"
        strokeWidth={1.2}
        opacity={0.82}
      />
      <circle
        cx={center.x}
        cy={center.y}
        r={Math.max(1, radius - 5)}
        fill="none"
        stroke="#34483f"
        strokeWidth={4}
      />
      <circle cx={center.x} cy={center.y} r={radius} fill="none" stroke="#647a70" strokeWidth={3.5} />
      <circle
        cx={center.x}
        cy={center.y}
        r={radius + 0.8}
        fill="none"
        stroke="#b1c0b9"
        strokeWidth={0.65}
        opacity={0.55}
      />
      <circle
        cx={center.x}
        cy={center.y}
        r={7.5}
        fill="#1a2923"
        stroke="#8ba198"
        strokeWidth={1.2}
      />
      <circle cx={center.x} cy={center.y} r={3} fill="#d4e0da" />
    </g>
  )
}

export interface WheelsLayerProps {
  fit: FitSnapshot
  camera: Camera
}

export function WheelsLayer({ fit, camera }: WheelsLayerProps) {
  const frame = fit.frame
  const wheelRadius = frame.R * camera.scale

  return (
    <g data-layer="wheels">
      <Wheel center={projectPoint(camera, frame.rear)} radius={wheelRadius} />
      <Wheel center={projectPoint(camera, frame.front)} radius={wheelRadius} />
    </g>
  )
}
