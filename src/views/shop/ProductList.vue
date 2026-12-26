<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import { tr } from '@/i18n'
import { locale } from '@/i18n'
import TranslationNotice from '@/components/TranslationNotice.vue'
import { filteredPage, inWindow, arrivalMonth, orderable } from '@/utils/shopTiming'
import { featuredPieces } from './featuredPieces'
import TimingFilters from './TimingFilters.vue'
// 一般搜尋走後端分頁，額外條件按伺服器排序彙整後分頁。
// 網址參數是唯一狀態來源，可分享、可上一頁。舊網址參數（type、category／brand／work 名稱、min、max、sort）照常可用。
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router'
import { departments, categoryName, department, scopedIds } from '@/utils/shopCategories'
import { loadDirectory, directory } from './catalogDirectory'
import SeriesShowcase from './SeriesShowcase.vue'
import ProductCard from './ProductCard.vue'
import { semanticSearch } from '@/api/ai'
import { semanticEligible, semanticFallbackNote } from '@/utils/ai'
import { semanticDisabled, disableSemantic } from './aiAvailability'
import { searchProducts, productFacets, scaleLabel, MATERIAL_LABELS, TYPE_LABELS, EDITION_LABELS, AVAILABILITY_LABELS, type Facets, type PublicProduct, type ProductSearch, type Availability } from '@/api/catalog'
const route = useRoute(), router = useRouter()
const PAGE_SIZE = 24
const mobile = window.matchMedia('(max-width: 860px)')
const narrow = ref(mobile.matches)
const filterPanel = ref<HTMLElement>()
function closeFilters() { if (filterPanel.value instanceof HTMLDialogElement) filterPanel.value.close() }
function openFilters() { if (filterPanel.value instanceof HTMLDialogElement) filterPanel.value.showModal() }
function resize() { closeFilters(); narrow.value = mobile.matches }
mobile.addEventListener('change', resize)
onBeforeUnmount(() => mobile.removeEventListener('change', resize))
const stockOnly = computed(() => route.path.toLowerCase().replace(/\/$/, '') === '/shop/products/in-stock')
const slug = computed(() => String(route.params.department || '').toLowerCase())
const scope = computed(() => departments.find(d => d.slug === slug.value))
const reset = computed(() => ({ path: route.path, query: { lang: route.query.lang } }))
const tabs = computed(() => departments.filter(d => !directory.value || directory.value.categories.some(c => department(c.label)?.slug === d.slug)))
const products = ref<PublicProduct[]>([]), total = ref(0), facets = ref<Facets>(), loading = ref(false), error = ref('')

const str = (k: string) => typeof route.query[k] === 'string' ? route.query[k] as string : ''
const list = (k: string) => str(k).split(',').map(x => x.trim()).filter(Boolean)
const q = computed(() => str('q').trim())
const type = computed(() => stockOnly.value ? 'stock' : str('type'))            // '' | 'stock' | 'pre' | 'out'
const category = computed(() => str('category'))
const brand = computed(() => str('brand'))
const work = computed(() => str('work'))
const sort = computed(() => str('sort') || (q.value ? 'relevance' : 'new'))
const minP = computed(() => Number(str('min')) || 0)
const maxP = computed(() => Number(str('max')) || 0)
const smart = computed(() => str('smart') === '1' && !semanticDisabled.value), aiNote = ref(''), aiResults = ref(false)
const month = computed(() => stockOnly.value ? '' : arrivalMonth(str('month')))
const due = computed(() => !stockOnly.value && ['today','week'].includes(str('due')) ? str('due') : '')
const extra = computed(() => !!(month.value || due.value || str('models')==='1' || str('buyable')==='1'))
const hasFilters = computed(() => extra.value || ['type', 'category', 'brand', 'work', 'min', 'max', 'scale', 'material', 'ptype', 'edition', 'limited', 'manufacturer', 'brandId', 'workId', 'categoryId', 'availability'].some(k => !!route.query[k]))
const smartEligible = computed(() => semanticEligible(q.value, !!scope.value || stockOnly.value || hasFilters.value, sort.value))
const page = computed(() => Math.max(1, Number.parseInt(str('page'), 10) || 1))
const SORTS: Record<string, string> = { new: 'NEWEST', 'price-asc': 'PRICE_ASC', 'price-desc': 'PRICE_DESC', 'release-asc': 'RELEASE_ASC', 'release-desc': 'RELEASE_DESC', relevance: 'RELEVANCE', stock: 'STOCK_FIRST' }
const TYPES: Record<string, Availability> = { stock: 'IN_STOCK', pre: 'PREORDER', out: 'SOLD_OUT' }

