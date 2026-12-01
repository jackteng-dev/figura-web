<script setup lang="ts">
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
const failure = (e: unknown) => { const err = e as { response?: { data?: { message?: string }; status?: number }; message?: string }; return err.response?.data?.message || err.message || '暫時無法連線' }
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
    : !Number.isInteger(result.granted) || !Number.isInteger(result.skipped))) throw new Error('無法判讀操作回應')
  pending.value = undefined; editing.value = false
  success.value = 'granted' in result ? `發放已確認：新增 ${result.granted} 張、略過 ${result.skipped} 人${result.replayed ? '（原操作重播）' : ''}。` : `${action.label}已確認${result.replayed ? '（原操作重播）' : ''}。`
  const target = 'promotion' in result ? result.promotion.summary.id : action.target
  try {
   if (target && target !== id.value && has('promotions.detail')) await router.push('/admin/promotions/' + target)
   else await read()
  } catch { ready.value = false; error.value = '操作已確認，但資料讀取失敗。請重新載入；不會重送寫入。' }
 } catch (e) {
  if (!active || pending.value !== action) return
  const status = (e as { response?: { status?: number } }).response?.status
  if (status && [400, 403, 404, 409, 422].includes(status)) {
   pending.value = undefined; editing.value = false; ready.value = false; error.value = failure(e)
   try { await read() } catch { error.value += '；重新載入失敗，請再核對。' }
  } else error.value = `${action.label}結果未確認，請重試原操作。表單與其他寫入暫時鎖定；重試沿用同一 requestId 與內容。`
 } finally { if (!pending.value || pending.value === action) busy.value = false }
}
function begin(label: string, run: () => Promise<PromotionApplied | Granted>, target = id.value) { if (frozen.value || !ready.value) return; pending.value = { label, run, target }; void execute() }
function save(body: PromotionWrite) {
 const target = id.value
 if (!has(target ? 'promotions.update' : 'promotions.create')) return
 const snapshot = { ...body, requestId: crypto.randomUUID() }
 begin(target ? '修改活動' : '建立活動', () => target ? updatePromotion(target, snapshot) : createPromotion(snapshot), target)
}
const note = ref(''), codeText = ref(''), customerText = ref('')
function changeStatus(status: StatusChange['status']) {
 if (!detail.value || !has('promotions.status') || !window.confirm(`確認${{ ACTIVE: '啟用', PAUSED: '暫停', ENDED: '結束（不可再啟用）' }[status]}此活動？`)) return
 const target = id.value, body: StatusChange = { requestId: crypto.randomUUID(), expectedVersion: detail.value.summary.version, status, note: note.value.trim() }
 begin('變更活動狀態', () => changePromotionStatus(target, body))
}
function addCodes() {
 if (!detail.value || !has('promotions.codes')) return
 const codes = splitIds(codeText.value).map(c => c.toUpperCase())
 if (!codes.length || codes.length > 20 || codes.some(c => !validCode(c))) { error.value = '請輸入 1–20 個優惠碼，每碼為 3–32 碼英數字、_、-。'; return }
 const target = id.value, body = { requestId: crypto.randomUUID(), expectedVersion: detail.value.summary.version, codes }
 begin('新增優惠碼', () => addPromotionCodes(target, body))
}
function grant() {
 if (!detail.value || !has('promotions.grant')) return
 const customerIds = splitIds(customerText.value)
 if (!customerIds.length || customerIds.length > 100 || customerIds.some(c => !validId(c))) { error.value = '請輸入 1–100 個會員 UUID，每行一筆。'; return }
 const target = id.value, body = { requestId: crypto.randomUUID(), expectedVersion: detail.value.summary.version, customerIds, note: note.value.trim() }
 begin('發放優惠券', () => grantPromotionCoupons(target, body))
}
const previewItems = ref<PromotionPreview['items']>([{ skuId: '', quantity: 1, preorder: false }]), previewIds = ref(''), previewShipping = ref(0), preview = ref<PreviewResult>(), previewBusy = ref(false), previewError = ref('')
async function calculate() {
 if (previewBusy.value) return
 preview.value = undefined; previewError.value = ''
 const items = previewItems.value.map(i => ({ ...i, skuId: i.skuId.trim() })), promotionIds = splitIds(previewIds.value)
 if (!items.length || items.length > 50 || items.some(i => !validId(i.skuId) || !Number.isInteger(i.quantity) || i.quantity < 1 || i.quantity > 100) || promotionIds.length > 20 || promotionIds.some(i => !validId(i)) || !Number.isInteger(previewShipping.value) || previewShipping.value < 0 || previewShipping.value > 100000) { previewError.value = '請核對 SKU／活動 UUID，數量 1–100、運費 0–100000；最多 50 筆品項、20 個活動。'; return }
 previewBusy.value = true
 try { preview.value = await previewPromotions({ items, shippingTwd: previewShipping.value, promotionIds }) } catch (e) { previewError.value = failure(e) } finally { previewBusy.value = false }
}
const discountKind = ref<OrderKind>('STOCK'), discountId = ref(''), discounts = ref<OrderDiscount[]>(), discountError = ref(''), discountBusy = ref(false)
async function lookupDiscounts() { if (discountBusy.value) return; discountError.value = ''; discounts.value = undefined; if (!validId(discountId.value.trim())) { discountError.value = '請輸入有效訂單 UUID'; return } discountBusy.value = true; try { discounts.value = await adminOrderDiscounts(discountKind.value, discountId.value.trim()) } catch (e) { discountError.value = failure(e) } finally { discountBusy.value = false } }
const mayLeave = () => !pending.value || window.confirm('操作結果尚未確認。離開會失去原操作，請先重試並核對活動與稽核紀錄。確定離開？')
onBeforeRouteLeave(mayLeave)
onBeforeRouteUpdate(mayLeave)
watch(id, async () => { editing.value = false; detail.value = undefined; error.value = ''; success.value = ''; note.value = ''; codeText.value = ''; customerText.value = ''; pending.value = undefined; busy.value = true; try { await read() } catch (e) { error.value = failure(e) } finally { busy.value = false } }, { immediate: true })
</script>
<template><section class="card promotions-admin"><div class="card-body">
 <p v-if="id"><router-link to="/admin/promotions">← 行銷活動列表</router-link></p><h1>{{ id ? '行銷活動詳情' : '行銷活動' }}</h1>
 <p v-if="error" role="alert" class="error">{{ error }}</p><p v-if="success" role="status" class="success">{{ success }}</p><p v-if="busy" role="status">處理中…</p>
 <button :disabled="frozen" @click="load">{{ tr("重新載入") }}</button><button v-if="pending" :disabled="busy" @click="execute">重試原操作：{{ pending.label }}</button>
 <template v-if="!id"><div class="actions"><label>活動狀態<select v-model="filter" :disabled="frozen" @change="load"><option value="">全部</option><option value="DRAFT">草稿</option><option value="ACTIVE">已啟用（含尚未開始／已到期）</option><option value="PAUSED">已暫停</option><option value="ENDED">已結束</option></select></label><button v-if="has('promotions.create')" :disabled="frozen || !ready" @click="editing = true">建立活動</button></div>
  <div class="table-scroll"><table><thead><tr><th>活動／類型</th><th>實際狀態</th><th>期間（台北）</th><th>使用／上限</th><th>預算使用／上限</th><th>已發券／上限</th><th>操作</th></tr></thead><tbody><tr v-for="p in rows" :key="p.id"><td>{{ p.name }}<br>{{ promotionKinds[p.kind] }} · {{ { AUTO: '自動', CODE: '優惠碼', CLAIM: '領券' }[p.triggerMode] }}</td><td>{{ promotionStatuses[p.effectiveStatus] }}</td><td>{{ promotionTime(p.startsAt) }}<br>～ {{ promotionTime(p.endsAt) }}</td><td>{{ p.usedCount }}／{{ p.totalLimit ?? '不限' }}</td><td>{{ money(p.usedTwd) }}／{{ p.budgetTwd == null ? '不限' : money(p.budgetTwd) }}</td><td>{{ p.issuedCount }}／{{ p.issueLimit ?? '不限' }}</td><td><router-link v-if="has('promotions.detail') && !pending" :to="'/admin/promotions/' + p.id">查看詳情</router-link></td></tr></tbody></table></div><p v-if="ready && !rows.length">沒有符合條件的活動。</p>
 </template>
 <template v-if="id && detail"><h2>{{ detail.summary.name }}</h2><p>{{ detail.description }}</p><p>{{ promotionKinds[detail.summary.kind] }} · {{ { AUTO: '自動套用', CODE: '優惠碼', CLAIM: '會員領券' }[detail.summary.triggerMode] }} · {{ promotionStatuses[detail.summary.effectiveStatus] }} · 版本 {{ detail.summary.version }}</p><p>活動編號：{{ detail.summary.id }}</p><p>{{ promotionTime(detail.summary.startsAt) }} ～ {{ promotionTime(detail.summary.endsAt) }}（台北）</p>
  <dl class="stats"><div><dt>保留次數</dt><dd>{{ detail.stats.reserved }}</dd></div><div><dt>已使用次數</dt><dd>{{ detail.stats.consumed }}</dd></div><div><dt>已釋放次數</dt><dd>{{ detail.stats.released }}</dd></div><div><dt>累計折抵</dt><dd>{{ money(detail.stats.discountTwd) }}</dd></div><div><dt>已回沖</dt><dd>{{ money(detail.stats.reversedTwd) }}</dd></div><div><dt>帶動已付款訂單金額</dt><dd>{{ money(detail.stats.ordersTwd) }}</dd></div></dl>
  <p>使用 {{ detail.summary.usedCount }}／{{ detail.summary.totalLimit ?? '不限' }}；預算 {{ money(detail.summary.usedTwd) }}／{{ detail.summary.budgetTwd == null ? '不限' : money(detail.summary.budgetTwd) }}；已發券 {{ detail.summary.issuedCount }}／{{ detail.summary.issueLimit ?? '不限' }}</p>
  <button v-if="has('promotions.update') && ['DRAFT', 'PAUSED'].includes(detail.summary.status)" :disabled="frozen || !ready" @click="editing = true">編輯活動</button>
  <fieldset :disabled="frozen || !ready"><legend>活動操作</legend><label v-if="has('promotions.status') || has('promotions.grant')">操作說明<textarea v-model="note" maxlength="500" rows="2" /></label>
   <div v-if="has('promotions.status')" class="actions"><button v-if="['DRAFT', 'PAUSED'].includes(detail.summary.status)" @click="changeStatus('ACTIVE')">啟用</button><button v-if="detail.summary.status === 'ACTIVE'" @click="changeStatus('PAUSED')">暫停</button><button v-if="detail.summary.status !== 'ENDED'" @click="changeStatus('ENDED')">結束</button></div>
   <section v-if="detail.summary.triggerMode === 'CODE'"><h3>優惠碼</h3><p>{{ detail.summary.codes?.join('、') || '尚無優惠碼' }}</p><form v-if="has('promotions.codes')" @submit.prevent="addCodes"><label>新增優惠碼（每行一筆，最多 20 筆）<textarea v-model="codeText" rows="3" required /></label><button type="submit">新增優惠碼</button></form></section>
   <form v-if="detail.summary.triggerMode === 'CLAIM' && has('promotions.grant')" @submit.prevent="grant"><h3>發放會員優惠券</h3><label>會員 UUID（每行一筆，最多 100 人）<textarea v-model="customerText" rows="5" required /></label><button type="submit">發放優惠券</button></form>
  </fieldset>
  <details><summary>活動條件</summary><p>最低消費 {{ money(detail.minSubtotalTwd) }}；最高折抵 {{ detail.maxDiscountTwd == null ? '不限' : money(detail.maxDiscountTwd) }}；{{ detail.stackable ? '可疊加' : '不可疊加' }}；優先順序 {{ detail.priority }}</p><p v-if="detail.amountTwd">折抵 {{ money(detail.amountTwd) }}</p><p v-if="detail.percent">折抵 {{ detail.percent }}%</p><p v-if="detail.buy">買 {{ detail.buy }} 送 {{ detail.get }}</p><ul><li v-for="t in detail.tiers" :key="t.threshold">門檻 {{ t.threshold }}／折抵 {{ t.value }}</li><li v-for="s in detail.salePrices" :key="s.skuId">特價 SKU {{ s.skuId }}：{{ money(s.priceTwd) }}</li></ul><p>組合商品：{{ detail.bundleProductIds?.join('、') || '無' }}</p><p>對象：{{ ({ ALL: '所有會員', NEW_MEMBER: '從未有已付款訂單的會員', BIRTHDAY: '當月壽星', TIER: '指定會員等級' } as Record<string, string>)[detail.summary.audience] || detail.summary.audience }}；範圍：{{ { ALL: '現貨與預購', STOCK: '現貨', PREORDER: '預購' }[detail.summary.scope] }}</p><p>每人使用上限 {{ detail.perCustomerLimit ?? '不限' }}；領券有效天數 {{ detail.couponValidDays ?? '依活動期間' }}</p><dl><template v-for="(ids, key) in detail.targets" :key="key"><dt>{{ { productIds: '商品', skuIds: 'SKU', brandIds: '品牌', workIds: '作品', categoryIds: '分類', excludeProductIds: '排除商品', excludeSkuIds: '排除 SKU' }[key] }}</dt><dd>{{ ids?.join('、') || '未指定' }}</dd></template></dl></details>
  <h3>稽核紀錄</h3><div class="table-scroll"><table><thead><tr><th>時間（台北）</th><th>操作／人員</th><th>版本</th><th>說明／操作編號</th></tr></thead><tbody><tr v-for="a in detail.audits" :key="a.requestId"><td>{{ promotionTime(a.createdAt) }}</td><td>{{ a.action }}／{{ a.actorUsername }}</td><td>{{ a.beforeVersion ?? '—' }} → {{ a.afterVersion }}</td><td>{{ a.note }}<br>{{ a.requestId }}</td></tr></tbody></table></div>
 </template>
 <PromotionForm v-if="editing && ready" :key="(detail?.summary.id || 'new') + '-' + (detail?.summary.version || 0)" :initial="initial" :lock-kind="!!detail && detail.summary.status !== 'DRAFT'" :disabled="frozen" @save="save" @cancel="editing = false" />
 <section v-if="has('promotions.preview')" class="tool"><h2>優惠試算</h2><p>僅試算，不保留名額或預算。指定活動時忽略狀態與期間；會員資格與實際折抵仍以顧客結帳為準。</p><form @submit.prevent="calculate"><fieldset :disabled="previewBusy || frozen"><legend>試算品項</legend><div v-for="(item, i) in previewItems" :key="i" class="actions"><label>第 {{ i + 1 }} 筆 SKU UUID<input v-model="item.skuId" required></label><label>數量<input v-model.number="item.quantity" type="number" min="1" max="100" required></label><label class="check"><input v-model="item.preorder" type="checkbox">預購</label><button type="button" :disabled="previewItems.length <= 1" @click="previewItems.splice(i, 1)">移除第 {{ i + 1 }} 筆</button></div><button type="button" :disabled="previewItems.length >= 50" @click="previewItems.push({ skuId: '', quantity: 1, preorder: false })">新增 SKU</button><label>運費（元）<input v-model.number="previewShipping" type="number" min="0" max="100000" required></label><label>指定活動 UUID（每行一筆；留空試算目前自動活動）<textarea v-model="previewIds" rows="3" /></label><button v-if="detail" type="button" @click="previewIds = detail.summary.id">帶入本活動</button><button type="submit">{{ previewBusy ? '試算中…' : '試算' }}</button></fieldset></form><p v-if="previewError" role="alert" class="error">{{ previewError }}</p><div v-if="preview" role="status"><p>商品小計 {{ money(preview.subtotalTwd) }} · 運費 {{ money(preview.shippingTwd) }} · 優惠折抵 {{ money(preview.pricing.discountTwd) }} · 應付 {{ money(preview.totalTwd) }}</p><ul><li v-for="(p, i) in promotionLines(preview.pricing)" :key="i">{{ p.label }}：{{ money(p.amountTwd) }}</li><li v-for="(p, i) in preview.pricing.rejected" :key="'rejected-' + i">{{ p.name }}：{{ p.reason }}</li></ul></div></section>
 <section v-if="has('promotions.order-discounts')" class="tool"><h2>訂單折扣明細</h2><form @submit.prevent="lookupDiscounts"><fieldset :disabled="discountBusy || frozen"><legend>查詢訂單</legend><label>訂單類型<select v-model="discountKind"><option value="STOCK">現貨</option><option value="PREORDER">預購</option></select></label><label>訂單 UUID<input v-model="discountId" required></label><button type="submit">查詢折扣</button></fieldset></form><p v-if="discountError" role="alert" class="error">{{ discountError }}</p><ul><li v-for="(d, i) in discounts" :key="i">{{ d.name }} {{ d.code }} · {{ d.lineType === 'SHIPPING' ? '運費' : '商品' }} {{ d.skuId }}：{{ money(d.amountTwd) }} {{ d.reversed ? '（已回沖）' : '' }}</li></ul><p v-if="discounts && !discounts.length">此訂單沒有折扣分攤。</p></section>
