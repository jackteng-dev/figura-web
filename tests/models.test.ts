import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MAX_MODEL_BYTES, modelFileError, modelMb, modelLicenseLink, buildModelMeta, buildModelPatch, modelMetaError, modelKeepsRequestId, createModelCommandStore } from '../src/utils/models.ts'

const header = new Uint8Array([0x67, 0x6c, 0x54, 0x46])

test('storefront keeps the image gallery independent of active 3D models while previews are paused', () => {
  const shopView = (name: string) => readFileSync(new URL(`../src/views/shop/${name}.vue`, import.meta.url), 'utf8')
  const detail = shopView('ProductDetail')
  assert.match(detail, /<ProductGallery\b/)
  for (const source of [detail, shopView('ProductGallery')]) {
    assert.doesNotMatch(source, /ProductModelViewer|model-viewer|product\??\.model\b|3D 檢視|以 AR 檢視/)
  }
})

const meta = { sourceType: 'SELF_MADE' as const, licenseName: ' 授權 ', licenseUrl: ' https://example.com/license ', attribution: ' 作者 ', aiGenerated: false, note: ' 備註\n保留換行 ' }

test('GLB client check requires extension, inclusive 15 MiB bound and glTF magic', () => {
  assert.equal(modelFileError({ name: 'MODEL.GLB', size: MAX_MODEL_BYTES }, header), '')
  assert.equal(modelFileError({ name: 'model.glb', size: 4 }, header), '')
  assert.ok(modelFileError())
  for (const name of ['model.gltf', 'glb', 'model.glb.exe', 'model.glb ']) assert.ok(modelFileError({ name, size: 100 }, header))
  for (const size of [0, 3, -1, NaN, Infinity, 4.5, MAX_MODEL_BYTES + 1]) assert.ok(modelFileError({ name: 'x.glb', size }, header))
  for (const bytes of [[], [0x67, 0x6c, 0x54], [0x47, 0x6c, 0x54, 0x46], [0, 0, 0, 0]]) assert.ok(modelFileError({ name: 'x.glb', size: 100 }, new Uint8Array(bytes)))
  assert.equal(modelFileError({ name: 'x.glb', size: 100 }, new Uint8Array([...header, 2, 0, 0, 0])), '')
})

test('size label uses the API MiB budget and handles invalid values', () => {
  assert.equal(modelMb(1), '1 KB')
  assert.equal(modelMb(8192), '8 KB')
  assert.equal(modelMb(MAX_MODEL_BYTES), '15.0 MB')
  assert.equal(modelMb(1.25 * 1024 * 1024), '1.3 MB')
  for (const value of [0, -1, NaN, Infinity]) assert.equal(modelMb(value), '0.0 MB')
})

test('license links allow only absolute http/https without credentials or control characters', () => {
  assert.equal(modelLicenseLink(' https://example.com/license?q=1#terms '), 'https://example.com/license?q=1#terms')
  assert.equal(modelLicenseLink('HTTP://example.com'), 'http://example.com/')
  for (const value of [undefined, null, '', '//example.com', '/license', 'javascript:alert(1)', 'data:text/html,x', 'https://user:secret@example.com', 'https://', 'https://exa\nmple.com', 'https:\\example.com', 'ftp://example.com']) assert.equal(modelLicenseLink(value), null, String(value))
})

test('metadata is an explicit trimmed allowlist with server field limits and source requirements', () => {
  assert.deepEqual(buildModelMeta({ ...meta, ignored: 'never sent' } as typeof meta), { ...meta, licenseName: '授權', licenseUrl: 'https://example.com/license', attribution: '作者', note: '備註\n保留換行' })
  assert.equal(modelMetaError(meta), '')
  assert.equal(buildModelMeta({ ...meta, sourceType: 'AI_GENERATED' }).aiGenerated, true)
  for (const sourceType of ['OFFICIAL', 'LICENSED', 'AI_GENERATED'] as const) assert.ok(modelMetaError({ ...meta, sourceType, licenseName: ' ' }))
  for (const sourceType of ['OFFICIAL', 'LICENSED'] as const) assert.ok(modelMetaError({ ...meta, sourceType, attribution: ' ' }))
  assert.ok(modelMetaError({ ...meta, licenseUrl: 'javascript:alert(1)' }))
  for (const [key, max] of [['licenseName', 200], ['attribution', 1000], ['note', 2000]] as const) {
    assert.equal(modelMetaError({ ...meta, [key]: '字'.repeat(max) }), '')
    assert.ok(modelMetaError({ ...meta, [key]: '字'.repeat(max + 1) }))
  }
})

