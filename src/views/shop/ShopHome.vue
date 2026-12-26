<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import CollectionHero from './CollectionHero.vue'
import { featuredPieces, countdown } from './featuredPieces'
import { categoryLink, categoryName } from '@/utils/shopCategories'
import { tr } from '@/i18n'
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import ProductCard from './ProductCard.vue'
import ProductCover from './ProductCover.vue'
import HeroCarousel from './HeroCarousel.vue'
import HomeSections from './HomeSections.vue'
import ThemeShelf from './ThemeShelf.vue'
import { currentOffer } from './homePicks'
import { catalogPromotions, type PublicPromotion } from '@/api/promotions'
import { money } from '@/api/catalog'
import { useCatalog, inStock, minPrice, shortDate, batchLink, type HeroSlide } from './useCatalog'
const { products, openBatches, batchesByProduct, works, categories, loading, error, truncated, load } =
  useCatalog()
const tab = ref<'all' | 'pre' | 'stock'>('all')

const productById = computed(() => new Map(products.value.map((p) => [p.id, p])))
const hasGeneratedProducts = computed(() =>
  products.value.some((product) => product.contentOrigin === 'AI_CONCEPT' || product.description.startsWith('AI 生成概念圖｜展示商品')),
)
const isGeneratedCatalog = computed(
  () =>
    !loading.value &&
    !error.value &&
    !truncated.value &&
    products.value.length > 0 &&
    products.value.every((product) => product.contentOrigin === 'AI_CONCEPT' || product.description.startsWith('AI 生成概念圖｜展示商品')),
)

