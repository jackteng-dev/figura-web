import test from 'node:test'
import assert from 'node:assert/strict'
import { FAVORITE_LIMIT, RECENT_LIMIT, parseList, revisit } from '../src/utils/deviceLists.ts'

const ids = Array.from({ length: 102 }, (_, n) => '0c06ee7c-84b6-4f5e-99ae-' + String(n).padStart(12, '0'))

test('ignore malformed and non-array browser lists', () => {
  for (const raw of [null, '', '{', '{}', 'false', '"text"']) assert.deepEqual(parseList(raw, 100), [])
})

test('only accept unique product UUIDs, never paths, preserving insertion order', () => {
  const raw = JSON.stringify([ids[1], null, 1, ['x'], '../me', ids[1], ids[0] + '/x', ids[0]])
  assert.deepEqual(parseList(raw, FAVORITE_LIMIT), [ids[1], ids[0]])
  assert.deepEqual(parseList(JSON.stringify(ids), FAVORITE_LIMIT), ids.slice(0, 100))
})

test('a revisit moves to the front without duplicates and the tab remembers at most 20', () => {
  const list = parseList(JSON.stringify(ids), RECENT_LIMIT)
  assert.equal(list.length, 20)
  assert.deepEqual(revisit(list, ids[3]), [ids[3], ...list.filter(id => id !== ids[3])])
  assert.deepEqual(revisit(list, ids[21]), [ids[21], ...list.slice(0, 19)])
})
