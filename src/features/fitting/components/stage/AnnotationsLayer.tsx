import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { formatParameter, projectPoint } from '@/features/fitting/domain'
import type { Camera, FitSnapshot, Point } from '@/features/fitting/domain'

export interface AnnotationsLayerProps {
  fit: FitSnapshot
  camera: Camera
  showAnnotations: boolean
  showRider: boolean
}

interface SceneLabelProps {
  x: number
  y: number
  fill?: string
  size?: number
  anchor?: 'start' | 'middle' | 'end'
  weight?: number
  strokeWidth?: number
  part?: string
  children: ReactNode
}

function SceneLabel({
  x,
  y,
  fill = '#91a69d',
  size = 11,
  anchor = 'start',
  weight,
  strokeWidth = 4,
  part,
  children,
}: SceneLabelProps) {
  return (
    <text
      data-part={part}
      x={x}
      y={y}
      fill={fill}
      fontSize={size}
      textAnchor={anchor}
      fontFamily="inherit"
      fontWeight={weight}
      paintOrder="stroke"
      stroke="#121a17"
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
      className="scene-annotation tabular-nums"
    >
      {children}
    </text>
  )
}

const INK = '#edf4f0'
const ACCENT = '#c9f56a'

export function AnnotationsLayer({
  fit,
  camera,
  showAnnotations,
  showRider,
}: AnnotationsLayerProps) {
  const { t } = useTranslation('fitting')
  const frame = fit.frame
  const rider = fit.rider
  const project = (point: Point) => projectPoint(camera, point)

  const rearAxle = project({ x: frame.rear.x, y: frame.groundY - 30 })
  const frontAxle = project({ x: frame.front.x, y: frame.groundY - 30 })
  const bb = project({ x: 0, y: -34 })
  const torso = project({ x: rider.head.x, y: rider.head.y + 38 })
  const knee = project({ x: rider.knee.x, y: rider.knee.y - 27 })
  const hoods = project(frame.hoods)
  const saddle = project(frame.saddle)
  const pedal = project(frame.pedal)
  const shoulder = project(rider.shoulder)
  const stemBase = project(frame.stemBase)
  const bar = project(frame.bar)
  const stemMid = { x: (stemBase.x + bar.x) / 2, y: (stemBase.y + bar.y) / 2 }

  const torsoValue = formatParameter(rider.torsoAng, 1)
  const kneeLabel =
    rider.targetKneeAng === null
      ? t('svg.annotations.kneeUnavailable')
      : t('svg.annotations.knee', {
          value: formatParameter(rider.targetKneeAng, 1),
        })

  if (!showAnnotations) return null

  return (
    <g data-layer="annotations" className="hidden sm:block">
      <SceneLabel x={rearAxle.x} y={rearAxle.y} anchor="middle">
        {t('svg.annotations.rearAxle')}
      </SceneLabel>
      <SceneLabel x={frontAxle.x} y={frontAxle.y} anchor="middle">
        {t('svg.annotations.frontAxle')}
      </SceneLabel>
      <SceneLabel x={bb.x} y={bb.y} anchor="middle">
        {t('svg.annotations.bb')}
      </SceneLabel>

      {showRider ? (
        <>
          <SceneLabel x={torso.x} y={torso.y} fill={INK} size={12} anchor="middle">
            {t('svg.annotations.torso', { value: torsoValue })}
          </SceneLabel>
          <SceneLabel x={knee.x} y={knee.y} fill={INK} size={12} anchor="middle" part="annotation-knee">
            {kneeLabel}
          </SceneLabel>
        </>
      ) : null}

      <SceneLabel x={hoods.x} y={hoods.y - 25} fill={INK} anchor="middle">
        {t('svg.annotations.hoods')}
      </SceneLabel>
      <SceneLabel x={saddle.x} y={saddle.y - 30} fill={ACCENT} anchor="middle" weight={700}>
        {t('svg.annotations.saddle')}
      </SceneLabel>
      <SceneLabel x={pedal.x} y={pedal.y + 34} fill={ACCENT} anchor="middle" weight={700}>
        {t('svg.annotations.pedal')}
      </SceneLabel>
      <SceneLabel
        x={stemMid.x}
        y={stemMid.y}
        fill="#91a69d"
        size={11}
        anchor="middle"
        strokeWidth={3}
      >
        {`${formatParameter(frame.stemPitch, 0.1)}${t('stage.units.deg')}`}
      </SceneLabel>
      {showRider ? (
        <SceneLabel
          x={shoulder.x + 25}
          y={shoulder.y - 23}
          fill={ACCENT}
          anchor="start"
          weight={700}
        >
          {t('svg.annotations.torsoDrag')}
        </SceneLabel>
      ) : null}
    </g>
  )
}
