<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { locale, tr } from '@/i18n'
import { publicProduct, type PublicProduct } from '@/api/catalog'
import { browsing } from '@/api/reviews'
import { useCustomerStore } from '@/stores/customer'
import EmptyState from '@/components/EmptyState.vue'
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import SavedComparison from './SavedComparison.vue'
import CustomerFavorites from './CustomerFavorites.vue'
import { loadCatalog } from './useCatalog'
import ProductCard from './ProductCard.vue'
import { clearGuestViews, useFavorites } from './useFavorites'
import { rememberReturn } from './guestCart'

const route = useRoute()
const customer = useCustomerStore()
const { ids, ready, guest, pending, recent, setSaved } = useFavorites()
const history = computed(() => route.query.view === 'recent')
const memberList = computed(() => !guest.value && !history.value)
const memberViews = ref<string[]>([])
const memberLoading = ref(false)
const error = ref(false)
const retry = ref(0)
const page = ref(1)
const perPage = 8
const list = computed(() => history.value
  ? (guest.value ? recent.value : memberViews.value)
  : [...ids.value].reverse())
const pages = computed(() => Math.max(1, Math.ceil(list.value.length / perPage)))
const shown = computed(() => list.value.slice((page.value - 1) * perPage, page.value * perPage))
const products = ref(new Map<string, PublicProduct>())
const comparison = computed(()=>shown.value.flatMap(id=>products.value.has(id)?[products.value.get(id)!]:[]))
const loading = ref(false)
const removeError = ref('')
const owner = computed(() => customer.profile?.id)
watch([history, owner], () => { page.value = 1; removeError.value = '' })
watch(pages, max => { page.value = Math.min(max, page.value) })
watch([history, owner, ready, retry], async (_, __, cleanup) => {
  let stale = false
  cleanup(() => { stale = true })
  memberViews.value = []
  memberLoading.value = error.value = false
  if (!ready.value || !history.value || !owner.value) return
  memberLoading.value = true
  try {
    const cards = await browsing()
    if (!stale) memberViews.value = cards.map(c => c.productId)
  } catch { if (!stale) error.value = true }
  finally { if (!stale) memberLoading.value = false }
}, { immediate: true })

// Only read visible public products. Do not treat a temporary failure as a deletion.
// A second tab may update the list repeatedly before the first reads finish.
const reads = new Map<string, Promise<PublicProduct>>()
function readOnce(id: string) {
  const existing = reads.get(id)
  if (existing) return existing
  const request = publicProduct(id)
  reads.set(id, request)
  return request
}
watch([locale, retry, owner], () => {
  reads.clear()
  products.value = new Map()
}, { flush: 'sync' })
watch([shown, ready, memberList, locale, retry], async (_, __, cleanup) => {
  let stale = false
  cleanup(() => { stale = true })
  loading.value = false
  if (!ready.value || memberList.value || !shown.value.length) return
  const missing = shown.value.filter(id => !products.value.has(id))
  if (!missing.length) return
  loading.value = true
  const rows = await Promise.allSettled(missing.map(readOnce))
  if (stale) return
  if (rows.some(r => r.status === 'fulfilled' && r.value.preorder === undefined)) await loadCatalog().catch(() => {})
  if (stale) return
  for (const row of rows) if (row.status === 'fulfilled') products.value.set(row.value.id, row.value)
  loading.value = false
}, { immediate: true })
async function discard(id: string) {
  removeError.value = ''
  try { await setSaved(id, false) }
  catch (e) { removeError.value = e instanceof Error ? e.message : tr('移除失敗，請稍後再試') }
}
function reload() { window.location.reload() }
function clear() {
  if (window.confirm(tr('清除全部最近瀏覽紀錄？'))) clearGuestViews()
}
</script>

