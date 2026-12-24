<script setup lang="ts">
// Commerce V3 P11 §11.6: purchase limits / risk rules and the review queue.
import { computed, onMounted, ref } from 'vue'
import { useUserInfoStore } from '@/stores/userInfo'
import { tr } from '@/i18n'
import { RISK_TYPES, buildRiskParams, describeParams, riskFields, riskTypeLabel, type RiskType } from '@/utils/accountSecurity'
import { riskRules, createRiskRule, updateRiskRule, riskEvents, reviewRiskEvent, type RiskRule, type RiskEvent, type Page } from '@/api/accountSecurity'

const user = useUserInfoStore(), has = (c: string) => user.permissions.some(p => p.code === c)
const canRead = computed(() => has('risk.read')), canCreate = computed(() => has('risk.write')), canUpdate = computed(() => has('risk.write.update'))
const canEvents = computed(() => has('risk.read.events')), canReview = computed(() => has('risk.review'))
const rules = ref<RiskRule[]>([]), events = ref<Page<RiskEvent>>(), eventStatus = ref('OPEN'), page = ref(1)
const error = ref(''), message = ref(''), busy = ref(false)
const type = ref<RiskType>('PRODUCT_LIMIT'), action = ref<'BLOCK' | 'REVIEW'>('BLOCK'), publicMessage = ref(''), form = ref<Record<string, string>>({})
const notes = ref<Record<string, string>>({})
const pending = ref<{ key: string; requestId: string } | null>(null)
const date = (v: string | null) => v ? new Date(v).toLocaleString() : '—'
function rid(key: string) { if (pending.value?.key !== key) pending.value = { key, requestId: crypto.randomUUID() }; return pending.value.requestId }

