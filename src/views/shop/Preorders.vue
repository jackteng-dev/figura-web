<script setup lang="ts">
import TimingFilters from './TimingFilters.vue'
import { arrivalMonth, filteredPage, inWindow } from '@/utils/shopTiming'
import type { StoreBatch } from '@/api/preorders'
import { variantLabel } from './variantLabel'
import { categoryName } from '@/utils/shopCategories'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { tr, locale } from '@/i18n'
import { publicBatch, preorderPage, termsText, type PreorderPage, type PublicBatch } from '@/api/preorders'
import { money, publicProduct, type PublicProduct } from '@/api/catalog'
import { canOrder, closingText, openingDate, pageSize, selection, stateText, storeParams } from '@/utils/preorderStore'
import ProductCover from './ProductCover.vue'
import PreorderCard from './PreorderCard.vue'
import EmptyState from '@/components/EmptyState.vue'
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'

const route = useRoute(), router = useRouter()
const media = window.matchMedia('(max-width: 768px)')
const mobile = ref(media.matches)
const panel = ref<HTMLDialogElement>()
function resize() { mobile.value = media.matches }
media.addEventListener('change', resize)
onBeforeUnmount(() => media.removeEventListener('change', resize))
const detail = computed(() => typeof route.params.id === 'string')
const filters = computed(() => selection(route.query))
const month = computed(() => arrivalMonth(route.query.month))
const due = computed(() => route.query.due === 'today' || route.query.due === 'week' ? route.query.due : '')
const page = ref<PreorderPage>()
const batch = ref<PublicBatch>()
const product = ref<PublicProduct>()
const loading = ref(false), error = ref(''), loadingProduct = ref(false)
const now = ref(Date.now())
const timer = window.setInterval(() => { now.value = Date.now() }, 15000)
const tabs = computed(() => [
  ['all', tr('全部預購')], ['ending', tr('即將截止')], ['arriving', tr('即將到貨')], ['closed', tr('已截單')]
] as const)
const hasFilters = computed(() => {
  const f = filters.value
  return month.value || due.value || f.tab !== 'all' || f.brand || f.work || f.price
})
const pages = computed(() => Math.ceil((page.value?.total ?? 0) / pageSize))
const enabled = computed(() => !!batch.value && canOrder(batch.value, now.value))
const hint = computed(() => batch.value ? closingText(batch.value, now.value) : '')
const query = computed(() => {
  const q: Record<string, string> = {}
  for (const [key, value] of Object.entries(filters.value)) {
    if (value && value !== 'all' && value !== 'deadline' && value !== 1) q[key] = String(value)
  }
  if (typeof route.query.lang === 'string') q.lang = route.query.lang
  if (month.value) q.month = month.value
  if (due.value) q.due = due.value
  return q
})
function change(key: string, value: string | number) {
  const q = { ...query.value }
  if (key==='tab' && value==='closed') delete q.due
  if (key==='due' && value && q.tab==='closed') delete q.tab
  if (key !== 'page') delete q.page
  if (!value || value === 'all' || value === 'deadline' || value === 1) delete q[key]
  else q[key] = String(value)
  if (key === 'page') window.scrollTo({ top: 0, behavior: 'auto' })
  router.push({ path: '/shop/preorders', query: q })
}
function clear() {
  router.push({ path: '/shop/preorders', query: { lang: query.value.lang } })
}
function choose(key: string, event: Event) { change(key, (event.target as HTMLSelectElement).value) }
let controller: AbortController | undefined
let generation = 0
async function load() {
  controller?.abort()
  controller = new AbortController()
  const signal = controller.signal
  const seq = ++generation
  loading.value = true
  error.value = ''
  product.value = undefined
  batch.value = undefined
  loadingProduct.value = false
  try {
    if (detail.value) {
      const item = await publicBatch(String(route.params.id))
      if (seq !== generation) return
      batch.value = item
      loadingProduct.value = true
      publicProduct(item.productId).then(p => {
        if (seq === generation) product.value = p
      }).catch(() => {}).finally(() => {
        if (seq === generation) loadingProduct.value = false
      })
    } else {
      const f = filters.value
      const result = month.value || due.value ? await filteredPage<StoreBatch, PreorderPage>(
        n => {
          const params = storeParams({...f,page:n})
          params.set('pageSize','50')
          return preorderPage(params,signal)
        },
        item => inWindow(item, month.value, due.value, Date.now()), f.page, pageSize, () => seq !== generation
      ) : await preorderPage(storeParams(f),signal)
      if (seq !== generation) return
      if (filters.value.page > 1 && !result.items.length) {
        await router.replace({ path: '/shop/preorders', query: { ...query.value, page: undefined } })
        return
      }
      page.value = result
    }
  } catch (e) {
    if (seq === generation) error.value = e instanceof Error ? e.message : tr('預購資料暫時無法載入。')
  } finally {
    if (seq === generation) {
      now.value = Date.now()
      loading.value = false
    }
  }
}
watch([() => route.fullPath, locale], () => {
  if (route.path === '/shop/preorders' || route.path.startsWith('/shop/preorders/')) void load()
}, { immediate: true })
onBeforeUnmount(() => { generation++; controller?.abort(); clearInterval(timer) })
</script>

