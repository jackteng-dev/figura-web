import test from 'node:test'
import assert from 'node:assert/strict'
import { noticeLabel, noticeMessage, noticePeriod, noticeTarget } from '../src/utils/inboxDisplay.ts'

test('security overrides the generic order category and unknown notices stay neutral', () => {
  assert.equal(noticeLabel('SECURITY_LOGIN_NEW_DEVICE', 'ORDER'), '帳號安全')
  assert.equal(noticeLabel('SECURITY_MFA_DISABLED', 'SECURITY'), '帳號安全')
  assert.equal(noticeLabel('PAYMENT', 'ORDER'), '訂單')
  assert.equal(noticeLabel('NEW', 'PRODUCT'), '商品提醒')
  assert.equal(noticeLabel('NEW', 'OTHER'), '系統通知')
})
test('strip only a redundant timestamp on security messages', () => {
  const text = '2026-01-10T12:45:00.123456｜Chrome'
  assert.equal(noticeMessage('SECURITY_LOGIN_NEW_DEVICE', text), 'Chrome')
  assert.equal(noticeMessage('ORDER', text), text)
  assert.equal(noticeMessage('SECURITY_MFA_DISABLED', 'Updated'), 'Updated')
})

test('inbox sections use calendar days across year boundaries', () => {
  const now = new Date(2026, 0, 1, 0, 5)
  assert.equal(noticePeriod('2026-01-01T00:01:00', now), '今天')
  assert.equal(noticePeriod('2025-12-31T23:58:00', now), '昨天')
  assert.equal(noticePeriod('2025-12-30T23:59:00', now), '更早')
})
test('shopping and personal notices route to the relevant area', () => {
  const n = { kind: 'ORDER_PLACED', productId: null, orderId: null, preorderOrderId: null }
  assert.equal(noticeTarget(n), null)
  assert.equal(noticeTarget({ ...n, orderId: 'abc' }), '/shop/my-orders')
  assert.equal(noticeTarget({ ...n, preorderOrderId: 'abc' }), '/shop/preorder-orders')
  assert.equal(noticeTarget({ ...n, productId: 'abc' }), '/shop/products/abc')
  assert.equal(noticeTarget({ ...n, kind: 'SECURITY_LOGIN_NEW_DEVICE' }), '/shop/account/security')
  assert.equal(noticeTarget({ ...n, kind: 'SHIPMENT_EXCEPTION' }), '/shop/shipments')
  assert.equal(noticeLabel('LOYALTY_POINTS', 'ORDER'), '優惠活動')
  assert.equal(noticeLabel('PROMOTION_NEW', 'ORDER'), '優惠活動')
})
