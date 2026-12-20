import type common from './locales/zh-CN/common.json'
import type fitting from './locales/zh-CN/fitting.json'
import type gearing from './locales/zh-CN/gearing.json'
import type hub from './locales/zh-CN/hub.json'

export type I18nNamespace = 'common' | 'hub' | 'fitting' | 'gearing'

export interface I18nResources {
  common: typeof common
  hub: typeof hub
  fitting: typeof fitting
  gearing: typeof gearing
}

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common'
    returnNull: false
    resources: I18nResources
  }
}
