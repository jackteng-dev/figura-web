<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { tr, locale } from '@/i18n'
import { departments } from '@/utils/shopCategories'
import { directory, loadDirectory } from './catalogDirectory'

const route = useRoute()
const panel = ref<'all' | 'brands' | 'works'>()
const root = ref<HTMLElement>()
const failed = ref(false)
const groups = ['brands', 'works'] as const
const headings = { brands: '品牌專區', works: '作品系列' }
const current = computed(() => route.path === '/shop/products/in-stock' ? 'stock'
  : !route.meta.catalog ? '' : route.params.department || route.query.q ? 'all'
  : route.query.brandId ? 'brands' : route.query.workId ? 'works' : 'all')
function close(focus = false) {
  if (focus) {
    const trigger = root.value?.querySelector<HTMLButtonElement>('.shop-cats-row [aria-expanded=true]')
    const drop = root.value?.querySelector<HTMLButtonElement>('.drop')
    if (trigger?.offsetWidth) trigger.focus()
    else drop?.focus()
  }
  hovering = false
  panel.value = undefined
}
function open(next: typeof panel.value) {
  if (next !== 'all') hovering = false
  panel.value = next
  if (!next) return
  failed.value = false
  loadDirectory().catch(() => { failed.value = true })
}
function outside(e: Event) { if (!root.value?.contains(e.target as Node)) close() }
let hovering = false
function hover(e: PointerEvent) {
  if (e.pointerType === 'mouse' && panel.value !== 'all') { hovering = true; open('all') }
}
function leave(e: PointerEvent) {
  if (e.pointerType === 'mouse' && hovering) close()
}
function toggleAll() {
  open(panel.value === 'all' && !hovering ? undefined : 'all')
  hovering = false
}
watch([() => route.fullPath, locale], () => close())
onMounted(() => {
  document.addEventListener('pointerdown', outside)
  document.addEventListener('focusin', outside)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', outside)
  document.removeEventListener('focusin', outside)
})
</script>

<template>
  <nav ref="root" class="shop-cats" :aria-label="tr('商品分類')" @keydown.esc.stop="close(true)"
    @pointerleave="leave">
    <div class="shop-cats-row">
      <div class="browse" @pointerenter="hover">
        <router-link to="/shop/products" :class="{ on: current === 'all' }" @click="close()">{{ tr('所有商品') }}</router-link>
        <button type="button" class="drop" :aria-label="tr('商品分類')" :aria-expanded="panel === 'all'" aria-controls="catalog-nav-panel"
          @click="toggleAll"><span aria-hidden="true">⌄</span></button>
      </div>
      <router-link to="/shop/products/in-stock" :class="{ on: current === 'stock' }" @pointerenter="close()">{{ tr('現貨商品') }}</router-link>
      <router-link to="/shop/preorders" :class="{ on: route.path.startsWith('/shop/preorders') }" @pointerenter="close()">{{ tr('預購情報') }}</router-link>
      <router-link to="/shop/calendar" :class="{ on: route.path === '/shop/calendar' }" @pointerenter="close()">{{ tr('發售行事曆') }}</router-link>
      <button v-for="group in groups" :key="group" type="button" :class="{ on: current === group }" :aria-expanded="panel === group"
        aria-controls="catalog-nav-panel" @click="open(panel === group ? undefined : group)">{{ tr(headings[group]) }} <span aria-hidden="true">⌄</span></button>
      <router-link to="/shop/promotions" :class="{ on: route.path === '/shop/promotions' }" @pointerenter="close()">{{ tr('優惠活動') }}</router-link>
    </div>
    <div v-if="panel" id="catalog-nav-panel" class="directory" @click="e => { if ((e.target as HTMLElement).closest('a')) close() }">
      <div class="shortcuts">
        <button v-for="group in groups" :key="group" type="button" :aria-pressed="panel === group" @click="open(panel === group ? 'all' : group)">{{ tr(headings[group]) }}</button>
        <router-link to="/shop/promotions">{{ tr('優惠活動') }}</router-link>
      </div>
      <template v-if="panel === 'all'">
        <section>
          <h2>{{ tr('商品分類') }}</h2>
          <router-link v-for="d in departments" :key="d.slug" :class="{ selected: route.params.department === d.slug }" :to="'/shop/category/' + d.slug">{{ tr(d.name) }}</router-link>
        </section>
        <section>
          <h2>{{ tr('購買方式') }}</h2>
          <router-link to="/shop/products">{{ tr('最新上架') }}</router-link>
          <router-link to="/shop/products/in-stock">{{ tr('現貨商品') }}</router-link>
          <router-link to="/shop/preorders">{{ tr('預購情報') }}</router-link>
          <router-link to="/shop/preorders?tab=ending">{{ tr('即將截止') }}</router-link>
        </section>
      </template>
      <section :class="{ expanded: panel !== 'all' }">
        <h2>{{ tr(panel === 'all' ? '熱門作品' : headings[panel]) }}</h2>
        <button v-if="failed" type="button" @click="open(panel)">{{ tr('重新載入') }}</button>
        <div v-else-if="!directory" aria-busy="true" class="placeholder-lines"></div>
        <template v-else>
          <router-link v-for="item in panel === 'brands' ? directory.brands : panel === 'works' ? directory.works : directory.works.slice(0, 4)"
            :key="item.value" :to="{ path: '/shop/products', query: panel === 'brands' ? { brandId: item.value } : { workId: item.value } }">{{ item.label }}</router-link>
        </template>
      </section>
    </div>
  </nav>
