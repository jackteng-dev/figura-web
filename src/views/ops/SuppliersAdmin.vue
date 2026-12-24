<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'

import { onMounted, ref } from 'vue'
import * as stock from '@/api/stock'
import { costText, rateText, uuidPattern } from '@/utils/stock'
import { useFinanceAction } from './useFinanceAction'
import StockActionStatus from './StockActionStatus.vue'
import './finance.css'
const rows = ref<stock.Supplier[]>([]), selected = ref(''), detail = ref<stock.Supplier>(), stats = ref<stock.SupplierStats>(), items = ref<stock.SupplierItem[]>([])
const empty = () => ({ code: '', name: '', contact: '', phone: '', email: '', paymentTerms: '', leadDays: 0, enabled: true })
const form = ref(empty()), edit = ref<stock.Supplier>(), note = ref('')
const itemEdit = ref<stock.SupplierItem>(), item = ref({ skuId: '', supplierSku: '', unitCost: 0, moq: 1, leadDays: 0 })
const { busy, ready, error, notice, pending, frozen, has, load, begin, execute } = useFinanceAction(async () => {
 detail.value = undefined; stats.value = undefined; items.value = []
 rows.value = has('purchasing.suppliers.list') ? await stock.suppliers() : []
 if (!selected.value) return
 if (has('purchasing.suppliers.detail')) detail.value = await stock.supplier(selected.value)
 if (has('purchasing.suppliers.stats')) stats.value = await stock.supplierStats(selected.value)
 if (has('purchasing.items.list')) items.value = await stock.supplierItems(selected.value)
}, { confirmation: "已確認。" })
async function open(id: string) { if (frozen.value) return; selected.value = id; edit.value = undefined; form.value = empty(); editItem(); await load() }
function editSupplier(s?: stock.Supplier) {
 if (frozen.value) return
 setSupplier(s)
}
function setSupplier(s?: stock.Supplier) {
 edit.value = s; form.value = s ? { code: s.code, name: s.name, contact: s.contact || '', phone: s.phone || '', email: s.email || '', paymentTerms: s.paymentTerms || '', leadDays: s.leadDays, enabled: !!s.enabled } : empty()
}
function save() {
 const f = form.value, id = edit.value?.id
 const body = { expectedVersion: edit.value?.version ?? 0, code: f.code, name: f.name.trim(), contact: f.contact.trim() || null, phone: f.phone.trim() || null, email: f.email.trim() || null, paymentTerms: f.paymentTerms.trim() || null, leadDays: f.leadDays, enabled: f.enabled }
 begin(id ? tr('編輯供應商') : tr('新增供應商'), requestId => id ? stock.updateSupplier(id, { requestId, ...body }) : stock.createSupplier({ requestId, ...body }), () => setSupplier())
}
function disable(s: stock.Supplier) {
 const n = note.value.trim(); if (!n) { error.value = tr('請填寫停用原因。'); return }
 if (!window.confirm(tr('停用供應商 {name}？', { name: String((s.name) ?? '') }))) return
 const id = s.id, body = { expectedVersion: s.version, note: n }
 begin(tr('停用供應商'), requestId => stock.disableSupplier(id, { requestId, ...body }))
}
function editItem(s?: stock.SupplierItem) {
 if (frozen.value) return
 setItem(s)
}
function setItem(s?: stock.SupplierItem) {
 itemEdit.value = s; item.value = s ? { skuId: s.skuId, supplierSku: s.supplierSku, unitCost: s.unitCost, moq: s.moq, leadDays: s.leadDays } : { skuId: '', supplierSku: '', unitCost: 0, moq: 1, leadDays: 0 }
}
function saveItem() {
 const id = selected.value, body = { expectedVersion: itemEdit.value?.version ?? 0, ...item.value }
 begin(tr('儲存供應品項'), requestId => stock.saveSupplierItem(id, { requestId, ...body }), () => setItem())
}
function disableItem(s: stock.SupplierItem) {
 const n = note.value.trim(); if (!n) { error.value = tr('請填寫停用原因。'); return }
 if (!window.confirm(tr('確認停用此供應品項？'))) return
 const id = selected.value, sku = s.skuId, body = { expectedVersion: s.version, note: n }
 begin(tr('停用供應品項'), requestId => stock.disableSupplierItem(id, sku, { requestId, ...body }))
}
onMounted(load)
</script>
<template><section class="phase9"><h1>{{ tr('供應商管理') }}</h1><p>{{ tr('供應商與品項以停用保存歷史。金額為整數 TWD；列表最多 500 筆。') }}</p><StockActionStatus :busy="busy" :frozen="frozen" :error="error" :notice="notice" :pending="pending" @reload="load" @retry="execute" />
 <label v-if="has('purchasing.suppliers.delete') || has('purchasing.items.delete')">{{ tr('停用原因') }}<textarea v-model="note" maxlength="500" :disabled="frozen" /></label>
 <div v-if="ready" class="table-scroll"><table><thead><tr><th>{{ tr('供應商') }}</th><th>{{ tr('聯絡資料') }}</th><th>{{ tr('交期／付款條件') }}</th><th>{{ tr('狀態／操作') }}</th></tr></thead><tbody><tr v-for="s in rows" :key="s.id"><td>{{ s.code }} · {{ s.name }}<br>{{ s.id }} · v{{ s.version }}</td><td>{{ s.contact || '—' }} · {{ s.phone || '—' }}<br>{{ s.email || '—' }}</td><td>{{ tr('{leadDays} 天 · {value}', { leadDays: toDisplayString(s.leadDays), value: toDisplayString(s.paymentTerms || '—') }) }}</td><td>{{ s.enabled ? tr('啟用') : tr('停用') }}<button v-if="has('purchasing.suppliers.detail') || has('purchasing.suppliers.stats') || has('purchasing.items.list')" :disabled="frozen" @click="open(s.id)">{{ tr('詳情／品項') }}</button><button v-if="has('purchasing.suppliers.update')" :disabled="frozen" @click="editSupplier(s)">{{ tr("編輯") }}</button><button v-if="has('purchasing.suppliers.delete') && s.enabled" :disabled="frozen" @click="disable(s)">{{ tr('停用') }}</button></td></tr><tr v-if="!rows.length"><td colspan="4"><EmptyState compact>{{ tr('尚無供應商。') }}</EmptyState></td></tr></tbody></table></div>
 <button v-if="has('purchasing.suppliers.create')" :disabled="frozen" @click="editSupplier()">{{ tr('新增供應商') }}</button><form v-if="edit ? has('purchasing.suppliers.update') : has('purchasing.suppliers.create')" @submit.prevent="save"><fieldset :disabled="frozen || !ready"><legend>{{ edit ? tr('編輯供應商 v{version}', { version: edit.version }) : tr('新增供應商') }}</legend><label>{{ tr('代碼') }}<input v-model="form.code" required pattern="[A-Z0-9_-]{1,32}"></label><label>{{ tr('名稱') }}<input v-model="form.name" required maxlength="120"></label><label>{{ tr('聯絡人') }}<input v-model="form.contact" maxlength="120"></label><label>{{ tr('電話') }}<input v-model="form.phone" maxlength="40"></label><label>Email<input v-model="form.email" type="email" maxlength="254"></label><label>{{ tr('付款條件') }}<input v-model="form.paymentTerms" maxlength="200"></label><label>{{ tr('交期天數') }}<input v-model.number="form.leadDays" type="number" min="0" max="3650" required></label><label>{{ tr('啟用') }}<input v-model="form.enabled" type="checkbox"></label><button>{{ tr('儲存供應商') }}</button></fieldset></form>
 <section v-if="ready && selected"><h2>{{ tr('供應商詳情 {selected}', { selected: toDisplayString(detail?.name || selected) }) }}</h2><p v-if="detail">{{ detail.code }} · {{ detail.contact || '—' }} · {{ detail.phone || '—' }} · {{ detail.email || '—' }} · {{ detail.paymentTerms || '—' }}</p><template v-if="stats"><h3>{{ tr('供應商統計') }}</h3><dl><dt>{{ tr('已收齊採購單') }}</dt><dd>{{ stats.receivedOrders }}</dd><dt>{{ tr('準時率') }}</dt><dd>{{ rateText(stats.onTimeRate) }}</dd><dt>{{ tr('平均交期') }}</dt><dd>{{ tr('{value} 天', { value: toDisplayString(stats.averageLeadDays ?? '—') }) }}</dd><dt>{{ tr('瑕疵率／短缺率') }}</dt><dd>{{ rateText(stats.defectiveRate) }} / {{ rateText(stats.shortRate) }}</dd><dt>{{ tr('採購額／淨採購額') }}</dt><dd>{{ tr(costText(stats.purchaseTwd)) }} / {{ tr(costText(stats.netPurchaseTwd)) }}</dd></dl></template>
 <template v-if="has('purchasing.items.list')"><h3>{{ tr('供應品項') }}</h3><div class="table-scroll"><table><thead><tr><th>{{ tr('SKU／供應商料號') }}</th><th>{{ tr('成本／最小訂購量／交期') }}</th><th>{{ tr('狀態／操作') }}</th></tr></thead><tbody><tr v-for="i in items" :key="i.id"><td>{{ i.skuId }}<br>{{ i.supplierSku }}</td><td>{{ tr('{unitCost} / {moq} 件 / {leadDays} 天 · v{version}', { unitCost: toDisplayString(tr(costText(i.unitCost))), moq: toDisplayString(i.moq), leadDays: toDisplayString(i.leadDays), version: toDisplayString(i.version) }) }}</td><td>{{ i.enabled ? tr('啟用') : tr('停用') }}<button v-if="has('purchasing.items.update')" :disabled="frozen" @click="editItem(i)">{{ tr('編輯／重新啟用') }}</button><button v-if="has('purchasing.items.delete') && i.enabled" :disabled="frozen" @click="disableItem(i)">{{ tr('停用') }}</button></td></tr><tr v-if="!items.length"><td colspan="3"><EmptyState compact>{{ tr('尚無品項。') }}</EmptyState></td></tr></tbody></table></div></template>
 <button v-if="has('purchasing.items.update')" :disabled="frozen" @click="editItem()">{{ tr('新增供應品項') }}</button><form v-if="has('purchasing.items.update')" @submit.prevent="saveItem"><fieldset :disabled="frozen || !ready"><legend>{{ itemEdit ? tr('編輯供應品項 v{version}', { version: itemEdit.version }) : tr('新增供應品項（僅新 SKU 使用版本 0）') }}</legend><label>SKU UUID<input v-model="item.skuId" :pattern="uuidPattern" required :readonly="!!itemEdit"></label><label>{{ tr('供應商料號') }}<input v-model="item.supplierSku" required maxlength="80"></label><label>{{ tr('單位成本') }}<input v-model.number="item.unitCost" type="number" min="0" max="100000000" required></label><label>{{ tr('最小訂購量') }}<input v-model.number="item.moq" type="number" min="1" max="1000000" required></label><label>{{ tr('交期天數') }}<input v-model.number="item.leadDays" type="number" min="0" max="3650" required></label><button>{{ tr('儲存並啟用品項') }}</button></fieldset></form></section>
</section></template>
