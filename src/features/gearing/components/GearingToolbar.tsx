import {
  Download,
  FileCode2,
  FileImage,
  Pin,
  PinOff,
  Redo2,
  RotateCcw,
  Share2,
  Undo2,
  Upload,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, type ChangeEvent, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/Button'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/Tooltip'
import {
  encodeGearingToQuery,
  parseGearingJson,
  serializeGearingJson,
} from '@/features/gearing/domain'
import { useGearingStore } from '@/features/gearing/store/useGearingStore'
import { exportPngFile, exportSvgFile } from '@/lib/exportImage'
import { toast } from '@/stores/useToastStore'

interface ToolbarButtonProps {
  label: string
  tooltip: string
  icon: LucideIcon
  onClick: () => void
  variant?: 'primary' | 'secondary' | 'ghost' | 'stage' | 'accent'
  disabled?: boolean
  pressed?: boolean
  iconOnly?: boolean
}

function ToolbarButton({
  label,
  tooltip,
  icon: Icon,
  onClick,
  variant = 'secondary',
  disabled = false,
  pressed,
  iconOnly = false,
}: ToolbarButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant={variant}
          size="sm"
          aria-label={iconOnly ? label : undefined}
          aria-pressed={pressed}
          disabled={disabled}
          onClick={onClick}
          className="h-8 gap-1.5 px-2.5 text-[12px]"
        >
          <Icon className="size-3.5 shrink-0" aria-hidden="true" />
          {iconOnly ? null : <span>{label}</span>}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{tooltip}</TooltipContent>
    </Tooltip>
  )
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fall through to the legacy copy path.
  }

  try {
    if (typeof document === 'undefined') return false
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.top = '-1000px'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const copied =
      typeof document.execCommand === 'function' ? document.execCommand('copy') : false
    textarea.remove()
    return copied
  } catch {
    return false
  }
}

export function buildGearingShareUrl(viewMode: 'quick' | 'detail'): string {
  const encoded = encodeGearingToQuery(useGearingStore.getState().configuration)
  const base = `${window.location.origin}${window.location.pathname}#/gearing?cfg=${encodeURIComponent(encoded)}`
  return viewMode === 'detail' ? `${base}&view=detail` : base
}

export interface GearingToolbarProps {
  stageSvgRef: RefObject<SVGSVGElement | null>
  viewMode?: 'quick' | 'detail'
}

