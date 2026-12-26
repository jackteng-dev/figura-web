// 顧客頁文字與 Commerce V2 實際流程一致：運費依配送方式於結帳計算、現貨與預購可同車結帳。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

function files(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? (path.includes('assets') ? [] : files(path)) : /\.(vue|ts)$/.test(name) ? [path] : []
  })
}
const sources = files('src/views').map(path => ({ path, text: readFileSync(path, 'utf8') }))

test('不再出現舊版 Commerce 文字', () => {
  const outdated = ['運費 NT$ 0', '展示運費', '配送費', '預購不需加入購物車', '預購不放入購物車']
  for (const { path, text } of sources) for (const phrase of outdated) assert.ok(!text.includes(phrase), `${path} 仍有「${phrase}」`)
})

test('商品頁說明運費於結帳計算、預購可加入購物車', () => {
  const detail = readFileSync('src/views/shop/ProductDetail.vue', 'utf8')
  assert.match(detail, /運費依配送方式於結帳時計算/)
  assert.match(detail, /可與現貨一起結帳，系統會分開建單/)
  assert.match(detail, /@click="addPreorder\(b\)"[^\n]*加入購物車/)
  assert.match(detail, /b.id \+ '\/checkout'[^\n]*直接預購下單/)
  assert.match(readFileSync('src/views/shop/Preorders.vue', 'utf8'), /加入購物車，和現貨一起結帳/)
})
