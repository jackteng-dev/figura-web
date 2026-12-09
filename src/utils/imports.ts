import { uiLocale, tr } from '../i18n/text.ts'
export const IMPORT_MAX_BYTES = 2 * 1024 * 1024
export function importFileError(file: { name: string; size: number }): string {
 if (!/\.(csv|xlsx)$/i.test(file.name)) return tr('僅支援 .csv 或 .xlsx 檔案。')
 if (!Number.isSafeInteger(file.size) || file.size < 1 || file.size > IMPORT_MAX_BYTES) return tr('檔案須為 1 byte 至 2 MB。')
 return ''
}

/** Explicit Taipei wall time, [from,to). Reject normalized invalid dates such as February 30. */
export function businessPeriod(from: string, to: string): { from: string; to: string } {
 const parse = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return NaN
  const wall = new Date(value + ':00Z')
  return Number.isFinite(+wall) && wall.toISOString().slice(0, 16) === value ? +wall : NaN
 }
 const duration = parse(to) - parse(from)
 if (!Number.isFinite(duration) || duration <= 0 || duration > 366 * 86400000) throw new Error(tr('期間需有效、遞增且不超過 366 天（起含迄不含，台北時間）。'))
 return { from: from + ':00+08:00', to: to + ':00+08:00' }
}

export const reportSources = { mock: '模擬', test: '綠界測試', real: '真實' } as const
const labels: Record<string, string> = {
 id: '編號', name: '名稱', payingCustomers: '付款顧客數', repeatCustomers: '回購顧客數', repurchaseRate: '回購率',
 createdGroups: '建立結帳群組數', paidGroups: '付款群組數', refundedGroups: '退款群組數', conversionRate: '付款轉換率',
 revenueTwd: '營收（TWD）', redemptionCount: '使用紀錄數', useCount: '已使用次數', reservedCount: '保留次數',
 discountTwd: '淨折抵金額（TWD）', grossDiscountTwd: '原折抵金額（TWD）', releasedCount: '取消／釋放次數', reversedCount: '折抵沖回次數',
 capacity: '配額', paidQuantity: '已付款數量', receivedQuantity: '到貨數量', shippedQuantity: '已出貨數量', refundQuantity: '退款數量', achievementRate: '達成率',
 reason: '退款原因', count: '筆數', amountTwd: '金額（TWD）', approvedOrders: '已審核採購單', receivedOrders: '已開始收貨採購單', completedOrders: '已收齊採購單',
 averageFirstDays: '首次收貨平均天數', longestFirstDays: '首次收貨最長天數', averageCompleteDays: '全部收齊平均天數', longestCompleteDays: '全部收齊最長天數',
 shortageRatio: '短少比例', defectiveRatio: '瑕疵比例'
}
export function reportColumnLabel(key: string): string {
 for (const [source, label] of Object.entries(reportSources)) {
  if (key.startsWith(source) && /^[A-Z]/.test(key.slice(source.length))) {
   const metric = key.slice(source.length)
   return tr('{source}／{metric}', { source: tr(label), metric: tr(labels[metric[0]!.toLowerCase() + metric.slice(1)] || metric) })
  }
 }
 return tr(labels[key] || key)
}
export function reportValue(value: unknown, key = ''): string {
 if (value === null || value === undefined) return /Days$/.test(key) ? tr('資料不足') : '—'
 if (typeof value === 'number') {
  if (!Number.isFinite(value)) return '—'
  return /Rate$|Ratio$/.test(key) ? (value * 100).toLocaleString(uiLocale(), { maximumFractionDigits: 2 }) + '%' : value.toLocaleString(uiLocale(), { maximumFractionDigits: 6 })
 }
 if (typeof value === 'boolean') return value ? tr('是') : tr('否')
 const label = ({ ORDER_REFUND: '訂單退款', REVIEW_REFUND: '核對退款', RETURN_REFUND: '退貨退款' } as Record<string, string>)[String(value)]
 return label ? tr(label) : String(value)
}
export const importTypes = { INVENTORY_ADJUST: '庫存調整', SKU_PRICE: 'SKU 價格', SUPPLIER_ITEM: '供應品項', PROMOTION_CODE: '優惠碼' } as const
export function importStatus(value: string): string {
 return tr(({ UPLOADED: '已上傳', VALIDATED: '已驗證', QUEUED: '排程中', RUNNING: '執行中', COMPLETED: '已完成', COMPLETED_WITH_ERRORS: '完成但有錯誤', CANCELLED: '已取消', VALID: '驗證通過', INVALID: '驗證失敗', PENDING: '待執行', DONE: '已完成', FAILED: '執行失敗', SKIPPED: '已略過' } as Record<string, string>)[value] || value)
}

/** V39 grants are independently assignable: the shared /admin/business-reports page is anchored on the
 * first report/export read permission the user holds, so any one of them reaches the page and menu. */
export const BUSINESS_REPORT_CODES = ['reports.repurchase', 'reports.conversion', 'reports.promotions', 'reports.preorders', 'reports.refunds', 'reports.supplier-lead-time',
 'exports.products', 'exports.inventory', 'exports.orders', 'exports.promotion-redemptions'] as const
export const BUSINESS_REPORTS_PATH = '/admin/business-reports'
export function businessReportsAnchor(codes: string[]) { return BUSINESS_REPORT_CODES.find(code => codes.includes(code)) }
export function businessReportsPath(code: string, anchor: string | undefined, fallback: string) {
 if (!(BUSINESS_REPORT_CODES as readonly string[]).includes(code)) return fallback
 return code === anchor ? BUSINESS_REPORTS_PATH : ''
}
