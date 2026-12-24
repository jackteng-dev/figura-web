<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import TranslatedText from '@/components/TranslatedText.vue'
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'
import { computed, onMounted, ref } from 'vue'
import * as stock from '@/api/stock'
import { useUserInfoStore } from '@/stores/userInfo'
import { canPoAction, costText, stockLabel, uuidPattern } from '@/utils/stock'
import { loyaltyFailure, loyaltyTime } from '@/utils/loyalty'
import { useFinanceAction } from './useFinanceAction'
import StockActionStatus from './StockActionStatus.vue'
import StockTable from './StockTable.vue'
import StockPositionFields from './StockPositionFields.vue'
import './finance.css'
const user = useUserInfoStore()
const orders = ref<stock.PurchaseOrder[]>([]), requests = ref<stock.PurchaseRequest[]>([]), openLines = ref<stock.OpenLine[]>([])
const suppliers = ref<stock.Supplier[]>([]), warehouses = ref<stock.Warehouse[]>([]), receiptRows = ref<stock.Receipt[]>([])
const selected = ref(''), detail = ref<stock.PoDetail>(), history = ref<stock.PoHistory[]>([]), receiptId = ref(''), receiptDetail = ref<stock.ReceiptDetail>()
const request = ref({ skuId: '', qty: 1, reason: '' }), requestId = ref(''), convertSupplier = ref(''), convertCost = ref(0), convertDate = ref('')
const note = ref(''), editing = ref(false), editId = ref(''), editVersion = ref(0), poSupplier = ref(''), expectedAt = ref(''), poNote = ref('')
const poLines = ref<stock.PoLineWrite[]>([{ skuId: '', qty: 1, unitCost: 0, preorderBatchId: null }])
const receiptWarehouse = ref(''), receiptNote = ref(''), receiptLines = ref<(stock.ReceiptLineWrite & { skuId: string; remaining: number })[]>([])
const returnLine = ref(''), returnQty = ref(1), returnNote = ref(''), returnFrom = ref<stock.Position>({ warehouseId: '', locationId: null }), returnBalance = ref<stock.Balances>(), returnSku = ref('')
const amount = ref(1), paidAt = ref(''), paymentNote = ref('')
const { busy, ready, error, notice, pending, frozen, has, load, begin, execute } = useFinanceAction(async () => {
 detail.value = undefined; history.value = []; receiptLines.value = []; receiptDetail.value = undefined; returnBalance.value = undefined; returnSku.value = ''
 orders.value = has('purchasing.orders.list') ? await stock.purchaseOrders() : []
 requests.value = has('purchasing.requests.list') ? await stock.purchaseRequests() : []
 openLines.value = has('purchasing.open-lines') ? await stock.openLines() : []
 suppliers.value = has('purchasing.suppliers.list') ? await stock.suppliers() : []
 warehouses.value = has('stock.warehouses.list') ? await stock.warehouses() : []
 receiptRows.value = has('purchasing.receipts.list') ? await stock.receipts() : []
 if (selected.value && has('purchasing.orders.detail')) {
  detail.value = await stock.purchaseOrder(selected.value)
  receiptLines.value = detail.value.lines.filter(l => l.qty > l.received + l.short).map(l => ({ poLineId: l.id, skuId: l.skuId, remaining: l.qty - l.received - l.short, accepted: 0, defective: 0, shortQty: 0, locationId: null }))
 }
 if (selected.value && has('purchasing.orders.history')) history.value = await stock.orderHistory(selected.value)
 if (receiptId.value && has('purchasing.receipts.detail')) receiptDetail.value = await stock.receipt(receiptId.value)
}, { confirmation: "已確認。" })
const selectedRequest = computed(() => requests.value.find(r => r.id === requestId.value))
const selectedReturnLine = computed(() => detail.value?.lines.find(l => l.id === returnLine.value))
const mayReceive = computed(() => detail.value && ['APPROVED','PARTIAL'].includes(detail.value.status))
const mayReturn = computed(() => detail.value && ['PARTIAL','RECEIVED'].includes(detail.value.status))
const editorCurrent = computed(() => !editId.value || (detail.value?.id === editId.value && detail.value.version === editVersion.value && detail.value.status === 'DRAFT'))
async function open(id: string) { if (frozen.value) return; selected.value = id; editing.value = false; returnLine.value = ''; await load() }
async function openReceipt(id: string) { if (frozen.value) return; receiptId.value = id; await load() }
function editOrder(d?: stock.PoDetail) {
 if (frozen.value) return
 editing.value = true; editId.value = d?.id || ''; editVersion.value = d?.version ?? 0; poSupplier.value = d?.supplierId || ''; expectedAt.value = d?.expectedAt || ''; poNote.value = ''
 poLines.value = d ? d.lines.map(l => ({ skuId: l.skuId, qty: l.qty, unitCost: l.unitCost, preorderBatchId: l.preorderBatchId })) : [{ skuId: '', qty: 1, unitCost: 0, preorderBatchId: null }]
}
function createRequest() {
 const body = { skuId: request.value.skuId.trim(), qty: request.value.qty, reason: request.value.reason.trim() }
 begin(tr('建立採購需求'), requestId => stock.createRequest({ requestId, ...body }))
}
function requestCommand(action: 'reject' | 'convert') {
 const r = selectedRequest.value, n = note.value.trim(); if (!r || r.status !== 'OPEN') return
 if (!n) { error.value = tr('請填寫需求處理原因。'); return }
 const id = r.id, base = { expectedVersion: r.version, note: n }
 if (action === 'reject') { begin(tr('拒絕採購需求'), requestId => stock.rejectRequest(id, { requestId, ...base })); return }
 const body = { ...base, supplierId: convertSupplier.value, unitCost: convertCost.value, expectedAt: convertDate.value }
 begin(tr('需求轉採購草稿'), requestId => stock.convertRequest(id, { requestId, ...body }), current => { if (has('purchasing.orders.detail')) selected.value = (current as stock.PoDetail).id })
}
function saveOrder() {
 if (!editorCurrent.value) { error.value = tr('草稿已變更，請重新開啟編輯並核對。'); return }
 const id = editId.value, body = { expectedVersion: editVersion.value, supplierId: poSupplier.value, expectedAt: expectedAt.value, note: poNote.value.trim(), lines: poLines.value.map(l => ({ skuId: l.skuId.trim(), qty: l.qty, unitCost: l.unitCost, preorderBatchId: l.preorderBatchId?.trim() || null })) }
 begin(id ? tr('編輯採購草稿') : tr('建立採購草稿'), requestId => id ? stock.updatePurchaseOrder(id, { requestId, ...body }) : stock.createPurchaseOrder({ requestId, ...body }), current => { editing.value = false; if (has('purchasing.orders.detail')) selected.value = (current as stock.PoDetail).id })
}
function command(action: stock.PoAction) {
 const d = detail.value, n = note.value.trim(); if (!d || !canPoAction(d, action, user.info?.id)) return
 if (!n) { error.value = tr('請填寫採購操作原因。'); return }
 const label = ({ submit: '送審採購單', approve: '審核採購單', cancel: '取消採購單', close: '採購結案' })[action]
 if (!window.confirm(tr('確認{label}？審核者必須與建立者不同。', { label: String((label) ?? '') }))) return
 const id = d.id, body = { expectedVersion: d.version, note: n }
 begin(label, requestId => stock.purchaseOrderCommand(id, action, { requestId, ...body }))
}
function receive() {
 const d = detail.value; if (!d) return
 const lines = receiptLines.value.filter(l => l.accepted + l.defective + l.shortQty > 0).map(l => ({ poLineId: l.poLineId, accepted: l.accepted, defective: l.defective, shortQty: l.shortQty, locationId: l.locationId?.trim() || null }))
 if (!lines.length) { error.value = tr('請至少填寫一筆良品、瑕疵或短缺數量。'); return }
 if (receiptLines.value.some(l => l.accepted + l.defective + l.shortQty > l.remaining)) { error.value = tr('本次良品、瑕疵與短缺合計不可超過未到量。'); return }
 const body = { poId: d.id, expectedVersion: d.version, warehouseId: receiptWarehouse.value, lines, note: receiptNote.value.trim() }
 begin(tr('分批收貨'), requestId => stock.receive({ requestId, ...body }))
}
async function inspectReturn() {
 const line = selectedReturnLine.value; if (!line || frozen.value || !has('stock.balances')) return
 busy.value = true; error.value = ''; returnBalance.value = undefined; returnSku.value = ''
 try { const value = await stock.balances({ sku: line.skuId }); returnBalance.value = value; returnSku.value = line.skuId } catch (e) { error.value = loyaltyFailure(e) } finally { busy.value = false }
}
function purchaseReturn() {
 const d = detail.value, l = selectedReturnLine.value, inv = returnBalance.value?.inventory
 if (!d || !l || !inv || returnSku.value !== l.skuId) { error.value = tr('請先讀取退貨 SKU 目前庫存版本。'); return }
 if (!window.confirm(tr('確認採購退貨？將扣除所選倉庫的原採購批次庫存；付款僅保留紀錄，不會自動退款。'))) return
 const body = { poLineId: l.id, expectedVersion: d.version, inventoryVersion: inv.version, from: { ...returnFrom.value }, qty: returnQty.value, note: returnNote.value.trim() }
 begin(tr('採購退貨'), requestId => stock.purchaseReturn({ requestId, ...body }))
}
function payment() {
 const d = detail.value; if (!d) return
 if (!paidAt.value || !Number.isFinite(Date.parse(paidAt.value + ':00+08:00'))) { error.value = tr('請填寫有效付款紀錄時間。'); return }
 const body = { poId: d.id, expectedVersion: d.version, amount: amount.value, paidAt: paidAt.value + ':00+08:00', note: paymentNote.value.trim() }
 begin(tr('供應商付款紀錄（僅紀錄，不實際付款）'), requestId => stock.supplierPayment({ requestId, ...body }))
}
const actions: { key: stock.PoAction; label: string }[] = [{ key: 'submit', label: '送審' }, { key: 'approve', label: '審核' }, { key: 'cancel', label: '取消' }, { key: 'close', label: '結案' }]
onMounted(load)
</script>
<template><section class="phase9"><h1>{{ tr('採購作業') }}</h1><p><TranslatedText :source="'採購需求、四眼審核、分批收貨與採購退貨。供應商付款{paymentNotice}；不會進行轉帳。需求、採購單、收貨單各顯示最近 200 筆。'"><template #paymentNotice><strong>{{ tr('僅紀錄，不實際付款') }}</strong></template></TranslatedText></p><StockActionStatus :busy="busy" :frozen="frozen" :error="error" :notice="notice" :pending="pending" @reload="load" @retry="execute" />
 <section v-if="has('purchasing.requests.list') || has('purchasing.requests.create')"><h2>{{ tr('採購需求') }}</h2><form v-if="has('purchasing.requests.create')" @submit.prevent="createRequest"><fieldset :disabled="frozen || !ready"><legend>{{ tr('建立需求') }}</legend><label>SKU UUID<input v-model="request.skuId" :pattern="uuidPattern" required></label><label>{{ tr('數量') }}<input v-model.number="request.qty" type="number" min="1" max="1000000" required></label><label>{{ tr('原因') }}<textarea v-model="request.reason" required maxlength="500" /></label><button>{{ tr('建立需求') }}</button></fieldset></form>
 <div v-if="ready && has('purchasing.requests.list')" class="table-scroll"><table><thead><tr><th>{{ tr('需求／SKU') }}</th><th>{{ tr('數量／原因') }}</th><th>{{ tr('狀態／採購單') }}</th><th>{{ tr('操作') }}</th></tr></thead><tbody><tr v-for="r in requests" :key="r.id"><td>{{ r.id }}<br>{{ r.skuId }}</td><td>{{ r.qty }} · {{ r.reason }}</td><td>{{ tr(stockLabel(r.status)) }} · v{{ r.version }}<br>{{ r.poId || '—' }}</td><td><button v-if="r.status === 'OPEN' && (has('purchasing.requests.reject') || has('purchasing.requests.convert'))" :disabled="frozen" @click="requestId = r.id">{{ tr('處理需求') }}</button></td></tr><tr v-if="!requests.length"><td colspan="4"><EmptyState compact>{{ tr('尚無需求。') }}</EmptyState></td></tr></tbody></table></div>
 <template v-if="ready && selectedRequest?.status === 'OPEN'"><p>{{ tr('處理需求 {id} · v{version} · {skuId} × {qty}', { id: toDisplayString(selectedRequest.id), version: toDisplayString(selectedRequest.version), skuId: toDisplayString(selectedRequest.skuId), qty: toDisplayString(selectedRequest.qty) }) }}</p><label>{{ tr('需求處理原因') }}<textarea v-model="note" :disabled="frozen" maxlength="500" /></label><button v-if="has('purchasing.requests.reject')" :disabled="frozen" @click="requestCommand('reject')">{{ tr('拒絕需求') }}</button><form v-if="has('purchasing.requests.convert')" @submit.prevent="requestCommand('convert')"><fieldset :disabled="frozen"><legend>{{ tr('轉為採購草稿') }}</legend><label>{{ tr('供應商') }}<select v-if="suppliers.length" v-model="convertSupplier" required><option value="" disabled>{{ tr('選擇供應商') }}</option><option v-for="s in suppliers.filter(s => s.enabled)" :key="s.id" :value="s.id">{{ s.code }} · {{ s.name }}</option></select><input v-else v-model="convertSupplier" :pattern="uuidPattern" required :placeholder="tr('供應商 UUID')"></label><label>{{ tr('單位成本') }}<input v-model.number="convertCost" type="number" min="0" max="100000000" required></label><label>{{ tr('預計到貨日') }}<input v-model="convertDate" type="date" required></label><button>{{ tr('轉採購單') }}</button></fieldset></form></template></section>
 <h2>{{ tr('採購單') }}</h2><button v-if="has('purchasing.orders.create')" :disabled="frozen || !ready" @click="editOrder()">{{ tr('建立採購草稿') }}</button><div v-if="ready" class="table-scroll"><table><thead><tr><th>{{ tr('採購單／供應商') }}</th><th>{{ tr('狀態／預計到貨') }}</th><th>{{ tr('建立者／付款紀錄') }}</th><th>{{ tr('操作') }}</th></tr></thead><tbody><tr v-for="o in orders" :key="o.id"><td>{{ o.id }}<br>{{ suppliers.find(s => s.id === o.supplierId)?.name || o.supplierId }}</td><td>{{ tr(stockLabel(o.status)) }} · v{{ o.version }}<br>{{ o.expectedAt }}</td><td>{{ tr('員工 {createdBy}', { createdBy: toDisplayString(o.createdBy) }) }}<br>{{ tr(costText(o.paidTwd)) }} · {{ tr(stockLabel(o.paymentStatus)) }}</td><td><button v-if="has('purchasing.orders.detail') || has('purchasing.orders.history')" :disabled="frozen" @click="open(o.id)">{{ tr('詳情') }}</button></td></tr><tr v-if="!orders.length"><td colspan="4"><EmptyState compact>{{ tr('尚無採購單。') }}</EmptyState></td></tr></tbody></table></div>
 <form v-if="editing && (editId ? has('purchasing.orders.update') : has('purchasing.orders.create'))" @submit.prevent="saveOrder"><fieldset :disabled="frozen || !ready || !editorCurrent"><legend>{{ editId ? tr('編輯草稿 v{version}', { version: editVersion }) : tr('建立採購草稿') }}</legend><label>{{ tr('供應商') }}<select v-if="suppliers.length" v-model="poSupplier" required><option value="" disabled>{{ tr('選擇供應商') }}</option><option v-for="s in suppliers.filter(s => s.enabled)" :key="s.id" :value="s.id">{{ s.code }} · {{ s.name }}</option></select><input v-else v-model="poSupplier" :pattern="uuidPattern" required :placeholder="tr('供應商 UUID')"></label><label>{{ tr('預計到貨日') }}<input v-model="expectedAt" type="date" required></label><label>{{ tr('變更原因') }}<textarea v-model="poNote" required maxlength="500" /></label><fieldset v-for="(l, i) in poLines" :key="i"><legend>{{ tr('採購明細 {value}', { value: toDisplayString(i + 1) }) }}</legend><label>SKU UUID<input v-model="l.skuId" :pattern="uuidPattern" required></label><label>{{ tr('訂購量') }}<input v-model.number="l.qty" type="number" min="1" max="1000000" required></label><label>{{ tr('單位成本') }}<input v-model.number="l.unitCost" type="number" min="0" max="100000000" required></label><label>{{ tr('預購批次 UUID（選填）') }}<input v-model="l.preorderBatchId" :pattern="uuidPattern"></label><button type="button" :disabled="poLines.length === 1" @click="poLines.splice(i, 1)">{{ tr('移除明細') }}</button></fieldset><button type="button" :disabled="poLines.length >= 200" @click="poLines.push({skuId:'',qty:1,unitCost:0,preorderBatchId:null})">{{ tr('新增明細') }}</button><button>{{ tr('儲存草稿') }}</button></fieldset><p v-if="!editorCurrent">{{ tr('草稿版本或狀態已變更，請在詳情重新開啟編輯並核對。') }}</p></form>
 <section v-if="ready && detail"><h2>{{ tr('採購詳情') }}</h2><p>{{ tr('{id} · {status} · v{version} · 建立者 {createdBy} · 審核者 {value}', { id: toDisplayString(detail.id), status: toDisplayString(tr(stockLabel(detail.status))), version: toDisplayString(detail.version), createdBy: toDisplayString(detail.createdBy), value: toDisplayString(detail.approvedBy ?? tr('尚未審核')) }) }}</p><p><strong>{{ tr('審核者必須與建立者不同。') }}</strong>{{ tr('已記錄付款 {paidTwd} / 應付 {payableTwd} · 超付 {overpaidTwd}（僅紀錄，不實際付款）。退貨後若有超付，請人工核對。', { paidTwd: toDisplayString(tr(costText(detail.paidTwd))), payableTwd: toDisplayString(tr(costText(detail.payableTwd))), overpaidTwd: toDisplayString(tr(costText(detail.overpaidTwd))) }) }}</p><StockTable :rows="detail.lines" :columns="[{key:'id',label:'明細編號'},{key:'skuId',label:'SKU'},{key:'qty',label:'訂購量'},{key:'unitCost',label:'單位成本',kind:'cost'},{key:'received',label:'已收貨'},{key:'accepted',label:'良品'},{key:'defective',label:'瑕疵'},{key:'short',label:'短缺'},{key:'returned',label:'已退貨'},{key:'preorderBatchId',label:'預購批次'}]" />
 <button v-if="has('purchasing.orders.update') && detail.status === 'DRAFT'" :disabled="frozen" @click="editOrder(detail)">{{ tr('編輯此草稿') }}</button><fieldset :disabled="frozen"><legend>{{ tr('採購狀態') }}</legend><label>{{ tr('操作原因') }}<textarea v-model="note" maxlength="500" /></label><template v-for="a in actions" :key="a.key"><button v-if="has('purchasing.orders.' + a.key) && canPoAction(detail, a.key, user.info?.id)" @click="command(a.key)">{{ a.label }}</button></template></fieldset>
 <form v-if="mayReceive && has('purchasing.receipts.create')" @submit.prevent="receive"><fieldset :disabled="frozen"><legend>{{ tr('分批收貨') }}</legend><p>{{ tr('良品進所選可售倉；瑕疵自動進 QUARANTINE。短缺量會結清該數量，三者合計不可超過未到量。全零的明細不送出。') }}</p><label>{{ tr('目標可售倉') }}<select v-if="warehouses.length" v-model="receiptWarehouse" required><option value="" disabled>{{ tr('選擇倉庫') }}</option><option v-for="w in warehouses.filter(w => w.enabled && w.type === 'SELLABLE')" :key="w.id" :value="w.id">{{ w.code }} · {{ w.name }}</option></select><input v-else v-model="receiptWarehouse" :pattern="uuidPattern" required :placeholder="tr('倉庫 UUID')"></label><label>{{ tr('收貨原因') }}<textarea v-model="receiptNote" required maxlength="500" /></label><fieldset v-for="l in receiptLines" :key="l.poLineId"><legend>{{ tr('{skuId} · 未到 {remaining}', { skuId: toDisplayString(l.skuId), remaining: toDisplayString(l.remaining) }) }}</legend><label>{{ tr('良品') }}<input v-model.number="l.accepted" type="number" min="0" :max="l.remaining" required></label><label>{{ tr('瑕疵') }}<input v-model.number="l.defective" type="number" min="0" :max="l.remaining" required></label><label>{{ tr('短缺') }}<input v-model.number="l.shortQty" type="number" min="0" :max="l.remaining" required></label><label>{{ tr('良品儲位 UUID（選填）') }}<input v-model="l.locationId" :pattern="uuidPattern"></label></fieldset><button>{{ tr('確認本次收貨') }}</button></fieldset></form>
 <form v-if="mayReturn && has('purchasing.returns.create')" @submit.prevent="purchaseReturn"><fieldset :disabled="frozen"><legend>{{ tr('採購退貨') }}</legend><label>{{ tr('已收貨明細') }}<select v-model="returnLine" required @change="returnBalance = undefined; returnSku = ''"><option value="" disabled>{{ tr('選擇明細') }}</option><option v-for="l in detail.lines.filter(l => l.received > l.returned)" :key="l.id" :value="l.id">{{ tr('{skuId} · 可退上限 {returned}', { skuId: toDisplayString(l.skuId), returned: toDisplayString(l.received - l.returned) }) }}</option></select></label><button v-if="has('stock.balances')" type="button" :disabled="!returnLine" @click="inspectReturn">{{ tr('讀取 SKU 庫存與版本') }}</button><p v-else>{{ tr('需要多倉庫存讀取權限才能核對退貨庫存版本。') }}</p><StockPositionFields v-model="returnFrom" :warehouses="warehouses.filter(w => w.type !== 'SCRAP')" :label="tr('退貨來源')" /><label>{{ tr('數量') }}<input v-model.number="returnQty" type="number" min="1" :max="selectedReturnLine ? selectedReturnLine.received - selectedReturnLine.returned : 1000000" required></label><label>{{ tr('原因') }}<textarea v-model="returnNote" required maxlength="500" /></label><p v-if="returnBalance?.inventory">{{ tr('SKU {returnSku} · 庫存 v{version} · 可售 {available} · 保留 {reserved}', { returnSku: toDisplayString(returnSku), version: toDisplayString(returnBalance.inventory.version), available: toDisplayString(returnBalance.inventory.available), reserved: toDisplayString(returnBalance.inventory.reserved) }) }}</p><StockTable v-if="returnBalance" :rows="returnBalance.balances" :columns="[{key:'warehouseCode',label:'倉庫'},{key:'locationCode',label:'儲位'},{key:'onHand',label:'庫存'}]" /><button :disabled="!returnBalance?.inventory">{{ tr('確認採購退貨') }}</button></fieldset></form>
 <form v-if="has('purchasing.payments.create') && ['APPROVED','PARTIAL','RECEIVED','CLOSED'].includes(detail.status)" @submit.prevent="payment"><fieldset :disabled="frozen"><legend>{{ tr('供應商付款紀錄：僅紀錄，不實際付款') }}</legend><label>{{ tr('金額（整數 TWD）') }}<input v-model.number="amount" type="number" min="1" :max="Math.max(0, detail.payableTwd - detail.paidTwd)" required></label><label>{{ tr('付款紀錄時間（台北）') }}<input v-model="paidAt" type="datetime-local" required></label><label>{{ tr('原因') }}<textarea v-model="paymentNote" required maxlength="500" /></label><button :disabled="detail.paidTwd >= detail.payableTwd">{{ tr('新增付款紀錄（不實際付款）') }}</button></fieldset></form>
 <h3>{{ tr('付款紀錄（僅紀錄，不實際付款）') }}</h3><StockTable :rows="detail.payments" :columns="[{key:'id',label:'編號'},{key:'amount',label:'金額',kind:'cost'},{key:'paidAt',label:'紀錄付款時間',kind:'time'},{key:'note',label:'說明'},{key:'requestId',label:'操作編號'}]" /><h3>{{ tr('採購退貨紀錄') }}</h3><StockTable :rows="detail.returns" :columns="[{key:'id',label:'編號'},{key:'poLineId',label:'採購明細'},{key:'warehouseId',label:'來源倉'},{key:'locationId',label:'來源儲位'},{key:'qty',label:'數量'},{key:'note',label:'原因'},{key:'requestId',label:'操作編號'}]" /><h3>{{ tr('此單收貨紀錄') }}</h3><ul><li v-for="r in detail.receipts" :key="r.id">{{ r.id }} · {{ loyaltyTime(r.createdAt) }} · {{ r.note }}<button v-if="has('purchasing.receipts.detail')" :disabled="frozen" @click="openReceipt(r.id)">{{ tr('收貨明細') }}</button></li></ul></section>
 <section v-if="ready && selected && has('purchasing.orders.history')"><h2>{{ tr('採購變更歷程') }}</h2><EmptyState v-if="!history.length" compact>{{ tr('尚無歷程。') }}</EmptyState><article v-for="h in history" :key="h.id"><h3>{{ h.action }} · {{ loyaltyTime(h.createdAt) }}</h3><p>{{ tr('員工 {actorId} · {note} · {requestId}', { actorId: toDisplayString(h.actorId), note: toDisplayString(h.note), requestId: toDisplayString(h.requestId) }) }}</p><details><summary>{{ tr('查看修改前後快照') }}</summary><h4>{{ tr('修改前') }}</h4><pre>{{ typeof h.beforeSnapshot === 'string' ? h.beforeSnapshot : JSON.stringify(h.beforeSnapshot, null, 2) }}</pre><h4>{{ tr('修改後') }}</h4><pre>{{ typeof h.afterSnapshot === 'string' ? h.afterSnapshot : JSON.stringify(h.afterSnapshot, null, 2) }}</pre></details></article></section>
 <section v-if="ready && has('purchasing.receipts.list')"><h2>{{ tr('收貨單') }}</h2><div class="table-scroll"><table><thead><tr><th>{{ tr('收貨單／採購單') }}</th><th>{{ tr('倉庫／原因') }}</th><th>{{ tr('操作') }}</th></tr></thead><tbody><tr v-for="r in receiptRows" :key="r.id"><td>{{ r.id }}<br>{{ r.poId }}</td><td>{{ r.warehouseId }} · {{ r.note }}</td><td><button v-if="has('purchasing.receipts.detail')" :disabled="frozen" @click="openReceipt(r.id)">{{ tr('收貨詳情') }}</button></td></tr><tr v-if="!receiptRows.length"><td colspan="3"><EmptyState compact>{{ tr('尚無收貨單。') }}</EmptyState></td></tr></tbody></table></div></section><section v-if="ready && receiptDetail"><h2>{{ tr('收貨詳情 {id}', { id: toDisplayString(receiptDetail.id) }) }}</h2><p>{{ tr('採購單 {poId} · 倉庫 {warehouseId} · {note}', { poId: toDisplayString(receiptDetail.poId), warehouseId: toDisplayString(receiptDetail.warehouseId), note: toDisplayString(receiptDetail.note) }) }}</p><StockTable :rows="receiptDetail.lines" :columns="[{key:'poLineId',label:'採購明細'},{key:'locationId',label:'良品儲位'},{key:'accepted',label:'良品'},{key:'defective',label:'瑕疵'},{key:'short',label:'短缺'}]" /></section>
 <section v-if="ready && has('purchasing.open-lines')"><h2>{{ tr('未到貨追蹤（最多 500 筆）') }}</h2><StockTable :rows="openLines" :columns="[{key:'poId',label:'採購單'},{key:'skuId',label:'SKU'},{key:'supplierId',label:'供應商'},{key:'status',label:'狀態',kind:'status'},{key:'expectedAt',label:'預計到貨日'},{key:'openQty',label:'未到量'},{key:'overdue',label:'逾期',kind:'boolean'}]" /></section>
</section></template>