test('patch allows only write fields, preserves rights choice/version and requires realScale for AR', () => {
  const fields = { ...meta, realScale: false, arEnabled: true, rightsConfirmed: true, id: 'ignored', version: 99, rightsConfirmedBy: 7 }
  assert.deepEqual(buildModelPatch(fields, 'uuid', 3), { ...buildModelMeta(meta), realScale: false, arEnabled: false, rightsConfirmed: true, requestId: 'uuid', expectedVersion: 3 })
  assert.equal(buildModelPatch({ ...fields, realScale: true }, 'uuid', 3).arEnabled, true)
  assert.equal(buildModelPatch({ ...fields, realScale: true, arEnabled: false }, 'uuid', 3).arEnabled, false)
  assert.equal(buildModelPatch({ ...fields, rightsConfirmed: false }, 'uuid', 3).rightsConfirmed, false)
})

test('unknown responses retain UUID; definite rejection unlocks an explicit new operation', () => {
  for (const status of [undefined, 0, 408, 429, 500, 502, 503, 504]) assert.equal(modelKeepsRequestId(status), true)
  for (const status of [400, 401, 403, 404, 409, 413, 415, 422]) assert.equal(modelKeepsRequestId(status), false)
})

test('upload retry across product switches retains same File, frozen meta, UUID and actor', () => {
  const store = createModelCommandStore(), file = new File([header], 'x.glb')
  const body = { ...buildModelMeta(meta), requestId: 'request-a' }
  const first = store.retain({ kind: 'upload', productId: 'a', actor: 7, label: '上傳模型', file, body })
  body.note = 'edited after submit'
  store.retain({ kind: 'delete', productId: 'b', actor: 8, label: '刪除模型', modelId: 'model-b', body: { requestId: 'request-b', expectedVersion: 2 } })
  assert.strictEqual(store.get('a'), first)
  assert.equal(first.body.requestId, 'request-a')
  assert.equal(first.body.note, buildModelMeta(meta).note)
  assert.equal(first.actor, 7)
  assert.ok(first.kind === 'upload')
  assert.strictEqual(first.file, file)
  assert.ok(Object.isFrozen(first)); assert.ok(Object.isFrozen(first.body))
  assert.strictEqual(store.retain({ kind: 'upload', productId: 'a', actor: 8, label: 'new', file: new File([header], 'new.glb'), body: { ...body, requestId: 'new' } }), first)
  store.resolve('a', 'wrong-uuid'); assert.strictEqual(store.get('a'), first)
  store.resolve('a', 'request-a'); assert.equal(store.get('a'), undefined)
  assert.equal(store.get('b')?.body.requestId, 'request-b')
  assert.equal(store.retain({ kind: 'upload', productId: 'a', actor: 8, label: 'new', file, body: { ...body, requestId: 'new' } }).body.requestId, 'new')
})

test('patch and state commands retain original expectedVersion and target until definite resolution', () => {
  for (const kind of ['patch', 'activate', 'retire', 'delete'] as const) {
    const store = createModelCommandStore()
    const body = kind === 'patch' ? buildModelPatch({ ...meta, realScale: true, arEnabled: true, rightsConfirmed: true }, kind, 4) : { requestId: kind, expectedVersion: 4 }
    const first = store.retain({ kind, productId: 'a', modelId: 'target', actor: 7, label: kind, body } as Parameters<typeof store.retain>[0])
    assert.equal(first.body.expectedVersion, 4)
    assert.strictEqual(store.get('a'), first)
    store.resolve('a', kind)
    assert.equal(store.get('a'), undefined)
  }
})
