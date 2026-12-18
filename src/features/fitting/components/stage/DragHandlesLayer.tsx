import type { PointerEvent as ReactPointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { projectPoint, projectY } from '@/features/fitting/domain'
import type { BikeConfiguration, Camera, FitSnapshot, Point } from '@/features/fitting/domain'
import { cn } from '@/lib/cn'

export type DragHandleId = 'saddle' | 'pedal' | 'torso'

export interface DragHandlesLayerProps {
  fit: FitSnapshot
  configuration: BikeConfiguration
  camera: Camera
  activeHandle: DragHandleId | null
  showRider: boolean
  onPointerDown: (event: ReactPointerEvent<SVGGElement>, handle: DragHandleId) => void
}

const HANDLE_LIME = '#c9f56a'

export function DragHandlesLayer({
  fit,
  configuration,
  camera,
  activeHandle,
  showRider,
  onPointerDown,
}: DragHandlesLayerProps) {
  const { t } = useTranslation('fitting')
  const project = (point: Point) => projectPoint(camera, point)

  const saddle = project(fit.frame.saddle)
  const pedal = project(fit.frame.pedal)
  const shoulder = project(fit.rider.shoulder)
  const hip = project(fit.rider.hip)
  const bb = project(fit.frame.B)
  const groundY = projectY(camera, fit.frame.groundY)
  const crankRadius = Math.max(1, configuration.drivetrain.crankLen * camera.scale)

  const handles: { id: DragHandleId; point: Point; label: string }[] = [
    { id: 'saddle', point: saddle, label: t('svg.handles.saddle') },
    { id: 'pedal', point: pedal, label: t('svg.handles.pedal') },
    ...(showRider
      ? [{ id: 'torso' as const, point: shoulder, label: t('svg.handles.torso') }]
      : []),
  ]

  const torsoRay = (() => {
    const dx = shoulder.x - hip.x
    const dy = shoulder.y - hip.y
    const length = Math.hypot(dx, dy) || 1
    const ux = dx / length
    const uy = dy / length
    return {
      start: { x: hip.x - ux * 24, y: hip.y - uy * 24 },
      end: { x: shoulder.x + ux * 120, y: shoulder.y + uy * 120 },
    }
  })()

  return (
    <g data-layer="handles" data-export-exclude="true">
      {/* Active drag guides (live numeric readout is an HTML overlay) */}
      {activeHandle === 'saddle' ? (
        <g
          data-guide="saddle"
          pointerEvents="none"
          stroke={HANDLE_LIME}
          strokeWidth={1.2}
          strokeDasharray="4 5"
          opacity={0.68}
        >
          <line x1={saddle.x} y1={saddle.y} x2={saddle.x} y2={groundY} />
          <line x1={bb.x} y1={saddle.y} x2={saddle.x} y2={saddle.y} />
          <line x1={bb.x} y1={bb.y} x2={bb.x} y2={saddle.y} />
        </g>
      ) : null}

      {activeHandle === 'pedal' ? (
        <g
          data-guide="pedal"
          pointerEvents="none"
          fill="none"
          stroke={HANDLE_LIME}
          strokeWidth={1.2}
          strokeDasharray="4 5"
          opacity={0.68}
        >
          <circle cx={bb.x} cy={bb.y} r={crankRadius} />
          <line x1={bb.x} y1={bb.y} x2={pedal.x} y2={pedal.y} />
        </g>
      ) : null}

      {activeHandle === 'torso' && showRider ? (
        <g
          data-guide="torso"
          pointerEvents="none"
          stroke={HANDLE_LIME}
          strokeWidth={1.2}
          strokeDasharray="4 5"
          opacity={0.68}
        >
          <line
            x1={torsoRay.start.x}
            y1={torsoRay.start.y}
            x2={torsoRay.end.x}
            y2={torsoRay.end.y}
          />
          <line x1={hip.x} y1={hip.y} x2={hip.x + 120} y2={hip.y} strokeOpacity={0.4} />
        </g>
      ) : null}

      {handles.map(({ id, point, label }) => {
        const active = activeHandle === id
        return (
          <g
            key={id}
            data-handle={id}
            className="drag-handle group cursor-grab active:cursor-grabbing"
            aria-label={label}
            onPointerDown={(event) => onPointerDown(event, id)}
            style={{ touchAction: 'none' }}
          >
            <title>{label}</title>
            <circle
              className="handle-hit"
              cx={point.x}
              cy={point.y}
              r={28}
              fill="transparent"
              pointerEvents="all"
            />
            <circle
              className="handle-pulse pointer-events-none motion-safe:animate-pulse"
              cx={point.x}
              cy={point.y}
              r={21}
              fill={HANDLE_LIME}
              fillOpacity={active ? 0.38 : 0.16}
            />
            <circle
              className={cn(
                'handle-dot pointer-events-none transition-transform duration-150',
                active ? 'scale-110' : 'group-hover:scale-110 group-active:scale-95',
              )}
              style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
              cx={point.x}
              cy={point.y}
              r={11}
              fill={HANDLE_LIME}
              stroke="#121a17"
              strokeWidth={3}
            />
            <path
              d={`M ${point.x - 4} ${point.y} h 8 M ${point.x} ${point.y - 4} v 8`}
              stroke="#172019"
              strokeWidth={2}
              strokeLinecap="round"
              pointerEvents="none"
            />
          </g>
        )
      })}
    </g>
  )
}