async function load() {
  error.value = ''
  try {
    if (canRead.value) rules.value = await riskRules()
    if (canEvents.value) events.value = await riskEvents(eventStatus.value || undefined, page.value)
  } catch (e: any) { error.value = e.response?.data?.message || tr('資料暫時無法載入，請稍後重試。') }
}
onMounted(load)
async function guarded(fn: () => Promise<void>) {
  if (busy.value) return
  busy.value = true; error.value = ''; message.value = ''
  try { await fn(); pending.value = null }
  catch (e: any) { const s = e.response?.status; if (s && s < 500) pending.value = null; error.value = e.response?.data?.message || tr('結果未確認，請以同一操作重試。'); if (s === 409) await load() }
  finally { busy.value = false }
}
const create = () => guarded(async () => {
  const built = buildRiskParams(type.value, form.value); if (built.error) { error.value = tr(built.error); return }
  if (!publicMessage.value.trim()) { error.value = tr('請填寫顧客可見訊息'); return }
  const body = { type: type.value, params: built.params!, action: action.value, publicMessage: publicMessage.value.trim(), enabled: true }
  await createRiskRule({ requestId: rid('create:' + JSON.stringify(body)), ...body })
  form.value = {}; publicMessage.value = ''; message.value = tr('規則已新增。'); await load()
})
const toggle = (r: RiskRule) => guarded(async () => {
  const body = { type: r.type, params: r.params, action: r.action, publicMessage: r.publicMessage, enabled: !r.enabled, expectedVersion: r.version }
  await updateRiskRule(r.id, { requestId: rid('toggle:' + r.id + r.version), ...body }); message.value = tr('規則已更新。'); await load()
})
const review = (e: RiskEvent, act: 'approve' | 'reject') => guarded(async () => {
  const note = (notes.value[e.id] ?? '').trim()
  if (act === 'reject' && !confirm(tr('駁回會取消此訂單並釋放保留的庫存或配額。確定駁回？'))) return
  await reviewRiskEvent(e.id, act, { requestId: rid(act + e.id + e.version + note), expectedVersion: e.version, note: note || undefined })
  message.value = tr('已處理。'); await load()
})
</script>
<template>
  <section v-if="canRead || canEvents" class="card"><div class="card-body">
    <h1>{{ tr('限購與風險規則') }}</h1>
    <p>{{ tr('啟用風險控管後，符合規則的訂單會被拒絕，或暫停付款以等待審核。') }}</p>
    <p v-if="error" role="alert" class="err">{{ error }}</p><p v-if="message" role="status">{{ message }}</p>

    <template v-if="canRead">
      <h2>{{ tr('規則') }}</h2>
      <div class="table-wrap"><table class="compact-records"><thead><tr><th>{{ tr('類型') }}</th><th>{{ tr('條件') }}</th><th>{{ tr('處置') }}</th><th>{{ tr('顧客可見訊息') }}</th><th>{{ tr('狀態') }}</th><th></th></tr></thead>
        <tbody><tr v-for="r in rules" :key="r.id"><td :data-label="tr('類型')">{{ tr(riskTypeLabel(r.type)) }}</td><td :data-label="tr('條件')">{{ describeParams(r.type, r.params) }}</td><td :data-label="tr('處置')">{{ r.action === 'BLOCK' ? tr('拒絕下單') : tr('等待審核') }}</td><td :data-label="tr('顧客可見訊息')">{{ r.publicMessage }}</td>
          <td :data-label="tr('狀態')">{{ r.enabled ? tr('啟用') : tr('停用') }}</td><td :data-label="tr('操作')"><button v-if="canUpdate" :disabled="busy" @click="toggle(r)">{{ r.enabled ? tr('停用') : tr('啟用') }}</button></td></tr></tbody></table></div>
      <form v-if="canCreate" class="new" @submit.prevent="create"><h3>{{ tr('新增規則') }}</h3>
        <label>{{ tr('類型') }} <select v-model="type" @change="form = {}"><option v-for="t in RISK_TYPES" :key="t.type" :value="t.type">{{ tr(t.label) }}</option></select></label>
        <p class="hint">{{ tr(RISK_TYPES.find(t => t.type === type)!.hint) }}</p>
        <label v-if="type === 'PRODUCT_LIMIT'">{{ tr('商品編號') }} <input v-model="form.productId" maxlength="36" required></label>
        <label v-for="f in riskFields(type)" :key="f.key">{{ tr(f.label) }} <input v-model="form[f.key]" inputmode="numeric" :required="f.required"></label>
        <label>{{ tr('處置') }} <select v-model="action"><option value="BLOCK">{{ tr('拒絕下單') }}</option><option value="REVIEW">{{ tr('等待審核') }}</option></select></label>
        <label>{{ tr('顧客可見訊息') }} <input v-model="publicMessage" maxlength="200" required :placeholder="tr('例：此商品每人限購 2 件')"></label>
        <button :disabled="busy">{{ tr('新增') }}</button>
      </form>
    </template>

    <template v-if="canEvents">
      <h2>{{ tr('待審核訂單') }}</h2>
      <label>{{ tr('狀態') }} <select v-model="eventStatus" @change="page = 1; load()"><option value="OPEN">{{ tr('等待審核') }}</option><option value="APPROVED">{{ tr('已通過') }}</option><option value="REJECTED">{{ tr('已拒絕') }}</option><option value="">{{ tr('全部') }}</option></select></label>
      <div class="table-wrap"><table><thead><tr><th>{{ tr('時間') }}</th><th>{{ tr('規則') }}</th><th>{{ tr('訂單') }}</th><th>{{ tr('說明') }}</th><th>{{ tr('狀態') }}</th><th></th></tr></thead>
        <tbody><tr v-for="e in events?.items" :key="e.id"><td>{{ date(e.createdAt) }}</td><td>{{ tr(riskTypeLabel(e.ruleType)) }}</td>
          <td>{{ e.orderKind === 'STOCK' ? tr('現貨') : tr('預購') }} {{ e.orderId.slice(0, 8) }}…</td><td>{{ e.detail }}</td>
          <td>{{ e.status === 'OPEN' ? tr('等待審核') : e.status === 'APPROVED' ? tr('已通過') : e.status === 'REJECTED' ? tr('已拒絕') : e.status }}<template v-if="e.reviewNote"><br><small>{{ e.reviewNote }}</small></template></td>
          <td><template v-if="canReview && e.status === 'OPEN'"><input v-model="notes[e.id]" :placeholder="tr('備註')" maxlength="2000">
            <button :disabled="busy" @click="review(e, 'approve')">{{ tr('核准') }}</button><button class="danger" :disabled="busy" @click="review(e, 'reject')">{{ tr('駁回') }}</button></template></td></tr></tbody></table></div>
      <nav :aria-label="tr('分頁')"><button :disabled="page <= 1" @click="page--; load()">{{ tr('上一頁') }}</button> {{ page }}
        <button :disabled="!events || page * events.pageSize >= events.total" @click="page++; load()">{{ tr('下一頁') }}</button></nav>
    </template>
  </div></section>
</template>
<style scoped>button{margin:3px}.danger{color:#b42318}.err{color:#b42318}.table-wrap{overflow:auto}td,th{padding:8px;vertical-align:top;border-bottom:1px solid #e5e7eb}
label{display:block;margin:8px 0}input,select{padding:6px;border:1px solid #aaa;border-radius:4px;max-width:100%}.new{border:1px solid #e5e7eb;border-radius:8px;padding:12px;margin:12px 0}.hint{color:#4b5060;font-size:13px}</style>
