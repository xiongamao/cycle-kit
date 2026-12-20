import { RotateCcw, Share2, SlidersHorizontal } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import { GearingControlPanel } from '@/features/gearing/components/GearingControlPanel'
import { GearingStage } from '@/features/gearing/components/GearingStage'
import { MetricsStrip } from '@/features/gearing/components/MetricsStrip'
import type {
  GearingComparison,
  GearingResult,
} from '@/features/gearing/domain'
import { useGearingStore } from '@/features/gearing/store/useGearingStore'
import { toast } from '@/stores/useToastStore'

export interface GearingQuickViewProps {
  result: GearingResult
  baseline: GearingResult | null
  comparison: GearingComparison | null
  onOpenDetail: () => void
  onShareQuick: () => void
}

export function GearingQuickView({
  result,
  baseline,
  comparison,
  onOpenDetail,
  onShareQuick,
}: GearingQuickViewProps) {
  const { t } = useTranslation('gearing')

  const handleReset = () => {
    useGearingStore.getState().reset()
    toast({ message: t('toasts.resetDone'), tone: 'success' })
  }

  return (
    <div className="flex min-w-0 flex-col gap-6 lg:grid lg:grid-cols-[348px_minmax(0,1fr)] lg:items-start">
      <div
        data-part="quick-studio"
        className="flex min-w-0 flex-col gap-5 lg:col-start-2 lg:row-start-1"
      >
        <div
          role="group"
          aria-label={t('quick.actionsAriaLabel')}
          data-part="quick-actions"
          className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface/80 p-2 shadow-[0_1px_2px_rgba(17,25,22,0.04)] backdrop-blur-sm"
        >
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onShareQuick}
            className="h-9 gap-1.5 px-3 text-[12px]"
          >
            <Share2 className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{t('quick.share')}</span>
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleReset}
            className="h-9 gap-1.5 px-3 text-[12px]"
          >
            <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{t('quick.reset')}</span>
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={onOpenDetail}
            className="ml-auto h-9 gap-1.5 px-3.5 text-[12px]"
          >
            <SlidersHorizontal className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{t('quick.openDetail')}</span>
          </Button>
        </div>

        <GearingStage
          result={result}
          baseline={baseline}
          comparison={comparison}
          variant="quick"
        />
        <MetricsStrip
          result={result}
          baseline={baseline}
          comparison={comparison}
          variant="quick"
        />
      </div>

      <div
        data-part="quick-panel"
        className="min-w-0 lg:col-start-1 lg:row-start-1"
      >
        <GearingControlPanel variant="quick" className="min-w-0" />
      </div>
    </div>
  )
}