<template>
  <section v-if="detail" class="batch-page">
    <nav class="shop-crumbs" :aria-label="tr('麵包屑')">
      <router-link to="/shop">{{ tr('首頁') }}</router-link> ／
      <router-link :to="{ path: '/shop/preorders', query }">{{ tr('預購情報') }}</router-link> ／
      {{ batch?.productTitle || tr('預購詳情') }}
    </nav>
    <LoadingSkeleton v-if="loading" :rows="4" />
    <div v-else-if="error" role="alert" class="shop-error">{{ error }} <button class="shop-button" @click="load">{{ tr('重新載入') }}</button></div>
    <article v-else-if="batch" class="batch-layout">
      <router-link class="gallery" :to="'/shop/products/' + batch.productId" :aria-label="tr('查看商品：{title}', { title: batch.productTitle })">
        <LoadingSkeleton v-if="loadingProduct" cards :rows="1" />
        <ProductCover v-else :image="product?.image" :category="product?.category" eager sizes="(max-width: 840px) min(94vw, 460px), min(48vw, 758px)" />
      </router-link>
      <div class="sheet">
        <div class="badges">
          <span>{{ stateText(batch, now) }}</span>
          <span v-if="hint" class="urgent">{{ hint }}</span>
          <span v-if="product?.contentOrigin === 'AI_CONCEPT'">{{ tr('AI 概念圖') }}</span>
        </div>
        <p v-if="product" class="meta">{{ [product.brand, product.work, categoryName(product.category)].filter(Boolean).join(' · ') }}</p>
        <h1>{{ batch.productTitle }}</h1>
        <p class="sku">{{ variantLabel(batch.skuLabel) }}</p>
        <strong class="price">{{ money(batch.priceTwd) }}</strong>
        <dl>
          <div><dt>{{ tr('截止時間（台北）') }}</dt><dd>{{ openingDate(batch.deadlineAt) }}</dd></div>
          <div><dt>{{ tr('預計到貨') }}</dt><dd>{{ batch.arrivalFrom.replace(/-/g, '/') }} – {{ batch.arrivalTo.replace(/-/g, '/') }}</dd></div>
          <div><dt>{{ tr('付款方式') }}</dt><dd>{{ termsText(batch) }}</dd></div>
          <div v-if="enabled"><dt>{{ tr('預購剩餘') }}</dt><dd>{{ tr('{availableQuota} 件', { availableQuota: batch.availableQuota }) }}</dd></div>
        </dl>
        <div class="actions">
          <router-link v-if="enabled" class="shop-button primary" :to="'/shop/preorders/' + batch.id + '/checkout'">{{ tr('立即預購') }}</router-link>
          <router-link class="shop-button ghost" :to="'/shop/products/' + batch.productId">{{ tr('查看商品') }}</router-link>
        </div>
        <p class="note">{{ tr('到貨區間為預估，可能調整；到貨前可整筆退款。付款僅提供模擬，不會實際收款。') }}</p>
        <details>
          <summary>{{ tr('預購說明') }}</summary>
          <strong>{{ batch.name }}</strong>
          <p v-if="batch.description">{{ batch.description }}</p>
          <p>{{ tr('可以到商品頁加入購物車，和現貨一起結帳（系統自動拆成這個批次的預購訂單），也可以直接預購下單。下單才保留配額，請於時限內付款，未付款配額會在保留期限到時釋放。') }}</p>
        </details>
      </div>
    </article>
  </section>

  <section v-else class="preorders">
    <header class="intro">
      <div>
        <h1>{{ tr('預購情報') }}</h1>
        <p>{{ tr('截止時間以台北時間為準。到貨月份為預估，展示站不會實際收款。') }}</p>
      </div>
      <router-link to="/shop/calendar" class="calendar"><i class="bi bi-calendar3" aria-hidden="true"></i>{{ tr('發售行事曆') }}</router-link>
    </header>
    <div class="tabs">
      <button v-for="[key, label] in tabs" :key="key" :aria-pressed="filters.tab === key" @click="change('tab', key)">{{ label }}</button>
    </div>
    <button v-if="mobile" class="shop-button ghost pre-filter" aria-haspopup="dialog" @click="panel?.showModal()">{{ tr('篩選') }} {{ month.replace('-', '/') }} {{ due==='today' ? tr('今日截單') : due==='week' ? tr('本週截單') : '' }}</button>
    <component :is="mobile ? 'dialog' : 'div'" ref="panel" class="pre-options" :aria-label="tr('篩選條件')">
    <TimingFilters :month="month" :due="due" @change="change" />
    <div class="controls">
      <select :value="filters.brand" :aria-label="tr('品牌')" @change="choose('brand', $event)">
        <option value="">{{ tr('全部品牌') }}</option>
        <option v-for="v in page?.brands" :key="v.id" :value="v.id">{{ v.name }}</option>
      </select>
      <select :value="filters.work" :aria-label="tr('作品')" @change="choose('work', $event)">
        <option value="">{{ tr('全部作品') }}</option>
        <option v-for="v in page?.works" :key="v.id" :value="v.id">{{ v.name }}</option>
      </select>
      <select :value="filters.price" :aria-label="tr('價格範圍')" @change="choose('price', $event)">
        <option value="">{{ tr('全部價格') }}</option>
        <option value="under">&lt; NT$ 1,000</option>
        <option value="mid">NT$ 1,000 – 1,999</option>
        <option value="upper">NT$ 2,000 – 2,999</option>
        <option value="premium">≥ NT$ 3,000</option>
      </select>
      <select :value="filters.sort" :aria-label="tr('排序')" @change="choose('sort', $event)">
        <option value="deadline">{{ tr('即將截止優先') }}</option>
        <option value="latest">{{ tr('最新開放') }}</option>
        <option value="low">{{ tr('價格由低到高') }}</option>
        <option value="high">{{ tr('價格由高到低') }}</option>
      </select>
    </div>
    <button v-if="mobile" class="shop-button" @click="panel?.close()">{{ tr('查看結果') }} {{ loading || error ? '' : page?.total }}</button>
    </component>
    <div class="result-info">
      <span v-if="page && !loading && !error" role="status">{{ tr('共 {count} 筆預購', { count: page.total }) }}</span>
      <span v-if="filters.tab === 'ending'">{{ tr('今天起至未來 7 天截止，且仍可預購。') }}</span>
      <span v-if="filters.tab === 'arriving'">{{ tr('預估到貨區間涵蓋今天或未來 30 天。') }}</span>
      <button v-if="hasFilters" @click="clear">{{ tr('清除篩選') }}</button>
    </div>
    <LoadingSkeleton v-if="loading" cards :rows="4" />
    <div v-else-if="error" class="shop-error" role="alert">
      {{ error }} <button class="shop-button" @click="load">{{ tr('重新載入') }}</button>
    </div>
    <template v-else-if="page">
      <EmptyState v-if="!page.items.length" icon="calendar-event">
        {{ hasFilters ? tr('沒有符合條件的預購商品。') : tr('目前沒有開放預購的商品。') }}
        <template #actions>
          <button v-if="hasFilters" class="shop-button" @click="clear">{{ tr('查看全部預購') }}</button>
          <router-link v-else class="shop-button" to="/shop/products">{{ tr('逛逛商品') }}</router-link>
        </template>
      </EmptyState>
      <div v-else class="pre-grid">
        <PreorderCard v-for="item in page.items" :key="item.id" :batch="item" :now="now"
          :to="{ path: '/shop/preorders/' + item.id, query }" />
      </div>
      <nav v-if="pages > 1" class="paging" :aria-label="tr('分頁')">
        <button :disabled="filters.page <= 1" @click="change('page', filters.page - 1)">{{ tr('上一頁') }}</button>
        <span>{{ filters.page }} / {{ pages }}</span>
        <button :disabled="filters.page >= pages" @click="change('page', filters.page + 1)">{{ tr('下一頁') }}</button>
      </nav>
    </template>
  </section>