function setQuery(patch: Record<string, string | undefined>) {
  const next: LocationQueryRaw = { ...route.query, ...patch }
  for (const k of Object.keys(next)) if (next[k] === '' || next[k] === undefined) delete next[k]
  if (!('page' in patch)) delete next.page
  // Changing filters, sort or the query chip exits semantic ranking.
  if (Object.keys(patch).some(k => k !== 'page')) delete next.smart
  router.push({ path: route.path, query: next })
}
/** 多選代碼（比例、材質、類型、版本）以逗號存在網址。 */
function toggleMulti(k: string, v: string) { const cur = list(k); setQuery({ [k]: (cur.includes(v) ? cur.filter(x => x !== v) : [...cur, v]).join(',') || undefined }) }

/** 名稱型網址參數（舊連結）用 facets 的名稱對應到主檔 ID；對不到時顯示空結果而不是忽略條件。 */
const idOf = (values: { value: string; label: string }[] | undefined, name: string) => name ? values?.find(x => x.label === name)?.value || 'unknown' : undefined
const criteria = computed<ProductSearch>(() => ({
  q: q.value || undefined,
  availability: TYPES[type.value] ? [TYPES[type.value]] : undefined,
  priceMin: minP.value || undefined, priceMax: maxP.value || undefined,
  scale: list('scale'), material: list('material'), productType: list('ptype'), edition: list('edition'),
  limited: str('limited') === '1' || undefined,
  sort: SORTS[sort.value] || 'NEWEST'
}))
// 全站選項（不帶任何條件查詢一次）只用來把網址上的名稱對應成 ID；條件內選項與筆數另外查
let controller: AbortController | undefined
watch(locale, () => { products.value = []; facets.value = undefined })
async function run() {
  controller?.abort(); controller = new AbortController(); const signal = controller.signal
  loading.value = true; error.value = ''; aiNote.value = ''; aiResults.value = false
  try {
    if (smart.value && !semanticDisabled.value && smartEligible.value) {
      try {
        const result = await semanticSearch(q.value, 24, signal)
        if (signal.aborted) return
        if (result.mode === 'KEYWORD') {
          if (result.fallbackReason === 'DISABLED') disableSemantic()
          aiNote.value = tr('目前以關鍵字搜尋顯示結果')
        } else {
          products.value = result.items; total.value = result.items.length; aiResults.value = true
          // Keyword facet counts do not describe the semantic shortlist.
          facets.value = undefined
          return
        }
      } catch (e) { if (signal.aborted) return; aiNote.value = semanticFallbackNote('KEYWORD', 'UNAVAILABLE') }
    }
    const all = await loadDirectory()
    if (signal.aborted) return
    const legacy = {category: scope.value ? '' : category.value, brand: brand.value, work: work.value}
    // Migrate single-category links only. Multiple categories remain an explicit filter.
    const selected = list('categoryId')
    const old = legacy.category || (selected.length === 1 ? all.categories.find(c => c.value === selected[0])?.label : '')
    const known = old && department(old)
    if (route.path === '/shop/products' && known) {
      await router.replace({ path: '/shop/category/' + known.slug, query: { ...route.query, category: undefined, categoryId: undefined } })
      return
    }
    const sources = [all]
    const resolve = () => ({category: idOf(sources.flatMap(f => f?.categories || []), legacy.category), brand: idOf(sources.flatMap(f => f?.brands || []), legacy.brand), work: idOf(sources.flatMap(f => f?.works || []), legacy.work)})
    let resolved = resolve()
    // Old shared URLs contain names. Resolve across UI locales once, then keep stable
    // IDs in the URL so changing language cannot silently change the selected master.
    for (const language of ['zh-Hant', 'en', 'ja'] as const) {
      if (!Object.values(resolved).includes('unknown')) break
      if (language !== locale.value) { sources.push(await productFacets({}, signal, language)); resolved = resolve() }
    }
    if (signal.aborted) return
    if (Object.values(legacy).some(Boolean) && !Object.values(resolved).includes('unknown')) {
      const query: LocationQueryRaw = {...route.query}
      for (const key of ['category', 'brand', 'work'] as const) if (legacy[key]) { delete query[key]; query[key + 'Id'] = resolved[key] }
      await router.replace({path: route.path, query}); return
    }
    const ids = {
      categoryId: scopedIds(slug.value, all.categories, selected.length ? selected : resolved.category ? [resolved.category] : []),
      brandId: list('brandId').length ? list('brandId') : resolved.brand ? [resolved.brand] : [],
      workId: list('workId').length ? list('workId') : resolved.work ? [resolved.work] : []
    }
    if ([...ids.categoryId, ...ids.brandId, ...ids.workId].includes('unknown')) { const f = await productFacets({ ...criteria.value }, signal); if (signal.aborted) return; products.value = []; total.value = 0; facets.value = f; return }
    const s = { ...criteria.value, ...ids, page: page.value, pageSize: PAGE_SIZE }
    const [result, f] = await Promise.all([
      extra.value ? filteredPage<PublicProduct, Awaited<ReturnType<typeof searchProducts>>>(
        n => searchProducts({ ...s, page:n, pageSize:50 }, signal),
        item => (str('models')!=='1' || featuredPieces([item]).length > 0)
          && (str('buyable')!=='1' || orderable(item,Date.now()))
          && inWindow(item.preorder, month.value, due.value, Date.now()),
        s.page, PAGE_SIZE, () => signal.aborted
      ) : searchProducts(s, signal), productFacets(s, signal)
    ])
    if (signal.aborted) return
    if (page.value > Math.max(1, Math.ceil(result.total / PAGE_SIZE))) {
      await router.replace({ path: route.path, query: { ...route.query, page: undefined } })
      return
    }
    products.value = result.items; total.value = result.total; facets.value = f
  } catch (e: any) {
    // A superseded run (e.g. smart search ticked while the normal search loads) must not overwrite the newer result.
    // publicGet turns an abort during body parsing into a generic Error, so check the signal, not the error name.
    if (!signal.aborted && e?.name !== 'AbortError') error.value = e?.message || tr('商品暫時無法載入，請稍後重試。')
  } finally { if (!signal.aborted) loading.value = false }
}
watch([() => route.fullPath, locale], () => { if (route.meta.catalog) run() }, { immediate: true })
onBeforeUnmount(() => controller?.abort())

