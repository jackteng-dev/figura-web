<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'
import { computed, ref, watch } from 'vue'
import * as reports from '@/api/imports'
import { businessPeriod, reportColumnLabel, reportValue } from '@/utils/imports'
import { loyaltyTime } from '@/utils/loyalty'
import { useFinanceAction } from './useFinanceAction'
import './finance.css'
const from = ref(''), to = ref(''), tab = ref<reports.ReportName>('repurchase')
const result = ref<reports.BusinessReport>(), shown = ref<reports.ReportName>(), query = ref<reports.Period>()
const { busy, frozen, error, has, load } = useFinanceAction(async () => {
 result.value = undefined; shown.value = undefined; query.value = undefined
 if (!has('reports.' + tab.value)) throw new Error(tr('沒有此報表權限。'))
 const period = businessPeriod(from.value, to.value), name = tab.value
 result.value = await reports.businessReport(name, period); shown.value = name; query.value = period
})
const period = computed(() => { try { return businessPeriod(from.value, to.value) } catch { return undefined } })
const periodError = computed(() => { try { businessPeriod(from.value, to.value); return '' } catch (e) { return (e as Error).message } })
const tabs = computed(() => (Object.keys(reports.reportNames) as reports.ReportName[]).filter(name => has('reports.' + name)))
watch(tabs, list => { if (list.length && !list.includes(tab.value)) tab.value = list[0] }, { immediate: true })
const exports: { kind: reports.ExportKind; label: string; dated?: boolean }[] = [
 { kind: 'products', label: '商品 CSV' }, { kind: 'inventory', label: '庫存 CSV' }, { kind: 'orders', label: '訂單 CSV', dated: true }, { kind: 'promotion-redemptions', label: '促銷使用 CSV', dated: true }
]
const allowedExports = computed(() => exports.filter(item => has('exports.' + item.kind)))
function choose(name: reports.ReportName) {
 if (frozen.value) return
 tab.value = name; result.value = undefined; shown.value = undefined; query.value = undefined
 if (period.value) void load()
}
// Keep all source columns separate, in mock/test/real order, including metrics beyond revenue.
const columns = computed(() => {
 const keys = result.value?.columns || []
 const group = (key: string) => key.startsWith('mock') ? 1 : key.startsWith('test') ? 2 : key.startsWith('real') ? 3 : 0
 return [...keys].sort((a, b) => group(a) - group(b))
})
</script>
<template><section class="phase9"><h1>{{ tr('營運分析與匯出') }}</h1>
 <p>{{ tr('模擬／綠界測試／真實分欄顯示；綠界付款一律為測試，不能當作真實收款。金額單位 TWD。缺漏值顯示「—」或「資料不足」，不視為零。') }}</p>
 <p v-if="error" role="alert" class="error">{{ error }}</p><LoadingSkeleton v-if="busy" />
 <form @submit.prevent="load"><fieldset :disabled="frozen"><legend>{{ tr('查詢與匯出期間') }}</legend><label>{{ tr('起始時間（台北）') }}<input v-model="from" type="datetime-local" required></label><label>{{ tr('結束時間（不含，台北）') }}<input v-model="to" type="datetime-local" required></label><p>{{ tr('起含迄不含，最多 366 天。') }}</p><button :disabled="!period || !has('reports.' + tab)">{{ tr('查詢報表') }}</button></fieldset></form>
 <p v-if="periodError" role="status">{{ periodError }}</p>
 <div class="actions" role="tablist" :aria-label="tr('業務報表')"><button v-for="name in tabs" :id="'report-tab-' + name" :key="name" role="tab" :aria-selected="tab === name" aria-controls="business-report-panel" :disabled="frozen" @click="choose(name)">{{ tr(reports.reportNames[name]) }}</button></div>
 <p v-if="!tabs.length">{{ tr('沒有可檢視的報表權限。') }}</p>
 <section v-if="result && shown && query" id="business-report-panel" role="tabpanel" :aria-labelledby="'report-tab-' + shown"><h2>{{ tr('{value}報表', { value: toDisplayString(tr(reports.reportNames[shown])) }) }}</h2><p>{{ tr('已查詢期間：{from} ～ {to}（不含）', { from: toDisplayString(loyaltyTime(query.from)), to: toDisplayString(loyaltyTime(query.to)) }) }}</p><p>{{ result.note }}</p><a v-if="has('reports.' + shown + '.export')" :href="reports.businessReportCsvUrl(shown, query)" target="_blank" rel="noopener">{{ tr('下載此報表 CSV（以上已查詢期間）↗') }}</a>
  <div class="table-scroll"><table><thead><tr><th v-for="key in columns" :key="key" scope="col">{{ reportColumnLabel(key) }}</th></tr></thead><tbody><tr v-for="(row, index) in result.rows" :key="index"><td v-for="key in columns" :key="key">{{ reportValue(row[key], key) }}</td></tr><tr v-if="!result.rows.length"><td :colspan="columns.length || 1"><EmptyState compact>{{ tr('此期間沒有資料。') }}</EmptyState></td></tr></tbody></table></div>
 </section>
 <h2>{{ tr('業務資料匯出') }}</h2><p>{{ tr('匯出不含姓名、電話、地址、Email 等個人資料。最多 50,000 列，超過時請縮小範圍；每次匯出會留下稽核紀錄。商品／庫存為目前快照，不套用期間；訂單／促銷使用採用上方目前填寫的期間。') }}</p>
 <ul><li v-for="item in allowedExports" :key="item.kind"><a v-if="!item.dated || period" :href="reports.commerceExportUrl(item.kind, item.dated ? period : undefined)" target="_blank" rel="noopener">{{ tr(item.label) }} ↗</a><span v-else>{{ tr('{value}：請先填寫有效期間。', { value: toDisplayString(tr(item.label)) }) }}</span></li></ul><p v-if="!allowedExports.length">{{ tr('沒有資料匯出權限。') }}</p>
</section></template>
