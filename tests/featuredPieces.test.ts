import test from 'node:test'
import assert from 'node:assert/strict'
import { featuredPieces, countdown } from '../src/views/shop/featuredPieces.ts'
import designs from '../src/brand/collectibles.json' with { type: 'json' }
import { departments } from '../src/utils/shopCategories.ts'

function catalog(locale: 'zh-Hant'|'en'|'ja') {
  return designs.map((d,i)=>({
    id: locale + i,
    title:d.title[locale],
    image:{alt:d.alt},
    category:departments.find(group=>group.slug===d.group)!.name,
    contentOrigin:'AI_CONCEPT'
  }))
}

test('three models bind to reviewed artwork and current catalog IDs regardless of order or locale',()=>{
  for (const language of ['zh-Hant','en','ja'] as const) {
    const products=catalog(language).reverse()
    const pieces=featuredPieces(products)
    assert.deepEqual(pieces.map(p=>p.kind),['lamp','compass','glass'])
    assert.ok(pieces.every(p=>products.includes(p.product)))
    assert.match(pieces[0].product.image.alt,/杏燈巡夜貓/)
    assert.match(pieces[1].product.image.alt,/苔航引水員/)
    assert.match(pieces[2].product.image.alt,/砂鐘小駝/)
  }
})
test('missing and unverified items never receive a substitute model',()=>{
  const [cat,seal]=featuredPieces(catalog('zh-Hant')).map(p=>p.product)
  assert.deepEqual(featuredPieces([{...cat,image:null},{...cat,contentOrigin:'ORIGINAL'}, {...seal,title:cat.title}]),[])
  assert.deepEqual(featuredPieces([seal]).map(p=>p.kind),['compass'])
})
test('countdown rolls over at midnight intervals and expires without a negative clock',()=>{
  const end='2027-01-01T00:00:00+08:00',ms=Date.parse(end)
  assert.deepEqual(countdown(end,ms-86400000),{days:1,clock:'00:00:00'})
  assert.deepEqual(countdown(end,ms-86399000),{days:0,clock:'23:59:59'})
  assert.deepEqual(countdown(end,ms-1),{days:0,clock:'00:00:01'})
  for(const t of [ms,ms+1000])assert.equal(countdown(end,t),undefined)
  assert.equal(countdown('invalid',ms),undefined)
})

test('single-item media only offers 3D for the matching design without actual specs', () => {
  for (const locale of ['zh-Hant', 'en', 'ja'] as const) {
    const items = catalog(locale)
    const gallery = items.flatMap(product => featuredPieces([product]))
    assert.equal(gallery.length, 3)
    for (const { product, kind } of gallery) {
      assert.equal(featuredPieces(items).find(entry => entry.kind === kind)?.product, product)
      assert.deepEqual(featuredPieces([{ ...product, specs: { heightMm: 100 } }]), [])
      assert.deepEqual(featuredPieces([{ ...product, specs: { materials: ['PVC'] } }]), [])
    }
  }
})
