import type { CalendarEvent } from '../api/reviews'
import { tr } from '../i18n/text.ts'
import { lastDay, shiftMonth } from './reviews.ts'

const dateInTaipei = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' })
export const taipeiDay = (ms: number) => dateInTaipei.format(ms)
export const kinds = ['PREORDER_DEADLINE', 'RELEASE', 'PREORDER_ARRIVAL'] as const
export const pad = (n: number) => String(n).padStart(2, '0')

export function monthCells(month: string) {
  const start = new Date(month + '-01T00:00:00Z')
  const days = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate()
  const offset = start.getUTCDay()
  return Array.from({ length: Math.ceil((offset + days) / 7) * 7 }, (_, i) => {
    const n = i - offset + 1
    return n < 1 || n > days ? '' : month + '-' + pad(n)
  })
}

export function eventWindow(e: CalendarEvent) {
  if (e.monthOnly || !e.start) return null
  const from = e.allDay ? e.start.slice(0, 10) : taipeiDay(Date.parse(e.start))
  return { from, to: e.allDay && e.end ? lastDay(e.end) : from }
}

/** List a range once. In the grid every day within the estimated window can open it. */
export function eventsInMonth(rows: CalendarEvent[], month: string) {
  const next = shiftMonth(month, 1)
  return rows.filter(e => {
    const span = eventWindow(e)
    return span ? span.from.slice(0, 7) < next && span.to.slice(0, 7) >= month : e.month === month
  })
}

export function byDay(rows: CalendarEvent[], month: string) {
  const days = monthCells(month).filter(Boolean)
  const result = new Map<string, CalendarEvent[]>()
  for (const e of rows) {
    const span = eventWindow(e)
    if (!span) continue
    for (const day of days) {
      if (span.from <= day && day <= span.to) {
        if (!result.has(day)) result.set(day, [])
        result.get(day)!.push(e)
      }
    }
  }
  return result
}

export function listGroups(rows: CalendarEvent[]) {
  const result = new Map<string, CalendarEvent[]>()
  for (const e of rows) {
    const span = eventWindow(e)
    const key = !span ? 'unknown' : span.to !== span.from ? 'range' : span.from
    if (!result.has(key)) result.set(key, [])
    result.get(key)!.push(e)
  }
  return [...result].sort(([a], [b]) => a.localeCompare(b))
}

export function shortTitle(e: CalendarEvent) {
  const suffix = e.type === 'PREORDER_DEADLINE' ? '・預購截止' : e.type === 'PREORDER_ARRIVAL' ? '・預估到貨' : ''
  return suffix && e.title.endsWith(suffix) ? e.title.slice(0, -suffix.length) : e.title
}

export function deadlineHint(e: CalendarEvent, now: number) {
  if (e.type !== 'PREORDER_DEADLINE' || !e.start) return ''
  const deadline = Date.parse(e.start)
  if (deadline <= now) return tr('已截止')
  const days = (Date.parse(taipeiDay(deadline)) - Date.parse(taipeiDay(now))) / 86400000
  if (!days) return tr('今天截止')
  if (days === 1) return tr('明天截止')
  return days <= 7 ? tr('剩 {deadlineAt} 天', { deadlineAt: days }) : ''
}
