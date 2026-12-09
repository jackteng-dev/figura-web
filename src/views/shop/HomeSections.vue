<script setup lang="ts">
import { tr } from '@/i18n'
import { locale } from '@/i18n'
import TranslationNotice from '@/components/TranslationNotice.vue'
import { watch, ref } from 'vue'
import { homeSections, type HomeSections } from '@/api/reviews'
import { eventDateText } from '@/utils/reviews'

/** Home "熱銷／新品／即將發售" (§6.3). Hidden entirely when unavailable; never blocks the home page. */
const data = ref<HomeSections>()
let generation = 0
watch(locale, async () => {const seq = ++generation; data.value = undefined; try {const value = await homeSections(); if(seq === generation) data.value = value} catch {}}, {immediate: true})
</script>

<template>
 <section v-if="data && (data.bestSellers.length || data.newProducts.length || data.upcoming.length)" class="shop-card block" aria-labelledby="home-discover">
  <div class="shop-section-head"><h2 id="home-discover">{{ tr('熱銷・新品・即將發售') }}</h2><router-link to="/shop/calendar">{{ tr('發售行事曆 →') }}</router-link></div>
  <div class="cols">
   <div v-if="data.bestSellers.length"><h3>{{ tr('熱銷') }}</h3><ol><li v-for="c in data.bestSellers.slice(0, 5)" :key="c.productId"><router-link :to="'/shop/products/' + c.productId">{{ c.title }}</router-link><TranslationNotice :content="c" :fields="{title: c.title}" /></li></ol></div>
   <div v-if="data.newProducts.length"><h3>{{ tr('新品') }}</h3><ul><li v-for="c in data.newProducts.slice(0, 5)" :key="c.productId"><router-link :to="'/shop/products/' + c.productId">{{ c.title }}</router-link><TranslationNotice :content="c" :fields="{title: c.title}" /></li></ul></div>
   <div v-if="data.upcoming.length"><h3>{{ tr('即將發售') }}</h3><ul><li v-for="e in data.upcoming.slice(0, 5)" :key="e.type + e.id"><router-link v-if="e.productId" :to="'/shop/products/' + e.productId">{{ e.title }}</router-link><span v-else>{{ e.title }}</span><TranslationNotice :content="e" :fields="{title: e.title}" /> <small>{{ eventDateText(e) }}</small></li></ul></div>
  </div>
 </section>
</template>

<style scoped>
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:16px}.cols h3{font-size:15px;margin:0 0 6px}.cols ol,.cols ul{margin:0;padding-left:18px;display:grid;gap:4px;font-size:14px}
small{color:#4b5060}
</style>
