import test from 'node:test'
import assert from 'node:assert/strict'
import { currentOffer, homePicks } from '../src/views/shop/homePicks.ts'
import designs from '../src/brand/collectibles.json' with { type: 'json' }
import { departments } from '../src/utils/shopCategories.ts'

function products(language: 'zh-Hant' | 'en' | 'ja') {
  return designs.map((d, i) => ({
    id: String(i), title: d.title[language], image: { alt: d.alt }, work: d.alt.split('《')[1]?.split('》')[0],
    category: departments.find(c => c.slug === d.group)!.name, contentOrigin: 'AI_CONCEPT',
  }))
}

test('four curated series stay consistent across locales and catalog order', () => {
  for (const lang of ['zh-Hant', 'en', 'ja'] as const) {
    const rows = products(lang)
    const groups = homePicks(rows, () => true)
    assert.deepEqual(groups.map(g => g.theme), ['sky','grove','snow','candy'])
    assert.deepEqual(homePicks([...rows].reverse(), () => true), groups)
    for (const g of groups) {
      assert.equal(new Set(g.picks.map(p => p.id)).size, 4)
      assert.ok(g.picks.every(p => p.work && p.work === g.work))
    }
  }
})

test('a missing or sold-out design is replaced only with eligible products of the same series', () => {
  const rows = products('zh-Hant')
  const sky = homePicks(rows, () => true)[0]!
  const first = sky.picks[0]!
  const updated = homePicks(rows, product => product.id !== first.id)
  assert.equal(updated[0]!.theme,'sky')
  assert.ok(!updated[0]!.picks.includes(first))
  assert.deepEqual(homePicks(rows, p => p.work !== first.work).map(g => g.theme), ['grove','snow','candy'])
  assert.deepEqual(homePicks([...sky.picks.slice(1), ...sky.picks.slice(1)], () => true), [])
  assert.deepEqual(homePicks(sky.picks.map(p => p === first ? { ...p, work: 'other' } : p), () => true), [])
  assert.deepEqual(homePicks(rows.map(p => ({ ...p, contentOrigin:'REAL' })), () => true), [])
})

test('only show active named offers, earliest ending first without changing the input', () => {
  const today = Date.parse('2026-12-26T00:00:00+08:00')
  const at = (offset: number) => new Date(today + offset).toISOString()
  const offer = { startsAt:at(0), endsAt:at(10), soldOut:false, name:'Featured' }
  const other = { ...offer, endsAt:at(20) }
  const invalid = [{ ...offer, startsAt:at(5) },{ ...offer, name:' ' },{ ...offer, soldOut:true },
    { ...offer, endsAt:at(0) },{ ...offer, endsAt:'invalid' }]
  assert.equal(currentOffer(invalid,today),undefined)
  const rows = [other,offer]
  assert.equal(currentOffer(rows,today),offer)
  assert.equal(currentOffer(rows,today+10),other)
  assert.equal(currentOffer(rows,today+20),undefined)
  assert.equal(rows[0],other)
})
