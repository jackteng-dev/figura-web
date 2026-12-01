import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeMfaCode, backupCodesText, canCancelDeletion, buildRiskParams, describeParams, eventLabel, riskFields } from '../src/utils/accountSecurity.ts'

test('MFA code normalization accepts TOTP and backup codes only where allowed', () => {
  assert.equal(normalizeMfaCode(' 123 456 ', false), '123456')
  assert.equal(normalizeMfaCode('12345', false), null)
  assert.equal(normalizeMfaCode('abcde-fghjk', true), 'ABCDEFGHJK')
  assert.equal(normalizeMfaCode('ABCDE-FGHJK', false), null)
  assert.equal(normalizeMfaCode('ABCDE-FGHJ1', true), null) // 1 is not in the backup alphabet
})
test('backup code text numbers every code once', () => {
  const text = backupCodesText(['AAAAA-BBBBB', 'CCCCC-DDDDD'], '2026-12-02')
  assert.match(text, /01\. AAAAA-BBBBB/); assert.match(text, /02\. CCCCC-DDDDD/); assert.match(text, /2026-12-02/)
})
test('deletion can be cancelled only while open and before the cooling period ends', () => {
  const now = Date.parse('2026-12-02T00:00:00Z')
  assert.equal(canCancelDeletion('REQUESTED', '2026-12-09T00:00:00Z', now), true)
  assert.equal(canCancelDeletion('APPROVED', '2026-12-09T00:00:00Z', now), true)
  assert.equal(canCancelDeletion('REQUESTED', '2026-12-01T00:00:00Z', now), false)
  assert.equal(canCancelDeletion('EXECUTED', '2026-12-09T00:00:00Z', now), false)
})
test('risk params mirror server validation', () => {
  const id = '0f8fad5b-d9cb-469f-a165-70867728950e'
  assert.deepEqual(buildRiskParams('PRODUCT_LIMIT', { productId: id, maxPerOrder: '2' }), { params: { productId: id, maxPerOrder: 2 } })
  assert.equal(buildRiskParams('PRODUCT_LIMIT', { productId: id }).error, '至少設定每筆或每人上限')
  assert.equal(buildRiskParams('PRODUCT_LIMIT', { productId: id, maxPerOrder: '2', windowDays: '30' }).error, '期間只適用於每人上限')
  assert.equal(buildRiskParams('PRODUCT_LIMIT', { productId: 'nope', maxPerOrder: '2' }).error, '請填寫正確的商品編號')
  assert.match(buildRiskParams('ORDER_VELOCITY', { maxOrders: '1.5', windowMinutes: '60' }).error ?? '', /整數/)
  assert.match(buildRiskParams('ORDER_VELOCITY', { maxOrders: '0', windowMinutes: '60' }).error ?? '', /介於/)
  assert.match(buildRiskParams('SHARED_ADDRESS', { maxCustomers: '3' }).error ?? '', /請填寫/)
  assert.deepEqual(buildRiskParams('NEW_ACCOUNT_HIGH_VALUE', { accountAgeDays: '7', minTotalTwd: '20000' }), { params: { accountAgeDays: 7, minTotalTwd: 20000 } })
  assert.equal(riskFields('ORDER_VELOCITY').length, 2)
})
test('labels and parameter descriptions', () => {
  assert.equal(eventLabel('LOGIN_NEW_DEVICE'), '新裝置登入'); assert.equal(eventLabel('UNKNOWN_KIND'), 'UNKNOWN_KIND')
  assert.equal(describeParams('ORDER_VELOCITY', { maxOrders: 3, windowMinutes: 60 }), '60 分鐘內最多 3 筆')
  assert.match(describeParams('PRODUCT_LIMIT', { productId: '0f8fad5b-d9cb-469f-a165-70867728950e', maxPerCustomer: 2, windowDays: 30 }), /每人 ≤ 2（30 天）/)
})
