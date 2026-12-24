<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import { tr } from '@/i18n'
import { onBeforeUnmount, ref } from 'vue'
import { searchImage } from '@/api/ai'
import type { PublicProduct } from '@/api/catalog'
import { AI_IMAGE_NOTE, aiImageError } from '@/utils/ai'
import { disableImageSearch, imageSearchDisabled } from './aiAvailability'
import ProductCard from './ProductCard.vue'
const input = ref<HTMLInputElement>(), busy = ref(false), error = ref(''), searched = ref(false)
const items = ref<PublicProduct[]>([]), note = ref('')
let controller: AbortController | undefined
async function search(event: Event) {
  const element = event.target as HTMLInputElement
  let file: File | undefined = element.files?.[0]
  error.value = aiImageError(file); items.value = []; searched.value = false
  if (error.value || !file) { element.value = ''; return }
  busy.value = true; controller?.abort(); controller = new AbortController(); const signal = controller.signal
  // Clear the native input immediately; no preview URL, image state, or storage.
  element.value = ''
  try {
    const result = await searchImage(file, signal)
    if (!signal.aborted) { items.value = result.items; note.value = result.note || ''; searched.value = true }
  } catch (e: any) {
    if (signal.aborted) return
    if (e.status === 404) { disableImageSearch(); error.value = tr('以圖搜圖尚未開放') }
    else error.value = e.status === 429 ? tr('搜尋次數較多，請稍後再試。') : tr('圖片暫時無法比對，請稍後再試。')
  } finally { file = undefined; if (!signal.aborted) busy.value = false }
}
onBeforeUnmount(() => { controller?.abort(); if (input.value) input.value.value = '' })
</script>
<template><section class="shop-panel">
  <p><router-link to="/shop/products">{{ tr('← 回商品列表') }}</router-link></p><h1>{{ tr('以圖搜圖（實驗）') }}</h1>
  <p>{{ note || tr(AI_IMAGE_NOTE) }}</p><p>{{ tr('選擇 PNG／JPEG，大小不超過 5 MB。圖片只用於本次比對。') }}</p>
  <label v-if="!imageSearchDisabled" for="ai-image">{{ tr('選擇圖片') }}<input id="ai-image" ref="input" type="file" accept="image/png,image/jpeg" :disabled="busy" @change="search"></label>
  <p v-else role="status">{{ tr('以圖搜圖尚未開放') }}</p>
  <p v-if="busy" role="status">{{ tr('比對中…') }}</p><p v-if="error && !imageSearchDisabled" role="alert">{{ error }}</p>
  <EmptyState v-if="searched && !items.length" role="status" compact>{{ tr('目前沒有外觀相似的商品。') }}</EmptyState>
  <div class="shop-grid"><ProductCard v-for="p in items" :key="p.id" :product="p" /></div>
</section></template>
