import test from 'node:test'
import assert from 'node:assert/strict'
import { audienceLabel, discountLabel, remainingLabel } from '../src/utils/offerDisplay.ts'

test('百分比折抵轉為台灣折數，不影響報價', () => {
  assert.equal(discountLabel(5), '95 折')
  assert.equal(discountLabel(10), '9 折')
  assert.equal(discountLabel(95), '0.5 折')
})
test('活動剩餘時間以伺服器提供的截止時間為準', () => {
  const end = '2027-01-01T08:00:00+08:00'
  const now = Date.parse('2027-01-01T00:00:00Z')
  assert.equal(remainingLabel(end, now - 86400000), '剩 1 天')
  assert.equal(remainingLabel(end, now - 3600000), '剩 1 小時')
  assert.equal(remainingLabel(end, now - 1000), '剩 1 分鐘')
  assert.equal(remainingLabel(end, now), '已結束')
})
test('不把生日、等級與其他受限活動顯示為所有會員', () => {
  assert.equal(audienceLabel('BIRTHDAY'), '當月壽星')
  assert.equal(audienceLabel('TIER'), '指定會員等級')
  assert.notEqual(audienceLabel('OTHER'), audienceLabel('ALL'))
})
