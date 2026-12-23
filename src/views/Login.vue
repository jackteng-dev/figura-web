<script setup lang="ts">
import TranslatedText from '@/components/TranslatedText.vue'
import { toDisplayString } from 'vue'
import { uiLocale, tr } from '@/i18n'

// 員工登入（強制雙因素）：密碼正確後，已綁定者輸入驗證碼或備援碼；未綁定者必須先完成綁定。完成前不發 session。
import { computed, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useRouter } from 'vue-router'
import { adminLoginService, adminMfaLogin, adminMfaSetup, adminMfaEnroll } from '@/api/user'
import type { LoginData } from '@/types/user'
import PasswordField from '@/components/PasswordField.vue'
import { qrSvg } from '@/utils/qrcode'
import RecoveryCodesPanel from '@/components/RecoveryCodesPanel.vue'
import DemoLogin from '@/components/DemoLogin.vue'
import { loginDemoStaff, sandboxConfig, createMfaDemoAccount, type MfaDemoAccount } from '@/api/sandbox'
import { NO_SANDBOX, showQuickLogin, type SandboxConfig } from '@/utils/sandbox'
const router = useRouter()
// 公開沙盒入口：只有 API 回報沙盒模式時才顯示（正式環境設定端點 404 → 不顯示）。沒有任何「略過 MFA」的選項。
const sandbox = ref<SandboxConfig>(NO_SANDBOX), demoAccount = ref<MfaDemoAccount>(), demoFlow = ref(false)
onMounted(async () => { sandbox.value = await sandboxConfig() })
const quickLogin = computed(() => showQuickLogin(sandbox.value, document.getElementById('sbx-note')?.dataset.demoLogin))
const pending = ref(false)
async function quickStaff(role: 'manager' | 'staff') {
  if (pending.value || !quickLogin.value || step.value !== 'password') return
  pending.value = true
  try {
    const id = localStorage.getItem('deviceId') || crypto.randomUUID()
    localStorage.setItem('deviceId', id)
    const r = await loginDemoStaff(role, id)
    if (r.data?.accountKind !== 'SANDBOX_SHARED') {
      ElMessage.error(tr('登入流程異常，請重新登入'))
      return
    }
    registerData.value.password = ''
    await router.push('/home')
  } catch { /* API 已顯示錯誤 */ }
  finally { pending.value = false }
}
const registerData = ref<LoginData>({ username: '', password: '', rememberMe: false, deviceId: '' })
type Step = 'password' | 'verify' | 'enroll' | 'codes' | 'demo'
const step = ref<Step>('password'), challenge = ref(''), setupToken = ref(''), code = ref(''), secret = ref(''), otpauth = ref(''), backup = ref<{ codes: string[]; username: string; generatedAt: string; required: boolean; batchId: string }>()
async function login() {
  if (pending.value) return
  if (!registerData.value.username.trim() || !registerData.value.password) { ElMessage.error(tr('請輸入帳號與密碼')); return }
  if (registerData.value.username.length > 64 || new TextEncoder().encode(registerData.value.password).length > 72) { ElMessage.error(tr('帳號或密碼過長')); return }
  registerData.value.deviceId = localStorage.getItem('deviceId') || crypto.randomUUID()
  localStorage.setItem('deviceId', registerData.value.deviceId)
  pending.value = true
  try {
    const r: any = await adminLoginService(registerData.value)
    registerData.value.password = ''
    if (r?.data?.mfaRequired) { challenge.value = r.data.mfaChallenge; step.value = 'verify'; return }
    // 公開沙盒共用展示帳號：API 依伺服器設定直接發 session（正式環境不會出現這個回應）
    if (r?.data?.accountKind === 'SANDBOX_SHARED') { ElMessage.success(tr('已登入共用展示帳號')); await router.push('/home'); return }
    if (r?.data?.mfaSetupRequired) {
      setupToken.value = r.data.mfaSetupToken
      const s = await adminMfaSetup(setupToken.value)
      secret.value = s.secret; otpauth.value = s.otpauthUri; step.value = 'enroll'; return
    }
    // 伺服器不會在沒有雙因素的情況下發 session；收到其他回應視為異常
    ElMessage.error(tr('登入流程異常，請重新登入')); restart()
  }
  catch { /* API 已顯示錯誤，保留畫面供重試。 */ }
  finally { pending.value = false }
}
const codeOk = () => /^\d{6}$/.test(code.value.trim()) || /^[A-Za-z2-9]{5}-?[A-Za-z2-9]{5}$/.test(code.value.trim())
async function verify() {
  if (pending.value || !codeOk()) return
  pending.value = true
  try { await adminMfaLogin(challenge.value, code.value.trim()); ElMessage.success(tr('登入成功')); await router.push('/home') }
  catch { code.value = '' /* 錯誤由 API 顯示；同一次登入最多 5 次，過期請重新登入 */ }
  finally { pending.value = false }
}
async function enroll() {
  if (pending.value || !/^\d{6}$/.test(code.value.trim())) return
  pending.value = true
  try {
    const r = await adminMfaEnroll(setupToken.value, code.value.trim())
    secret.value = ''; otpauth.value = ''; code.value = ''
    // 備援碼只放在記憶體；完成後清除
    backup.value = { codes: r?.backupCodes || [], username: r?.username || registerData.value.username, generatedAt: r?.backupCodesGeneratedAt || new Date().toISOString(), required: !!r?.backupCodesRequired, batchId: r?.backupBatchId || '' }
    step.value = 'codes'
  }
  catch { code.value = '' }
  finally { pending.value = false }
}
async function finish() {
  backup.value = undefined; ElMessage.success(tr('已完成雙因素綁定'))
  if (demoFlow.value) ElMessage.info({ message: tr("可以登出後重新登入，試試輸入驗證碼，或用一組備援碼登入（每組只能用一次）。"), duration: 8000 })
  await router.push('/home')
}
async function startDemo() {
  if (pending.value) return
  pending.value = true
  try { demoAccount.value = await createMfaDemoAccount(); step.value = 'demo' }
  catch { /* API 已顯示錯誤（例如建立數量已達上限） */ }
  finally { pending.value = false }
}
async function useDemo() {
  if (!demoAccount.value) return
  registerData.value.username = demoAccount.value.username
  registerData.value.password = demoAccount.value.password
  demoFlow.value = true; step.value = 'password'
  await login()
}
function copyText(text: string, label: string) { navigator.clipboard?.writeText(text).then(() => ElMessage.success(tr('已複製{label}', { label })), () => ElMessage.error(tr('無法複製，請手動記下'))) }
const demoExpires = computed(() => demoAccount.value ? new Date(demoAccount.value.expiresAt).toLocaleString(uiLocale(), { hour12: false }) : '')
// QR code 在瀏覽器本機產生（不送到任何外部服務）；金鑰預設隱藏，按「手動輸入」才顯示
const qr = computed(() => otpauth.value ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(qrSvg(otpauth.value, 'M')) : '')
const showSecret = ref(false)
const groupedSecret = computed(() => secret.value.replace(/(.{4})/g, '$1 ').trim())
function copySecret() { navigator.clipboard?.writeText(secret.value).then(() => ElMessage.success(tr('已複製金鑰')), () => ElMessage.error(tr('無法複製，請手動輸入'))) }
function restart() { demoAccount.value = undefined; step.value = 'password'; challenge.value = ''; setupToken.value = ''; code.value = ''; secret.value = ''; otpauth.value = ''; showSecret.value = false }
</script>
<template>
  <div class="fg-admin fg-login">
    <section class="brand-side" :aria-label="tr('Figura 員工後台')">
      <div class="logo"><span class="mark" aria-hidden="true">F</span><span class="name">Figura<span>.</span></span></div>
      <div class="pitch">
        <span class="pill">{{ tr('員工後台') }}</span>
        <p class="big"><TranslatedText :source="'商品、訂單、預購{break}都在這裡處理'"><template #break><br></template></TranslatedText></p>
        <p class="small">{{ tr('選單依你的權限顯示。所有寫入都會留下稽核紀錄；付款、配送與退款目前為模擬演練。') }}</p>
      </div>
      <router-link to="/shop" class="back">{{ tr('← 回到商店') }}</router-link>
    </section>
    <section class="form-side">
      <form v-if="step === 'verify'" class="login-card" @submit.prevent="verify">
        <h1>{{ tr('雙因素驗證') }}</h1>
        <p>{{ tr('請輸入驗證器 App 顯示的 6 位數驗證碼。手機不在身邊時，可輸入一組備援碼（每組只能用一次）。') }}</p>
        <div>
          <label class="form-label" for="login-mfa">{{ tr('驗證碼或備援碼') }}</label>
          <input id="login-mfa" v-model="code" class="form-control" autocomplete="one-time-code" maxlength="11" required>
        </div>
        <button type="submit" class="btn btn-primary submit" :disabled="pending || !codeOk()">{{ tr('驗證並登入') }}</button>
        <button type="button" class="btn btn-link" @click="restart">{{ tr('重新輸入帳號密碼') }}</button>
        <p class="muted">{{ tr('遺失手機與備援碼時，請聯絡系統管理員重設雙因素。') }}</p>
      </form>
      <form v-else-if="step === 'enroll'" class="login-card" @submit.prevent="enroll">
        <h1>{{ tr('設定雙因素驗證') }}</h1>
        <p>{{ tr('後台規定所有員工都要綁定驗證器 App（Google Authenticator、Microsoft Authenticator 等），完成後才能進入後台。') }}</p>
        <ol class="steps">
          <li>{{ tr('用驗證器 App 掃描 QR code（請勿截圖或分享）：') }} <img v-if="qr" :src="qr" class="qr" width="200" height="200" :alt="tr('雙因素驗證設定 QR code，請用驗證器 App 掃描')">
            <button v-if="!showSecret" type="button" class="btn btn-link manual" :aria-expanded="showSecret" aria-controls="manual-secret" @click="showSecret = true">{{ tr('無法掃描？手動輸入金鑰') }}</button>
            <div v-else id="manual-secret" class="manual-box">
              <span class="hint">{{ tr('在 App 選「輸入設定金鑰」，帳戶名稱填 Figura，類型選「以時間為準」：') }}</span>
              <div class="secret-row"><code class="secret" :aria-label="tr('設定金鑰')">{{ groupedSecret }}</code><button type="button" class="btn btn-outline-secondary btn-sm" @click="copySecret">{{ tr('複製') }}</button></div>
              <button type="button" class="btn btn-link manual" @click="showSecret = false">{{ tr('隱藏金鑰') }}</button>
            </div>
          </li>
          <li>{{ tr('輸入 App 顯示的 6 位數驗證碼。') }}</li>
        </ol>
        <div>
          <label class="form-label" for="enroll-code">{{ tr('驗證碼') }}</label>
          <input id="enroll-code" v-model="code" class="form-control" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="\d{6}" required>
        </div>
        <button type="submit" class="btn btn-primary submit" :disabled="pending || code.trim().length !== 6">{{ tr('完成綁定') }}</button>
        <button type="button" class="btn btn-link" @click="restart">{{ tr('取消並重新登入') }}</button>
      </form>
      <div v-else-if="step === 'demo' && demoAccount" class="login-card">
        <h1>{{ tr('MFA 展示帳號') }}</h1>
        <p><TranslatedText :source="'這是公開沙盒的臨時員工帳號，{once}。請先複製或記下密碼，稍後登出再登入時會用到。'"><template #once><strong>{{ tr('只顯示這一次') }}</strong></template></TranslatedText></p>
        <dl class="demo-cred">
          <dt>{{ tr('帳號') }}</dt><dd><code>{{ demoAccount.username }}</code><button type="button" class="btn btn-outline-secondary btn-sm" @click="copyText(demoAccount.username, tr('帳號'))">{{ tr('複製') }}</button></dd>
          <dt>{{ tr('密碼') }}</dt><dd><code>{{ demoAccount.password }}</code><button type="button" class="btn btn-outline-secondary btn-sm" @click="copyText(demoAccount.password, tr('密碼'))">{{ tr('複製') }}</button></dd>
          <dt>{{ tr('到期') }}</dt><dd>{{ tr('{demoExpires}（約 {ttlMinutes} 分鐘後自動刪除）', { demoExpires: toDisplayString(demoExpires), ttlMinutes: toDisplayString(demoAccount.ttlMinutes) }) }}</dd>
        </dl>
        <p class="muted">{{ tr('接下來會走正式的雙因素流程：用驗證器 App 掃 QR code、輸入 6 位數驗證碼、下載並確認保存備援碼。此帳號只能瀏覽工作首頁與報表，不能操作商品、訂單或其他帳號。') }}</p>
        <button type="button" class="btn btn-primary submit" :disabled="pending" @click="useDemo">{{ tr('用這個帳號開始綁定') }}</button>
        <button type="button" class="btn btn-link" @click="restart">{{ tr("取消") }}</button>
      </div>
      <div v-else-if="step === 'codes'" class="login-card">
        <h1>{{ tr('保存備援碼') }}</h1>
        <RecoveryCodesPanel v-if="backup" :codes="backup.codes" :username="backup.username" :generated-at="backup.generatedAt" :required="backup.required" :batch-id="backup.batchId" @done="finish" />
      </div>
      <form v-else class="login-card" @submit.prevent="login">
        <h1>{{ tr('員工登入') }}</h1>
        <DemoLogin v-if="quickLogin" staff :pending="pending" @staff-login="quickStaff" />
        <strong v-if="quickLogin">{{ tr('使用自己的帳號') }}</strong>
        <div>
          <label class="form-label" for="login-username">{{ tr('使用者') }}</label>
          <input id="login-username" type="text" class="form-control" :placeholder="tr('請輸入用戶名')" autocomplete="username"
            :class="{ 'is-invalid': registerData.username && (registerData.username.length > 64) }"
            v-model="registerData.username">
          <div class="invalid-feedback">{{ tr('用戶名最多 64 個字元') }}</div>
        </div>
        <div>
          <label class="form-label" for="login-password">{{ tr('密碼') }}</label>
          <PasswordField id="login-password" class="form-control" :placeholder="tr('請輸入密碼')" autocomplete="current-password"
            v-model="registerData.password" />
          <div class="invalid-feedback">{{ tr('密碼過長') }}</div>
        </div>
        <div class="row-between">
          <label class="check"><input id="customCheckc1" type="checkbox" v-model="registerData.rememberMe"> {{ tr('保持登入') }}</label>
          <span class="muted">{{ tr('忘記密碼請洽店長重設') }}</span>
        </div>
        <button type="submit" class="btn btn-primary submit" :disabled="pending">{{ tr("登入") }}</button>
        <section v-if="sandbox.mfaDemo" class="sandbox" :aria-label="tr('公開沙盒展示')">
          <h2>{{ tr('公開沙盒展示') }}</h2>

            <button type="button" class="btn btn-outline-primary" :disabled="pending" @click="startDemo">{{ tr('體驗 MFA 安全設計') }}</button>
            <p class="muted">{{ tr('建立一個{value}的臨時帳號，完整體驗綁定、驗證碼與備援碼流程。', { value: toDisplayString(sandbox.mfaDemoTtlMinutes ? tr(' {mfaDemoTtlMinutes} 分鐘', { mfaDemoTtlMinutes: String(sandbox.mfaDemoTtlMinutes) }) : '') }) }}</p>
        </section>
      </form>
    </section>
  </div>
