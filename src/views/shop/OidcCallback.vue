<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { completeOidc } from '@/api/notify'
import { getCustomer } from '@/api/customer'
import { useCustomerStore } from '@/stores/customer'
import { sanitizeReturnTo } from '@/utils/notify'
import { claimCallback, offerRegistrationEmail } from './oidcFlow'
import { rememberReturn, takeReturn } from './guestCart'
import { reconcileGuestData } from './postLogin'
const route = useRoute(), router = useRouter(), customer = useCustomerStore()
const status = ref('PENDING'), returnTo = ref('/shop/account'), email = ref<string | null>(null)
// Capture once, then remove all query/fragment data without causing another router navigation.
const provider = typeof route.params.provider === 'string' ? route.params.provider : ''
let code = typeof route.query.code === 'string' ? route.query.code : ''
let state = typeof route.query.state === 'string' ? route.query.state : ''
window.history.replaceState(window.history.state, '', route.path)
// Also scrub the router's own copy (route.fullPath), which other code may read (e.g. login return paths).
void router.replace({ path: route.path, query: {}, hash: '' })
const failure = '第三方登入未能完成。請回登入頁重新開始；不會自動重試此回呼。'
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
    } else if (result.status === 'UNLINKED') {
      email.value = result.email || null
      status.value = 'UNLINKED'; rememberReturn(returnTo.value)
    } else if (result.status === 'LINKED') status.value = 'LINKED'
    else status.value = 'FAILED'
  } catch { status.value = 'FAILED' }
  finally { code = ''; state = '' }
})
function register() { offerRegistrationEmail(email.value); void router.push('/shop/register') }
</script>
<template><section class="shop-panel"><h1>第三方帳號</h1>
  <p v-if="status === 'PENDING'" role="status">正在確認登入結果…</p>
  <template v-else-if="status === 'UNLINKED'"><h2>此帳號尚未綁定</h2><p>請先用原帳號登入，再到會員資料綁定此第三方帳號；也可以註冊新帳號，完成後再登入並綁定。</p><p>不會依相同 Email 自動合併帳號。</p><p v-if="email">註冊時可預填此身分提供的已驗證 Email：{{ email }}</p><router-link to="/shop/login">以原帳號登入</router-link> <button type="button" class="shop-button" @click="register">註冊新帳號</button></template>
  <template v-else-if="status === 'LINKED'"><p class="shop-success" role="status">第三方帳號已綁定。</p><router-link to="/shop/account">查看已綁定帳號</router-link> <router-link v-if="returnTo !== '/shop/account'" :to="returnTo">繼續瀏覽</router-link></template>
  <template v-else><p class="shop-error" role="alert">{{ failure }}</p><router-link to="/shop/login">回登入頁重新開始</router-link> <router-link to="/shop/account">核對會員資料與綁定狀態</router-link></template>
</section></template>