const ranked = computed(() => aiResults.value || (loading.value && smart.value && smartEligible.value))
const pageCount = computed(() => aiResults.value ? 1 : Math.max(1, Math.ceil(total.value / PAGE_SIZE)))
const pages = computed(() => { const n = pageCount.value, c = page.value; const set = new Set([1, n, c - 1, c, c + 1].filter(x => x >= 1 && x <= n)); return [...set].sort((a, b) => a - b) })
const titleFor = (key: 'brandId' | 'workId') => list(key).length === 1
  ? directory.value?.[key === 'brandId' ? 'brands' : 'works'].find(x => x.value === list(key)[0])?.label : ''
const heading = computed(() => scope.value ? tr(scope.value.name) : stockOnly.value ? tr('現貨商品')
  : q.value ? tr('搜尋結果：{query}', { query: q.value })
  : titleFor('brandId') || titleFor('workId') || tr(type.value === 'stock' ? '現貨商品' : type.value === 'pre' ? '預購中商品' : type.value === 'out' ? '已售完商品' : '所有商品'))
const chips = computed(() => [
  ...(['categoryId', 'brandId', 'workId'] as const).flatMap((key, i) => {
    if (!list(key).length || (i === 0 && scope.value)) return []
    const values = [directory.value?.categories, directory.value?.brands, directory.value?.works][i]
    return [{ k: key, label: list(key).map(id => {
      const label = values?.find(x => x.value === id)?.label
      return label ? (i === 0 ? categoryName(label) : label) : tr(['分類', '品牌', '作品／系列'][i])
    }).join(', ') }]
  }),
  month.value && { k:'month', label:tr('預計到貨')+' '+month.value },
  due.value && { k:'due', label:due.value==='today'?tr('今日截單'):tr('本週截單') },
  str('models')==='1' && { k:'models', label:tr('3D 互動') },
  str('buyable')==='1' && { k:'buyable', label:tr('只看可購買商品') },
  q.value && { k: 'q', label: tr('關鍵字：{query}', { query: q.value }) },
  !stockOnly.value && type.value && { k: 'type', label: tr(AVAILABILITY_LABELS[TYPES[type.value]] || type.value) },
  !scope.value && category.value && { k: 'category', label: category.value },
  work.value && { k: 'work', label: work.value },
  brand.value && { k: 'brand', label: brand.value },
  list('scale').length && { k: 'scale', label: tr('比例：{scale}', { scale: list('scale').map(x => tr(scaleLabel(x))).join('、') }) },
  list('material').length && { k: 'material', label: tr('材質：{materials}', { materials: list('material').map(x => tr(MATERIAL_LABELS[x] || x)).join('、') }) },
  list('ptype').length && { k: 'ptype', label: tr('類型：{types}', { types: list('ptype').map(x => tr(TYPE_LABELS[x] || x)).join('、') }) },
  list('edition').length && { k: 'edition', label: tr('版本：{editions}', { editions: list('edition').map(x => tr(EDITION_LABELS[x] || x)).join('、') }) },
  str('limited') === '1' && { k: 'limited', label: tr('只看限定') },
  (minP.value || maxP.value) && { k: 'price', label: `NT$ ${minP.value || 0}–${maxP.value || '∞'}` }
].filter(Boolean) as { k: string; label: string }[])
function clearChip(k: string) { k === 'price' ? setQuery({ min: undefined, max: undefined }) : setQuery({ [k]: undefined }) }
const countOf = (values: { value: string; count: number }[] | undefined, v: string) => values?.find(x => x.value === v)?.count ?? 0
const minInput = ref(str('min')), maxInput = ref(str('max'))
watch(() => [str('min'), str('max')], ([a, b]) => { minInput.value = a; maxInput.value = b })
function applyPrice() { setQuery({ min: minInput.value || undefined, max: maxInput.value || undefined }) }
const availabilityTabs = computed(() => Object.entries(TYPES).map(([key, value]) => ({
  key, label: tr(AVAILABILITY_LABELS[value]), count: countOf(facets.value?.availability, value)
})).filter(item => item.count || item.key === type.value))
</script>

