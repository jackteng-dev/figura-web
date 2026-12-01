import { test } from 'node:test'
import assert from 'node:assert/strict'
import { semanticFallbackNote, semanticEligible, aiImageError, aiTextValid, policyCitationLink, aiKeepsRequestId, aiUnknownMessage, aiCopyText, aiAdminPath } from '../src/utils/ai.ts'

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
  assert.equal(aiCopyText('', '😀'.repeat(120), false, 120), '😀'.repeat(120))
  assert.equal(aiCopyText('字'.repeat(1999), 'a', true, 2000), null)
  assert.equal(aiCopyText('', '字'.repeat(121), false, 120), null)
})

test('ops-only roles get navigation without a status permission or duplicate route', () => {
  assert.equal(aiAdminPath('ai.ops.ask', '', false), '/admin/ai')
  assert.equal(aiAdminPath('ai.ops.ask', '', true), '')
  assert.equal(aiAdminPath('ai.status.read', '/admin/ai', true), '/admin/ai')
  assert.equal(aiAdminPath('ai.product-drafts.create', '', false), '')
  assert.equal(aiAdminPath('catalog.read.list', '/admin/products', false), '/admin/products')
})
