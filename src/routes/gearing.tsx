import { createFileRoute } from '@tanstack/react-router'
import { GearingPage, type GearingViewMode } from '@/features/gearing/GearingPage'

interface GearingSearch {
  cfg?: string
  view?: GearingViewMode
}

export const Route = createFileRoute('/gearing')({
  validateSearch: (search: Record<string, unknown>): GearingSearch => {
    const hasCfg =
      Object.prototype.hasOwnProperty.call(search, 'cfg') && search.cfg !== undefined
    const cfg = hasCfg
      ? typeof search.cfg === 'string'
        ? search.cfg
        : ''
      : undefined
    return {
      cfg,
      view: search.view === 'quick' || search.view === 'detail' ? search.view : undefined,
    }
  },
  component: GearingRoute,
})

function GearingRoute() {
  const { cfg, view } = Route.useSearch()
  return <GearingPage sharedCfg={cfg} initialView={view} />
}