</div></section></template>
<style scoped>.promotions-admin{overflow-wrap:anywhere;min-width:0}h1{font-size:26px}h2{font-size:22px;margin-top:24px}h3{font-size:18px;margin-top:20px}.actions{display:flex;gap:10px;flex-wrap:wrap;align-items:end;margin:14px 0}label{display:flex;flex-direction:column;gap:6px;margin:10px 0;max-width:100%;font-size:14px}.check{flex-direction:row;align-items:center}.check input{width:auto}input,select,textarea{font:inherit;border:1px solid #cbd0dc;border-radius:6px;padding:8px;min-width:0;max-width:100%;box-sizing:border-box}button{font:inherit;border:1px solid #cbd0dc;border-radius:6px;padding:8px 12px;background:#f5f6fa;color:#1b1f3b;white-space:normal;margin:4px}button:disabled{opacity:.55}fieldset{border:1px solid #e3e5ec;padding:16px;border-radius:10px;margin-top:18px;min-width:0}legend{float:none;width:auto;font-size:17px}.table-scroll{overflow-x:auto;margin-top:18px}table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:12px;border-bottom:1px solid #e3e5ec;vertical-align:top;min-width:100px}.error{color:#b42318}.success{color:#146c43}.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}.stats div{background:#f5f6fa;border-radius:10px;padding:14px}.stats dd{font-weight:700;margin:6px 0 0}.tool{border-top:1px solid #e3e5ec;margin-top:24px;padding-top:8px}details{margin-top:20px}</style>
