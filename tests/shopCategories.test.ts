import test from 'node:test'
import assert from 'node:assert/strict'
import { categoryName, categoryLink, departments, scopedIds, conceptDescription } from '../src/utils/shopCategories.ts'

test('each translated category keeps its storefront link and resolves the actual master', () => {
  for (const d of departments) {
    for (const label of d.aliases) {
      assert.equal(categoryName(label), d.name)
      assert.equal(categoryLink(label), '/shop/category/' + d.slug)
      assert.deepEqual(scopedIds(d.slug, [{ label, value: 'current-id' }], ['wrong']), ['current-id'])
    }
  }
})
test('a missing department never broadens the catalog query or discards unrelated filters', () => {
  assert.deepEqual(scopedIds('pvc', [], []), ['unknown'])
  assert.deepEqual(scopedIds('', [], ['a','b']), ['a','b'])
  assert.equal(categoryName('木雕'), '木雕')
  assert.deepEqual(categoryLink('木雕'), { path:'/shop/products', query:{category:'木雕'} })
})
test('only the templated demo category phrase changes, leaving merchant text and specs intact', () => {
  const text = '推出的PVC 完成品概念款。材質 PVC。'
  const demo = 'AI 生成概念圖｜展示商品\n'
  assert.equal(conceptDescription(text, 'PVC 完成品'), text)
  assert.equal(conceptDescription(demo + text, 'PVC 完成品'), demo + '推出的靜態公仔概念款。材質 PVC。')
})
