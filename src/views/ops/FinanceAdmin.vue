<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'

import { computed, onMounted, ref } from 'vue'
import { reconBatches, reconDetail, createRecon, importStatement, resolveRecon, closeRecon, financeSummary, reconExportUrl, type ReconBatch, type ReconDetail, type FinanceSummary, type Provider } from '@/api/finance'
import { financeStatus, financePeriod, CSV_HEADER, csvTextError, readStatementFile } from '@/utils/finance'
import { loyaltyTime, loyaltyFailure } from '@/utils/loyalty'
import { money } from '@/api/catalog'
import { useFinanceAction } from './useFinanceAction'
import './finance.css'
const rows = ref<ReconBatch[]>([]), detail = ref<ReconDetail>(), selected = ref(''), summary = ref<FinanceSummary[]>([])
const from = ref(''), to = ref(''), provider = ref<Provider>('MOCK'), csv = ref(CSV_HEADER + '\n'), filter = ref(''), resolution = ref(''), notes = ref<Record<string, string>>({})
const summaryReady = ref(false)
const { busy, ready, error, notice, pending, frozen, has, load, begin, execute } = useFinanceAction(async () => {
 rows.value = await reconBatches()
 detail.value = selected.value && has('finance.recon.detail') ? await reconDetail(selected.value) : undefined
})
const items = computed(() => detail.value?.items.filter(i => (!filter.value || i.status === filter.value) && (!resolution.value || i.resolution === resolution.value)) || [])
async function open(id: string) { if (frozen.value) return; selected.value = id; detail.value = undefined; notes.value = {}; await load() }
function create() {
 try {
  const body = { provider: provider.value, ...financePeriod(from.value, to.value) }
  begin(tr('建立對帳批次'), requestId => createRecon({ requestId, ...body }), current => { if (has('finance.recon.detail')) selected.value = (current as ReconDetail).id })
 } catch (e) { error.value = loyaltyFailure(e) }
}
function statement() {
 const d = detail.value; if (!d) return
 const invalid = csvTextError(csv.value); if (invalid) { error.value = invalid; return }
 const id = d.id, body = { expectedVersion: d.version, csv: csv.value }
 begin(tr('匯入模擬對帳單'), requestId => importStatement(id, { requestId, ...body }))
}
async function fileRead(event: Event) {
 const input = event.target as HTMLInputElement, file = input.files?.[0]; if (!file || frozen.value) return
 busy.value = true; error.value = ''
 try { csv.value = await readStatementFile(file) } catch (e) { error.value = loyaltyFailure(e) } finally { input.value = ''; busy.value = false }
}
function resolve(id: string, expectedVersion: number) {
 const note = (notes.value[id] || '').trim(); if (!note || note.length > 500) { error.value = tr('請填寫 1–500 字處理原因。'); return }
 begin(tr('處理對帳差異'), requestId => resolveRecon(id, { requestId, expectedVersion, note }))
}
function close() {
 const d = detail.value; if (!d || !window.confirm(tr('確認模擬對帳結案？'))) return
 const id = d.id, expectedVersion = d.version
 begin(tr('對帳結案'), requestId => closeRecon(id, { requestId, expectedVersion }))
}
async function report() {
 if (frozen.value || !has('finance.summary')) return
 summaryReady.value = false; summary.value = []; error.value = ''
 try { const p = financePeriod(from.value, to.value); busy.value = true; summary.value = await financeSummary(p.from, p.to); summaryReady.value = true } catch (e) { error.value = loyaltyFailure(e) } finally { busy.value = false }
}
onMounted(load)
</script>
<template><section class="phase9"><h1>{{ tr('財務對帳') }} <span class="mock-badge">{{ tr('模擬') }}</span></h1><p>{{ tr('模擬對帳與收退款報表。期間以台北時間計算，起含迄不含，最多 366 天。列表最近 500 筆。') }}</p>
 <p v-if="error" role="alert" class="error">{{ error }}</p><p v-if="notice" role="status" class="success">{{ notice }}</p><p v-if="busy" role="status">{{ tr('處理中…') }}</p><button :disabled="frozen" @click="load">{{ tr("重新載入") }}</button><template v-if="pending"><p>{{ tr('未確認操作：{value} · {requestId}。請重試原操作；表單與選取已鎖定。', { value: toDisplayString(tr(pending.label)), requestId: toDisplayString(pending.requestId) }) }}</p><button :disabled="busy" @click="execute">{{ tr('重試原操作') }}</button></template>
 <fieldset :disabled="frozen"><legend>{{ tr('期間與來源') }}</legend><label>{{ tr('起始時間（台北）') }}<input v-model="from" type="datetime-local" required></label><label>{{ tr('結束時間（不含）') }}<input v-model="to" type="datetime-local" required></label><label>{{ tr('來源') }}<select v-model="provider"><option value="MOCK">{{ tr('MOCK（模擬）') }}</option><option value="ECPAY_TEST">{{ tr('綠界測試（模擬）') }}</option></select></label><button v-if="has('finance.recon.create')" :disabled="!ready" @click="create">{{ tr('建立模擬對帳批次') }}</button><button v-if="has('finance.summary')" @click="report">{{ tr('查詢財務摘要') }}</button></fieldset>
 <section v-if="summaryReady"><h2>{{ tr('期間財務摘要') }}</h2><div class="table-scroll"><table><thead><tr><th>{{ tr('來源') }}</th><th>{{ tr('收款') }}</th><th>{{ tr('退款') }}</th><th>{{ tr('手續費') }}</th><th>{{ tr('淨額') }}</th></tr></thead><tbody><tr v-for="s in summary" :key="s.provider"><td><span v-if="s.mock" class="mock-badge">{{ tr('模擬') }}</span> {{ s.provider }} · {{ s.label }}</td><td>{{ money(s.receiptsTwd) }}</td><td>{{ money(s.refundsTwd) }}</td><td>{{ money(s.feesTwd) }}</td><td>{{ money(s.netTwd) }}</td></tr></tbody></table></div></section>
 <template v-if="ready"><h2>{{ tr('模擬對帳批次') }}</h2><div class="table-scroll"><table><thead><tr><th>{{ tr('來源／編號') }}</th><th>{{ tr('期間') }}</th><th>{{ tr('狀態') }}</th><th>{{ tr('系統／對帳單') }}</th><th>{{ tr('操作') }}</th></tr></thead><tbody><tr v-for="b in rows" :key="b.id"><td><span class="mock-badge">{{ tr('模擬') }}</span> {{ b.provider }}<br>{{ b.id }}</td><td>{{ tr('{fromAt} ～ {toAt}', { fromAt: toDisplayString(loyaltyTime(b.fromAt)), toAt: toDisplayString(loyaltyTime(b.toAt)) }) }}</td><td>{{ tr(financeStatus(b.status)) }}</td><td>{{ tr('{systemCount} 筆 · {systemTwd}', { systemCount: toDisplayString(b.systemCount), systemTwd: toDisplayString(money(b.systemTwd)) }) }}<br>{{ tr('{statementCount} 筆 · {statementTwd}', { statementCount: toDisplayString(b.statementCount), statementTwd: toDisplayString(money(b.statementTwd)) }) }}</td><td><button v-if="has('finance.recon.detail')" :disabled="frozen" @click="open(b.id)">{{ tr('詳情') }}</button></td></tr><tr v-if="!rows.length"><td colspan="5"><EmptyState compact>{{ tr('尚無批次。') }}</EmptyState></td></tr></tbody></table></div></template>
 <section v-if="ready && detail"><h2>{{ tr('模擬對帳詳情') }}</h2><p>{{ tr('{id} · {status} · 版本 {version} · 手續費 {feeTwd}', { id: toDisplayString(detail.id), status: toDisplayString(tr(financeStatus(detail.status))), version: toDisplayString(detail.version), feeTwd: toDisplayString(money(detail.feeTwd)) }) }}</p><div class="actions"><a v-if="has('finance.recon.export')" :href="reconExportUrl(detail.id)" target="_blank" rel="noopener">{{ tr('匯出模擬 CSV ↗') }}</a><button v-if="has('finance.recon.close')" :disabled="frozen || detail.status !== 'DRAFT' || !detail.statementImported || detail.items.some(i => i.status !== 'MATCHED' && i.resolution === 'OPEN')" @click="close">{{ tr('結案') }}</button></div>
 <form v-if="has('finance.recon.import') && detail.status === 'DRAFT' && !detail.statementImported" @submit.prevent="statement"><fieldset :disabled="frozen"><legend>{{ tr('匯入模擬對帳單（僅一次）') }}</legend><p>{{ tr('UTF-8 無 BOM，最多 1 MB、5,000 筆；交易時間須含時區並落在批次期間。金額／手續費為非負整數，手續費不得超過金額，單欄最多 100,000,000,000 TWD。伺服器會檢查每列格式。') }}</p><label>{{ tr('讀取 CSV 檔案') }}<input type="file" accept=".csv,text/csv" @change="fileRead"></label><label>{{ tr('CSV 內容') }}<textarea v-model="csv" rows="7" required spellcheck="false" /></label><button type="submit">{{ tr('匯入模擬對帳單') }}</button></fieldset></form>
 <fieldset :disabled="frozen"><legend>{{ tr('差異篩選') }}</legend><label>{{ tr('比對狀態') }}<select v-model="filter"><option value="">{{ tr('全部') }}</option><option v-for="s in ['MATCHED','AMOUNT_MISMATCH','MISSING_IN_STATEMENT','MISSING_IN_SYSTEM']" :key="s" :value="s">{{ tr(financeStatus(s)) }}</option></select></label><label>{{ tr('處理狀態') }}<select v-model="resolution"><option value="">{{ tr('全部') }}</option><option value="OPEN">{{ tr('待處理') }}</option><option value="RESOLVED">{{ tr('已處理') }}</option></select></label></fieldset>
 <div class="table-scroll"><table><thead><tr><th>{{ tr('交易編號／來源') }}</th><th>{{ tr('系統') }}</th><th>{{ tr('對帳單') }}</th><th>{{ tr('手續費') }}</th><th>{{ tr('狀態') }}</th><th>{{ tr('處理原因') }}</th></tr></thead><tbody><tr v-for="i in items" :key="i.id"><td>{{ i.transactionId }}<br>{{ i.source || '—' }}</td><td>{{ i.systemTwd === null ? '—' : money(i.systemTwd) }}</td><td>{{ i.statementTwd === null ? '—' : money(i.statementTwd) }}</td><td>{{ money(i.feeTwd) }}</td><td>{{ tr(financeStatus(i.status)) }}<br>{{ tr(financeStatus(i.resolution)) }}</td><td><form v-if="has('finance.recon.resolve') && detail.status === 'DRAFT' && detail.statementImported && i.status !== 'MATCHED' && i.resolution === 'OPEN'" @submit.prevent="resolve(i.id, i.version)"><label>{{ tr('處理原因（必填）') }}<textarea v-model="notes[i.id]" :disabled="frozen" required maxlength="500" rows="2" /></label><button :disabled="frozen" type="submit">{{ tr('標記已處理') }}</button></form><span v-else>{{ i.note || '—' }}</span></td></tr><tr v-if="!items.length"><td colspan="6"><EmptyState compact>{{ tr('沒有符合條件的對帳列。') }}</EmptyState></td></tr></tbody></table></div>
 <h3>{{ tr('模擬操作紀錄') }}</h3><ul><li v-for="a in detail.audit" :key="a.requestId">{{ loyaltyTime(a.createdAt) }} · {{ a.actorUsername }} · {{ a.action }} · {{ a.note }} · {{ a.requestId }}</li></ul></section>
</section></template>
