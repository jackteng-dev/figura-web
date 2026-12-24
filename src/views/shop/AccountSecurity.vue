<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import { toDisplayString } from 'vue'
// Commerce V3 P11 §11.1/§11.3/§11.4: customer MFA, sessions and security events.
// Secrets and backup codes live only in this component's memory; nothing is written to storage.
import { computed, onMounted, ref } from 'vue'
import { tr } from '@/i18n'
import PasswordField from '@/components/PasswordField.vue'
import { qrSvg } from '@/utils/qrcode'
import { backupCodesText, eventLabel, normalizeMfaCode, realmLabel, CommandLatch } from '@/utils/accountSecurity'
import { CustomerApiError } from '@/api/customer'
import { mfaStatus, mfaSetup, mfaEnable, mfaDisable, mfaRegenerate, listSessions, revokeSession, revokeOtherSessions, securityEvents,
  type MfaStatus, type MfaSetup, type SessionRow, type SecurityEvent } from '@/api/accountSecurity'

const status = ref<MfaStatus | null>(null), sessions = ref<SessionRow[]>([]), events = ref<SecurityEvent[]>([])
const error = ref(''), notice = ref(''), busy = ref(false)
const password = ref(''), code = ref(''), setup = ref<MfaSetup | null>(null), codes = ref<string[]>([])
const mode = ref<'idle' | 'setup' | 'disable' | 'regenerate'>('idle')
// Unknown results freeze the original requestId and body (CommandLatch); a definite answer releases them.
const latch = new CommandLatch(() => crypto.randomUUID()), uncertain = ref('')
const qr = computed(() => setup.value ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(qrSvg(setup.value.otpauthUri, 'M')) : '')
const date = (v: string | null) => v ? new Date(v).toLocaleString() : '—'