</template>

<style scoped>
.fg-login { min-height: 100vh; display: flex; flex-wrap: wrap; background: #1b1f3b; }
.brand-side { flex: 1 1 420px; min-width: 0; padding: 56px; display: flex; flex-direction: column; justify-content: space-between; gap: 40px; color: #fff; box-sizing: border-box; }
.logo { display: flex; align-items: center; gap: 12px; }
.mark { width: 44px; height: 44px; background: #ffd23f; color: #1b1f3b; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-weight: 900; font-size: 22px; }
.name { font-weight: 900; font-size: 26px; }
.name span { color: #ffd23f; }
.pitch { display: flex; flex-direction: column; gap: 16px; max-width: 460px; }
.pill { align-self: flex-start; background: #ffd23f; color: #15161a; font-weight: 900; font-size: 13px; padding: 5px 12px; border-radius: 999px; }
.big { font-size: 40px; font-weight: 900; line-height: 1.25; margin: 0; color: #fff; }
.small { font-size: 15px; color: #c9cce0; line-height: 1.8; margin: 0; }
.back { color: #c9cce0 !important; font-size: 14px; text-decoration: none; }
.back:hover { color: #fff !important; }
.form-side { flex: 1 1 420px; min-width: 0; background: #f3f4f8; display: flex; align-items: center; justify-content: center; padding: 40px 20px; box-sizing: border-box; }
.login-card { width: 100%; max-width: 400px; background: #fff; border-radius: 18px; padding: 36px; display: flex; flex-direction: column; gap: 16px; box-sizing: border-box; }
.login-card h1 { margin: 0; font-size: 26px; }
.row-between { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.check { display: flex; align-items: center; gap: 8px; font-weight: 400 !important; font-size: 14px !important; margin: 0; cursor: pointer; }
.check input { width: 18px; height: 18px; }
.muted { font-size: 12px; color: #4b5060; }
.submit { padding: 14px; font-size: 16px; font-weight: 900; }
.steps { padding-left: 20px; display: grid; gap: 8px; }
.secret { display: block; flex: 1; font-size: 17px; letter-spacing: 1px; background: #f6f7fb; padding: 8px 10px; border-radius: 6px; word-break: break-all; margin: 0; }
.qr { display: block; width: 200px; height: 200px; margin: 10px auto; image-rendering: pixelated; border: 1px solid #e3e5ec; border-radius: 8px; }
.manual { padding: 0; font-size: 14px; }
.manual-box { display: grid; gap: 6px; margin-top: 6px; }
.manual-box .hint { font-size: 13px; color: #4b5060; }
.secret-row { display: flex; gap: 8px; align-items: center; }
.sandbox { border-top: 1px dashed #c9cce0; padding-top: 14px; display: grid; gap: 8px; }
.sandbox h2 { font-size: 15px; margin: 0; }
.demo-cred { display: grid; grid-template-columns: auto 1fr; gap: 8px 12px; margin: 0; align-items: center; }
.demo-cred dt { font-weight: 700; }
.demo-cred dd { margin: 0; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; min-width: 0; }
.demo-cred code { font-size: 15px; word-break: break-all; background: #f6f7fb; padding: 4px 8px; border-radius: 6px; }
.codes { list-style: none; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.codes code { font-size: 15px; letter-spacing: 1px; }
@media (max-width: 860px) {
  .brand-side { padding: 28px 24px; gap: 20px; flex-basis: 100%; }
  .big { font-size: 28px; }
  .back { display: none; }
  .login-card { padding: 20px; gap: 12px; }
  .form-side { padding: 20px 12px; }
}
</style>
