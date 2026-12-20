import i18n from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'
import commonEn from './locales/en/common.json'
import fittingEn from './locales/en/fitting.json'
import gearingEn from './locales/en/gearing.json'
import hubEn from './locales/en/hub.json'
import commonZh from './locales/zh-CN/common.json'
import fittingZh from './locales/zh-CN/fitting.json'
import gearingZh from './locales/zh-CN/gearing.json'
import hubZh from './locales/zh-CN/hub.json'
import './types'

export const SUPPORTED_LANGUAGES = ['zh-CN', 'en'] as const
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number]
export const DEFAULT_LANGUAGE: SupportedLanguage = 'zh-CN'
export const LANGUAGE_STORAGE_KEY = 'cycle-kit-lang'

export const NAMESPACES = ['common', 'hub', 'fitting', 'gearing'] as const

export const resources = {
  'zh-CN': { common: commonZh, hub: hubZh, fitting: fittingZh, gearing: gearingZh },
  en: { common: commonEn, hub: hubEn, fitting: fittingEn, gearing: gearingEn },
} as const

/**
 * Map supported prefix variants (`zh*`, `en*`) to canonical locale codes.
 * Unsupported codes are left untouched so i18next can keep matching the rest
 * of `navigator.languages` before falling back to `fallbackLng`.
 */
export function normalizeDetectedLanguage(language: string): string {
  const normalized = language.trim().toLowerCase()
  if (normalized.startsWith('zh')) return 'zh-CN'
  if (normalized.startsWith('en')) return 'en'
  return language
}

export function normalizeLanguage(language?: string | null): SupportedLanguage {
  if (!language) return DEFAULT_LANGUAGE
  const normalized = normalizeDetectedLanguage(language)
  return isSupportedLanguage(normalized) ? normalized : DEFAULT_LANGUAGE
}

export function isSupportedLanguage(language?: string | null): language is SupportedLanguage {
  return language === 'zh-CN' || language === 'en'
}

export function syncDocumentLanguage(language?: string | null): void {
  if (typeof document === 'undefined') return
  const resolved = normalizeLanguage(language ?? i18n.resolvedLanguage ?? i18n.language)
  document.documentElement.lang = resolved
}

function persistLanguage(language: SupportedLanguage): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language)
  } catch {
    // Storage may be blocked (private mode, restricted contexts); the in-memory switch still works.
  }
}

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    supportedLngs: [...SUPPORTED_LANGUAGES],
    fallbackLng: DEFAULT_LANGUAGE,
    defaultNS: 'common',
    ns: [...NAMESPACES],
    initAsync: false,
    returnNull: false,
    interpolation: {
      escapeValue: false,
    },
    react: {
      useSuspense: false,
    },
    detection: {
      order: ['localStorage', 'navigator', 'htmlTag'],
      lookupLocalStorage: LANGUAGE_STORAGE_KEY,
      caches: ['localStorage'],
      convertDetectedLanguage: (language) => normalizeDetectedLanguage(language),
    },
  })

i18n.on('languageChanged', (language) => {
  const normalized = normalizeLanguage(language)
  syncDocumentLanguage(normalized)
  persistLanguage(normalized)
})

const initialLanguage = normalizeLanguage(i18n.resolvedLanguage ?? i18n.language)
syncDocumentLanguage(initialLanguage)
persistLanguage(initialLanguage)

export default i18n
