import { useId, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { DEFAULT_GEARING_CONFIG, calculateGearing } from '@/features/gearing/domain'
import {
  computeSpeedAxisBounds,
  generateNiceTicks,
  projectSpeedX,
  trackColorFor,
} from '@/features/gearing/components/stage/stageLayout'
import { cn } from '@/lib/cn'

const VIEW_WIDTH = 560
const VIEW_HEIGHT = 360
const PLOT_X = 58
const PLOT_Y = 64
const PLOT_WIDTH = 474
const PLOT_HEIGHT = 218
const ACCENT_LIME = '#c9f56a'

export interface MiniGearingPreviewProps {
  className?: string
}

export function MiniGearingPreview({ className }: MiniGearingPreviewProps) {
  const { t } = useTranslation('hub')
  const idPrefix = `hub-gearing-preview-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const haloId = `${idPrefix}-halo`
  const gridId = `${idPrefix}-grid`

  const preview = useMemo(() => {
    const result = calculateGearing(DEFAULT_GEARING_CONFIG)
    const bounds = computeSpeedAxisBounds(result, null, null, 'kmh')
    const ticks = generateNiceTicks(bounds.min, bounds.max, 5, 'linear')
    const speeds = result.gears.map((gear) => gear.speedKmh)
    const rangePct =
      result.summary.minRatio > 0
        ? Math.round((result.summary.maxRatio / result.summary.minRatio) * 100)
        : 0
    return {
      result,
      bounds,
      ticks,
      rangePct,
      minSpeed: speeds.length > 0 ? Math.min(...speeds) : 0,
      maxSpeed: speeds.length > 0 ? Math.max(...speeds) : 0,
    }
  }, [])

  const { result, bounds, ticks, rangePct, minSpeed, maxSpeed } = preview
  const xForSpeed = (speed: number) =>
    projectSpeedX(speed, bounds.min, bounds.max, PLOT_X, PLOT_WIDTH, 'linear')

  return (
    <div
      aria-hidden="true"
      data-part="mini-gearing-preview"
      className={cn(
        'relative aspect-[560/360] w-full overflow-hidden rounded-2xl border border-stage-muted/20 bg-stage',
        className,
      )}
    >
      <svg
        viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
        className="absolute inset-0 block h-full w-full"
        focusable="false"
      >
        <defs>
          <radialGradient id={haloId} cx="54%" cy="40%" r="68%">
            <stop offset="0" stopColor="#284136" stopOpacity="0.62" />
            <stop offset="1" stopColor="#111916" stopOpacity="0" />
          </radialGradient>
          <pattern id={gridId} width="36" height="36" patternUnits="userSpaceOnUse">
            <path d="M 36 0 L 0 0 0 36" fill="none" stroke="#24352e" strokeWidth="0.7" />
          </pattern>
        </defs>

        <rect width={VIEW_WIDTH} height={VIEW_HEIGHT} fill="#111916" />
        <rect width={VIEW_WIDTH} height={VIEW_HEIGHT} fill={`url(#${haloId})`} />
        <rect width={VIEW_WIDTH} height={VIEW_HEIGHT} fill={`url(#${gridId})`} opacity="0.72" />

        <g data-layer="preview-gearing-grid">
          {ticks.map((tick) => {
            const x = xForSpeed(tick)
            return (
              <g key={tick}>
                <line
                  data-part="preview-gearing-gridline"
                  x1={x}
                  y1={PLOT_Y}
                  x2={x}
                  y2={PLOT_Y + PLOT_HEIGHT}
                  stroke="#2b3b34"
                  strokeWidth={1}
                  strokeDasharray="2 6"
                  opacity={0.75}
                />
                <text
                  x={x}
                  y={PLOT_Y + PLOT_HEIGHT + 18}
                  textAnchor="middle"
                  fill="#6f857b"
                  fontSize={11}
                  fontFamily="var(--ck-mono, monospace)"
                  fontWeight={600}
                >
                  {Math.round(tick)}
                </text>
              </g>
            )
          })}
          <line
            x1={PLOT_X}
            y1={PLOT_Y + PLOT_HEIGHT + 4}
            x2={PLOT_X + PLOT_WIDTH}
            y2={PLOT_Y + PLOT_HEIGHT + 4}
            stroke="#31433b"
            strokeWidth={1}
          />
        </g>

        {result.tracks.map((track, trackIndex) => {
          const color = trackColorFor(result.config.drivetrainMode, trackIndex)
          const railY = PLOT_Y + PLOT_HEIGHT * (trackIndex === 0 ? 0.3 : 0.74)
          return (
            <g
              key={track.ringIndex}
              data-part="preview-gearing-track"
              data-ring-index={trackIndex}
            >
              <line
                x1={PLOT_X}
                y1={railY}
                x2={PLOT_X + PLOT_WIDTH}
                y2={railY}
                stroke={color}
                strokeOpacity={0.24}
                strokeWidth={1}
              />
              <rect
                x={14}
                y={railY - 10}
                width={36}
                height={20}
                rx={10}
                fill={color}
                fillOpacity={0.16}
                stroke={color}
                strokeOpacity={0.45}
              />
              <text
                x={32}
                y={railY + 4}
                textAnchor="middle"
                fill={color}
                fontSize={11}
                fontFamily="var(--ck-mono, monospace)"
                fontWeight={700}
              >
                {track.ringTeeth}T
              </text>

              {track.gears.map((gear) => {
                const x1 = xForSpeed(gear.speedMinKmh)
                const x2 = xForSpeed(gear.speedMaxKmh)
                const nodeX = xForSpeed(gear.speedKmh)
                const dimmed = gear.crossChain && result.config.dimCrossChain
                const isExtreme =
                  gear.id === result.summary.hardestGear.id ||
                  gear.id === result.summary.easiestGear.id
                return (
                  <g key={gear.id}>
                    <rect
                      data-part="preview-gearing-bar"
                      x={x1}
                      y={railY - 7}
                      width={Math.max(2, x2 - x1)}
                      height={14}
                      rx={7}
                      fill={color}
                      fillOpacity={dimmed ? 0.1 : 0.24}
                      stroke={color}
                      strokeOpacity={dimmed ? 0.16 : 0.38}
                      strokeWidth={0.8}
                    />
                    {isExtreme ? (
                      <circle
                        cx={nodeX}
                        cy={railY}
                        r={8}
                        fill={ACCENT_LIME}
                        opacity={0.16}
                      />
                    ) : null}
                    <circle
                      data-part="preview-gearing-dot"
                      cx={nodeX}
                      cy={railY}
                      r={isExtreme ? 4.2 : 2.4}
                      fill={ACCENT_LIME}
                      fillOpacity={dimmed ? 0.45 : 1}
                      stroke="#111916"
                      strokeWidth={0.8}
                    />
                  </g>
                )
              })}
            </g>
          )
        })}
      </svg>

      <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-stage-muted/20 bg-stage-raised/85 px-2.5 py-1 font-mono text-[11px] font-semibold leading-none tracking-[0.14em] text-stage-ink">
        <span className="relative flex size-1.5">
          <span className="absolute inline-flex size-full rounded-full bg-accent/60 motion-safe:animate-ping" />
          <span className="relative inline-flex size-1.5 rounded-full bg-accent" />
        </span>
        {t('previewGearing.liveModel')}
      </span>
      <span
        data-part="preview-gearing-readout"
        className="tabular-nums absolute bottom-3 right-3 inline-flex items-center rounded-full border border-stage-muted/20 bg-stage-raised/85 px-2.5 py-1 font-mono text-[11px] font-semibold leading-none tracking-[0.04em] text-stage-ink"
      >
        {t('previewGearing.readout', {
          range: rangePct,
          min: minSpeed.toFixed(1),
          max: maxSpeed.toFixed(1),
        })}
      </span>
    </div>
  )
}
