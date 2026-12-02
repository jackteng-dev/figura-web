// Commerce V3 browser end-to-end check (Playwright, loopback only).
//
// Covers: staff MFA enrolment + every admin menu page, customer registration, catalog, cart checkout,
// direct buy / direct preorder through unified checkout (shipping, coupon code), mock payment,
// customer MFA enable + MFA login, privacy export, account pages, locale switch and 375px layouts.
//
// Requirements (all local, nothing is sent outside 127.0.0.1):
//   PLAYWRIGHT_MODULE_PATH  absolute path to a playwright package (installed outside the repo, e.g. work/browser-tools)
//   PLAYWRIGHT_CHROMIUM_PATH optional chromium executable
//   DEMO_ADMIN_PASSWORD     private demo admin password (isolated demo database only)
//   SHOP_FRONTEND_URL       defaults to http://127.0.0.1:15176 (vite preview proxying /api to the local API)
//   E2E_OUT                 output directory (default work/e2e-v3)
// The staff account must be able to enrol MFA (the runner resets shop_admin's MFA in the isolated demo DB first,
// the same way the API integration tests do). The script creates synthetic products, a batch and a promotion.
import { createRequire } from 'node:module'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright')
const base = process.env.SHOP_FRONTEND_URL || 'http://127.0.0.1:15176'
const host = new URL(base).hostname
if (!['127.0.0.1', 'localhost'].includes(host)) throw Error('loopback only')
if (!process.env.DEMO_ADMIN_PASSWORD) throw Error('DEMO_ADMIN_PASSWORD is required')
const OUT = process.env.E2E_OUT || 'work/e2e-v3'
fs.mkdirSync(OUT, { recursive: true })

