<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'

import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import { useUserInfoStore } from '@/stores/userInfo'
import { adminPromotions, adminPromotion, createPromotion, updatePromotion, changePromotionStatus, addPromotionCodes, grantPromotionCoupons, previewPromotions, adminOrderDiscounts,
 type PromotionSummary, type PromotionDetail, type PromotionStatus, type PromotionWrite, type StatusChange, type PreviewResult, type PromotionPreview, type OrderKind, type OrderDiscount, type PromotionApplied, type Granted } from '@/api/promotions'
import { promotionKinds, promotionStatuses, promotionTime, promotionWrite, splitIds, validId, validCode, promotionLines } from '@/utils/promotions'
import { money } from '@/api/catalog'
import PromotionForm from './PromotionForm.vue'
const route = useRoute(), router = useRouter(), user = useUserInfoStore()
const has = (code: string) => user.permissions.some(p => (p.code || p.name) === code)
const id = computed(() => typeof route.params.id === 'string' ? route.params.id : '')
const rows = ref<PromotionSummary[]>([]), detail = ref<PromotionDetail>(), filter = ref<PromotionStatus | ''>(''), editing = ref(false), busy = ref(false), ready = ref(false), error = ref(''), success = ref('')
const initial = computed(() => detail.value ? promotionWrite(detail.value) : undefined)
// run captures an immutable body and target at creation time; edits are frozen until its result is known.
const pending = shallowRef<{ label: string; run: () => Promise<PromotionApplied | Granted>; target: string }>()
const frozen = computed(() => busy.value || !!pending.value)
let readGeneration = 0
let active = true
onBeforeUnmount(() => { active = false; readGeneration++ })
async function read() {
 const target = id.value, generation = ++readGeneration
 ready.value = false
 if (target) {
  const result = await adminPromotion(target)
  if (generation !== readGeneration || id.value !== target) return
  detail.value = result
 } else {
  const result = await adminPromotions(filter.value || undefined)
  if (generation !== readGeneration || id.value !== target) return
  rows.value = result; detail.value = undefined
 }
 ready.value = true
}
const failure = (e: unknown) => { const err = e as { response?: { data?: { message?: string }; status?: number }; message?: string }; return err.response?.data?.message || err.message || tr('暫時無法連線') }
async function load() { if (frozen.value) return; busy.value = true; error.value = ''; try { await read() } catch (e) { error.value = failure(e) } finally { busy.value = false } }
async function execute() {
 if (busy.value || !pending.value) return
 busy.value = true; error.value = ''; success.value = ''
 const action = pending.value
 try {
  const result = await action.run()
  if (!active || pending.value !== action) return
  if (!result || ('promotion' in result
    ? !validId(result.promotion?.summary?.id || '') || !Number.isInteger(result.promotion?.summary?.version)
    : !Number.isInteger(result.granted) || !Number.isInteger(result.skipped))) throw new Error(tr('無法判讀操作回應'))
  pending.value = undefined; editing.value = false
  success.value = 'granted' in result ? tr('發放已確認：新增 {granted} 張、略過 {skipped} 人{value}。', { granted: String((result.granted) ?? ''), skipped: String((result.skipped) ?? ''), value: String((result.replayed ? tr('（原操作重播）') : '') ?? '') }) : tr('{label}已確認{value}。', { label: String((action.label) ?? ''), value: String((result.replayed ? tr('（原操作重播）') : '') ?? '') })
  const target = 'promotion' in result ? result.promotion.summary.id : action.target
  try {
   if (target && target !== id.value && has('promotions.detail')) await router.push('/admin/promotions/' + target)
   else await read()
  } catch { ready.value = false; error.value = tr('操作已確認，但資料讀取失敗。請重新載入；不會重送寫入。') }
 } catch (e) {
  if (!active || pending.value !== action) return
  const status = (e as { response?: { status?: number } }).response?.status
  if (status && [400, 403, 404, 409, 422].includes(status)) {
   pending.value = undefined; editing.value = false; ready.value = false; error.value = failure(e)
   try { await read() } catch { error.value += tr('；重新載入失敗，請再核對。') }
  } else error.value = tr('{label}結果未確認，請重試原操作。表單與其他寫入暫時鎖定；重試沿用同一 requestId 與內容。', { label: String((action.label) ?? '') })
 } finally { if (!pending.value || pending.value === action) busy.value = false }
}
function begin(label: string, run: () => Promise<PromotionApplied | Granted>, target = id.value) { if (frozen.value || !ready.value) return; pending.value = { label, run, target }; void execute() }
function save(body: PromotionWrite) {
 const target = id.value
 if (!has(target ? 'promotions.update' : 'promotions.create')) return
 const snapshot = { ...body, requestId: crypto.randomUUID() }
 begin(target ? tr('修改活動') : tr('建立活動'), () => target ? updatePromotion(target, snapshot) : createPromotion(snapshot), target)
}
const note = ref(''), codeText = ref(''), customerText = ref('')
function changeStatus(status: StatusChange['status']) {
 if (!detail.value || !has('promotions.status') || !window.confirm(tr('確認{value}此活動？', { value: String(({ ACTIVE: tr('啟用'), PAUSED: tr('暫停'), ENDED: tr('結束（不可再啟用）') }[status]) ?? '') }))) return
 const target = id.value, body: StatusChange = { requestId: crypto.randomUUID(), expectedVersion: detail.value.summary.version, status, note: note.value.trim() }
 begin(tr('變更活動狀態'), () => changePromotionStatus(target, body))
}
function addCodes() {
 if (!detail.value || !has('promotions.codes')) return
 const codes = splitIds(codeText.value).map(c => c.toUpperCase())
 if (!codes.length || codes.length > 20 || codes.some(c => !validCode(c))) { error.value = tr('請輸入 1–20 個優惠碼，每碼為 3–32 碼英數字、_、-。'); return }
 const target = id.value, body = { requestId: crypto.randomUUID(), expectedVersion: detail.value.summary.version, codes }
 begin(tr('新增優惠碼'), () => addPromotionCodes(target, body))
}
function grant() {
 if (!detail.value || !has('promotions.grant')) return
 const customerIds = splitIds(customerText.value)
 if (!customerIds.length || customerIds.length > 100 || customerIds.some(c => !validId(c))) { error.value = tr('請輸入 1–100 個會員 UUID，每行一筆。'); return }
 const target = id.value, body = { requestId: crypto.randomUUID(), expectedVersion: detail.value.summary.version, customerIds, note: note.value.trim() }
 begin(tr('發放優惠券'), () => grantPromotionCoupons(target, body))
}
const previewItems = ref<PromotionPreview['items']>([{ skuId: '', quantity: 1, preorder: false }]), previewIds = ref(''), previewShipping = ref(0), preview = ref<PreviewResult>(), previewBusy = ref(false), previewError = ref('')
async function calculate() {
 if (previewBusy.value) return
 preview.value = undefined; previewError.value = ''
 const items = previewItems.value.map(i => ({ ...i, skuId: i.skuId.trim() })), promotionIds = splitIds(previewIds.value)
 if (!items.length || items.length > 50 || items.some(i => !validId(i.skuId) || !Number.isInteger(i.quantity) || i.quantity < 1 || i.quantity > 100) || promotionIds.length > 20 || promotionIds.some(i => !validId(i)) || !Number.isInteger(previewShipping.value) || previewShipping.value < 0 || previewShipping.value > 100000) { previewError.value = tr('請核對 SKU／活動 UUID，數量 1–100、運費 0–100000；最多 50 筆品項、20 個活動。'); return }
 previewBusy.value = true
 try { preview.value = await previewPromotions({ items, shippingTwd: previewShipping.value, promotionIds }) } catch (e) { previewError.value = failure(e) } finally { previewBusy.value = false }
}
const discountKind = ref<OrderKind>('STOCK'), discountId = ref(''), discounts = ref<OrderDiscount[]>(), discountError = ref(''), discountBusy = ref(false)
async function lookupDiscounts() { if (discountBusy.value) return; discountError.value = ''; discounts.value = undefined; if (!validId(discountId.value.trim())) { discountError.value = tr('請輸入有效訂單 UUID'); return } discountBusy.value = true; try { discounts.value = await adminOrderDiscounts(discountKind.value, discountId.value.trim()) } catch (e) { discountError.value = failure(e) } finally { discountBusy.value = false } }
const mayLeave = () => !pending.value || window.confirm(tr('操作結果尚未確認。離開會失去原操作，請先重試並核對活動與稽核紀錄。確定離開？'))
onBeforeRouteLeave(mayLeave)
onBeforeRouteUpdate(mayLeave)
watch(id, async () => { editing.value = false; detail.value = undefined; error.value = ''; success.value = ''; note.value = ''; codeText.value = ''; customerText.value = ''; pending.value = undefined; busy.value = true; try { await read() } catch (e) { error.value = failure(e) } finally { busy.value = false } }, { immediate: true })
</script>
<template><section class="card promotions-admin"><div class="card-body">
 <p v-if="id"><router-link to="/admin/promotions">{{ tr('← 行銷活動列表') }}</router-link></p><h1>{{ id ? tr('行銷活動詳情') : tr('行銷活動') }}</h1>
 <p v-if="error" role="alert" class="error">{{ error }}</p><p v-if="success" role="status" class="success">{{ success }}</p><p v-if="busy" role="status">{{ tr('處理中…') }}</p>
 <button v-if="error && !pending" :disabled="frozen" @click="load">{{ tr("重新載入") }}</button><button v-if="pending" :disabled="busy" @click="execute">{{ tr('重試原操作：{value}', { value: toDisplayString(tr(pending.label)) }) }}</button>
 <template v-if="!id"><div class="actions"><label>{{ tr('活動狀態') }}<select v-model="filter" :disabled="frozen" @change="load"><option value="">{{ tr('全部') }}</option><option value="DRAFT">{{ tr('草稿') }}</option><option value="ACTIVE">{{ tr('已啟用（含尚未開始／已到期）') }}</option><option value="PAUSED">{{ tr('已暫停') }}</option><option value="ENDED">{{ tr('已結束') }}</option></select></label><button v-if="has('promotions.create')" :disabled="frozen || !ready" @click="editing = true">{{ tr('建立活動') }}</button></div>
  <div v-if="rows.length" class="table-scroll"><table><thead><tr><th>{{ tr('活動／類型') }}</th><th>{{ tr('實際狀態') }}</th><th>{{ tr('期間（台北）') }}</th><th>{{ tr('使用／上限') }}</th><th>{{ tr('預算使用／上限') }}</th><th>{{ tr('已發券／上限') }}</th><th>{{ tr('操作') }}</th></tr></thead><tbody><tr v-for="p in rows" :key="p.id"><td>{{ p.name }}<br>{{ tr(promotionKinds[p.kind]) }} · {{ { AUTO: tr('自動'), CODE: tr('優惠碼'), CLAIM: tr('領券') }[p.triggerMode] }}</td><td>{{ tr(promotionStatuses[p.effectiveStatus]) }}</td><td>{{ promotionTime(p.startsAt) }}<br>{{ tr('～ {endsAt}', { endsAt: toDisplayString(promotionTime(p.endsAt)) }) }}</td><td>{{ tr('{usedCount}／{value}', { usedCount: toDisplayString(p.usedCount), value: toDisplayString(p.totalLimit ?? tr('不限')) }) }}</td><td>{{ tr('{usedTwd}／{budgetTwd}', { usedTwd: toDisplayString(money(p.usedTwd)), budgetTwd: toDisplayString(p.budgetTwd == null ? tr('不限') : money(p.budgetTwd)) }) }}</td><td>{{ tr('{issuedCount}／{value}', { issuedCount: toDisplayString(p.issuedCount), value: toDisplayString(p.issueLimit ?? tr('不限')) }) }}</td><td><router-link v-if="has('promotions.detail') && !pending" :to="'/admin/promotions/' + p.id">{{ tr('查看詳情') }}</router-link></td></tr></tbody></table></div><EmptyState v-if="ready && !rows.length" compact icon="ticket-perforated">{{ tr('沒有符合條件的活動。') }}<template #actions><button v-if="filter" type="button" :disabled="frozen" @click="filter = ''; load()">{{ tr('查看全部') }}</button></template></EmptyState>
 </template>
 <template v-if="id && detail"><h2>{{ detail.summary.name }}</h2><p>{{ detail.description }}</p><p>{{ tr('{value} · {value2} · {value3} · 版本 {version}', { value: toDisplayString(tr(promotionKinds[detail.summary.kind])), value2: toDisplayString({ AUTO: tr('自動套用'), CODE: tr('優惠碼'), CLAIM: tr('會員領券') }[detail.summary.triggerMode]), value3: toDisplayString(tr(promotionStatuses[detail.summary.effectiveStatus])), version: toDisplayString(detail.summary.version) }) }}</p><p>{{ tr('活動編號：{id}', { id: toDisplayString(detail.summary.id) }) }}</p><p>{{ tr('{startsAt} ～ {endsAt}（台北）', { startsAt: toDisplayString(promotionTime(detail.summary.startsAt)), endsAt: toDisplayString(promotionTime(detail.summary.endsAt)) }) }}</p>
  <dl class="stats"><div><dt>{{ tr('保留次數') }}</dt><dd>{{ detail.stats.reserved }}</dd></div><div><dt>{{ tr('已使用次數') }}</dt><dd>{{ detail.stats.consumed }}</dd></div><div><dt>{{ tr('已釋放次數') }}</dt><dd>{{ detail.stats.released }}</dd></div><div><dt>{{ tr('累計折抵') }}</dt><dd>{{ money(detail.stats.discountTwd) }}</dd></div><div><dt>{{ tr('已回沖') }}</dt><dd>{{ money(detail.stats.reversedTwd) }}</dd></div><div><dt>{{ tr('帶動已付款訂單金額') }}</dt><dd>{{ money(detail.stats.ordersTwd) }}</dd></div></dl>
  <p>{{ tr('使用 {usedCount}／{value}；預算 {usedTwd}／{budgetTwd}；已發券 {issuedCount}／{value2}', { usedCount: toDisplayString(detail.summary.usedCount), value: toDisplayString(detail.summary.totalLimit ?? tr('不限')), usedTwd: toDisplayString(money(detail.summary.usedTwd)), budgetTwd: toDisplayString(detail.summary.budgetTwd == null ? tr('不限') : money(detail.summary.budgetTwd)), issuedCount: toDisplayString(detail.summary.issuedCount), value2: toDisplayString(detail.summary.issueLimit ?? tr('不限')) }) }}</p>
  <button v-if="has('promotions.update') && ['DRAFT', 'PAUSED'].includes(detail.summary.status)" :disabled="frozen || !ready" @click="editing = true">{{ tr('編輯活動') }}</button>
  <fieldset :disabled="frozen || !ready"><legend>{{ tr('活動操作') }}</legend><label v-if="has('promotions.status') || has('promotions.grant')">{{ tr('操作說明') }}<textarea v-model="note" maxlength="500" rows="2" /></label>
   <div v-if="has('promotions.status')" class="actions"><button v-if="['DRAFT', 'PAUSED'].includes(detail.summary.status)" @click="changeStatus('ACTIVE')">{{ tr('啟用') }}</button><button v-if="detail.summary.status === 'ACTIVE'" @click="changeStatus('PAUSED')">{{ tr('暫停') }}</button><button v-if="detail.summary.status !== 'ENDED'" @click="changeStatus('ENDED')">{{ tr('結束') }}</button></div>
   <section v-if="detail.summary.triggerMode === 'CODE'"><h3>{{ tr('優惠碼') }}</h3><p>{{ detail.summary.codes?.join('、') || tr('尚無優惠碼') }}</p><form v-if="has('promotions.codes')" @submit.prevent="addCodes"><label>{{ tr('新增優惠碼（每行一筆，最多 20 筆）') }}<textarea v-model="codeText" rows="3" required /></label><button type="submit">{{ tr('新增優惠碼') }}</button></form></section>
   <form v-if="detail.summary.triggerMode === 'CLAIM' && has('promotions.grant')" @submit.prevent="grant"><h3>{{ tr('發放會員優惠券') }}</h3><label>{{ tr('會員 UUID（每行一筆，最多 100 人）') }}<textarea v-model="customerText" rows="5" required /></label><button type="submit">{{ tr('發放優惠券') }}</button></form>
  </fieldset>
  <details><summary>{{ tr('活動條件') }}</summary><p>{{ tr('最低消費 {minSubtotalTwd}；最高折抵 {maxDiscountTwd}；{value}；優先順序 {priority}', { minSubtotalTwd: toDisplayString(money(detail.minSubtotalTwd)), maxDiscountTwd: toDisplayString(detail.maxDiscountTwd == null ? tr('不限') : money(detail.maxDiscountTwd)), value: toDisplayString(detail.stackable ? tr('可疊加') : tr('不可疊加')), priority: toDisplayString(detail.priority) }) }}</p><p v-if="detail.amountTwd">{{ tr('折抵 {amountTwd}', { amountTwd: toDisplayString(money(detail.amountTwd)) }) }}</p><p v-if="detail.percent">{{ tr('折抵 {percent}%', { percent: toDisplayString(detail.percent) }) }}</p><p v-if="detail.buy">{{ tr('買 {buy} 送 {get}', { buy: toDisplayString(detail.buy), get: toDisplayString(detail.get) }) }}</p><ul><li v-for="t in detail.tiers" :key="t.threshold">{{ tr('門檻 {threshold}／折抵 {value}', { threshold: toDisplayString(t.threshold), value: toDisplayString(t.value) }) }}</li><li v-for="s in detail.salePrices" :key="s.skuId">{{ tr('特價 SKU {skuId}：{priceTwd}', { skuId: toDisplayString(s.skuId), priceTwd: toDisplayString(money(s.priceTwd)) }) }}</li></ul><p>{{ tr('組合商品：{value}', { value: toDisplayString(detail.bundleProductIds?.join('、') || tr('無')) }) }}</p><p>{{ tr('對象：{audience}；範圍：{value}', { audience: toDisplayString(({ ALL: tr('所有會員'), NEW_MEMBER: tr('從未有已付款訂單的會員'), BIRTHDAY: tr('當月壽星'), TIER: tr('指定會員等級') } as Record<string, string>)[detail.summary.audience] || detail.summary.audience), value: toDisplayString({ ALL: tr('現貨與預購'), STOCK: tr('現貨'), PREORDER: tr('預購') }[detail.summary.scope]) }) }}</p><p>{{ tr('每人使用上限 {value}；領券有效天數 {value2}', { value: toDisplayString(detail.perCustomerLimit ?? tr('不限')), value2: toDisplayString(detail.couponValidDays ?? tr('依活動期間')) }) }}</p><dl><template v-for="(ids, key) in detail.targets" :key="key"><dt>{{ { productIds: tr('商品'), skuIds: 'SKU', brandIds: tr('品牌'), workIds: tr('作品'), categoryIds: tr('分類'), excludeProductIds: tr('排除商品'), excludeSkuIds: tr('排除 SKU') }[key] }}</dt><dd>{{ ids?.join('、') || tr('未指定') }}</dd></template></dl></details>
  <h3>{{ tr('稽核紀錄') }}</h3><div class="table-scroll"><table><thead><tr><th>{{ tr('時間（台北）') }}</th><th>{{ tr('操作／人員') }}</th><th>{{ tr('版本') }}</th><th>{{ tr('說明／操作編號') }}</th></tr></thead><tbody><tr v-for="a in detail.audits" :key="a.requestId"><td>{{ promotionTime(a.createdAt) }}</td><td>{{ tr('{action}／{actorUsername}', { action: toDisplayString(a.action), actorUsername: toDisplayString(a.actorUsername) }) }}</td><td>{{ a.beforeVersion ?? '—' }} → {{ a.afterVersion }}</td><td>{{ a.note }}<br>{{ a.requestId }}</td></tr></tbody></table></div>
 </template>
 <PromotionForm v-if="editing && ready" :key="(detail?.summary.id || 'new') + '-' + (detail?.summary.version || 0)" :initial="initial" :lock-kind="!!detail && detail.summary.status !== 'DRAFT'" :disabled="frozen" @save="save" @cancel="editing = false" />
 <section v-if="has('promotions.preview')" class="tool"><h2>{{ tr('優惠試算') }}</h2><p>{{ tr('僅試算，不保留名額或預算。指定活動時忽略狀態與期間；會員資格與實際折抵仍以顧客結帳為準。') }}</p><form @submit.prevent="calculate"><fieldset :disabled="previewBusy || frozen"><legend>{{ tr('試算品項') }}</legend><div v-for="(item, i) in previewItems" :key="i" class="actions"><label>{{ tr('第 {value} 筆 SKU UUID', { value: toDisplayString(i + 1) }) }}<input v-model="item.skuId" required></label><label>{{ tr('數量') }}<input v-model.number="item.quantity" type="number" min="1" max="100" required></label><label class="check"><input v-model="item.preorder" type="checkbox">{{ tr('預購') }}</label><button type="button" :disabled="previewItems.length <= 1" @click="previewItems.splice(i, 1)">{{ tr('移除第 {value} 筆', { value: toDisplayString(i + 1) }) }}</button></div><button type="button" :disabled="previewItems.length >= 50" @click="previewItems.push({ skuId: '', quantity: 1, preorder: false })">{{ tr('新增 SKU') }}</button><label>{{ tr('運費（元）') }}<input v-model.number="previewShipping" type="number" min="0" max="100000" required></label><label>{{ tr('指定活動 UUID（每行一筆；留空試算目前自動活動）') }}<textarea v-model="previewIds" rows="3" /></label><button v-if="detail" type="button" @click="previewIds = detail.summary.id">{{ tr('帶入本活動') }}</button><button type="submit">{{ previewBusy ? tr('試算中…') : tr('試算') }}</button></fieldset></form><p v-if="previewError" role="alert" class="error">{{ previewError }}</p><div v-if="preview" role="status"><p>{{ tr('商品小計 {subtotalTwd} · 運費 {shippingTwd} · 優惠折抵 {discountTwd} · 應付 {totalTwd}', { subtotalTwd: toDisplayString(money(preview.subtotalTwd)), shippingTwd: toDisplayString(money(preview.shippingTwd)), discountTwd: toDisplayString(money(preview.pricing.discountTwd)), totalTwd: toDisplayString(money(preview.totalTwd)) }) }}</p><ul><li v-for="(p, i) in promotionLines(preview.pricing)" :key="i">{{ tr('{value}：{amountTwd}', { value: toDisplayString(p.label), amountTwd: toDisplayString(money(p.amountTwd)) }) }}</li><li v-for="(p, i) in preview.pricing.rejected" :key="'rejected-' + i">{{ tr('{name}：{reason}', { name: toDisplayString(p.name), reason: toDisplayString(p.reason) }) }}</li></ul></div></section>
 <section v-if="has('promotions.order-discounts')" class="tool"><h2>{{ tr('訂單折扣明細') }}</h2><form @submit.prevent="lookupDiscounts"><fieldset :disabled="discountBusy || frozen"><legend>{{ tr('查詢訂單') }}</legend><label>{{ tr('訂單類型') }}<select v-model="discountKind"><option value="STOCK">{{ tr('現貨') }}</option><option value="PREORDER">{{ tr('預購') }}</option></select></label><label>{{ tr('訂單 UUID') }}<input v-model="discountId" required></label><button type="submit">{{ tr('查詢折扣') }}</button></fieldset></form><p v-if="discountError" role="alert" class="error">{{ discountError }}</p><ul><li v-for="(d, i) in discounts" :key="i">{{ tr('{name} {code} · {value} {skuId}：{amountTwd} {value2}', { name: toDisplayString(d.name), code: toDisplayString(d.code), value: toDisplayString(d.lineType === 'SHIPPING' ? tr('運費') : tr('商品')), skuId: toDisplayString(d.skuId), amountTwd: toDisplayString(money(d.amountTwd)), value2: toDisplayString(d.reversed ? tr('（已回沖）') : '') }) }}</li></ul><EmptyState v-if="discounts && !discounts.length" compact icon="ticket-perforated">{{ tr('此訂單沒有折扣分攤。') }}</EmptyState></section>
