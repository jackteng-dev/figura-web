import { uiLocale, tr } from '../i18n/text.ts'
import type { PromotionWrite, PromotionDetail, PromotionPricing, Coupon } from '../api/promotions'

export const promotionKinds = { AMOUNT_OFF: '固定折抵', PERCENT_OFF: '百分比折抵', TIERED: '階梯滿額折', FREE_SHIPPING: '免運', MULTI_BUY: '多件折扣', BUY_X_GET_Y: '買 X 送 Y', BUNDLE: '組合優惠', SALE_PRICE: '限時特價' }
export const promotionStatuses = { DRAFT: '草稿', SCHEDULED: '尚未開始', ACTIVE: '進行中', PAUSED: '已暫停', ENDED: '已結束' }
export const couponStatuses = { AVAILABLE: '可使用', RESERVED: '訂單保留中', USED: '已使用', REVOKED: '已撤銷', EXPIRED: '已過期' }
export const splitIds = (text: string) => [...new Set(text.split(/[\s,，]+/).map(s => s.trim()).filter(Boolean))]
export const validId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)
export const validCode = (code: string) => /^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$/.test(code)
export function checkoutQuery(method: string, strategy: string, codes: string[] = [], coupons: string[] = [], pointsToUse?: number, creditToUse?: number,
  direct?: { productId?: string; skuId?: string; batchId?: string; quantity: number }) {
  const query = new URLSearchParams({ shippingMethod: method, deliveryStrategy: strategy })
  codes.forEach(code => query.append('couponCodes', code))
  coupons.forEach(id => query.append('couponIds', id))
  if (pointsToUse !== undefined) query.set('pointsToUse', String(pointsToUse))
  if (creditToUse !== undefined) query.set('creditToUse', String(creditToUse))
  // 直接購買：只報價這一個品項（不讀購物車）
  if (direct) {
    if (direct.batchId) query.set('batchId', direct.batchId)
    else { query.set('productId', direct.productId || ''); query.set('skuId', direct.skuId || '') }
    query.set('quantity', String(direct.quantity))
  }
  return query.toString()
}
/** 僅格式化後端金額，不在客戶端重新計算結帳折扣或總額。 */
export function promotionLines(pricing: PromotionPricing) {
  return pricing.applied.map(p => ({ label: p.name + (p.code ? `（${p.code}）` : ''), amountTwd: p.goodsDiscountTwd + p.shippingDiscountTwd }))
}
export function couponTab(c: Pick<Coupon, 'status'>): 'available' | 'used' | 'expired' {
  return c.status === 'USED' ? 'used' : c.status === 'EXPIRED' || c.status === 'REVOKED' ? 'expired' : 'available'
}
export const promotionTime = (value: string) => new Intl.DateTimeFormat(uiLocale(), { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Taipei' }).format(new Date(value))
export function promotionWrite(d: PromotionDetail): PromotionWrite {
  const s = d.summary
  return { requestId: '', expectedVersion: s.version, name: s.name, description: d.description, kind: s.kind, triggerMode: s.triggerMode,
    audience: s.audience as PromotionWrite['audience'], scope: s.scope as PromotionWrite['scope'], startsAt: s.startsAt, endsAt: s.endsAt,
    amountTwd: d.amountTwd, percent: d.percent, tiers: d.tiers || [], buy: d.buy, get: d.get, bundleProductIds: d.bundleProductIds || [], salePrices: d.salePrices || [], targets: d.targets,
    minSubtotalTwd: d.minSubtotalTwd, maxDiscountTwd: d.maxDiscountTwd, stackable: d.stackable, priority: d.priority, couponValidDays: d.couponValidDays,
    totalLimit: s.totalLimit, perCustomerLimit: d.perCustomerLimit, issueLimit: s.issueLimit, budgetTwd: s.budgetTwd }
}
/** 清除切換種類後不再適用的欄位；不把 UI 狀態或伺服器回應欄位送到 strict DTO。 */
export function cleanPromotionWrite(input: PromotionWrite): PromotionWrite {
  const p: PromotionWrite = JSON.parse(JSON.stringify(input))
  if (!['AMOUNT_OFF', 'BUNDLE'].includes(p.kind)) delete p.amountTwd
  if (p.kind !== 'PERCENT_OFF') delete p.percent
  if (!['TIERED', 'MULTI_BUY'].includes(p.kind)) delete p.tiers
  if (p.kind !== 'BUY_X_GET_Y') { delete p.buy; delete p.get }
  if (p.kind !== 'BUNDLE') delete p.bundleProductIds
  if (p.kind !== 'SALE_PRICE') delete p.salePrices
  if (p.triggerMode !== 'CLAIM') { delete p.issueLimit; delete p.couponValidDays }
  if (p.triggerMode !== 'CODE' || p.expectedVersion !== undefined) delete p.codes
  if (p.audience !== 'TIER') delete p.tierIds
  return p
}
export function validatePromotion(p: PromotionWrite): string[] {
  const errors: string[] = []
  const int = (n: unknown, min: number, max: number) => typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max
  if (!p.name.trim() || p.name.length > 80) errors.push(tr('活動名稱需為 1–80 字'))
  if ((p.description?.length || 0) > 500) errors.push(tr('說明最多 500 字'))
  const start = new Date(p.startsAt), end = new Date(p.endsAt), limit = new Date(p.startsAt); limit.setUTCFullYear(limit.getUTCFullYear() + 2)
  if (!Number.isFinite(+start) || !Number.isFinite(+end) || end <= start || end > limit) errors.push(tr('活動結束須晚於開始，期間最長兩年'))
  if (p.audience === 'TIER' && (!p.tierIds?.length || p.tierIds.length > 20 || p.tierIds.some(id => !validId(id)))) errors.push(tr('請選擇 1–20 個適用會員等級'))
  if (['AMOUNT_OFF', 'BUNDLE'].includes(p.kind) && !int(p.amountTwd, 1, 99999999)) errors.push(tr('請輸入有效折抵金額'))
  if (p.kind === 'PERCENT_OFF' && !int(p.percent, 1, 99)) errors.push(tr('折抵百分比為 1–99%'))
  if (['TIERED', 'MULTI_BUY'].includes(p.kind)) {
    const tiers = p.tiers || []
    if (!tiers.length || tiers.length > 10) errors.push(tr('請設定 1–10 個級距'))
    tiers.forEach((t, i) => {
      const prev = tiers[i - 1]
      if (!int(t.threshold, p.kind === 'MULTI_BUY' ? 2 : 1, p.kind === 'MULTI_BUY' ? 100 : 99999999) || !int(t.value, 1, p.kind === 'MULTI_BUY' ? 99 : 99999999)
        || (prev && (prev.threshold >= t.threshold || prev.value >= t.value)) || (p.kind === 'TIERED' && t.value >= t.threshold)) errors.push(tr('級距門檻與折抵須遞增，滿額折抵須小於門檻；多件為 2–100 件、1–99%'))
    })
  }
  if (p.kind === 'BUY_X_GET_Y' && (!int(p.buy, 1, 20) || !int(p.get, 1, 20))) errors.push(tr('買與送各為 1–20 件'))
  if (p.kind === 'BUNDLE' && ((p.bundleProductIds?.length || 0) < 2 || (p.bundleProductIds?.length || 0) > 10 || new Set(p.bundleProductIds).size !== p.bundleProductIds?.length || p.bundleProductIds?.some(id => !validId(id)))) errors.push(tr('組合需 2–10 個不同商品 UUID'))
  if (p.kind === 'SALE_PRICE') {
    if (p.triggerMode !== 'AUTO') errors.push(tr('限時特價只能自動套用'))
    const rows = p.salePrices || []
    if (!rows.length || rows.length > 200 || new Set(rows.map(r => r.skuId)).size !== rows.length || rows.some(r => !validId(r.skuId) || !int(r.priceTwd, 1, 99999999))) errors.push(tr('請設定不重複的 SKU UUID 與特價（原價由伺服器核對）'))
  }
  for (const [key, ids] of Object.entries(p.targets || {}) as [string, string[]][]) if (ids && (ids.length > (['brandIds', 'workIds', 'categoryIds'].includes(key) ? 50 : 200) || ids.some(id => !validId(id)))) errors.push(tr('適用與排除對象請輸入有效 UUID，且不可超過上限'))
  if (p.triggerMode === 'CODE' && !p.expectedVersion && (!p.codes?.length || p.codes.length > 20 || p.codes.some(c => !validCode(c)))) errors.push(tr('建立優惠碼活動需 1–20 個有效優惠碼（3–32 碼英數字、_、-）'))
  const ranges: [keyof PromotionWrite, number, number][] = [['minSubtotalTwd', 0, 99999999], ['maxDiscountTwd', 1, 99999999], ['priority', 0, 10000], ['totalLimit', 1, 10000000], ['perCustomerLimit', 1, 1000], ['budgetTwd', 1, 9999999999]]
  if (p.triggerMode === 'CLAIM') ranges.push(['couponValidDays', 1, 365], ['issueLimit', 1, 10000000])
  for (const [key, min, max] of ranges) if (p[key] != null && !int(p[key], min, max)) errors.push(tr('{key} 需為 {min}–{max} 的整數', { key: String((key) ?? ''), min: String((min) ?? ''), max: String((max) ?? '') }))
  return [...new Set(errors)]
}
