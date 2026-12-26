import { taipeiDay } from './releaseCalendar.ts'
import { tr } from '../i18n/text.ts'

type Window = { arrivalFrom: string; arrivalTo: string; deadlineAt: string; orderingEnabled: boolean }
export function arrivalLabel(b: Window) {
  const a = b.arrivalFrom?.slice(0, 7), z = b.arrivalTo?.slice(0, 7)
  if (!a || !z || a > z) return ''
  return a === z ? a.replace('-', '/') : a.replace('-', '/') + '–' + (a.slice(0,4) === z.slice(0,4) ? z.slice(5) : z.replace('-', '/'))
}
export function arrivalMonth(value: unknown) {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : ''
}
export function inWindow(b: Window | undefined | null, month: string, due: string, now: number) {
  if (!month && !due) return true
  if (!b || (month && !(b.arrivalFrom?.slice(0,7) <= month && month <= b.arrivalTo?.slice(0,7)))) return false
  if (!due) return true
  const end = Date.parse(b.deadlineAt)
  if (!b.orderingEnabled || !(end > now)) return false
  const today = Date.parse(taipeiDay(now))
  const days = (Date.parse(taipeiDay(end)) - today) / 86400000
  return days <= (due === 'today' ? 0 : (7 - new Date(today).getUTCDay()) % 7)
}

// Apply supplemental filters before slicing. Never report a partial catalog as complete.
export async function filteredPage<T extends {id:string}, P extends {items:T[];total:number}>(
  fetchPage:(n:number)=>Promise<P>, accept:(item:T)=>boolean, page:number, size:number, stale:()=>boolean
) {
  const first = await fetchPage(1)
  const items = [...first.items]
  for (let n=2; items.length < first.total; n++) {
    if (stale()) throw new Error('superseded')
    if (n > 40) throw new Error(tr('請縮小篩選範圍後再試。'))
    const more = await fetchPage(n)
    if (!more.items.length || more.total !== first.total) throw new Error(tr('商品資料已更新，請重新載入。'))
    items.push(...more.items)
  }
  if (new Set(items.map(x=>x.id)).size !== first.total) throw new Error(tr('商品資料已更新，請重新載入。'))
  const matching = items.filter(accept)
  return { ...first, items: matching.slice((page-1)*size,page*size), total: matching.length, page }
}