</div></section></template>
<style scoped>.promotions-admin{overflow-wrap:anywhere;min-width:0}h1{font-size:26px}h2{font-size:22px;margin-top:24px}h3{font-size:18px;margin-top:20px}.actions{display:flex;gap:10px;flex-wrap:wrap;align-items:end;margin:14px 0}label{display:flex;flex-direction:column;gap:6px;margin:10px 0;max-width:100%;font-size:14px}.check{flex-direction:row;align-items:center}.check input{width:auto}input,select,textarea{font:inherit;border:1px solid #cbd0dc;border-radius:6px;padding:8px;min-width:0;max-width:100%;box-sizing:border-box}button{font:inherit;border:1px solid #cbd0dc;border-radius:6px;padding:8px 12px;background:#f5f6fa;color:#1b1f3b;white-space:normal;margin:4px}button:disabled{opacity:.55}fieldset{border:1px solid #e3e5ec;padding:16px;border-radius:10px;margin-top:18px;min-width:0}legend{float:none;width:auto;font-size:17px}.table-scroll{overflow-x:auto;margin-top:18px}table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:12px;border-bottom:1px solid #e3e5ec;vertical-align:top;min-width:100px}.error{color:#b42318}.success{color:#146c43}.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}.stats div{background:#f5f6fa;border-radius:10px;padding:14px}.stats dd{font-weight:700;margin:6px 0 0}.tool{border-top:1px solid #e3e5ec;margin-top:24px;padding-top:8px}details{margin-top:20px}</style>
