import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MAINTENANCE_CODE, MaintenanceError, clearMaintenance, displaySeconds, isMaintenance, isMaintenanceError, maintenance, noteMaintenance, noteWriteSucceeded, writeBlocked } from '../src/utils/maintenance.ts'
import en from '../src/i18n/en.ts'
import ja from '../src/i18n/ja.ts'

const keys: Record<string, string> = JSON.parse(readFileSync(new URL('../src/i18n/messages.ts', import.meta.url), 'utf8').split('messageKeys: Record<string, string> = ')[1]!)
const body = (retry?: number) => ({ code: 1, errorCode: MAINTENANCE_CODE, message: '系統維護中', data: retry === undefined ? undefined : { retryAfterSeconds: retry } })

test('only a 503 with MAINTENANCE_READ_ONLY is maintenance', () => {
  assert.equal(isMaintenance(503, body(300)), true)
  assert.equal(isMaintenance(503, { code: 1, message: 'gateway' }), false)
  assert.equal(isMaintenance(500, body(300)), false)
  assert.equal(isMaintenance(503, undefined), false)
})

test('display window follows Retry-After but is capped to a 60-second probe', () => {
  assert.equal(displaySeconds(body(2700)), 60, 'a long CD TTL does not keep the banner for 45 minutes')
  assert.equal(displaySeconds(body(30)), 30)
  assert.equal(displaySeconds(body(), '20'), 20, 'header used when the body has no value')
  assert.equal(displaySeconds(body()), 60)
  assert.equal(displaySeconds(body(1)), 1, 'a short Retry-After is not stretched')
  assert.equal(displaySeconds(body(30), '10'), 10, 'the shorter of body and header wins')
  assert.equal(displaySeconds(body(), '0'), 0, 'zero means retry now')
})

test('banner state: set by a refused write, cleared by a successful write, not by a read', () => {
  clearMaintenance()
  noteMaintenance(body(300))
  assert.equal(maintenance.active, true)
  assert.ok(maintenance.until > Date.now())
  noteWriteSucceeded('get')
  assert.equal(maintenance.active, true, 'a read says nothing about writes')
  noteWriteSucceeded('post')
  assert.equal(maintenance.active, false)
  clearMaintenance()
})

test('banner text exists in en and ja', () => {
  for (const zh of ['系統維護中，請稍後', '目前暫停資料異動，瀏覽不受影響；請稍後再送出。']) {
    const key = keys[zh]
    assert.ok(key, zh)
    assert.ok((en as Record<string, string>)[key!], 'en ' + zh)
    assert.ok((ja as Record<string, string>)[key!], 'ja ' + zh)
  }
})

test('writes are refused locally while the banner shows; reads are not', () => {
  clearMaintenance()
  assert.equal(writeBlocked('post'), false)
  noteMaintenance(body(30))
  assert.equal(writeBlocked('post'), true)
  assert.equal(writeBlocked('get'), false)
  clearMaintenance()
  noteMaintenance(body(0))
  assert.equal(maintenance.active, false, 'Retry-After 0 does not show the banner')
})

test('maintenance errors are recognised so route guards keep the session', () => {
  assert.equal(isMaintenanceError(new MaintenanceError()), true)
  assert.equal(isMaintenanceError({ errorCode: MAINTENANCE_CODE }), true)
  assert.equal(isMaintenanceError({ response: { status: 503, data: body(10) } }), true)
  assert.equal(isMaintenanceError({ response: { status: 401, data: {} } }), false)
  assert.equal(isMaintenanceError(new Error('x')), false)
})
