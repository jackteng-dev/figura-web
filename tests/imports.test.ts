import { test } from 'node:test'
import assert from 'node:assert/strict'
import { IMPORT_MAX_BYTES, importFileError, businessPeriod, reportValue, reportColumnLabel, reportSources } from '../src/utils/imports.ts'

test('匯入在送出前核對 CSV/XLSX 與 2 MB 邊界', () => {
 for (const name of ['a.csv', 'A.CSV', 'a.xlsx', 'A.XLSX']) {
  assert.equal(importFileError({ name, size: 1 }), '')
  assert.equal(importFileError({ name, size: IMPORT_MAX_BYTES }), '')
  for (const size of [0, -1, IMPORT_MAX_BYTES + 1, NaN, Infinity, 0.5]) assert.notEqual(importFileError({ name, size }), '')
 }
 for (const name of ['a.xls', 'a.xlsm', 'a.csv.exe', 'csv', '']) assert.notEqual(importFileError({ name, size: 10 }), '')
})
test('期間起含迄不含、台北時間、最長 366 天，拒絕無效日曆日期', () => {
 assert.deepEqual(businessPeriod('2024-01-01T00:00', '2025-01-01T00:00'), { from: '2024-01-01T00:00:00+08:00', to: '2025-01-01T00:00:00+08:00' })
 assert.doesNotThrow(() => businessPeriod('2024-02-29T00:00', '2024-02-29T00:01'))
 for (const [from, to] of [['', ''], ['2026-01-01T00:00', '2026-01-01T00:00'], ['2026-02-01T00:00', '2026-01-01T00:00'], ['2024-01-01T00:00', '2025-01-01T00:01'], ['2026-02-30T00:00', '2026-03-03T00:00'], ['2026-01-01T24:00', '2026-01-03T00:00'], ['2026-01-01', '2026-01-03'], ['2026-01-01T00:60', '2026-01-03T00:00']]) assert.throws(() => businessPeriod(from!, to!))
})
test('缺漏數值與真實的零分開呈現，不把缺漏當零', () => {
 for (const value of [null, undefined, NaN, Infinity]) assert.equal(reportValue(value), '—')
 assert.equal(reportValue(null, 'averageFirstDays'), '資料不足')
 assert.equal(reportValue(0), '0')
 assert.equal(reportValue(0, 'mockRepurchaseRate'), '0%')
 assert.equal(reportValue(null, 'testRepurchaseRate'), '—')
 assert.equal(reportValue(0.125, 'shortageRatio'), '12.5%')
 assert.equal(reportValue('REVIEW_REFUND'), '核對退款')
})
test('付款來源欄各自標示模擬、綠界測試與真實', () => {
 assert.deepEqual(reportSources, { mock: '模擬', test: '綠界測試', real: '真實' })
 assert.equal(reportColumnLabel('mockRevenueTwd'), '模擬／營收（TWD）')
 assert.equal(reportColumnLabel('testPaidGroups'), '綠界測試／付款群組數')
 assert.equal(reportColumnLabel('realAmountTwd'), '真實／金額（TWD）')
 assert.equal(reportColumnLabel('averageCompleteDays'), '全部收齊平均天數')
 assert.equal(reportColumnLabel('futureColumn'), 'futureColumn')
})
import { businessReportsAnchor, businessReportsPath, BUSINESS_REPORTS_PATH } from '../src/utils/imports.ts'
test('任一報表或匯出權限都能進入營運報表頁，選單只出現一次', () => {
 assert.equal(businessReportsAnchor(['reports.conversion', 'exports.products']), 'reports.conversion')
 assert.equal(businessReportsAnchor(['exports.products']), 'exports.products')
 assert.equal(businessReportsAnchor(['imports.list']), undefined)
 const anchor = businessReportsAnchor(['reports.repurchase', 'reports.refunds'])
 assert.equal(businessReportsPath('reports.repurchase', anchor, '/admin/business-reports'), BUSINESS_REPORTS_PATH)
 assert.equal(businessReportsPath('reports.refunds', anchor, ''), '')
 assert.equal(businessReportsPath('imports.list', anchor, '/admin/imports'), '/admin/imports')
})
