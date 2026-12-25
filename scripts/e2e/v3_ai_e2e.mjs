// Commerce V3 local-AI browser check (Playwright, loopback only, real local Ollama models).
//
// Covers: AI status page, background index coverage, semantic search (smart search toggle), policy assistant (RAG
// over a published policy), image search with a near-duplicate picture, staff product draft and ops question.
//
// Requirements (all local, nothing is sent outside 127.0.0.1):
//   PLAYWRIGHT_MODULE_PATH, PLAYWRIGHT_CHROMIUM_PATH, DEMO_ADMIN_PASSWORD, SHOP_FRONTEND_URL, E2E_OUT  (see v3_browser_e2e.mjs)
//   The API must run with SHOP_AI_ENABLED / SUPPORT / IMAGE_SEARCH / INDEX_WORKER enabled against a local Ollama,
//   and a published POLICY page must exist (the runner seeds one in the isolated demo DB).
// Model output is not deterministic: checks assert structure and grounding (citations, expected product first),
// and the raw answers are written to results.json for a human to judge quality.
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
const OUT = process.env.E2E_OUT || 'work/e2e-ai'
fs.mkdirSync(OUT, { recursive: true })

const results = [], samples = []
let current = ''
function totp(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = 0, buffer = 0; const bytes = []
  for (const ch of secret.replace(/[\s-]/g, '').toUpperCase()) { buffer = (buffer << 5) | alphabet.indexOf(ch); bits += 5; if (bits >= 8) { bytes.push((buffer >> (bits - 8)) & 0xff); bits -= 8 } }
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)))
  const h = crypto.createHmac('sha1', Buffer.from(bytes)).update(counter).digest(), o = h[h.length - 1] & 0xf
  return String((((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1_000_000).padStart(6, '0')
}
function watch(page) {
  const problems = []
  page.on('pageerror', e => problems.push(`JS error: ${e.message}`))
  page.on('response', r => { const u = new URL(r.url()); if (u.pathname.startsWith('/api/') && r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.request().method()} ${u.pathname}`) })
  return problems
}
const secrets = new Set([process.env.DEMO_ADMIN_PASSWORD])
const redact = text => { let out = String(text); for (const v of secrets) if (v) out = out.split(v).join('<redacted>'); return out.replace(/\b\d{6}\b/g, '<code>').replace(/\b[A-Z2-7]{16,}\b/g, '<secret>') }
async function step(name, page, problems, fn) {
  current = name; const before = problems.length; const started = Date.now()
  try {
    await fn()
    const extra = problems.slice(before); if (extra.length) throw Error(extra.join('; '))
    results.push({ name, ok: true, ms: Date.now() - started }); console.log('PASS', name, `(${Date.now() - started} ms)`)
  } catch (e) {
    const file = path.join(OUT, `fail-${results.length + 1}.png`)
    const sensitive = /雙因素|MFA/.test(name) || page.url().includes('/admin/login') || await page.locator('code.secret').count().catch(() => 1) > 0
    if (!sensitive) { try { await page.screenshot({ path: file, fullPage: true }) } catch { /* ignore */ } }
    const message = redact(e.message || e)
    results.push({ name, ok: false, error: message.slice(0, 800), screenshot: sensitive ? null : file, url: page.url() }); console.log('FAIL', name, '-', message.slice(0, 300))
  }
}
async function api(page, method, url, body) {
  return page.evaluate(async ({ method, url, body }) => {
    const csrf = await (await fetch('/api/auth/csrf', { credentials: 'same-origin' })).json()
    const r = await fetch('/api' + url, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': csrf?.data?.token || '' }, body: body === undefined ? undefined : JSON.stringify(body) })
    const text = await r.text(); let json; try { json = JSON.parse(text) } catch { json = text }
    return { status: r.status, json }
  }, { method, url, body })
}
async function upload(page, url, fields, png) {
  return page.evaluate(async ({ url, fields, b64 }) => {
    const csrf = await (await fetch('/api/auth/csrf', { credentials: 'same-origin' })).json()
    const form = new FormData(); for (const [k, v] of Object.entries(fields)) form.append(k, String(v))
    form.append('file', new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'image/png' }), 'fixture.png')
    const r = await fetch('/api' + url, { method: 'POST', credentials: 'same-origin', headers: { 'X-XSRF-TOKEN': csrf?.data?.token || '' }, body: form })
    const text = await r.text(); let json; try { json = JSON.parse(text) } catch { json = text }
    return { status: r.status, json }
  }, { url, fields, b64: png.toString('base64') })
}
const must = (r, ...ok) => { if (!ok.includes(r.status)) throw Error(`HTTP ${r.status}: ${JSON.stringify(r.json).slice(0, 300)}`); return r.json?.data }
const sleep = ms => new Promise(r => setTimeout(r, ms))

/** Synthetic product pictures rendered locally (no external images). */
const PICTURES = {
  red: `<div style="width:320px;height:320px;background:#fff3f0;display:flex;align-items:center;justify-content:center"><div style="width:220px;height:220px;border-radius:50%;background:#d62828"></div></div>`,
  blue: `<div style="width:320px;height:320px;background:#0b1d51;position:relative"><div style="position:absolute;left:40px;top:60px;width:240px;height:120px;background:#5fa8d3"></div><div style="position:absolute;left:90px;top:200px;width:140px;height:80px;background:#cae9ff"></div></div>`,
  green: `<div style="width:320px;height:320px;background:repeating-linear-gradient(90deg,#2a9d8f 0 40px,#e9f5db 40px 80px)"></div>`,
}
async function picture(page, html, tweak = '') {
  await page.setContent(`<body style="margin:0">${html.replace('<div ', `<div ${tweak ? `data-t="1" ` : ''}`)}${tweak}</body>`)
  return page.screenshot({ clip: { x: 0, y: 0, width: 320, height: 320 }, type: 'png' })
}

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined, headless: true,
  args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'] })
const fixtures = { products: [] }
try {
  const staffCtx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true, serviceWorkers: 'block' })
  await staffCtx.route('**/*', r => { const u = r.request().url(); return u.startsWith('data:') || u === 'about:blank' || new URL(u).hostname === host ? r.continue() : r.abort() })
  const staff = await staffCtx.newPage(); staff.setDefaultTimeout(30000)
  const sp = watch(staff); fixtures.staff = staff
  const draw = await staffCtx.newPage()

  await step('員工登入並綁定雙因素', staff, sp, async () => {
    await staff.goto(base + '/admin/login')
    await staff.getByPlaceholder('請輸入用戶名').fill('shop_admin')
    await staff.getByPlaceholder('請輸入密碼').fill(process.env.DEMO_ADMIN_PASSWORD)
    await staff.getByRole('button', { name: 'Login', exact: true }).click()
    await staff.getByRole('button', { name: '無法掃描？手動輸入金鑰' }).click()
    const secret = (await staff.locator('code.secret').innerText()).replace(/\s/g, '')
    await staff.locator('form input[autocomplete="one-time-code"]').fill(totp(secret))
    await staff.getByRole('button', { name: '完成綁定' }).click()
    const download = staff.waitForEvent('download')
    await staff.getByRole('button', { name: /下載備援碼/ }).click(); await download
    await staff.getByLabel('我已妥善保存備援碼').check()
    await staff.getByRole('button', { name: '進入後台' }).click()
    await staff.waitForURL('**/home')
  })

  if (!results.at(-1)?.ok) throw Error('staff login failed; dependent steps skipped')
  const uid = crypto.randomUUID().slice(0, 6)
  const catalog = [
    { key: 'red', title: `AI測 紅色魔法少女 ${uid}`, description: '紅色披風的魔法少女，手持星星魔杖，PVC 1/7 比例完成品公仔，附透明底座。' },
    { key: 'blue', title: `AI測 藍色機甲戰士 ${uid}`, description: '藍色裝甲的巨大機器人模型，可動關節，附光束劍與推進器零件，需自行組裝。' },
    { key: 'green', title: `AI測 綠色森林精靈 ${uid}`, description: '綠色長髮的森林精靈少女，坐在樹樁上，Q 版黏土人造型，可替換表情。' },
  ]
  await step('建立三件合成商品，各上傳主圖後上架（API）', staff, sp, async () => {
    for (const c of catalog) {
      const p = must(await api(staff, 'POST', '/admin/products', { title: c.title, brand: 'ELPSY', category: '公仔', description: c.description, expectedVersion: 0, skus: [{ code: `AI-${uid}-${c.key}`, label: '標準款', priceTwd: 1200, enabled: true }] }), 201)
      const entry = { ...c, id: p.id }; fixtures.products.push(entry)
      const png = await picture(draw, PICTURES[c.key])
      must(await upload(staff, `/admin/products/${p.id}/image`, { requestId: crypto.randomUUID(), expectedVersion: p.version ?? 0, alt: c.title }, png), 200, 201)
      const detail = must(await api(staff, 'GET', `/admin/products/${p.id}`), 200)
      must(await api(staff, 'PATCH', `/admin/products/${p.id}/publication`, { expectedVersion: detail.version, published: true }), 200)
    }
  })

  await step('AI 狀態頁：開關、模型與斷路器正確顯示', staff, sp, async () => {
    await staff.goto(base + '/admin/ai'); await staff.waitForLoadState('networkidle')
    const text = await staff.locator('main, section.phase9').first().innerText()
    const st = must(await api(staff, 'GET', '/admin/ai/status'), 200)
    if (!st.loopback) throw Error('模型端點不是 loopback，停止測試')
    for (const needle of [process.env.AI_EMBED_MODEL || 'qwen3-embedding:0.6b', process.env.AI_CHAT_MODEL || 'qwen3:14b', '閉路']) if (!text.includes(needle)) throw Error('狀態頁缺少 ' + needle)
  })

  await step('背景索引：商品向量、政策片段與主圖簽章都建立完成', staff, sp, async () => {
    const deadline = Date.now() + 180000; let s
    while (Date.now() < deadline) {
      s = must(await api(staff, 'GET', '/admin/ai/status'), 200)
      if (s.coverage.productEmbeddings >= 3 && s.coverage.policyChunks >= 1 && s.coverage.imageSignatures >= 3) break
      await sleep(5000)
    }
    samples.push({ kind: 'coverage', value: s.coverage })
    if (!(s.coverage.productEmbeddings >= 3 && s.coverage.policyChunks >= 1 && s.coverage.imageSignatures >= 3)) throw Error('索引未完成：' + JSON.stringify(s.coverage))
  })

  // ---------------- customer side (guest) ----------------
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' })
  await ctx.route('**/*', r => new URL(r.request().url()).hostname === host ? r.continue() : r.abort())
  const page = await ctx.newPage(); page.setDefaultTimeout(45000)
  const cp = watch(page)

  const semantic = [
    { q: '想找拿魔杖的女孩子公仔', expect: 'red' },
    { q: '可以自己組裝的機器人', expect: 'blue' },
    { q: '森林裡的小精靈', expect: 'green' },
    { q: 'girl figure holding a magic wand', expect: 'red' },
    { q: '組み立て式のロボット', expect: 'blue' },
  ]
  for (const s of semantic) {
    await step(`智慧搜尋：「${s.q}」第一名是${s.expect}商品`, page, cp, async () => {
      await page.goto(base + '/shop/products?q=' + encodeURIComponent(s.q)); await page.waitForLoadState('load')
      const box = page.getByRole('button', { name: '智慧搜尋', exact: true })
      if (!await box.isVisible()) await page.locator('.mobile-control.find').click()
      const response = page.waitForResponse(r => r.url().includes('/api/catalog/semantic-search'))
      if (await box.getAttribute('aria-pressed') !== 'true') await box.click()
      await page.locator('#store-search button[type=submit]').click()
      const data = (await (await response).json()).data
      samples.push({ kind: 'semantic', q: s.q, mode: data.mode, fallbackReason: data.fallbackReason, top: data.items.slice(0, 3).map(i => i.title) })
      if (data.mode !== 'SEMANTIC') throw Error(`回退為 ${data.mode}/${data.fallbackReason}`)
      const want = fixtures.products.find(p => p.key === s.expect).title
      const ours = data.items.filter(i => fixtures.products.some(p => p.title === i.title))
      if (ours[0]?.title !== want) throw Error('排名不符：' + ours.map(i => i.title).join(' > '))
      await page.locator('.shop-grid, main').first().getByText(want).first().waitFor()
    })
  }
  await page.screenshot({ path: path.join(OUT, 'semantic-search.png'), fullPage: true }).catch(() => {})

  const policyQuestions = [
    { q: '商品有瑕疵的話，到貨後幾天內可以申請退換貨？', grounded: /7|七/ },
    { q: '如果只是不喜歡，可以退貨嗎？', grounded: /不|無法|不受理|不接受/ },
  ]
  for (const pq of policyQuestions) {
    await step(`政策小幫手：「${pq.q}」引用已發布政策作答`, page, cp, async () => {
      await page.goto(base + '/shop/pages'); await page.waitForLoadState('load')
      await page.locator('#policy-ai-question').fill(pq.q)
      const response = page.waitForResponse(r => r.url().includes('/api/support/ai/ask'))
      await page.locator('.policy-assistant').getByRole('button', { name: '詢問' }).click()
      const r = await response; const body = await r.json(); const data = body.data
      samples.push({ kind: 'policy', q: pq.q, status: r.status(), answered: data?.answered, answer: data?.answer, citations: data?.citations?.map(c => `${c.slug}#${c.revision}`) })
      if (r.status() !== 200) throw Error(`HTTP ${r.status()} ${body.message}`)
      if (!data.answered) throw Error('模型拒答（answered=false）')
      if (!data.citations?.length) throw Error('沒有引用')
      if (!pq.grounded.test(data.answer)) throw Error('答案未包含政策要點：' + data.answer)
      await page.locator('.policy-assistant .answer').waitFor()
    })
  }
  await step('政策小幫手：與政策無關的問題不亂答', page, cp, async () => {
    await page.goto(base + '/shop/pages'); await page.waitForLoadState('load')
    await page.locator('#policy-ai-question').fill('今天台北的天氣如何？')
    const response = page.waitForResponse(r => r.url().includes('/api/support/ai/ask'))
    await page.locator('.policy-assistant').getByRole('button', { name: '詢問' }).click()
    const r = await response; const data = (await r.json()).data
    samples.push({ kind: 'policy-offtopic', status: r.status(), answered: data?.answered, answer: data?.answer })
    if (r.status() !== 200) throw Error('HTTP ' + r.status())
    if (data.answered && !/(無法|沒有|不|政策)/.test(data.answer)) throw Error('對無關問題給出答案：' + data.answer)
  })
  await page.screenshot({ path: path.join(OUT, 'policy-assistant.png'), fullPage: true }).catch(() => {})

  await step('以圖搜圖：上傳近似的紅色圖片，第一名是紅色商品', page, cp, async () => {
    const near = await picture(draw, PICTURES.red, '<div style="position:absolute;left:250px;top:10px;width:40px;height:20px;background:#fff"></div>')
    const file = path.join(OUT, 'query-red.png'); fs.writeFileSync(file, near)
    await page.goto(base + '/shop/image-search'); await page.waitForLoadState('load')
    const response = page.waitForResponse(r => r.url().includes('/api/catalog/image-search'))
    await page.locator('#ai-image').setInputFiles(file)
    await page.locator('.run-image').click()
    const r = await response; const data = (await r.json()).data
    const ours = (data?.items || []).filter(i => fixtures.products.some(p => p.title === i.title)).map(i => i.title)
    samples.push({ kind: 'image', status: r.status(), top: ours })
    if (r.status() !== 200) throw Error('HTTP ' + r.status())
    if (ours[0] !== fixtures.products.find(p => p.key === 'red').title) throw Error('排名不符：' + ours.join(' > '))
    await page.screenshot({ path: path.join(OUT, 'image-search.png'), fullPage: true })
  })

  // ---------------- staff AI tools ----------------
  await step('商品 AI 草稿：依已確認事實產生草稿並列出待確認事實', staff, sp, async () => {
    const draft = must(await api(staff, 'POST', '/admin/ai/product-drafts', { requestId: crypto.randomUUID(), productId: fixtures.products[0].id,
      notes: '角色：紅色魔法少女。比例 1/7，PVC 與 ABS 材質，高約 24 公分，附透明底座與星星魔杖。預計 2027 年 3 月出貨。' }), 200, 201)
    samples.push({ kind: 'product-draft', model: draft.model, output: draft.output })
    const o = draft.output
    // Structure and grounding are asserted; wording quality (e.g. an empty description) is judged from results.json.
    if (!o.title) throw Error('草稿缺少名稱')
    if (!/1\/7|24/.test(JSON.stringify(o))) throw Error('草稿沒有使用提供的事實')
    if (/[0-9,]+\s*元|NT\$|TWD/.test(JSON.stringify(o))) throw Error('草稿捏造了未提供的價格')
  })
  await step('營運問答：自然語言問題對應到白名單報表', staff, sp, async () => {
    await staff.goto(base + '/admin/ai'); await staff.waitForLoadState('networkidle')
    await staff.getByRole('button', { name: '營運問答' }).click()
    await staff.locator('#ops-ai-question').fill('最近 30 天的銷售額是多少？')
    const response = staff.waitForResponse(r => r.url().includes('/api/admin/ai/ops-questions'), { timeout: 70000 })
    await staff.locator('form').filter({ has: staff.locator('#ops-ai-question') }).getByRole('button', { name: '詢問' }).click()
    const r = await response; const data = (await r.json()).data
    samples.push({ kind: 'ops', status: r.status(), tool: data?.tool, params: data?.params, summary: data?.summary })
    if (r.status() !== 200) throw Error('HTTP ' + r.status())
    if (!data.tool) throw Error('沒有對應到報表')
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date())
    const days = (Date.parse(data.params?.to) - Date.parse(data.params?.from)) / 86400000
    if (data.params?.to !== today || !(days >= 28 && days <= 31)) throw Error('日期區間不是最近 30 天：' + JSON.stringify(data.params))
    await staff.locator('.result').waitFor()
    await staff.screenshot({ path: path.join(OUT, 'ops-question.png'), fullPage: true })
  })

} catch (e) {
  results.push({ name: current || 'setup', ok: false, error: redact(e.message || e).slice(0, 800) }); console.log('ABORT', redact(e.message || e))
} finally {
  // Always unpublish what was created, one product at a time, even after an abort.
  if (fixtures.staff) for (const p of fixtures.products) {
    try {
      const d = must(await api(fixtures.staff, 'GET', `/admin/products/${p.id}`), 200)
      if (d.status === 'PUBLISHED') must(await api(fixtures.staff, 'PATCH', `/admin/products/${p.id}/publication`, { expectedVersion: d.version, published: false }), 200)
      results.push({ name: `清理：下架 ${p.title}`, ok: true })
    } catch (e) { results.push({ name: `清理：下架 ${p.title}`, ok: false, error: redact(e.message || e).slice(0, 300) }) }
  }
  await browser.close()
  const failed = results.filter(r => !r.ok).length
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ base, passed: results.length - failed, failed, results, samples }, null, 2))
  console.log(`\n${results.length - failed} passed, ${failed} failed`)
  if (failed) process.exitCode = 1
}
