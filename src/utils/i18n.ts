/** Pure P10 rules; no browser or Vue dependency. */
export type Locale = 'zh-Hant' | 'en' | 'ja'
export type ReferenceCurrency = 'USD' | 'JPY'
export const isLocale = (v: unknown): v is Locale => v === 'zh-Hant' || v === 'en' || v === 'ja'
export const isShopPath = (path: string) => path === '/shop' || path.startsWith('/shop/')
export function resolveLocale(path: string, lang: unknown, stored: unknown): Locale {
  // An explicit query, including an invalid value, describes the SEO URL.
  if (isShopPath(path) && lang !== undefined) return lang === 'en' || lang === 'ja' ? lang : 'zh-Hant'
  return isLocale(stored) ? stored : 'zh-Hant'
}
export function shopLangQuery(query: Record<string, unknown>, locale: Locale) {
  const next = { ...query }
  if (locale === 'zh-Hant') delete next.lang
  else next.lang = locale
  return next
}
export function navigationLang(path: string, query: Record<string, unknown>, fromPath: string, fromQuery: Record<string, unknown>, activeLocale?: Locale) {
  if (!isShopPath(path) || !isShopPath(fromPath) || query.lang !== undefined) return query
  // The switcher updates the active locale before replacing the URL. Respect an
  // explicit switch back to Chinese instead of restoring the previous lang.
  if (activeLocale !== undefined && activeLocale !== fromQuery.lang) return query
  return fromQuery.lang === 'en' || fromQuery.lang === 'ja' ? { ...query, lang: fromQuery.lang } : query
}
export interface LocalizedContent { contentLocale?: string; translatedFields?: string[] }
export function needsTranslationNotice(locale: Locale, content: LocalizedContent | undefined, displayed: Record<string, unknown>): boolean {
  if (locale === 'zh-Hant' || !content) return false
  return Object.entries(displayed).some(([key, value]) => typeof value === 'string' && value.trim() !== '' && !content.translatedFields?.includes(key))
}
export const utf16Length = (value: string) => value.length
/** Named interpolation only: closures work with vue-i18n's runtime-only build.
 * Literal braces, @, quotes and markup stay text; no message source is executed. */
export function prepareMessages(messages: Record<string, string>) {
  return Object.fromEntries(Object.entries(messages).map(([key, text]) => [key, (ctx: { named: (name: string) => unknown }) =>
    text.replace(/\{([A-Za-z][A-Za-z0-9]*)\}/g, (_, name: string) => String(ctx.named(name) ?? ''))]))
}
function decimal(value: string | number): [bigint, bigint] {
  if (typeof value === 'number' && (!Number.isFinite(value) || value > Number.MAX_SAFE_INTEGER)) throw new RangeError('Use a decimal string for large amounts')
  const s = String(value)
  const match = /^(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(s)
  if (!match || match[0] !== s) throw new RangeError('Expected a non-negative decimal')
  const [, whole, fraction = '', exponent = '0'] = match
  const coefficient = BigInt(whole! + fraction)
  if (coefficient === 0n) return [0n, 1n]
  const scale = BigInt(fraction.length) - BigInt(exponent)
  return scale >= 0n ? [coefficient, 10n ** scale] : [coefficient * 10n ** -scale, 1n]
}
/** Exact decimal division and HALF_UP. Returns an ungrouped fixed decimal string. */
export function referencePrice(twd: string | number, rate: string, currency: ReferenceCurrency): string {
  if (currency !== 'USD' && currency !== 'JPY') throw new RangeError('Unsupported currency')
  const [amount, amountScale] = decimal(twd), [perUnit, rateScale] = decimal(rate)
  if (perUnit === 0n) throw new RangeError('Rate must be positive')
  const places = currency === 'USD' ? 2 : 0, factor = 10n ** BigInt(places)
  const numerator = amount * rateScale * factor, denominator = amountScale * perUnit
  const rounded = numerator / denominator + ((numerator % denominator) * 2n >= denominator ? 1n : 0n)
  if (!places) return rounded.toString()
  return (rounded / factor).toString() + '.' + (rounded % factor).toString().padStart(places, '0')
}
export function formatReference(value: string, currency: ReferenceCurrency, locale: Locale): string {
  const [whole, fraction] = value.split('.')
  const grouped = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(BigInt(whole!))
  const separator = new Intl.NumberFormat(locale).formatToParts(1.1).find(p => p.type === 'decimal')?.value || '.'
  return (currency === 'USD' ? 'US$' : '¥') + grouped + (fraction === undefined ? '' : separator + fraction)
}
/** Preserve DECIMAL tokens before JSON.parse can round them through binary floating point. */
export function parseRateJson(text: string): unknown {
  return JSON.parse(text.replace(/("(?:twdPerUnit|previousTwdPerUnit)"\s*:\s*)(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)(?=\s*[,}])/g, '$1"$2"'))
}