// 主視覺輪播：最多 4 個預購批次（依截單日，每個商品一張、優先有圖）與 2 件現貨商品交錯，共 6 張。
const slides = computed<HeroSlide[]>(() => {
  const seen = new Set<string>()
  const pre: HeroSlide[] = []
  const batches = [...openBatches.value].sort(
    (a, b) =>
      Number(!productById.value.get(a.productId)?.image) - Number(!productById.value.get(b.productId)?.image) ||
      a.deadlineAt.localeCompare(b.deadlineAt),
  )
  for (const b of batches) {
    if (pre.length >= 4 || seen.has(b.productId)) continue
    seen.add(b.productId)
    const p = productById.value.get(b.productId)
    pre.push({
      key: 'b-' + b.id,
      to: batchLink(b),
      pill: tr('開放預購・{value} 截單', { value: String(shortDate(b.deadlineAt) ?? '') }),
      title: b.productTitle,
      sub: tr('{skuLabel}・剩餘配額 {availableQuota} 件', {
        skuLabel: String(b.skuLabel ?? ''),
        availableQuota: String(b.availableQuota ?? ''),
      }),
      price: money(b.priceTwd),
      cta: tr('立即預購'),
      image: p?.image,
      category: p?.category,
    })
  }
  const stock: HeroSlide[] = products.value
    .filter((p) => inStock(p) && p.image && !seen.has(p.id))
    .slice(0, 2)
    .map((p) => ({
      key: 'p-' + p.id,
      to: '/shop/products/' + p.id,
      pill: tr('現貨供應中'),
      title: p.title,
      sub: p.brand + (p.work ? '・' + p.work : ''),
      price:
        new Set(p.skus.map((s) => s.priceTwd)).size > 1
          ? tr('{price} 起', { price: money(minPrice(p)) })
          : money(minPrice(p)),
      cta: tr('查看商品'),
      image: p.image,
      category: p.category,
    }))
  const out: HeroSlide[] = []
  while (pre.length || stock.length) {
    out.push(...pre.splice(0, 2))
    if (stock.length) out.push(stock.shift()!)
  }
  return out
})
const latest = computed(() => {
  const list = products.value.filter(
    (p) => tab.value === 'all' || (tab.value === 'pre' ? batchesByProduct.value.has(p.id) : inStock(p)),
  )
  return list.slice(0, 10)
})
const pieces = computed(() => featuredPieces(products.value))
const sections = computed(() =>
  categories.value.map((c) => ({
    ...c,
    image: products.value.find((p) => p.category === c.name && p.image)?.image,
  })),
)
const series = computed(() =>
  works.value
    .slice(0, 8)
    .map((w) => ({ ...w, images: products.value.filter((p) => p.work === w.name && p.image).slice(0, 3) })),
)
const now = ref(Date.now())
const minute = computed(() => Math.floor(now.value / 60_000) * 60_000)
const promotions = ref<PublicPromotion[]>([])
const offer = computed(() => currentOffer(promotions.value, now.value))
const closing = computed(() =>
  openBatches.value
    .flatMap((b) => {
      const time = countdown(b.deadlineAt, now.value)
      return time && b.availableQuota > 0 ? [{ b, time }] : []
    })
    .slice(0, 5),
)
let timer: number
onMounted(() => {
  load()
  catalogPromotions().then(rows => { promotions.value = rows }).catch(() => { /* Optional public offers. */ })
  timer = window.setInterval(() => (now.value = Date.now()), 1000)
})
onBeforeUnmount(() => clearInterval(timer))
</script>
<template>
  <div class="home">
    <div v-if="error" class="shop-error" role="alert">
      {{ error }} <button class="shop-button" @click="load(true)">{{ tr('重新載入') }}</button>
    </div>
    <CollectionHero v-if="pieces.length" :pieces="pieces" />
    <template v-else>
      <h1 class="home-title">{{ tr('讓喜歡的角色，走進你的日常') }}</h1>
      <HeroCarousel v-if="slides.length" :slides="slides" />
      <LoadingSkeleton v-else-if="loading" :rows="4" />
      <EmptyState v-else-if="!error">{{ tr('新商品準備中') }}</EmptyState>
    </template>
    <div class="browse">
      <nav v-if="sections.length" class="departments" :aria-label="tr('商品分類')">
        <router-link v-for="c in sections" :key="c.name" :to="categoryLink(c.name)">
          <ProductCover v-if="c.image" :image="c.image" sizes="66px" />
          <strong>{{ categoryName(c.name) }}</strong
          ><span aria-hidden="true">↗</span>
        </router-link>
      </nav>
      <p v-if="hasGeneratedProducts" class="catalog-notice">
        {{
          isGeneratedCatalog
            ? tr('本站商品名稱、系列與圖片皆由 AI 生成。圖片為公仔示意圖，價格與庫存僅供展示。')
            : tr('本站包含 AI 生成的虛構商品，詳見各商品說明。相關圖片為示意圖，價格與庫存僅供展示。')
        }}
      </p>
    </div>
    <router-link v-if="offer" class="campaign" to="/shop/promotions">
      <span class="label">{{ tr('本期優惠') }}</span>
      <strong>{{ offer.name }}</strong>
      <span class="link"><span class="detail">{{ tr('查看活動') }}</span> <span aria-hidden="true">→</span></span>
    </router-link>
    <ThemeShelf :products="products" :minute="minute" />
    <section aria-labelledby="home-latest">
      <div class="shop-section-head">
        <h2 id="home-latest">{{ tr('最新上架') }}</h2>
        <div class="tabs" role="group" :aria-label="tr('商品類型')">
          <button
            v-for="key in ['all', 'pre', 'stock'] as const"
            :key="key"
            :aria-pressed="tab === key"
            @click="tab = key"
          >
            {{ key === 'all' ? tr('全部') : key === 'pre' ? tr('預購') : tr('現貨') }}
          </button>
        </div>
      </div>
      <LoadingSkeleton v-if="loading && !products.length" cards :rows="4" />
      <div v-else-if="latest.length" :key="tab" class="shop-grid">
        <ProductCard v-for="p in latest" :key="p.id" :product="p" interactive />
      </div>
      <EmptyState v-else compact>{{ tr('這個分類目前沒有商品。') }}</EmptyState>
      <div class="more">
        <router-link
          class="shop-button ghost"
          :to="
            tab === 'stock'
              ? '/shop/products/in-stock'
              : { path: '/shop/products', query: tab === 'all' ? {} : { type: tab } }
          "
          >{{ tr('看更多商品') }} →</router-link
        >
      </div>
    </section>
    <div class="two-col">
      <section class="shop-card closing" aria-labelledby="home-closing">
        <div class="shop-section-head">
          <h2 id="home-closing">{{ tr('預購截單倒數') }}</h2>
          <router-link to="/shop/preorders">{{ tr('預購情報') }} →</router-link>
        </div>
        <LoadingSkeleton v-if="loading && !openBatches.length" />
        <div v-else-if="closing.length" class="closing-list">
          <router-link v-for="{ b, time } in closing" :key="b.id" :to="batchLink(b)" class="closing-item">
            <div class="thumb"><ProductCover :image="productById.get(b.productId)?.image" sizes="74px" /></div>
            <div class="closing-copy">
              <strong class="closing-title">{{ b.productTitle }}</strong>
              <span class="closing-meta">{{
                tr('{deadlineAt} 截單・配額剩 {availableQuota} 件・{priceTwd}', {
                  deadlineAt: shortDate(b.deadlineAt) ?? '',
                  availableQuota: b.availableQuota,
                  priceTwd: money(b.priceTwd),
                })
              }}</span>
            </div>
            <span class="days" role="timer"
              ><span v-if="time.days">{{ tr('剩 {deadlineAt} 天', { deadlineAt: time.days }) }}</span>
              {{ time.clock }}</span
            >
          </router-link>
        </div>
        <EmptyState v-else compact>{{ tr('目前沒有開放中的預購批次。') }}</EmptyState>
      </section>
      <HomeSections :products="productById" />
    </div>
    <section aria-labelledby="home-works">
      <div class="shop-section-head">
        <h2 id="home-works">{{ tr('依作品逛') }}</h2>
        <router-link to="/shop/products">{{ tr('所有商品 →') }}</router-link>
      </div>
      <LoadingSkeleton v-if="loading && !series.length" />
      <div v-else-if="series.length" class="works">
        <router-link
          v-for="w in series"
          :key="w.name"
          :to="{ path: '/shop/products', query: { work: w.name } }"
        >
          <div class="fan">
            <ProductCover v-for="p in w.images" :key="p.id" :image="p.image" sizes="140px" />
          </div>
          <div>
            <strong>{{ w.name }}</strong> <small>{{ tr('{stockCount} 款', { stockCount: w.count }) }}</small>
          </div>
        </router-link>
      </div>
      <EmptyState v-else compact>{{ tr('尚未有作品分類。') }}</EmptyState>
    </section>
  </div>
