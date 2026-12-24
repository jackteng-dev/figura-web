<script setup lang="ts">
import { isStoreDemo } from './storeDemo'
import { tr } from '@/i18n'
import { onMounted, ref } from 'vue'
import DemoLogin from '@/components/DemoLogin.vue'
import { sandboxConfig } from '@/api/sandbox'
import { showQuickLogin } from '@/utils/sandbox'
import { hasGuestFavorites } from './useFavorites'
import { useRouter, useRoute } from 'vue-router'
import { loginDemoCustomer, loginCustomer, CustomerApiError, type CustomerView } from '@/api/customer'
import { isMfaChallenge, loginMfa } from '@/api/accountSecurity'
import { normalizeMfaCode } from '@/utils/accountSecurity'
import PasswordField from '@/components/PasswordField.vue'
import { useCustomerStore } from '@/stores/customer'
import { takeReturn, reloadGuest, guestLines } from './guestCart'
import { reconcileGuestData } from './postLogin'
import { takeLoginIdentifier } from './oidcFlow'
import SocialLogin from './SocialLogin.vue'
const router=useRouter(),route=useRoute(),store=useCustomerStore()
const challenge=ref(''),mfaCode=ref('')
const identifier=ref(takeLoginIdentifier()||(typeof route.query.login==='string'?route.query.login:'')),password=ref(''),remember=ref(false),pending=ref(false),error=ref('')
const quickLogin = ref(false)
onMounted(async () => {
  const marker = document.getElementById('sbx-note')?.dataset.demoLogin
  if (marker) quickLogin.value = showQuickLogin(await sandboxConfig(), marker)
})
async function submit(demo = false) {
  if(pending.value)return
  if (demo) {
    if (!quickLogin.value) return
    reloadGuest()
    if ((guestLines.value.length || hasGuestFavorites()) &&
        !window.confirm(tr('購物車與收藏會併入共用測試帳號，其他人也能看到。要繼續嗎？'))) return
  }
  pending.value=true;error.value=''
  try {
    const deviceId=localStorage.getItem('customerDeviceId') || crypto.randomUUID();localStorage.setItem('customerDeviceId',deviceId)
    const result:unknown=demo ? await loginDemoCustomer(deviceId) : await loginCustomer({username:identifier.value.trim(),password:password.value,deviceId,rememberMe:remember.value})
    password.value=''
    // P11: MFA-enabled accounts get a one-time challenge instead of a session.
    if(isMfaChallenge(result)){challenge.value=result.challenge;return}
    await finish(result as CustomerView)
  } catch(e) {
    // 401：一律只說帳號或密碼不正確，不透露帳號是否存在、是否為其他身分（如員工）的帳號
    error.value=e instanceof CustomerApiError&&e.status===401?tr('帳號或密碼不正確。'):e instanceof Error?e.message:tr('登入失敗，請稍後再試')
  }
  finally { pending.value=false }
}
async function finish(profile:CustomerView){
    store.profile=profile
    // 有訪客購物車就合併進本人購物車；結果在購物車頁顯示，不阻擋登入
    const hadGuest=await reconcileGuestData(store.profile?.id)
    await router.replace(takeReturn()||(hadGuest?'/shop/cart':'/shop/account'))
}
async function verify(){
  if(pending.value)return
  const code=normalizeMfaCode(mfaCode.value,true);if(!code){error.value=tr('請輸入驗證碼或備用碼');return}
  pending.value=true;error.value=''
  try{const profile=await loginMfa(challenge.value,code);mfaCode.value='';challenge.value='';await finish(profile)}
  catch(e){
    // Expired/used challenge: start over from the password step.
    if(e instanceof CustomerApiError&&e.status===401&&/過期/.test(e.message)){challenge.value='';error.value=tr('驗證已過期，請重新登入')}
    else error.value=e instanceof Error?e.message:tr('登入失敗，請稍後再試')
  }finally{pending.value=false}
}
</script>
<template>
  <section class="shop-panel"><h1>{{ tr("顧客登入") }}</h1><p>{{ tr("登入後管理會員資料；購物車裡的商品會自動保留。") }}</p><p v-if="route.query.registered==='1'" class="shop-success" role="status">{{ isStoreDemo ? tr("展示帳號已建立，請直接登入。系統不會寄出真實信件。") : tr("帳號已建立，請登入。驗證信已寄到你的 Email。") }}</p><p v-if="route.query.reset==='1'" class="shop-success" role="status">{{ tr("密碼已重設，請用新密碼登入。") }}</p>
    <form v-if="challenge" @submit.prevent="verify"><p>{{ tr("此帳號已啟用雙因素驗證，請輸入驗證 App 的 6 位數驗證碼，或一組備用碼。") }}</p>
      <label for="customer-mfa">{{ tr("驗證碼") }}</label><input id="customer-mfa" v-model="mfaCode" autocomplete="one-time-code" inputmode="text" maxlength="12" required autofocus>
      <p v-if="error" class="shop-error" role="alert">{{ error }}</p><button class="shop-button" :disabled="pending">{{ pending?tr('驗證中…'):tr('驗證並登入') }}</button>
      <button type="button" class="forgot-link" @click="challenge='';mfaCode='';error=''">{{ tr("返回") }}</button>
    </form>
    <form v-else @submit.prevent="submit()">
      <DemoLogin v-if="quickLogin" :pending="pending" @customer="submit(true)" />
      <strong v-if="quickLogin">{{ tr('使用自己的帳號') }} · <router-link to="/shop/register">{{ tr('建立顧客帳號') }}</router-link></strong>
      <label for="customer-username">{{ tr("手機或 Email") }}</label><input id="customer-username" v-model="identifier" autocomplete="username" required maxlength="254" :placeholder='tr("0912345678 或 name@example.com")'>
      <label for="customer-password">{{ tr("密碼") }}</label><PasswordField id="customer-password" v-model="password" autocomplete="current-password" required />
      <div class="login-row"><label class="shop-check"><input v-model="remember" type="checkbox">{{ tr("保持登入") }}</label><router-link to="/shop/forgot-password" class="forgot">{{ tr("忘記密碼？") }}</router-link></div>
      <p v-if="error" class="shop-error" role="alert">{{ error }}</p><button class="shop-button" :disabled="pending">{{ pending?tr('登入中…'):tr('登入會員') }}</button>
    </form>
    <SocialLogin />
    <p v-if="!quickLogin" style="margin-top:24px">{{ tr("還沒有帳號？") }}<router-link to="/shop/register">{{ tr("建立顧客帳號") }}</router-link></p>
  </section>
</template>
<style scoped>
.login-row{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.forgot{font-size:14px}
.forgot-link{border:0;background:transparent;color:#1d4ed8;text-decoration:underline;font:inherit;cursor:pointer;margin-left:8px}
</style>
