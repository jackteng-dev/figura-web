import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canPoAction, costText, rateText, stockLabel } from '../src/utils/stock.ts'

test('採購單審核者必須和建立者不同', () => {
 assert.equal(canPoAction({ status: 'SUBMITTED', createdBy: 7 }, 'approve', 7), false)
 assert.equal(canPoAction({ status: 'SUBMITTED', createdBy: 7 }, 'approve', 8), true)
 assert.equal(canPoAction({ status: 'SUBMITTED', createdBy: 7 }, 'approve', undefined), false)
 assert.equal(canPoAction({ status: 'DRAFT', createdBy: 7 }, 'approve', 8), false)
})
test('採購單狀態對應的可用操作', () => {
 assert.equal(canPoAction({ status: 'DRAFT', createdBy: 1 }, 'submit', 1), true)
 assert.equal(canPoAction({ status: 'APPROVED', createdBy: 1 }, 'submit', 1), false)
 for (const s of ['DRAFT', 'SUBMITTED'] as const) assert.equal(canPoAction({ status: s, createdBy: 1 }, 'cancel', 2), true)
 for (const s of ['APPROVED', 'PARTIAL', 'RECEIVED', 'CLOSED'] as const) assert.equal(canPoAction({ status: s, createdBy: 1 }, 'cancel', 2), false)
 assert.equal(canPoAction({ status: 'RECEIVED', createdBy: 1 }, 'close', 2), true)
 assert.equal(canPoAction({ status: 'PARTIAL', createdBy: 1 }, 'close', 2), false)
})
test('成本未知顯示文字，不顯示 0', () => {
 assert.equal(costText(null), '成本未知')
 assert.equal(costText(undefined), '成本未知')
 assert.match(costText(0), /0/)
 assert.equal(rateText(null), '—')
 assert.equal(stockLabel('QUARANTINE'), '隔離倉')
 assert.equal(stockLabel('UNKNOWN_X'), 'UNKNOWN_X')
})
