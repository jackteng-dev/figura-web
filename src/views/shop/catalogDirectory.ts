import { productFacets, type Facets } from '@/api/catalog'
import { locale } from '@/i18n'
import { computed, shallowRef } from 'vue'

// Share only the unfiltered directory. A cancelled list request must not cancel navigation.
const cache = shallowRef<{ language: string; facets: Facets; expires: number }>()
const requests = new Map<string, Promise<Facets>>()
export const directory = computed(() => cache.value?.language === locale.value ? cache.value.facets : undefined)
export function loadDirectory() {
  const language = locale.value
  if (cache.value?.language === language && cache.value.expires > Date.now()) return Promise.resolve(cache.value.facets)
  const pending = requests.get(language)
  if (pending) return pending
  const request = productFacets({}, undefined, language).then(facets => {
    if (locale.value === language) cache.value = { language, facets, expires: Date.now() + 60_000 }
    return facets
  }).finally(() => requests.delete(language))
  requests.set(language, request)
  return request
}
