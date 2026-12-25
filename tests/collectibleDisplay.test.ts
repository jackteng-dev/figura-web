import test from 'node:test'
import assert from 'node:assert/strict'
import { collectible, conceptMaterial, focusOrigin } from '../src/utils/collectibleDisplay.ts'
import designs from '../src/brand/collectibles.json' with { type: 'json' }
import { departments } from '../src/utils/shopCategories.ts'

test('reviewed covers have three captions and a compatible concept design in every locale', () => {
  assert.equal(designs.length, 95)
  assert.equal(new Set(designs.map(d => d.alt)).size, designs.length)
  for (const group of departments) {
    const rows = designs.filter(d => d.group === group.slug)
    assert.equal(rows.length, ({ pvc: 39, 'action-figures': 24, gk: 24, prize: 8 } as Record<string, number>)[group.slug])
    for (const d of rows) {
      assert.ok(d.x >= 0 && d.x <= 100 && d.y >= 0 && d.y <= 100)
      assert.ok(conceptMaterial(d) && d.cm > 0)
      for (const [i, lang] of (['zh-Hant', 'en', 'ja'] as const).entries()) {
        const item = { title:d.title[lang], image:{alt:d.alt}, category:group.aliases[i], contentOrigin:'AI_CONCEPT' }
        assert.equal(collectible(item), d)
        assert.ok(d.caption[lang].trim())
      }
    }
  }
})
test('real items, changed metadata and explicit specs keep their own copy', () => {
  const d = designs.find(item => item.group === 'action-figures')
  assert.ok(d)
  const p = { title:d.title['zh-Hant'], image:{alt:d.alt}, category:'可動模型', contentOrigin:'AI_CONCEPT' }
  assert.equal(collectible(p), d)
  for (const patch of [{contentOrigin:'REAL'}, {title:'Another'}, {category:'景品'}, {image:null}, {image:{alt:'another'}},
    {specs:{heightMm:160}}, {specs:{conceptMaterials:['ABS']}}, {specs:{materials:['PVC']}}]) {
    assert.equal(collectible({...p,...patch}), undefined)
  }
})
test('the feature zoom preserves cover bounds even near the corners', () => {
  assert.equal(focusOrigin({x:50,y:50}),'50% 50%')
  assert.equal(focusOrigin({x:10,y:97}),'0% 100%')
})
