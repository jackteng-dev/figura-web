<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'

import { computed, onMounted, ref } from 'vue'
import { fulfillmentBatches, fulfillmentDetail, createFulfillmentBatch, changeBatchStatus, batchPickList, batchLabelsUrl, batchExportUrl, shipmentExceptions, createShipmentException, resolveShipmentException, type FulfillmentBatch, type BatchDetail, type PickList, type ShipmentException, type ExceptionType, type BatchStatus } from '@/api/fulfillmentBatches'
import { shipments, shipmentDetail, type Shipment } from '@/api/shipping'
import { financeStatus, uuidValid } from '@/utils/finance'
import { loyaltyTime, loyaltyFailure } from '@/utils/loyalty'
import { useFinanceAction } from './useFinanceAction'
import './finance.css'
const rows = ref<FulfillmentBatch[]>([]), selected = ref(''), detail = ref<BatchDetail>(), pick = ref<PickList>()
const candidates = ref<Shipment[]>([]), checked = ref<string[]>([]), page = ref(1), total = ref(0), candidateReady = ref(false), candidateError = ref('')
const exceptions = ref<ShipmentException[]>([]), exceptionReady = ref(false), exceptionError = ref(''), exceptionFilter = ref('')
const exceptionId = ref(''), exceptionShipment = ref<Shipment>(), exceptionType = ref<ExceptionType>('OTHER'), exceptionNote = ref(''), resolutionNotes = ref<Record<string, string>>({})
const pickError = ref('')
const { busy, ready, error, notice, pending, frozen, has, load, begin, execute } = useFinanceAction(async () => {
 rows.value = await fulfillmentBatches()
 detail.value = selected.value && has('fulfillment.batches.detail') ? await fulfillmentDetail(selected.value) : undefined
 await Promise.all([readCandidates(), readExceptions(), readPick()])
 if (exceptionId.value && has('shipments.detail')) {
  try { exceptionShipment.value = (await shipmentDetail(exceptionId.value)).shipment } catch { exceptionShipment.value = undefined }
 }
})
const pendingShipments = computed(() => candidates.value.filter(s => s.status === 'READY' && !s.heldAt && !s.mergedInto))
const filteredExceptions = computed(() => exceptions.value.filter(e => !exceptionFilter.value || e.status === exceptionFilter.value))
async function readCandidates() {
 candidateReady.value = false; candidateError.value = ''
 if (!has('shipments.read')) return
 try { const result = await shipments(page.value); candidates.value = result.items; total.value = result.total; checked.value = []; candidateReady.value = true } catch (e) { candidateError.value = loyaltyFailure(e) }
}
async function readExceptions() {
 exceptionReady.value = false; exceptionError.value = ''
 if (!has('fulfillment.exceptions.list')) return
 try { exceptions.value = await shipmentExceptions(); exceptionReady.value = true } catch (e) { exceptionError.value = loyaltyFailure(e) }
}
async function readPick() {
 pick.value = undefined; pickError.value = ''
 if (!selected.value || !has('fulfillment.batches.pick')) return
 try { pick.value = await batchPickList(selected.value) } catch (e) { pickError.value = loyaltyFailure(e) }
}
async function open(id: string) { if (frozen.value) return; selected.value = id; detail.value = undefined; await load() }
async function nextPage(next: number) { if (frozen.value) return; page.value = next; await load() }
function create() {
 const shipmentIds = [...checked.value]
 if (!shipmentIds.length || shipmentIds.length > 200 || new Set(shipmentIds).size !== shipmentIds.length || shipmentIds.some(id => !uuidValid(id))) { error.value = tr('請選擇 1–200 張不同的待出貨單。'); return }
 begin(tr('建立模擬出貨批次'), requestId => createFulfillmentBatch({ requestId, shipmentIds }), current => { if (has('fulfillment.batches.detail') || has('fulfillment.batches.pick')) selected.value = (current as BatchDetail).id })
}
function statusChange(status: Exclude<BatchStatus, 'OPEN'>) {
 const d = detail.value; if (!d || !window.confirm(tr('確認批次改為「{value}」？{value2}', { value: String((financeStatus(status)) ?? ''), value2: String((status === 'SHIPPED' ? tr('這會對所有出貨單執行模擬出貨。') : '') ?? '') }))) return
 const id = d.id, expectedVersion = d.version
 begin(tr('變更模擬出貨批次'), requestId => changeBatchStatus(id, { requestId, expectedVersion, status }))
}
async function inspectShipment() {
 if (frozen.value) return
 const id = exceptionId.value.trim(); exceptionShipment.value = undefined
 if (!uuidValid(id)) { error.value = tr('請輸入小寫出貨單 UUID。'); return }
 busy.value = true; error.value = ''
 try { exceptionShipment.value = (await shipmentDetail(id)).shipment; exceptionId.value = id } catch (e) { error.value = loyaltyFailure(e) } finally { busy.value = false }
}
function exceptionCreate() {
 const s = exceptionShipment.value
 if (!s || s.id !== exceptionId.value.trim()) { error.value = tr('請先讀取並核對出貨單最新版本。'); return }
 const body = { shipmentId: s.id, expectedVersion: s.version, type: exceptionType.value, note: exceptionNote.value.trim() }
 if (!body.note || body.note.length > 500) { error.value = tr('請填寫 1–500 字例外說明。'); return }
 begin(tr('建立物流例外'), requestId => createShipmentException({ requestId, ...body }), () => { exceptionNote.value = ''; exceptionShipment.value = undefined })
}
function resolve(id: string, expectedVersion: number) {
 const note = (resolutionNotes.value[id] || '').trim(); if (!note || note.length > 500) { error.value = tr('請填寫 1–500 字處理原因。'); return }
 begin(tr('處理物流例外'), requestId => resolveShipmentException(id, { requestId, expectedVersion, note }))
}
onMounted(load)
</script>
<template><section class="phase9"><h1>{{ tr('出貨作業') }} <span class="mock-badge">{{ tr('模擬') }}</span></h1><p>{{ tr('批次、揀貨清單與標籤均為模擬。非真實寄送或託運單。批次與例外顯示最近 500 筆。') }}</p><p v-if="error" class="error" role="alert">{{ error }}</p><p v-if="notice" class="success" role="status">{{ notice }}</p><p v-if="busy" role="status">{{ tr('處理中…') }}</p><button :disabled="frozen" @click="load">{{ tr("重新載入") }}</button><template v-if="pending"><p>{{ tr('未確認操作：{value} · {requestId}。表單與選取已鎖定。', { value: toDisplayString(tr(pending.label)), requestId: toDisplayString(pending.requestId) }) }}</p><button :disabled="busy" @click="execute">{{ tr('重試原操作') }}</button></template>
 <section v-if="has('fulfillment.batches.create')"><h2>{{ tr('建立模擬出貨批次') }}</h2><p>{{ tr('僅能選取待出貨、未暫存且未合併的出貨單。每張單只能加入一個進行中的批次，每批最多 200 張。') }}</p><p v-if="!has('shipments.read')">{{ tr('需要出貨單讀取權限才能選取待出貨單。') }}</p><p v-if="candidateError" role="alert" class="error">{{ tr('出貨單讀取失敗：{candidateError}', { candidateError: toDisplayString(candidateError) }) }}</p>
 <template v-if="candidateReady"><fieldset :disabled="frozen || !ready"><legend>{{ tr('選取本頁待出貨單') }}</legend><label v-for="s in pendingShipments" :key="s.id"><span><input v-model="checked" type="checkbox" :value="s.id"> {{ s.id }}</span>{{ s.methodName }} · {{ s.destination.recipientName }} · {{ s.orders.map(o => o.title).join('、') }}</label><p v-if="!pendingShipments.length">{{ page * 20 < total ? tr('本頁沒有可出貨的出貨單，請翻頁核對。') : tr('目前這頁沒有符合條件的出貨單。') }}</p><button :disabled="!checked.length" @click="create">{{ tr('建立模擬批次（{length} 張）', { length: toDisplayString(checked.length) }) }}</button></fieldset><nav class="actions" :aria-label="tr('待出貨單分頁')"><button :disabled="frozen || page <= 1" @click="nextPage(page - 1)">{{ tr("上一頁") }}</button><span>{{ tr('第 {page} 頁 · 全部 {total} 張（每頁 20 張，依可出貨條件篩選）', { page: toDisplayString(page), total: toDisplayString(total) }) }}</span><button :disabled="frozen || page * 20 >= total" @click="nextPage(page + 1)">{{ tr("下一頁") }}</button></nav></template></section>
 <template v-if="ready"><h2>{{ tr('模擬出貨批次') }}</h2><div class="table-scroll"><table><thead><tr><th>{{ tr('批次') }}</th><th>{{ tr('狀態') }}</th><th>{{ tr('建立時間') }}</th><th>{{ tr('操作') }}</th></tr></thead><tbody><tr v-for="b in rows" :key="b.id"><td><span class="mock-badge">{{ tr('模擬') }}</span> {{ b.id }}</td><td>{{ b.status === 'OPEN' ? tr('待揀貨') : tr(financeStatus(b.status)) }}</td><td>{{ loyaltyTime(b.createdAt) }}</td><td><button v-if="has('fulfillment.batches.detail') || has('fulfillment.batches.pick')" :disabled="frozen" @click="open(b.id)">{{ tr('查看') }}</button></td></tr><tr v-if="!rows.length"><td colspan="4"><EmptyState compact>{{ tr('尚無批次。') }}</EmptyState></td></tr></tbody></table></div></template>
 <section v-if="ready && selected"><h2>{{ tr('模擬批次詳情') }}</h2><p>{{ selected }}</p><div class="actions"><a v-if="has('fulfillment.batches.labels')" :href="batchLabelsUrl(selected)" target="_blank" rel="noopener">{{ tr('新分頁開啟模擬標籤 HTML ↗') }}</a><a v-if="has('fulfillment.batches.export')" :href="batchExportUrl(selected)" target="_blank" rel="noopener">{{ tr('匯出模擬出貨 CSV ↗') }}</a></div>
 <template v-if="detail"><p>{{ tr('狀態：{status} · 版本 {version}', { status: toDisplayString(detail.status === 'OPEN' ? tr('待揀貨') : tr(financeStatus(detail.status))), version: toDisplayString(detail.version) }) }}</p><fieldset v-if="has('fulfillment.batches.status')" :disabled="frozen"><legend>{{ tr('批次狀態') }}</legend><button v-if="detail.status === 'OPEN'" @click="statusChange('PICKING')">{{ tr('開始揀貨') }}</button><button v-if="detail.status === 'PICKING' && has('shipments.ship.mock')" @click="statusChange('SHIPPED')">{{ tr('整批模擬出貨') }}</button><button v-if="detail.status === 'OPEN' || detail.status === 'PICKING'" @click="statusChange('CANCELLED')">{{ tr('取消批次') }}</button></fieldset><h3>{{ tr('模擬出貨單') }}</h3><ul><li v-for="s in detail.shipments" :key="s.id">{{ s.id }} · {{ tr(financeStatus(s.status)) }} · {{ s.methodName }} · {{ s.destination.recipientName }} · {{ s.trackingNumber || tr('尚無貨件號') }}</li></ul><h3>{{ tr('模擬操作紀錄') }}</h3><ul><li v-for="a in detail.audit" :key="a.requestId">{{ loyaltyTime(a.createdAt) }} · {{ a.actorUsername }} · {{ a.note }} · {{ a.requestId }}</li></ul></template>
 <p v-if="pickError" role="alert" class="error">{{ tr('揀貨清單讀取失敗：{pickError}', { pickError: toDisplayString(pickError) }) }}</p><template v-if="pick"><h3><span class="mock-badge">{{ tr('模擬') }}</span> {{ tr('SKU 彙總揀貨清單') }}</h3><div class="table-scroll"><table><thead><tr><th>SKU</th><th>{{ tr('商品／規格') }}</th><th>{{ tr('數量') }}</th></tr></thead><tbody><tr v-for="s in pick.skus" :key="s.skuId"><td>{{ s.skuCode }}<br>{{ s.skuId }}</td><td>{{ s.title }} · {{ s.label }}</td><td>{{ s.quantity }}</td></tr><tr v-if="!pick.skus.length"><td colspan="3"><EmptyState compact>{{ tr('沒有可揀貨商品。') }}</EmptyState></td></tr></tbody></table></div><h3>{{ tr('模擬逐張揀貨明細') }}</h3><section v-for="s in pick.shipments" :key="s.shipmentId"><h4>{{ tr('出貨單 {shipmentId}', { shipmentId: toDisplayString(s.shipmentId) }) }}</h4><ul><li v-for="(line, i) in s.items" :key="i">{{ line.skuCode }} · {{ line.title }} · {{ line.label }} × {{ line.quantity }} · {{ line.orderKind === 'STOCK' ? tr('現貨') : tr('預購') }} {{ line.orderId }}</li></ul></section></template></section>
 <section v-if="has('fulfillment.exceptions.create')"><h2>{{ tr('建立模擬物流例外') }}</h2><fieldset :disabled="frozen || !ready"><legend>{{ tr('核對出貨單版本') }}</legend><label>{{ tr('出貨單 UUID') }}<input v-model="exceptionId" maxlength="36" @input="exceptionShipment = undefined"></label><button v-if="has('shipments.detail')" @click="inspectShipment">{{ tr('讀取出貨單') }}</button><p v-else>{{ tr('需要出貨單詳情權限才能核對最新版本。') }}</p><p v-if="exceptionShipment">{{ tr('{id} · {status} · 版本 {version}', { id: toDisplayString(exceptionShipment.id), status: toDisplayString(tr(financeStatus(exceptionShipment.status))), version: toDisplayString(exceptionShipment.version) }) }}</p></fieldset><form v-if="exceptionShipment" @submit.prevent="exceptionCreate"><fieldset :disabled="frozen || !ready"><legend>{{ tr('例外內容') }}</legend><label>{{ tr('類型') }}<select v-model="exceptionType"><option v-for="t in (['DAMAGED','LOST','RETURNED','ADDRESS','OTHER'] as const)" :key="t" :value="t">{{ tr(financeStatus(t)) }}</option></select></label><label>{{ tr('說明（必填）') }}<textarea v-model="exceptionNote" maxlength="500" required rows="3" /></label><button type="submit">{{ tr('建立模擬例外') }}</button></fieldset></form></section>
 <section v-if="has('fulfillment.exceptions.list')"><h2>{{ tr('模擬物流例外') }}</h2><p v-if="exceptionError" class="error" role="alert">{{ tr('例外列表讀取失敗：{exceptionError}', { exceptionError: toDisplayString(exceptionError) }) }}</p><label>{{ tr('處理狀態') }}<select v-model="exceptionFilter" :disabled="frozen"><option value="">{{ tr('全部') }}</option><option value="OPEN">{{ tr('待處理') }}</option><option value="RESOLVED">{{ tr('已處理') }}</option></select></label><div v-if="exceptionReady" class="table-scroll"><table><thead><tr><th>{{ tr('出貨單／例外') }}</th><th>{{ tr('類型') }}</th><th>{{ tr('狀態') }}</th><th>{{ tr('說明／處理') }}</th></tr></thead><tbody><tr v-for="e in filteredExceptions" :key="e.id"><td><span class="mock-badge">{{ tr('模擬') }}</span> {{ e.shipmentId }}<br>{{ e.id }}</td><td>{{ tr(financeStatus(e.type)) }}</td><td>{{ tr(financeStatus(e.status)) }}<br>{{ loyaltyTime(e.createdAt) }}</td><td>{{ e.note }}<form v-if="has('fulfillment.exceptions.resolve') && e.status === 'OPEN'" @submit.prevent="resolve(e.id, e.version)"><label>{{ tr('處理原因（必填）') }}<textarea v-model="resolutionNotes[e.id]" maxlength="500" required :disabled="frozen || !ready" rows="2" /></label><button :disabled="frozen || !ready">{{ tr('標記已處理') }}</button></form><p v-else>{{ e.resolutionNote || '—' }} · {{ loyaltyTime(e.resolvedAt) }}</p></td></tr><tr v-if="!filteredExceptions.length"><td colspan="4"><EmptyState compact>{{ tr('沒有符合條件的例外。') }}</EmptyState></td></tr></tbody></table></div></section>
</section></template>
