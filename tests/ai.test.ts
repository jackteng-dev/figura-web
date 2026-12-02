import { test } from 'node:test'
import assert from 'node:assert/strict'
import { semanticFallbackNote, semanticEligible, aiImageError, aiTextValid, policyCitationLink, aiKeepsRequestId, aiUnknownMessage, aiCopyText, aiAdminPath, AI_COPY_LIMITS, createAiDraftCommandStore } from '../src/utils/ai.ts'

test('semantic fallback notes distinguish disabled from temporary fallback', () => {
  for (const reason of ['UNAVAILABLE', 'NOT_INDEXED', 'RATE_LIMITED']) assert.equal(semanticFallbackNote('KEYWORD', reason), '目前以關鍵字搜尋顯示結果')
  assert.equal(semanticFallbackNote('KEYWORD', 'DISABLED'), '')
  assert.equal(semanticFallbackNote('SEMANTIC', 'UNAVAILABLE'), '')
  assert.equal(semanticFallbackNote('KEYWORD'), '')
})

test('semantic search is opt-in eligible only without facets and with relevance sorting', () => {
  assert.equal(semanticEligible(' 藍色角色 ', false, 'relevance'), true)
  assert.equal(semanticEligible('角色', true, 'relevance'), false)
  for (const sort of ['new', 'price-asc', 'stock']) assert.equal(semanticEligible('角色', false, sort), false)
  for (const q of ['', '  ', '字'.repeat(201)]) assert.equal(semanticEligible(q, false, 'relevance'), false)
  assert.equal(semanticEligible('😀'.repeat(200), false, 'relevance'), true)
})

test('image input validates actual MIME and the inclusive 5 MiB bound', () => {
  for (const type of ['image/png', 'image/jpeg']) {
    assert.equal(aiImageError({ type, size: 1 }), '')
    assert.equal(aiImageError({ type, size: 5 * 1024 * 1024 }), '')
    assert.ok(aiImageError({ type, size: 5 * 1024 * 1024 + 1 }))
    assert.ok(aiImageError({ type, size: 0 }))
  }
  for (const type of ['image/svg+xml', 'image/gif', 'image/webp', '', 'application/octet-stream']) assert.ok(aiImageError({ type, size: 100 }))
  assert.ok(aiImageError(undefined))
})

test('policy citations can only link to a local policy slug', () => {
  assert.equal(policyCitationLink('return-policy'), '/shop/pages/return-policy')
  for (const slug of ['', '../../admin', 'https://evil.example', '//evil.example', 'a?x=1', 'a#x', '%2f', '<script>', 'a'.repeat(41)]) assert.equal(policyCitationLink(slug), '/shop/pages')
})

test('question/facts limits trim and count Unicode code points, including exact boundaries', () => {
  assert.equal(aiTextValid(' a ', 2, 500), false)
  assert.equal(aiTextValid(' 問題 ', 2, 500), true)
  assert.equal(aiTextValid('😀'.repeat(500), 2, 500), true)
  assert.equal(aiTextValid('字'.repeat(501), 2, 500), false)
  assert.equal(aiTextValid('字'.repeat(4000), 1, 4000), true)
  assert.equal(aiTextValid('字'.repeat(4001), 1, 4000), false)
})

test('unknown results retain the original UUID/body; definite rejection permits an explicit new command', () => {
  for (const status of [undefined, 0, 408, 429, 500, 502, 503, 504]) assert.equal(aiKeepsRequestId(status), true, String(status))
  for (const status of [400, 401, 403, 404, 409, 422]) assert.equal(aiKeepsRequestId(status), false, String(status))
  assert.match(aiUnknownMessage(503), /AI 服務暫時無法使用/)
  assert.match(aiUnknownMessage(), /相同 requestId 與內容/)
})

test('manual field copy replaces or appends plain text without silently truncating facts', () => {
  assert.equal(aiCopyText('old', '<b>new</b>', false, 120), '<b>new</b>')
  assert.equal(aiCopyText('existing', '尺寸：未知', true, 2000), 'existing\n尺寸：未知')
  assert.equal(aiCopyText(null, 'tag', true, 2000), 'tag')
  assert.equal(aiCopyText('', '😀'.repeat(60), false, 120), '😀'.repeat(60))
  assert.equal(aiCopyText('字'.repeat(1999), 'a', true, 2000), null)
  assert.equal(aiCopyText('', '字'.repeat(121), false, 120), null)
})

