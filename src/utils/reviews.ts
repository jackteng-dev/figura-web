import { uiLocale, tr } from '../i18n/text.ts'
/** Pure helpers for Commerce V3 Phase 5 (no network imports, so node --test can load them). */
export const REVIEW_STATUS_LABELS: Record<string, string> = { PENDING: '審核中', APPROVED: '已公開', REJECTED: '未通過', HIDDEN: '已隱藏', DELETED: '已刪除' }
export const REPORT_REASON_LABELS: Record<string, string> = { SPAM: '廣告或洗版', ABUSE: '人身攻擊或騷擾', INAPPROPRIATE: '不當內容', OTHER: '其他' }
export const RECOMMENDATION_LABELS: Record<string, string> = { SAME_WORK: '同作品', SAME_BRAND: '同品牌', SAME_CATEGORY: '同分類', BOUGHT_TOGETHER: '常一起買', RECENTLY_VIEWED: '最近瀏覽' }
export const EVENT_LABELS: Record<string, string> = { RELEASE: '發售', PREORDER_DEADLINE: '預購截止', PREORDER_ARRIVAL: '預估到貨' }
export const reviewStatus = (status: string) => tr(REVIEW_STATUS_LABELS[status] || status)
export const recommendationLabel = (reason: string) => tr(RECOMMENDATION_LABELS[reason] || tr('推薦'))

/** "No reviews" is never rendered as zero stars. */
export function ratingText(summary: { average: number | null; total: number } | null | undefined) {
  if (!summary || !summary.total || summary.average == null) return tr('尚無評價')
  return tr('{value} / 5（{total} 則評價）', { value: String((Number(summary.average).toFixed(1)) ?? ''), total: String((summary.total) ?? '') })
}
export const stars = (rating: number) => '★'.repeat(Math.max(0, Math.min(5, rating))) + '☆'.repeat(5 - Math.max(0, Math.min(5, rating)))
export function starRows(summary: { stars: Record<string, number>; total: number } | null | undefined) {
  return [5, 4, 3, 2, 1].map(n => {
    const count = Number(summary?.stars?.[n] ?? summary?.stars?.[String(n)] ?? 0)
    return { stars: n, count, percent: summary?.total ? Math.round(count * 100 / summary.total) : 0 }
  })
}

export const MAX_REVIEW_IMAGES = 3, MAX_REVIEW_IMAGE_BYTES = 5 * 1024 * 1024
/** Client-side pre-check only; the server decodes and re-encodes every image. */
export function reviewImageError(file: { name: string; size: number; type: string }, existing: number) {
  if (existing >= MAX_REVIEW_IMAGES) return tr('每則評價最多 3 張圖片。')
  if (!['image/png', 'image/jpeg'].includes(file.type)) return tr('只接受 PNG 或 JPEG 圖片。')
  if (file.size > MAX_REVIEW_IMAGE_BYTES) return tr('圖片不可超過 5 MB。')
  return ''
}
export function reviewInputError(input: { rating: number; title: string; body: string }) {
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) return tr('請選擇 1–5 顆星。')
  if (!input.title.trim() || input.title.trim().length > 60) return tr('標題需為 1–60 字。')
  const body = input.body.trim().length
  if (body < 10 || body > 2000) return tr('內容需為 10–2000 字。')
  return ''
}

/** All-day `end` is exclusive (iCalendar style); the inclusive last day is one calendar day earlier. */
export function lastDay(end: string) {
  const [y, m, d] = end.slice(0, 10).split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d - 1))
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`
}
/** Calendar: month-only events never get an invented day. */
export function eventDateText(e: { start: string | null; end: string | null; allDay: boolean; monthOnly: boolean; month: string | null; estimated: boolean }) {
  const day = (v: string) => v.slice(0, 10).replace(/-/g, '/')
  let text: string
  if (e.monthOnly && e.month) text = tr('{month}（日期未定）', { month: calendarMonth(e.month) })
  else if (!e.start) text = tr('日期未定')
  else if (e.allDay && e.end && lastDay(e.end) > e.start.slice(0, 10)) text = `${day(e.start)} ～ ${day(lastDay(e.end))}`
  else if (e.allDay) text = day(e.start)
  else text = new Date(e.start).toLocaleString(uiLocale(), { timeZone: 'Asia/Taipei', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
  return e.estimated ? tr('{date}（預估）', { date: text }) : text
}
export function calendarMonth(value: string) {
  const [year, month] = value.split('-')
  return tr('{year} 年 {month} 月', { year: year || '', month: month || '' })
}
export function groupByMonth<T extends { start: string | null; month: string | null }>(events: T[]) {
  const groups = new Map<string, T[]>()
  for (const e of events) {
    const key = e.month || (e.start ? e.start.slice(0, 7) : '未定')
    groups.set(key, [...(groups.get(key) || []), e])
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, items]) => ({ month, items }))
}
export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + delta, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}
export const isAiConcept = (p: { contentOrigin?: string | null; description?: string | null } | null | undefined) =>
  p?.contentOrigin === 'AI_CONCEPT' || !!p?.description?.startsWith('AI 生成概念圖｜展示商品')
