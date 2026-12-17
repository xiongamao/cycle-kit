import { Outlet, createRootRoute } from '@tanstack/react-router'
import { AppFooter } from '@/components/layout/AppFooter'
import { AppHeader } from '@/components/layout/AppHeader'
import { Toaster } from '@/components/ui/Toaster'
import { TooltipProvider } from '@/components/ui/Tooltip'

function RootLayout() {
  return (
    <TooltipProvider delayDuration={220} skipDelayDuration={120}>
      <div className="flex min-h-dvh flex-col bg-page text-ink">
        <AppHeader />
        <main className="mx-auto flex w-full max-w-[1720px] flex-1 flex-col px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <Outlet />
        </main>
        <AppFooter />
        <Toaster />
      </div>
    </TooltipProvider>
  )
}

export const Route = createRootRoute({
  component: RootLayout,
})
