import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { TOOL_REGISTRY, isLiveTool } from '@/tools/registry'
import { BrandMark } from './BrandMark'
import { LanguageSwitcher } from './LanguageSwitcher'

const LIVE_TOOLS = TOOL_REGISTRY.filter(isLiveTool)

const NAV_PILL_CLASS =
  'inline-flex h-8 items-center whitespace-nowrap rounded-full px-2 text-xs font-semibold leading-none text-ink-soft transition-colors duration-150 hover:text-ink data-[status=active]:bg-ink data-[status=active]:text-surface data-[status=active]:shadow-[0_4px_12px_-6px_rgba(17,25,22,0.55)] sm:px-3.5 sm:text-[13px]'

export function AppHeader() {
  const { t } = useTranslation()

  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-page/80 backdrop-blur-xl supports-[backdrop-filter]:bg-page/70">
      <div className="mx-auto flex h-16 min-w-0 w-full max-w-[1720px] items-center justify-between gap-2 px-3 sm:h-[68px] sm:gap-4 sm:px-6 lg:px-8">
        <Link to="/" aria-label={t('brand.homeLabel')} className="min-w-0 shrink-0 rounded-2xl">
          <BrandMark wordmarkClassName="hidden min-[640px]:flex" />
        </Link>

        <nav
          aria-label={t('nav.ariaLabel')}
          className="flex items-center gap-0.5 rounded-full border border-line bg-surface/85 p-1 shadow-[0_1px_2px_rgba(17,25,22,0.04)] sm:gap-1"
        >
          <Link to="/" activeOptions={{ exact: true }} className={NAV_PILL_CLASS}>
            {t('nav.hub')}
          </Link>
          {LIVE_TOOLS.map((tool) => (
            <Link
              key={tool.id}
              to={tool.to}
              aria-label={t(`${tool.i18nKey}.title`)}
              className={NAV_PILL_CLASS}
            >
              <span className="md:hidden">{t(`${tool.i18nKey}.shortTitle`)}</span>
              <span className="hidden md:inline">{t(`${tool.i18nKey}.title`)}</span>
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <span className="hidden items-center gap-2 rounded-full border border-line bg-surface/70 px-3 py-1.5 font-mono text-[11px] font-medium leading-none tracking-[0.04em] text-ink-soft lg:inline-flex">
            <span className="relative flex size-2" aria-hidden="true">
              <span className="absolute inline-flex size-full rounded-full bg-good/45 motion-safe:animate-ping" />
              <span className="relative inline-flex size-2 rounded-full bg-good" />
            </span>
            {t('status.localRealtime')}
          </span>
          <LanguageSwitcher />
        </div>
      </div>
    </header>
  )
}
