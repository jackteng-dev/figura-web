import { tr } from '../i18n/text.ts'
export const NOTIFY_CATEGORIES = ['ORDER', 'PREORDER', 'PRODUCT_ALERT', 'PROMOTION', 'LOYALTY'] as const
export const NOTIFY_CHANNELS = ['INBOX', 'EMAIL', 'PUSH'] as const
export type NotifyCategory = typeof NOTIFY_CATEGORIES[number]
export type NotifyChannel = typeof NOTIFY_CHANNELS[number]
export interface ChannelPreference { category: NotifyCategory; channel: NotifyChannel; enabled: boolean }
export const CATEGORY_LABELS: Record<NotifyCategory, string> = { ORDER: '現貨訂單', PREORDER: '預購訂單', PRODUCT_ALERT: '商品提醒', PROMOTION: '促銷', LOYALTY: '會員權益' }
export const CHANNEL_LABELS: Record<NotifyChannel, string> = { INBOX: '站內通知', EMAIL: 'Email', PUSH: '推播' }
export const preferenceLocked = (category: NotifyCategory, channel: NotifyChannel) => channel === 'INBOX' && (category === 'ORDER' || category === 'PREORDER')
/** Match the API's defaults, including legacy Email switches. Always enforce transactional inbox locks. */
export function preferenceGrid(channels: readonly ChannelPreference[] = [], legacy = { emailEnabled: false, orderUpdates: true, productAlerts: true }): ChannelPreference[] {
  return NOTIFY_CATEGORIES.flatMap(category => NOTIFY_CHANNELS.map(channel => {
    const existing = channels.find(p => p.category === category && p.channel === channel)
    const fallback = category === 'PROMOTION' ? false : channel === 'EMAIL' ? legacy.emailEnabled && (category === 'PRODUCT_ALERT' ? legacy.productAlerts : legacy.orderUpdates) : true
    return { category, channel, enabled: preferenceLocked(category, channel) || (existing?.enabled ?? fallback) }
  }))
}
/** Only customer shop paths; reject parser ambiguities and auth loops. Matches the server's strict relative URL policy. */
export function sanitizeReturnTo(value: unknown, fallback = '/shop/account'): string {
  if (typeof value !== 'string' || value.length > 1024 || /[%\\\s\u0000-\u001f\u007f]/.test(value)) return fallback
  const path = value.split(/[?#]/, 1)[0]!
  if (!(path === '/shop' || path.startsWith('/shop/')) || path.split('/').some(p => p === '.' || p === '..')) return fallback
  if (/^\/shop\/(?:login|register|oidc|forgot-password|reset-password|verify-email)(?:\/|$)/.test(path)) return fallback
  return value
}
/** Never render an endpoint/token beyond its last six characters, even if the API accidentally returns it unmasked. */
export function maskDevice(value: unknown): string {
  if (typeof value !== 'string' || !value) return '—'
  return '******' + value.replace(/^\*+/, '').slice(-6)
}
export function providerLabel(provider: string): string {
  return ({ google: 'Google', line: 'LINE', apple: 'Apple' } as Record<string, string>)[provider.toLowerCase()] ?? tr('第三方帳號')
}
/** Keep the original server timestamp precision for the read-all cutoff. */
export function newestNoticeBefore(items: readonly { createdAt: string }[]): string | null {
  return items.reduce<string | null>((latest, n) => !latest || n.createdAt > latest ? n.createdAt : latest, null)
}
