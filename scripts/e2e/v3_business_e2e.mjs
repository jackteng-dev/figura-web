// Commerce V3 business acceptance. Local, isolated demo services ONLY; never run against production.
// Uses the same runner environment / staff MFA reset as work-e2e-run.sh.reference.
// Required: PLAYWRIGHT_MODULE_PATH, DEMO_ADMIN_PASSWORD. Optional: E2E_WEB_ROOT (.),
// PLAYWRIGHT_CHROMIUM_PATH, E2E_OUT (work/e2e-business), FIGURA_API_ROOT,
// E2E_PYTHON (python), E2E_IMPORT_TIMEOUT_MS (90000).
// No dependencies installed, DB access, external providers, raw traces or credential files.
// Missing required feature switches FAIL; SKIP is reserved for explicitly documented limitations.
import { createRequire } from 'node:module'
import { spawn, spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import assert from 'node:assert/strict'

assert(process.env.DEMO_ADMIN_PASSWORD, 'DEMO_ADMIN_PASSWORD is required')
// The browser only sees the frontend; Vite's /api proxy decides where writes really go. An already-running frontend
// cannot be proven to proxy to the local API (it may have been started with another env, config or root), so this
// runner always starts its own Vite from this repo's vite.config.ts with the loopback API target forced through
// process.env, which Vite's loadEnv ranks above every .env file. SHOP_FRONTEND_URL is refused, not trusted.
assert(!process.env.SHOP_FRONTEND_URL, 'refusing: SHOP_FRONTEND_URL is not supported; this runner starts its own loopback frontend')
const API_TARGET = 'http://127.0.0.1:19092/figura'
let base, vite
// The child keeps the event loop alive, so it is stopped explicitly at the end (and on any early exit).
const stopVite = () => { if (vite && vite.exitCode === null) vite.kill() }
process.on('exit', stopVite)
{
  const webRoot = path.resolve(process.env.E2E_WEB_ROOT || '.')
  const port = await new Promise((resolve, reject) => {
    const s = net.createServer().once('error', reject).listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)) })
  })
  vite = spawn(process.execPath, [path.join(webRoot, 'node_modules/vite/bin/vite.js'), '--config', path.join(webRoot, 'vite.config.ts'),
    '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: webRoot, stdio: 'ignore',
    env: { ...process.env, VITE_API_PROXY_TARGET: API_TARGET } })
  base = new URL(`http://127.0.0.1:${port}/`)
  let ready = false
  for (let i = 0; i < 120 && !ready && vite.exitCode === null; i++) {
    ready = await fetch(new URL('/api/auth/csrf', base)).then(r => r.ok, () => false)
    if (!ready) await new Promise(r => setTimeout(r, 500))
  }
  if (!ready) { stopVite(); assert.fail('own loopback frontend (or the local API behind it) did not become ready') }
}
const OUT = path.resolve(process.env.E2E_OUT || 'work/e2e-business')
fs.mkdirSync(OUT, { recursive: true })
const uuid = () => crypto.randomUUID(), runId = uuid().replaceAll('-', '').slice(0, 12)
const note = `Synthetic business E2E ${runId}`
const results = [], warnings = [], evidence = {}, secrets = new Set([process.env.DEMO_ADMIN_PASSWORD])
const fixtures = { products: [], promotions: [], orders: [], imports: [], models: [], rules: [] }
const problems = new Map(), contexts = []
let browser, staff, page, reviewer, current = ''
class Skip extends Error {}
const skip = reason => { throw new Skip(reason) }
function redact(value) {
  let s = String(value)
  for (const v of secrets) if (v) s = s.split(v).join('<redacted>')
  return s.replace(/\b\d{6}\b/g, '<code>').replace(/\b[A-Z2-7]{16,}\b/g, '<secret>')
}
function watch(p, label) {
  const errors = []; problems.set(p, errors)
  p.on('pageerror', e => errors.push(redact(`[${label}] JS ${e.message}`)))
  p.on('response', r => {
    const u = new URL(r.url())
    if (u.pathname.startsWith('/api/') && r.status() >= 500) errors.push(`[${label}] HTTP ${r.status()} ${r.request().method()} ${u.pathname}`)
    else if (u.pathname.startsWith('/api/') && r.status() >= 400 && r.status() !== 401) warnings.push(redact(`${current}: HTTP ${r.status()} ${u.pathname}`))
  })
  p.on('dialog', d => d.accept())
}
async function step(name, p, fn, sensitive = false) {
  current = name
  const before = new Map([...problems].map(([q, errs]) => [q, errs.length])), start = Date.now()
  try {
    await fn()
    const extra = [...problems].flatMap(([q, errs]) => errs.slice(before.get(q) || 0))
    assert.equal(extra.length, 0, extra.join('; '))
    results.push({ name, status: 'PASS', ms: Date.now() - start })
    console.log('PASS', name)
    return true
  } catch (e) {
    // A feature limitation cannot hide a concurrent JS error or server 5xx.
    const extra = [...problems].flatMap(([q, errs]) => errs.slice(before.get(q) || 0))
    const status = e instanceof Skip && !extra.length ? 'SKIP' : 'FAIL'
    let screenshot = null
    if (status === 'FAIL' && p && !sensitive && !/MFA|密碼|備援|備用|個資/.test(name)) {
      screenshot = path.join(OUT, `fail-${results.length + 1}.png`)
      try {
        await p.screenshot({ path: screenshot, fullPage: true, mask: [p.locator('input[type=password], input[autocomplete=one-time-code], code.secret, .codes, .secret, img.qr, img[alt*="QR"], canvas')] })
      } catch (shotError) { screenshot = null; warnings.push(redact(`Screenshot unavailable: ${shotError.message}`)) }
    }
    const reason = redact([e.message || e, ...extra].join('; ')).slice(0, 1500)
    results.push({ name, status, reason, screenshot, ms: Date.now() - start })
    console.log(status, name, '-', reason.slice(0, 400))
    return false
  }
}
const need = (value, name) => { assert(value, `Prerequisite failed: ${name}`); return value }
const command = version => ({ requestId: uuid(), expectedVersion: version, note })
// Server CSV quotes every field (RFC 4180); strip a BOM and the quotes for header checks.
const csvHeader = text => text.replace(/^﻿/, '').split(/\r?\n/)[0].split(',').map(h => h.trim().replace(/^"(.*)"$/, '$1').replace(/""/g, '"'))
// Full RFC 4180 rows (quoted commas, doubled quotes, CRLF) so assertions can target one exact record.
function csvRows(text) {
  const t = text.replace(/^﻿/, ''), rows = [[]]
  let f = '', q = false
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++ } else q = false } else f += c }
    else if (c === '"') q = true
    else if (c === ',') { rows.at(-1).push(f); f = '' }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; rows.at(-1).push(f); f = ''; rows.push([]) }
    else f += c
  }
  if (f || rows.at(-1).length) rows.at(-1).push(f)
  const [header, ...body] = rows.filter(r => r.length > 1 || r[0])
  return body.map(r => Object.fromEntries(header.map((h, i) => [h.trim(), r[i]])))
}
const goto = (p, route) => p.goto(new URL(route, base).href)
// A <select> wrapped in its <label> gets the selected option text in its accessible name, so exact getByLabel never matches.
const escapeRe = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// Also covers inputs: a wrapped control's current value joins its accessible name. Falls back to a separate <label for>.
const field = (scope, text, kinds = 'input, textarea, select') => scope.locator('label').filter({ hasText: new RegExp('^\\s*' + escapeRe(text)) }).locator(kinds).or(scope.getByLabel(text, { exact: true })).first()
const sel = (scope, text) => field(scope, text, 'select')
async function context(label) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true, serviceWorkers: 'block' })
  contexts.push(ctx)
  // Context route also covers popups. DNS deny-list below covers requests that evade routing.
  await ctx.route('**/*', r => {
    const u = new URL(r.request().url())
    return u.origin === base.origin ? r.continue() : r.abort('blockedbyclient')
  })
  const p = await ctx.newPage(); p.setDefaultTimeout(20000); watch(p, label)
  return p
}
// No retries for writes: UUID/body are fixed per operation; an unknown ACK fails this run.
async function api(p, method, url, body) {
  assert(url.startsWith('/') && !url.startsWith('//') && !url.includes('://'), 'same-origin API only')
  return p.evaluate(async ({ method, url, body }) => {
    const c = await fetch('/api/auth/csrf', { credentials: 'same-origin' })
    const csrf = await c.json()
    if (!c.ok || csrf.code !== 0) throw Error('CSRF handshake failed')
    const r = await fetch('/api' + url, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': csrf.data.token }, body: body === undefined ? undefined : JSON.stringify(body) })
    const text = await r.text(); let json
    try { json = JSON.parse(text) } catch { json = text }
    return { status: r.status, json, headers: Object.fromEntries(r.headers) }
  }, { method, url, body })
}
function must(r, ...statuses) {
  assert((statuses.length ? statuses : [200, 201]).includes(r.status), `HTTP ${r.status}: ${redact(JSON.stringify(r.json)).slice(0, 400)}`)
  assert.equal(r.json?.code, 0, `API error: ${redact(JSON.stringify(r.json)).slice(0, 400)}`)
  return r.json.data
}
const get = async (p, url) => must(await api(p, 'GET', url))
const post = async (p, url, body) => must(await api(p, 'POST', url, body))
async function clickJson(p, suffix, action, method = 'POST') {
  const response = p.waitForResponse(r => new URL(r.url()).pathname === '/api' + suffix && r.request().method() === method)
  // Never leave the wait unhandled: a rejection after a failed action would crash the run and skip cleanup.
  response.catch(() => {})
  await action()
  let r
  try { r = await response } catch (e) {
    // No request left the page: surface client-side validation messages instead of a bare timeout.
    const alerts = (await p.locator('[role=alert]').allInnerTexts().catch(() => [])).map(t => t.trim()).filter(Boolean)
    throw new Error(`${e.message}${alerts.length ? ' | page alerts: ' + alerts.join(' / ').slice(0, 500) : ''}`)
  }
  return must({ status: r.status(), json: await r.json() })
}
async function multipart(p, url, file, fields, jsonFields = []) {
  return p.evaluate(async ({ url, file, fields, jsonFields }) => {
    const c = await (await fetch('/api/auth/csrf', { credentials: 'same-origin' })).json()
    const f = new FormData()
    f.append('file', new Blob([Uint8Array.from(atob(file.base64), c => c.charCodeAt(0))], { type: file.type }), file.name)
    for (const [k, v] of Object.entries(fields)) f.append(k, jsonFields.includes(k) ? new Blob([JSON.stringify(v)], { type: 'application/json' }) : String(v))
    const r = await fetch('/api' + url, { method: 'POST', credentials: 'same-origin', headers: { 'X-XSRF-TOKEN': c.data.token }, body: f })
    return { status: r.status, json: await r.json() }
  }, { url, file, fields, jsonFields })
}
async function textFile(p, url) {
  const r = await api(p, 'GET', url)
  assert.equal(r.status, 200, `download HTTP ${r.status}`)
  assert.equal(typeof r.json, 'string', 'expected a text file')
  assert(r.headers['content-disposition']?.includes('attachment'), 'missing attachment header')
  return r.json.replace(/^\uFEFF/, '')
}
async function poll(fn, predicate, timeout = 20000) {
  const until = Date.now() + timeout
  do { const v = await fn(); if (predicate(v)) return v; await new Promise(r => setTimeout(r, 500)) } while (Date.now() < until)
  throw Error(`State did not converge within ${timeout}ms (check required feature / worker switches)`)
}
function totp(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = 0, buffer = 0; const bytes = []
  for (const ch of secret.replace(/[\s-]/g, '').toUpperCase()) {
    assert(alphabet.includes(ch), 'invalid TOTP secret')
    buffer = (buffer << 5) | alphabet.indexOf(ch); bits += 5
    if (bits >= 8) { bytes.push((buffer >> (bits - 8)) & 255); bits -= 8 }
  }
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)))
  const h = crypto.createHmac('sha1', Buffer.from(bytes)).update(counter).digest(), o = h.at(-1) & 15
  const code = String((h.readUInt32BE(o) & 0x7fffffff) % 1000000).padStart(6, '0'); secrets.add(code); return code
}
async function freshWindow(used) {
  while (used.has(Math.floor(Date.now() / 30000))) await new Promise(r => setTimeout(r, 500))
  used.add(Math.floor(Date.now() / 30000))
}
async function staffLogin(p, username, password) {
  await goto(p, '/admin/login')
  await p.getByPlaceholder('請輸入用戶名').fill(username)
  await p.getByPlaceholder('請輸入密碼').fill(password)
  await p.getByRole('button', { name: 'Login', exact: true }).click()
  await p.getByRole('button', { name: '無法掃描？手動輸入金鑰' }).click()
  const secret = (await p.locator('code.secret').innerText()).replace(/\s/g, '')
  secrets.add(secret); assert.match(secret, /^[A-Z2-7]{16,}$/)
  await p.locator('form input[autocomplete="one-time-code"]').fill(totp(secret))
  await p.getByRole('button', { name: '完成綁定' }).click()
  const download = p.waitForEvent('download'); download.catch(() => {})
  await p.getByRole('button', { name: /下載備援碼/ }).click()
  const d = await download; assert.equal(await d.failure(), null); await d.delete()
  await p.getByLabel('我已妥善保存備援碼').check()
  await p.getByRole('button', { name: '進入後台' }).click(); await p.waitForURL('**/home')
  assert.equal((await get(p, '/auth/me')).username, username)
}
async function stock(sku) { return get(staff, `/admin/inventory/balances?sku=${sku}`) }
const onHand = (b, wh) => b.balances.filter(x => x.warehouseId === wh).reduce((n, x) => n + x.onHand, 0)
const customerOrder = id => get(page, `/customer/orders/${id}`)
async function refund(id) {
  const o = await customerOrder(id)
  const r = await post(staff, `/admin/orders/${id}/mock-refund`, { requestId: uuid(), expectedOrderVersion: o.version, note })
  assert.equal(r.order.status, 'REFUNDED'); assert.equal((await customerOrder(id)).status, 'REFUNDED')
}
async function pay(id) {
  await goto(page, `/shop/orders?pay=${id}`)
  await page.getByRole('button', { name: '建立模擬付款', exact: true }).click()
  await page.getByRole('button', { name: '模擬付款成功' }).first().click()
  const paid = await poll(() => customerOrder(id), o => o.status === 'PAID')
  assert.equal(paid.refund, null); return paid
}
async function addToCart(f) {
  await goto(page, `/shop/products/${f.id}?lang=zh-Hant`)
  await page.getByRole('heading', { name: f.title, exact: true }).waitFor()
  await clickJson(page, `/customer/cart/items/${f.skus[0].id}`, () => page.getByRole('button', { name: '加入購物車', exact: true }).click(), 'PUT')
  assert((await get(page, '/customer/cart')).items.some(i => i.skuId === f.skus[0].id && i.quantity === 1))
}
async function checkoutUI({ code, coupon, credit = 0 } = {}) {
  await addToCart(need(fixtures.products[0], 'synthetic product'))
  await goto(page, '/shop/checkout?lang=zh-Hant')
  await page.getByTestId('checkout-shipping').waitFor()
  if (code) { await page.locator('#checkout-code').fill(code); await page.getByRole('button', { name: '加入優惠碼', exact: true }).click(); await page.getByText('已套用：').first().waitFor() }
  if (coupon) await page.getByLabel(coupon).check()
  if (credit) { await page.locator('#checkout-credit').fill(String(credit)); await page.locator('#checkout-credit').press('Tab') }
  // Wait for the quote actually used by the UI, not merely for network idleness.
  await page.getByTestId('checkout-submit').waitFor()
  await poll(async () => page.getByTestId('checkout-submit').isEnabled(), Boolean)
  const q = await get(page, '/customer/checkout/quote?' + new URLSearchParams({ shippingMethod: 'HOME', deliveryStrategy: 'SPLIT', ...(code ? { couponCodes: code } : {}), ...(coupon ? { couponIds: fixtures.coupon.id } : {}), creditToUse: String(credit) }))
  assert(q.ready); if (credit) assert.equal(q.creditTwd, credit)
  if (code || coupon) assert(q.discountTwd > 0)
  const result = await clickJson(page, '/customer/checkout', () => page.getByTestId('checkout-submit').click())
  // Register IDs before subsequent assertions so finally can reconcile partially failed steps.
  for (const o of result.orders) fixtures.orders.push(o.id)
  assert.equal(result.orders.length, 1); assert.equal(result.orders[0].kind, 'STOCK')
  const id = result.orders[0].id
  assert.equal(result.totalTwd, q.totalTwd); assert.equal((await get(page, '/customer/cart')).items.length, 0)
  assert.equal((await customerOrder(id)).status, 'PENDING_PAYMENT')
  return id
}
// Minimal valid OOXML ZIP, stored entries + CRC32; XLSX fixture needs no npm/Python packages.
function xlsx(rows) {
  const escape = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
  const files = {
    '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Synthetic" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + rows.map((r, i) => `<row r="${i + 1}">` + r.map((v, j) => `<c r="${String.fromCharCode(65 + j)}${i + 1}" t="inlineStr"><is><t>${escape(v)}</t></is></c>`).join('') + '</row>').join('') + '</sheetData></worksheet>',
  }
  const local = [], central = []; let offset = 0
  for (const [name, data] of Object.entries(files)) {
    const n = Buffer.from(name), b = Buffer.from(data); let crc = 0xffffffff
    for (const c of b) { crc ^= c; for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0) }
    crc = (crc ^ 0xffffffff) >>> 0
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50); h.writeUInt16LE(20, 4); h.writeUInt32LE(crc, 14); h.writeUInt32LE(b.length, 18); h.writeUInt32LE(b.length, 22); h.writeUInt16LE(n.length, 26)
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt32LE(crc, 16); c.writeUInt32LE(b.length, 20); c.writeUInt32LE(b.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(offset, 42)
    local.push(h, n, b); central.push(c, n); offset += h.length + n.length + b.length
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16)
  return Buffer.concat([...local, directory, end])
}

