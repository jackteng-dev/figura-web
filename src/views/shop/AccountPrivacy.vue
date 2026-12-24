<script setup lang="ts">
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import TranslatedText from '@/components/TranslatedText.vue'
import { toDisplayString } from 'vue'
// Commerce V3 P11 §11.5: marketing consent, personal-data export and account deletion requests.
// Hidden entirely when the API reports the feature is off (404).
import { onMounted, ref } from 'vue'
import { tr } from '@/i18n'
import PasswordField from '@/components/PasswordField.vue'
import { canCancelDeletion, deletionLabel, CommandLatch } from '@/utils/accountSecurity'
import { CustomerApiError } from '@/api/customer'
import { privacyAvailable, saveConsent, listExports, requestExport, downloadExport, listDeletions, requestDeletion, cancelDeletion,
  type Consent, type ExportView, type Deletion } from '@/api/accountSecurity'

const loaded = ref(false), available = ref(false), consent = ref<Consent | null>(null), exports = ref<ExportView[]>([]), deletions = ref<Deletion[]>([])
const email = ref(false), push = ref(false), error = ref(''), notice = ref(''), busy = ref(false)
const exportPassword = ref(''), deletePassword = ref(''), reason = ref(''), confirmDelete = ref(false)
// Unknown results freeze the original requestId and body; see CommandLatch.
const latch = new CommandLatch(() => crypto.randomUUID()), uncertain = ref('')
const date = (v: string | null) => v ? new Date(v).toLocaleString() : '—'
const open = () => deletions.value.find(d => d.status === 'REQUESTED' || d.status === 'APPROVED')

async function load() {
  try {
    const c = await privacyAvailable(); loaded.value = true
    if (!c) { available.value = false; return }
    available.value = true; consent.value = c; email.value = c.marketingEmail; push.value = c.marketingPush
    ;[exports.value, deletions.value] = await Promise.all([listExports(), listDeletions()])
  } catch (e) { loaded.value = true; error.value = e instanceof Error ? e.message : tr('讀取失敗，請稍後再試') }
}
onMounted(load)
async function command<T>(kind: string, body: T, send: (requestId: string, body: T) => Promise<void>, done: string, after?: () => Promise<void>) {
  if (busy.value) return
  busy.value = true; error.value = ''; notice.value = ''
  const c = latch.prepare(kind, body)
  try {
    await send(c.requestId, c.body); latch.settle(false)
    notice.value = c.replay ? tr('已以原內容完成上一筆操作，畫面已更新為目前資料。') : tr(done)
    if (after) await after()
  } catch (e) {
    latch.settle(true, e instanceof CustomerApiError ? e.status : undefined)
    error.value = e instanceof Error ? e.message : tr('操作失敗，請稍後再試')
  } finally { busy.value = false; uncertain.value = latch.state?.uncertain ? latch.state.kind : '' }
}
const save = () => command('consent', { marketingEmail: email.value, marketingPush: push.value },
  async (id, b) => { consent.value = await saveConsent(id, b.marketingEmail, b.marketingPush) }, tr('行銷訊息設定已更新。'), load)
const exportNow = () => command('export', { password: exportPassword.value },
  async (id, b) => { await requestExport(id, b.password); exportPassword.value = '' }, tr('個人資料已準備好，可在 7 天內下載。'), async () => { exports.value = await listExports() })
