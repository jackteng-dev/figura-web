<script setup lang="ts">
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
}, { confirmation: '已確認。' })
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
 begin(id ? '編輯供應商' : '新增供應商', requestId => id ? stock.updateSupplier(id, { requestId, ...body }) : stock.createSupplier({ requestId, ...body }), () => setSupplier())
}
function disable(s: stock.Supplier) {
 const n = note.value.trim(); if (!n) { error.value = '請填寫停用原因。'; return }
 if (!window.confirm(`停用供應商 ${s.name}？`)) return
 const id = s.id, body = { expectedVersion: s.version, note: n }
 begin('停用供應商', requestId => stock.disableSupplier(id, { requestId, ...body }))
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
 begin('儲存供應品項', requestId => stock.saveSupplierItem(id, { requestId, ...body }), () => setItem())
}
function disableItem(s: stock.SupplierItem) {
 const n = note.value.trim(); if (!n) { error.value = '請填寫停用原因。'; return }
 if (!window.confirm('確認停用此供應品項？')) return
 const id = selected.value, sku = s.skuId, body = { expectedVersion: s.version, note: n }
 begin('停用供應品項', requestId => stock.disableSupplierItem(id, sku, { requestId, ...body }))
}
onMounted(load)
</script>
<template><section class="phase9"><h1>供應商管理</h1><p>供應商與品項以停用保存歷史。金額為整數 TWD；列表最多 500 筆。</p><StockActionStatus :busy="busy" :frozen="frozen" :error="error" :notice="notice" :pending="pending" @reload="load" @retry="execute" />
 <label v-if="has('purchasing.suppliers.delete') || has('purchasing.items.delete')">停用原因<textarea v-model="note" maxlength="500" :disabled="frozen" /></label>
 <div v-if="ready" class="table-scroll"><table><thead><tr><th>供應商</th><th>聯絡資料</th><th>交期／付款條件</th><th>狀態／操作</th></tr></thead><tbody><tr v-for="s in rows" :key="s.id"><td>{{ s.code }} · {{ s.name }}<br>{{ s.id }} · v{{ s.version }}</td><td>{{ s.contact || '—' }} · {{ s.phone || '—' }}<br>{{ s.email || '—' }}</td><td>{{ s.leadDays }} 天 · {{ s.paymentTerms || '—' }}</td><td>{{ s.enabled ? '啟用' : '停用' }}<button v-if="has('purchasing.suppliers.detail') || has('purchasing.suppliers.stats') || has('purchasing.items.list')" :disabled="frozen" @click="open(s.id)">詳情／品項</button><button v-if="has('purchasing.suppliers.update')" :disabled="frozen" @click="editSupplier(s)">{{ tr("編輯") }}</button><button v-if="has('purchasing.suppliers.delete') && s.enabled" :disabled="frozen" @click="disable(s)">停用</button></td></tr><tr v-if="!rows.length"><td colspan="4">尚無供應商。</td></tr></tbody></table></div>
 <button v-if="has('purchasing.suppliers.create')" :disabled="frozen" @click="editSupplier()">新增供應商</button><form v-if="edit ? has('purchasing.suppliers.update') : has('purchasing.suppliers.create')" @submit.prevent="save"><fieldset :disabled="frozen || !ready"><legend>{{ edit ? '編輯供應商 v' + edit.version : '新增供應商' }}</legend><label>代碼<input v-model="form.code" required pattern="[A-Z0-9_-]{1,32}"></label><label>名稱<input v-model="form.name" required maxlength="120"></label><label>聯絡人<input v-model="form.contact" maxlength="120"></label><label>電話<input v-model="form.phone" maxlength="40"></label><label>Email<input v-model="form.email" type="email" maxlength="254"></label><label>付款條件<input v-model="form.paymentTerms" maxlength="200"></label><label>交期天數<input v-model.number="form.leadDays" type="number" min="0" max="3650" required></label><label>啟用<input v-model="form.enabled" type="checkbox"></label><button>儲存供應商</button></fieldset></form>
 <section v-if="ready && selected"><h2>供應商詳情 {{ detail?.name || selected }}</h2><p v-if="detail">{{ detail.code }} · {{ detail.contact || '—' }} · {{ detail.phone || '—' }} · {{ detail.email || '—' }} · {{ detail.paymentTerms || '—' }}</p><template v-if="stats"><h3>供應商統計</h3><dl><dt>已收齊採購單</dt><dd>{{ stats.receivedOrders }}</dd><dt>準時率</dt><dd>{{ rateText(stats.onTimeRate) }}</dd><dt>平均交期</dt><dd>{{ stats.averageLeadDays ?? '—' }} 天</dd><dt>瑕疵率／短缺率</dt><dd>{{ rateText(stats.defectiveRate) }} / {{ rateText(stats.shortRate) }}</dd><dt>採購額／淨採購額</dt><dd>{{ costText(stats.purchaseTwd) }} / {{ costText(stats.netPurchaseTwd) }}</dd></dl></template>
 <template v-if="has('purchasing.items.list')"><h3>供應品項</h3><div class="table-scroll"><table><thead><tr><th>SKU／供應商料號</th><th>成本／最小訂購量／交期</th><th>狀態／操作</th></tr></thead><tbody><tr v-for="i in items" :key="i.id"><td>{{ i.skuId }}<br>{{ i.supplierSku }}</td><td>{{ costText(i.unitCost) }} / {{ i.moq }} 件 / {{ i.leadDays }} 天 · v{{ i.version }}</td><td>{{ i.enabled ? '啟用' : '停用' }}<button v-if="has('purchasing.items.update')" :disabled="frozen" @click="editItem(i)">編輯／重新啟用</button><button v-if="has('purchasing.items.delete') && i.enabled" :disabled="frozen" @click="disableItem(i)">停用</button></td></tr><tr v-if="!items.length"><td colspan="3">尚無品項。</td></tr></tbody></table></div></template>
 <button v-if="has('purchasing.items.update')" :disabled="frozen" @click="editItem()">新增供應品項</button><form v-if="has('purchasing.items.update')" @submit.prevent="saveItem"><fieldset :disabled="frozen || !ready"><legend>{{ itemEdit ? '編輯供應品項 v' + itemEdit.version : '新增供應品項（僅新 SKU 使用版本 0）' }}</legend><label>SKU UUID<input v-model="item.skuId" :pattern="uuidPattern" required :readonly="!!itemEdit"></label><label>供應商料號<input v-model="item.supplierSku" required maxlength="80"></label><label>單位成本<input v-model.number="item.unitCost" type="number" min="0" max="100000000" required></label><label>最小訂購量<input v-model.number="item.moq" type="number" min="1" max="1000000" required></label><label>交期天數<input v-model.number="item.leadDays" type="number" min="0" max="3650" required></label><button>儲存並啟用品項</button></fieldset></form></section>
</section></template>
