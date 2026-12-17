import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/Badge'

export const Route = createFileRoute('/fitting')({
  component: FittingPlaceholderPage,
})

function FittingPlaceholderPage() {
  const { t, i18n } = useTranslation('fitting')
  const { t: tCommon } = useTranslation('common')
  const language = i18n.resolvedLanguage ?? i18n.language

  useEffect(() => {
    document.title = t('meta.title')
  }, [t, language])

  return (
    <section className="flex flex-1 flex-col justify-center py-6">
      <div className="max-w-2xl">
        <p className="flex items-center gap-2 font-mono text-[11px] font-semibold tracking-[0.22em] text-accent-ink">
          <span className="size-1.5 rounded-full bg-accent-ink" aria-hidden="true" />
          {t('hero.eyebrow')}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight text-ink sm:text-5xl">
            {t('hero.title')}
            <span className="text-accent-ink">{t('hero.highlight')}</span>
          </h1>
          <Badge variant="live" dot>
            {tCommon('status.live')}
          </Badge>
        </div>
        <p className="mt-5 text-base leading-relaxed text-ink-soft sm:text-lg">
          {t('hero.subtitle')}
        </p>
        <p className="mt-4 font-mono text-[11px] tracking-[0.08em] text-muted">
          {t('hero.placeholder')}
        </p>
        <Link
          to="/"
          className="mt-8 inline-flex h-10 items-center gap-2 rounded-full border border-line-strong bg-surface px-5 text-sm font-semibold text-ink shadow-[0_1px_2px_rgba(17,25,22,0.05)] transition-colors hover:border-ink/35 hover:bg-surface-soft"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {tCommon('nav.hub')}
        </Link>
      </div>
    </section>
  )
}
