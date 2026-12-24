import assert from 'node:assert/strict'
import test from 'node:test'
import { createMemoryHistory, createRouter, isNavigationFailure, NavigationFailureType } from 'vue-router'
import { createPageLoad, installPageLoad } from '../src/utils/pageLoad.ts'

test('權限檢查重新導向原網址，重複導航也會立即解除遮罩', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const page = createPageLoad()
  const router = createRouter({
    history: createMemoryHistory(),
    routes: ['/shop/account', '/shop/security', '/shop/private'].map(path => ({ path, component: {} }))
  })
  installPageLoad(router, page)
  router.beforeEach(to => {
    if (to.path === '/shop/private') return '/shop/security'
    if (to.path === '/shop/security') {
      t.mock.timers.tick(200)
      assert.equal(page.visible.value, true)
      return '/shop/account'
    }
  })
  await router.push('/shop/account')
  t.mock.timers.tick(1)
  assert.equal(page.visible.value, false)
  for (const url of ['/shop/security', '/shop/private']) {
    const failure = await router.push(url)
    assert.ok(isNavigationFailure(failure, NavigationFailureType.duplicated))
    assert.equal(page.visible.value, false)
    assert.equal(router.currentRoute.value.path, '/shop/account')
  }
})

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
