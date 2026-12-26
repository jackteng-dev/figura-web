<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { tr } from '@/i18n'
import type { PublicProduct } from '@/api/catalog'
import { publicGallery, type GalleryImage } from '@/api/gallery'
import { categoryName } from '@/utils/shopCategories'
import { collectible, conceptMaterial } from '@/utils/collectibleDisplay'
import { openingDate } from '@/utils/preorderStore'
import type { BuyState } from './useCatalog'
import ProductCover from './ProductCover.vue'
import ProductMedia from './ProductMedia.vue'
import FavoriteButton from './FavoriteButton.vue'

const props = defineProps<{ product: PublicProduct; price: string; state: BuyState }>()
const emit = defineEmits<{ close: [] }>()
const route = useRoute()
const dialog = ref<HTMLDialogElement>()
const images = ref<GalleryImage[]>([])
const index = ref(0)
const current = computed(() => images.value[index.value] ?? props.product.image)
const design = computed(() => collectible(props.product))
const target = computed(() => '/shop/products/' + props.product.id +
  (props.state.kind === 'pre' ? '#batch-' + props.state.batch.id : ''))
const deadline = computed(() => {
  if (props.state.kind !== 'pre' && props.state.kind !== 'stock-pre') return ''
  return openingDate(props.state.batch.deadlineAt)
})
function step(n: number) {
  if (images.value.length > 1) index.value = (index.value + n + images.value.length) % images.value.length
}
let start: { x:number; y:number } | undefined
function touchStart(e: TouchEvent) {
  const touch = e.touches[0]
  start = touch && e.touches.length === 1 ? { x:touch.clientX, y:touch.clientY } : undefined
}
function touchEnd(e: TouchEvent) {
  const end = e.changedTouches[0]
  if (!start || !end) return
  const x = end.clientX - start.x
  if (Math.abs(x) > 48 && Math.abs(x) > Math.abs(end.clientY - start.y) * 1.5) step(x < 0 ? 1 : -1)
  start = undefined
}
function dismiss() { dialog.value?.close() }
watch(() => route.fullPath, dismiss)
onMounted(async () => {
  dialog.value?.showModal()
  try {
    const gallery = await publicGallery(props.product.id)
    images.value = gallery
    index.value = Math.max(0, gallery.findIndex(i => i.primary))
  } catch { /* The card's primary photo stays available. */ }
})
onBeforeUnmount(dismiss)
</script>

<template>
  <dialog ref="dialog" class="preview" aria-labelledby="preview-title" @close="emit('close')" @click.self="dismiss">
    <button class="dismiss" type="button" autofocus :aria-label="tr('關閉')" @click="dismiss">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>
    </button>
    <div class="sheet">
      <div class="visual">
        <ProductMedia :product="product">
          <div class="photos" @touchstart.passive="touchStart" @touchend.passive="touchEnd" @keydown.left.prevent="step(-1)" @keydown.right.prevent="step(1)">
            <ProductCover :image="current" :category="product.category" eager sizes="(max-width: 660px) 84vw, 450px" />
            <template v-if="images.length > 1">
              <button type="button" class="previous" :aria-label="tr('上一張')" @click="step(-1)">‹</button>
              <button type="button" class="next" :aria-label="tr('下一張')" @click="step(1)">›</button>
              <span class="index" aria-live="polite">{{ index + 1 }} / {{ images.length }}</span>
            </template>
          </div>
        </ProductMedia>
      </div>
      <section class="summary">
        <div class="sub">{{ product.brand }}<template v-if="product.work"> · {{ product.work }}</template></div>
        <h2 id="preview-title">{{ product.title }}</h2>
        <div class="pricing"><strong>{{ price }}</strong>
          <span v-if="state.kind === 'pre'" class="pre">{{ tr('預購中') }}</span>
          <span v-else-if="state.kind === 'out'">{{ tr('暫無庫存') }}</span>
          <span v-else-if="state.kind === 'pre-full'">{{ tr('預購額滿') }}</span>
          <span v-else class="stock">{{ tr('現貨') }}</span>
        </div>
        <dl>
          <div><dt>{{ tr('分類') }}</dt><dd>{{ categoryName(product.category) }}</dd></div>
          <div v-if="design"><dt>{{ tr('商品規格') }}</dt><dd>{{ tr('約 {cm} 公分', { cm: design.cm }) }} · {{ conceptMaterial(design) }}</dd></div>
          <div v-if="deadline"><dt>{{ tr('預購截止（台北）') }}</dt><dd>{{ deadline }}</dd></div>
        </dl>
        <div v-if="product.contentOrigin === 'AI_CONCEPT'" class="note">{{ tr('圖片與規格為 AI 生成的概念設計，僅供展示。') }}</div>
        <FavoriteButton :product-id="product.id" :title="product.title" />
        <router-link class="shop-button primary" :to="target">
          {{ state.kind === 'pre' ? tr('查看預購批次') : tr('查看商品') }} <span aria-hidden="true">→</span>
        </router-link>
      </section>
    </div>
  </dialog>
