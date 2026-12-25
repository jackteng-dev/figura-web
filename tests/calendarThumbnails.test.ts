import test from 'node:test'
import assert from 'node:assert/strict'
import { observeThumbnail } from '../src/utils/calendarThumbnails.ts'

test('calendar queues only visible covers, one per tick, and cancels stale requests', () => {
  const savedWindow = globalThis.window
  const savedObserver = globalThis.IntersectionObserver
  const timers = new Map<number, () => void>()
  let seq = 0
  let notify: (items: { target: object, isIntersecting: boolean }[]) => void
  const targets = new Set<object>()
  const tick = () => {
    const [id, callback] = [...timers][0]!
    timers.delete(id)
    callback()
  }
  try {
    Object.assign(globalThis, {
      window: {
        setTimeout(fn: () => void) { timers.set(++seq, fn); return seq },
        clearTimeout(id: number) { timers.delete(id) }
      },
      IntersectionObserver: class {
        constructor(cb: typeof notify) { notify = cb }
        observe(el: object) { targets.add(el) }
        unobserve(el: object) { targets.delete(el) }
        disconnect() { targets.clear() }
      }
    })
    const covers = Array.from({ length: 64 }, () => ({} as Element))
    const shown: number[] = []
    const cancel = covers.map((el, i) => observeThumbnail(el, () => shown.push(i)))
    assert.equal(timers.size, 0)
    notify!(covers.map((target, i) => ({ target, isIntersecting: i < 4 })))
    assert.equal(timers.size, 1)
    tick()
    assert.deepEqual(shown, [0])
    notify!([{ target: covers[1]!, isIntersecting: false }])
    cancel[2]!()
    tick()
    assert.deepEqual(shown, [0, 3])
    assert.equal(timers.size, 0)
    notify!([{ target: covers[1]!, isIntersecting: true }])
    assert.equal(timers.size, 1)
    cancel.forEach(fn => fn())
    assert.equal(timers.size, 0)
    assert.equal(targets.size, 0)
  } finally {
    Object.assign(globalThis, { window: savedWindow, IntersectionObserver: savedObserver })
  }
})
