import test from 'node:test'
import assert from 'node:assert/strict'
import { selectProductSku, checkoutDisplayProduct, readLocalizedSnapshot } from '../src/utils/shopProduct.ts'

const skus = [{ id: 'a', available: true }, { id: 'b', available: true }]
test('same-product translated/reordered content retains the selected SKU by id', () => {
  assert.equal(selectProductSku({ id: 'p', skus }, 'p', 'b'), 'b')
  assert.equal(selectProductSku({ id: 'p', skus: [...skus].reverse() }, 'p', 'a'), 'a')
})
test('product changes, missing/unavailable selections and empty stock reselect safely', () => {
  assert.equal(selectProductSku({ id: 'new', skus }, 'old', 'b'), 'a')
  assert.equal(selectProductSku({ id: 'p', skus }, 'p', 'deleted'), 'a')
  assert.equal(selectProductSku({ id: 'p', skus: [skus[0]!, { id: 'b', available: false }] }, 'p', 'b'), 'a')
  assert.equal(selectProductSku({ id: 'p', skus: skus.map(s => ({ ...s, available: false })) }, 'p', 'b'), '')
  assert.equal(selectProductSku({ id: 'p', skus: [] }, 'p', 'b'), '')
})

const original = { id: 'p', title: 'English', contentLocale: 'en', translatedFields: ['title'], skus: [{ id: 'b', priceTwd: 100, available: true }] }
const japanese = { ...original, title: '日本語', contentLocale: 'ja', skus: [{ id: 'changed', priceTwd: 999, available: false }] }
test('checkout display updates preserve the complete original quote and clear obsolete translation metadata', () => {
  const updated = checkoutDisplayProduct(original, japanese)
  assert.equal(updated.title, '日本語')
  assert.equal(updated.contentLocale, 'ja')
  assert.strictEqual(updated.skus, original.skus)
  assert.equal(updated.id, original.id)
  const fallback = checkoutDisplayProduct(updated, { title: '繁中' })
  assert.equal(fallback.contentLocale, undefined)
  assert.equal(fallback.translatedFields, undefined)
  assert.equal(original.title, 'English')
})

function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (error: Error) => void
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
test('locale changes during initial checkout GET refetch display content but retain the first TWD quote', async () => {
  let language = 'en', displayed: typeof original | undefined
  const first = deferred<typeof original>(), second = deferred<typeof original>(), requested: string[] = []
  const reading = readLocalizedSnapshot(() => {
    requested.push(language)
    return requested.length === 1 ? first.promise : second.promise
  }, () => language, () => true, (snapshot, content, failed) => {
    assert.equal(failed, false)
    displayed = checkoutDisplayProduct(snapshot, content)
  })
  language = 'ja'; first.resolve(original)
  await Promise.resolve()
  assert.deepEqual(requested, ['en', 'ja'])
  assert.equal(displayed, undefined) // The old title is never published.
  second.resolve(japanese); await reading
  assert.equal(displayed?.title, '日本語')
  assert.strictEqual(displayed?.skus, original.skus)
})
test('repeated locale changes discard stale display errors and fetch the newest language', async () => {
  let language = 'en', result: typeof original | undefined
  const english = deferred<typeof original>(), ja = deferred<typeof original>(), zh = deferred<typeof original>()
  const requested: string[] = []
  const reading = readLocalizedSnapshot(() => {
    requested.push(language)
    return [english.promise, ja.promise, zh.promise][requested.length - 1]!
  }, () => language, () => true, (snapshot, content, failed) => {
    assert.equal(failed, false); result = checkoutDisplayProduct(snapshot, content)
  })
  language = 'ja'; english.resolve(original); await Promise.resolve()
  language = 'zh-Hant'; ja.reject(new Error('stale Japanese failure')); await Promise.resolve()
  assert.deepEqual(requested, ['en', 'ja', 'zh-Hant'])
  zh.resolve({ ...japanese, title: '繁中', contentLocale: 'zh-Hant' }); await reading
  assert.equal(result?.title, '繁中')
  assert.strictEqual(result?.skus, original.skus)
})
test('obsolete initial and display requests cannot publish over a newer checkout read', async () => {
  for (const obsoleteDuring of ['initial', 'display']) {
    let language = 'en', sequence = 1, applied = false, reads = 0
    const first = deferred<typeof original>(), second = deferred<typeof original>()
    const reading = readLocalizedSnapshot(() => ++reads === 1 ? first.promise : second.promise,
      () => language, () => sequence === 1, () => { applied = true })
    language = 'ja'
    if (obsoleteDuring === 'initial') sequence++
    first.resolve(original); await Promise.resolve()
    if (obsoleteDuring === 'display') { sequence++; second.resolve(japanese) }
    await reading
    assert.equal(applied, false, obsoleteDuring)
    assert.equal(reads, obsoleteDuring === 'initial' ? 1 : 2)
  }
})
test('a current display failure retains its quote; a current initial failure propagates', async () => {
  let language = 'en', reads = 0
  const first = deferred<typeof original>()
  const reading = readLocalizedSnapshot(() => ++reads === 1 ? first.promise : Promise.reject(new Error('offline')),
    () => language, () => true, (snapshot, _content, failed) => {
      assert.strictEqual(snapshot, original); assert.equal(failed, true)
    })
  language = 'ja'; first.resolve(original); await reading
  await assert.rejects(readLocalizedSnapshot(() => Promise.reject(new Error('initial failure')), () => language, () => true, () => assert.fail('must not apply')), /initial failure/)
})
test('initial failures from a superseded locale retry the latest locale; obsolete failures are ignored', async () => {
  let language = 'en', reads = 0, applied = false
  const first = deferred<typeof original>()
  const reading = readLocalizedSnapshot(() => ++reads === 1 ? first.promise : Promise.resolve(japanese),
    () => language, () => true, (snapshot, content, failed) => {
      assert.strictEqual(snapshot, japanese); assert.strictEqual(content, japanese)
      assert.equal(failed, false); applied = true
    })
  language = 'ja'; first.reject(new Error('stale English error')); await reading
  assert.equal(reads, 2); assert.equal(applied, true)
  await readLocalizedSnapshot(() => Promise.reject(new Error('obsolete error')), () => language, () => false, () => assert.fail('obsolete request must not apply'))
})
