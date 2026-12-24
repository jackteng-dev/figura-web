<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'

import { computed, onMounted, ref } from 'vue'
import { adminProducts } from '@/api/catalog'
import * as stock from '@/api/stock'
import { costText, stockLabel, uuidPattern } from '@/utils/stock'
import { useFinanceAction } from './useFinanceAction'
import StockActionStatus from './StockActionStatus.vue'
import StockTable from './StockTable.vue'
import StockPositionFields from './StockPositionFields.vue'
import './finance.css'
const warehouses = ref<stock.Warehouse[]>([]), locations = ref<stock.Location[]>([]), balances = ref<stock.Balances>(), movements = ref<stock.Movement[]>([]), suggestions = ref<stock.LowStock[]>([])
const suggestionPage = ref(0)
const sku = ref(''), warehouse = ref(''), loadedSku = ref('')
const warehouseEdit = ref<stock.Warehouse>(), warehouseForm = ref({ code: '', name: '', type: 'SELLABLE' as stock.WarehouseType, enabled: true })
const locationEdit = ref<stock.Location>(), locationCode = ref(''), locationEnabled = ref(true)
const action = ref<stock.MoveAction>('transfers'), qty = ref(1), note = ref(''), disableNote = ref('')
const from = ref<stock.Position>({ warehouseId: '', locationId: null }), to = ref<stock.Position>({ warehouseId: '', locationId: null })
const policyVersion = ref(0), safety = ref(0), reorder = ref(0), reorderQty = ref(0)
const { busy, ready, error, notice, pending, frozen, has, load, begin, execute } = useFinanceAction(async () => {
 balances.value = undefined; loadedSku.value = ''; movements.value = []; suggestions.value = []; suggestionPage.value = 0
 warehouses.value = has('stock.warehouses.list') ? await stock.warehouses() : []
 locations.value = warehouse.value && has('stock.locations.list') ? await stock.locations(warehouse.value) : []
 if (has('stock.balances')) { balances.value = await stock.balances({ sku: sku.value.trim() || undefined, warehouse: warehouse.value || undefined }); loadedSku.value = sku.value.trim() }
 if (has('stock.movements')) movements.value = await stock.movements(loadedSku.value || undefined)
 if (has('stock.low-stock')) suggestions.value = await stock.lowStock()
}, { confirmation: "已確認。" })
const inventory = computed(() => balances.value?.inventory)
// The balances API returns SKU IDs. Resolve names only from data this user can read.
const catalogNames = ref(new Map<string, string>())
const skuNames = computed(() => {
 const names = new Map(catalogNames.value)
 for (const row of suggestions.value) names.set(row.skuId, row.title + ' · ' + row.label)
 return names
})
const nameQuery = ref(''), readingNames = ref(false), nameError = ref('')
const catalogPage = ref(0), moreNames = ref(true)
const matches = computed(() => {
 const query = nameQuery.value.trim().toLocaleLowerCase()
 if (!query) return []
 return [...skuNames.value].filter(([, name]) => name.toLocaleLowerCase().includes(query))
})
async function moreProducts() {
 if (readingNames.value || !has('catalog.read.list') || !moreNames.value || frozen.value) return
 readingNames.value = true
 nameError.value = ''
 try {
  const result = await adminProducts(catalogPage.value + 1)
  for (const item of result.items) {
   for (const variant of item.skus ?? []) {
    if (variant.id) catalogNames.value.set(variant.id, item.title + ' · ' + variant.label + ' · ' + variant.code)
   }
  }
  catalogPage.value++
  moreNames.value = result.items.length > 0 && catalogPage.value * result.pageSize < result.total
 } catch { nameError.value = tr('無法載入商品，請稍後再試。') }
 finally { readingNames.value = false }
}
function selectSku(id: string) {
 if (frozen.value) return
 sku.value = id
 nameQuery.value = ''
 void load()
}
const visibleSuggestions = computed(() => suggestions.value.slice(suggestionPage.value * 8, (suggestionPage.value + 1) * 8))
const skuReady = computed(() => ready.value && !!inventory.value && !!loadedSku.value && loadedSku.value === sku.value.trim())
function editWarehouse(w?: stock.Warehouse) {
 if (frozen.value) return
 setWarehouse(w)
}
function setWarehouse(w?: stock.Warehouse) {
 warehouseEdit.value = w
 warehouseForm.value = w ? { code: w.code, name: w.name, type: w.type, enabled: !!w.enabled } : { code: '', name: '', type: 'SELLABLE', enabled: true }
}
function saveWarehouse() {
 const id = warehouseEdit.value?.id, body = { expectedVersion: warehouseEdit.value?.version ?? 0, ...warehouseForm.value }
 begin(id ? tr('編輯倉庫') : tr('建立倉庫'), requestId => id ? stock.updateWarehouse(id, { requestId, ...body }) : stock.createWarehouse({ requestId, ...body }), () => setWarehouse())
}
function disableWarehouse(w: stock.Warehouse) {
 const body = reason(w.version, disableNote.value); if (!body || !window.confirm(tr('停用倉庫 {code}？', { code: String((w.code) ?? '') }))) return
 const id = w.id; begin(tr('停用倉庫'), requestId => stock.disableWarehouse(id, { requestId, ...body }))
}
async function chooseWarehouse(id: string) {
 if (frozen.value) return
 warehouse.value = id; locationEdit.value = undefined; locationCode.value = ''; locationEnabled.value = true; await load()
}
function editLocation(l?: stock.Location) { if (frozen.value) return; setLocation(l) }
function setLocation(l?: stock.Location) { locationEdit.value = l; locationCode.value = l?.code || ''; locationEnabled.value = l ? !!l.enabled : true }
function saveLocation() {
 const id = locationEdit.value?.id, body = { expectedVersion: locationEdit.value?.version ?? 0, warehouseId: warehouse.value, code: locationCode.value, enabled: locationEnabled.value }
 begin(id ? tr('編輯儲位') : tr('建立儲位'), requestId => id ? stock.updateLocation(id, { requestId, ...body }) : stock.createLocation({ requestId, ...body }), () => setLocation())
}
function disableLocation(l: stock.Location) {
 const body = reason(l.version, disableNote.value); if (!body || !window.confirm(tr('停用儲位 {code}？', { code: String((l.code) ?? '') }))) return
 const id = l.id; begin(tr('停用儲位'), requestId => stock.disableLocation(id, { requestId, ...body }))
}
function reason(expectedVersion: number, text = note.value) {
 const n = text.trim(); if (!n || n.length > 500) { error.value = tr('請先填寫 1–500 字操作原因。'); return }
 return { expectedVersion, note: n }
}
function initialize() {
 if (!skuReady.value || !inventory.value) return
 const body = reason(inventory.value.version); if (!body || !window.confirm(tr('將此 SKU 現有實體可售數量初始化至 MAIN，確認？'))) return
 const skuId = loadedSku.value; begin(tr('初始化至 MAIN'), requestId => stock.initialize({ requestId, skuId, ...body }))
}
function move() {
 if (!skuReady.value || !inventory.value) return
 const base = reason(inventory.value.version); if (!base) return
 const kind = action.value, body = { ...base, skuId: loadedSku.value, from: { ...from.value }, to: { ...to.value }, qty: qty.value }
 if (kind === 'scrap' && !window.confirm(tr('報廢後不可直接復活，確認數量與倉別？'))) return
 begin(({ transfers: '調撥', quarantine: '隔離', release: '解除隔離', scrap: '報廢' })[kind], requestId => stock.move(kind, { requestId, ...body }))
}
function useSuggestion(row: stock.LowStock) {
 if (frozen.value) return
 sku.value = row.skuId; policyVersion.value = row.policyVersion; safety.value = row.safetyStock; reorder.value = row.reorderPoint; reorderQty.value = row.reorderQty; void load()
}
function policy() {
 if (!skuReady.value) return
 const skuId = loadedSku.value, body = { expectedVersion: policyVersion.value, safetyStock: safety.value, reorderPoint: reorder.value, reorderQty: reorderQty.value }
 begin(tr('更新庫存政策'), requestId => stock.savePolicy(skuId, { requestId, ...body }), current => { policyVersion.value = (current as stock.Policy).version })
}
onMounted(load)
</script>
<template><section class="phase9"><h1>{{ tr('多倉庫存管理') }}</h1><p>{{ tr('可售量與保留量以 SKU 庫存為準；隔離倉、報廢倉不計入可售量。列表最多 500 筆。') }}</p>
 <StockActionStatus :busy="busy" :frozen="frozen" :error="error" :notice="notice" :pending="pending" @reload="load" @retry="execute" />
 <details v-if="has('catalog.read.list') || skuNames.size" class="sku-picker">
  <summary>{{ tr('依商品名稱或款式找庫存') }}</summary>
  <label>{{ tr('搜尋已載入的商品與款式') }}<input v-model="nameQuery" type="search" :disabled="frozen"></label>
  <p>{{ tr('已載入 {count} 個款式', { count: skuNames.size }) }}</p>
  <button v-if="moreNames && has('catalog.read.list')" type="button" :disabled="frozen || readingNames" @click="moreProducts">
   <LoadingSkeleton v-if="readingNames" inline /><template v-else>{{ tr('載入更多商品') }}</template>
  </button>
  <p v-if="nameError" role="alert">{{ nameError }}</p>
  <EmptyState v-if="nameQuery.trim() && !matches.length && !readingNames" compact>{{ tr('已載入的商品沒有符合結果。') }}</EmptyState>
  <ul><li v-for="[id, name] in matches" :key="id"><button type="button" :disabled="frozen" @click="selectSku(id)">{{ name }} · {{ id.slice(0,8) }}</button></li></ul>
 </details>
 <form @submit.prevent="load"><fieldset :disabled="frozen"><legend>{{ tr('庫存查詢') }}</legend><label>{{ tr('款式編號（留空查全部）') }}<input v-model="sku" :pattern="uuidPattern" @input="balances = undefined"></label><label>{{ tr('倉庫') }}<select v-if="warehouses.length" :value="warehouse" @change="chooseWarehouse(($event.target as HTMLSelectElement).value)"><option value="">{{ tr('全部') }}</option><option v-for="w in warehouses" :key="w.id" :value="w.id">{{ w.code }} · {{ w.name }}</option></select><input v-else v-model="warehouse" :pattern="uuidPattern" :placeholder="tr('倉庫 UUID（選填）')"></label><button>{{ tr("查詢") }}</button></fieldset></form>
 <template v-if="ready && balances"><h2>{{ tr('各倉／儲位結存') }}</h2><p v-if="inventory">{{ tr('SKU {loadedSku} · 已初始化：{value} · 平均成本 {avgCost} · 實體可售 {quantity} · 保留 {reserved} · 可售 {available} · 庫存版本 {version}', { loadedSku: toDisplayString(loadedSku), value: toDisplayString(balances.initialized ? tr('是') : tr('否')), avgCost: toDisplayString(tr(costText(balances.avgCost))), quantity: toDisplayString(inventory.quantity), reserved: toDisplayString(inventory.reserved), available: toDisplayString(inventory.available), version: toDisplayString(inventory.version) }) }}</p>
 <StockTable :sku-names="skuNames" :rows="balances.balances" :columns="[{key:'skuId',label:'SKU'},{key:'warehouseCode',label:'倉庫'},{key:'type',label:'類型',kind:'status'},{key:'locationCode',label:'儲位'},{key:'onHand',label:'實體數量'},{key:'version',label:'結存版本'}]" /></template>
 <form v-if="has('stock.initialize') || has('stock.transfers') || has('stock.quarantine') || has('stock.release') || has('stock.scrap')" @submit.prevent="move"><fieldset :disabled="frozen || !skuReady"><legend>{{ tr('庫存操作（先查詢單一 SKU）') }}</legend><label>{{ tr('操作原因') }}<textarea v-model="note" required maxlength="500" /></label><button v-if="has('stock.initialize') && balances && !balances.initialized" type="button" @click="initialize">{{ tr('初始化 SKU 至 MAIN') }}</button><label>{{ tr('類型') }}<select v-model="action"><option v-if="has('stock.transfers')" value="transfers">{{ tr('調撥') }}</option><option v-if="has('stock.quarantine')" value="quarantine">{{ tr('隔離') }}</option><option v-if="has('stock.release')" value="release">{{ tr('解除隔離') }}</option><option v-if="has('stock.scrap')" value="scrap">{{ tr('報廢') }}</option></select></label><StockPositionFields v-model="from" :warehouses="warehouses" :label="tr('來源')" /><StockPositionFields v-model="to" :warehouses="warehouses" :label="tr('目標')" /><label>{{ tr('數量') }}<input v-model.number="qty" type="number" min="1" max="1000000" step="1" required></label><button v-if="has('stock.' + action)">{{ tr('確認{value}', { value: toDisplayString(({transfers:tr('調撥'),quarantine:tr('隔離'),release:tr('解除隔離'),scrap:tr('報廢')})[action]) }) }}</button><p>{{ tr('調撥僅限可售倉之間；隔離移至隔離倉，解除隔離移回可售倉，報廢移至報廢倉。儲位 UUID 須屬於所選倉庫。') }}</p></fieldset></form>
 <section v-if="has('stock.warehouses.list')"><h2>{{ tr('倉庫與儲位') }}</h2><p>{{ tr('系統倉 MAIN／QUARANTINE／SCRAP 不可停用；倉庫與儲位有庫存時不可停用。代碼與倉庫類型建立後不可變更。') }}</p><label>{{ tr('停用原因') }}<textarea v-model="disableNote" maxlength="500" :disabled="frozen" /></label><div class="table-scroll"><table class="compact-records"><thead><tr><th>{{ tr('倉庫') }}</th><th>{{ tr('類型／狀態') }}</th><th>{{ tr('操作') }}</th></tr></thead><tbody><tr v-for="w in warehouses" :key="w.id"><td :data-label="tr('倉庫')">{{ w.code }} · {{ w.name }}<br>{{ w.id }} · v{{ w.version }}</td><td :data-label="tr('類型／狀態')">{{ tr(stockLabel(w.type)) }} · {{ w.enabled ? tr('啟用') : tr('停用') }}</td><td :data-label="tr('操作')"><button v-if="has('stock.locations.list')" :disabled="frozen" @click="chooseWarehouse(w.id)">{{ tr('儲位') }}</button><button v-if="has('stock.warehouses.update')" :disabled="frozen" @click="editWarehouse(w)">{{ tr("編輯") }}</button><button v-if="has('stock.warehouses.delete') && !['MAIN','QUARANTINE','SCRAP'].includes(w.code) && w.enabled" :disabled="frozen || !ready" @click="disableWarehouse(w)">{{ tr('停用') }}</button></td></tr></tbody></table></div>
 <button v-if="has('stock.warehouses.create')" :disabled="frozen" @click="editWarehouse()">{{ tr('新增倉庫') }}</button><form v-if="warehouseEdit ? has('stock.warehouses.update') : has('stock.warehouses.create')" @submit.prevent="saveWarehouse"><fieldset :disabled="frozen || !ready"><legend>{{ warehouseEdit ? tr('編輯倉庫 v{version}', { version: warehouseEdit.version }) : tr('新增倉庫') }}</legend><label>{{ tr('代碼') }}<input v-model="warehouseForm.code" pattern="[A-Z0-9_-]{1,32}" required :readonly="!!warehouseEdit"></label><label>{{ tr('名稱') }}<input v-model="warehouseForm.name" maxlength="120" required></label><label>{{ tr('類型') }}<select v-model="warehouseForm.type" :disabled="!!warehouseEdit"><option value="SELLABLE">{{ tr('可售倉') }}</option><option value="QUARANTINE">{{ tr('隔離倉') }}</option><option value="SCRAP">{{ tr('報廢倉') }}</option></select></label><label>{{ tr('啟用') }}<input v-model="warehouseForm.enabled" type="checkbox"></label><button>{{ tr('儲存倉庫') }}</button></fieldset></form>
 <template v-if="warehouse && has('stock.locations.list')"><h3>{{ tr('所選倉庫儲位') }}</h3><div class="table-scroll"><table class="compact-records"><thead><tr><th>{{ tr('儲位') }}</th><th>{{ tr('狀態') }}</th><th>{{ tr('操作') }}</th></tr></thead><tbody><tr v-for="l in locations" :key="l.id"><td :data-label="tr('儲位')">{{ l.code }} · {{ l.id }} · v{{ l.version }}</td><td :data-label="tr('狀態')">{{ l.enabled ? tr('啟用') : tr('停用') }}</td><td :data-label="tr('操作')"><button v-if="has('stock.locations.update')" :disabled="frozen" @click="editLocation(l)">{{ tr("編輯") }}</button><button v-if="has('stock.locations.delete') && l.enabled" :disabled="frozen || !ready" @click="disableLocation(l)">{{ tr('停用') }}</button></td></tr></tbody></table></div><button v-if="has('stock.locations.create')" :disabled="frozen" @click="editLocation()">{{ tr('新增儲位') }}</button><form v-if="locationEdit ? has('stock.locations.update') : has('stock.locations.create')" @submit.prevent="saveLocation"><fieldset :disabled="frozen || !ready"><legend>{{ locationEdit ? tr('編輯儲位 v{version}', { version: locationEdit.version }) : tr('新增儲位') }}</legend><label>{{ tr('代碼') }}<input v-model="locationCode" required pattern="[A-Z0-9_-]{1,32}" :readonly="!!locationEdit"></label><label>{{ tr('啟用') }}<input v-model="locationEnabled" type="checkbox"></label><button>{{ tr('儲存儲位') }}</button></fieldset></form></template></section>
 <section v-if="has('stock.policies.update')"><h2>{{ tr('SKU 庫存政策') }}</h2><p>{{ tr('先查詢 SKU，再從低庫存建議載入政策。非低庫存品項沒有政策讀取 API，請核對既有政策版本後明確輸入；新政策才使用版本 0。409 後須重新核對，禁止直接覆寫。') }}</p><form @submit.prevent="policy"><fieldset :disabled="frozen || !skuReady"><legend>{{ loadedSku || tr('請先查詢 SKU') }}</legend><label>{{ tr('政策版本（非庫存版本）') }}<input v-model.number="policyVersion" type="number" min="0" step="1" required></label><label>{{ tr('安全庫存') }}<input v-model.number="safety" type="number" min="0" max="1000000" required></label><label>{{ tr('補貨點') }}<input v-model.number="reorder" type="number" min="0" max="1000000" required></label><label>{{ tr('補貨量') }}<input v-model.number="reorderQty" type="number" min="0" max="1000000" required></label><button>{{ tr('儲存政策') }}</button></fieldset></form></section>
 <section v-if="ready && has('stock.low-stock')"><h2>{{ tr('低庫存採購建議') }}</h2>
 <nav class="actions" v-if="suggestions.length > 8" :aria-label="tr('低庫存採購建議')">
  <button type="button" :disabled="!suggestionPage" @click="suggestionPage--">{{ tr('上一頁') }}</button>
  <span>{{ suggestionPage + 1 }} / {{ Math.ceil(suggestions.length / 8) }}</span>
  <button type="button" :disabled="(suggestionPage + 1) * 8 >= suggestions.length" @click="suggestionPage++">{{ tr('下一頁') }}</button>
 </nav>
 <div class="table-scroll"><table class="compact-records"><thead><tr><th>{{ tr('SKU／商品') }}</th><th>{{ tr('可售／保留') }}</th><th>{{ tr('安全／補貨點／補貨量') }}</th><th>{{ tr('在途／建議量') }}</th><th>{{ tr('操作') }}</th></tr></thead><tbody><tr v-for="r in visibleSuggestions" :key="r.skuId"><td :data-label="tr('SKU／商品')"><span>{{ r.title }} · {{ r.label }}<br>{{ r.skuId }}</span></td><td :data-label="tr('可售／保留')">{{ r.available }} / {{ r.reserved }}</td><td :data-label="tr('安全／補貨點／補貨量')">{{ tr('{safetyStock} / {reorderPoint} / {reorderQty} · 政策 v{policyVersion}', { safetyStock: toDisplayString(r.safetyStock), reorderPoint: toDisplayString(r.reorderPoint), reorderQty: toDisplayString(r.reorderQty), policyVersion: toDisplayString(r.policyVersion) }) }}</td><td :data-label="tr('在途／建議量')">{{ r.inTransit }} / {{ r.suggestedQty }}</td><td :data-label="tr('操作')"><button :disabled="frozen" @click="useSuggestion(r)">{{ tr('查詢／載入政策') }}</button></td></tr><tr v-if="!suggestions.length"><td colspan="5"><EmptyState compact>{{ tr('沒有低庫存建議。') }}</EmptyState></td></tr></tbody></table></div></section>
 <section v-if="ready && has('stock.movements')"><h2>{{ tr('庫存異動歷史（最近 500 筆）') }}</h2><StockTable :sku-names="skuNames" :rows="movements" :columns="[{key:'createdAt',label:'時間',kind:'time'},{key:'skuId',label:'SKU'},{key:'kind',label:'類型',kind:'status'},{key:'fromWarehouseId',label:'來源倉'},{key:'fromLocationId',label:'來源儲位'},{key:'toWarehouseId',label:'目標倉'},{key:'toLocationId',label:'目標儲位'},{key:'qty',label:'數量'},{key:'unitCost',label:'單位成本',kind:'cost'},{key:'ref',label:'參照'},{key:'requestId',label:'操作編號'}]" /></section>
</section></template>
<style scoped>
.sku-picker { margin:16px 0; border:1px solid #dce2ed; padding:14px; border-radius:10px; }
.sku-picker summary { cursor:pointer; font-weight:700; }
.sku-picker label { margin-top:12px; }
.sku-picker ul { padding:0; list-style:none; max-height:240px; overflow:auto; }
.sku-picker button { text-align:left; overflow-wrap:anywhere; }
</style>