export function GearingToolbar({
  stageSvgRef,
  viewMode = 'detail',
}: GearingToolbarProps) {
  const { t } = useTranslation('gearing')
  const canUndo = useGearingStore((state) => state.past.length > 0)
  const canRedo = useGearingStore((state) => state.future.length > 0)
  const baseline = useGearingStore((state) => state.baseline)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return
      if (!event.ctrlKey && !event.metaKey) return
      if (event.altKey) return
      if (event.defaultPrevented) return

      const target = event.target
      if (
        target instanceof Element &&
        target.closest('input, textarea, select, [contenteditable]')
      ) {
        return
      }
      if (target instanceof HTMLElement && target.isContentEditable) return

      const key = event.key.toLowerCase()
      if (key === 'z') {
        event.preventDefault()
        if (event.shiftKey) useGearingStore.getState().redo()
        else useGearingStore.getState().undo()
      } else if (key === 'y' && !event.shiftKey) {
        event.preventDefault()
        useGearingStore.getState().redo()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const handleUndo = () => {
    useGearingStore.getState().undo()
  }

  const handleRedo = () => {
    useGearingStore.getState().redo()
  }

  const handleBaselineToggle = () => {
    const store = useGearingStore.getState()
    if (store.baseline) {
      store.clearBaseline()
      toast({ message: t('toasts.baselineCleared'), tone: 'success' })
    } else {
      store.pinBaseline()
      toast({ message: t('toasts.baselinePinned'), tone: 'success' })
    }
  }

  const handleShare = async () => {
    try {
      const shareUrl = buildGearingShareUrl(viewMode)
      const copied = await copyToClipboard(shareUrl)
      toast({
        message: t(copied ? 'toasts.shareLinkCopied' : 'toolbar.errors.shareFailed'),
        tone: copied ? 'success' : 'error',
      })
    } catch {
      toast({ message: t('toolbar.errors.shareFailed'), tone: 'error' })
    }
  }

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (!file) return

    try {
      const rawText = await file.text()
      const result = parseGearingJson(rawText)
      if (result.ok) {
        useGearingStore
          .getState()
          .loadConfiguration(result.configuration, { recordHistory: true })
        toast({ message: t('toasts.imported'), tone: 'success' })
      } else {
        toast({ message: t(`toolbar.errors.${result.errorCode}`), tone: 'error' })
      }
    } catch {
      toast({ message: t('toolbar.errors.INVALID_JSON'), tone: 'error' })
    }
  }

  const handleExportJson = () => {
    try {
      const store = useGearingStore.getState()
      const payload = serializeGearingJson(store.configuration)
      if (typeof URL.createObjectURL !== 'function') {
        toast({ message: t('toolbar.errors.exportJsonFailed'), tone: 'error' })
        return
      }
      const blob = new Blob([payload], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'cycle-kit-gearing.json'
      link.style.display = 'none'
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      toast({ message: t('toasts.exportedJson'), tone: 'success' })
    } catch {
      toast({ message: t('toolbar.errors.exportJsonFailed'), tone: 'error' })
    }
  }

  const handleExportSvg = () => {
    const svg = stageSvgRef.current
    const ok = svg ? exportSvgFile(svg, 'cycle-kit-gearing.svg') : false
    toast({
      message: t(ok ? 'toasts.exportedSvg' : 'toolbar.errors.exportSvgFailed'),
      tone: ok ? 'success' : 'error',
    })
  }

  const handleExportPng = async () => {
    const svg = stageSvgRef.current
    const ok = svg ? await exportPngFile(svg, 'cycle-kit-gearing.png') : false
    toast({
      message: t(ok ? 'toasts.exportedPng' : 'toolbar.errors.exportPngFailed'),
      tone: ok ? 'success' : 'error',
    })
  }

  const handleReset = () => {
    useGearingStore.getState().reset()
    toast({ message: t('toasts.resetDone'), tone: 'success' })
  }

  const compareLabel = baseline ? t('toolbar.clearCompare') : t('toolbar.pinCompare')
  const compareTooltip = baseline
    ? t('toolbar.tooltips.clearCompare')
    : t('toolbar.tooltips.pinCompare')

  return (
    <TooltipProvider delayDuration={220} skipDelayDuration={120}>
      <div
        role="toolbar"
        aria-label={t('toolbar.ariaLabel')}
        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-surface/80 p-2 shadow-[0_1px_2px_rgba(17,25,22,0.04)] backdrop-blur-sm max-[1399px]:justify-start"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-1.5 max-[1399px]:contents">
          <div className="flex items-center gap-1">
            <ToolbarButton
              icon={Undo2}
              label={t('toolbar.undo')}
              tooltip={t('toolbar.tooltips.undo')}
              onClick={handleUndo}
              disabled={!canUndo}
              iconOnly
            />
            <ToolbarButton
              icon={Redo2}
              label={t('toolbar.redo')}
              tooltip={t('toolbar.tooltips.redo')}
              onClick={handleRedo}
              disabled={!canRedo}
              iconOnly
            />
          </div>

          <span className="h-5 w-px bg-line" aria-hidden="true" />

          <ToolbarButton
            icon={baseline ? PinOff : Pin}
            label={compareLabel}
            tooltip={compareTooltip}
            onClick={handleBaselineToggle}
            variant={baseline ? 'accent' : 'secondary'}
            pressed={baseline !== null}
          />

          <span className="h-5 w-px bg-line" aria-hidden="true" />

          <ToolbarButton
            icon={Share2}
            label={t('toolbar.shareLink')}
            tooltip={t('toolbar.tooltips.shareLink')}
            onClick={() => {
              void handleShare()
            }}
          />
          <ToolbarButton
            icon={Upload}
            label={t('toolbar.importJson')}
            tooltip={t('toolbar.tooltips.importJson')}
            onClick={() => fileInputRef.current?.click()}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            hidden
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => {
              void handleImportFile(event)
            }}
          />
          <ToolbarButton
            icon={FileCode2}
            label={t('toolbar.exportJson')}
            tooltip={t('toolbar.tooltips.exportJson')}
            onClick={handleExportJson}
          />
          <ToolbarButton
            icon={FileImage}
            label={t('toolbar.exportPng')}
            tooltip={t('toolbar.tooltips.exportPng')}
            onClick={() => {
              void handleExportPng()
            }}
          />
          <ToolbarButton
            icon={Download}
            label={t('toolbar.exportSvg')}
            tooltip={t('toolbar.tooltips.exportSvg')}
            onClick={handleExportSvg}
          />
        </div>

        <div className="ml-auto flex shrink-0 items-center">
          <ToolbarButton
            icon={RotateCcw}
            label={t('toolbar.reset')}
            tooltip={t('toolbar.tooltips.reset')}
            onClick={handleReset}
            variant="primary"
          />
        </div>
      </div>
    </TooltipProvider>
  )
}