<template>
  <section class="list-page" :data-catalog-ready="!loading || undefined">
    <nav class="shop-crumbs" :aria-label='tr("麵包屑")'><router-link to="/shop">{{ tr("首頁") }}</router-link> {{ tr('／') }} <template v-if="scope || stockOnly"><router-link to="/shop/products">{{ tr('所有商品') }}</router-link> ／ </template><span aria-current="page">{{ heading }}</span></nav>
    <SeriesShowcase v-if="!loading && !error && !scope && !stockOnly && pageCount===1 && list('workId').length===1 && chips.length===1 && products.length" :items="products"/>
    <div class="list-head">
      <h1>{{ heading }}</h1>
      <strong class="series-label">{{ tr('系列商品') }}</strong>
      <LoadingSkeleton v-if="loading" inline />
      <span v-else-if="!error" class="total" role="status">{{tr('共 {count} 件商品', {count: total})}}</span>
    </div>
    <nav v-if="!stockOnly && !q" class="departments" :aria-label="tr('商品分類')">
      <router-link to="/shop/products" :class="{ active: !scope && !list('categoryId').length }">{{ tr('所有商品') }}</router-link>
      <router-link v-for="d in tabs" :key="d.slug" :to="'/shop/category/' + d.slug" :class="{ active: slug === d.slug }">{{ tr(d.name) }}</router-link>
    </nav>
    <p v-if="smart && !smartEligible" class="muted">{{ tr("輸入 1–200 字、未選篩選條件且使用相關度排序時可用；目前使用一般搜尋。") }}</p>
    <p v-if="aiNote" class="muted" role="status">{{ aiNote }}</p>
    <div v-if="aiResults && !loading" class="smart-results">
      <strong>{{ tr('智慧搜尋') }}</strong>
      <span>{{ tr('依相關度顯示最多 24 件。切換到關鍵字搜尋可篩選或排序。') }}</span>
      <router-link :to="{ path: route.path, query: { q, lang: route.query.lang } }">{{ tr('改用關鍵字搜尋') }}</router-link>
    </div>

    <div class="layout">
      <component v-if="!ranked" :is="narrow ? 'dialog' : 'aside'" id="list-filters" ref="filterPanel" class="filters" :aria-label="tr('篩選條件')" @click.self="closeFilters">
        <div class="filter-head">
          <strong>{{ tr('篩選條件') }}</strong>
          <router-link v-if="chips.length" :to="reset" class="clear">{{ tr('清除篩選') }}</router-link>
          <button v-if="narrow" type="button" :aria-label="tr('關閉')" @click="closeFilters">×</button>
        </div>
        <fieldset class="extra-filters">
          <label><input type="checkbox" :checked="str('models')==='1'" @change="setQuery({models:str('models')==='1'?undefined:'1'})"> {{ tr('3D 互動') }}</label>
          <label v-if="!stockOnly"><input type="checkbox" :checked="str('buyable')==='1'" @change="setQuery({buyable:str('buyable')==='1'?undefined:'1'})"> {{ tr('只看可購買商品') }}</label>
          <TimingFilters v-if="!stockOnly" :month="month" :due="due" @change="(k,val)=>setQuery({[k]:val || undefined})" />
        </fieldset>
        <fieldset v-if="!scope && facets?.categories.length && (stockOnly || q || list('categoryId').length || facets.categories.some(c => !department(c.label)))">
          <legend>{{ tr("分類") }}</legend>
          <div class="pills"><button v-for="c in facets.categories" :key="c.value" type="button" :aria-pressed="list('categoryId').includes(c.value)" :class="{ on: list('categoryId').includes(c.value) }" @click="toggleMulti('categoryId', c.value)">{{ categoryName(c.label) }}<TranslationNotice :content="c" :fields="{name: c.label}" /> <small v-if="!extra">{{ c.count }}</small></button></div>
        </fieldset>
        <fieldset v-if="facets?.works.length">
          <legend>{{ tr("作品／系列") }}</legend>
          <div class="pills"><button v-for="w in facets.works" :key="w.value" type="button" :aria-pressed="list('workId').includes(w.value)" :class="{ on: list('workId').includes(w.value) }" @click="toggleMulti('workId', w.value)">{{ w.label }}<TranslationNotice :content="w" :fields="{name: w.label}" /> <small v-if="!extra">{{ w.count }}</small></button></div>
        </fieldset>
        <fieldset v-if="facets?.brands.length">
          <legend>{{ tr("品牌") }}</legend>
          <div class="pills"><button v-for="b in facets.brands" :key="b.value" type="button" :aria-pressed="list('brandId').includes(b.value)" :class="{ on: list('brandId').includes(b.value) }" @click="toggleMulti('brandId', b.value)">{{ b.label }}<TranslationNotice :content="b" :fields="{name: b.label}" /> <small v-if="!extra">{{ b.count }}</small></button></div>
        </fieldset>
        <fieldset v-if="facets?.scales.length">
          <legend>{{ tr("比例") }}</legend>
          <div class="pills"><button v-for="x in facets.scales" :key="x.value" type="button" :aria-pressed="list('scale').includes(x.value)" :class="{ on: list('scale').includes(x.value) }" @click="toggleMulti('scale', x.value)">{{ tr(scaleLabel(x.value)) }} <small v-if="!extra">{{ x.count }}</small></button></div>
        </fieldset>
        <fieldset v-if="facets?.materials.length">
          <legend>{{ tr("材質") }}</legend>
          <div class="pills"><button v-for="x in facets.materials" :key="x.value" type="button" :aria-pressed="list('material').includes(x.value)" :class="{ on: list('material').includes(x.value) }" @click="toggleMulti('material', x.value)">{{ tr(MATERIAL_LABELS[x.value] || x.value) }} <small v-if="!extra">{{ x.count }}</small></button></div>
        </fieldset>
        <fieldset v-if="facets?.productTypes.length">
          <legend>{{ tr("商品類型") }}</legend>
          <div class="pills"><button v-for="x in facets.productTypes" :key="x.value" type="button" :aria-pressed="list('ptype').includes(x.value)" :class="{ on: list('ptype').includes(x.value) }" @click="toggleMulti('ptype', x.value)">{{ tr(TYPE_LABELS[x.value] || x.value) }} <small v-if="!extra">{{ x.count }}</small></button></div>
        </fieldset>
        <fieldset v-if="facets?.editions.length">
          <legend>{{ tr("版本") }}</legend>
          <div class="pills"><button v-for="x in facets.editions" :key="x.value" type="button" :aria-pressed="list('edition').includes(x.value)" :class="{ on: list('edition').includes(x.value) }" @click="toggleMulti('edition', x.value)">{{ tr(EDITION_LABELS[x.value] || x.value) }} <small v-if="!extra">{{ x.count }}</small></button></div>
          <label class="check"><input type="checkbox" :checked="str('limited') === '1'" @change="setQuery({ limited: str('limited') === '1' ? undefined : '1' })"> {{ tr("只看限定商品") }}</label>
        </fieldset>
        <fieldset>
          <legend>{{ tr("價格（NT$）") }}</legend>
          <form class="price-range" @submit.prevent="applyPrice">
            <label for="price-min" class="visually-hidden">{{ tr("最低價") }}</label>
            <input id="price-min" v-model="minInput" type="number" min="0" inputmode="numeric" :placeholder='tr("最低")'>
            <span aria-hidden="true">–</span>
            <label for="price-max" class="visually-hidden">{{ tr("最高價") }}</label>
            <input id="price-max" v-model="maxInput" type="number" min="0" inputmode="numeric" :placeholder='tr("最高")'>
            <button class="shop-button" type="submit">{{ tr("套用") }}</button>
          </form>
        </fieldset>
        <div v-if="narrow" class="filter-foot"><button class="shop-button" type="button" @click="closeFilters">{{ tr('查看結果') }}<template v-if="!loading && !error"> ({{ total }})</template></button></div>
      </component>

      <div class="results" :class="{ ranked }">
        <div v-if="!ranked" class="toolbar">
          <button v-if="narrow" type="button" class="shop-button ghost" aria-haspopup="dialog" aria-controls="list-filters" @click="openFilters">{{ tr('篩選') }}{{ chips.length ? ' (' + chips.length + ')' : '' }}</button>
          <div v-if="!stockOnly && availabilityTabs.length" class="availability" role="group" :aria-label="tr('購買方式')">
            <button type="button" :aria-pressed="!type" @click="setQuery({ type: undefined })">{{ tr('全部') }}</button>
            <button v-for="t in availabilityTabs" :key="t.key" type="button" :aria-pressed="type === t.key" @click="setQuery({ type: t.key })">{{ t.label }} <small v-if="!loading && !extra">{{ t.count }}</small></button>
          </div>
          <label for="list-sort" class="sort-label">{{ tr("排序") }}</label>
          <select id="list-sort" :value="sort" @change="setQuery({ sort: ($event.target as HTMLSelectElement).value === (q ? 'relevance' : 'new') ? undefined : ($event.target as HTMLSelectElement).value })">
            <option v-if="q" value="relevance">{{ tr("相關度") }}</option>
            <option value="new">{{ tr("最新上架") }}</option>
            <option value="stock">{{ tr("有現貨優先") }}</option>
            <option value="price-asc">{{ tr("價格低→高") }}</option>
            <option value="price-desc">{{ tr("價格高→低") }}</option>
            <option value="release-asc">{{ tr("發售日：近→遠") }}</option>
            <option value="release-desc">{{ tr("發售日：遠→近") }}</option>
          </select>
        </div>

        <div v-if="!ranked && chips.length" class="selected">
          <button v-for="c in chips" :key="c.k" type="button" class="chip" :aria-label="tr('移除條件 {label}', { label: c.label })" @click="clearChip(c.k)">{{ c.label }} ×</button>
          <router-link :to="reset" class="clear">{{ tr("清除篩選") }}</router-link>
        </div>
        <LoadingSkeleton v-if="loading" cards :rows="4" />
        <div v-else-if="error" role="alert" class="shop-error">{{ error }} <button class="shop-button" @click="run">{{ tr("重新載入") }}</button></div>
        <EmptyState v-else-if="!products.length && !chips.length" role="status" icon="search">{{ tr("目前沒有上架商品，歡迎稍後再來看看。") }}</EmptyState>
        <EmptyState v-else-if="!products.length" role="status" icon="search">{{ tr("沒有符合條件的商品。") }}<template #actions><router-link class="shop-button" :to="reset">{{ tr("清除條件 →") }}</router-link></template></EmptyState>
        <div v-else class="shop-grid" :aria-busy="loading"><ProductCard v-for="p in products" :key="p.id" :product="p" /></div>

        <nav v-if="!loading && !error && pageCount > 1" class="pager" :aria-label='tr("商品分頁")'>
          <router-link v-if="page > 1" :to="{ query: { ...route.query, page: page - 1 === 1 ? undefined : String(page - 1) } }" :aria-label='tr("上一頁")' rel="prev">‹</router-link>
          <template v-for="(n, i) in pages" :key="n">
            <span v-if="i > 0 && n - pages[i - 1] > 1" class="gap" aria-hidden="true">…</span>
            <router-link :to="{ query: { ...route.query, page: n === 1 ? undefined : String(n) } }" :aria-current="n === page ? 'page' : undefined" :class="{ on: n === page }">{{ n }}</router-link>
          </template>
          <router-link v-if="page < pageCount" :to="{ query: { ...route.query, page: String(page + 1) } }" :aria-label='tr("下一頁")' rel="next">›</router-link>
        </nav>
      </div>
    </div>
  </section>
