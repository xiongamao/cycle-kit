import { describe, expect, it, vi } from 'vitest'
import { CONTROL_SECTIONS, FRAME_PRESETS } from '@/features/fitting/domain'
import {
  BIKE_GEARING_PRESETS,
  CASSETTE_PRESETS,
  REFERENCE_WHEEL_PRESETS,
  RIM_STANDARDS,
} from '@/features/gearing/domain'
import i18n, {
  LANGUAGE_STORAGE_KEY,
  normalizeDetectedLanguage,
  normalizeLanguage,
} from '../index'
import commonEn from '../locales/en/common.json'
import fittingEn from '../locales/en/fitting.json'
import gearingEn from '../locales/en/gearing.json'
import hubEn from '../locales/en/hub.json'
import commonZh from '../locales/zh-CN/common.json'
import fittingZh from '../locales/zh-CN/fitting.json'
import gearingZh from '../locales/zh-CN/gearing.json'
import hubZh from '../locales/zh-CN/hub.json'

function flattenStrings(value: unknown, prefix = ''): Record<string, string> {
  if (typeof value === 'string') return { [prefix]: value }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const result: Record<string, string> = {}
    for (const [key, child] of Object.entries(value)) {
      const path = prefix ? `${prefix}.${key}` : key
      Object.assign(result, flattenStrings(child, path))
    }
    return result
  }
  throw new Error(`Expected a string or nested object at "${prefix || '<root>'}"`)
}

function placeholders(text: string): string[] {
  return (text.match(/\{\{\s*\w+\s*\}\}/g) ?? []).sort()
}

function getEntry(root: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((current, segment) => {
    if (!current || typeof current !== 'object') return undefined
    return (current as Record<string, unknown>)[segment]
  }, root)
}

const LOCALES = {
  common: { zh: commonZh, en: commonEn },
  hub: { zh: hubZh, en: hubEn },
  fitting: { zh: fittingZh, en: fittingEn },
  gearing: { zh: gearingZh, en: gearingEn },
} as const

for (const [namespace, locale] of Object.entries(LOCALES)) {
  describe(`${namespace} namespace`, () => {
    it('has exact key-structure parity between zh-CN and en', () => {
      const zhKeys = flattenStrings(locale.zh)
      const enKeys = flattenStrings(locale.en)

      expect(Object.keys(zhKeys).length).toBeGreaterThan(0)
      expect(Object.keys(enKeys).sort()).toEqual(Object.keys(zhKeys).sort())

      for (const key of Object.keys(zhKeys)) {
        expect(zhKeys[key].trim().length, `zh-CN ${namespace}.${key} should not be empty`).toBeGreaterThan(0)
        expect(enKeys[key].trim().length, `en ${namespace}.${key} should not be empty`).toBeGreaterThan(0)
      }
    })

    it('keeps interpolation placeholders aligned across locales', () => {
      const zhKeys = flattenStrings(locale.zh)
      const enKeys = flattenStrings(locale.en)

      for (const key of Object.keys(zhKeys)) {
        expect(placeholders(enKeys[key] ?? ''), `${namespace}.${key}`).toEqual(placeholders(zhKeys[key]))
      }
    })
  })
}

describe('fitting copy coverage', () => {
  it('covers every control, group, section and preset model in both locales', () => {
    const locales = { 'zh-CN': fittingZh, en: fittingEn }

    for (const [name, locale] of Object.entries(locales)) {
      for (const section of CONTROL_SECTIONS) {
        expect(typeof getEntry(locale.sections, `${section.id}.title`), `${name} section ${section.id}`).toBe('string')
        expect(
          typeof getEntry(locale.sections, `${section.id}.description`),
          `${name} section ${section.id}`,
        ).toBe('string')
        for (const control of section.controls) {
          expect(
            typeof getEntry(locale.controls, `${control.path}.label`),
            `${name} control ${control.path}`,
          ).toBe('string')
          expect(typeof getEntry(locale.groups, control.groupKey), `${name} group ${control.groupKey}`).toBe('string')
          if (control.hasNote) {
            expect(
              typeof getEntry(locale.controls, `${control.path}.note`),
              `${name} note for ${control.path}`,
            ).toBe('string')
          } else {
            expect(getEntry(locale.controls, `${control.path}.note`), `${name} unexpected note for ${control.path}`).toBeUndefined()
          }
        }
      }

      for (const preset of FRAME_PRESETS) {
        expect(
          typeof getEntry(locale.presets.models, preset.modelKey),
          `${name} preset model ${preset.modelKey}`,
        ).toBe('string')
      }
    }
  })
})

