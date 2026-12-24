<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'
import { computed, onMounted, ref } from 'vue'
import ProductCard from './ProductCard.vue'
import ProductCover from './ProductCover.vue'
import HeroCarousel from './HeroCarousel.vue'
import HomeSections from './HomeSections.vue'
import { money } from '@/api/catalog'
import { useCatalog, inStock, minPrice, daysLeft, shortDate, batchLink, type HeroSlide } from './useCatalog'
const { products, openBatches, batchesByProduct, works, loading, error, truncated, load } = useCatalog()
const tab = ref<'all' | 'pre' | 'stock'>('all')

const productById = computed(() => new Map(products.value.map(p => [p.id, p])))
const hasGeneratedProducts = computed(() =>
  products.value.some(product => product.description.startsWith('AI 生成概念圖｜展示商品'))
)
const isGeneratedCatalog = computed(() =>
  !loading.value && !error.value && !truncated.value && products.value.length > 0 &&
  products.value.every(product => product.description.startsWith('AI 生成概念圖｜展示商品'))
)

// 主視覺輪播：最多 4 個預購批次（依截單日，每個商品一張、優先有圖）與 2 件現貨商品交錯，共 6 張。
const slides = computed<HeroSlide[]>(() => {
  const seen = new Set<string>()
  const pre: HeroSlide[] = []
  const batches = [...openBatches.value].sort((a, b) =>
    Number(!productById.value.get(a.productId)?.image) - Number(!productById.value.get(b.productId)?.image) || a.deadlineAt.localeCompare(b.deadlineAt))
  for (const b of batches) {
    if (pre.length >= 4 || seen.has(b.productId)) continue
    seen.add(b.productId)
    const p = productById.value.get(b.productId)
    pre.push({
      key: 'b-' + b.id, to: batchLink(b), pill: tr('開放預購・{value} 截單', { value: String((shortDate(b.deadlineAt)) ?? '') }),
      title: b.productTitle, sub: tr('{skuLabel}・剩餘配額 {availableQuota} 件', { skuLabel: String((b.skuLabel) ?? ''), availableQuota: String((b.availableQuota) ?? '') }), price: money(b.priceTwd), cta: tr("立即預購"),
      image: p?.image, category: p?.category
    })
  }
  const stock: HeroSlide[] = products.value.filter(p => inStock(p) && p.image && !seen.has(p.id)).slice(0, 2).map(p => ({
    key: 'p-' + p.id, to: '/shop/products/' + p.id, pill: tr("現貨供應中"),
    title: p.title, sub: p.brand + (p.work ? '・' + p.work : ''),
    price: new Set(p.skus.map(s => s.priceTwd)).size > 1 ? tr('{price} 起', { price: money(minPrice(p)) }) : money(minPrice(p)), cta: tr("查看商品"),
    image: p.image, category: p.category
  }))
  const out: HeroSlide[] = []
  while (pre.length || stock.length) {
    out.push(...pre.splice(0, 2))
    if (stock.length) out.push(stock.shift()!)
  }
  return out
})
const closingFirst = computed(() => openBatches.value[0])
const stockCount = computed(() => products.value.filter(inStock).length)
const latest = computed(() => {
  const list = products.value.filter(p => tab.value === 'all' || (tab.value === 'pre' ? batchesByProduct.value.has(p.id) : inStock(p)))
  return list.slice(0, 10)
})
onMounted(() => load())
</script>

