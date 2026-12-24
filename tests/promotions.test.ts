import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { checkoutQuery, promotionLines, validatePromotion, cleanPromotionWrite, couponTab, promotionWrite } from '../src/utils/promotions.ts'
import type { PromotionWrite, PromotionDetail } from '../src/api/promotions.ts'

const id = '00000000-0000-0000-0000-000000000001'
const other = '00000000-0000-0000-0000-000000000002'
const base = (): PromotionWrite => ({ requestId: id, name: '夏日優惠', kind: 'AMOUNT_OFF', triggerMode: 'AUTO', amountTwd: 100, startsAt: '2026-12-01T00:00:00+08:00', endsAt: '2027-01-01T00:00:00+08:00' })
test('報價 query 以重複參數傳送優惠碼與會員券，保留原操作內容', () => {
 const q = new URLSearchParams(checkoutQuery('CVS', 'COMBINED', ['SUMMER', 'HELLO_10', 'SAVE-20'], [id, other]))
 assert.deepEqual(q.getAll('couponCodes'), ['SUMMER', 'HELLO_10', 'SAVE-20'])
 assert.deepEqual(q.getAll('couponIds'), [id, other])
 assert.equal(q.get('shippingMethod'), 'CVS'); assert.equal(q.get('deliveryStrategy'), 'COMBINED')
 assert.equal(checkoutQuery('HOME', 'SPLIT'), 'shippingMethod=HOME&deliveryStrategy=SPLIT')
})
test('優惠明細只格式化伺服器分攤，不推導報價總額', () => {
 assert.deepEqual(promotionLines({ applied: [{ promotionId: id, name: '夏日優惠', kind: 'AMOUNT_OFF', code: 'HELLO', couponId: null, goodsDiscountTwd: 90, shippingDiscountTwd: 60 }], rejected: [], discountTwd: 150 }), [{ label: '夏日優惠（HELLO）', amountTwd: 150 }])
 assert.deepEqual(promotionLines({ applied: [], rejected: [], discountTwd: 0 }), [])
})
test('八種優惠的必要欄位與級距驗證', () => {
 const variants: PromotionWrite[] = [base(), { ...base(), kind: 'PERCENT_OFF', percent: 10 }, { ...base(), kind: 'TIERED', tiers: [{ threshold: 1000, value: 100 }, { threshold: 2000, value: 200 }] }, { ...base(), kind: 'FREE_SHIPPING' }, { ...base(), kind: 'MULTI_BUY', tiers: [{ threshold: 2, value: 10 }, { threshold: 3, value: 20 }] }, { ...base(), kind: 'BUY_X_GET_Y', buy: 2, get: 1 }, { ...base(), kind: 'BUNDLE', bundleProductIds: [id, other] }, { ...base(), kind: 'SALE_PRICE', salePrices: [{ skuId: id, priceTwd: 90 }] }]
 for (const p of variants) assert.deepEqual(validatePromotion(p), [], p.kind)
 for (const p of [{ ...base(), kind: 'PERCENT_OFF', percent: 100 }, { ...base(), kind: 'TIERED', tiers: [{ threshold: 100, value: 100 }] }, { ...base(), kind: 'MULTI_BUY', tiers: [{ threshold: 1, value: 10 }] }, { ...base(), kind: 'BUY_X_GET_Y', buy: 21, get: 0 }, { ...base(), kind: 'BUNDLE', bundleProductIds: [id, id] }, { ...base(), kind: 'SALE_PRICE', triggerMode: 'CODE' }, { ...base(), triggerMode: 'CODE', codes: [] }, { ...base(), audience: 'TIER', tierIds: [] }, { ...base(), targets: { productIds: ['invalid'] } }, { ...base(), endsAt: '2030-01-01T00:00:00Z' }] as PromotionWrite[]) assert.ok(validatePromotion(p).length, JSON.stringify(p))
})
test('切換種類不送隱藏欄位；修改不重送建立用優惠碼', () => {
 const original = { ...base(), kind: 'FREE_SHIPPING', triggerMode: 'AUTO', percent: 10, tiers: [{ threshold: 2, value: 10 }], buy: 2, get: 1, bundleProductIds: [id, other], salePrices: [{ skuId: id, priceTwd: 1 }], issueLimit: 100, couponValidDays: 30, codes: ['ABC'] } as PromotionWrite
 const clean = cleanPromotionWrite(original)
 for (const key of ['amountTwd', 'percent', 'tiers', 'buy', 'get', 'bundleProductIds', 'salePrices', 'issueLimit', 'couponValidDays', 'codes']) assert.ok(!(key in clean), key)
 assert.equal(original.percent, 10)
 assert.equal(cleanPromotionWrite({ ...base(), triggerMode: 'CODE', expectedVersion: 2, codes: ['ABC'] }).codes, undefined)
})
test('限制欄位與非法級距不可送出，選填欄位空值仍可編輯', () => {
 assert.deepEqual(validatePromotion({ ...base(), totalLimit: null, budgetTwd: null, maxDiscountTwd: null }), [])
 for (const p of [
  { ...base(), totalLimit: 0 }, { ...base(), perCustomerLimit: 1001 }, { ...base(), budgetTwd: 10000000000 },
  { ...base(), priority: -1 }, { ...base(), maxDiscountTwd: 0 }, { ...base(), minSubtotalTwd: -1 },
  { ...base(), triggerMode: 'CLAIM', couponValidDays: 366 }, { ...base(), triggerMode: 'CODE', codes: ['??'] },
  { ...base(), endsAt: base().startsAt }, { ...base(), startsAt: 'invalid' },
  { ...base(), kind: 'TIERED', tiers: [{ threshold: 1000, value: 100 }, { threshold: 2000, value: 50 }] },
  { ...base(), kind: 'SALE_PRICE', salePrices: [{ skuId: id, priceTwd: 10 }, { skuId: id, priceTwd: 20 }] }
 ] as PromotionWrite[]) assert.ok(validatePromotion(p).length, JSON.stringify(p))
})
test('保留中的券不誤標為已使用或可領取，撤銷券可在到期分類核對', () => {
 assert.equal(couponTab({ status: 'AVAILABLE' }), 'available'); assert.equal(couponTab({ status: 'RESERVED' }), 'available')
 assert.equal(couponTab({ status: 'USED' }), 'used'); assert.equal(couponTab({ status: 'EXPIRED' }), 'expired'); assert.equal(couponTab({ status: 'REVOKED' }), 'expired')
})
test('編輯 DTO 保留限制與版本，不外洩 stats、audits、summary 等未知欄位', () => {
 const d = { summary: { id, name: '優惠', version: 8, kind: 'AMOUNT_OFF', triggerMode: 'CLAIM', audience: 'ALL', scope: 'ALL', startsAt: base().startsAt, endsAt: base().endsAt, totalLimit: 9, issueLimit: 10, budgetTwd: 900 }, amountTwd: 100, couponValidDays: 30, minSubtotalTwd: 1000, perCustomerLimit: 1, targets: {}, stats: {}, audits: [] } as unknown as PromotionDetail
 const body = promotionWrite(d)
 assert.equal(body.expectedVersion, 8); assert.equal(body.budgetTwd, 900); assert.equal(body.couponValidDays, 30)
 assert.ok(!('summary' in body)); assert.ok(!('stats' in body)); assert.ok(!('audits' in body))
})
test('串接來源保留同一結帳優惠內容、未知結果快照與權限路由', () => {
 const checkout = readFileSync('src/views/shop/CustomerCheckout.vue', 'utf8')
 assert.match(checkout, /getQuote\(shipMethod.value, shipStrategy.value, couponCodes.value, couponIds.value, pointsToUse.value, creditToUse.value\)/)
 assert.match(checkout, /couponCodes: \[\.\.\.couponCodes.value\], couponIds: \[\.\.\.couponIds.value\]/)
 assert.match(checkout, /placeCheckout\(p.body\)/)
 assert.match(checkout, /quote.discountTwd/); assert.match(checkout, /quote.promotions.rejected/)
 const admin = readFileSync('src/views/ops/PromotionsAdmin.vue', 'utf8')
 assert.match(admin, /await action.run\(\)/); assert.match(admin, /expectedVersion: detail.value.summary.version/)
 for (const view of ['CustomerCoupons', 'ShopPromotions']) {
   const page = readFileSync('src/views/shop/' + view + '.vue', 'utf8')
   assert.match(page, /useOffers\(/)
   assert.match(page, /@claim="claim"/)
   assert.match(page, /@click="claim\(\)"/)
 }
 const coupons = readFileSync('src/views/shop/useOffers.ts', 'utf8')
 assert.match(coupons, /pending.value \?\?= \{ id: id!, owner: customer.profile.id, requestId: crypto.randomUUID\(\) \}/)
 assert.match(coupons, /pending.value.owner !== customer.profile.id/)
 assert.match(coupons, /claimPromotion\(pending.value.id, pending.value.requestId\)/)
 const router = readFileSync('src/router/index.ts', 'utf8')
 assert.match(router, /'promotions.list'/); assert.match(router, /permission: 'promotions.detail'/)
 assert.match(router, /path: 'promotions'.*public: true/)
})