</template>

<style scoped>
.shop-cats { position: relative; }
.shortcuts { display:none; }
.browse { display:flex; }
.shop-cats .browse a { padding-right:4px; }
.shop-cats-row button { color:white; background:none; font:inherit; white-space:nowrap; padding:0 14px; cursor:pointer; border:none; }
.shop-cats-row button.drop { padding:0 12px 5px 6px; font-size:18px; }
.shop-cats-row button:is(.on,:hover,[aria-expanded=true]) { color:var(--yellow); }
.shop-cats-row button.on { box-shadow:inset 0 -3px var(--yellow); }
.directory { position:absolute; top:100%; left:var(--shop-inset); width:min(840px, 100% - 2 * var(--shop-gutter)); max-height:55dvh; overflow:auto;
  background:white; padding:24px; display:flex; gap:16px; border-radius:0 0 16px 16px; box-shadow:0 12px 32px #141c3f29; }
section { flex:1; min-width:0; }
h2 { font-size:14px; font-weight:700; color:var(--muted); padding:0 10px 10px; margin:0 0 6px; border-bottom:1px solid var(--line); grid-column:1/-1; }
.shop-cats .directory a { display:block; padding:10px; border-radius:8px; color:var(--navy); white-space:normal; overflow-wrap:anywhere; }
.shop-cats .directory a:is(:hover,:focus,.selected) { background:var(--bg); color:var(--orange-ink); }
.expanded { display:grid; grid-template-columns:repeat(auto-fill,minmax(150px,1fr)); }
.placeholder-lines { height:100px; background:repeating-linear-gradient(white 0 12px,var(--bg) 12px 32px); }
@media(max-width:768px){
  .directory { padding:16px; flex-wrap:wrap; gap:10px; }
  .directory section { flex:1 1 44%; }
  .directory section:last-child { flex-basis:100%; display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); }
  .shop-cats .directory a { font-size:14px; }
  .shop-cats-row { align-items:stretch; justify-content:space-between; }
  .shop-cats-row > button { display:none; }
  .shop-cats .shop-cats-row a { padding:10px 2px; font-size:14px; display:grid; place-items:center; white-space:normal; text-align:center; line-height:1.3; min-height:44px; flex-shrink:1; }
  .shop-cats .shop-cats-row > a:last-child { display:none; }
  .shop-cats-row button.drop { min-width:32px; padding-inline:4px; }
  .shop-cats .browse a { padding-right:0; }
  .shortcuts { display:flex; flex:1 0 100%; gap:6px; }
  .shortcuts button,.shop-cats .shortcuts a { flex:1; min-width:0; font:inherit; font-size:14px; padding:8px 4px; color:var(--navy); background:var(--bg); border:none; border-radius:8px; text-align:center; }
  .shortcuts button[aria-pressed=true] { background:var(--navy); color:white; }
}
</style>
