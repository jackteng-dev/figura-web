import type { PublicBatch } from '../api/preorders'
import { tr } from '../i18n/text.ts'
import { taipeiDay } from './releaseCalendar.ts'

export const pageSize = 12
export const tabs = ['all', 'ending', 'arriving', 'closed'] as const
export const sorts = ['deadline', 'latest', 'low', 'high'] as const
export const bands = ['', 'under', 'mid', 'upper', 'premium'] as const
const ranges = { under: { max: '999' }, mid: { min: '1000', max: '1999' }, upper: { min: '2000', max: '2999' }, premium: { min: '3000' } }

function option<T extends string>(raw: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(raw as T) ? raw as T : fallback
}
function id(raw: unknown) {
  return typeof raw === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(raw) ? raw : ''
}
export function selection(q: Record<string, unknown>) {
  const n = typeof q.page === 'string' ? Number(q.page) : 1
  return {
    page: Number.isInteger(n) && n > 0 && n <= 100000 ? n : 1,
    tab: option(q.tab, tabs, 'all'), sort: option(q.sort, sorts, 'deadline'),
    brand: id(q.brand), work: id(q.work), price: option(q.price, bands, '')
  }
}
export function storeParams(filters: ReturnType<typeof selection>) {
  const { page, price, ...rest } = filters
  return new URLSearchParams({ storefront: 'true', pageSize: String(pageSize), page: String(page),
    ...rest, ...(price ? ranges[price] : {}) })
}
export function canOrder(b: PublicBatch, now: number) {
  return b.status === 'OPEN' && b.orderingEnabled && b.availableQuota > 0 && Date.parse(b.deadlineAt) > now
}
export function stateText(b: PublicBatch, now: number) {
  if (b.status !== 'OPEN' || Date.parse(b.deadlineAt) <= now) return tr('已截單')
  if (!b.availableQuota) return tr('已額滿')
  return canOrder(b, now) ? tr('預購中') : tr('暫停預購')
}
export function closingText(b: PublicBatch, now: number) {
  if (!canOrder(b, now)) return ''
  return deadlineText(b.deadlineAt, now)
}
export function deadlineText(deadlineAt: string, now: number) {
  const days = (Date.parse(taipeiDay(Date.parse(deadlineAt))) - Date.parse(taipeiDay(now))) / 86400000
  if (days === 0) return tr('今天截止')
  if (days === 1) return tr('明天截止')
  return days <= 7 ? tr('剩 {deadlineAt} 天', { deadlineAt: days }) : ''
}
export function openingDate(value: string) {
  const local = new Date(Date.parse(value) + 8 * 3600000).toISOString()
  return local.slice(0, 10).replace(/-/g, '/') + ' ' + local.slice(11, 16)
}
export function arrivalMonths(b: Pick<PublicBatch, 'arrivalFrom' | 'arrivalTo'>) {
  const start = b.arrivalFrom.slice(0, 7).replace('-', '/')
  const end = b.arrivalTo.slice(0, 7).replace('-', '/')
  if (start === end) return start
  return start + ' – ' + (start.slice(0, 4) === end.slice(0, 4) ? end.slice(5) : end)
}
