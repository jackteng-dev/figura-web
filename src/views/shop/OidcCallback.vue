<script setup lang="ts">
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { completeOidc } from '@/api/notify'
import { getCustomer } from '@/api/customer'
import { loginMfa } from '@/api/accountSecurity'
import { normalizeMfaCode } from '@/utils/accountSecurity'
import { useCustomerStore } from '@/stores/customer'
import { sanitizeReturnTo } from '@/utils/notify'
import { claimCallback, offerRegistrationEmail } from './oidcFlow'
import { rememberReturn, takeReturn } from './guestCart'
import { reconcileGuestData } from './postLogin'
const route = useRoute(), router = useRouter(), customer = useCustomerStore()
const challenge = ref(''), mfaCode = ref(''), mfaError = ref(''), mfaBusy = ref(false)
const status = ref('PENDING'), returnTo = ref('/shop/account'), email = ref<string | null>(null)
// Capture once, then remove all query/fragment data without causing another router navigation.
const provider = typeof route.params.provider === 'string' ? route.params.provider : ''
let code = typeof route.query.code === 'string' ? route.query.code : ''
let state = typeof route.query.state === 'string' ? route.query.state : ''
window.history.replaceState(window.history.state, '', route.path)
// Also scrub the router's own copy (route.fullPath), which other code may read (e.g. login return paths).
void router.replace({ path: route.path, query: {}, hash: '' })
const failure = tr('第三方登入未能完成。請回登入頁重新開始；不會自動重試此回呼。')
onMounted(async () => {
  if (!provider || !code || !state || !claimCallback(state)) { status.value = 'FAILED'; code = ''; state = ''; return }
  try {
    const result = await completeOidc(provider, code, state)
    returnTo.value = sanitizeReturnTo(result.returnTo)
    if (result.status === 'LOGGED_IN') {
      // A profile/route failure must never exchange the one-use code again.
      customer.profile = await getCustomer()
      takeReturn()
      // Same guest cart/favorites reconciliation as password login, before leaving the callback.
      await reconcileGuestData(customer.profile?.id)
      await router.replace(returnTo.value)
    } else if (result.status === 'MFA_REQUIRED' && typeof (result as { challenge?: unknown }).challenge === 'string') {
      // P11: the provider login succeeded but this account also needs its second factor.
      challenge.value = (result as { challenge: string }).challenge; status.value = 'MFA_REQUIRED'
    } else if (result.status === 'UNLINKED') {
      email.value = result.email || null
      status.value = 'UNLINKED'; rememberReturn(returnTo.value)
    } else if (result.status === 'LINKED') status.value = 'LINKED'
    else status.value = 'FAILED'
  } catch { status.value = 'FAILED' }
  finally { code = ''; state = '' }
})
async function verifyMfa() {
  if (mfaBusy.value) return
  const value = normalizeMfaCode(mfaCode.value, true); if (!value) { mfaError.value = tr('請輸入驗證碼或備用碼'); return }
  mfaBusy.value = true; mfaError.value = ''
  try {
    customer.profile = await loginMfa(challenge.value, value); challenge.value = ''; mfaCode.value = ''
    takeReturn(); await reconcileGuestData(customer.profile?.id); await router.replace(returnTo.value)
  } catch (e) { mfaError.value = e instanceof Error ? e.message : tr('驗證失敗'); if (/過期/.test(mfaError.value)) { status.value = 'FAILED'; challenge.value = '' } }
  finally { mfaBusy.value = false }
}
function register() { offerRegistrationEmail(email.value); void router.push('/shop/register') }
</script>
<template><section class="shop-panel"><h1>{{ tr('第三方帳號') }}</h1>
  <p v-if="status === 'PENDING'" role="status">{{ tr('正在確認登入結果…') }}</p>
  <form v-else-if="status === 'MFA_REQUIRED'" @submit.prevent="verifyMfa"><p>{{ tr('此帳號已啟用雙因素驗證，請輸入驗證 App 的 6 位數驗證碼，或一組備用碼。') }}</p>
    <label for="oidc-mfa">{{ tr('驗證碼') }}</label><input id="oidc-mfa" v-model="mfaCode" autocomplete="one-time-code" maxlength="12" required autofocus>
    <p v-if="mfaError" class="shop-error" role="alert">{{ mfaError }}</p><button class="shop-button" :disabled="mfaBusy">{{ mfaBusy ? tr('驗證中…') : tr('驗證並登入') }}</button></form>
  <template v-else-if="status === 'UNLINKED'"><h2>{{ tr('此帳號尚未綁定') }}</h2><p>{{ tr('請先用原帳號登入，再到會員資料綁定此第三方帳號；也可以註冊新帳號，完成後再登入並綁定。') }}</p><p>{{ tr('不會依相同 Email 自動合併帳號。') }}</p><p v-if="email">{{ tr('註冊時可預填此身分提供的已驗證 Email：{email}', { email: toDisplayString(email) }) }}</p><router-link to="/shop/login">{{ tr('以原帳號登入') }}</router-link> <button type="button" class="shop-button" @click="register">{{ tr('註冊新帳號') }}</button></template>
  <template v-else-if="status === 'LINKED'"><p class="shop-success" role="status">{{ tr('第三方帳號已綁定。') }}</p><router-link to="/shop/account">{{ tr('查看已綁定帳號') }}</router-link> <router-link v-if="returnTo !== '/shop/account'" :to="returnTo">{{ tr('繼續瀏覽') }}</router-link></template>
  <template v-else><p class="shop-error" role="alert">{{ failure }}</p><router-link to="/shop/login">{{ tr('回登入頁重新開始') }}</router-link> <router-link to="/shop/account">{{ tr('核對會員資料與綁定狀態') }}</router-link></template>
</section></template>
