import { useRef } from 'react'
import { GearMatrix } from '@/features/gearing/components/GearMatrix'
import { GearingControlPanel } from '@/features/gearing/components/GearingControlPanel'
import { GearingStage } from '@/features/gearing/components/GearingStage'
import { GearingToolbar } from '@/features/gearing/components/GearingToolbar'
import { MetricsStrip } from '@/features/gearing/components/MetricsStrip'
import type {
  GearingComparison,
  GearingResult,
  TargetSpeedSolution,
} from '@/features/gearing/domain'

export interface GearingDetailViewProps {
  result: GearingResult
  baseline: GearingResult | null
  comparison: GearingComparison | null
  targetSpeedInput: string
  onTargetSpeedInputChange: (val: string) => void
  targetSpeedSolution: TargetSpeedSolution | null
}

export function GearingDetailView({
  result,
  baseline,
  comparison,
  targetSpeedInput,
  onTargetSpeedInputChange,
  targetSpeedSolution,
}: GearingDetailViewProps) {
  const stageSvgRef = useRef<SVGSVGElement | null>(null)

  return (
    <div className="flex min-w-0 flex-col gap-6 lg:grid lg:grid-cols-[348px_minmax(0,1fr)] lg:items-start">
      <div
        data-part="detail-studio"
        className="flex min-w-0 flex-col gap-5 lg:col-start-2 lg:row-start-1"
      >
        <GearingToolbar stageSvgRef={stageSvgRef} viewMode="detail" />
        <GearingStage
          result={result}
          baseline={baseline}
          comparison={comparison}
          variant="detail"
          svgRef={stageSvgRef}
          targetSpeedSolution={targetSpeedSolution}
        />
        <MetricsStrip
          result={result}
          baseline={baseline}
          comparison={comparison}
          variant="detail"
        />
        <GearMatrix
          result={result}
          targetSpeedInput={targetSpeedInput}
          onTargetSpeedInputChange={onTargetSpeedInputChange}
          targetSpeedSolution={targetSpeedSolution}
        />
      </div>

      <div
        data-part="detail-panel"
        className="min-w-0 lg:col-start-1 lg:row-start-1"
      >
        <GearingControlPanel variant="detail" className="min-w-0" />
      </div>
    </div>
  )
}
