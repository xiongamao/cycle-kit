import { useTranslation } from 'react-i18next'
import type { SupportedLanguage } from '@/i18n'
import { cn } from '@/lib/cn'

export interface LanguageSwitcherProps {
  className?: string
}

const OPTION_CLASS =
  'inline-flex h-7 items-center justify-center rounded-full px-2 text-xs font-semibold leading-none text-ink-soft transition-colors duration-150 hover:text-ink aria-pressed:bg-ink aria-pressed:text-surface aria-pressed:shadow-[0_3px_10px_-5px_rgba(17,25,22,0.55)] sm:px-2.5'

export function LanguageSwitcher({ className }: LanguageSwitcherProps) {
  const { t, i18n } = useTranslation()
  const active: SupportedLanguage = i18n.resolvedLanguage === 'en' ? 'en' : 'zh-CN'

  const selectLanguage = (language: SupportedLanguage) => {
    if (language === active) return
    void i18n.changeLanguage(language)
  }

  return (
    <div
      role="group"
      aria-label={t('language.ariaLabel')}
      className={cn(
        'inline-flex shrink-0 items-center gap-0.5 rounded-full border border-line bg-surface-soft p-1',
        className,
      )}
    >
      <button
        type="button"
        lang="zh-CN"
        aria-pressed={active === 'zh-CN'}
        onClick={() => selectLanguage('zh-CN')}
        className={OPTION_CLASS}
      >
        {t('language.zh')}
      </button>
      <button
        type="button"
        lang="en"
        aria-pressed={active === 'en'}
        onClick={() => selectLanguage('en')}
        className={OPTION_CLASS}
      >
        {t('language.en')}
      </button>
    </div>
  )
}
