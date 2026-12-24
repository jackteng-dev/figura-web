<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import { isMaintenanceError } from '@/utils/maintenance'
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'

import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute } from 'vue-router'
import { useUserInfoStore } from '@/stores/userInfo'
import { members, memberDetail, memberTiers, adjustMember, correctBirthday, type Member, type MemberDetail, type TierView, type Adjust, type Account } from '@/api/loyalty'
import { adjustmentError, loyaltyFailure, loyaltyStatus, loyaltyTime, tierReasonLabel } from '@/utils/loyalty'
import { money } from '@/api/catalog'
import LoyaltySummary from '@/components/loyalty/LoyaltySummary.vue'
import LoyaltyLedger from '@/components/loyalty/LoyaltyLedger.vue'
import CustomerIdentitiesPanel from './CustomerIdentitiesPanel.vue'

const route = useRoute(), user = useUserInfoStore()
const has = (code: string) => user.permissions.some(p => (p.code || p.name) === code)
const id = computed(() => typeof route.params.id === 'string' ? route.params.id : '')
const rows = ref<Member[]>([]), detail = ref<MemberDetail>(), tiers = ref<TierView[]>([]), q = ref(''), tierId = ref(''), page = ref(1)
const busy = ref(false), ready = ref(false), error = ref(''), notice = ref(''), tierError = ref(''), birthday = ref(''), birthdayUncertain = ref(false)
const account = ref<Account>('POINTS'), delta = ref(0), reason = ref(''), ledgerAccount = ref<Account>('POINTS')
const pending = shallowRef<{ id: string; body: Adjust }>()
const frozen = computed(() => busy.value || !!pending.value)
let generation = 0, active = true
async function read() {
 const target = id.value, token = ++generation
 ready.value = false
 if (target) {
  const result = await memberDetail(target)
  if (!active || token !== generation || target !== id.value) return
  detail.value = result; birthday.value = result.summary.birthday || ''; birthdayUncertain.value = false
 } else {
  const result = await members(q.value.trim(), tierId.value, page.value)
  if (!active || token !== generation || target !== id.value) return
  rows.value = result; detail.value = undefined
 }
 ready.value = true
}
async function load() { if (frozen.value) return; busy.value = true; error.value = ''; try { await read() } catch (e) { error.value = loyaltyFailure(e) } finally { busy.value = false } }
async function loadTiers() { if (!has('tiers.list')) return; tierError.value = ''; try { tiers.value = await memberTiers() } catch (e) { tierError.value = loyaltyFailure(e) } }
async function search(nextPage = 1) { if (frozen.value) return; page.value = nextPage; await load() }
function adjust() {
 if (frozen.value || !ready.value || !has('members.adjust')) return
 const body: Adjust = { requestId: crypto.randomUUID(), account: account.value, delta: delta.value, reason: reason.value.trim() }
 const invalid = adjustmentError(body)
 if (invalid) { error.value = invalid; return }
 if (!window.confirm(tr('確認{value}調整 {value2}{value3}？', { value: String((account.value === 'POINTS' ? tr('點數') : tr('購物金')) ?? ''), value2: String(delta.value > 0 ? '+' : ''), value3: String((delta.value) ?? '') }))) return
 pending.value = { id: id.value, body: Object.freeze(body) }; void execute()
}
async function execute() {
 if (busy.value || !pending.value) return
 const action = pending.value
 busy.value = true; error.value = ''; notice.value = ''
 try {
  const result = await adjustMember(action.id, action.body)
  if (!active || pending.value !== action) return
  if (!result?.id || !Number.isFinite(result.balanceAfter)) throw new Error(tr('無法判讀操作回應'))
  pending.value = undefined; reason.value = ''; delta.value = 0; notice.value = tr('調整已確認。')
  try { await read() } catch { error.value = tr('調整已確認，但資料讀取失敗。請重新載入，不會再次送出調整。') }
 } catch (e) {
  if (!active || pending.value !== action) return
  const status = loyaltyStatus(e)
  if (status && [400, 401, 403, 404, 409, 422].includes(status)) {
   pending.value = undefined; ready.value = false; error.value = loyaltyFailure(e)
   try { await read() } catch { error.value += tr('；重新載入失敗，請重新核對。') }
  } else error.value = tr('調整結果未確認。請重試原操作，同一 requestId 與內容將保留；重新整理前請先核對明細。')
 } finally { busy.value = false }
}
async function saveBirthday() {
 if (frozen.value || !ready.value || birthdayUncertain.value || !has('members.birthday') || !birthday.value || !window.confirm(tr('確認更正這位會員的生日？'))) return
 busy.value = true; error.value = ''; notice.value = ''
 try {
  const result = await correctBirthday(id.value, birthday.value)
  if (detail.value) detail.value.summary = result
  notice.value = tr('會員生日已更正。')
 } catch (e) {
  if (isMaintenanceError(e)) { error.value = tr('系統維護中，尚未儲存；輸入內容已保留，請稍後再儲存。'); return }
  birthdayUncertain.value = true; error.value = loyaltyFailure(e) + tr(' 請重新載入核對生日後再操作。')
 } finally { busy.value = false }
}
const mayLeave = () => !busy.value && (!pending.value || window.confirm(tr('調整結果尚未確認，離開會失去原 requestId。請先重試原操作或核對明細。確定離開？')))
onBeforeRouteLeave(mayLeave); onBeforeRouteUpdate(mayLeave)
const unload = (e: BeforeUnloadEvent) => { if (pending.value) { e.preventDefault(); e.returnValue = '' } }
window.addEventListener('beforeunload', unload)
onBeforeUnmount(() => { active = false; generation++; window.removeEventListener('beforeunload', unload) })
watch(id, async () => { pending.value = undefined; detail.value = undefined; rows.value = []; reason.value = ''; delta.value = 0; error.value = ''; notice.value = ''; birthdayUncertain.value = false; await load() }, { immediate: true })
void loadTiers()
</script>
<template><section class="card members-admin"><div class="card-body">
 <nav class="actions" :aria-label="tr('會員管理')"><router-link v-if="has('members.list')" to="/admin/members">{{ tr('會員列表') }}</router-link><router-link v-if="has('tiers.list')" to="/admin/member-tiers">{{ tr('等級設定') }}</router-link><router-link v-if="has('members.segments')" to="/admin/members/segments">{{ tr('會員分群') }}</router-link></nav>
 <h1>{{ id ? tr('會員詳情') : tr('會員管理') }}</h1><p v-if="error" role="alert" class="error">{{ error }}</p><p v-if="notice" role="status" class="success">{{ notice }}</p><p v-if="busy" role="status">{{ tr('處理中…') }}</p><button :disabled="frozen" @click="load">{{ tr("重新載入") }}</button><button v-if="pending" :disabled="busy" @click="execute">{{ tr('重試原調整') }}</button><p v-if="pending">{{ tr('未確認操作：{requestId}。表單已鎖定，重試會使用原會員與原內容。', { requestId: toDisplayString(pending.body.requestId) }) }}</p>
 <CustomerIdentitiesPanel v-if="id && detail && ready && has('identities.read')" :key="id" :customer-id="id" />
 <template v-if="!id"><form class="actions" @submit.prevent="search()"><fieldset :disabled="frozen"><legend>{{ tr('查詢會員') }}</legend><label>{{ tr('搜尋 Email、電話或姓名') }}<input v-model="q" type="search"></label><label>{{ tr('會員等級') }}<select v-model="tierId" :disabled="!has('tiers.list') || !!tierError"><option value="">{{ tr('所有等級') }}</option><option v-for="t in tiers" :key="t.id" :value="t.id">{{ t.name }}</option></select></label><button type="submit">{{ tr("搜尋") }}</button></fieldset></form><p v-if="tierError" class="error" role="alert">{{ tr('等級選項讀取失敗：{tierError}', { tierError: toDisplayString(tierError) }) }} <button :disabled="frozen" @click="loadTiers">{{ tr('重新讀取等級') }}</button></p>
  <div v-if="ready" class="table-scroll"><table><thead><tr><th>{{ tr('會員／聯絡方式') }}</th><th>{{ tr('等級') }}</th><th>{{ tr('近 365 天淨消費') }}</th><th>{{ tr('點數') }}</th><th>{{ tr('購物金') }}</th><th>{{ tr('註冊時間') }}</th><th>{{ tr('操作') }}</th></tr></thead><tbody><tr v-for="m in rows" :key="m.id"><td>{{ m.displayName || tr('會員') }}<br>{{ m.email || '—' }}<br>{{ m.phone || '—' }}</td><td>{{ m.tierName || tr('未分級') }}</td><td>{{ money(m.spendTwd) }}</td><td>{{ m.points }}</td><td>{{ money(m.credit) }}</td><td>{{ loyaltyTime(m.createdAt) }}</td><td><router-link v-if="has('members.detail')" :to="'/admin/members/' + m.id">{{ tr('查看詳情') }}</router-link></td></tr><tr v-if="!rows.length"><td colspan="7"><EmptyState compact>{{ tr('沒有符合條件的會員。') }}</EmptyState></td></tr></tbody></table></div>
  <nav class="actions" :aria-label="tr('會員分頁')"><button :disabled="frozen || page <= 1" @click="search(page - 1)">{{ tr("上一頁") }}</button><span>{{ tr('第 {page} 頁', { page: toDisplayString(page) }) }}</span><button :disabled="frozen || !ready || rows.length < 20 || page >= 10000" @click="search(page + 1)">{{ tr("下一頁") }}</button></nav>
 </template>
 <template v-if="id && detail && ready"><h2>{{ detail.member.displayName || detail.member.email || detail.member.phone || tr('會員') }}</h2><p>{{ tr('{value} · {value2} · 註冊 {createdAt}', { value: toDisplayString(detail.member.email || tr('無 Email')), value2: toDisplayString(detail.member.phone || tr('無電話')), createdAt: toDisplayString(loyaltyTime(detail.member.createdAt)) }) }}</p><p>{{ tr('會員編號：{id}', { id: toDisplayString(detail.member.id) }) }}</p><LoyaltySummary :summary="detail.summary" />
  <section v-if="has('members.adjust')"><h2>{{ tr('調整點數／購物金') }}</h2><p>{{ tr('正數增加、負數扣除，每次最多 ±1,000,000，不能扣成負餘額。原因必填。') }}</p><form @submit.prevent="adjust"><fieldset :disabled="frozen"><legend>{{ tr('人工調整') }}</legend><label>{{ tr('帳戶') }}<select v-model="account"><option value="POINTS">{{ tr('點數') }}</option><option value="CREDIT">{{ tr('購物金') }}</option></select></label><label>{{ tr('調整量（含正負號）') }}<input v-model.number="delta" type="number" step="1" min="-1000000" max="1000000" required></label><label>{{ tr('原因') }}<textarea v-model="reason" maxlength="500" required rows="3" /></label><button type="submit">{{ tr('確認調整') }}</button></fieldset></form></section>
  <section><h2>{{ tr('生日') }}</h2><p>{{ tr('目前生日：{value}', { value: toDisplayString(detail.summary.birthday || tr('未設定')) }) }}</p><form v-if="has('members.birthday')" @submit.prevent="saveBirthday"><fieldset :disabled="frozen || birthdayUncertain"><legend>{{ tr('更正會員生日') }}</legend><label>{{ tr('生日') }}<input v-model="birthday" type="date" required></label><button type="submit">{{ tr('儲存生日更正') }}</button></fieldset></form></section>
  <h2>{{ tr('帳務明細') }}</h2><p>{{ tr('各帳戶顯示最近 50 筆。') }}</p><div class="actions" role="group" :aria-label="tr('帳戶類別')"><button :aria-pressed="ledgerAccount === 'POINTS'" @click="ledgerAccount = 'POINTS'">{{ tr('點數') }}</button><button :aria-pressed="ledgerAccount === 'CREDIT'" @click="ledgerAccount = 'CREDIT'">{{ tr('購物金') }}</button></div><LoyaltyLedger :entries="ledgerAccount === 'POINTS' ? detail.points : detail.credit" />
  <h2>{{ tr('等級歷程') }}</h2><p>{{ tr('最近 50 筆。') }}</p><div class="table-scroll"><table><thead><tr><th>{{ tr('時間') }}</th><th>{{ tr('異動') }}</th><th>{{ tr('原因') }}</th><th>{{ tr('淨消費') }}</th><th>{{ tr('說明') }}</th></tr></thead><tbody><tr v-for="(h, i) in detail.tierHistory" :key="i"><td>{{ loyaltyTime(h.created_at) }}</td><td>{{ h.from_tier || tr('未分級') }} → {{ h.to_tier || tr('未分級') }}</td><td>{{ tr(tierReasonLabel(h.reason)) }}</td><td>{{ money(h.spend_twd) }}</td><td>{{ h.note || '—' }}</td></tr><tr v-if="!detail.tierHistory.length"><td colspan="5"><EmptyState compact>{{ tr('沒有等級歷程。') }}</EmptyState></td></tr></tbody></table></div>
 </template>
</div></section></template>
<style scoped>.members-admin{min-width:0;overflow-wrap:anywhere}h1{font-size:26px}h2{font-size:21px;margin-top:24px}.actions{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin:16px 0}fieldset{display:flex;flex-wrap:wrap;align-items:end;gap:14px;border:1px solid #e3e5ec;border-radius:10px;padding:16px;min-width:0}legend{float:none;width:auto;font-size:17px}label{display:flex;flex-direction:column;gap:6px;font-size:14px}input,select,textarea{font:inherit;padding:8px;border:1px solid #cbd0dc;border-radius:6px;max-width:100%;box-sizing:border-box;min-width:0}button{font:inherit;border:1px solid #cbd0dc;border-radius:6px;padding:8px 12px;background:#f5f6fa;color:#1b1f3b;margin:4px}button:disabled{opacity:.55}[aria-pressed=true]{background:#1b1f3b;color:white}.table-scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:12px;border-bottom:1px solid #e3e5ec;min-width:110px;vertical-align:top}.error{color:#b42318}.success{color:#146c43}</style>
