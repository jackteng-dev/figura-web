import test from 'node:test'
import assert from 'node:assert/strict'
import { noticeLabel, noticeMessage } from '../src/utils/inboxDisplay.ts'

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