<template>
  <div class="home">
    <header class="home-intro">
      <h1 class="home-title">{{ tr('讓喜歡的角色，走進你的日常') }}<span>{{ tr('PVC・GK・可動模型與景品，現貨與預購一次看齊') }}</span></h1>
      <p v-if="hasGeneratedProducts" class="catalog-notice">
        <strong>{{ tr('AI 生成商品') }}</strong>
        <span v-if="isGeneratedCatalog">{{ tr('本站商品名稱、系列與圖片皆由 AI 生成。圖片為公仔示意圖，價格與庫存僅供展示。') }}</span>
        <span v-else>{{ tr('本站包含 AI 生成的虛構商品，詳見各商品說明。相關圖片為示意圖，價格與庫存僅供展示。') }}</span>
      </p>
    </header>
    <div v-if="error" class="shop-error" role="alert">{{ error }} <button class="shop-button" @click="load(true)">{{ tr('重新載入') }}</button></div>

    <div class="hero-row">
      <HeroCarousel v-if="slides.length" :slides="slides" />
      <LoadingSkeleton v-else-if="loading" :rows="3" />
      <div v-else class="hero hero-empty">
        <div class="hero-copy">
          <span class="pill">{{ tr('Figura 公仔收藏') }}</span>
          <span class="hero-title">{{ tr('新商品準備中') }}</span>
          <span class="hero-sub">{{ tr('PVC 完成品、GK 雕像、可動模型與景品，上架後會第一時間出現在這裡。') }}</span>
        </div>
      </div>

      <div v-if="loading && !products.length" class="side-cards">
        <LoadingSkeleton v-for="n in 2" :key="n" :rows="1" />
      </div>
      <div v-else class="side-cards">
        <router-link v-if="closingFirst" class="side-card yellow" :to="batchLink(closingFirst)">
          <span class="side-label">{{ tr('截單倒數') }}</span>
          <span class="side-title">{{ closingFirst.productTitle }}<br>{{ tr('剩 {deadlineAt} 天', { deadlineAt: toDisplayString(daysLeft(closingFirst.deadlineAt)) }) }}</span>
          <span>{{ tr('配額剩 {availableQuota} 件 →', { availableQuota: toDisplayString(closingFirst.availableQuota) }) }}</span>
        </router-link>
        <router-link v-else class="side-card yellow" to="/shop/preorders">
          <span class="side-label">{{ tr('預購情報') }}</span>
          <span class="side-title">{{ tr('目前沒有開放中的預購') }}</span>
          <span>{{ tr('查看所有批次 →') }}</span>
        </router-link>
        <router-link class="side-card outline" :to="{ path: '/shop/products', query: { type: 'stock' } }">
          <span class="side-label blue">{{ tr('現貨商品') }}</span>
          <span class="side-title">{{ tr('目前有庫存') }}<br>{{ tr('{stockCount} 款', { stockCount: toDisplayString(stockCount) }) }}</span>
          <span class="blue">{{ tr('下單保留 30 分鐘 →') }}</span>
        </router-link>
      </div>
    </div>

    <section class="shop-card block" aria-labelledby="home-latest">
      <div class="shop-section-head">
        <h2 id="home-latest">{{ tr('最新上架') }}</h2>
        <div class="tabs" role="tablist" :aria-label="tr('商品類型')">
          <button type="button" role="tab" :aria-selected="tab === 'all'" :class="{ on: tab === 'all' }" @click="tab = 'all'">{{ tr('全部') }}</button>
          <button type="button" role="tab" :aria-selected="tab === 'pre'" :class="{ on: tab === 'pre' }" @click="tab = 'pre'">{{ tr('預購') }}</button>
          <button type="button" role="tab" :aria-selected="tab === 'stock'" :class="{ on: tab === 'stock' }" @click="tab = 'stock'">{{ tr('現貨') }}</button>
        </div>
      </div>
      <LoadingSkeleton v-if="loading && !products.length" cards :rows="4" />
      <div v-else-if="latest.length" class="shop-grid"><ProductCard v-for="p in latest" :key="p.id" :product="p" /></div>
      <EmptyState v-else compact>{{ tr('這個分類目前沒有商品。') }}</EmptyState>
      <div class="more"><router-link class="shop-button ghost" :to="{ path: '/shop/products', query: tab === 'all' ? {} : { type: tab } }">{{ tr('看更多商品') }}</router-link></div>
    </section>

    <div class="two-col">
      <section class="shop-card block closing" aria-labelledby="home-closing">
        <div class="shop-section-head"><h2 id="home-closing">{{ tr('預購截單倒數') }}</h2><router-link to="/shop/preorders">{{ tr('全部批次 →') }}</router-link></div>
        <LoadingSkeleton v-if="loading && !openBatches.length" />
        <div v-else-if="openBatches.length" class="closing-list">
          <router-link v-for="b in openBatches.slice(0, 5)" :key="b.id" :to="batchLink(b)" class="closing-item">
            <div class="thumb"><ProductCover :image="productById.get(b.productId)?.image" /></div>
            <div class="closing-copy">
              <span class="closing-title">{{ b.productTitle }}<span class="sku">{{ tr('・{skuLabel}', { skuLabel: toDisplayString(b.skuLabel) }) }}</span></span>
              <span class="closing-meta">{{ tr('{deadlineAt} 截單・配額剩 {availableQuota} 件・{priceTwd}', { deadlineAt: toDisplayString(shortDate(b.deadlineAt)), availableQuota: toDisplayString(b.availableQuota), priceTwd: toDisplayString(money(b.priceTwd)) }) }}</span>
            </div>
            <span class="days">{{ tr('剩 {deadlineAt} 天', { deadlineAt: toDisplayString(daysLeft(b.deadlineAt)) }) }}</span>
          </router-link>
        </div>
        <EmptyState v-else compact>{{ tr('目前沒有開放中的預購批次。') }}</EmptyState>
      </section>
      <HomeSections />
      <section class="shop-card block" aria-labelledby="home-works">
        <div class="shop-section-head"><h2 id="home-works">{{ tr('依作品逛') }}</h2><router-link to="/shop/products">{{ tr('所有商品 →') }}</router-link></div>
        <LoadingSkeleton v-if="loading && !works.length" />
        <ul v-else-if="works.length" class="work-list">
          <li v-for="w in works.slice(0, 8)" :key="w.name"><router-link :to="{ path: '/shop/products', query: { work: w.name } }"><span>{{ w.name }}</span><span class="count">{{ w.count }}</span></router-link></li>
        </ul>
        <EmptyState v-else compact>{{ tr('尚未有作品分類。') }}</EmptyState>
      </section>
    </div>
  </div>
</template>

