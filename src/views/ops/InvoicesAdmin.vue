<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'

import { onMounted, ref } from 'vue'
import { invoices, invoiceDetail, issueInvoice, voidInvoice, allowInvoice, type Invoice, type InvoiceQuery, type OrderKind } from '@/api/finance'
import { financeStatus, financePeriod, uuidValid } from '@/utils/finance'
import { loyaltyFailure, loyaltyTime } from '@/utils/loyalty'
import { money } from '@/api/catalog'
import InvoiceRecord from '@/components/finance/InvoiceRecord.vue'
import { useFinanceAction } from './useFinanceAction'
import './finance.css'
const rows = ref<Invoice[]>([]), detail = ref<Invoice>(), selected = ref('')
const status = ref<'' | 'ISSUED' | 'VOIDED'>(''), from = ref(''), to = ref(''), q = ref(''), orderKind = ref<OrderKind>('STOCK'), orderId = ref(''), note = ref(''), amount = ref(1)
let query: InvoiceQuery = {}
const { busy, ready, error, notice, pending, frozen, has, load, begin, execute } = useFinanceAction(async () => {
 rows.value = await invoices(query)
 detail.value = selected.value && has('finance.invoices.detail') ? await invoiceDetail(selected.value) : undefined
})
async function search() {
 if (frozen.value) return
 try { query = { status: status.value || undefined, q: q.value.trim() || undefined, ...(from.value || to.value ? financePeriod(from.value, to.value) : {}) }; await load() } catch (e) { error.value = loyaltyFailure(e) }
}
async function open(id: string) { if (frozen.value) return; selected.value = id; detail.value = undefined; note.value = ''; await load() }
function issue() {
 const body = { orderKind: orderKind.value, orderId: orderId.value.trim() }
 if (!uuidValid(body.orderId)) { error.value = tr('訂單編號須為小寫 UUID。'); return }
 begin(tr('補開模擬發票'), requestId => issueInvoice({ requestId, ...body }), result => { if (has('finance.invoices.detail')) selected.value = (result as Invoice).id })
}
function change(action: 'void' | 'allowance') {
 const d = detail.value; if (!d) return
 const reason = note.value.trim(), amountTwd = amount.value
 if (!reason || reason.length > 500) { error.value = tr('請填寫 1–500 字原因。'); return }
 if (action === 'allowance' && (!Number.isSafeInteger(amountTwd) || amountTwd < 1 || amountTwd > Math.min(100000000000, d.amountTwd - d.allowanceTwd))) { error.value = tr('折讓需為正整數，且不得超過發票剩餘金額與單次金額上限。'); return }
 if (!window.confirm(action === 'void' ? tr('確認作廢這張模擬發票？') : tr('確認模擬折讓 {value}？', { value: String((money(amountTwd)) ?? '') }))) return
 const id = d.id, body = { expectedVersion: d.version, note: reason }
 begin(action === 'void' ? tr('作廢模擬發票') : tr('模擬折讓'), requestId => action === 'void' ? voidInvoice(id, { requestId, ...body }) : allowInvoice(id, { requestId, ...body, amountTwd }))
}
onMounted(load)
</script>
<template><section class="phase9"><h1>{{ tr('發票管理') }} <span class="mock-badge">{{ tr('模擬') }}</span></h1><p>{{ tr('模擬發票，非政府核發電子發票。最近 500 筆；不會開立正式發票或辦理實際退款。') }}</p><p v-if="error" class="error" role="alert">{{ error }}</p><p v-if="notice" class="success" role="status">{{ notice }}</p><p v-if="busy" role="status">{{ tr('處理中…') }}</p><button :disabled="frozen" @click="load">{{ tr("重新載入") }}</button><template v-if="pending"><p>{{ tr('未確認操作：{value} · {requestId}。表單已鎖定。', { value: toDisplayString(tr(pending.label)), requestId: toDisplayString(pending.requestId) }) }}</p><button :disabled="busy" @click="execute">{{ tr('重試原操作') }}</button></template>
 <form @submit.prevent="search"><fieldset :disabled="frozen"><legend>{{ tr('搜尋模擬發票') }}</legend><label>{{ tr('狀態') }}<select v-model="status"><option value="">{{ tr('全部') }}</option><option value="ISSUED">{{ tr('已開立') }}</option><option value="VOIDED">{{ tr('已作廢') }}</option></select></label><label>{{ tr('搜尋號碼、訂單或買受人') }}<input v-model="q" type="search" maxlength="120"></label><label>{{ tr('開立起始時間（台北）') }}<input v-model="from" type="datetime-local"></label><label>{{ tr('結束時間（不含）') }}<input v-model="to" type="datetime-local"></label><button type="submit">{{ tr("搜尋") }}</button></fieldset></form>
 <form v-if="has('finance.invoices.issue')" @submit.prevent="issue"><fieldset :disabled="frozen || !ready"><legend>{{ tr('手動補開模擬發票') }}</legend><p>{{ tr('只接受已全額付款訂單；同張訂單僅開一張。') }}</p><label>{{ tr('訂單類型') }}<select v-model="orderKind"><option value="STOCK">{{ tr('現貨') }}</option><option value="PREORDER">{{ tr('預購') }}</option></select></label><label>{{ tr('訂單 UUID') }}<input v-model="orderId" required maxlength="36"></label><button type="submit">{{ tr('補開模擬發票') }}</button></fieldset></form>
 <div v-if="ready" class="table-scroll"><table><thead><tr><th>{{ tr('模擬號碼') }}</th><th>{{ tr('訂單') }}</th><th>{{ tr('狀態') }}</th><th>{{ tr('總額／稅額／折讓') }}</th><th>{{ tr('開立時間') }}</th><th>{{ tr('操作') }}</th></tr></thead><tbody><tr v-for="i in rows" :key="i.id"><td><span class="mock-badge">{{ tr('模擬') }}</span> {{ i.number }}</td><td>{{ i.orderKind === 'STOCK' ? tr('現貨') : tr('預購') }}<br>{{ i.orderId }}</td><td>{{ tr(financeStatus(i.status)) }}</td><td>{{ money(i.amountTwd) }}<br>{{ tr('稅 {taxTwd}', { taxTwd: toDisplayString(money(i.taxTwd)) }) }}<br>{{ tr('折讓 {allowanceTwd}', { allowanceTwd: toDisplayString(money(i.allowanceTwd)) }) }}</td><td>{{ loyaltyTime(i.issuedAt) }}</td><td><button v-if="has('finance.invoices.detail')" :disabled="frozen" @click="open(i.id)">{{ tr('詳情') }}</button></td></tr><tr v-if="!rows.length"><td colspan="6"><EmptyState compact>{{ tr('沒有符合條件的模擬發票。') }}</EmptyState></td></tr></tbody></table></div>
 <section v-if="ready && detail"><h2>{{ tr('模擬發票詳情') }}</h2><InvoiceRecord :invoice="detail" staff /><p>{{ tr('版本 {version} · 編號 {id}', { version: toDisplayString(detail.version), id: toDisplayString(detail.id) }) }}</p><p v-if="detail.voidReason">{{ tr('作廢原因：{voidReason}', { voidReason: toDisplayString(detail.voidReason) }) }}</p><fieldset v-if="detail.status === 'ISSUED' && (has('finance.invoices.void') || has('finance.invoices.allowance'))" :disabled="frozen"><legend>{{ tr('作廢／折讓（模擬）') }}</legend><label>{{ tr('原因（必填）') }}<textarea v-model="note" maxlength="500" required rows="3" /></label><button v-if="has('finance.invoices.void')" :disabled="!note.trim() || detail.allowanceTwd !== 0" @click="change('void')">{{ tr('作廢模擬發票') }}</button><label v-if="has('finance.invoices.allowance')">{{ tr('折讓金額（TWD 整數）') }}<input v-model.number="amount" type="number" min="1" :max="Math.min(100000000000, detail.amountTwd - detail.allowanceTwd)" step="1" required></label><button v-if="has('finance.invoices.allowance')" :disabled="!note.trim() || detail.allowanceTwd >= detail.amountTwd" @click="change('allowance')">{{ tr('新增模擬折讓') }}</button><p>{{ tr('已有折讓不可作廢；折讓加總不得超過含稅總額。') }}</p></fieldset></section>
</section></template>
