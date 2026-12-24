<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'
import { onMounted, ref } from 'vue'
import * as stock from '@/api/stock'
import { stockLabel, uuidPattern } from '@/utils/stock'
import { useFinanceAction } from './useFinanceAction'
import StockActionStatus from './StockActionStatus.vue'
import './finance.css'
const rows = ref<stock.Stocktake[]>([]), detail = ref<stock.StocktakeDetail>(), selected = ref(''), warehouses = ref<stock.Warehouse[]>([])
const warehouse = ref(''), lines = ref([{ skuId: '', locationId: '' }]), counts = ref<Record<string, number | ''>>({}), note = ref('')
const { busy, ready, error, notice, pending, frozen, has, load, begin, execute } = useFinanceAction(async () => {
 detail.value = undefined; counts.value = {}
 rows.value = has('stock.stocktakes.list') ? await stock.stocktakes() : []
 warehouses.value = has('stock.warehouses.list') ? await stock.warehouses() : []
 if (selected.value && has('stock.stocktakes.detail')) {
  detail.value = await stock.stocktake(selected.value)
  for (const l of detail.value.lines) counts.value[l.id] = l.countedQty ?? ''
 }
}, { confirmation: "已確認。" })
async function open(id: string) { if (frozen.value) return; selected.value = id; note.value = ''; await load() }
function create() {
 const body = { warehouseId: warehouse.value, lines: lines.value.map(l => ({ skuId: l.skuId.trim(), locationId: l.locationId.trim() || null })) }
 begin(tr('建立盤點單'), requestId => stock.createStocktake({ requestId, ...body }), current => { if (has('stock.stocktakes.detail')) selected.value = (current as stock.Stocktake).id })
}
function save() {
 const d = detail.value; if (!d) return
 const lines = d.lines.filter(l => counts.value[l.id] !== '' && counts.value[l.id] !== undefined).map(l => ({ lineId: l.id, countedQty: Number(counts.value[l.id]) }))
 if (!lines.length) { error.value = tr('請至少填寫一筆實盤數量。'); return }
 const id = d.id, expectedVersion = d.version
 begin(tr('儲存盤點數'), requestId => stock.saveCounts(id, { requestId, expectedVersion, lines }))
}
function command(action: stock.TakeAction) {
 const d = detail.value, n = note.value.trim(); if (!d) return
 if (!n) { error.value = tr('請填寫操作原因。'); return }
 if (action === 'post' && !window.confirm(tr('過帳會依目前庫存與實盤差額調整庫存，確認？'))) return
 if (action === 'cancel' && !window.confirm(tr('確認取消盤點單？'))) return
 const id = d.id, body = { expectedVersion: d.version, note: n }
 begin(({ count: '完成盤點', post: '盤點過帳', cancel: '取消盤點' })[action], requestId => stock.stocktakeCommand(id, action, { requestId, ...body }))
}
onMounted(load)
</script>
<template><section class="phase9"><h1>{{ tr('庫存盤點') }}</h1><p>{{ tr('建立時保存預期數量；過帳以當下數量計算差額，期間異動另行標示。一般員工僅可填數與完成盤點，不可過帳。') }}</p><StockActionStatus :busy="busy" :frozen="frozen" :error="error" :notice="notice" :pending="pending" @reload="load" @retry="execute" />
 <form v-if="has('stock.stocktakes.create')" @submit.prevent="create"><fieldset :disabled="frozen || !ready"><legend>{{ tr('建立盤點單') }}</legend><label>{{ tr('倉庫') }}<select v-if="warehouses.length" v-model="warehouse" required><option value="" disabled>{{ tr('選擇倉庫') }}</option><option v-for="w in warehouses.filter(w => w.enabled && w.type !== 'SCRAP')" :key="w.id" :value="w.id">{{ w.code }} · {{ w.name }}</option></select><input v-else v-model="warehouse" :pattern="uuidPattern" :placeholder="tr('倉庫 UUID')" required></label><fieldset v-for="(l, i) in lines" :key="i"><legend>{{ tr('明細 {value}', { value: toDisplayString(i + 1) }) }}</legend><label>SKU UUID<input v-model="l.skuId" :pattern="uuidPattern" required></label><label>{{ tr('儲位 UUID（選填）') }}<input v-model="l.locationId" :pattern="uuidPattern"></label><button type="button" :disabled="lines.length === 1" @click="lines.splice(i, 1)">{{ tr('移除明細') }}</button></fieldset><button type="button" :disabled="lines.length >= 200" @click="lines.push({skuId:'',locationId:''})">{{ tr('新增明細') }}</button><button>{{ tr('建立盤點單') }}</button></fieldset></form>
 <template v-if="ready"><h2>{{ tr('盤點單（最近 200 筆）') }}</h2><div class="table-scroll"><table><thead><tr><th>{{ tr('編號／倉庫') }}</th><th>{{ tr('狀態／版本') }}</th><th>{{ tr('操作') }}</th></tr></thead><tbody><tr v-for="r in rows" :key="r.id"><td>{{ r.id }}<br>{{ r.warehouseId }}</td><td>{{ tr(stockLabel(r.status)) }} · v{{ r.version }}</td><td><button v-if="has('stock.stocktakes.detail')" :disabled="frozen" @click="open(r.id)">{{ tr('詳情／填數') }}</button></td></tr><tr v-if="!rows.length"><td colspan="3"><EmptyState compact>{{ tr('尚無盤點單。') }}</EmptyState></td></tr></tbody></table></div></template>
 <section v-if="ready && detail"><h2>{{ tr('盤點詳情') }}</h2><p>{{ detail.id }} · {{ tr(stockLabel(detail.status)) }} · v{{ detail.version }}</p><form @submit.prevent="save"><fieldset :disabled="frozen || detail.status !== 'OPEN' || !has('stock.stocktakes.lines')"><legend>{{ tr('實盤數量（先儲存，再完成盤點）') }}</legend><div class="table-scroll"><table><thead><tr><th>{{ tr('SKU／儲位') }}</th><th>{{ tr('建立時預期') }}</th><th>{{ tr('實盤') }}</th><th>{{ tr('與預期差額') }}</th><th>{{ tr('過帳時數量／差額') }}</th><th>{{ tr('期間有異動') }}</th></tr></thead><tbody><tr v-for="l in detail.lines" :key="l.id"><td>{{ l.skuId }}<br>{{ l.locationId || tr('無儲位') }}</td><td>{{ l.systemQty }}</td><td><input v-if="detail.status === 'OPEN' && has('stock.stocktakes.lines')" v-model.number="counts[l.id]" type="number" min="0" max="1000000" step="1" :aria-label="tr('{skuId} 實盤數量', { skuId: l.skuId })"><span v-else>{{ l.countedQty ?? tr('尚未盤點') }}</span></td><td>{{ counts[l.id] === '' || counts[l.id] === undefined ? '—' : Number(counts[l.id]) - l.systemQty }}</td><td>{{ l.postingQty ?? '—' }} / {{ l.postedDelta ?? '—' }}</td><td>{{ l.interveningMovement ? tr('是，請核對異動歷史') : tr('否') }}</td></tr></tbody></table></div><button v-if="has('stock.stocktakes.lines') && detail.status === 'OPEN'">{{ tr('儲存實盤數') }}</button></fieldset></form><fieldset :disabled="frozen"><legend>{{ tr('盤點狀態') }}</legend><label>{{ tr('操作原因') }}<textarea v-model="note" maxlength="500" /></label><button v-if="has('stock.stocktakes.count') && detail.status === 'OPEN'" :disabled="detail.lines.some(l => l.countedQty === null)" @click="command('count')">{{ tr('完成盤點（使用已儲存數量）') }}</button><button v-if="has('stock.stocktakes.post') && detail.status === 'COUNTED'" @click="command('post')">{{ tr('過帳調整庫存') }}</button><button v-if="has('stock.stocktakes.cancel') && ['OPEN','COUNTED'].includes(detail.status)" @click="command('cancel')">{{ tr('取消盤點') }}</button></fieldset></section>
</section></template>
