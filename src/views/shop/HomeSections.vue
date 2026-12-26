<script setup lang="ts">
import { productPrice } from './useCatalog'
import ProductCover from './ProductCover.vue'
import type { PublicProduct } from '@/api/catalog'
import { tr, locale } from '@/i18n'
import TranslationNotice from '@/components/TranslationNotice.vue'
import { watch, ref } from 'vue'
import { homeSections, type HomeSections } from '@/api/reviews'
import { eventDateText } from '@/utils/reviews'

/** Home "熱銷／新品／即將發售" (§6.3). Hidden entirely when unavailable; never blocks the home page. */
defineProps<{ products: Map<string, PublicProduct> }>()
const data = ref<HomeSections>()
let generation = 0
watch(
  locale,
  async () => {
    const seq = ++generation
    data.value = undefined
    try {
      const value = await homeSections()
      if (seq === generation) data.value = value
    } catch {}
  },
  { immediate: true },
)
</script>

<template>
  <section
    v-if="data && (data.bestSellers.length || data.upcoming.length)"
    class="shop-card block"
    aria-labelledby="home-discover"
  >
    <div class="shop-section-head">
      <h2 id="home-discover">{{ data.bestSellers.length ? tr('熱銷排行') : tr('即將發售') }}</h2>
      <router-link v-if="data.upcoming.length" to="/shop/calendar">{{ tr('發售行事曆 →') }}</router-link>
      <router-link v-else to="/shop/products">{{ tr('所有商品 →') }}</router-link>
    </div>
    <div class="cols">
      <ol v-if="data.bestSellers.length">
        <li v-for="(c, i) in data.bestSellers.slice(0, 5)" :key="c.productId">
          <router-link :to="'/shop/products/' + c.productId">
            <b>{{ String(i + 1).padStart(2, '0') }}</b>
            <ProductCover
              v-if="products.get(c.productId)?.image"
              :image="products.get(c.productId)?.image"
              sizes="72px"
            />
            <span
              >{{ c.title }}<small>{{ products.get(c.productId)?.work }}</small></span
            >
            <TranslationNotice :content="c" :fields="{ title: c.title }" />
            <span v-if="products.has(c.productId)" class="rank-price">{{ productPrice(products.get(c.productId)!) }}</span>
            <span v-else class="arrow" aria-hidden="true">↗</span>
          </router-link>
        </li>
      </ol>
      <div v-if="data.upcoming.length">
        <h3 v-if="data.bestSellers.length">{{ tr('即將發售') }}</h3>
        <ul>
          <li v-for="e in data.upcoming.slice(0, 5)" :key="e.type + e.id">
            <router-link v-if="e.productId" :to="'/shop/products/' + e.productId">{{ e.title }}</router-link
            ><span v-else>{{ e.title }}</span
            ><TranslationNotice :content="e" :fields="{ title: e.title }" />
            <small>{{ eventDateText(e) }}</small>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

<style scoped>
ol,
ul {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: 6px;
}
ol a {
  display: flex;
  gap: 16px;
  align-items: center;
  padding: 8px;
  color: var(--navy);
  font-weight: 700;
  overflow-wrap: anywhere;
  border-radius: 12px;
}
ol a:hover {
  background: #fff2df;
}
ol :deep(.cover) {
  width: 72px;
  flex: none;
}
b {
  font: italic 700 24px Georgia;
  color: #a44114;
}
small {
  display: block;
  color: var(--muted);
  font-weight: 400;
  font-size: 13px;
}
.rank-price { margin-left:auto; color:#a44114; font-size:14px; font-variant-numeric:tabular-nums; white-space:nowrap; }
.arrow {
  margin-left: auto;
}
@media (max-width: 640px) {
  .rank-price { font-size:12px; }
  .block {
    padding: 14px;
  }
  ol a {
    gap: 10px;
  }
  ol :deep(.cover) {
    width: 52px;
  }
}
</style>
