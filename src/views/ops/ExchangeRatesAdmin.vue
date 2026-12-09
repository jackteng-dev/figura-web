<script setup lang="ts">
import { toDisplayString } from 'vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { adminRates, saveRate, type AdminRates, type RateHistory } from '@/api/i18n'
import { rateCommands, rateSending, rateResults, resolvedRate } from '@/stores/i18nCommands'
import { useUserInfoStore } from '@/stores/userInfo'
import { getUserInfoService } from '@/api/user'
import { tr } from '@/i18n'
const user = useUserInfoStore(), actor = computed(() => user.info?.id ?? 0)
const canRead = computed(() => user.permissions.some(p => p.code === 'fx.read'))
const canWrite = computed(() => user.permissions.some(p => p.code === 'fx.write'))
const data = ref<AdminRates>(), page = ref(1), loading = ref(false), error = ref(''), message = ref('')
const currency = ref<'USD' | 'JPY'>('USD'), twdPerUnit = ref(''), effectiveAt = ref(''), note = ref('')
const pending = computed(() => rateCommands.get(actor.value)), busy = computed(() => rateSending.has(actor.value))
let generation = 0, mounted = true
onBeforeUnmount(() => {mounted = false; ++generation})
async function load(next = page.value) {
 if (!canRead.value || !mounted) return false
 const seq = ++generation, owner = actor.value
 loading.value = true; error.value = ''
 try { const result = await adminRates(next); if (seq !== generation || owner !== actor.value) return false; data.value = result; page.value = result.history.page; return true }
 catch (e: any) {if (seq === generation) error.value = e.response?.data?.message || tr('資料暫時無法載入，請稍後重試。'); return false}
 finally {if (seq === generation) loading.value = false}
}
async function latestRate(currency: 'USD' | 'JPY', owner: number) {
 // History is ordered by creation, not current effective time. The first row for
 // this currency is the latest appended rate, including a future scheduled rate.
 // The API serializes effective times monotonically for each currency.
 for (let next = 1; ; next++) {
  const result = await adminRates(next)
  if (!mounted || owner !== actor.value) return undefined
  const previous: RateHistory | undefined = result.history.items.find(row => row.currency === currency)
  if (previous) return previous
  if (next * result.history.pageSize >= result.history.total) return undefined
 }
}
async function submit() {
 if (!actor.value || !canWrite.value || busy.value) return
 const id = actor.value
 if (!pending.value) rateCommands.set(id, Object.freeze({ requestId: crypto.randomUUID(), currency: currency.value, twdPerUnit: twdPerUnit.value, ...(effectiveAt.value ? {effectiveAt: effectiveAt.value + ':00+08:00'} : {}), note: note.value, confirmLargeChange: false }))
 rateSending.add(id); error.value = ''; message.value = ''
 try {
  try {
   const identity = await getUserInfoService()
   if (identity.data.id !== id) { if (mounted && id === actor.value) error.value = tr('登入員工已變更，請重新載入並核對原操作。'); return }
  } catch { if (mounted && id === actor.value) error.value = tr('無法確認登入員工；已保留原操作，請重新登入後核對。'); return }
  const result = await saveRate(rateCommands.get(id)!)
  if (!result?.rate?.id || typeof result.replayed !== 'boolean') throw new Error('Unrecognized exchange-rate acknowledgement')
  rateCommands.delete(id)
  resolvedRate(id)
 } catch (e: any) {
  const status = e.response?.status, detail = e.response?.data
  if (status === 409 && (detail?.message === 'LARGE_CHANGE_CONFIRM_REQUIRED' || detail?.errorCode === 'LARGE_CHANGE_CONFIRM_REQUIRED')) {
   const original = rateCommands.get(id)!
   rateCommands.delete(id)
   if (!mounted || id !== actor.value) return
   let previous: RateHistory | undefined
   try { previous = await latestRate(original.currency, id) }
   catch { if (mounted && id === actor.value) error.value = tr('資料暫時無法載入，請稍後重試。'); return }
   if (!mounted || id !== actor.value) return
   if (!previous) { error.value = tr('資料暫時無法載入，請稍後重試。'); return }
   if (window.confirm(tr('匯率變動超過 20%，確認新增？{currency}：{old} → {next}', {currency: original.currency, old: previous.twdPerUnit + ' (' + previous.effectiveAt + ')', next: original.twdPerUnit}))) {
    // confirmLargeChange changes the body/fingerprint, so this MUST be a NEW requestId.
    rateCommands.set(id, Object.freeze({...original, requestId: crypto.randomUUID(), confirmLargeChange: true}))
    rateSending.delete(id); await submit(); return
   }
   error.value = tr('已取消匯率變更。')
  } else if (status && status >= 400 && status < 500 && status !== 408) {
   rateCommands.delete(id); if (mounted && id === actor.value) { await load(); error.value = detail?.message || tr('操作失敗，請稍後重試。') }
  } else if (mounted && id === actor.value) error.value = tr('結果尚未確認。請重試同一操作，表單暫時凍結。')
 } finally {rateSending.delete(id)}
}
watch(actor, () => {
 ++generation; data.value = undefined; message.value = ''; error.value = ''
 const command = pending.value
 currency.value = command?.currency || 'USD'; twdPerUnit.value = command?.twdPerUnit || ''; note.value = command?.note || ''
 effectiveAt.value = command?.effectiveAt?.slice(0,16) || ''
 void load(1)
}, {immediate: true})
watch(() => rateResults.get(actor.value), async result => {
 if (!result || !mounted) return
 message.value = tr('匯率已新增，所有交易仍以新台幣結帳。')
 await load(1) // Also refresh a newly mounted page when an older page's request finishes.
})
</script>
<template>
 <section v-if="canRead" class="card"><div class="card-body"><h1>{{tr('參考匯率')}}</h1><p>{{tr('外幣僅供參考，所有交易均以新台幣結帳。')}}</p>
  <p v-if="error" role="alert">{{error}}</p><p v-if="message" role="status">{{message}}</p>
  <button :disabled="loading || busy" @click="load()">{{tr('重新載入')}}</button>
  <h2>{{tr('目前匯率')}}</h2><ul><li v-for="rate in data?.current" :key="rate.currency">1 {{rate.currency}} = {{rate.twdPerUnit}} TWD · {{rate.effectiveAt}}</li></ul>
  <form v-if="canWrite" @submit.prevent="submit"><fieldset :disabled="busy || !!pending"><label>{{tr('幣別')}}<select v-model="currency"><option>USD</option><option>JPY</option></select></label><label>{{tr('每單位外幣的新台幣金額')}}<input v-model="twdPerUnit" inputmode="decimal" pattern="[0-9]{1,10}(\.[0-9]{1,8})?" required></label><label>{{tr('生效時間（台北，留空為現在）')}}<input v-model="effectiveAt" type="datetime-local" step="60"></label><label>{{tr('原因')}}<textarea v-model="note" maxlength="2000" required /></label></fieldset>
   <p v-if="pending" role="status">{{ tr("結果待核對，請使用原內容與操作編號重試。 {currency} {twdPerUnit} · {requestId}", { currency: toDisplayString(pending.currency), twdPerUnit: toDisplayString(pending.twdPerUnit), requestId: toDisplayString(pending.requestId) }) }}</p>
   <button :disabled="busy">{{tr(pending ? '重試同一操作' : '新增匯率')}}</button></form>
  <h2>{{tr('匯率歷史')}}</h2><div class="table-wrap"><table><thead><tr><th>{{tr('幣別')}}</th><th>{{tr('原值')}}</th><th>{{tr('新值')}}</th><th>{{tr('生效時間')}}</th><th>{{tr('原因')}}</th><th>{{tr('操作者')}}</th><th>{{tr('建立時間')}}</th></tr></thead><tbody><tr v-for="row in data?.history.items" :key="row.id"><td>{{row.currency}}</td><td>{{row.previousTwdPerUnit ?? '—'}}</td><td>{{row.twdPerUnit}}</td><td>{{row.effectiveAt}} <span v-if="row.scheduled">{{tr('排程中')}}</span></td><td>{{row.note}}</td><td>{{row.createdBy}}</td><td>{{row.createdAt}}</td></tr></tbody></table></div>
  <nav :aria-label="tr('分頁')"><button :disabled="loading || page <= 1" @click="load(page - 1)">{{tr('上一頁')}}</button> {{page}} <button :disabled="loading || !data || page * data.history.pageSize >= data.history.total" @click="load(page + 1)">{{tr('下一頁')}}</button></nav>
 </div></section>
</template>
<style scoped>label{display:block;margin:10px 0}input,textarea,select{display:block;max-width:100%;padding:7px;border:1px solid #aaa;border-radius:4px}fieldset{border:0;padding:0}button{margin:5px}.table-wrap{overflow:auto}td,th{padding:8px;white-space:nowrap;border-bottom:1px solid #ddd}</style>
