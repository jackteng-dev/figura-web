import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveObjectURL } from 'node:buffer'
import { effectScope } from 'vue'
import { useImagePreview } from '../src/views/shop/useImagePreview.ts'

const list = (...files: File[]) => files as unknown as FileList
const jpeg = () => new File([Uint8Array.of(255, 216, 255)], 'figure.jpg', { type: 'image/jpeg' })
const png = () => new File([Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10)], 'figure.png', { type: 'image/png' })

test('reject invalid selections before allocating a preview', async () => {
  const scope = effectScope()
  const preview = scope.run(useImagePreview)!
  for (const files of [list(jpeg(), png()), list(new File(['bad'], 'x.png', { type:'image/png' })), list(new File(['svg'], 'x.svg', { type:'image/svg+xml' }))]) {
    await preview.select(files)
    assert.ok(preview.error.value)
    assert.equal(preview.url.value, '')
    assert.equal(preview.file.value, undefined)
    assert.equal(preview.checking.value, false)
  }
  scope.stop()
})

test('replacing, clearing, decode failure and disposal release every preview URL', async t => {
  const scope = effectScope()
  const preview = scope.run(useImagePreview)!
  const urls: string[] = []
  let complete!: () => void
  let start!: () => void
  const decoding = new Promise<void>(resolve => { start = resolve })
  t.after(() => { scope.stop(); Reflect.deleteProperty(globalThis, 'Image') })
  Object.defineProperty(globalThis, 'Image', { configurable: true, value: class {
    src = ''
    async decode() {
      urls.push(this.src)
      if (urls.length === 1) { start(); await new Promise<void>(resolve => { complete = resolve }) }
      if (urls.length === 3) throw new Error('invalid image')
    }
  } })
  const first = preview.select(list(jpeg()))
  await decoding
  const second = png()
  await preview.select(list(second))
  assert.equal(resolveObjectURL(urls[0]), undefined)
  complete()
  await first
  assert.equal(preview.file.value, second)
  assert.equal(preview.url.value, urls[1])
  assert.ok(resolveObjectURL(urls[1]))
  preview.clear()
  assert.equal(resolveObjectURL(urls[1]), undefined)
  await preview.select(list(jpeg()))
  assert.ok(preview.error.value)
  assert.equal(resolveObjectURL(urls[2]), undefined)
  await preview.select(list(jpeg()))
  scope.stop()
  assert.equal(preview.file.value, undefined)
  assert.equal(resolveObjectURL(urls[3]), undefined)
})
