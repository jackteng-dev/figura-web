<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import { isMaintenanceError } from '@/utils/maintenance'
import { toDisplayString } from 'vue'
import { uiLocale, tr } from '@/i18n'
import { onMounted, ref } from 'vue'
import { customerIdentities, oidcProviders, reauthCustomer, startOidc, unlinkIdentity, type Identity } from '@/api/notify'
import { providerLabel } from '@/utils/notify'
import { CustomerApiError } from '@/api/customer'
import PasswordField from '@/components/PasswordField.vue'
const unavailable = ref(false)
const identities = ref<Identity[]>([]), providers = ref<string[]>([]), ready = ref(false), busy = ref(false), error = ref(''), notice = ref(''), password = ref(''), selected = ref('')
async function read() { identities.value = await customerIdentities(); ready.value = true }
async function load() {
  if (busy.value) return
  busy.value = true; error.value = ''; ready.value = false
  try { await read(); providers.value = await oidcProviders(); selected.value = providers.value.find(p => !identities.value.some(i => i.provider === p)) || '' }
  catch (e: unknown) {
    if (!ready.value && e instanceof CustomerApiError && e.status === 404) unavailable.value = true
    else error.value = e instanceof Error ? e.message : tr('綁定帳號暫時無法載入')
  }
  finally { busy.value = false }
}
async function action(kind: 'LINK' | 'UNLINK', provider: string) {
  if (busy.value || !ready.value || !password.value || !provider) return
  busy.value = true; error.value = ''; notice.value = ''
  try {
    try { await reauthCustomer(password.value) } finally { password.value = '' }
    if (kind === 'LINK') {
      const result = await startOidc(provider, 'LINK', '/shop/account')
      window.location.assign(result.authorizationUrl)
      return
    }
    if (!window.confirm(tr('確認解除 {provider} 綁定？至少須保留一種登入方式。', { provider: providerLabel(provider) }))) return
    await unlinkIdentity(provider)
    notice.value = tr('綁定解除已確認。')
    try { await read() } catch { ready.value = false; error.value = tr('解除已確認，但列表讀取失敗。請重新載入核對。') }
  } catch (e) {
    // Maintenance: nothing changed. Keep the selection; the password is still cleared on purpose (never kept after use).
    if (isMaintenanceError(e)) { error.value = tr('系統維護中，綁定狀態未變更；請稍後重新輸入密碼再操作。'); return }
    // Keep the server's 409, including the last-login-method guard. Never silently repeat an unlink.
    error.value = (e instanceof Error ? e.message : tr('操作未能完成')) + tr(' 請重新載入核對綁定狀態後再操作。')
    ready.value = false
  } finally { busy.value = false }
}
onMounted(load)
</script>
<template><section v-if="!unavailable" class="shop-panel"><h2>{{ tr('已綁定的第三方帳號') }}</h2><p>{{ tr('綁定或解除前須重新驗證密碼。相同 Email 不會自動綁定。') }}</p>
  <p v-if="error" class="shop-error" role="alert">{{ error }}</p><p v-if="notice" class="shop-success" role="status">{{ notice }}</p>
  <button type="button" :disabled="busy" @click="load">{{ tr('重新載入綁定狀態') }}</button>
  <form v-if="ready" @submit.prevent="action('LINK', selected)"><label for="identity-password">{{ tr('目前密碼（綁定／解除前驗證）') }}</label><PasswordField id="identity-password" v-model="password" autocomplete="current-password" :disabled="busy" />
    <ul><li v-for="identity in identities" :key="identity.provider">{{ tr('{provider} · 綁定於 {value}', { provider: toDisplayString(providerLabel(identity.provider)), value: toDisplayString(new Date(identity.linked_at).toLocaleString(uiLocale())) }) }} <button type="button" :disabled="busy || !password" @click="action('UNLINK', identity.provider)">{{ tr('解除綁定') }}</button></li></ul>
    <EmptyState v-if="!identities.length" compact>{{ tr('尚未綁定第三方帳號。') }}</EmptyState>
    <template v-if="providers.some(p => !identities.some(i => i.provider === p))"><label for="link-provider">{{ tr('新增綁定') }}</label><select id="link-provider" v-model="selected" :disabled="busy"><option disabled value="">{{ tr('請選擇') }}</option><option v-for="p in providers.filter(p => !identities.some(i => i.provider === p))" :key="p" :value="p">{{ providerLabel(p) }}</option></select><button class="shop-button" :disabled="busy || !password || !selected">{{ tr('驗證密碼並綁定') }}</button></template>
  </form>
  <p v-if="busy" role="status">{{ tr('處理中…') }}</p>
</section></template>
<style scoped>li { padding: 10px 0; } button { min-height: 40px; margin: 4px; } select { margin-bottom: 12px; }</style>