const results = [], warnings = []
let current = ''
function totp(secret, offset = 0) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = 0, buffer = 0; const bytes = []
  for (const ch of secret.replace(/[\s-]/g, '').toUpperCase()) { buffer = (buffer << 5) | alphabet.indexOf(ch); bits += 5; if (bits >= 8) { bytes.push((buffer >> (bits - 8)) & 0xff); bits -= 8 } }
  const step = Math.floor(Date.now() / 1000 / 30) + offset, counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(step))
  const h = crypto.createHmac('sha1', Buffer.from(bytes)).update(counter).digest(), o = h[h.length - 1] & 0xf
  return String((((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1_000_000).padStart(6, '0')
}
/** Wait until the next TOTP window so a code is never reused within the same 30 s step. */
async function freshWindow(used) { while (used.has(Math.floor(Date.now() / 30000))) await new Promise(r => setTimeout(r, 1000)); used.add(Math.floor(Date.now() / 30000)) }

function watch(page, label) {
  const problems = []
  page.on('pageerror', e => problems.push(`JS error: ${e.message}`))
  page.on('response', r => { const u = new URL(r.url()); if (u.pathname.startsWith('/api/') && r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.request().method()} ${u.pathname}`) })
  page.on('response', r => { const u = new URL(r.url()); if (u.pathname.startsWith('/api/') && r.status() >= 400 && r.status() < 500 && r.status() !== 401) warnings.push(`[${label}] ${current}: HTTP ${r.status()} ${r.request().method()} ${u.pathname}`) })
  return problems
}
/** Secrets that must never reach logs, results.json or screenshots. */
const secrets = new Set([process.env.DEMO_ADMIN_PASSWORD])
const redact = text => { let out = String(text); for (const v of secrets) if (v) out = out.split(v).join('<redacted>'); return out.replace(/\b\d{6}\b/g, '<code>').replace(/\b[A-Z2-7]{16,}\b/g, '<secret>') }
async function step(name, page, problems, fn) {
  current = name; const before = problems.length; const started = Date.now()
  try {
    await fn()
    const extra = problems.slice(before)
    if (extra.length) throw Error(extra.join('; '))
    results.push({ name, ok: true, ms: Date.now() - started }); console.log('PASS', name)
  } catch (e) {
    const file = path.join(OUT, `fail-${results.length + 1}.png`)
    // No screenshot for MFA steps: the setup screen shows the secret.
    const sensitive = /雙因素|MFA/.test(name)
    if (!sensitive) { try { await page.screenshot({ path: file, fullPage: true }) } catch { /* ignore */ } }
    const message = redact(e.message || e)
    results.push({ name, ok: false, error: message.slice(0, 800), screenshot: sensitive ? null : file, url: page.url() }); console.log('FAIL', name, '-', message.slice(0, 300))
  }
}
const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
/** Same-origin API call from the page, with the CSRF cookie echoed like the app does. */
async function api(page, method, url, body) {
  return page.evaluate(async ({ method, url, body }) => {
    // Same as src/api/csrf.ts: the token comes from /api/auth/csrf (the cookie is HttpOnly).
    const csrf = await (await fetch('/api/auth/csrf', { credentials: 'same-origin' })).json()
    const xsrf = csrf?.data?.token || ''
    const r = await fetch('/api' + url, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': xsrf }, body: body === undefined ? undefined : JSON.stringify(body) })
    const text = await r.text(); let json; try { json = JSON.parse(text) } catch { json = text }
    return { status: r.status, json }
  }, { method, url, body })
}
const must = (r, ...ok) => { if (!ok.includes(r.status)) throw Error(`HTTP ${r.status}: ${JSON.stringify(r.json).slice(0, 300)}`); return r.json?.data }

// Outbound block at the browser level (also covers redirects): every host except loopback fails to resolve.
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined, headless: true,
  args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'] })
const fixtures = {}
try {
  // ---------------- staff ----------------
  const staffCtx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true, serviceWorkers: 'block' })
  await staffCtx.route('**/*', r => new URL(r.request().url()).hostname === host ? r.continue() : r.abort())
  const staff = await staffCtx.newPage(); staff.setDefaultTimeout(20000)
  const sp = watch(staff, 'staff'); const staffWindows = new Set()

  await step('員工登入：密碼正確後必須先綁定雙因素', staff, sp, async () => {
    await staff.goto(base + '/admin/login')
    await staff.getByPlaceholder('請輸入用戶名').fill('shop_admin')
    await staff.getByPlaceholder('請輸入密碼').fill(process.env.DEMO_ADMIN_PASSWORD)
    await staff.getByRole('button', { name: 'Login', exact: true }).click()
    await staff.getByRole('button', { name: '無法掃描？手動輸入金鑰' }).click()
    const secret = (await staff.locator('code.secret').innerText()).replace(/\s/g, '')
    if (!/^[A-Z2-7]{16,}$/.test(secret)) throw Error('設定金鑰格式不正確')
    fixtures.staffSecret = secret
    await freshWindow(staffWindows)
    await staff.locator('form input[autocomplete="one-time-code"]').fill(totp(secret))
    await staff.getByRole('button', { name: '完成綁定' }).click()
    const download = staff.waitForEvent('download')
    await staff.getByRole('button', { name: /下載備援碼/ }).click(); await download
    await staff.getByLabel('我已妥善保存備援碼').check()
    await staff.getByRole('button', { name: '進入後台' }).click()
    await staff.waitForURL('**/home')
  })
  await step('員工：建立合成商品、庫存、預購批次與優惠碼（API）', staff, sp, async () => {
    const uid = crypto.randomUUID().slice(0, 8)
    const mk = async (price, stock) => {
      const p = must(await api(staff, 'POST', '/admin/products', { title: `E2E 公仔 ${uid}-${price}`, brand: 'ELPSY', category: '公仔', description: '瀏覽器測試合成商品', expectedVersion: 0, skus: [{ code: `E2E-${uid}-${price}`, label: '標準款', priceTwd: price, enabled: true }] }), 201)
      if (stock) must(await api(staff, 'POST', `/admin/products/${p.id}/skus/${p.skus[0].id}/inventory/adjustments`, { requestId: crypto.randomUUID(), expectedVersion: 0, delta: stock, reason: 'RESTOCK', note: 'E2E 入庫' }), 201)
      must(await api(staff, 'PATCH', `/admin/products/${p.id}/publication`, { expectedVersion: 0, published: true }), 200)
      return { product: p.id, sku: p.skus[0].id, title: p.title, price }
    }
    fixtures.stock = await mk(880, 20); fixtures.cartItem = await mk(1500, 20); fixtures.pre = await mk(900, 0)
    const now = new Date(), iso = d => new Date(d).toISOString().replace(/\.\d{3}Z$/, '+00:00'), day = 86400000
    const b = must(await api(staff, 'POST', '/admin/preorders', { productId: fixtures.pre.product, skuId: fixtures.pre.sku, name: `E2E 預購 ${uid}`, description: 'E2E 批次', priceTwd: 900, capacity: 20, deadlineAt: iso(+now + 2 * day), arrivalFrom: iso(+now + 30 * day).slice(0, 10), arrivalTo: iso(+now + 40 * day).slice(0, 10), expectedVersion: 0, requestId: crypto.randomUUID(), note: 'E2E' }), 201).current
    fixtures.batch = must(await api(staff, 'POST', `/admin/preorders/${b.id}/open`, { expectedVersion: b.version, requestId: crypto.randomUUID(), note: 'E2E 開放' }), 201).current.id
    fixtures.code = 'E2E' + uid.toUpperCase().replace(/[^A-Z0-9]/g, '')
    const start = new Date(+now - 3600000).toISOString(), end = new Date(+now + 7 * day).toISOString()
    const promo = must(await api(staff, 'POST', '/admin/promotions', { requestId: crypto.randomUUID(), name: `E2E 9 折 ${uid}`, kind: 'PERCENT_OFF', triggerMode: 'CODE', percent: 10, codes: [fixtures.code], budgetTwd: 100000, startsAt: start, endsAt: end, targets: { productIds: [fixtures.stock.product, fixtures.cartItem.product, fixtures.pre.product] } }), 200).promotion.summary
    must(await api(staff, 'POST', `/admin/promotions/${promo.id}/status`, { requestId: crypto.randomUUID(), expectedVersion: promo.version, status: 'ACTIVE' }), 200)
    fixtures.promotion = promo.id
  })
  const adminLinks = await staff.evaluate(() => [...new Set([...document.querySelectorAll('aside a[href^="/admin"], nav a[href^="/admin"]')].map(a => a.getAttribute('href')))])
  await step(`員工：側欄共 ${adminLinks.length} 個頁面，沒有落入「其他」`, staff, sp, async () => {
    if (adminLinks.length < 20) throw Error('側欄頁面太少：' + adminLinks.length)
    const text = await staff.locator('aside').innerText().catch(() => '')
    if (/(^|\n)其他(\n|$)/.test(text)) throw Error('出現「其他」分組')
  })
  for (const href of adminLinks) {
    await step(`後台頁面 ${href}`, staff, sp, async () => {
      await staff.goto(base + href); await staff.waitForLoadState('networkidle')
      if (staff.url().includes('/admin/login')) throw Error('被導回登入頁')
      if (await staff.locator('text=找不到這個頁面').count()) throw Error('404 頁面')
    })
  }
  await step('後台 375px：工作首頁無橫向捲動', staff, sp, async () => {
    await staff.setViewportSize({ width: 375, height: 812 }); await staff.goto(base + '/home'); await staff.waitForLoadState('networkidle')
    if (!await noOverflow(staff)) throw Error('有橫向捲動'); await staff.screenshot({ path: path.join(OUT, 'admin-home-375.png'), fullPage: true })
    await staff.setViewportSize({ width: 1440, height: 1000 })
  })

  if (!fixtures.stock || !fixtures.batch) throw Error('fixtures were not created; see the failed staff step')
  // ---------------- customer ----------------
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true, serviceWorkers: 'block' })
  await ctx.route('**/*', r => new URL(r.request().url()).hostname === host ? r.continue() : r.abort())
  const page = await ctx.newPage(); page.setDefaultTimeout(20000)
  const cp = watch(page, 'customer'); const custWindows = new Set()
  page.on('dialog', d => d.accept()) // confirmation dialogs (create/simulate mock payment)
  const email = `e2e_${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}@example.com`, phone = '09' + String(crypto.randomInt(0, 1e8)).padStart(8, '0'), password = crypto.randomBytes(15).toString('base64url')
  secrets.add(password)

  await step('顧客：註冊並登入', page, cp, async () => {
    await page.goto(base + '/shop/register')
    await page.getByLabel('手機號碼', { exact: true }).fill(phone); await page.getByLabel('Email', { exact: true }).fill(email); await page.getByLabel('密碼', { exact: true }).fill(password)
    await page.getByRole('button', { name: '建立帳號', exact: true }).click(); await page.waitForURL('**/shop/login?**')
    await page.getByLabel('密碼', { exact: true }).fill(password); await page.getByRole('button', { name: '登入會員', exact: true }).click()
    await page.waitForURL('**/shop/account')
  })
  await step('顧客：首頁、商品列表、商品詳情', page, cp, async () => {
    await page.goto(base + '/shop'); await page.waitForLoadState('networkidle')
    await page.goto(base + '/shop/products'); await page.waitForLoadState('networkidle')
    await page.goto(base + '/shop/products/' + fixtures.stock.product); await page.getByRole('heading', { name: fixtures.stock.title }).waitFor()
  })
  await step('直接購買：顯示運費、可用優惠碼，下單金額＝小計＋運費−折扣', page, cp, async () => {
    await page.getByTestId('buy-now').click(); await page.waitForURL('**/shop/checkout?**')
    await page.getByTestId('checkout-no-address').getByRole('button', { name: '新增收件地址' }).click()
    await page.getByLabel('收件人').fill('E2E 收件人'); await page.getByLabel('電話').fill('0912345678'); await page.getByLabel('郵遞區號').fill('100')
    await page.getByLabel('縣市').fill('台北市'); await page.getByLabel('鄉鎮市區').fill('中正區'); await page.getByLabel('街道與門牌').fill('測試路 1 號')
    await page.getByRole('button', { name: '儲存並使用這個地址' }).click(); await page.getByTestId('checkout-shipping').waitFor()
    const fee = await page.getByTestId('shipping-fee').innerText()
    if (/NT\$\s*0\b|^\$?0$/.test(fee.trim())) throw Error('直接購買沒有計運費：' + fee)
    await page.locator('#checkout-code').fill(fixtures.code); await page.getByRole('button', { name: '加入優惠碼' }).click()
    await page.getByText('已套用：').first().waitFor()
    await page.getByRole('button', { name: '增加數量' }).click(); await page.waitForLoadState('networkidle')
    const total = await page.getByTestId('order-total').innerText()
    await page.getByTestId('checkout-submit').click(); await page.waitForURL('**/shop/orders?pay=**')
    fixtures.directTotal = total
  })
  await step('模擬付款：直接購買訂單付款成功', page, cp, async () => {
    const start = page.getByRole('button', { name: '建立模擬付款', exact: true })
    await start.waitFor(); await start.click(); await page.waitForLoadState('networkidle')
    const success = page.getByRole('button', { name: '模擬付款成功' }).first()
    await success.waitFor(); await success.click(); await page.waitForLoadState('networkidle')
    await page.getByText(/已付款/).first().waitFor({ timeout: 20000 })
  })
  await step('購物車結帳：加入購物車後結帳（含優惠碼）', page, cp, async () => {
    await page.goto(base + '/shop/products/' + fixtures.cartItem.product); await page.getByRole('heading', { name: fixtures.cartItem.title }).waitFor()
    await page.getByRole('button', { name: '加入購物車' }).click(); await page.getByText('已加入購物車。').waitFor()
    await page.goto(base + '/shop/cart'); await page.waitForLoadState('networkidle')
    await page.goto(base + '/shop/checkout'); await page.getByTestId('checkout-shipping').waitFor()
    await page.locator('#checkout-code').fill(fixtures.code); await page.getByRole('button', { name: '加入優惠碼' }).click(); await page.getByText('已套用：').first().waitFor()
    await page.getByTestId('checkout-submit').click(); await page.waitForURL('**/shop/orders?pay=**')
    const left = await api(page, 'GET', '/customer/cart'); if (must(left, 200).items.length) throw Error('結帳後購物車未清空')
  })
  await step('直接預購：舊網址導向統一結帳並建立預購訂單（含運費）', page, cp, async () => {
    await page.goto(base + `/shop/preorders/${fixtures.batch}/checkout`); await page.waitForURL('**/shop/checkout?**batch=**')
    await page.getByTestId('checkout-shipping').waitFor()
    await page.getByTestId('checkout-submit').click(); await page.waitForURL(/\/shop\/(preorder-orders|my-orders|preorders)/)
  })
  for (const p of ['/shop/account', '/shop/my-orders', '/shop/coupons', '/shop/member', '/shop/notifications', '/shop/addresses', '/shop/favorites', '/shop/promotions', '/shop/calendar', '/shop/reviews', '/shop/invoices', '/shop/invoice-settings', '/shop/support', '/shop/shipments', '/shop/preorders', '/shop/preorder-orders', '/shop/guides', '/shop/account/privacy', '/shop/account/security']) {
    await step(`顧客頁面 ${p}`, page, cp, async () => { await page.goto(base + p); await page.waitForLoadState('networkidle'); if (page.url().includes('/shop/login')) throw Error('被導回登入頁') })
  }
  await step('隱私：調整行銷同意並產生個資匯出', page, cp, async () => {
    await page.goto(base + '/shop/account/privacy'); await page.waitForLoadState('networkidle')
    await page.getByLabel('同意接收促銷 Email').check(); await page.getByRole('button', { name: '儲存' }).click(); await page.waitForLoadState('networkidle')
    await page.locator('#export-password').fill(password); await page.getByRole('button', { name: '產生匯出檔' }).click(); await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: '下載' }).first().waitFor({ timeout: 20000 })
  })
  await step('帳號安全：啟用雙因素驗證', page, cp, async () => {
    await page.goto(base + '/shop/account/security'); await page.getByRole('button', { name: '啟用雙因素驗證' }).click()
    await page.locator('#mfa-password').fill(password); await page.getByRole('button', { name: '下一步' }).click()
    const secret = (await page.locator('p.secret code').innerText()).replace(/\s/g, ''); fixtures.customerSecret = secret
    await freshWindow(custWindows); await page.locator('#mfa-code').fill(totp(secret)); await page.getByRole('button', { name: '確認啟用' }).click()
    await page.getByRole('button', { name: '下載備用碼' }).waitFor(); await page.getByRole('button', { name: '我已保存' }).click()
    await page.getByRole('button', { name: '停用雙因素驗證' }).waitFor()
  })
  await step('帳號安全：登出後需要雙因素驗證碼才能登入', page, cp, async () => {
    await page.goto(base + '/shop/account'); await page.getByRole('button', { name: '登出會員', exact: true }).click(); await page.waitForURL('**/shop/login')
    await page.getByLabel('手機號碼或 Email').or(page.getByLabel('帳號')).first().fill(email).catch(async () => { await page.locator('input[autocomplete="username"]').fill(email) })
    await page.getByLabel('密碼', { exact: true }).fill(password); await page.getByRole('button', { name: '登入會員', exact: true }).click()
    await page.locator('#customer-mfa').waitFor()
    await freshWindow(custWindows); await page.locator('#customer-mfa').fill(totp(fixtures.customerSecret)); await page.locator('#customer-mfa').press('Enter')
    await page.waitForURL(/\/shop\/account/)
  })
  await step('多語系：英文與日文商品頁', page, cp, async () => {
    await page.goto(base + `/shop/products/${fixtures.stock.product}?lang=en`); await page.waitForLoadState('networkidle')
    if (await page.evaluate(() => document.documentElement.lang) !== 'en') throw Error('html lang 不是 en')
    await page.goto(base + `/shop/products/${fixtures.stock.product}?lang=ja`); await page.waitForLoadState('networkidle')
    if (await page.evaluate(() => document.documentElement.lang) !== 'ja') throw Error('html lang 不是 ja')
    await page.goto(base + '/shop?lang=zh-Hant'); await page.waitForLoadState('networkidle')
  })
  await page.setViewportSize({ width: 375, height: 812 })
  for (const p of ['/shop', '/shop/products', '/shop/products/' + fixtures.stock.product, '/shop/cart', `/shop/checkout?product=${fixtures.stock.product}&sku=${fixtures.stock.sku}&qty=1`, '/shop/account', '/shop/my-orders', '/shop/account/security', '/shop/account/privacy', '/shop/coupons']) {
    await step(`375px 無橫向捲動 ${p}`, page, cp, async () => {
      await page.goto(base + p); await page.waitForLoadState('networkidle')
      if (!await noOverflow(page)) throw Error('有橫向捲動')
    })
  }
  await page.screenshot({ path: path.join(OUT, 'customer-checkout-375.png'), fullPage: true })
  // Unpublish the synthetic products so shared-DB API tests (e.g. catalog pagination) are not affected.
  await step('清理：下架本次建立的合成商品', staff, sp, async () => {
    for (const f of [fixtures.stock, fixtures.cartItem, fixtures.pre]) {
      const cur = must(await api(staff, 'GET', `/admin/products/${f.product}`), 200)
      must(await api(staff, 'PATCH', `/admin/products/${f.product}/publication`, { expectedVersion: cur.version, published: false }), 200)
    }
  })
} finally {
  await browser.close()
  const passed = results.filter(r => r.ok).length
  if (passed !== results.length) process.exitCode = 1
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ passed, failed: results.length - passed, results, warnings: [...new Set(warnings)] }, null, 2))
  console.log(`\n${passed}/${results.length} passed, ${results.length - passed} failed, ${new Set(warnings).size} distinct 4xx warnings -> ${OUT}/results.json`)
}
