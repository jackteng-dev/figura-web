<script setup lang="ts">
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'
import { computed, onMounted, ref } from 'vue'
import * as stock from '@/api/stock'
import { financePeriod } from '@/utils/finance'
import { useFinanceAction } from './useFinanceAction'
import StockActionStatus from './StockActionStatus.vue'
import StockTable from './StockTable.vue'
import StockMarginTable from './StockMarginTable.vue'
import './finance.css'
const report = ref<stock.Report>('aging'), shown = ref<stock.Report>(), days = ref(90), from = ref(''), to = ref(''), query = ref<stock.ReportQuery>({})
const aging = ref<stock.Aging[]>([]), slow = ref<stock.SlowMoving[]>([]), turnover = ref<stock.Turnover[]>([]), margin = ref<stock.Margin>()
const { busy, error, notice, pending, frozen, has, load, execute } = useFinanceAction(async () => {
 shown.value = undefined; margin.value = undefined
 const r = report.value
 if (!has('stock.reports.' + r)) throw new Error(tr('沒有此報表權限。'))
 const p: stock.ReportQuery = r === 'turnover' || r === 'margin' ? financePeriod(from.value, to.value) : r === 'slow-moving' ? { days: days.value } : {}
 if (r === 'aging') aging.value = await stock.aging()
 else if (r === 'slow-moving') slow.value = await stock.slowMoving(days.value)
 else if (r === 'turnover') turnover.value = await stock.turnover(p.from!, p.to!)
 else margin.value = await stock.margin(p.from!, p.to!)
 query.value = p; shown.value = r
}, { confirmation: "已確認。" })
const exportUrl = computed(() => shown.value ? stock.reportExportUrl(shown.value, query.value) : '')
onMounted(load)
</script>
<template><section class="phase9"><h1>{{ tr('庫存與毛利報表') }}</h1><p>{{ tr('金額單位為 TWD。成本與毛利缺漏顯示「成本未知」，不能視為零。庫齡不含報廢倉；滯銷最多 500 筆。') }}</p><StockActionStatus :busy="busy" :frozen="frozen" :error="error" :notice="notice" :pending="pending" @reload="load" @retry="execute" />
 <form @submit.prevent="load"><fieldset :disabled="frozen"><legend>{{ tr('報表條件') }}</legend><label>{{ tr('報表') }}<select v-model="report"><option v-if="has('stock.reports.aging')" value="aging">{{ tr('庫齡') }}</option><option v-if="has('stock.reports.slow-moving')" value="slow-moving">{{ tr('滯銷') }}</option><option v-if="has('stock.reports.turnover')" value="turnover">{{ tr('庫存週轉') }}</option><option v-if="has('stock.reports.margin')" value="margin">{{ tr('毛利') }}</option></select></label><label v-if="report === 'slow-moving'">{{ tr('未銷售天數') }}<input v-model.number="days" type="number" min="1" max="3650" required></label><template v-if="report === 'turnover' || report === 'margin'"><label>{{ tr('起始時間（台北）') }}<input v-model="from" type="datetime-local" required></label><label>{{ tr('結束時間（不含）') }}<input v-model="to" type="datetime-local" required></label><p>{{ tr('起含迄不含，最多 366 天。') }}</p></template><button>{{ tr('查詢報表') }}</button></fieldset></form>
 <a v-if="shown && has('stock.reports.export')" :href="exportUrl" target="_blank" rel="noopener">{{ tr('匯出目前已查詢條件 CSV ↗') }}</a>
 <section v-if="shown === 'aging'"><h2>{{ tr('庫齡') }}</h2><StockTable :rows="aging" :columns="[{key:'skuId',label:'SKU'},{key:'warehouseCode',label:'倉庫'},{key:'type',label:'倉別',kind:'status'},{key:'days030',label:'0–30 天'},{key:'days3190',label:'31–90 天'},{key:'days91180',label:'91–180 天'},{key:'daysOver180',label:'超過 180 天'},{key:'onHand',label:'實體數量'},{key:'missingCostQty',label:'成本未知數量'}]" /></section>
 <section v-if="shown === 'slow-moving'"><h2>{{ tr('滯銷（{days} 天）', { days: toDisplayString(query.days) }) }}</h2><StockTable :rows="slow" :columns="[{key:'skuId',label:'SKU'},{key:'code',label:'款式代碼'},{key:'title',label:'商品'},{key:'quantity',label:'實體可售'},{key:'reserved',label:'保留'},{key:'lastSaleAt',label:'最後銷售',kind:'time'},{key:'trackedSince',label:'開始追蹤',kind:'time'}]" /></section>
 <section v-if="shown === 'turnover'"><h2>{{ tr('庫存週轉') }}</h2><p>{{ tr('「歷史不完整」表示追蹤開始時間晚於查詢起點，請勿將此數值當作完整歷史績效。') }}</p><StockTable :rows="turnover" :columns="[{key:'skuId',label:'SKU'},{key:'openingQty',label:'期初'},{key:'closingQty',label:'期末'},{key:'soldQty',label:'售出'},{key:'averageQty',label:'平均庫存'},{key:'turnover',label:'週轉率'},{key:'trackedSince',label:'開始追蹤',kind:'time'},{key:'incompleteHistory',label:'歷史不完整',kind:'boolean'}]" /></section>
 <section v-if="shown === 'margin' && margin"><h2>{{ tr('毛利') }}</h2><p>{{ margin.note }}</p><h3>{{ tr('合計') }}</h3><StockMarginTable :rows="[margin.total]" /><h3>{{ tr('商品') }}</h3><StockMarginTable :rows="margin.products" /><h3>{{ tr('品牌') }}</h3><StockMarginTable :rows="margin.brands" /><h3>{{ tr('分類') }}</h3><StockMarginTable :rows="margin.categories" /></section>
</section></template>