const download = async (id: string) => {
  if (busy.value) return
  busy.value = true; error.value = ''
  try { await downloadExport(id) } catch (e) { error.value = e instanceof Error ? e.message : tr('下載失敗，請稍後再試') } finally { busy.value = false }
}
const remove = () => {
  if (!confirmDelete.value && uncertain.value !== 'delete') { error.value = tr('請先勾選確認'); return }
  return command('delete', { password: deletePassword.value, reason: reason.value },
    async (id, b) => { await requestDeletion(id, b.password, b.reason); deletePassword.value = ''; reason.value = ''; confirmDelete.value = false },
    tr('已收到刪除申請。7 天冷靜期內可以取消。'), async () => { deletions.value = await listDeletions() })
}
const cancel = (d: Deletion) => command('cancel:' + d.id, { id: d.id }, async (id, b) => { await cancelDeletion(b.id, id) }, tr('已取消刪除申請。'), async () => { deletions.value = await listDeletions() })
</script>
<template>
  <section class="shop-panel">
    <h1>{{ tr('隱私與個人資料') }}</h1>
    <template v-if="!loaded"><LoadingSkeleton v-if="!error" /></template>
    <p v-else-if="!available" class="muted">{{ tr('此功能目前未開放。如需匯出或刪除個人資料，請聯絡客服。') }}</p>
    <template v-else>
      <p v-if="error" class="shop-error" role="alert">{{ error }}</p>
      <p v-if="notice" class="shop-success" role="status">{{ notice }}</p>
      <p v-if="uncertain" class="shop-error" role="status">{{ tr('上一筆操作結果未確認。再按一次會以「原本送出的內容」重試，不會套用你之後的修改。') }}</p>

      <h2>{{ tr('行銷訊息') }}</h2>
      <p class="muted">{{ tr('訂單、預購與帳號安全通知不受此設定影響。') }}</p>
      <form @submit.prevent="save">
        <label class="shop-check"><input v-model="email" type="checkbox">{{ tr('同意接收促銷 Email') }}</label>
        <label class="shop-check"><input v-model="push" type="checkbox">{{ tr('同意接收促銷推播') }}</label>
        <button class="shop-button" :disabled="busy">{{ tr('儲存') }}</button>
      </form>
      <details v-if="consent?.history.length"><summary>{{ tr('變更紀錄') }}</summary>
        <ul class="small"><li v-for="h in consent.history" :key="h.version">{{ tr('{createdAt}・Email {value}・推播 {value2}・{source}', { createdAt: toDisplayString(date(h.createdAt)), value: toDisplayString(h.marketingEmail ? '✓' : '✕'), value2: toDisplayString(h.marketingPush ? '✓' : '✕'), source: toDisplayString(h.source) }) }}</li></ul>
      </details>

      <h2>{{ tr('匯出個人資料') }}</h2>
      <p class="muted">{{ tr('產生一份 JSON 檔，包含會員資料、地址、訂單、點數、評價與設定。每 24 小時可匯出一次，檔案保留 7 天。') }}</p>
      <form @submit.prevent="exportNow">
        <label for="export-password">{{ tr('請輸入目前密碼') }}</label><PasswordField id="export-password" v-model="exportPassword" autocomplete="current-password" required />
        <button class="shop-button" :disabled="busy">{{ tr('產生匯出檔') }}</button>
      </form>
      <ul v-if="exports.length" class="small">
        <li v-for="x in exports" :key="x.id">{{ tr('{createdAt}・{value} KB・', { createdAt: toDisplayString(date(x.createdAt)), value: toDisplayString(Math.ceil(x.sizeBytes / 1024)) }) }} <button v-if="x.status === 'READY'" type="button" class="link-btn" :disabled="busy" @click="download(x.id)">{{ tr('下載') }}</button>
          <span v-else>{{ tr('已過期') }}</span></li>
      </ul>

      <h2>{{ tr('刪除帳號') }}</h2>
      <template v-if="open()">
        <p><TranslatedText :source="'目前狀態：{status}（冷靜期至 {coolingUntil}）'" :params="{ coolingUntil: date(open()!.coolingUntil) }"><template #status><strong>{{ deletionLabel(open()!.status) }}</strong></template></TranslatedText></p>
        <p v-if="open()!.blockers.length" class="muted">{{ tr('需先完成：{value}', { value: toDisplayString(open()!.blockers.join('、')) }) }}</p>
        <button v-if="canCancelDeletion(open()!.status, open()!.coolingUntil)" type="button" class="shop-button secondary" :disabled="busy" @click="cancel(open()!)">{{ tr('取消刪除申請') }}</button>
      </template>
      <form v-else @submit.prevent="remove">
        <p class="muted">{{ tr('申請後有 7 天冷靜期，期間可以取消。審核通過且沒有未完成的訂單後，帳號會被停用並移除可識別的個人資料；訂單與付款紀錄依法保留一段期間後再匿名化。') }}</p>
        <label for="delete-password">{{ tr('請輸入目前密碼') }}</label><PasswordField id="delete-password" v-model="deletePassword" autocomplete="current-password" required />
        <label for="delete-reason">{{ tr('原因（選填）') }}</label><textarea id="delete-reason" v-model="reason" maxlength="500" rows="2"></textarea>
        <label class="shop-check"><input v-model="confirmDelete" type="checkbox">{{ tr('我了解刪除後無法復原') }}</label>
        <button class="shop-button danger" :disabled="busy">{{ tr('申請刪除帳號') }}</button>
      </form>
      <details v-if="deletions.length"><summary>{{ tr('申請紀錄') }}</summary>
        <ul class="small"><li v-for="d in deletions" :key="d.id">{{ tr('{createdAt}・{value}', { createdAt: toDisplayString(date(d.createdAt)), value: toDisplayString(tr(deletionLabel(d.status))) }) }}<template v-if="d.reviewNote">{{ tr('・{reviewNote}', { reviewNote: toDisplayString(d.reviewNote) }) }}</template></li></ul>
      </details>
    </template>
  </section>
</template>
<style scoped>
h2{font-size:18px;margin:28px 0 8px}.muted{color:#4b5060;font-size:14px}.small{font-size:14px;padding-left:18px}
.secondary{background:#4b5060}.danger{background:#b42318}.link-btn{border:0;background:transparent;color:#1d4ed8;text-decoration:underline;font:inherit;cursor:pointer;padding:2px}
textarea{width:100%;box-sizing:border-box}
</style>
