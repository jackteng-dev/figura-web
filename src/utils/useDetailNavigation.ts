import { nextTick, ref } from 'vue'

// Keep the same breakpoint as the two-column product and order workspaces.
export function useDetailNavigation() {
  const detailHeading = ref<HTMLElement>()
  const listHeading = ref<HTMLElement>()
  let origin: HTMLElement | undefined

  async function showDetail(source: EventTarget | null) {
    if (source instanceof HTMLElement) origin = source
    await nextTick()
    if (!window.matchMedia('(max-width: 950px)').matches) return
    detailHeading.value?.focus({ preventScroll: true })
    detailHeading.value?.scrollIntoView({ block: 'start' })
  }

  function returnToList() {
    const target = origin?.isConnected ? origin : listHeading.value
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'center' })
  }
  return { detailHeading, listHeading, showDetail, returnToList }
}
