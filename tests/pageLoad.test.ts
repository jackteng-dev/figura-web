import assert from 'node:assert/strict'
import test from 'node:test'
import { createPageLoad } from '../src/utils/pageLoad.ts'

test('首次載入等待同批讀取，不含稍後的背景更新', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const page = createPageLoad()
  const target = {}
  page.start(target, true)
  assert.equal(page.visible.value, true)
  assert.equal(page.read(), undefined)
  page.resolved(target, false)
  const a = page.read()!, b = page.read()!
  t.mock.timers.tick(1)
  assert.equal(page.read(), undefined)
  a()
  a()
  assert.equal(page.visible.value, true)
  b()
  assert.equal(page.visible.value, false)
})

test('快速導覽不閃爍，失敗與超時都能解除遮罩', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const page = createPageLoad(140, 10000)
  const target = {}
  page.start(target)
  page.resolved(target, false)
  t.mock.timers.tick(1)
  page.start(target)
  t.mock.timers.tick(60)
  page.resolved(target, false)
  t.mock.timers.tick(150)
  assert.equal(page.visible.value, false)
  page.start(target)
  t.mock.timers.tick(150)
  assert.equal(page.visible.value, true)
  page.resolved(target, true)
  assert.equal(page.visible.value, false)
  page.start(target)
  page.resolved(target, false)
  page.read()
  t.mock.timers.tick(10001)
  assert.equal(page.visible.value, false)
})

test('舊頁取消或延遲回應都不能關閉新頁遮罩', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const page = createPageLoad()
  const first = {}, second = {}
  page.start(first, true)
  page.resolved(first, false)
  const stale = page.read()!
  page.start(second)
  page.resolved(first, true)
  page.resolved(second, false)
  const latest = page.read()!
  t.mock.timers.tick(1)
  stale()
  assert.equal(page.visible.value, true)
  latest()
  assert.equal(page.visible.value, false)
})

test('首次導覽沒有進入頁面也能解除遮罩', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const page = createPageLoad()
  page.start({}, true)
  assert.equal(page.visible.value, true)
  t.mock.timers.tick(10001)
  assert.equal(page.visible.value, false)
})