</template>

<style scoped>
.intro,.tabs,.result-info,.paging,.actions,.badges { display:flex; align-items:center; gap:12px; flex-wrap:wrap; }
.intro { justify-content:space-between; margin-bottom:22px; }
.intro h1,.sheet h1 { margin:0 0 6px; }
.intro p { font-size:14px; margin:0; }
.intro .calendar,.tabs button,.paging button { display:inline-flex; align-items:center; justify-content:center; gap:9px; min-height:44px; padding:9px 16px; border:1px solid var(--line); border-radius:10px; background:white; color:var(--navy); font:inherit; font-weight:650; cursor:pointer; }
.tabs { gap:8px; margin-bottom:14px; }
.tabs button { border-radius:24px; }
.tabs button[aria-pressed=true] { color:white; background:var(--navy); }
.intro .calendar:hover,.tabs button:hover,.paging button:hover { border-color:var(--navy); }
.controls { display:grid; grid-template-columns:repeat(3,minmax(0,214px)) minmax(175px,1fr); gap:10px; }
.controls select { min-width:0; font-size:15px; text-overflow:ellipsis; }
.controls select:last-child { max-width:214px; justify-self:end; }
.result-info { font-size:14px; min-height:52px; color:#515a71; gap:6px 16px; }
.result-info button { min-height:40px; border:0; font:inherit; background:transparent; color:var(--blue); text-decoration:underline; cursor:pointer; }
.pre-grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:22px; }
.paging { margin-top:28px; justify-content:center; }
.paging button:disabled { opacity:.55; cursor:default; }
.batch-layout { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1.08fr); gap:24px; align-items:start; }
.gallery { display:block; border-radius:16px; overflow:hidden; background:white; aspect-ratio:1; }
.sheet { background:white; padding:clamp(20px,3vw,36px); border-radius:16px; overflow-wrap:anywhere; }
.badges { gap:6px; margin-bottom:15px; }
.badges span { padding:5px 10px; border-radius:7px; color:var(--navy); background:#edf0f8; font-size:13px; font-weight:700; }
.badges span:first-child { background:var(--navy); color:white; }
.badges .urgent { background:#ffede5; color:#a12f10; }
.sheet .meta,.sheet .sku { margin:0 0 6px; font-size:15px; }
.price { display:block; color:var(--orange); font-size:30px; margin:14px 0; }
.sheet dl { border-block:1px solid var(--line); padding:16px 0; display:grid; gap:14px; margin:0 0 22px; }
.sheet dl div { display:grid; grid-template-columns:minmax(118px,32%) 1fr; gap:12px; }
.sheet dt { color:#555e75; font-weight:500; }
.sheet dd { margin:0; font-weight:650; }
.actions .shop-button { flex:1; }
.note,details { font-size:14px; margin:14px 0 0; }
details { border-top:1px solid var(--line); }
summary { padding:14px 0; font-size:16px; font-weight:700; cursor:pointer; }
details p { margin:6px 0; }
@media(max-width:1100px) { .pre-grid { grid-template-columns:repeat(3,minmax(0,1fr)); gap:16px; } }
@media(max-width:840px) {
  .batch-layout { grid-template-columns:1fr; gap:14px; }
  .gallery { width:100%; max-width:460px; margin:auto; }
  .pre-grid,.controls { grid-template-columns:repeat(2,minmax(0,1fr)); }
  .controls select:last-child { max-width:none; }
  .controls { gap:8px; }
}
@media(max-width:600px) {
  .intro { display:grid; grid-template-columns:1fr auto; gap:8px; margin-bottom:14px; }
  .intro > div { display:contents; }
  .intro h1 { font-size:23px; margin:0; min-height:44px; display:flex; align-items:center; }
  .intro p { font-size:13px; grid-column:1/-1; }
  .intro .calendar { grid-row:1; grid-column:2; font-size:13px; padding:8px; gap:5px; max-width:130px; }
  .tabs { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:4px; margin-bottom:10px; }
  .tabs button { font-size:13px; padding:6px 2px; border-radius:9px; overflow-wrap:anywhere; }
  .controls select { font-size:13px; padding:8px; }
  .result-info { padding:5px 0; min-height:40px; font-size:13px; }
  .pre-grid { gap:14px 10px; }
  .sheet h1 { font-size:23px; }
  .sheet dl div { font-size:14px; grid-template-columns:1fr; gap:3px; }
  .actions .shop-button { padding:10px 6px; font-size:14px; }
}
@media(max-width:355px) { .pre-grid { grid-template-columns:1fr; } }
.pre-options:not(dialog), dialog.pre-options[open] { display:grid; gap:12px }
dialog.pre-options { border:0; border-radius:20px 20px 0 0; width:100%; max-width:none; margin:auto 0 0; padding:22px 16px calc(20px + env(safe-area-inset-bottom)); color:var(--navy); max-height:90dvh }
dialog.pre-options::backdrop { background:#10152a80 }
.pre-filter { justify-self:start }
</style>