</template>

<style scoped>
.smart-results { display:flex; flex-wrap:wrap; gap:6px 12px; align-items:center; background:var(--blue-soft); color:var(--blue-ink); border-radius:12px; padding:12px 16px; margin:0 0 16px; font-size:14px; }
.smart-results a { margin-left:auto; font-weight:700; }
.list-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px 12px; margin-bottom: 16px; }
.list-head h1 { margin: 0; overflow-wrap: anywhere; }
.series-label { display:none }
.series-show + .list-head .series-label { display:block; font-size:20px }
.series-show + .list-head h1 { position:absolute; clip-path:inset(50%); width:1px; height:1px; overflow:hidden }
.total { color: #4b5060; font-size: 14px; }
.departments, .availability, .selected { display:flex; align-items:center; flex-wrap:wrap; gap:8px; }
.departments { margin-bottom:22px; }
.departments a, .availability button { display:inline-flex; align-items:center; gap:6px; background:white; border-radius:999px; border:1px solid var(--line); color:var(--navy); font-weight:700; padding:9px 16px; cursor:pointer; }
.departments .active, .availability button[aria-pressed=true] { background:var(--navy); color:white; border-color:var(--navy); }
.departments a:hover,.availability button:hover { border-color:var(--navy); }
.availability button { font-size:14px; padding:8px 12px; }
.availability small { opacity:.86; }
.filter-head { display:flex; align-items:center; justify-content:space-between; gap:8px; }
.filter-head button { background:none; border:0; font-size:24px; width:44px; height:44px; }
.selected { margin-top:-4px; }
.clear { padding:6px; }
.results:not(.ranked) .shop-grid { grid-template-columns:repeat(4,minmax(0,1fr)); }
@container catalog-results (min-width:1080px) {
  .results:not(.ranked) .shop-grid { grid-template-columns:repeat(5,minmax(0,1fr)); }
}
@media(min-width:861px) and (max-width:1150px){.results:not(.ranked) .shop-grid{grid-template-columns:repeat(3,minmax(0,1fr));}}
.layout { display: flex; gap: 24px; align-items: flex-start; }
.filters { flex: 0 0 264px; min-width:0; max-width: 100%; background: #fff; border-radius: 14px; padding: 20px; display: flex; flex-direction: column; gap: 20px; }
fieldset { border: 0; margin: 0; padding: 0 0 16px; border-bottom:1px solid var(--line); min-width: 0; }
legend { font-weight: 900; font-size: 15px; margin-bottom: 8px; float: none; width: auto; }
.shop-shell .check { display: flex; gap: 10px; align-items: center; margin: 0; padding: 6px 0; font-size: 14px; cursor: pointer; }
.check span { margin-left: auto; color: #6b7080; }
.pills { display: flex; flex-wrap: wrap; gap: 6px; }
.pills button { border: 1px solid #d5d8e1; background: #fff; color: #15161a; border-radius: 8px; padding: 7px 10px; font: inherit; font-size: 13px; cursor: pointer; min-height: 38px; overflow-wrap:anywhere; max-width:100%; }
.pills button.on { background: #1b1f3b; border-color: #1b1f3b; color: #fff; }
.price-range { display: flex; gap: 6px; align-items: center; }
.shop-shell .price-range input { min-width: 0; padding: 8px; }
.price-range .shop-button { padding: 8px 12px; flex: none; }
.results { container: catalog-results / inline-size; flex: 999 1 600px; min-width: 0; display: flex; flex-direction: column; gap: 16px; }
.toolbar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.muted { color: #4b5060; font-size: 14px; }
.chip { background: #fff1e8; color: #9a3412; border: 0; font: inherit; font-size: 13px; padding: 6px 10px; border-radius: 8px; cursor: pointer; }
.clear { font-size: 13px; }
.shop-shell .sort-label { margin: 0 0 0 auto; color: #4b5060; font-weight: 400; }
.shop-shell .toolbar select { width: auto; min-height: 40px; padding: 8px 12px; }
.note { margin: 0; }
.pager { display: flex; justify-content: center; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.pager a { min-width: 44px; height: 44px; border-radius: 10px; background: #fff; color: #15161a; display: inline-flex; align-items: center; justify-content: center; text-decoration: none; }
.pager a.on { background: #1b1f3b; color: #fff; font-weight: 700; }
.pager .gap { align-self: center; color: #6b7080; }
.pills small { color: inherit; opacity: .7; margin-left: 2px; }
.toolbar select { max-width:100%; }
@media(max-width:860px) {
  .layout { display:block; }
  .filters:not([open]) { display:none; }
  :global(body:has(#list-filters[open])) { overflow:hidden; }
  .filters[open] { position:fixed; inset:auto 0 0; margin:0 auto; padding:0 18px; width:min(100%,560px); max-height:82dvh; border:none; border-radius:20px 20px 0 0; color:var(--ink); overscroll-behavior:contain; }
  .filters::backdrop { background:#14182e77; }
  .filter-head,.filter-foot { position:sticky; background:white; z-index:1; padding:10px 0; }
  .filter-head { top:0; border-bottom:1px solid var(--line); }
  .filter-foot { bottom:0; padding-bottom:max(12px,env(safe-area-inset-bottom)); }
  .filter-foot button { width:100%; }
  .filters fieldset { flex:none; }
  .results:not(.ranked) .shop-grid { grid-template-columns:repeat(3,minmax(0,1fr)); }
  .availability { order:3; width:100%; }
  .toolbar .shop-button { padding:8px 14px; }
}
@media(max-width:620px){
  .results:not(.ranked) .shop-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }
  .departments { margin-bottom:14px; gap:4px; }
  .departments a,.availability button { font-size:13px; padding:8px 11px; min-height:38px; }
  .departments a { flex:auto; justify-content:center; padding:8px 4px; min-height:42px; }
  .toolbar select { max-width:58%; margin-left:auto; }
  .sort-label { position:absolute; clip-path:inset(100%); }
  .availability { gap:4px; }
}
@media(max-width:367px){
  .departments a { padding-inline:12px; }
}
.extra-filters { display:grid; gap:12px }
.extra-filters label { display:flex; align-items:center; gap:6px; font-size:14px; cursor:pointer }
</style>
