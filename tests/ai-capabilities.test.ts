import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { AI_FEATURES, aiCapabilities, javaBlank, type AiCapabilityStatus } from '../src/utils/ai.ts'
import en from '../src/i18n/en.ts'
import ja from '../src/i18n/ja.ts'

const keys: Record<string, string> = JSON.parse(readFileSync(new URL('../src/i18n/messages.ts', import.meta.url), 'utf8').split('messageKeys: Record<string, string> = ')[1]!)
const base: AiCapabilityStatus = { enabled: true, supportEnabled: true, imageSearchEnabled: true, embedModel: 'bge-m3', chatModel: 'qwen', circuitOpen: false }
const caps = (patch: Partial<AiCapabilityStatus>) => aiCapabilities({ ...base, ...patch })

test('production plan: BGE-M3 search and image search on, empty chat model keeps text generation off', () => {
  const c = caps({ chatModel: '', supportEnabled: false })
  assert.equal(c.semanticSearch.available, true)
  assert.equal(c.imageSearch.available, true)
  for (const f of ['productDraft', 'opsAsk'] as const) {
    assert.equal(c[f].available, false)
    assert.match(c[f].reason, /shop\.ai\.chat-model/)
  }
  assert.equal(c.policyAssistant.available, false)
})

test('whitespace-only or missing chat model counts as not configured, like the API trim', () => {
  for (const chatModel of ['', '   ', null]) {
    assert.equal(caps({ chatModel }).productDraft.available, false)
    assert.equal(caps({ chatModel }).opsAsk.available, false)
    assert.equal(caps({ chatModel }).semanticSearch.available, true)
  }
  assert.equal(caps({}).productDraft.available, true)
  assert.equal(caps({}).opsAsk.available, true)
})

test('master switch off disables every model feature with the master reason but not image search', () => {
  const c = caps({ enabled: false })
  for (const f of ['semanticSearch', 'policyAssistant', 'productDraft', 'opsAsk'] as const) {
    assert.equal(c[f].available, false); assert.match(c[f].reason, /shop\.ai\.enabled/)
  }
  assert.equal(c.imageSearch.available, true)
  assert.match(caps({ imageSearchEnabled: false }).imageSearch.reason, /image-search-enabled/)
})

test('missing embedding model blocks semantic search and the policy assistant only', () => {
  const c = caps({ embedModel: ' ' })
  assert.match(c.semanticSearch.reason, /embed-model/)
  assert.match(c.policyAssistant.reason, /embed-model/)
  assert.equal(c.productDraft.available, true)
  assert.match(caps({ supportEnabled: false }).policyAssistant.reason, /support-enabled/)
})

test('an open circuit breaker keeps forms available with a degradation note, never hides them', () => {
  const c = caps({ circuitOpen: true })
  for (const f of ['semanticSearch', 'policyAssistant', 'productDraft', 'opsAsk'] as const) {
    assert.equal(c[f].available, true); assert.ok(c[f].note)
  }
  assert.equal(c.imageSearch.note, '')
})

test('every label, reason and note has English and Japanese text', () => {
  const sources = new Set<string>(AI_FEATURES.map(([, label]) => label))
  const variants: Partial<AiCapabilityStatus>[] = [{}, { enabled: false }, { embedModel: '' }, { chatModel: '' }, { supportEnabled: false }, { imageSearchEnabled: false }, { circuitOpen: true }]
  for (const v of variants) for (const c of Object.values(caps(v))) for (const s of [c.reason, c.note]) if (s) sources.add(s)
  for (const s of [...sources, 'AI 商品草稿尚未啟用：{reason}商品表單可照常編輯。', '營運問答尚未啟用：{reason}', '功能可用狀態（依 API 目前設定）', '依 API 目前設定可使用。', '可用', '尚未啟用']) {
    const key = keys[s]
    assert.ok(key, 'missing catalog entry: ' + s)
    assert.ok((en as Record<string, string>)[key] && (ja as Record<string, string>)[key], 'missing translation: ' + s)
  }
})

test('draft and ops forms are gated on the capability, keep pending retries, and tolerate status failure', () => {
  const draft = readFileSync(new URL('../src/views/catalog/AiDraftPanel.vue', import.meta.url), 'utf8')
  assert.match(draft, /aiCapabilities\(await aiStatus\(\)\)\.productDraft/)
  assert.match(draft, /<form v-if="has\('ai\.product-drafts\.create'\) && capability\?\.available !== false"/)
  assert.match(draft, /catch \{ capability\.value = undefined/) // a failed refresh falls back to API gating, never a stale result
  assert.match(draft, /<template v-if="pending">/) // unknown ACK retry stays outside the capability gate
  const ops = readFileSync(new URL('../src/views/ops/AiAdmin.vue', import.meta.url), 'utf8')
  assert.match(ops, /v-if="capabilities && !capabilities\.opsAsk\.available"/)
  assert.match(ops, /<template v-else>[^]*<form @submit\.prevent="ask">/)
})

test('blank model detection matches Java trim().isBlank(), not JavaScript trim()', () => {
  for (const v of ['', ' ', '\t\n', '\u0000', '\u3000', '\u2003', null, undefined]) assert.equal(javaBlank(v), true, JSON.stringify(v))
  for (const v of ['qwen', '\u00a0', '\ufeff', '\u2007', ' \u00a0 ']) assert.equal(javaBlank(v), false, JSON.stringify(v))
  assert.equal(caps({ chatModel: '\u00a0' }).productDraft.available, true)
  assert.equal(caps({ chatModel: '\u3000' }).opsAsk.available, false)
})

test('display reasons keep deployment keys out of the staff UI', async () => {
  const { aiDisplayReason } = await import('../src/utils/ai.ts')
  for (const v of [{ enabled: false }, { embedModel: '' }, { chatModel: '' }, { supportEnabled: false }, { imageSearchEnabled: false }, { circuitOpen: true }]) {
    for (const c of Object.values(caps(v))) {
      for (const text of [c.reason, c.note].filter(Boolean)) {
        const shown = aiDisplayReason(text)
        assert.doesNotMatch(shown, /shop\.ai\.|斷路器/)
        assert.ok(keys[shown])
      }
    }
  }
})