try {
  const require = createRequire(import.meta.url)
  const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright')
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined, headless: true,
    args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'] })
  staff = await context('staff'); page = await context('customer')
  await step('12 員工 MFA：密碼、綁定、備援碼確認、登入（UI＋API）', staff, () => staffLogin(staff, 'shop_admin', process.env.DEMO_ADMIN_PASSWORD), true)

  await step('準備：合成商品、圖片、庫存與會員等級（API）', staff, async () => {
    const masters = await get(staff, '/catalog/facets')
    // Resolve existing master IDs through the product API's supported legacy names, as in v3_browser_e2e.
    evidence.facetsAvailable = !!masters
    for (let i = 0; i < 2; i++) {
      const p = await post(staff, '/admin/products', { title: `E2E 業務公仔 ${runId}-${i}`, brand: 'ELPSY', category: '公仔', description: note, expectedVersion: 0,
        skus: [{ code: `BIZ-${runId}-${i}`, label: '標準款', priceTwd: 1235 + i, enabled: true }] })
      fixtures.products.push(p)
      assert.equal(p.status, 'DRAFT')
      await post(staff, `/admin/products/${p.id}/skus/${p.skus[0].id}/inventory/adjustments`, { requestId: uuid(), expectedVersion: 0, delta: 40, reason: 'RESTOCK', note })
      const b = await stock(p.skus[0].id)
      if (!b.initialized) await post(staff, '/admin/inventory/initializations', { ...command(b.inventory.version), skuId: p.skus[0].id })
      assert.equal((await stock(p.skus[0].id)).inventory.quantity, 40)
      // Generate a real PNG in the browser so gallery checks verify an image, not a placeholder.
      const png = await staff.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#2255aa'; x.fillRect(0, 0, 64, 64); return c.toDataURL('image/png').split(',')[1] })
      const cur = await get(staff, `/admin/products/${p.id}`)
      must(await multipart(staff, `/admin/products/${p.id}/image`, { name: 'synthetic.png', type: 'image/png', base64: png }, { requestId: uuid(), expectedVersion: cur.version, alt: note }))
      const latest = await get(staff, `/admin/products/${p.id}`)
      const published = must(await api(staff, 'PATCH', `/admin/products/${p.id}/publication`, { expectedVersion: latest.version, published: true }))
      assert.equal(published.status, 'PUBLISHED')
    }
    // Price imports only edit DRAFT products (published ones must be unpublished first), so keep a dedicated draft.
    fixtures.importDraft = await post(staff, '/admin/products', { title: `E2E 業務匯入草稿 ${runId}`, brand: 'ELPSY', category: '公仔', description: note, expectedVersion: 0,
      skus: [{ code: `BIZ-${runId}-IMP`, label: '標準款', priceTwd: 1200, enabled: true }] })
    fixtures.products.push(fixtures.importDraft); assert.equal(fixtures.importDraft.status, 'DRAFT')
    fixtures.main = (await get(staff, '/admin/inventory/warehouses')).find(w => w.code === 'MAIN')
    need(fixtures.main, 'MAIN warehouse')
    const tiers = await get(staff, '/admin/member-tiers')
    fixtures.tier = await post(staff, '/admin/member-tiers', { code: `BIZ${runId.toUpperCase()}`, name: note, rank: Math.max(0, ...tiers.map(t => t.rank)) + 1, thresholdTwd: 1, pointRateBp: 100, birthdayPoints: 0, benefits: note, enabled: true })
    assert(fixtures.tier.enabled)
  })

  const email = `biz_${runId}@example.com`, phone = '09' + String(crypto.randomInt(0, 1e8)).padStart(8, '0'), password = crypto.randomBytes(18).toString('base64url')
  secrets.add(password); secrets.add(email); secrets.add(phone)
  await step('顧客註冊、登入、新增收件地址（UI＋API）', page, async () => {
    await goto(page, '/shop/register?lang=zh-Hant')
    await field(page, '手機號碼').fill(phone); await field(page, 'Email').fill(email); await field(page, '密碼').fill(password)
    fixtures.customer = await clickJson(page, '/customer/auth/register', () => page.getByRole('button', { name: '建立帳號', exact: true }).click())
    await page.waitForURL('**/shop/login?**')
    await page.locator('input[autocomplete=username]').fill(email); await field(page, '密碼').fill(password)
    await page.getByRole('button', { name: '登入會員', exact: true }).click(); await page.waitForURL('**/shop/account')
    assert.equal((await get(page, '/customer/me')).id, fixtures.customer.id)
    await addToCart(need(fixtures.products[0], 'product'))
    await goto(page, '/shop/checkout')
    await page.getByTestId('checkout-no-address').getByRole('button', { name: '新增收件地址' }).click()
    await field(page, '收件人').fill('合成測試收件人'); await field(page, '電話').fill('0912345678')
    await page.getByLabel('郵遞區號').fill('100'); await page.getByLabel('縣市').fill('台北市'); await page.getByLabel('鄉鎮市區').fill('中正區'); await page.getByLabel('街道與門牌').fill(`合成路 ${runId} 號`)
    await page.getByRole('button', { name: '儲存並使用這個地址' }).click(); await page.getByTestId('checkout-shipping').waitFor()
    fixtures.address = (await get(page, '/customer/addresses'))[0]; need(fixtures.address, 'synthetic address')
    // Clear this preparation cart; every actual purchase below starts through the product UI.
    const cart = await get(page, '/customer/cart')
    must(await api(page, 'DELETE', `/customer/cart/items/${fixtures.products[0].skus[0].id}?expectedVersion=${cart.version}`))
    assert.equal((await get(page, '/customer/cart')).items.length, 0)
  }, true)

  for (const mode of ['CODE', 'CLAIM']) await step(`1 建立${mode}優惠草稿並啟用（UI＋API）`, staff, async () => {
    need(fixtures.products[0], 'product')
    await goto(staff, '/admin/promotions')
    await staff.getByRole('button', { name: '建立活動', exact: true }).click()
    const form = staff.locator('form.promotion-form'), name = `E2E ${mode} ${runId}`
    await field(form, '活動名稱').fill(name)
    await sel(form, '優惠類型').selectOption('AMOUNT_OFF')
    await sel(form, '取得方式').selectOption(mode)
    await field(form, '折抵金額（元）').fill(mode === 'CODE' ? '70' : '50')
    // Datetime-local values are interpreted by the browser in its own timezone.
    const local = n => { const d = new Date(n); return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) }
    await field(form, '開始時間（本機時區）').fill(local(Date.now() - 3600000))
    await field(form, '結束時間（本機時區，最長兩年）').fill(local(Date.now() + 86400000))
    await field(form, '商品 ID（最多').fill(fixtures.products[0].id)
    await form.getByLabel('可與其他可疊加優惠併用').check()
    if (mode === 'CODE') { fixtures.code = `BIZ${runId.toUpperCase()}`; await form.getByLabel(/初始優惠碼/).fill(fixtures.code) }
    const result = await clickJson(staff, '/admin/promotions', () => form.getByRole('button', { name: '儲存草稿／修改' }).click())
    const promo = result.promotion.summary; fixtures.promotions.push(promo)
    if (mode === 'CLAIM') fixtures.claimName = name
    assert.equal(promo.status, 'DRAFT')
    await goto(staff, `/admin/promotions/${promo.id}`)
    await clickJson(staff, `/admin/promotions/${promo.id}/status`, () => staff.getByRole('button', { name: '啟用', exact: true }).click())
    assert.equal((await get(staff, `/admin/promotions/${promo.id}`)).summary.status, 'ACTIVE')
  })
  await step('1 顧客領券→AVAILABLE（UI＋API）', page, async () => {
    need(fixtures.claimName, 'CLAIM promotion')
    await goto(page, '/shop/coupons')
    const card = page.locator('article').filter({ has: page.getByRole('heading', { name: fixtures.claimName, exact: true }) })
    const promo = fixtures.promotions.find(p => p.triggerMode === 'CLAIM')
    fixtures.coupon = await clickJson(page, `/customer/promotions/${promo.id}/claim`, () => card.getByRole('button', { name: '領取優惠券', exact: true }).click())
    assert.equal(fixtures.coupon.status, 'AVAILABLE')
    const claimed = page.locator('.promo-card').filter({ has: page.getByRole('heading', { name: fixtures.claimName, exact: true }) })
    await claimed.getByText('已領取', { exact: true }).waitFor()
    assert.equal(await claimed.getByRole('button', { name: '領取優惠券' }).count(), 0)
  })
  await step('2 發放合成顧客購物金，核對餘額（API）', staff, async () => {
    const id = need(fixtures.customer?.id, 'new customer')
    const before = await get(page, '/customer/loyalty'); assert(before.enabled, 'SHOP_LOYALTY_ENABLED must be enabled')
    const e = await post(staff, `/admin/members/${id}/adjustments`, { requestId: uuid(), account: 'CREDIT', delta: 100, reason: note })
    assert.equal(e.delta, 100); assert.equal((await get(page, '/customer/loyalty')).creditBalance, before.creditBalance + 100)
  })
  await step('1＋2 購物車使用優惠碼、會員券、購物金，下單→RESERVED（UI＋API）', page, async () => {
    need(fixtures.coupon, 'claimed coupon'); need(fixtures.code, 'coupon code')
    fixtures.promoOrder = await checkoutUI({ code: fixtures.code, coupon: fixtures.claimName, credit: 30 })
    assert.equal((await get(page, '/customer/coupons')).find(c => c.id === fixtures.coupon.id).status, 'RESERVED')
    const lines = await get(page, `/customer/order-discounts/STOCK/${fixtures.promoOrder}`)
    for (const p of fixtures.promotions) assert(lines.some(l => l.promotionId === p.id && l.amountTwd > 0 && !l.reversed), 'both promotions must be applied')
    assert((await get(page, `/customer/order-tenders/STOCK/${fixtures.promoOrder}`)).some(t => t.account === 'CREDIT' && t.amountTwd === 30 && !t.reversed))
    assert.equal((await get(page, '/customer/loyalty')).creditBalance, 70)
  })
  await step('1＋2 模擬付款→券 USED、點數入帳、立即等級評估（UI＋API）', page, async () => {
    const paid = await pay(need(fixtures.promoOrder, 'discount order'))
    const l = await get(page, '/customer/loyalty')
    assert.equal(l.tier?.id, fixtures.tier.id); assert.equal(l.spendTwd, paid.totalTwd)
    assert.equal(l.pointsBalance, Math.floor(paid.totalTwd * fixtures.tier.pointRateBp / 10000)); assert(l.pointsBalance > 0)
    assert.equal((await get(page, '/customer/coupons')).find(c => c.id === fixtures.coupon.id).status, 'USED')
    const entries = await get(page, '/customer/loyalty/entries?account=POINTS&page=1&pageSize=50')
    assert(entries.some(e => e.kind === 'EARN' && e.delta === l.pointsBalance))
    evidence.paidLoyalty = { points: l.pointsBalance, spendTwd: l.spendTwd, tierId: l.tier.id }
  })
  await step('1＋2 員工全額退款→優惠預算回沖、券不重發、CLAWBACK／RESTORE（API）', staff, async () => {
    await refund(need(fixtures.promoOrder, 'paid discount order'))
    const discounts = await get(page, `/customer/order-discounts/STOCK/${fixtures.promoOrder}`)
    assert(discounts.length >= 2 && discounts.every(d => d.reversed))
    for (const p of fixtures.promotions) {
      const d = await get(staff, `/admin/promotions/${p.id}`)
      assert.equal(d.summary.usedTwd, 0); assert.equal(d.summary.usedCount, 1)
      assert.equal(d.stats.consumed, 1); assert(d.stats.reversedTwd > 0)
    }
    assert.equal((await get(page, '/customer/coupons')).find(c => c.id === fixtures.coupon.id).status, 'USED')
    const l = await get(page, '/customer/loyalty'); assert.equal(l.creditBalance, 100); assert.equal(l.pointsBalance, 0); assert.equal(l.spendTwd, 0)
    const entries = await get(page, '/customer/loyalty/entries?account=POINTS&page=1&pageSize=50')
    assert(entries.some(e => e.kind === 'CLAWBACK' && e.delta === -evidence.paidLoyalty.points))
    assert((await get(page, `/customer/order-tenders/STOCK/${fixtures.promoOrder}`)).every(t => t.reversed))
    assert((await get(page, '/customer/loyalty/entries?account=CREDIT&page=1&pageSize=50')).some(e => e.kind === 'RESTORE' && e.delta === 30))
  })

  await step('3 建立供應商（UI＋API）', staff, async () => {
    await goto(staff, '/admin/suppliers')
    await staff.getByRole('button', { name: '新增供應商', exact: true }).click()
    const form = staff.locator('form').filter({ has: staff.getByRole('button', { name: '儲存供應商', exact: true }) })
    await field(form, '代碼').fill(`BIZ${runId.toUpperCase()}`); await field(form, '名稱').fill(note)
    await field(form, '交期天數').fill('2'); await form.getByLabel('啟用', { exact: true }).check()
    fixtures.supplier = (await clickJson(staff, '/admin/purchasing/suppliers', () => form.getByRole('button', { name: '儲存供應商' }).click())).current
    assert.equal((await get(staff, `/admin/purchasing/suppliers/${fixtures.supplier.id}`)).enabled, true)
  })
  await step('3 建立採購需求→轉採購單→送審（UI＋API）', staff, async () => {
    need(fixtures.supplier, 'supplier')
    await goto(staff, '/admin/purchasing')
    const form = staff.locator('form').filter({ has: staff.getByRole('button', { name: '建立需求', exact: true }) })
    await field(form, 'SKU UUID').fill(fixtures.products[0].skus[0].id)
    await field(form, '數量').fill('6'); await field(form, '原因').fill(note)
    fixtures.request = (await clickJson(staff, '/admin/purchasing/requests', () => form.getByRole('button', { name: '建立需求', exact: true }).click())).current
    const row = staff.locator('tr').filter({ hasText: fixtures.request.id })
    await row.getByRole('button', { name: '處理需求' }).click()
    const convert = staff.locator('form').filter({ has: staff.getByRole('button', { name: '轉採購單', exact: true }) })
    await sel(convert, '供應商').selectOption(fixtures.supplier.id)
    await field(convert, '單位成本').fill('200'); await field(convert, '預計到貨日').fill(new Date(Date.now() + 86400000).toISOString().slice(0, 10))
    await field(staff, '需求處理原因').fill(note)
    fixtures.po = (await clickJson(staff, `/admin/purchasing/requests/${fixtures.request.id}/convert`, () => convert.getByRole('button', { name: '轉採購單', exact: true }).click())).current
    assert.equal(fixtures.po.status, 'DRAFT')
    assert((await get(staff, '/admin/purchasing/requests')).some(r => r.id === fixtures.request.id && r.status === 'CONVERTED' && r.poId === fixtures.po.id))
    fixtures.po = (await post(staff, `/admin/purchasing/orders/${fixtures.po.id}/submit`, command(fixtures.po.version))).current
    assert.equal(fixtures.po.status, 'SUBMITTED')
  })
  await step('3 四眼審核：同人拒絕、API 建立並授權合成員工、MFA、異人核准（UI＋API）', staff, async () => {
    const po = need(fixtures.po, 'submitted PO')
    const denied = await api(staff, 'POST', `/admin/purchasing/orders/${po.id}/approve`, command(po.version))
    assert.equal(denied.status, 409)
    const username = `biz_${runId}`, pw = crypto.randomBytes(18).toString('base64url'); secrets.add(pw)
    const permissions = await get(staff, '/admin/access/permissions')
    const codes = ['purchasing.orders.list', 'purchasing.orders.detail', 'purchasing.orders.approve']
    const ids = codes.map(code => need(permissions.find(p => p.code === code)?.id, code))
    const roleResult = await api(staff, 'POST', '/admin/access/roles', { name: `BIZ ${runId}`, description: note, enabled: true, permissionIds: ids, ...command(0) })
    if (roleResult.status === 403) { fixtures.procurementSkip = '目前員工沒有完整 access.*，無法建立合成審核者'; skip(fixtures.procurementSkip) }
    const role = must(roleResult); fixtures.roleId = role.event.targetId
    const created = await post(staff, '/admin/access/staff', { username, password: pw, enabled: true, roleIds: [fixtures.roleId], requestId: uuid(), note })
    fixtures.staffId = created.event.targetId
    reviewer = await context('reviewer'); await staffLogin(reviewer, username, pw)
    const r = await post(reviewer, `/admin/purchasing/orders/${po.id}/approve`, command(po.version))
    fixtures.po = r.current; assert.equal(r.current.status, 'APPROVED'); assert.notEqual(r.current.createdBy, r.current.approvedBy)
    assert.equal(r.current.approvedBy, fixtures.staffId)
  }, true)
  for (const [index, qty] of [[0, 2], [1, 4]]) await step(`3 第 ${index + 1} 批收貨、良品驗收入庫 ${qty} 件（UI＋API）`, staff, async () => {
    if (fixtures.procurementSkip) skip(fixtures.procurementSkip)
    const po = need(fixtures.po, 'approved PO'), sku = fixtures.products[0].skus[0].id, before = await stock(sku)
    await goto(staff, '/admin/purchasing')
    await staff.locator('tr').filter({ hasText: po.id }).getByRole('button', { name: '詳情', exact: true }).click()
    const form = staff.locator('form').filter({ has: staff.getByRole('button', { name: '確認本次收貨', exact: true }) })
    await sel(form, '目標可售倉').selectOption(fixtures.main.id)
    await field(form, '收貨原因').fill(note)
    await field(form, '良品').fill(String(qty)); await field(form, '瑕疵').fill('0'); await field(form, '短缺').fill('0')
    const r = (await clickJson(staff, '/admin/purchasing/receipts', () => form.getByRole('button', { name: '確認本次收貨' }).click())).current
    fixtures.po = r.order; assert.equal(r.order.status, index ? 'RECEIVED' : 'PARTIAL')
    assert.equal(r.order.lines[0].accepted, index ? 6 : 2)
    const after = await stock(sku); assert.equal(after.inventory.quantity, before.inventory.quantity + qty); assert.equal(onHand(after, fixtures.main.id), onHand(before, fixtures.main.id) + qty)
  })

  await step('4 建立第二倉→調撥同交易出入庫→核對兩倉與 movement（API）', staff, async () => {
    const sku = need(fixtures.products[0], 'product').skus[0].id, before = await stock(sku)
    fixtures.warehouse = (await post(staff, '/admin/inventory/warehouses', { requestId: uuid(), expectedVersion: 0, code: `BIZ${runId.toUpperCase()}`, name: note, type: 'SELLABLE', enabled: true })).current
    const requestId = uuid()
    await post(staff, '/admin/inventory/transfers', { requestId, expectedVersion: before.inventory.version, note, skuId: sku, from: { warehouseId: fixtures.main.id, locationId: null }, to: { warehouseId: fixtures.warehouse.id, locationId: null }, qty: 3 })
    const after = await stock(sku)
    assert.equal(onHand(after, fixtures.main.id), onHand(before, fixtures.main.id) - 3); assert.equal(onHand(after, fixtures.warehouse.id), 3)
    assert.equal(after.inventory.quantity, before.inventory.quantity)
    assert((await get(staff, `/admin/inventory/movements?sku=${sku}`)).some(m => m.requestId === requestId && m.kind === 'TRANSFER' && m.qty === 3 && m.fromWarehouseId === fixtures.main.id && m.toWarehouseId === fixtures.warehouse.id))
  })
  await step('5 建立盤點、盤盈＋2／盤虧−1、完成、過帳（UI＋API）', staff, async () => {
    need(fixtures.main, 'MAIN warehouse')
    const skus = fixtures.products.filter(p => p !== fixtures.importDraft).map(p => p.skus[0].id), before = await Promise.all(skus.map(stock))
    assert.equal(skus.length, 2)
    await goto(staff, '/admin/stocktakes')
    const form = staff.locator('form').filter({ has: staff.getByRole('button', { name: '建立盤點單', exact: true }) })
    await sel(form, '倉庫').selectOption(fixtures.main.id)
    await field(form, 'SKU UUID').fill(skus[0]); await form.getByRole('button', { name: '新增明細' }).click()
    await form.getByLabel('SKU UUID', { exact: true }).nth(1).fill(skus[1])
    fixtures.take = (await clickJson(staff, '/admin/inventory/stocktakes', () => form.getByRole('button', { name: '建立盤點單', exact: true }).click())).current
    await staff.locator('tr').filter({ hasText: fixtures.take.id }).getByRole('button', { name: '詳情／填數' }).click()
    for (let i = 0; i < 2; i++) await staff.getByLabel(`${skus[i]} 實盤數量`, { exact: true }).fill(String(onHand(before[i], fixtures.main.id) + (i ? -1 : 2)))
    await clickJson(staff, `/admin/inventory/stocktakes/${fixtures.take.id}/lines`, () => staff.getByRole('button', { name: '儲存實盤數' }).click(), 'PUT')
    await field(staff, '操作原因').fill(note)
    const counted = (await clickJson(staff, `/admin/inventory/stocktakes/${fixtures.take.id}/count`, () => staff.getByRole('button', { name: '完成盤點（使用已儲存數量）' }).click())).current
    assert.equal(counted.status, 'COUNTED')
    const posted = (await clickJson(staff, `/admin/inventory/stocktakes/${fixtures.take.id}/post`, () => staff.getByRole('button', { name: '過帳調整庫存' }).click())).current
    assert.equal(posted.status, 'POSTED')
    for (let i = 0; i < 2; i++) { const delta = i ? -1 : 2, line = posted.lines.find(l => l.skuId === skus[i]); assert.equal(line.postedDelta, delta); assert.equal((await stock(skus[i])).inventory.quantity, before[i].inventory.quantity + delta) }
  })

  await step('6 下載 CSV 範本，核對欄位（API）', staff, async () => {
    const t = await textFile(staff, '/admin/imports/templates/SKU_PRICE.csv')
    assert.deepEqual(csvHeader(t), ['skuCode', 'priceTwd']); fs.writeFileSync(path.join(OUT, 'sku-price-template.csv'), t)
  })
  for (const [ext, newPrice] of [['csv', 1237], ['xlsx', 1238]]) await step(`6 ${ext.toUpperCase()} 上傳錯誤列、下載錯誤報告、確認成功列生效（UI＋API）`, staff, async () => {
    const f = need(fixtures.importDraft, 'draft import product'), rows = [['skuCode', 'priceTwd'], [f.skus[0].code, newPrice], [`MISSING-${runId}`, 'invalid']]
    const buffer = ext === 'csv' ? Buffer.from(rows.map(r => r.join(',')).join('\r\n') + '\r\n') : xlsx(rows)
    const name = `synthetic-${runId}.${ext}`; fs.writeFileSync(path.join(OUT, name), buffer)
    await goto(staff, '/admin/imports')
    await sel(staff, '類型').selectOption('SKU_PRICE')
    await staff.getByLabel('CSV／XLSX（最多 2 MB）', { exact: true }).setInputFiles({ name, mimeType: ext === 'csv' ? 'text/csv' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer })
    const job = (await clickJson(staff, '/admin/imports', () => staff.getByRole('button', { name: '上傳並預覽' }).click())).current
    fixtures.imports.push(job.id); assert.equal(job.status, 'VALIDATED'); assert.equal(job.rowCount, 2); assert.equal(job.validCount, 1)
    const preview = await get(staff, `/admin/imports/${job.id}/rows`)
    assert.equal(preview.items.filter(r => r.status === 'INVALID').length, 1); assert(preview.items.find(r => r.status === 'INVALID').error)
    const errors = await textFile(staff, `/admin/imports/${job.id}/errors.csv`)
    assert(errors.includes('MISSING-' + runId)); fs.writeFileSync(path.join(OUT, `errors-${ext}.csv`), errors)
    // Confirm through the API so job identity never depends on a shared, paginated work list.
    await post(staff, `/admin/imports/${job.id}/confirm`, { requestId: uuid(), expectedVersion: job.version, acknowledgeDuplicate: false })
    const done = await poll(() => get(staff, `/admin/imports/${job.id}`), j => ['COMPLETED', 'COMPLETED_WITH_ERRORS'].includes(j.status), Number(process.env.E2E_IMPORT_TIMEOUT_MS || 90000))
    assert.equal(done.doneCount, 1); assert.equal(done.failedCount, 1) // the deliberately invalid row
    const finalRows = (await get(staff, `/admin/imports/${job.id}/rows`)).items
    assert.equal(finalRows.find(r => r.newValues.skuCode === f.skus[0].code).status, 'DONE')
    assert.equal((await get(staff, `/admin/products/${f.id}`)).skus[0].priceTwd, newPrice)
  })
  await step('6 匯出商品 CSV，核對欄位與匯入後價格（API）', staff, async () => {
    const csv = await textFile(staff, '/admin/exports/products.csv')
    const header = csvHeader(csv)
    for (const key of ['product_id', 'sku_id', 'code', 'price_twd', 'brand', 'category']) assert(header.includes(key), key)
    const own = csvRows(csv).filter(r => r.sku_id === fixtures.importDraft.skus[0].id)
    assert.equal(own.length, 1, 'exactly one export row for the imported SKU')
    assert.equal(own[0].code, fixtures.importDraft.skus[0].code); assert.equal(own[0].price_twd, '1238')
    // Exports can contain unrelated demo rows; save only the header and our own fixture rows.
    fs.writeFileSync(path.join(OUT, 'products-export-synthetic.csv'), csv.split(/\r?\n/).filter((l, i) => i === 0 || l.includes(`BIZ-${runId}`)).join('\n'))
  })

  await step('7＋8 建立第二筆業務訂單並模擬付款（UI＋API）', page, async () => {
    fixtures.reviewOrder = await checkoutUI(); await pay(fixtures.reviewOrder)
  })
  await step('7 對帳報表與批次查詢，分辨模擬收款（API）', staff, async () => {
    const from = new Date(Date.now() - 86400000).toISOString(), to = new Date(Date.now() + 86400000).toISOString()
    const rows = await get(staff, '/admin/finance/summary?' + new URLSearchParams({ from, to }))
    const mock = rows.find(r => r.provider === 'MOCK'); assert(mock?.mock); assert(mock.receiptsTwd > 0); assert(mock.refundsTwd > 0)
    const batch = (await post(staff, '/admin/finance/recon-batches', { requestId: uuid(), provider: 'MOCK', from, to })).current
    fixtures.recon = batch.id
    const detail = await get(staff, `/admin/finance/recon-batches/${batch.id}`)
    assert.equal(detail.status, 'DRAFT'); assert(detail.mock); assert(detail.items.some(i => i.orderId === fixtures.reviewOrder))
    evidence.recon = { id: batch.id, status: detail.status, mock: detail.mock }
  })
  await step('7 開立／作廢模擬發票（UI＋API）', staff, async () => {
    const id = need(fixtures.reviewOrder, 'paid second order')
    await goto(staff, '/admin/finance/invoices')
    const form = staff.locator('form').filter({ has: staff.getByRole('button', { name: '補開模擬發票', exact: true }) })
    await sel(form, '訂單類型').selectOption('STOCK'); await field(form, '訂單 UUID').fill(id)
    const issued = (await clickJson(staff, '/admin/finance/invoices/issue', () => form.getByRole('button', { name: '補開模擬發票' }).click())).current
    assert.equal(issued.status, 'ISSUED'); assert(issued.mock); assert.match(issued.number, /^MK\d{8}$/)
    fixtures.invoice = issued.id
    await staff.locator('tr').filter({ hasText: issued.number }).getByRole('button', { name: '詳情', exact: true }).click()
    await field(staff, '原因（必填）').fill(note)
    const voided = (await clickJson(staff, `/admin/finance/invoices/${issued.id}/void`, () => staff.getByRole('button', { name: '作廢模擬發票', exact: true }).click())).current
    assert.equal(voided.status, 'VOIDED'); assert.equal((await get(staff, `/admin/finance/invoices/${issued.id}`)).status, 'VOIDED')
  })
  await step('8 模擬出貨→送達，核對訂單完成（API）', staff, async () => {
    const id = need(fixtures.reviewOrder, 'review purchase')
    // Shipment domain is the canonical V2/V3 shipping aggregate.
    let o = await customerOrder(id); const sid = need(o.shipment?.id, 'order shipment')
    for (const action of ['ship', 'deliver']) {
      const d = await get(staff, `/admin/shipments/${sid}`)
      await post(staff, `/admin/shipments/${sid}/${action}`, { ...command(d.shipment.version) })
    }
    o = await customerOrder(id); assert.equal(o.fulfillment.status, 'DELIVERED'); assert.equal(o.status, 'PAID')
  })
  await step('8 顧客提交已完成訂單評價→PENDING（UI＋API）', page, async () => {
    await goto(page, `/shop/products/${fixtures.products[0].id}?lang=zh-Hant`)
    await page.getByRole('button', { name: '撰寫評價', exact: true }).click()
    const form = page.locator('form.review-form')
    fixtures.reviewTitle = `合成評價 ${runId}`
    await sel(form, '評分').selectOption('5'); await field(form, '標題').fill(fixtures.reviewTitle)
    await field(form, '內容（10–2000 字）').fill('本次合成訂單已完成模擬配送，這是合成測試評價。')
    fixtures.review = await clickJson(page, `/customer/reviews/products/${fixtures.products[0].id}`, () => form.getByRole('button', { name: '送出審核' }).click(), 'PUT')
    assert.equal(fixtures.review.status, 'PENDING')
  })
  await step('8 員工核准、商品頁顯示評價、顧客檢舉（UI＋API）', staff, async () => {
    const id = need(fixtures.review?.id, 'submitted review')
    const approved = await post(staff, `/admin/reviews/${id}/moderation`, { requestId: uuid(), expectedVersion: fixtures.review.version, status: 'APPROVED' })
    assert.equal(approved.status, 'APPROVED')
    await goto(page, `/shop/products/${fixtures.products[0].id}?lang=zh-Hant`)
    const article = page.locator('article.review').filter({ hasText: fixtures.reviewTitle })
    await article.getByText(fixtures.reviewTitle, { exact: true }).waitFor()
    await article.getByRole('button', { name: '檢舉', exact: true }).click()
    await sel(article, '原因').selectOption('OTHER')
    await field(article, '說明（選填，最多 500 字）').fill(note)
    await clickJson(page, `/customer/reviews/${id}/reports`, () => article.getByRole('button', { name: '送出檢舉', exact: true }).click())
    const report = (await get(staff, '/admin/review-reports')).find(r => r.review_id === id && r.note === note)
    need(report, 'own synthetic report'); assert.equal(report.status, 'OPEN')
    const d = await get(staff, `/admin/reviews/${id}`)
    await post(staff, `/admin/reviews/${id}/reports/${report.id}/handle`, { requestId: uuid(), expectedVersion: d.version, action: 'DISMISS' })
    assert.equal((await get(staff, '/admin/review-reports')).find(r => r.id === report.id).status, 'DISMISS')
  })
  await step('9 商品推薦區塊有內容（UI＋API）', page, async () => {
    const recs = await get(page, `/catalog/products/${fixtures.products[0].id}/recommendations`)
    // Same-brand/category recommendations are live SQL and do NOT require the affinity job.
    // With two published buyable fixtures this must have content, even with the job disabled.
    assert(recs.length > 0, 'same-category recommendations missing; affinity job is not required for these fixtures')
    await goto(page, `/shop/products/${fixtures.products[0].id}?lang=zh-Hant`)
    await page.locator('.related .rec').first().waitFor()
    assert(await page.locator('.related a').count() > 0)
    evidence.recommendations = { count: recs.length, reasons: [...new Set(recs.map(r => r.reason))], mode: 'live category/brand fallback; affinity job not required' }
  })

  const customerWindows = new Set()
  await step('12 顧客 MFA 啟用並取得備用碼（UI＋API）', page, async () => {
    await goto(page, '/shop/account/security?lang=zh-Hant')
    await page.getByRole('button', { name: '啟用雙因素驗證', exact: true }).click(); await page.locator('#mfa-password').fill(password)
    await page.getByRole('button', { name: '下一步', exact: true }).click()
    fixtures.customerSecret = (await page.locator('p.secret code').innerText()).replace(/\s/g, ''); secrets.add(fixtures.customerSecret)
    await freshWindow(customerWindows); await page.locator('#mfa-code').fill(totp(fixtures.customerSecret))
    const enabled = await clickJson(page, '/customer/security/mfa/enable', () => page.getByRole('button', { name: '確認啟用', exact: true }).click())
    fixtures.backupCodes = enabled.codes; assert(fixtures.backupCodes.length > 1); fixtures.backupCodes.forEach(c => secrets.add(c))
    await page.getByRole('button', { name: '我已保存', exact: true }).click()
    const s = await get(page, '/customer/security/mfa'); assert(s.enabled); assert.equal(s.backupCodesRemaining, fixtures.backupCodes.length)
  }, true)
  async function customerLoginUI(code) {
    await goto(page, '/shop/account?lang=zh-Hant')
    await page.getByRole('button', { name: '登出會員', exact: true }).click(); await page.waitForURL('**/shop/login')
    await page.locator('input[autocomplete=username]').fill(email); await field(page, '密碼').fill(password)
    await page.getByRole('button', { name: '登入會員', exact: true }).click(); await page.locator('#customer-mfa').waitFor()
    await page.locator('#customer-mfa').fill(code); await page.locator('#customer-mfa').press('Enter')
    await page.waitForURL(/\/shop\/account/); assert.equal((await get(page, '/customer/me')).id, fixtures.customer.id)
  }
  await step('12 顧客 MFA：TOTP 登入（UI＋API）', page, async () => {
    need(fixtures.customerSecret, 'customer MFA'); await freshWindow(customerWindows); await customerLoginUI(totp(fixtures.customerSecret))
  }, true)
  await step('12 顧客 MFA：備用碼登入且僅可使用一次（UI＋API）', page, async () => {
    const codes = need(fixtures.backupCodes, 'backup codes'), before = await get(page, '/customer/security/mfa')
    await customerLoginUI(codes[0]); assert.equal((await get(page, '/customer/security/mfa')).backupCodesRemaining, before.backupCodesRemaining - 1)
    // New isolated context avoids disturbing the successful main customer session.
    const attempt = await context('backup-replay'); await goto(attempt, '/shop/login')
    const challenge = await post(attempt, '/customer/auth/login', { username: email, password, deviceId: uuid(), rememberMe: false })
    assert(challenge.mfaRequired); secrets.add(challenge.challenge)
    const rejected = await api(attempt, 'POST', '/customer/auth/login/mfa', { challenge: challenge.challenge, code: codes[0] })
    assert.equal(rejected.status, 401, 'used backup code must fail')
  }, true)

  for (const [lang, button] of [['en', 'Add to cart'], ['ja', 'カートに入れる']]) await step(`13 ${lang} 介面與缺商品譯文提示（UI＋API）`, page, async () => {
    await goto(page, `/shop/products/${fixtures.products[0].id}?lang=${lang}`)
    await page.getByRole('button', { name: button, exact: true }).waitFor()
    assert.equal(await page.evaluate(() => document.documentElement.lang), lang)
    await page.locator('.translation-notice').filter({ hasText: lang === 'en' ? /Traditional Chinese/ : /繁体字/ }).first().waitFor()
    const p = await get(page, `/catalog/products/${fixtures.products[0].id}?locale=${lang}`)
    assert.equal(p.title, fixtures.products[0].title); assert(!p.translatedFields?.includes('title'))
  })
  await step('13 USD／JPY 參考價與匯率 HALF_UP 四捨五入（UI＋API）', page, async () => {
    await goto(page, `/shop/products/${fixtures.products[0].id}?lang=en`)
    const raw = await page.evaluate(async () => { const r = await fetch('/api/catalog/exchange-rates'); if (!r.ok) throw Error('rates unavailable'); return r.text() })
    // Preserve the exact decimal token, matching publicRates rather than parsing it into binary float.
    const rates = JSON.parse(raw.replace(/("twdPerUnit"\s*:\s*)(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g, '$1"$2"')).data
    function ratio(s) {
      const m = String(s).match(/^(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/); assert(m)
      const places = (m[2] || '').length - Number(m[3] || 0), n = BigInt(m[1] + (m[2] || ''))
      return places >= 0 ? [n, 10n ** BigInt(places)] : [n * 10n ** BigInt(-places), 1n]
    }
    for (const currency of ['USD', 'JPY']) {
      const r = need(rates.rates.find(r => r.currency === currency), `${currency} rate must be configured`)
      const digits = currency === 'USD' ? 2 : 0; assert.equal(rates.rounding[currency], digits)
      const [n, d] = ratio(r.twdPerUnit), numerator = BigInt(fixtures.products[0].skus[0].priceTwd) * d * 10n ** BigInt(digits)
      assert(n > 0n); const rounded = (numerator * 2n + n) / (2n * n)
      const expected = digits ? `${rounded / 100n}.${String(rounded % 100n).padStart(2, '0')}` : String(rounded)
      await page.locator('select.currency-selector').selectOption(currency)
      const reference = page.locator('.reference-price').first()
      await poll(async () => (await reference.innerText()).replaceAll(',', ''), t => t.includes(expected))
      evidence[currency] = { rate: r.twdPerUnit, priceTwd: fixtures.products[0].skus[0].priceTwd, expected, rounding: 'HALF_UP' }
    }
    await page.locator('select.currency-selector').selectOption('TWD'); await goto(page, '/shop?lang=zh-Hant')
  })

  await step('14 產生合成 GLB、壞 GLB；員工上傳自製草稿（UI＋API）', staff, async () => {
    const root = process.env.FIGURA_API_ROOT || 'D:/Project/dev/figura-api'
    const generator = path.join(root, 'tools/models/make_test_glb.py')
    for (const broken of [false, true]) {
      const file = path.join(OUT, broken ? 'synthetic-broken.glb' : 'synthetic.glb')
      const result = spawnSync(process.env.E2E_PYTHON || 'python', [generator, file, ...(broken ? ['--broken'] : [])], { encoding: 'utf8', timeout: 20000, windowsHide: true })
      assert.equal(result.status, 0, redact(result.stderr || result.error?.message || 'GLB generator failed'))
      assert(fs.statSync(file).size > 20)
    }
    // Model editor is embedded in the existing product editor; discover its link from the menu.
    await goto(staff, '/admin/products')
    // The list is paginated buttons (no table, no search); page forward until our fixture appears.
    const row = staff.locator('button.product-row').filter({ hasText: fixtures.products[0].title })
    await staff.locator('button.product-row').first().waitFor()
    for (let i = 0; i < 50 && !(await row.count()); i++) {
      const next = staff.locator('.admin-pagination button').last()
      if (await next.isDisabled()) break
      await next.click(); await staff.waitForLoadState('networkidle')
    }
    await row.first().click()
    await staff.locator('.product-models').waitFor()
    const panel = staff.locator('.product-models')
    // setInputFiles ignores a disabled fieldset; the panel drops picks while sibling panels are still loading.
    const glbInput = panel.locator('input[type=file]')
    await poll(() => glbInput.isEnabled(), enabled => enabled)
    await glbInput.setInputFiles(path.join(OUT, 'synthetic.glb'))
    await panel.getByText(/已選：synthetic\.glb/).waitFor()
    await sel(panel, '來源').selectOption('SELF_MADE')
    // The geometry is procedural; AI assisted the generator code, it did not generate mesh content.
    await panel.getByLabel('此模型包含 AI 生成內容').uncheck()
    await panel.getByLabel('內部備註（選填）').fill(note)
    const result = await clickJson(staff, `/admin/products/${fixtures.products[0].id}/models`, () => panel.getByRole('button', { name: '上傳模型', exact: true }).click())
    fixtures.models.push(result.current); assert.equal(result.current.status, 'DRAFT'); assert.equal(result.current.sourceType, 'SELF_MADE'); assert.equal(result.current.aiGenerated, false)
  })
  await step('14 員工確認權利、啟用，商品 API 保留模型（UI＋API）', staff, async () => {
    const model = need(fixtures.models[0], 'model draft'), panel = staff.locator('.product-models')
    await panel.getByRole('button', { name: '編輯模型草稿', exact: true }).click()
    await panel.getByLabel('我確認本店有權公開此模型').check()
    const patched = await clickJson(staff, `/admin/products/${model.productId}/models/${model.id}`, () => panel.getByRole('button', { name: '儲存模型草稿', exact: true }).click(), 'PATCH')
    assert(patched.current.rightsConfirmedBy != null)
    const active = await clickJson(staff, `/admin/products/${model.productId}/models/${model.id}/activate`, () => panel.getByRole('button', { name: '啟用', exact: true }).click())
    assert.equal(active.current.status, 'ACTIVE')
    const product = await get(page, `/catalog/products/${model.productId}`)
    assert.equal(product.model?.id, model.id)
    evidence.model = { id: model.id, status: active.current.status, arEnabled: active.current.arEnabled }
  })
  await step('14 壞 GLB 上傳必須被拒、版本數不增加（API）', staff, async () => {
    const product = fixtures.products[0].id, before = await get(staff, `/admin/products/${product}/models`)
    const r = await multipart(staff, `/admin/products/${product}/models`, { name: 'broken.glb', type: 'model/gltf-binary', base64: fs.readFileSync(path.join(OUT, 'synthetic-broken.glb')).toString('base64') }, { meta: { requestId: uuid(), sourceType: 'SELF_MADE', aiGenerated: false, note } }, ['meta'])
    assert([400, 422].includes(r.status), `broken GLB should be rejected, got ${r.status}`)
    assert.equal((await get(staff, `/admin/products/${product}/models`)).length, before.length)
  })
  await step('14 即使模型已啟用，商品頁也只展示可放大的圖片（UI）', page, async () => {
    const model = need(evidence.model, 'confirmed active public model')
    const downloads = []
    const track = request => {
      if (new URL(request.url()).pathname.includes('/model/')) downloads.push(request.url())
    }
    page.on('request', track)
    try {
      await goto(page, `/shop/products/${fixtures.products[0].id}?lang=zh-Hant`)
      const gallery = page.locator('.product-gallery')
      const image = gallery.locator('.expand img')
      await image.waitFor()
      await image.evaluate(i => i.decode())
      assert.equal(await page.locator('model-viewer, .model-media').count(), 0)
      assert.equal(await page.getByRole('button', { name: /3D 檢視|以 AR 檢視/ }).count(), 0)
      await gallery.locator('.expand').click()
      await gallery.locator('dialog[open] img').evaluate(i => i.decode())
      await gallery.locator('dialog .close').click()
      await gallery.locator('dialog').waitFor({ state: 'hidden' })
      assert.deepEqual(downloads, [])
      await page.screenshot({ path: path.join(OUT, 'gallery-only.png'), fullPage: true })
      model.galleryOnly = true
    } finally { page.off('request', track) }
  })

  await step('15 AI 狀態、智慧搜尋 fallback 與模式紀錄（UI＋API）', staff, async () => {
    const status = await get(staff, '/admin/ai/status')
    assert.equal(typeof status.enabled, 'boolean')
    await goto(staff, '/admin/ai'); await staff.getByText(/AI/).first().waitFor()
    const search = await get(page, '/catalog/semantic-search?' + new URLSearchParams({ q: fixtures.products[0].title, limit: '24' }))
    assert(['KEYWORD', 'SEMANTIC'].includes(search.mode))
    if (!status.enabled) { assert.equal(search.mode, 'KEYWORD'); assert.equal(search.fallbackReason, 'DISABLED') }
    assert(search.items.some(p => p.id === fixtures.products[0].id), 'synthetic keyword must remain searchable')
    evidence.ai = { enabled: status.enabled, mode: search.mode, fallbackReason: search.fallbackReason || null }
  })
  await step('16 交易通知中心、未設定推播不可用、未設定 OAuth 不顯示按鈕（UI＋API）', page, async () => {
    await goto(page, '/shop/account?lang=zh-Hant')
    const preview = page.locator('#notice-preview')
    const inboxUrl = url => url.pathname === '/api/customer/notifications'
    let releaseInbox, loadingHeight
    const gate = new Promise(resolve => { releaseInbox = resolve })
    const holdInbox = async route => { await gate; await route.fallback() }
    await page.route(inboxUrl, holdInbox)
    try {
      await page.locator('.bell-trigger').click()
      await preview.locator('.preview-loading').waitFor()
      assert.equal((await preview.locator('.preview-loading').innerText()).trim(), '')
      assert.equal(await preview.locator('.preview-loading .fg-placeholder').count(), 4)
      assert.equal(await preview.locator('.entry, .nothing').count(), 0)
      loadingHeight = await preview.evaluate(el => el.offsetHeight)
    } finally {
      releaseInbox()
      await page.unroute(inboxUrl, holdInbox)
    }
    await preview.locator('.entry').first().waitFor()
    assert.equal(await preview.locator('.preview-loading').count(), 0)
    assert.equal(await preview.evaluate(el => el.offsetHeight), loadingHeight)
    await page.getByRole('link', { name: /查看全部通知/ }).click()
    await page.getByRole('button', { name: '訂單物流', exact: true }).click()
    const notices = await get(page, '/customer/notifications?page=1&pageSize=50')
    const own = notices.items.find(n => fixtures.orders.includes(n.orderId)); need(own, 'transaction notification for this run')
    // Unread titles carry a visually-hidden "（未讀）" inside the same span, so match the title span by substring.
    await page.locator('span.t').filter({ hasText: own.title }).first().waitFor()
    const push = await get(page, '/customer/push/config')
    if (!push.enabled) {
      assert.equal(await page.getByRole('button', { name: '啟用瀏覽器推播', exact: true }).count(), 0)
      await page.getByRole('link', { name: '通知設定', exact: true }).click()
      await page.getByRole('heading', { name: '推播裝置', exact: true }).waitFor()
      await page.getByText('尚未登錄推播裝置。', { exact: true }).waitFor()
      evidence.push = 'disabled: no subscribe action; device list remains readable'
    } else evidence.push = 'configured; outbound registration deliberately not invoked'
    const guest = await context('oauth-guest'); await goto(guest, '/shop/login?lang=zh-Hant')
    const providers = await get(guest, '/customer/auth/oidc/providers')
    if (!providers.length) { assert.equal(await guest.locator('.social button').count(), 0); assert.equal(await guest.locator('.social').count(), 0) }
    evidence.oidc = { configuredProviders: providers.length, loginButtons: await guest.locator('.social button').count() }
  })

  await step('11 建立限定合成商品的風控規則（API）', staff, async () => {
    const rule = await post(staff, '/admin/risk/rules', { requestId: uuid(), type: 'PRODUCT_LIMIT', params: { productId: fixtures.products[0].id, maxPerCustomer: 1, windowDays: 30 }, action: 'REVIEW', publicMessage: note, enabled: true })
    fixtures.rules.push(rule); assert(rule.enabled); assert.equal(rule.action, 'REVIEW')
    // The completed purchase above uses the allowance; both following purchases exceed it.
  })
  for (const action of ['approve', 'reject']) await step(`11 觸發審核→付款遭拒→員工 ${action}→訂單與事件狀態（UI＋API）`, page, async () => {
    need(fixtures.rules[0], 'risk rule')
    const id = await checkoutUI(), o = await customerOrder(id)
    const blocked = await api(page, 'POST', `/customer/orders/${id}/mock-payments`, { requestId: uuid(), expectedOrderVersion: o.version })
    assert.equal(blocked.status, 409); assert.match(JSON.stringify(blocked.json), /RISK_REVIEW|審核/)
    const event = (await get(staff, '/admin/risk/events?status=OPEN&page=1&pageSize=50')).items.find(e => e.orderId === id && e.ruleId === fixtures.rules[0].id)
    need(event, 'OPEN event for this order'); assert.equal(event.status, 'OPEN')
    const reviewed = await post(staff, `/admin/risk/events/${event.id}/${action}`, command(event.version))
    assert.equal(reviewed.status, action === 'approve' ? 'APPROVED' : 'REJECTED')
    const now = await customerOrder(id)
    assert.equal(now.status, action === 'approve' ? 'PENDING_PAYMENT' : 'CANCELLED')
    if (action === 'approve') {
      const p = await post(page, `/customer/orders/${id}/mock-payments`, { requestId: uuid(), expectedOrderVersion: now.version })
      assert.equal(p.payment.status, 'INITIATED')
      // End this synthetic order without creating another payment/fulfilment liability.
      await post(page, `/customer/orders/${id}/cancel`, { expectedVersion: now.version })
      assert.equal((await customerOrder(id)).status, 'CANCELLED')
    }
  })

  await step('10 個資匯出申請→下載 JSON 並核對本人資料（UI＋API）', page, async () => {
    await goto(page, '/shop/account/privacy?lang=zh-Hant')
    await page.locator('#export-password').fill(password)
    const x = await clickJson(page, '/customer/privacy/exports', () => page.getByRole('button', { name: '產生匯出檔', exact: true }).click())
    assert.equal(x.status, 'READY'); assert(x.sizeBytes > 0)
    const file = await api(page, 'GET', `/customer/privacy/exports/${x.id}/download`)
    assert.equal(file.status, 200); assert.match(file.headers['content-type'], /application\/json/); assert.match(file.headers['cache-control'], /no-store/)
    assert(JSON.stringify(file.json).includes(fixtures.customer.id)); assert(JSON.stringify(file.json).includes(email))
    assert(!JSON.stringify(file.json).includes(password), 'export contains password')
    const download = page.waitForEvent('download'); download.catch(() => {}); await page.getByRole('button', { name: '下載', exact: true }).click()
    const d = await download; assert.equal(await d.failure(), null); await d.delete()
    // PII export stays in browser memory only; report records no personal payload.
    evidence.privacyExport = { status: x.status, bytes: x.sizeBytes, ownerMatched: true }
  }, true)
  async function deletionUI() {
    await page.locator('#delete-password').fill(password); await page.locator('#delete-reason').fill(note)
    await page.getByLabel('我了解刪除後無法復原', { exact: true }).check()
    return clickJson(page, '/customer/privacy/deletion-requests', () => page.getByRole('button', { name: '申請刪除帳號', exact: true }).click())
  }
  await step('10 個資刪除申請→取消→再申請→員工核准（UI＋API）', page, async () => {
    await goto(page, '/shop/account/privacy?lang=zh-Hant')
    const first = await deletionUI(); assert.equal(first.status, 'REQUESTED')
    const cancelled = await clickJson(page, `/customer/privacy/deletion-requests/${first.id}/cancel`, () => page.getByRole('button', { name: '取消刪除申請', exact: true }).click())
    assert.equal(cancelled.status, 'CANCELLED')
    fixtures.deletion = await deletionUI(); assert.equal(fixtures.deletion.status, 'REQUESTED')
    const admin = await get(staff, `/admin/privacy/deletion-requests/${fixtures.deletion.id}`)
    assert.equal(admin.customerId, fixtures.customer.id, 'only this run customer may be reviewed')
    const approved = await post(staff, `/admin/privacy/deletion-requests/${fixtures.deletion.id}/approve`, command(admin.request.version))
    assert.equal(approved.request.status, 'APPROVED'); assert.equal(approved.customerId, fixtures.customer.id)
    fixtures.deletion = approved.request
    // Source enforces a fixed seven-day cooling period. Approval does not anonymize the customer.
    const blocked = await api(staff, 'POST', `/admin/privacy/deletion-requests/${fixtures.deletion.id}/execute`, { ...command(fixtures.deletion.version), confirm: true })
    assert.equal(blocked.status, 409); assert.match(JSON.stringify(blocked.json), /冷靜期/)
    assert.equal((await get(page, '/customer/me')).id, fixtures.customer.id)
    evidence.privacyDeletion = { id: fixtures.deletion.id, customerId: fixtures.customer.id, status: 'APPROVED', coolingUntil: fixtures.deletion.coolingUntil, executionBlocked: true }
  }, true)
  await step('10 個資實際匿名化（API）：七日冷靜期限制', page, async () => {
    need(fixtures.deletion?.status === 'APPROVED', 'approved deletion')
    skip('PrivacyService 固定七日冷靜期；本次已驗證 execute 回 409。需冷靜期後以此 run customerId 核對、結清 blockers，再由員工 execute；不改 DB 時鐘／資料繞過。')
  }, true)
} catch (e) {
  results.push({ name: 'Runner fatal / prerequisite', status: 'FAIL', reason: redact(e.stack || e).slice(0, 1500) })
  console.log('FAIL Runner fatal -', redact(e.message || e))
} finally {
  // All cleanup is scoped to IDs captured from this run's successful mutations. Never delete audits.
  // Run each cleanup independently so one failure cannot prevent subsequent unpublication.
  if (staff) {
    for (const id of fixtures.orders) await step(`清理：結清未付款／未結清合成訂單 ${id}（API）`, staff, async () => {
      const d = await get(staff, `/admin/orders/${id}`)
      if (d.order.status === 'PENDING_PAYMENT') {
        const o = await customerOrder(id); await post(page, `/customer/orders/${id}/cancel`, { expectedVersion: o.version })
        assert.equal((await customerOrder(id)).status, 'CANCELLED')
      } else if (d.order.status === 'PAID' && (await customerOrder(id)).fulfillment?.status !== 'DELIVERED') {
        // A flow failed between payment and refund/delivery: settle it, or report it instead of passing silently.
        // PAID + DELIVERED is a completed order and needs nothing.
        const o = await customerOrder(id)
        const r = await api(staff, 'POST', `/admin/orders/${id}/mock-refund`, { requestId: uuid(), expectedOrderVersion: o.version, note })
        // An unsettled synthetic order is a cleanup failure, not a documented limitation.
        assert(r.status === 200 && r.json?.code === 0, `PAID 合成訂單無法自動退款（HTTP ${r.status}），需人工結清：${id}`)
        assert.equal((await customerOrder(id)).status, 'REFUNDED')
      }
    })
    for (const id of fixtures.imports) await step(`清理：取消未完成合成匯入 ${id}（API）`, staff, async () => {
      let j = await get(staff, `/admin/imports/${id}`)
      if (['UPLOADED', 'VALIDATED', 'QUEUED', 'RUNNING'].includes(j.status)) {
        await post(staff, `/admin/imports/${id}/cancel`, { requestId: uuid(), expectedVersion: j.version })
        j = await get(staff, `/admin/imports/${id}`); assert.equal(j.status, 'CANCELLED')
      }
    })
    for (const p of fixtures.promotions) await step(`清理：結束合成優惠 ${p.id}（API）`, staff, async () => {
      const d = await get(staff, `/admin/promotions/${p.id}`)
      if (d.summary.status !== 'ENDED') await post(staff, `/admin/promotions/${p.id}/status`, { ...command(d.summary.version), status: 'ENDED' })
      assert.equal((await get(staff, `/admin/promotions/${p.id}`)).summary.status, 'ENDED')
    })
    for (const rule of fixtures.rules) await step(`清理：停用合成風控 ${rule.id}（API）`, staff, async () => {
      const r = (await get(staff, '/admin/risk/rules')).find(r => r.id === rule.id)
      must(await api(staff, 'PUT', `/admin/risk/rules/${r.id}`, { requestId: uuid(), expectedVersion: r.version, type: r.type, params: r.params, action: r.action, publicMessage: r.publicMessage, enabled: false }))
      assert.equal((await get(staff, '/admin/risk/rules')).find(x => x.id === r.id).enabled, false)
    })
    if (fixtures.take) await step('清理：未過帳合成盤點取消（API）', staff, async () => {
      const t = await get(staff, `/admin/inventory/stocktakes/${fixtures.take.id}`)
      if (['OPEN', 'COUNTED'].includes(t.status)) await post(staff, `/admin/inventory/stocktakes/${t.id}/cancel`, command(t.version))
    })
    if (fixtures.po) await step('清理：關閉／取消合成採購單（API）', staff, async () => {
      const p = await get(staff, `/admin/purchasing/orders/${fixtures.po.id}`)
      if (['DRAFT', 'SUBMITTED', 'RECEIVED'].includes(p.status)) {
        const action = p.status === 'RECEIVED' ? 'close' : 'cancel'
        const r = await post(staff, `/admin/purchasing/orders/${p.id}/${action}`, command(p.version))
        assert.equal(r.current.status, action === 'close' ? 'CLOSED' : 'CANCELLED')
      } else if (p.status !== 'CLOSED' && p.status !== 'CANCELLED') {
        evidence.openPurchaseOrder = { id: p.id, status: p.status }
        skip('已核准／部分到貨採購單無直接取消端點；保留文件與稽核，需後續收貨／結清。')
      }
    })
    if (fixtures.warehouse) await step('清理：調回本次第二倉庫存並停用倉庫（API）', staff, async () => {
      for (const p of fixtures.products) {
        const sku = p.skus[0].id, b = await stock(sku), qty = onHand(b, fixtures.warehouse.id)
        if (qty) await post(staff, '/admin/inventory/transfers', { ...command(b.inventory.version), skuId: sku, qty, from: { warehouseId: fixtures.warehouse.id, locationId: null }, to: { warehouseId: fixtures.main.id, locationId: null } })
        assert.equal(onHand(await stock(sku), fixtures.warehouse.id), 0)
      }
      const w = (await get(staff, '/admin/inventory/warehouses')).find(w => w.id === fixtures.warehouse.id)
      must(await api(staff, 'DELETE', `/admin/inventory/warehouses/${w.id}`, command(w.version)))
      assert.equal((await get(staff, '/admin/inventory/warehouses')).find(x => x.id === w.id).enabled, false)
    })
    if (fixtures.supplier) await step('清理：停用合成供應商（API）', staff, async () => {
      const s = await get(staff, `/admin/purchasing/suppliers/${fixtures.supplier.id}`)
      must(await api(staff, 'DELETE', `/admin/purchasing/suppliers/${s.id}`, command(s.version)))
      assert.equal((await get(staff, `/admin/purchasing/suppliers/${s.id}`)).enabled, false)
    })
    if (fixtures.tier) await step('清理：停用合成會員等級（API）', staff, async () => {
      const t = (await get(staff, '/admin/member-tiers')).find(t => t.id === fixtures.tier.id)
      must(await api(staff, 'PUT', `/admin/member-tiers/${t.id}`, { code: t.code, name: t.name, rank: t.rank, thresholdTwd: t.thresholdTwd, pointRateBp: t.pointRateBp, birthdayPoints: t.birthdayPoints, benefits: t.benefits, enabled: false, expectedVersion: t.version }))
      assert.equal((await get(staff, '/admin/member-tiers')).find(x => x.id === t.id).enabled, false)
    })
    for (const model of fixtures.models) await step(`清理：退役模型並保留墓碑 ${model.id}（API）`, staff, async () => {
      let m = (await get(staff, `/admin/products/${model.productId}/models`)).find(m => m.id === model.id)
      if (m.status === 'ACTIVE') m = (await post(staff, `/admin/products/${m.productId}/models/${m.id}/retire`, { requestId: uuid(), expectedVersion: m.version })).current
      if (m.status !== 'DELETED') must(await api(staff, 'DELETE', `/admin/products/${m.productId}/models/${m.id}`, { requestId: uuid(), expectedVersion: m.version }))
      assert.equal((await get(staff, `/admin/products/${m.productId}/models`)).find(x => x.id === m.id).status, 'DELETED')
    })
    for (const p of fixtures.products) {
      await step(`清理：finally 下架合成商品 ${p.id}（API）`, staff, async () => {
        const cur = await get(staff, `/admin/products/${p.id}`)
        if (cur.status === 'PUBLISHED') must(await api(staff, 'PATCH', `/admin/products/${p.id}/publication`, { expectedVersion: cur.version, published: false }))
        assert.notEqual((await get(staff, `/admin/products/${p.id}`)).status, 'PUBLISHED')
      })
      await step(`清理：封存合成商品 ${p.id}，保留稽核（API）`, staff, async () => {
        const cur = await get(staff, `/admin/products/${p.id}`)
        if (cur.status !== 'ARCHIVED') must(await api(staff, 'DELETE', `/admin/products/${p.id}?expectedVersion=${cur.version}`))
        assert.equal((await get(staff, `/admin/products/${p.id}`)).status, 'ARCHIVED')
      })
    }
    if (fixtures.staffId) await step('清理：停用合成審核員工（API）', staff, async () => {
      // This run's newly created staff is the newest entry; search bounded pages, never guess an ID.
      let found
      for (let p = 1; p <= 100; p++) { const list = await get(staff, `/admin/access/staff?page=${p}&pageSize=50`); found = list.items.find(s => s.id === fixtures.staffId); if (found || p * list.pageSize >= list.total) break }
      const s = need(found, 'synthetic staff')
      must(await api(staff, 'PUT', `/admin/access/staff/${s.id}`, { ...command(s.version), enabled: false, roleIds: s.roleIds }))
    }, true)
    if (fixtures.roleId) await step('清理：停用合成審核角色（API）', staff, async () => {
      let found
      for (let p = 1; p <= 100; p++) { const list = await get(staff, `/admin/access/roles?page=${p}&pageSize=50`); found = list.items.find(s => s.id === fixtures.roleId); if (found || p * list.pageSize >= list.total) break }
      const r = need(found, 'synthetic role')
      must(await api(staff, 'PUT', `/admin/access/roles/${r.id}`, { ...command(r.version), name: r.name, description: r.description, enabled: false, permissionIds: r.permissionIds }))
    })
  }
  // Do not lose close-time failures or prevent report output when browser teardown fails.
  await step('結束：瀏覽器未處理錯誤核對', null, async () => {
    const all = [...problems.values()].flat(); assert.equal(all.length, 0, all.join('; '))
  })
  await step('結束：關閉瀏覽器', null, async () => { if (browser) await browser.close() })
  const count = status => results.filter(r => r.status === status).length
  const passed = count('PASS'), failed = count('FAIL'), skipped = count('SKIP')
  const report = { runId, base: base.origin, passed, failed, skipped, evidence,
    synthetic: { products: fixtures.products.map(p => p.id), orders: fixtures.orders, promotions: fixtures.promotions.map(p => p.id), customer: fixtures.customer?.id, deletion: fixtures.deletion?.id, recon: fixtures.recon },
    results, warnings: [...new Set(warnings)] }
  fs.writeFileSync(path.join(OUT, 'results.json'), redact(JSON.stringify(report, null, 2)))
  console.log(`\nPASS ${passed} / FAIL ${failed} / SKIP ${skipped} -> ${path.join(OUT, 'results.json')}`)
  if (failed) process.exitCode = 1
  stopVite()
}
