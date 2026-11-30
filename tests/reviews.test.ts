import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ratingText, starRows, stars, reviewImageError, reviewInputError, eventDateText, lastDay, groupByMonth, shiftMonth, isAiConcept, recommendationLabel, reviewStatus } from '../src/utils/reviews.ts'

test('沒有評價時顯示「尚無評價」，不顯示 0 星', () => {
 assert.equal(ratingText(null), '尚無評價')
 assert.equal(ratingText({ average: null, total: 0 }), '尚無評價')
 assert.equal(ratingText({ average: 4.25, total: 4 }), '4.3 / 5（4 則評價）')
 const rows = starRows({ stars: { '5': 3, '1': 1 }, total: 4 })
 assert.deepEqual(rows.map(r => r.count), [3, 0, 0, 0, 1]); assert.equal(rows[0].percent, 75)
 assert.equal(stars(4), '★★★★☆')
})
test('評價輸入與圖片前端檢查對齊伺服器限制', () => {
 assert.equal(reviewInputError({ rating: 5, title: '好', body: '這是一則超過十個字的評價內容' }), '')
 assert.match(reviewInputError({ rating: 0, title: '好', body: '這是一則超過十個字的評價內容' }), /1–5/)
 assert.match(reviewInputError({ rating: 5, title: ' ', body: '這是一則超過十個字的評價內容' }), /標題/)
 assert.match(reviewInputError({ rating: 5, title: '好', body: '太短' }), /10–2000/)
 assert.equal(reviewImageError({ name: 'a.png', size: 1000, type: 'image/png' }, 0), '')
 assert.match(reviewImageError({ name: 'a.gif', size: 1000, type: 'image/gif' }, 0), /PNG/)
 assert.match(reviewImageError({ name: 'a.jpg', size: 5 * 1024 * 1024 + 1, type: 'image/jpeg' }, 0), /5 MB/)
 assert.match(reviewImageError({ name: 'a.jpg', size: 10, type: 'image/jpeg' }, 3), /3 張/)
})
test('行事曆：只有月份的發售不捏造日期，預估標示清楚', () => {
 const base = { allDay: true, monthOnly: false, month: null, estimated: false }
 assert.equal(eventDateText({ ...base, start: null, end: null, monthOnly: true, month: '2026-12' }), '2026 年 12 月（日期未定）')
 // all-day end is exclusive: a single day collapses, ranges show the inclusive last day
 assert.equal(eventDateText({ ...base, start: '2026-12-05', end: '2026-12-06' }), '2026/12/05')
 assert.equal(eventDateText({ ...base, start: '2027-01-10', end: '2027-01-21', estimated: true }), '2027/01/10 ～ 2027/01/20（預估）')
 assert.equal(lastDay('2027-03-01'), '2027-02-28')
 assert.equal(lastDay('2028-01-01T00:00:00'), '2027-12-31')
 const groups = groupByMonth([{ start: '2027-01-10', month: null }, { start: null, month: '2026-12' }, { start: '2026-12-01', month: null }])
 assert.deepEqual(groups.map(g => [g.month, g.items.length]), [['2026-12', 2], ['2027-01', 1]])
 assert.equal(shiftMonth('2026-12', 1), '2027-01'); assert.equal(shiftMonth('2026-01', -1), '2025-12')
})
test('AI 概念商品不開放評價，標籤對應', () => {
 assert.equal(isAiConcept({ contentOrigin: 'AI_CONCEPT' }), true)
 assert.equal(isAiConcept({ contentOrigin: 'REAL', description: 'AI 生成概念圖｜展示商品 xx' }), true)
 assert.equal(isAiConcept({ contentOrigin: 'REAL', description: '一般商品' }), false)
 assert.equal(recommendationLabel('BOUGHT_TOGETHER'), '常一起買'); assert.equal(reviewStatus('PENDING'), '審核中')
})
