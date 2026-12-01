<script setup lang="ts">
// Commerce V3 P11 §11.5: staff review of account deletion requests.
// privacy.read lists; privacy.review approves / rejects / executes. Execute is irreversible.
import { computed, onMounted, ref } from 'vue'
import { useUserInfoStore } from '@/stores/userInfo'
import { tr } from '@/i18n'
import { deletionLabel } from '@/utils/accountSecurity'
import { adminDeletions, reviewDeletion, type DeletionAdmin, type Page } from '@/api/accountSecurity'

const user = useUserInfoStore()
const canRead = computed(() => user.permissions.some(p => p.code === 'privacy.read'))
const canReview = computed(() => user.permissions.some(p => p.code === 'privacy.review'))
const status = ref('REQUESTED'), page = ref(1), data = ref<Page<DeletionAdmin>>(), loading = ref(false), busy = ref(false), error = ref(''), message = ref('')
const notes = ref<Record<string, string>>({})
// Unknown acknowledgement: retry with the same requestId and body.
const pending = ref<{ key: string; requestId: string } | null>(null)
const date = (v: string | null) => v ? new Date(v).toLocaleString() : '—'
const cooling = (d: DeletionAdmin) => Date.parse(d.request.coolingUntil) > Date.now()

async function load(next = page.value) {
  if (!canRead.value) return
  loading.value = true; error.value = ''
  try { data.value = await adminDeletions(status.value || undefined, next); page.value = next }
  catch (e: any) { error.value = e.response?.data?.message || tr('資料暫時無法載入，請稍後重試。') }
  finally { loading.value = false }
}
onMounted(() => load(1))
async function act(d: DeletionAdmin, action: 'approve' | 'reject' | 'execute') {
  if (busy.value) return
  const note = (notes.value[d.request.id] ?? '').trim()
  if (action === 'reject' && !note) { error.value = tr('駁回需填寫原因'); return }
  if (action === 'execute' && !confirm(tr('執行後會停用帳號並移除可識別個資，無法復原。確定執行？'))) return
  const key = `${action}:${d.request.id}:${d.request.version}:${note}`
  if (pending.value?.key !== key) pending.value = { key, requestId: crypto.randomUUID() }
  busy.value = true; error.value = ''; message.value = ''
  try {
    await reviewDeletion(d.request.id, action, { requestId: pending.value.requestId, expectedVersion: d.request.version, note: note || undefined, confirm: action === 'execute' ? true : undefined })
    pending.value = null; message.value = tr('已處理。'); await load()
  } catch (e: any) {
    const s = e.response?.status
    if (s && s < 500) pending.value = null // definite answer: a new attempt gets a new requestId
    error.value = e.response?.data?.message || tr('結果未確認，請以同一操作重試。')
    if (s === 409) await load()
  } finally { busy.value = false }
}
</script>
<template>
  <section v-if="canRead" class="card"><div class="card-body">
    <h1>{{ tr('個資刪除申請') }}</h1>
    <p>{{ tr('核准後須等冷靜期結束，且顧客沒有未結訂單、預購、退貨或待核對款項，才能執行。執行會匿名化顧客資料；訂單與付款紀錄依保留年限保存。') }}</p>
    <p v-if="error" role="alert" class="err">{{ error }}</p><p v-if="message" role="status">{{ message }}</p>
    <label>{{ tr('狀態') }} <select v-model="status" @change="load(1)"><option value="">{{ tr('全部') }}</option>
      <option v-for="s in ['REQUESTED','APPROVED','REJECTED','CANCELLED','EXECUTED']" :key="s" :value="s">{{ tr(deletionLabel(s)) }}</option></select></label>
    <div class="table-wrap"><table>
      <thead><tr><th>{{ tr('申請時間') }}</th><th>{{ tr('顧客') }}</th><th>{{ tr('狀態') }}</th><th>{{ tr('冷靜期至') }}</th><th>{{ tr('原因') }}</th><th>{{ tr('未結項目') }}</th><th>{{ tr('處理') }}</th></tr></thead>
      <tbody><tr v-for="d in data?.items" :key="d.request.id">
        <td>{{ date(d.request.createdAt) }}</td><td>{{ d.customerName }}<br><small>{{ d.customerId.slice(0, 8) }}…</small></td>
        <td>{{ tr(deletionLabel(d.request.status)) }}<template v-if="d.request.reviewNote"><br><small>{{ d.request.reviewNote }}</small></template></td>
        <td>{{ date(d.request.coolingUntil) }}</td><td>{{ d.request.reason || '—' }}</td><td>{{ d.request.blockers.join('、') || '—' }}</td>
        <td>
          <template v-if="canReview && (d.request.status === 'REQUESTED' || d.request.status === 'APPROVED')">
            <input v-model="notes[d.request.id]" :placeholder="tr('備註（駁回必填）')" maxlength="2000">
            <button v-if="d.request.status === 'REQUESTED'" :disabled="busy" @click="act(d, 'approve')">{{ tr('核准') }}</button>
            <button :disabled="busy" @click="act(d, 'reject')">{{ tr('駁回') }}</button>
            <button v-if="d.request.status === 'APPROVED'" class="danger" :disabled="busy || cooling(d) || d.request.blockers.length > 0" @click="act(d, 'execute')">{{ tr('執行刪除') }}</button>
          </template>
        </td>
      </tr></tbody>
    </table></div>
    <nav :aria-label="tr('分頁')"><button :disabled="loading || page <= 1" @click="load(page - 1)">{{ tr('上一頁') }}</button> {{ page }}
      <button :disabled="loading || !data || page * data.pageSize >= data.total" @click="load(page + 1)">{{ tr('下一頁') }}</button></nav>
  </div></section>
</template>
<style scoped>button{margin:3px}.danger{color:#b42318}.err{color:#b42318}.table-wrap{overflow:auto}td,th{padding:8px;vertical-align:top;border-bottom:1px solid #e5e7eb}input,select{padding:5px;border:1px solid #aaa;border-radius:4px}</style>