</template>

<style scoped>
:global(html:has(dialog.preview[open])) { overflow:hidden; }
.preview { width:min(910px,calc(100vw - 32px)); max-width:none; max-height:calc(100dvh - 36px); margin:auto; border:0; border-radius:22px; padding:0; color:var(--ink); background:white; box-shadow:0 20px 90px #10142e50; overscroll-behavior:contain; }
.preview::backdrop { background:#0a1029a6; backdrop-filter:blur(4px); }
.sheet { max-height:inherit; box-sizing:border-box; overflow:auto; overscroll-behavior:contain; display:grid; grid-template-columns:minmax(0,1.12fr) minmax(0,1fr); padding:22px; gap:34px; align-items:center; }
.dismiss,.photos button { position:absolute; display:grid; place-items:center; width:40px; height:40px; padding:0; border-radius:50%; cursor:pointer; background:#fffffff2; color:var(--navy); border:1px solid #14234412; box-shadow:0 3px 12px #131c3824; }
.dismiss { z-index:2; right:14px; top:14px; }
.dismiss svg { width:21px; fill:none; stroke:currentColor; stroke-width:2; }
.photos { position:relative; touch-action:pan-y pinch-zoom; }
.photos button { top:50%; transform:translateY(-50%); font:28px/1 Arial,sans-serif; }
.previous { left:10px; }
.next { right:10px; }
.index { position:absolute; bottom:12px; left:50%; transform:translateX(-50%); font-size:12px; color:white; border-radius:24px; padding:4px 12px; background:#0b1234bf; }
.summary { padding:34px 10px 8px 0; overflow-wrap:anywhere; display:grid; gap:16px; }
.summary h2 { font-size:clamp(24px,3vw,32px); margin:0; line-height:1.25; }
.sub,.note,dt { color:var(--muted); font-size:14px; }
.note { font-size:12px; }
.pricing { display:flex; flex-wrap:wrap; align-items:center; gap:14px; }
.pricing strong { color:#bc400d; font-size:24px; }
.pricing span { font-size:13px; font-weight:700; background:#edf0f6; color:var(--muted); border-radius:30px; padding:4px 10px; }
.pricing .pre { background:#fff0e4; color:#a33c0c; }
.pricing .stock { background:#e2f6ef; color:#145840; }
dl { margin:0; display:grid; gap:10px; border-block:1px solid #e4e7ee; padding-block:15px; }
dl div { display:flex; justify-content:space-between; flex-wrap:wrap; gap:5px 12px; font-size:14px; }
dd { margin:0; font-weight:600; }
.summary a { gap:12px; }
.preview button:focus-visible,.summary a:focus-visible { outline:3px solid #e3a32e; outline-offset:1px; }
@media (max-width:720px) {
  .preview { width:min(480px,calc(100vw - 20px)); max-height:calc(100dvh - 20px); border-radius:18px; }
  .sheet { display:block; padding:14px; }
  .dismiss { top:8px; right:8px; }
  .visual :deep(.media-switch) { margin-right:42px; }
  .visual :deep(.media-switch button) { font-size:13px; gap:4px; padding-inline:3px; }
  .visual :deep(.media-switch svg) { flex-shrink:0; width:16px; }
  .photos { max-width:min(100%,38dvh); margin:auto; }
  .summary { gap:10px; padding:16px 4px 4px; }
  dl { gap:6px; padding-block:10px; }
}
@media (prefers-reduced-motion:no-preference) {
  .preview[open] { animation:appear .18s ease-out; }
  @keyframes appear { from { opacity:0; transform:translateY(10px); } }
}
</style>
