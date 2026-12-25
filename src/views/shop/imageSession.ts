import { onScopeDispose, provide, ref, shallowRef, watch, type InjectionKey } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { ImageResult } from '@/api/ai'

const path = '/shop/image-search'
export const imageSessionKey: InjectionKey<ReturnType<typeof provideImageSession>> = Symbol('imageSearch')

/** Keep the query image in this shop view only. Never put files or URLs in history. */
export function provideImageSession() {
  const route = useRoute(), router = useRouter()
  const modal = ref(false)
  const result = shallowRef<{ thumbnail: string; items: ImageResult['items'] }>()

  function clear() {
    if (result.value) URL.revokeObjectURL(result.value.thumbnail)
    result.value = undefined
  }
  function dismiss() { modal.value = false }
  function open() { modal.value = true }
  async function finish(file: File, data: ImageResult, signal: AbortSignal) {
    if (route.path !== path) {
      const failure = await router.push(path)
      if (failure || route.path !== path) return
    }
    if (signal.aborted) return
    clear()
    result.value = { thumbnail: URL.createObjectURL(file), items: data.items }
    dismiss()
  }
  watch(() => route.fullPath, () => {
    if (route.path !== path) { dismiss(); clear() }
  })
  onScopeDispose(clear)
  const session = { modal, open, dismiss, result, finish, clear }
  provide(imageSessionKey, session)
  return session
}
