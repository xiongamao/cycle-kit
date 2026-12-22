import { useRef } from 'react'
import { ClimbingBreakdown } from '@/features/gearing/components/ClimbingBreakdown'
import { GearMatrix } from '@/features/gearing/components/GearMatrix'
import { GearingControlPanel } from '@/features/gearing/components/GearingControlPanel'
import { GearingStage } from '@/features/gearing/components/GearingStage'
import { GearingToolbar } from '@/features/gearing/components/GearingToolbar'
import { MetricsStrip } from '@/features/gearing/components/MetricsStrip'
import type {
  ClimbingRelativeComparison,
  ClimbingResult,
  GearingComparison,
  GearingResult,
  TargetSpeedSolution,
} from '@/features/gearing/domain'
import { useGearingStore } from '@/features/gearing/store/useGearingStore'

export interface GearingDetailViewProps {
  result: GearingResult
  baseline: GearingResult | null
  comparison: GearingComparison | null
  climbingResult: ClimbingResult
  baselineClimbingResult: ClimbingResult | null
  climbingRelative: ClimbingRelativeComparison | null
  targetSpeedInput: string
  onTargetSpeedInputChange: (val: string) => void
  targetSpeedSolution: TargetSpeedSolution | null
}

export function GearingDetailView({
  result,
  baseline,
  comparison,
  climbingResult,
  baselineClimbingResult,
  climbingRelative,
  targetSpeedInput,
  onTargetSpeedInputChange,
  targetSpeedSolution,
}: GearingDetailViewProps) {
  const stageSvgRef = useRef<SVGSVGElement | null>(null)
  const stageView = useGearingStore((state) => state.stageView)
  const setClimbingGradient = useGearingStore((state) => state.setClimbingGradient)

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
          climbingResult={climbingResult}
          baselineClimbingResult={baselineClimbingResult}
          climbingRelative={climbingRelative}
          variant="detail"
          svgRef={stageSvgRef}
          targetSpeedSolution={targetSpeedSolution}
        />
        {stageView === 'climbing' ? (
          <ClimbingBreakdown
            result={result}
            climbingResult={climbingResult}
            baseline={baseline}
            climbingRelative={climbingRelative}
            variant="detail"
            onSelectGradient={setClimbingGradient}
          />
        ) : null}
        <MetricsStrip
          result={result}
          baseline={baseline}
          comparison={comparison}
          variant="detail"
        />
        <GearMatrix
          result={result}
          climbingResult={climbingResult}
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
