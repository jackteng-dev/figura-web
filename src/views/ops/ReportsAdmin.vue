<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'

// 營運報表與低庫存（Commerce V2 Phase 7）。模擬與測試金流一律標示「非真實營收」，真實營收只計正式金流。
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useUserInfoStore } from '@/stores/userInfo'
import { money } from '@/api/catalog'
import { salesReport, lowStock, type SalesReport, type LowStockRow } from '@/api/ops'
const user = useUserInfoStore()
const route = useRoute()
const showStock = computed(() => route.path.replace(/\/$/, '') === '/admin/low-stock')
const has = (code: string) => user.permissions.some(p => p.code === code)
const today = new Date(), iso = (d: Date) => d.toISOString().slice(0, 10)
const from = ref(iso(new Date(today.getTime() - 29 * 86400000))), to = ref(iso(today)), threshold = ref(3)
const sales = ref<SalesReport>(), stock = ref<LowStockRow[]>([]), error = ref(''), loading = ref(false)
const failure = (e: any) => e.response?.data?.message || e.message || tr('暫時無法連線。')
let request = 0
async function load() {
  const current = ++request
  loading.value = true; error.value = ''
  try {
    if (showStock.value && has('reports.low-stock')) {
      const result = await lowStock(threshold.value)
      if (current === request) stock.value = result
    } else if (!showStock.value && has('reports.sales')) {
      const result = await salesReport(from.value, to.value)
      if (current === request) sales.value = result
    }
  } catch (e) {
    if (current === request) error.value = failure(e)
  } finally {
    if (current === request) loading.value = false
  }
}
watch(showStock, () => { void load() }, { immediate: true })
</script>
<template>
 <section class="card"><div class="card-body">
  <h1>{{ showStock ? tr('低庫存提醒') : tr('銷售概覽') }}</h1>
  <p v-if="error" role="alert">{{ error }}</p>
  <template v-if="!showStock && has('reports.sales')">
   <div class="actions"><label>{{ tr('從') }} <input v-model="from" type="date"></label><label>{{ tr('到') }} <input v-model="to" type="date"></label><button :disabled="loading" @click="load">{{ tr("查詢") }}</button></div>
   <template v-if="sales">
    <p class="real"><strong>{{ tr('真實營收：{realRevenueTwd}', { realRevenueTwd: toDisplayString(money(sales.realRevenueTwd)) }) }}</strong>　{{ sales.note }}</p>
    <table><thead><tr><th>{{ tr('付款來源') }}</th><th>{{ tr('訂單數') }}</th><th>{{ tr('金額') }}</th></tr></thead><tbody>
     <tr v-for="r in sales.revenue" :key="r.source" :class="{ fake: !r.real }"><td>{{ r.label }}</td><td>{{ r.orders }}</td><td>{{ money(r.amountTwd) }}</td></tr>
    </tbody></table>
    <h2>{{ tr('銷售排行（件數，已付款未退款）') }}</h2>
    <ol><li v-for="t in sales.topProducts" :key="t.productId">{{ tr('{title}：{quantity} 件・{amountTwd}', { title: toDisplayString(t.title), quantity: toDisplayString(t.quantity), amountTwd: toDisplayString(money(t.amountTwd)) }) }}</li></ol>
    <EmptyState v-if="!sales.topProducts.length" compact>{{ tr('這段期間沒有已付款訂單。') }}</EmptyState>
   </template>
  </template>
  <template v-if="showStock && has('reports.low-stock')">
   <div class="actions"><label>{{ tr('可售量 ≤') }} <input v-model.number="threshold" type="number" min="0" max="1000" style="width:80px"></label><button :disabled="loading" @click="load">{{ tr("重新整理") }}</button></div>
   <table class="compact-records"><thead><tr><th>{{ tr('商品') }}</th><th>{{ tr('款式') }}</th><th>{{ tr('實體') }}</th><th>{{ tr('保留') }}</th><th>{{ tr('可售') }}</th></tr></thead><tbody>
    <tr v-for="r in stock" :key="r.skuId"><td :data-label="tr('商品')">{{ r.title }}<small v-if="r.status !== 'PUBLISHED'">{{ tr('（草稿）') }}</small></td><td :data-label="tr('款式')">{{ r.label }}</td><td :data-label="tr('實體')">{{ r.quantity }}</td><td :data-label="tr('保留')">{{ r.reserved }}</td><td :data-label="tr('可售')" :class="{ zero: r.available <= 0 }">{{ r.available }}</td></tr>
   </tbody></table>
   <EmptyState v-if="!loading && !error && !stock.length" compact>{{ tr('沒有低於門檻的款式。') }}</EmptyState>
  </template>
 </div></section>
</template>
<style scoped>
.actions { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin: 10px 0; }
table { width: 100%; margin-bottom: 12px; } td, th { padding: 6px 8px; }
.real { background: #ecfdf5; padding: 8px 12px; border-radius: 6px; }
.fake td:first-child::after { content: ''; }
.zero { color: #b91c1c; font-weight: 700; }
</style>
