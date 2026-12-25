/** Keep quick month/filter changes from requesting entire screens of discarded covers. */
const pending = new Set<Element>()
const callbacks = new Map<Element, () => void>()
let observer: IntersectionObserver | undefined
let timer: number | undefined

function schedule() {
  if (timer !== undefined || !pending.size) return
  timer = window.setTimeout(() => {
    timer = undefined
    const el = pending.values().next().value
    if (!el) return
    const show = callbacks.get(el)
    stop(el)
    show?.()
    schedule()
  }, 120)
}

function stop(el: Element) {
  observer?.unobserve(el)
  pending.delete(el)
  callbacks.delete(el)
  if (!pending.size) {
    window.clearTimeout(timer)
    timer = undefined
  }
  if (!callbacks.size) {
    observer?.disconnect()
    observer = undefined
  }
}

export function observeThumbnail(el: Element, show: () => void) {
  callbacks.set(el, show)
  if (typeof IntersectionObserver === 'undefined') {
    pending.add(el)
    schedule()
  } else {
    observer ??= new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting && callbacks.has(target)) pending.add(target)
        else pending.delete(target)
      }
      schedule()
    }, { rootMargin: '80px 0px' })
    observer.observe(el)
  }
  return () => stop(el)
}