async function load() {
  try { [status.value, sessions.value, events.value] = await Promise.all([mfaStatus(), listSessions(), securityEvents()]) }
  catch (e) { error.value = e instanceof Error ? e.message : tr('讀取失敗，請稍後再試') }
}
onMounted(load)
function reset() { mode.value = 'idle'; password.value = ''; code.value = ''; setup.value = null; error.value = '' }
async function run(action: () => Promise<void>) {
  if (busy.value) return
  busy.value = true; error.value = ''; notice.value = ''
  try { await action() } catch (e) { error.value = e instanceof Error ? e.message : tr('操作失敗，請稍後再試') } finally { busy.value = false }
}
/** Sends a command through the latch: an unknown result is retried later with exactly the same body. */
async function command<T, R>(kind: string, body: T, send: (requestId: string, body: T) => Promise<R>): Promise<R> {
  const c = latch.prepare(kind, body)
  try { const r = await send(c.requestId, c.body); latch.settle(false); uncertain.value = ''; return r }
  catch (e) { latch.settle(true, e instanceof CustomerApiError ? e.status : undefined); uncertain.value = latch.state?.uncertain ? latch.state.kind : ''; throw e }
}
const startSetup = () => run(async () => { setup.value = await mfaSetup(password.value); password.value = '' })
const enable = () => run(async () => {
  const c = normalizeMfaCode(code.value, false); if (!c || !setup.value) { error.value = tr('請輸入 6 位數驗證碼'); return }
  const r = await command('enable', { setupToken: setup.value.setupToken, code: c }, (id, b) => mfaEnable(id, b.setupToken, b.code))
  codes.value = r.codes; setup.value = null; code.value = ''; mode.value = 'idle'
  notice.value = r.alreadyIssued ? tr('雙因素驗證已啟用（備用碼先前已顯示過）。') : tr('雙因素驗證已啟用，請立即保存下方備用碼。'); await load()
})
const disable = () => run(async () => {
  const c = normalizeMfaCode(code.value, true); if (!c) { error.value = tr('請輸入驗證碼或備用碼'); return }
  await command('disable', { password: password.value, code: c }, (id, b) => mfaDisable(id, b.password, b.code)); reset(); notice.value = tr('已停用雙因素驗證。'); await load()
})
const regenerate = () => run(async () => {
  const c = normalizeMfaCode(code.value, false); if (!c) { error.value = tr('請輸入 6 位數驗證碼'); return }
  const r = await command('regenerate', { code: c }, (id, b) => mfaRegenerate(id, b.code)); reset(); codes.value = r.codes
  notice.value = r.alreadyIssued ? tr('備用碼已重新產生（先前已顯示過）。') : tr('舊備用碼已全部失效，請保存新的備用碼。'); await load()
})
function downloadCodes() {
  const url = URL.createObjectURL(new Blob([backupCodesText(codes.value, new Date().toLocaleString())], { type: 'text/plain;charset=utf-8' }))
  const a = document.createElement('a'); a.href = url; a.download = 'figura-backup-codes.txt'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000)
}
const revoke = (s: SessionRow) => run(async () => { await command('revoke:' + s.realm + s.deviceId, { realm: s.realm, deviceId: s.deviceId }, (id, b) => revokeSession(b.realm, b.deviceId, id)); notice.value = tr('已登出該裝置。'); await load() })
const revokeOthers = () => run(async () => {
  if (!confirm(tr('確定要登出目前這個以外的所有裝置？'))) return
  await command('revoke-others', {}, id => revokeOtherSessions(id)); notice.value = tr('已登出其他所有裝置。'); await load()
})
</script>
<template>
  <section class="shop-panel">
    <h1>{{ tr('帳號安全') }}</h1>
    <p v-if="error" class="shop-error" role="alert">{{ error }}</p>
    <p v-if="notice" class="shop-success" role="status">{{ notice }}</p>
    <p v-if="uncertain" class="shop-error" role="status">{{ tr('上一筆操作結果未確認。再按一次會以「原本送出的內容」重試，不會套用你之後的修改。') }}</p>

    <h2>{{ tr('雙因素驗證') }}</h2>
    <template v-if="!status"><LoadingSkeleton v-if="!error" /></template>
    <p v-else-if="!status.available" class="muted">{{ tr('雙因素驗證目前未開放。') }}</p>
    <template v-else>
      <p>{{ status.enabled ? tr('已啟用：登入時除了密碼，還需要驗證 App 產生的 6 位數驗證碼。') : tr('未啟用。啟用後，登入時除了密碼還需要驗證碼，帳號更安全。') }}</p>
      <p v-if="status.enabled" class="muted">{{ tr('剩餘備用碼：{backupCodesRemaining}', { backupCodesRemaining: toDisplayString(status.backupCodesRemaining) }) }}</p>

      <div v-if="codes.length" class="codes" aria-live="polite">
        <p><strong>{{ tr('備用碼（只顯示這一次）') }}</strong>{{ tr('：手機遺失時，可用備用碼登入，每組只能用一次。') }}</p>
        <ol><li v-for="c in codes" :key="c"><code>{{ c }}</code></li></ol>
        <button type="button" class="shop-button" @click="downloadCodes">{{ tr('下載備用碼') }}</button>
        <button type="button" class="link-btn" @click="codes = []">{{ tr('我已保存') }}</button>
      </div>

      <div v-if="mode === 'idle'" class="actions">
        <button v-if="!status.enabled" type="button" class="shop-button" @click="mode = 'setup'">{{ tr('啟用雙因素驗證') }}</button>
        <template v-else>
          <button type="button" class="shop-button" @click="mode = 'regenerate'">{{ tr('重新產生備用碼') }}</button>
          <button type="button" class="shop-button secondary" @click="mode = 'disable'">{{ tr('停用雙因素驗證') }}</button>
        </template>
      </div>

      <form v-if="mode === 'setup' && !setup" @submit.prevent="startSetup">
        <label for="mfa-password">{{ tr('請輸入目前密碼') }}</label><PasswordField id="mfa-password" v-model="password" autocomplete="current-password" required />
        <button class="shop-button" :disabled="busy">{{ tr('下一步') }}</button> <button type="button" class="link-btn" @click="reset">{{ tr('取消') }}</button>
      </form>
      <form v-if="mode === 'setup' && setup" @submit.prevent="enable">
        <p>{{ tr('用驗證 App（如 Google Authenticator、1Password）掃描 QR code，或手動輸入金鑰。') }}</p>
        <img :src="qr" class="qr" :alt="tr('雙因素驗證 QR code')" width="200" height="200">
        <p class="secret"><span>{{ tr('金鑰') }}</span> <code>{{ setup.secret }}</code></p>
        <label for="mfa-code">{{ tr('輸入 App 顯示的 6 位數驗證碼') }}</label>
        <input id="mfa-code" v-model="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required>
        <button class="shop-button" :disabled="busy">{{ tr('確認啟用') }}</button> <button type="button" class="link-btn" @click="reset">{{ tr('取消') }}</button>
      </form>
      <form v-if="mode === 'disable'" @submit.prevent="disable">
        <label for="mfa-off-password">{{ tr('目前密碼') }}</label><PasswordField id="mfa-off-password" v-model="password" autocomplete="current-password" required />
        <label for="mfa-off-code">{{ tr('驗證碼或備用碼') }}</label><input id="mfa-off-code" v-model="code" autocomplete="one-time-code" maxlength="12" required>
        <button class="shop-button" :disabled="busy">{{ tr('停用') }}</button> <button type="button" class="link-btn" @click="reset">{{ tr('取消') }}</button>
      </form>
      <form v-if="mode === 'regenerate'" @submit.prevent="regenerate">
        <label for="mfa-regen-code">{{ tr('輸入 6 位數驗證碼') }}</label><input id="mfa-regen-code" v-model="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required>
        <button class="shop-button" :disabled="busy">{{ tr('重新產生') }}</button> <button type="button" class="link-btn" @click="reset">{{ tr('取消') }}</button>
      </form>
    </template>

    <h2>{{ tr('登入中的裝置') }}</h2>
    <p class="muted">{{ tr('IP 只顯示前段，裝置名稱為粗略判斷。') }}</p>
    <table v-if="sessions.length" class="table">
      <thead><tr><th>{{ tr('裝置') }}</th><th>{{ tr('類型') }}</th><th>{{ tr('最近使用') }}</th><th>IP</th><th></th></tr></thead>
      <tbody><tr v-for="s in sessions" :key="s.realm + s.deviceId">
        <td>{{ s.clientSummary }} <span v-if="s.current" class="badge">{{ tr('目前裝置') }}</span></td><td>{{ tr(realmLabel(s.realm)) }}</td>
        <td>{{ date(s.lastSeenAt) }}</td><td>{{ s.ipMasked }}</td>
        <td><button v-if="!s.current" type="button" class="link-btn" :disabled="busy" @click="revoke(s)">{{ tr('登出') }}</button></td>
      </tr></tbody>
    </table>
    <EmptyState v-else compact>{{ tr('沒有其他登入中的裝置。') }}</EmptyState>
    <button v-if="sessions.length > 1" type="button" class="shop-button secondary" :disabled="busy" @click="revokeOthers">{{ tr('登出其他所有裝置') }}</button>

    <h2>{{ tr('最近的安全紀錄') }}</h2>
    <ul v-if="events.length" class="events"><li v-for="e in events" :key="e.id">{{ tr('{createdAt}・{value}・{clientSummary}・{ipMasked}', { createdAt: toDisplayString(date(e.createdAt)), value: toDisplayString(tr(eventLabel(e.kind))), clientSummary: toDisplayString(e.clientSummary), ipMasked: toDisplayString(e.ipMasked) }) }}</li></ul>
    <EmptyState v-else compact>{{ tr('尚無紀錄。') }}</EmptyState>
  </section>
</template>
<style scoped>
h2{font-size:18px;margin:28px 0 8px}.muted{color:#4b5060;font-size:14px}.actions{display:flex;gap:10px;flex-wrap:wrap;margin:8px 0}
.secondary{background:#4b5060}.link-btn{border:0;background:transparent;color:#1d4ed8;text-decoration:underline;font:inherit;cursor:pointer;padding:4px}
.codes{border:1px solid #d6d9e0;border-radius:8px;padding:12px;margin:12px 0}.codes ol{columns:2;margin:8px 0 12px}
.secret code{word-break:break-all}.table{width:100%;border-collapse:collapse;font-size:14px}.table th,.table td{border-bottom:1px solid #e5e7eb;padding:6px;text-align:left}
.badge{font-size:12px;background:#e8eefc;color:#1e3a8a;border-radius:999px;padding:1px 8px}.events{font-size:14px;padding-left:18px}
@media (max-width:600px){.codes ol{columns:1}.table{font-size:12px}}
</style>