describe('gearing copy coverage', () => {
  it('covers every rim standard, bike preset, cassette preset and reference wheel in both locales', () => {
    const locales = { 'zh-CN': gearingZh, en: gearingEn }

    for (const [name, locale] of Object.entries(locales)) {
      for (const rim of RIM_STANDARDS) {
        expect(
          typeof getEntry(locale.wheel.rims, rim.id),
          `${name} rim ${rim.id}`,
        ).toBe('string')
        expect(
          getEntry(locale.wheel.rims, rim.id)?.toString().trim().length,
          `${name} rim ${rim.id}`,
        ).toBeGreaterThan(0)
      }

      for (const preset of BIKE_GEARING_PRESETS) {
        expect(
          typeof getEntry(locale.presets.bike, `${preset.id}.name`),
          `${name} bike preset ${preset.id} name`,
        ).toBe('string')
        expect(
          typeof getEntry(locale.presets.bike, `${preset.id}.subtitle`),
          `${name} bike preset ${preset.id} subtitle`,
        ).toBe('string')
        expect(
          getEntry(locale.presets.bike, `${preset.id}.name`)?.toString().trim().length,
          `${name} bike preset ${preset.id} name`,
        ).toBeGreaterThan(0)
        expect(
          getEntry(locale.presets.bike, `${preset.id}.subtitle`)?.toString().trim().length,
          `${name} bike preset ${preset.id} subtitle`,
        ).toBeGreaterThan(0)
      }

      for (const preset of CASSETTE_PRESETS) {
        expect(
          typeof getEntry(locale.presets.cassettes, preset.id),
          `${name} cassette preset ${preset.id}`,
        ).toBe('string')
        expect(
          getEntry(locale.presets.cassettes, preset.id)?.toString().trim().length,
          `${name} cassette preset ${preset.id}`,
        ).toBeGreaterThan(0)
      }

      const referenceWheels = locale.presets.referenceWheels as Record<string, unknown>
      for (const preset of REFERENCE_WHEEL_PRESETS) {
        const label = referenceWheels[preset.id]
        expect(typeof label, `${name} reference wheel ${preset.id}`).toBe('string')
        expect(
          typeof label === 'string' ? label.trim().length : 0,
          `${name} reference wheel ${preset.id}`,
        ).toBeGreaterThan(0)
      }

      for (const code of ['EMPTY', 'INVALID_TOKEN', 'OUT_OF_RANGE', 'TOO_MANY_COGS'] as const) {
        expect(
          typeof getEntry(locale.cassette.errors, code),
          `${name} cassette error ${code}`,
        ).toBe('string')
        expect(
          getEntry(locale.cassette.errors, code)?.toString().trim().length,
          `${name} cassette error ${code}`,
        ).toBeGreaterThan(0)
      }
    }
  })
})

describe('i18n runtime', () => {
  it('normalizes detected language codes to supported locales', () => {
    expect(normalizeLanguage('zh')).toBe('zh-CN')
    expect(normalizeLanguage('zh-TW')).toBe('zh-CN')
    expect(normalizeLanguage('en-US')).toBe('en')
    expect(normalizeLanguage('fr-FR')).toBe('zh-CN')
    expect(normalizeLanguage(undefined)).toBe('zh-CN')
  })

  it('only normalizes supported prefixes when converting detected languages', () => {
    expect(normalizeDetectedLanguage('zh')).toBe('zh-CN')
    expect(normalizeDetectedLanguage('zh-TW')).toBe('zh-CN')
    expect(normalizeDetectedLanguage('en-US')).toBe('en')
    expect(normalizeDetectedLanguage('en')).toBe('en')
    expect(normalizeDetectedLanguage('fr-FR')).toBe('fr-FR')
    expect(normalizeDetectedLanguage('de-DE')).toBe('de-DE')
  })

  it('syncs document lang and persists the language choice on change', async () => {
    expect(i18n.options.supportedLngs).toEqual(expect.arrayContaining(['zh-CN', 'en']))
    expect(i18n.options.ns).toEqual(expect.arrayContaining(['common', 'hub', 'fitting', 'gearing']))
    expect(i18n.options.defaultNS).toBe('common')

    await i18n.changeLanguage('en')
    expect(document.documentElement.lang).toBe('en')
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en')
    expect(i18n.t('nav.hub', { ns: 'common' })).toBe('Hub')
    expect(i18n.t('presets.custom', { ns: 'fitting' })).toBe('Custom configuration')

    await i18n.changeLanguage('zh-CN')
    expect(document.documentElement.lang).toBe('zh-CN')
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('zh-CN')
    expect(i18n.t('presets.custom', { ns: 'fitting' })).toBe('自定义配置')
  })

  it('resolves an unsupported first browser language to the next preferred supported language', async () => {
    const languagesDescriptor = Object.getOwnPropertyDescriptor(window.navigator, 'languages')
    const languageDescriptor = Object.getOwnPropertyDescriptor(window.navigator, 'language')
    const previousStorage = localStorage.getItem(LANGUAGE_STORAGE_KEY)
    const previousDocumentLang = document.documentElement.lang

    localStorage.removeItem(LANGUAGE_STORAGE_KEY)
    Object.defineProperty(window.navigator, 'languages', {
      configurable: true,
      get: () => ['fr-FR', 'en-US'],
    })
    Object.defineProperty(window.navigator, 'language', {
      configurable: true,
      get: () => 'fr-FR',
    })

    try {
      vi.resetModules()
      const fresh = await import('../index')
      expect(fresh.default.resolvedLanguage).toBe('en')
    } finally {
      if (languagesDescriptor) {
        Object.defineProperty(window.navigator, 'languages', languagesDescriptor)
      } else {
        Reflect.deleteProperty(window.navigator, 'languages')
      }
      if (languageDescriptor) {
        Object.defineProperty(window.navigator, 'language', languageDescriptor)
      } else {
        Reflect.deleteProperty(window.navigator, 'language')
      }
      if (previousStorage === null) {
        localStorage.removeItem(LANGUAGE_STORAGE_KEY)
      } else {
        localStorage.setItem(LANGUAGE_STORAGE_KEY, previousStorage)
      }
      document.documentElement.lang = previousDocumentLang
      vi.resetModules()
    }
  })
})
