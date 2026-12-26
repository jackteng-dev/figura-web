<script setup lang="ts">
import { variantLabel } from './variantLabel'
import { computed, ref, watch } from 'vue'
import { tr } from '@/i18n'
import { money } from '@/api/catalog'
import type { StoreBatch } from '@/api/preorders'
import { observeThumbnail } from '@/utils/calendarThumbnails'
import { arrivalMonths, canOrder, closingText, openingDate, stateText } from '@/utils/preorderStore'

const props = defineProps<{ batch: StoreBatch; now: number; to: { path: string; query: Record<string,string> } }>()
const enabled = computed(() => canOrder(props.batch, props.now))
const hint = computed(() => closingText(props.batch, props.now))
const cover = ref<HTMLElement>()
const image = ref('')
watch([cover, () => props.batch.thumbnailUrl], ([target, url], _, cleanup) => {
  image.value = ''
  if (target && url?.startsWith('/api/catalog/products/' + props.batch.productId + '/image/')) {
    cleanup(observeThumbnail(target, () => { image.value = url }))
  }
}, { flush: 'post' })
</script>

<template>
  <article class="pre-card">
    <router-link class="summary" :to="to">
      <div ref="cover" class="art">
        <img v-if="image" :src="image" alt="" loading="lazy" decoding="async" @error="image = ''">
        <i v-else class="bi bi-box-seam" aria-hidden="true"></i>
        <span class="flag" :class="{ inactive: !enabled }">{{ stateText(batch, now) }}</span>
        <span v-if="hint" class="flag urgent">{{ hint }}</span>
        <small v-if="batch.concept" class="ai">{{ tr('AI 概念圖') }}</small>
      </div>
      <div class="copy">
        <small class="series">{{ [batch.brand, batch.work].filter(Boolean).join(' · ') }}</small>
        <h2>{{ batch.productTitle }}</h2>
        <span class="variant">{{ variantLabel(batch.skuLabel) }}</span>
        <strong class="amount">{{ money(batch.priceTwd) }}</strong>
      </div>
    </router-link>
    <div class="info">
      <dl>
        <div><dt>{{ tr('截止') }}</dt><dd>{{ openingDate(batch.deadlineAt) }}</dd></div>
        <div><dt>{{ tr('預計到貨') }}</dt><dd>{{ arrivalMonths(batch) }}</dd></div>
        <div v-if="enabled"><dt>{{ tr('預購剩餘') }}</dt><dd>{{ tr('{availableQuota} 件', { availableQuota: batch.availableQuota }) }}</dd></div>
      </dl>
      <router-link v-if="enabled" class="shop-button primary" :to="'/shop/preorders/' + batch.id + '/checkout'">{{ tr('立即預購') }}</router-link>
      <router-link v-else class="shop-button ghost" :to="to">{{ tr('查看預購詳情') }}</router-link>
    </div>
  </article>
</template>

<style scoped>
.pre-card { display:flex; flex-direction:column; min-width:0; background:white; border:1px solid var(--line); border-radius:16px; overflow:hidden; }
.pre-card:hover { border-color:#b7bfd4; }
.pre-card .summary { color:var(--ink); display:block; }
.summary:focus-visible { outline:3px solid var(--blue); outline-offset:-3px; }
.summary:hover h2 { color:var(--orange); }
.art { position:relative; display:grid; place-items:center; aspect-ratio:1; background:#e7ebf2; color:#73819c; font-size:34px; overflow:hidden; }
.art img { display:block; width:100%; height:100%; object-fit:contain; position:absolute; inset:0; }
.flag,.ai { position:absolute; padding:5px 9px; border-radius:8px; font-size:13px; font-weight:700; }
.flag { top:12px; left:12px; background:var(--navy); color:white; }
.inactive { background:#535866; }
.urgent { left:auto; right:12px; background:#ab3010; }
.ai { bottom:8px; right:8px; font-size:11px; background:#ffffffeb; color:#485066; padding:3px 6px; }
.copy { display:grid; gap:4px; padding:16px 17px 10px; overflow-wrap:anywhere; }
.copy h2 { margin:0; font-size:19px; line-height:1.4; }
.series,.variant { font-size:13px; color:#575e72; }
.amount { font-size:22px; margin-top:5px; color:var(--orange); }
.info { padding:0 17px 17px; margin-top:auto; }
dl { padding-top:10px; border-top:1px solid var(--line); margin:0 0 14px; display:grid; gap:6px; font-size:14px; }
dl div { display:flex; justify-content:space-between; gap:2px 6px; flex-wrap:wrap; }
dt { color:#555e75; font-weight:500; }
dd { color:var(--ink); font-variant-numeric:tabular-nums; margin:0; }
.info .shop-button { width:100%; }
@media(max-width:680px) {
  .pre-card { border-radius:12px; }
  .flag { font-size:11px; padding:4px 6px; top:6px; left:6px; }
  .urgent { left:auto; right:6px; }
  .ai { right:5px; bottom:5px; font-size:10px; }
  .copy { padding:10px; gap:3px; }
  .copy h2 { font-size:16px; }
  .series,.variant,dl { font-size:12px; }
  .amount { font-size:18px; margin:0; }
  .info { padding:0 10px 10px; }
  .info .shop-button { font-size:14px; padding:8px 4px; }
  dl div:first-child { display:grid; }
  dl { gap:5px; margin-bottom:10px; }
}
@media(max-width:450px) {
  .flag { max-width:49%; }
  .urgent { max-width:45%; text-align:right; }
}
</style>
