import type common from './locales/zh-CN/common.json'
import type fitting from './locales/zh-CN/fitting.json'
import type hub from './locales/zh-CN/hub.json'

export type I18nNamespace = 'common' | 'hub' | 'fitting'

export interface I18nResources {
  common: typeof common
  hub: typeof hub
  fitting: typeof fitting
}

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common'
    returnNull: false
    resources: I18nResources
  }
}