<template>
  <section class="library">
    <h1>{{ history ? tr('最近瀏覽') : tr('我的收藏') }}</h1>
    <nav class="saved-nav" :aria-label="tr('收藏與瀏覽紀錄')">
      <router-link to="/shop/favorites" :class="{ active: !history }" :aria-current="history ? 'false' : 'page'">{{ tr('我的收藏') }} <span v-if="ready && ids.size">{{ ids.size }}</span></router-link>
      <router-link to="/shop/favorites?view=recent" :class="{ active: history }" :aria-current="history ? 'page' : 'false'">{{ tr('最近瀏覽') }}</router-link>
    </nav>
    <div v-if="!ready && customer.sessionError" class="shop-error" role="alert">
      {{ tr('資料暫時無法載入') }} <button class="shop-button" @click="reload">{{ tr('重新載入') }}</button>
    </div>
    <LoadingSkeleton v-else-if="!ready" />
    <CustomerFavorites v-else-if="memberList" :key="owner" />
    <template v-else>
      <div class="context">
        <template v-if="!history">
          <span>{{ tr('收藏保存在這個瀏覽器，登入後可跨裝置查看。') }}</span>
          <router-link to="/shop/login" @click="rememberReturn('/shop/favorites')">{{ tr('登入 / 註冊') }} →</router-link>
        </template>
        <template v-else-if="guest">
          <span>{{ tr('只記錄這個分頁最近看過的 20 款商品，登入時會清除。') }}</span>
          <button v-if="list.length" @click="clear">{{ tr('清除紀錄') }}</button>
        </template>
        <router-link v-else to="/shop/reviews">{{ tr('管理瀏覽紀錄與個人化設定') }} →</router-link>
      </div>
      <SavedComparison v-if="!history && !loading && !error" :items="comparison" />
      <p v-if="removeError"  class="shop-error" role="alert">{{ removeError }}</p>
      <LoadingSkeleton v-if="loading || memberLoading" />
      <div v-else-if="error" class="shop-error" role="alert">{{ tr('資料暫時無法載入') }} <button class="shop-button" @click="retry++">{{ tr('重新載入') }}</button></div>
      <EmptyState v-else-if="!list.length" icon="heart">
        {{ history ? tr('還沒有瀏覽紀錄。') : tr('還沒有收藏商品。') }}
        <template #actions><router-link class="shop-button" to="/shop/products">{{ tr('去逛逛 →') }}</router-link></template>
      </EmptyState>
      <div v-else class="shop-grid">
        <template v-for="id in shown" :key="id">
          <ProductCard v-if="products.has(id)" :product="products.get(id)!" />
          <div v-else class="missing">
            <p>{{ tr('商品暫時無法顯示，可能已下架。') }}</p>
            <button class="shop-button ghost" @click="retry++">{{ tr('重新載入') }}</button>
            <button v-if="!history" class="shop-button" :disabled="pending" @click="discard(id)">{{ tr('取消收藏') }}</button>
          </div>
        </template>
      </div>
      <nav v-if="pages > 1" class="pager" :aria-label="tr('收藏分頁')">
        <button class="shop-button ghost" :disabled="page === 1 || loading" @click="page--">{{ tr('上一頁') }}</button>
        <span>{{ page }} / {{ pages }}</span>
        <button class="shop-button ghost" :disabled="page >= pages || loading" @click="page++">{{ tr('下一頁') }}</button>
      </nav>
    </template>
  </section>
</template>

<style scoped>
.library { margin: 12px auto; }
.saved-nav { display:flex; border-bottom:1px solid #ccd1e0; gap:24px; }
.saved-nav a { display:flex; align-items:center; gap:6px; padding:12px 0; color:var(--muted); border-bottom:3px solid transparent; }
.saved-nav a.active { font-weight:800; color:var(--navy); border-color:var(--orange); }
.saved-nav span { background:var(--navy); color:white; padding:1px 8px; border-radius:14px; font-size:12px; }
.context, .pager { display:flex; flex-wrap:wrap; gap:8px 16px; align-items:center; margin:20px 0; font-size:14px; }
.context { justify-content:space-between; color:var(--muted); }
.context button { background:transparent; color:var(--blue); border:0; cursor:pointer; min-height:40px; }
.pager { justify-content:center; }
.missing { background:white; border-radius:14px; padding:12px; display:grid; gap:10px; align-content:center; }
@media(max-width:480px) { .saved-nav { gap:14px; font-size:14px; } .missing button { padding:6px; } }
</style>
