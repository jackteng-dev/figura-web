<script setup lang="ts">
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'
import ReferencePrice from '@/components/ReferencePrice.vue'
import TranslationNotice from '@/components/TranslationNotice.vue'
import { computed, ref } from 'vue'
import { featuredPieces } from './featuredPieces'
import { arrivalLabel } from '@/utils/shopTiming'
import ProductPreview from './ProductPreview.vue'
import FavoriteButton from './FavoriteButton.vue'
import { deadlineText } from '@/utils/preorderStore'
import { collectible, focusOrigin } from '@/utils/collectibleDisplay'
import ProductCover from './ProductCover.vue'
import type { PublicProduct } from '@/api/catalog'
import { buyState, minPrice, shortDate, productPrice } from './useCatalog'
// compact：商品頁「相關商品」使用，不顯示狀態文字，避免與主商品的款式庫存文字重複。
const props = defineProps<{ product: PublicProduct; compact?: boolean; interactive?: boolean }>()
// 預購商品看配額與截單日，不顯示現貨庫存；只有現貨才顯示「有庫存／暫無庫存」。
const preview = ref(false)
const design = computed(() => props.compact ? undefined : collectible(props.product))
const state = computed(() => buyState(props.product))
const hasModel = computed(() => featuredPieces([props.product]).length > 0)
const arrival = computed(() => {
  const s = state.value
  return s.kind === 'pre' || s.kind === 'stock-pre' ? arrivalLabel(props.product.preorder ?? s.batch) : ''
})
const countdown = computed(() => {
  const s = state.value
  return s.kind === 'pre' ? deadlineText(s.batch.deadlineAt, Date.now()) : ''
})
const badge = computed(() => {
  switch (state.value.kind) {
    case 'stock': case 'stock-pre': return { text: tr('現貨'), cls: 'stock' }
    case 'pre': return { text: tr('預購'), cls: 'pre' }
    case 'pre-full': return { text: tr('額滿'), cls: 'out' }
    default: return { text: tr('售完'), cls: 'out' }
  }
})
const price = computed(() => productPrice(props.product, state.value))
function tilt(e:PointerEvent) {
  if(!props.interactive || e.pointerType!=='mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const art = e.currentTarget as HTMLElement
  const box = art.getBoundingClientRect()
  const x=(e.clientX-box.left)/box.width, y=(e.clientY-box.top)/box.height
  art.style.setProperty('--tilt', 'perspective(700px) rotateX('+(0.5-y)*10+'deg) rotateY('+(x-0.5)*10+'deg)')
  art.style.setProperty('--shine', (x*100)+'% '+(y*100)+'%')
}
function clearTilt(e:PointerEvent) {
  const art = e.currentTarget as HTMLElement
  art.style.removeProperty('--tilt')
  art.style.removeProperty('--shine')
}
</script>
<template>
  <article class="product-tile">
  <router-link :to="'/shop/products/' + product.id" class="product-card">
    <div class="art" :class="{ designed: design, interactive }" @pointermove="tilt" @pointerleave="clearTilt" @pointercancel="clearTilt" :style="design && { '--focus': focusOrigin(design) }">
      <ProductCover :image="product.image" :category="product.category" />
      <span v-if="badge.cls === 'out'" class="dim"></span>
      <span v-if="hasModel" class="model-tag">{{ tr("3D 互動") }}</span>
      <span class="badge" :class="badge.cls">{{ tr(badge.text) }}</span>
    </div>
    <span class="meta">{{ product.brand }}<template v-if="product.work">{{ tr('・{work}', { work: toDisplayString(product.work) }) }}</template></span>
    <span class="title">{{ product.title }}</span>
    <span v-if="design" class="measure">{{ tr('約 {cm} cm', { cm: design.cm }) }}</span>
    <strong class="price">{{ price }}</strong>
    <ReferencePrice :twd="state.kind === 'pre' || state.kind === 'pre-full' ? state.batch.priceTwd : minPrice(product)" />
    <TranslationNotice :content="product" :fields="{title: product.title, brand: product.brand, work: product.work}" />
    <span v-if="!compact && arrival" class="measure">{{ tr('預計到貨') }} {{ arrival }}</span>
    <span v-if="!compact" class="state">
      <template v-if="state.kind === 'pre'"><span class="pre">{{ countdown || tr("預購中") }}</span>{{ tr('・{deadlineAt} 截單', { deadlineAt: toDisplayString(shortDate(state.batch.deadlineAt)) }) }}</template>
      <template v-else-if="state.kind === 'pre-full'"><span class="none">{{ tr("預購額滿") }}</span></template>
      <template v-else-if="state.kind === 'stock-pre'"><span class="ok">{{ tr("有庫存") }}</span>{{ tr('・另有預購 {deadline} 截單', { deadline: shortDate(state.batch.deadlineAt) }) }}</template>
      <span v-else :class="state.kind === 'stock' ? 'ok' : 'none'">{{ state.kind === 'stock' ? tr('有庫存') : tr('暫無庫存') }}</span>
    </span>
  </router-link>
  <FavoriteButton v-if="!compact" class="heart" icon :product-id="product.id" :title="product.title" />
  <button v-if="!compact" type="button" class="peek" aria-haspopup="dialog"
    :aria-label="tr('快速預覽 {title}', { title:product.title })" :title="tr('快速預覽')" @click="preview = true">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3.2"/></svg>
  </button>
  <ProductPreview v-if="preview" :key="product.id" :product="product" :price="price" :state="state" @close="preview = false" />
  </article>
</template>
<style scoped>
.product-tile { position:relative; min-width:0; container-type:inline-size; }
.peek { position:absolute; right:16px; top:calc(100cqi - 56px); width:40px; height:40px; padding:0; display:grid; place-items:center; background:#fffffff2; color:var(--navy); border:0; border-radius:50%; box-shadow:0 2px 10px #14234426; cursor:pointer; }
.peek svg { width:21px; fill:none; stroke:currentColor; stroke-width:1.8; }
.peek:hover,.peek:focus-visible { color:white; background:var(--navy); }
.peek:focus-visible { outline:3px solid #efb83f; outline-offset:2px; }
@media(hover:hover) and (pointer:fine) {
  .product-tile:not(:hover,:focus-within) .peek { opacity:0; pointer-events:none; }
}
@media(prefers-reduced-motion:no-preference) { .peek { transition:opacity .16s; } }
@media(max-width:600px) { .peek { right:12px; top:calc(100cqi - 52px); } }
.heart { position:absolute; right:16px; top:16px; }
.dim { position:absolute; inset:0; background:#f5f6fa88; border-radius:10px; }
.product-card { height:100%; display: flex; flex-direction: column; gap: 6px; background: #fff; border-radius: 14px; padding: 12px; color: #15161a !important; min-width: 0; transition: box-shadow .15s, transform .15s; }
.product-card:hover { box-shadow: 0 6px 20px rgba(27, 31, 59, .10); transform: translateY(-2px); }
.product-card:focus-visible { outline: 3px solid #1d4ed8; outline-offset: 3px; }
.art { position: relative; margin-bottom: 4px; }
.model-tag { position:absolute; bottom:8px; left:8px; background:#141934e8; color:#ffe299; font-size:12px; font-weight:700; padding:5px 8px; border-radius:8px }
.badge { position: absolute; top: 8px; left: 8px; font-size: 12px; font-weight: 900; padding: 4px 9px; border-radius: 6px; color: #fff; }
.badge.pre { background: #c2410c; } .badge.stock { background: #1d4ed8; } .badge.out { background: #4b5060; }
.meta { font-size: 12px; color: #6b7080; overflow-wrap: anywhere; }
.title { font-size: 16px; line-height: 1.5; font-weight: 700; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; min-height: 24px; }
.measure { font-size:12px; color:var(--muted); }
@media (hover:hover) and (prefers-reduced-motion:no-preference) {
  .interactive { transition:transform .15s ease-out; transform:var(--tilt,none); }
  .interactive:hover::after { content:''; pointer-events:none; position:absolute; inset:0; border-radius:12px; background:radial-gradient(circle at var(--shine,50% 50%),#ffffff42,transparent 52%); }
  .designed :deep(img) { transform-origin:var(--focus); transition:transform .26s ease; }
  .product-card:is(:hover,:focus-visible) .designed :deep(img) { transform:scale(1.16); }
  .product-card:is(:hover,:focus-visible) .interactive.designed :deep(img) { transform:scale(1.09); }
}
.price { margin-top:auto; font-size: 18px; font-weight: 900; color: #c2410c; }
.state { font-size: 12px; color: #4b5060; }
.state .ok { color: #1e3a8a; } .state .none { color: #6b7080; } .state .pre { color: #9a3412; font-weight: 700; }
@media(max-width:600px){
  .product-card { padding:8px; }
  .heart { right:12px; top:12px; }
  .title { font-size:15px; }
}
@media(prefers-reduced-motion:reduce){.product-card:hover{transform:none;transition:none}}
</style>
