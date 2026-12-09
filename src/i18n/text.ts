export type MessageParams = Record<string, string | number>
type Translator = (source: string, params: MessageParams) => string
let translator: Translator | undefined
let localeName: (() => string) | undefined
/** Runtime registration keeps pure UI helpers usable without a browser or Vue. */
export function setTranslator(value: Translator | undefined, locale?: () => string) { translator = value; localeName = locale }
export function uiLocale() { return localeName?.() || 'zh-TW' }
export function tr(source: string, params: MessageParams = {}): string {
  if (translator) return translator(source, params)
  return source.replace(/\{(\w+)\}/g, (token, name: string) => Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : token)
}