</template>
<style scoped>
.home {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 32px;
}
.home .campaign {
  display:flex; align-items:center; flex-wrap:wrap; gap:10px 18px;
  border-radius:14px; color:#692604; background:#fff2d6; padding:16px 22px;
  border:1px solid #f1d5a5; overflow-wrap:anywhere;
}
.campaign .label { color:white; background:#a43708; padding:5px 12px; border-radius:20px; font-size:13px; font-weight:700; }
.campaign strong { flex:1 1 180px; }
.campaign .link { margin-left:auto; font-size:14px; font-weight:700; }
.campaign:hover .link { text-decoration:underline; }
@media(max-width:640px) {
  .home .campaign { display:grid; grid-template-columns:auto 1fr auto; font-size:14px; padding:12px; gap:10px; }
  .campaign .label { padding:4px 8px; font-size:12px; }
  .campaign .link { font-size:13px; }
  .campaign .link .detail { display:none; }
}
.home-title {
  margin: 0;
  font-size: 26px;
}
.departments,
.works {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}
.departments a,
.works a {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px;
  border-radius: 16px;
  background: white;
  color: var(--navy);
  font-size: 17px;
  overflow-wrap: anywhere;
}
.departments a span {
  margin-left: auto;
  padding-right: 10px;
}
.departments :deep(.cover) {
  flex: none;
  width: 60px;
}
.catalog-notice {
  margin: 12px 0 0;
  color: var(--muted);
  font-size: 13px;
  text-align: center;
}
.home .shop-section-head h2 {
  font-size: clamp(20px, 1.8vw, 29px);
  color: var(--navy);
}
.home .shop-grid {
  grid-template-columns: repeat(5, minmax(0, 1fr));
}
.tabs {
  display: flex;
  background: #e3e6ef;
  border-radius: 24px;
  padding: 4px;
}
.tabs button {
  font: inherit;
  color: var(--navy);
  border: none;
  border-radius: 20px;
  background: none;
  cursor: pointer;
  padding: 8px 21px;
  min-height: 40px;
}
.tabs button[aria-pressed='true'] {
  color: white;
  background: var(--navy);
}
.more {
  text-align: center;
  margin-top: 24px;
}
.home .more a {
  border-radius: 30px;
  padding-inline: 34px;
}
.two-col {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(450px, 100%), 1fr));
  gap: 24px;
}
.two-col > * {
  min-width: 0;
}
.closing-list {
  display: grid;
  gap: 6px;
}
.closing-item {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 8px;
  color: var(--navy);
  border-radius: 14px;
  position: relative;
}
.closing-item:first-child {
  background: #fff7ec;
  isolation: isolate;
  overflow: hidden;
  border: 1px solid #ffd1a3;
}
.closing-item:hover,
.departments a:hover,
.works a:hover {
  background: #fff0db;
}
.thumb {
  width: 72px;
  flex: none;
}
.closing-copy {
  display: grid;
  gap: 4px;
  overflow-wrap: anywhere;
}
.closing-meta {
  font-size: 13px;
  color: var(--muted);
}
.days {
  color: #a33809;
  font-size: 14px;
  white-space: nowrap;
  font-weight: 700;
  margin-left: auto;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.days span,
.works small {
  display: block;
}
.works a {
  background: linear-gradient(135deg, #232648, #454f80);
  color: white;
  flex-direction: column;
  overflow: hidden;
  padding: 24px 4px 16px;
  text-align: center;
  gap: 10px;
}
.works a:nth-child(4n + 2) {
  background: linear-gradient(135deg, #174458, #35717d);
}
.works a:nth-child(4n + 3) {
  background: linear-gradient(135deg, #502939, #834342);
}
.works a:nth-child(4n) {
  background: linear-gradient(135deg, #233e38, #557654);
}
.works a:hover {
  color: #ffe395;
}
.works small {
  font-size: 13px;
  opacity: 0.88;
}
.fan {
  display: flex;
  justify-content: center;
  width: 100%;
  padding: 10px 0;
}
.fan :deep(.cover) {
  width: 36%;
  border: 2px solid #fff9;
  box-shadow: 0 3px 10px #10132144;
}
.fan :deep(.cover:nth-child(2)) {
  z-index: 1;
  transform: translateY(-8px);
  margin: 0 -10%;
}
.fan :deep(.cover:first-child) {
  transform: rotate(-12deg);
}
.fan :deep(.cover:nth-child(3)) {
  transform: rotate(12deg);
}
@media (prefers-reduced-motion: no-preference) {
  .fan :deep(.cover) {
    transition: transform 0.35s;
  }
  .works a:is(:hover, :focus-visible) :deep(.cover:first-child) {
    transform: translateX(-12%) rotate(-19deg);
  }
  .works a:is(:hover, :focus-visible) :deep(.cover:nth-child(3)) {
    transform: translateX(12%) rotate(19deg);
  }
  .shop-grid {
    animation: rise 0.34s ease-out;
  }
  .closing-item:first-child::before {
    content: '';
    position: absolute;
    width: 80px;
    height: 3px;
    top: 0;
    background: linear-gradient(90deg, transparent, #fd7710);
    animation: beam 4s ease-in-out infinite;
  }
}
@keyframes rise {
  from {
    transform: translateY(8px);
    opacity: 0.45;
  }
}
@keyframes beam {
  from {
    left: -80px;
  }
  to {
    left: 100%;
  }
}
@media (max-width: 1040px) {
  .home .shop-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .departments a {
    gap: 8px;
    font-size: 15px;
  }
  .departments a span {
    display: none;
  }
}
@media (max-width: 820px) {
  .departments,
  .works {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  .departments :deep(.cover) {
    width: 44px;
  }
  .departments a {
    padding: 8px;
  }
  .home {
    gap: 22px;
  }
}
@media (max-width: 640px) {
  .home .shop-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .tabs button {
    font-size: 13px;
    padding: 6px 10px;
  }
  .closing {
    padding: 14px;
  }
  .closing-item {
    gap: 8px;
    padding: 8px 4px;
    flex-wrap: wrap;
  }
  .closing-copy {
    flex: 1;
    min-width: 90px;
  }
  .closing-meta {
    font-size: 12px;
  }
  .thumb {
    width: 48px;
  }
  .days {
    font-size: 12px;
  }
  .departments a {
    font-size: 14px;
  }
  .works a {
    font-size: 15px;
  }
}
</style>
