import { setTranslator } from './text'
export { tr, uiLocale } from './text'
import { createI18n } from 'vue-i18n'
import { watch } from 'vue'
import { zhHant, en, ja, messageKeys } from './messages'
import { isLocale, resolveLocale, prepareMessages, type Locale } from '@/utils/i18n'
// Runtime-only vue-i18n: plain TS messages become closures, never eval/new Function.
// Only named interpolation is supported; translated text is always rendered as text.
export function storedLocale(): Locale | undefined {
  try { const value = localStorage.getItem('figura.locale'); return isLocale(value) ? value : undefined } catch { return undefined }
}
const initial = resolveLocale(location.pathname, new URLSearchParams(location.search).get('lang') ?? undefined, storedLocale())
export const i18n = createI18n({ legacy: false, locale: initial, fallbackLocale: 'zh-Hant', missingWarn: import.meta.env.DEV, fallbackWarn: import.meta.env.DEV,
  messages: { 'zh-Hant': prepareMessages(zhHant), en: prepareMessages(en), ja: prepareMessages(ja) } })
export const locale = i18n.global.locale
export function setLocale(value: Locale, persist = false) {
  locale.value = value
  if (persist) try { localStorage.setItem('figura.locale', value) } catch { /* disabled storage */ }
}
watch(locale, value => { document.documentElement.lang = value }, { immediate: true })
setTranslator((source, params) => {
  const key = Object.prototype.hasOwnProperty.call(messageKeys, source) ? messageKeys[source] : undefined
  return key ? i18n.global.t(key, params) : source
}, () => locale.value === 'zh-Hant' ? 'zh-TW' : locale.value)
export function localeUrl(path: string, requested: Locale = locale.value): string {
  if (requested === 'zh-Hant') return path
  const url = new URL(path, location.origin)
  url.searchParams.set('locale', requested)
  return url.pathname + url.search + url.hash
}
