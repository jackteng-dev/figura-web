<script setup lang="ts">
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'
// 帳號安全：後台強制雙因素。查看狀態與剩餘備援碼；以目前驗證碼重新產生備援碼（舊碼立即失效）並下載。
// 系統管理員／店長若尚未完成備援碼保存確認，會被導到這裡：原始備援碼無法再次取得，只能重新產生後下載並確認。
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { getUserInfoService, mfaStatus, mfaRegenerateBackupCodes, type MfaStatus, type BackupCodes } from '@/api/user'
import { accountKind, remaining, securityView, type AccountKind } from '@/utils/sandbox'
import RecoveryCodesPanel from '@/components/RecoveryCodesPanel.vue'
const router = useRouter()
const status = ref<MfaStatus>(), code = ref(''), batch = ref<BackupCodes>(), busy = ref(false), error = ref(''), message = ref('')
const failure = (e: any) => e.response?.data?.message || e.message || tr('暫時無法連線。')
// 公開沙盒帳號類型只影響顯示；共用展示帳號的安全設定由 API 拒絕（403），這裡只是不提供按鈕
const kind = ref<AccountKind>('STAFF'), expiresAt = ref<string>(), now = ref(Date.now())
const view = computed(() => securityView(kind.value))
const countdown = computed(() => remaining(expiresAt.value, now.value))
let timer: number | undefined
async function load() {
  try {
    const [s, me] = await Promise.all([mfaStatus(), getUserInfoService()])
    status.value = s; kind.value = accountKind((me as any)?.data?.accountKind); expiresAt.value = (me as any)?.data?.sandboxExpiresAt
  } catch (e) { error.value = failure(e) }
}
onMounted(() => { timer = window.setInterval(() => { now.value = Date.now() }, 1000) })
onUnmounted(() => window.clearInterval(timer))
async function regenerate() {
  busy.value = true; error.value = ''; message.value = ''
  try { batch.value = await mfaRegenerateBackupCodes(code.value.trim()); code.value = '' }
  catch (e) { error.value = failure(e) } finally { busy.value = false; await load() }
}
async function done() {
  const wasPending = status.value?.backupAckPending
  batch.value = undefined   // 原始備援碼只留在記憶體到這一刻
  message.value = tr('已更新備援碼。舊的備援碼已全部失效。')
  await load()
  if (wasPending && !status.value?.backupAckPending) await router.push('/home')
}
onMounted(load)
</script>
<template>
 <section class="card"><div class="card-body security">
  <h1>{{ tr('帳號安全') }}</h1>
  <p v-if="status && !view.sharedNotice">{{ tr('個人帳號登入時，請輸入驗證器的六位數驗證碼或備援碼。') }}</p>
  <p v-if="error" role="alert">{{ error }}</p><p v-if="message" role="status">{{ message }}</p>
  <p v-if="view.sharedNotice" class="sandbox" role="note"><strong>{{ tr('共用展示帳號：已停用安全設定變更。') }}</strong>{{ tr('這個帳號由公開沙盒的所有訪客共用，免雙因素登入，不能綁定驗證器、產生備援碼或修改密碼。想體驗雙因素流程，請在登入頁選「體驗 MFA 安全設計」。') }}</p>
  <p v-if="view.showCountdown" class="sandbox" role="status">
   <strong>{{ tr('MFA 展示臨時帳號') }}</strong>{{ tr('：{value}。可以登出後重新登入試用驗證碼，或用一組備援碼登入（每組只能用一次）。', { value: toDisplayString(countdown ? tr('剩餘 {countdown} 後自動刪除', { countdown: String(countdown) }) : tr('已到期，請重新建立展示帳號')) }) }} </p>
  <template v-if="status && view.canManage">
   <p><strong>{{ tr('雙因素驗證：{value}', { value: toDisplayString(status.enabled ? tr('已綁定') : tr('未綁定')) }) }}</strong>　{{ tr('剩餘備援碼 {backupCodesRemaining} 組', { backupCodesRemaining: toDisplayString(status.backupCodesRemaining) }) }}</p>
   <p v-if="status.backupAckPending && !batch" class="warn" role="alert">{{ tr('你的帳號需要保存備援碼才能使用後台。原本的備援碼已無法再次顯示，請輸入驗證碼重新產生，下載後勾選確認。') }}</p>
   <p v-else-if="status.backupCodesRemaining <= 3 && !batch" class="warn">{{ tr('備援碼所剩不多，建議重新產生。') }}</p>
   <RecoveryCodesPanel v-if="batch" :codes="batch.codes" :username="batch.username" :generated-at="batch.generatedAt" :required="batch.required" :batch-id="batch.batchId" :continue-label="tr('完成')" @done="done" />
   <template v-else>
    <h2>{{ tr('重新產生備援碼') }}</h2>
    <p class="hint">{{ tr('需要驗證器 App 目前的驗證碼（不接受備援碼）。重新產生後，舊的備援碼立即全部失效。') }}</p>
    <label for="mfa-code">{{ tr('6 位數驗證碼') }}</label>
    <input id="mfa-code" v-model="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code">
    <button :disabled="busy || code.trim().length !== 6" @click="regenerate">{{ tr('產生新的備援碼') }}</button>
   </template>
   <h2>{{ tr('換手機或遺失驗證器') }}</h2>
   <p>{{ tr('無法自行停用雙因素。遺失手機時可先用備援碼登入；手機與備援碼都遺失時，請聯絡系統管理員重設，重設後下次登入需重新綁定。') }}</p>
  </template>
 </div></section>
</template>
<style scoped>
.security { display: grid; gap: 8px; max-width: 620px; }
.sandbox { background: #e0f2fe; padding: 10px 12px; border-radius: 6px; }
.warn { background: #fef3c7; padding: 8px 12px; border-radius: 6px; }
.hint { font-size: 13px; color: #4b5060; }
</style>
