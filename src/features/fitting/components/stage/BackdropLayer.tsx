import { projectX, projectY } from '@/features/fitting/domain'
import type { Camera, FitSnapshot } from '@/features/fitting/domain'
import type { StageDefsIds } from './StageDefs'

export interface BackdropLayerProps {
  fit: FitSnapshot
  camera: Camera
  ids: StageDefsIds
  showGrid: boolean
}

export function BackdropLayer({ fit, camera, ids, showGrid }: BackdropLayerProps) {
  const frame = fit.frame
  const groundY = projectY(camera, frame.groundY)
  const wheelRadius = frame.R * camera.scale
  const rearX = projectX(camera, frame.rear.x)
  const frontX = projectX(camera, frame.front.x)
  const bbX = projectX(camera, 0)
  const bbY = projectY(camera, 0)

  return (
    <g data-layer="backdrop">
      <rect width={1160} height={820} fill="#111916" />
      <rect width={1160} height={820} fill={`url(#${ids.stageHalo})`} />
      {showGrid ? (
        <rect data-layer="grid" width={1160} height={820} fill={`url(#${ids.stageGrid})`} />
      ) : null}

      {/* Ground line and dashed BB reference axes */}
      <line
        x1={projectX(camera, -570)}
        y1={groundY}
        x2={projectX(camera, 820)}
        y2={groundY}
        stroke="#50675e"
        strokeWidth={1.2}
      />
      <line
        x1={bbX}
        y1={groundY}
        x2={bbX}
        y2={projectY(camera, 760)}
        stroke="#3a4c45"
        strokeWidth={1}
        strokeDasharray="3 6"
        opacity={0.65}
      />
      <line
        x1={projectX(camera, -520)}
        y1={bbY}
        x2={projectX(camera, 820)}
        y2={bbY}
        stroke="#3a4c45"
        strokeWidth={1}
        strokeDasharray="3 6"
        opacity={0.65}
      />

      {/* Wheel contact shadows */}
      <ellipse
        cx={rearX}
        cy={groundY + 5}
        rx={wheelRadius * 0.82}
        ry={12}
        fill={`url(#${ids.contactShadow})`}
      />
      <ellipse
        cx={frontX}
        cy={groundY + 5}
        rx={wheelRadius * 0.82}
        ry={12}
        fill={`url(#${ids.contactShadow})`}
      />
    </g>
  )
}
