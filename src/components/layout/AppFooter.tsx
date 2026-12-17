import { useTranslation } from 'react-i18next'

export function AppFooter() {
  const { t } = useTranslation()

  return (
    <footer className="mt-auto border-t border-line bg-page">
      <div className="mx-auto flex w-full max-w-[1720px] flex-col gap-2 px-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex items-center gap-2">
          <span className="size-1.5 rounded-full bg-accent-ink/70" aria-hidden="true" />
          <span className="font-mono text-[11px] font-semibold tracking-[0.18em] text-ink-soft">
            {t('footer.tagline')}
          </span>
        </div>
        <span className="font-mono text-[11px] font-medium tracking-[0.18em] text-muted">
          {t('footer.motto')}
        </span>
      </div>
    </footer>
  )
}