test('copy limits match product DTO UTF-16 lengths for every target, including merged values', () => {
  assert.deepEqual(AI_COPY_LIMITS, { title: 120, description: 8000, specNote: 2000 })
  for (const max of Object.values(AI_COPY_LIMITS)) {
    const exact = '中'.repeat(max - 2) + '😀'
    const overflow = '中'.repeat(max - 1) + '😀'
    assert.equal(aiCopyText('old', exact, false, max), exact)
    assert.equal(aiCopyText('old', overflow, false, max), null)
    assert.equal(aiCopyText('old', '中'.repeat(max), false, max), '中'.repeat(max))
    assert.equal(aiCopyText('old', '中'.repeat(max + 1), false, max), null)
    // The newline and both UTF-16 units of the appended emoji count.
    const current = '中'.repeat(max - 3)
    assert.equal(aiCopyText(current, '😀', true, max), current + '\n😀')
    assert.equal(aiCopyText(current + '中', '😀', true, max), null)
    assert.equal(aiCopyText(null, overflow, true, max), null)
  }
  // The review example is valid as AI text, but cannot be saved as a product title.
  const title = '中'.repeat(119) + '😀'
  assert.equal(aiTextValid(title, 1, 120), true)
  assert.equal(aiCopyText('existing title', title, false, AI_COPY_LIMITS.title), null)
})

test('unconfirmed product drafts survive editor replacement and retry the exact immutable command', () => {
  const store = createAiDraftCommandStore()
  const original = store.retain('product-a', 'request-a', '已確認\n尺寸：😀', 7)
  const serialized = JSON.stringify(original.body)
  // Product B has its own command; replacing the A panel does not own or clear A's state.
  const other = store.retain('product-b', 'request-b', '其他商品', 7)
  const returningPanel = store.get('product-a')!
  assert.strictEqual(returningPanel, original)
  assert.equal(JSON.stringify(returningPanel.body), serialized)
  assert.deepEqual(returningPanel.body, { requestId: 'request-a', notes: '已確認\n尺寸：😀', productId: 'product-a' })
  assert.equal(returningPanel.actor, 7)
  assert.ok(Object.isFrozen(returningPanel))
  assert.ok(Object.isFrozen(returningPanel.body))
  // Neither edited facts nor a fresh UUID/actor may replace an unknown result.
  assert.strictEqual(store.retain('product-a', 'new-request', 'changed facts', 8), original)
  assert.strictEqual(store.get('product-b'), other)
  assert.equal(JSON.stringify(store.get('product-a')!.body), serialized)
})

test('draft commands clear only the matching resolved request; unsaved products use a separate slot', () => {
  const store = createAiDraftCommandStore()
  const unsaved = store.retain(undefined, 'new-draft', '新商品', 7)
  const saved = store.retain('product-a', 'saved-draft', '已存商品', 7)
  assert.deepEqual(unsaved.body, { requestId: 'new-draft', notes: '新商品' })
  assert.equal(Object.hasOwn(unsaved.body, 'productId'), false)
  assert.strictEqual(store.get(), unsaved)
  store.resolve('product-a', 'stale-request')
  assert.strictEqual(store.get('product-a'), saved)
  store.resolve('product-a', saved.body.requestId)
  assert.equal(store.get('product-a'), undefined)
  assert.strictEqual(store.get(), unsaved)
  const next = store.retain('product-a', 'next-draft', '修正內容', 7)
  // A late result from the previous command cannot erase the new one.
  store.resolve('product-a', saved.body.requestId)
  assert.strictEqual(store.get('product-a'), next)
  store.resolve(undefined, unsaved.body.requestId)
  assert.equal(store.get(), undefined)
})

test('ops-only roles get navigation without a status permission or duplicate route', () => {
  assert.equal(aiAdminPath('ai.ops.ask', '', false), '/admin/ai')
  assert.equal(aiAdminPath('ai.ops.ask', '', true), '')
  assert.equal(aiAdminPath('ai.status.read', '/admin/ai', true), '/admin/ai')
  assert.equal(aiAdminPath('ai.product-drafts.create', '', false), '')
  assert.equal(aiAdminPath('catalog.read.list', '/admin/products', false), '/admin/products')
})
