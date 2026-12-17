import { createFileRoute } from '@tanstack/react-router'
import { FittingPage } from '@/features/fitting/FittingPage'

export const Route = createFileRoute('/fitting')({
  validateSearch: (search: Record<string, unknown>): { cfg?: string } => ({
    cfg: typeof search.cfg === 'string' && search.cfg.length > 0 ? search.cfg : undefined,
  }),
  component: FittingRoute,
})

function FittingRoute() {
  const { cfg } = Route.useSearch()
  return <FittingPage sharedCfg={cfg} />
}
