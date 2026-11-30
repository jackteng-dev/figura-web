import { test } from 'node:test'
import assert from 'node:assert/strict'
import { preferenceGrid, preferenceLocked, sanitizeReturnTo, maskDevice, providerLabel, newestNoticeBefore } from '../src/utils/notify.ts'

test('完整偏好格：交易站內通知鎖定；促銷三通道預設關閉', () => {
  const grid = preferenceGrid()
  assert.equal(grid.length, 15)
  assert.equal(new Set(grid.map(p => p.category + '/' + p.channel)).size, 15)
  assert.ok(grid.filter(p => p.category === 'PROMOTION').every(p => !p.enabled))
  assert.ok(grid.filter(p => preferenceLocked(p.category, p.channel)).every(p => p.enabled))
  assert.equal(grid.filter(p => preferenceLocked(p.category, p.channel)).length, 2)
  assert.ok(grid.filter(p => p.channel === 'EMAIL').every(p => !p.enabled))
  assert.equal(grid.find(p => p.category === 'PRODUCT_ALERT' && p.channel === 'INBOX')?.enabled, true)
})

test('偏好保留明確選擇及舊 Email 設定，不允許關閉交易站內通知', () => {
  const input = [{ category: 'ORDER', channel: 'INBOX', enabled: false }, { category: 'PROMOTION', channel: 'PUSH', enabled: true }, { category: 'LOYALTY', channel: 'PUSH', enabled: false }] as const
  const grid = preferenceGrid(input, { emailEnabled: true, orderUpdates: true, productAlerts: false })
  assert.equal(grid.find(p => p.category === 'ORDER' && p.channel === 'INBOX')?.enabled, true)
  assert.equal(grid.find(p => p.category === 'PROMOTION' && p.channel === 'PUSH')?.enabled, true)
  assert.equal(grid.find(p => p.category === 'LOYALTY' && p.channel === 'PUSH')?.enabled, false)
  assert.equal(grid.find(p => p.category === 'ORDER' && p.channel === 'EMAIL')?.enabled, true)
  assert.equal(grid.find(p => p.category === 'PRODUCT_ALERT' && p.channel === 'EMAIL')?.enabled, false)
  assert.equal(grid.find(p => p.category === 'PROMOTION' && p.channel === 'EMAIL')?.enabled, false)
  assert.equal(input[0].enabled, false)
})

test('returnTo 拒絕外站、編碼分隔符、點路徑、控制字元與登入迴圈', () => {
  for (const raw of [undefined, null, '', 'https://evil.test', '//evil.test/shop', '/shopper', '/admin', '/shop/../admin', '/shop/./cart', '/shop/%2f%2fevil', '/shop/%252f', '/shop/\\evil', '/shop/\ncart', '/shop/ cart', '/shop/login', '/shop/register?x=1', '/shop/oidc/google/callback', '/shop/reset-password', '/shop/' + 'x'.repeat(1024)]) assert.equal(sanitizeReturnTo(raw), '/shop/account', String(raw))
  for (const raw of ['/shop', '/shop/cart', '/shop/products?q=figure&page=2#items']) assert.equal(sanitizeReturnTo(raw), raw)
})

test('裝置顯示僅末六碼；空值不顯示機密；provider 使用產品名稱', () => {
  assert.equal(maskDevice('https://push.example/secret123456'), '******123456')
  assert.equal(maskDevice('******123456'), '******123456')
  assert.equal(maskDevice('abc'), '******abc')
  assert.equal(maskDevice(null), '—')
  assert.equal(maskDevice(''), '—')
  assert.equal(providerLabel('google'), 'Google')
  assert.equal(providerLabel('LINE'), 'LINE')
  assert.equal(providerLabel('apple'), 'Apple')
  assert.equal(providerLabel('<unknown>'), '第三方帳號')
})

test('全部已讀的 before 取目前頁面最新時間，保留微秒且不使用瀏覽器現在時間', () => {
  assert.equal(newestNoticeBefore([]), null)
  assert.equal(newestNoticeBefore([{ createdAt: '2026-12-01T01:02:03.123450' }, { createdAt: '2026-12-01T01:02:03.123456' }, { createdAt: '2026-11-30T23:59:59' }]), '2026-12-01T01:02:03.123456')
})
