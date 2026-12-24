import { ref } from 'vue'
import type { Router } from 'vue-router'

// Only collect reads started by the new view during its first render.
// A stale response must never dismiss (or prolong) another navigation.
export function createPageLoad(delay = 140, limit = 10000) {
  const visible = ref(false)
  type Timer = ReturnType<typeof setTimeout>
  type Visit = {
    target: object
    accepting: boolean
    pending: number
    show?: Timer
    expiry?: Timer
  }
  let current: Visit | undefined

  function finish(visit: Visit) {
    if (visit !== current) return
    clearTimeout(visit.show)
    clearTimeout(visit.expiry)
    current = undefined
    visible.value = false
  }

  function start(target: object, immediate = false) {
    const showing = immediate || visible.value
    if (current) finish(current)
    const visit: Visit = { target, accepting: false, pending: 0 }
    current = visit
    visible.value = showing
    if (!showing) visit.show = setTimeout(() => { visible.value = true }, delay)
    // A stalled request must leave navigation and local retry controls usable.
    visit.expiry = setTimeout(() => finish(visit), limit)
  }

  function resolved(target: object, failed: boolean) {
    const visit = current
    if (!visit || visit.target !== target) return
    if (failed) return finish(visit)
    visit.accepting = true
    setTimeout(() => {
      visit.accepting = false
      if (!visit.pending) finish(visit)
    }, 0)
  }

  function read() {
    const visit = current
    if (!visit?.accepting) return
    visit.pending++
    let done = false
    return () => {
      if (done) return
      done = true
      if (--visit.pending === 0 && !visit.accepting) finish(visit)
    }
  }
  return { visible, start, resolved, read }
}

export const navigation = createPageLoad()
export const pageLoading = navigation.visible

export function installPageLoad(router: Router, page = navigation) {
  // Vue Router keeps the first target across redirects. A redirect back to
  // the current URL can skip beforeEach and finish as a duplicate instead.
  page.start(router, true)
  router.beforeEach((to, from) => {
    const initial = !from.matched.length
    if (initial || to.redirectedFrom || to.path !== from.path) {
      page.start(to.redirectedFrom ?? to, initial)
    }
  })
  router.afterEach((to, _from, failure) => page.resolved(to.redirectedFrom ?? to, !!failure))
  router.onError((_error, to) => page.resolved(to.redirectedFrom ?? to, true))
}