<style scoped>
.home { display: flex; flex-direction: column; gap: 24px; }
.hero-row { display: flex; flex-wrap: wrap; gap: 16px; }
.hero-row > .fg-skeleton { flex: 2 1 520px; min-height: 340px; }
.hero { flex: 2 1 520px; min-height: 340px; background: #1b1f3b; border-radius: 16px; color: #fff !important; display: flex; flex-wrap: wrap; overflow: hidden; }
.hero-copy { flex: 1 1 280px; padding: 32px; display: flex; flex-direction: column; gap: 12px; justify-content: center; min-width: 0; }
.pill { align-self: flex-start; background: #ffd23f; color: #15161a; font-weight: 900; font-size: 13px; padding: 5px 12px; border-radius: 999px; }
.hero-title { font-size: clamp(24px, 3vw, 34px); font-weight: 900; line-height: 1.3; overflow-wrap: anywhere; }
.hero-sub { font-size: 15px; color: #c9cce0; }
.hero-price { font-size: 28px; font-weight: 900; color: #ffd23f; }
.hero-cta { align-self: flex-start; background: #fff; color: #1b1f3b; font-weight: 700; padding: 12px 22px; border-radius: 10px; margin-top: 4px; }
.hero-art { flex: 1 1 240px; min-height: 240px; background: #2a2f57; padding: 20px; display: flex; align-items: center; }
.hero-art :deep(.cover) { background: #353b6b; }
.hero-empty .hero-copy { max-width: 640px; }
.side-cards { flex: 1 1 240px; display: flex; flex-direction: column; gap: 16px; }
.side-cards > .fg-skeleton { flex: 1; min-height: 130px; }
.side-card { flex: 1; min-height: 150px; border-radius: 16px; padding: 22px; display: flex; flex-direction: column; justify-content: space-between; gap: 8px; color: #15161a !important; font-size: 14px; }
.side-card.yellow { background: #ffd23f; }
.side-card.outline { background: #fff; border: 2px solid #1d4ed8; }
.side-label { font-size: 13px; font-weight: 700; }
.side-title { font-size: 21px; font-weight: 900; line-height: 1.35; overflow-wrap: anywhere; }
.blue { color: #1d4ed8; }
.block { padding: 24px; }
.tabs { display: flex; gap: 4px; background: #f3f4f8; padding: 4px; border-radius: 10px; }
.tabs button { border: 0; border-radius: 8px; padding: 9px 18px; font: inherit; font-size: 14px; background: transparent; color: #4b5060; cursor: pointer; min-height: 40px; }
.tabs button.on { background: #1b1f3b; color: #fff; font-weight: 700; }
.more { text-align: center; margin-top: 20px; }
.more .shop-button { padding: 12px 40px; }
.two-col { display: flex; flex-wrap: wrap; gap: 24px; }
.two-col > .closing { flex: 3 1 440px; min-width: 0; }
.two-col > :not(.closing) { flex: 2 1 300px; min-width: 0; }
.closing-list { display: flex; flex-direction: column; gap: 10px; }
.closing-item { display: flex; gap: 14px; align-items: center; color: #15161a !important; padding: 10px; border: 1px solid #e3e5ec; border-radius: 12px; }
.closing-item:hover { border-color: #c2410c; }
.thumb { width: 64px; flex: none; }
.thumb :deep(.cover) { border-radius: 8px; }
.thumb :deep(.cover-empty small), .thumb :deep(.mark) { display: none; }
.closing-copy { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.closing-title { font-size: 14px; font-weight: 500; overflow-wrap: anywhere; }
.sku { color: #6b7080; font-weight: 400; }
.closing-meta { font-size: 12px; color: #4b5060; }
.days { flex: none; background: #fff1e8; color: #9a3412; font-weight: 900; font-size: 14px; padding: 8px 12px; border-radius: 10px; }
.work-list { list-style: none; margin: 0; padding: 0; }
.work-list a { display: flex; justify-content: space-between; padding: 11px 4px; border-bottom: 1px solid #f0f1f5; color: #15161a; font-size: 15px; }
.work-list a:hover { color: #1d4ed8; }
.count { color: #6b7080; }
@media (max-width: 768px) {
  .hero { min-height: 0; }
  .hero-copy { padding: 22px; }
  .hero-art { min-height: 0; padding: 0 22px 22px; background: transparent; }
  .hero-art :deep(.cover) { aspect-ratio: 16 / 9; }
  .side-cards { flex-direction: row; }
  .side-card { min-height: 130px; padding: 16px; }
  .side-title { font-size: 17px; }
  .block { padding: 16px; }
  .days { font-size: 12px; padding: 6px 8px; }
}
.home-title { margin: 0; font-size: 22px; font-weight: 900; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px; }
.home-title span { font-size: 14px; font-weight: 400; color: #4b5060; }
.home-intro { display: grid; gap: 10px; }
.catalog-notice {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 12px;
  margin: 0;
  padding: 10px 14px;
  border-inline-start: 3px solid #9a5608;
  border-radius: 8px;
  background: #fff6df;
  color: #4f371c;
  font-size: 14px;
  line-height: 1.6;
}
.catalog-notice strong { color: #683b07; }
</style>
