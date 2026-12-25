<script setup lang="ts">
import { inject, nextTick, ref, watch } from 'vue'
import EmptyState from '@/components/EmptyState.vue'
import { tr } from '@/i18n'
import { AI_IMAGE_NOTE } from '@/utils/ai'
import { imageSessionKey } from './imageSession'
import { imageSearchDisabled } from './aiAvailability'
import ImagePicker from './ImagePicker.vue'
import ProductCard from './ProductCard.vue'

const { result, open, clear } = inject(imageSessionKey)!
const heading = ref<HTMLElement>()
watch(result, async () => {
  await nextTick()
  heading.value?.focus({ preventScroll: true })
  window.scrollTo({ top: 0, behavior: 'instant' })
}, { immediate: !!result.value })
</script>

<template>
  <section class="image-search">
    <nav class="shop-crumbs" :aria-label="tr('麵包屑')">
      <router-link to="/shop">{{ tr('首頁') }}</router-link> ／
      <router-link to="/shop/products">{{ tr('所有商品') }}</router-link> ／
      <span aria-current="page">{{ tr('以圖搜圖') }}</span>
    </nav>
    <div v-if="!result" class="standalone">
      <h1 ref="heading" tabindex="-1">{{ tr('以圖搜圖') }}</h1>
      <ImagePicker />
    </div>
    <template v-else>
      <div class="summary">
        <img :src="result.thumbnail" :alt="tr('搜尋圖片預覽')">
        <div class="copy">
          <h1 ref="heading" tabindex="-1">{{ tr('相似商品') }}</h1>
          <p role="status">{{ tr('共 {count} 件商品', { count: result.items.length }) }}<template v-if="result.items.length"> · {{ tr('依相似度排序') }}</template></p>
        </div>
        <div class="tools">
          <button v-if="!imageSearchDisabled" type="button" class="shop-button" aria-haspopup="dialog" @click="open">{{ tr('更換圖片') }}</button>
          <button type="button" class="erase" @click="clear">{{ tr('清除圖片') }}</button>
        </div>
      </div>
      <div v-if="result.items.length" class="shop-grid">
        <ProductCard v-for="item in result.items" :key="item.id" :product="item" />
      </div>
      <EmptyState v-else role="status" icon="search">
        <strong>{{ tr('目前沒有外觀相似的商品。') }}</strong>
        <p>{{ tr('試試看主體清楚、背景單純的照片，或改用角色名稱搜尋。') }}</p>
        <template #actions><router-link class="shop-button ghost" to="/shop/products">{{ tr('瀏覽所有商品') }}</router-link></template>
      </EmptyState>
      <p class="note">{{ tr(AI_IMAGE_NOTE) }}</p>
    </template>
  </section>
</template>

<style scoped>
.standalone { background:white; margin:32px auto; padding:32px clamp(16px,5vw,56px); max-width:720px; border-radius:20px; text-align:center; border:1px solid var(--line); }
.image-search h1 { margin:0; font-size:clamp(22px,3vw,28px); }
.image-search h1:focus { outline:none; }
.summary,.tools { display:flex; align-items:center; gap:16px; flex-wrap:wrap; }
.summary { background:white; padding:20px; border-radius:16px; margin-bottom:20px; }
.summary img { width:88px; height:88px; border-radius:12px; background:var(--bg); object-fit:contain; }
.copy { flex:1 1 160px; }
.summary p,.note { font-size:14px; margin:4px 0 0; }
.note { text-align:center; margin:24px 0 0; }
.erase { color:var(--muted); background:none; font:inherit; cursor:pointer; min-height:44px; border:0; }
.erase:hover { color:var(--blue); }
@media (max-width:600px) {
  .standalone { margin:16px auto; padding:24px 14px; }
  .summary { padding:16px; gap:12px; }
  .summary img { width:68px; height:68px; }
  .tools { width:100%; }
  .tools .shop-button { flex:1; }
}
</style>
