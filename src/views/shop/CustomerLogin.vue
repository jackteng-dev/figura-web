<script setup lang="ts">
import { tr } from '@/i18n'
import { ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { loginCustomer, CustomerApiError } from '@/api/customer'
import PasswordField from '@/components/PasswordField.vue'
import { useCustomerStore } from '@/stores/customer'
import { takeReturn } from './guestCart'
import { reconcileGuestData } from './postLogin'
import { takeLoginIdentifier } from './oidcFlow'
import SocialLogin from './SocialLogin.vue'
const router=useRouter(),route=useRoute(),store=useCustomerStore()
const identifier=ref(takeLoginIdentifier()||(typeof route.query.login==='string'?route.query.login:'')),password=ref(''),remember=ref(false),pending=ref(false),error=ref('')
async function submit() {
  if(pending.value)return
  pending.value=true;error.value=''
  try {
    const deviceId=localStorage.getItem('customerDeviceId') || crypto.randomUUID();localStorage.setItem('customerDeviceId',deviceId)
    store.profile=await loginCustomer({username:identifier.value.trim(),password:password.value,deviceId,rememberMe:remember.value})
    password.value=''
    // 有訪客購物車就合併進本人購物車；結果在購物車頁顯示，不阻擋登入
    const hadGuest=await reconcileGuestData(store.profile?.id)
    await router.replace(takeReturn()||(hadGuest?'/shop/cart':'/shop/account'))
  } catch(e) {
    // 401：一律只說帳號或密碼不正確，不透露帳號是否存在、是否為其他身分（如員工）的帳號
    error.value=e instanceof CustomerApiError&&e.status===401?tr('帳號或密碼不正確。'):e instanceof Error?e.message:tr('登入失敗，請稍後再試')
  }
  finally { pending.value=false }
}
</script>
<template>
  <section class="shop-panel"><h1>{{ tr("顧客登入") }}</h1><p>{{ tr("登入後管理會員資料；購物車裡的商品會自動保留。") }}</p><p v-if="route.query.registered==='1'" class="shop-success" role="status">{{ tr("帳號已建立，請登入。驗證信已寄到你的 Email。") }}</p><p v-if="route.query.reset==='1'" class="shop-success" role="status">{{ tr("密碼已重設，請用新密碼登入。") }}</p>
    <form @submit.prevent="submit"><label for="customer-username">{{ tr("手機或 Email") }}</label><input id="customer-username" v-model="identifier" autocomplete="username" required maxlength="254" :placeholder='tr("0912345678 或 name@example.com")'>
      <label for="customer-password">{{ tr("密碼") }}</label><PasswordField id="customer-password" v-model="password" autocomplete="current-password" required />
      <div class="login-row"><label class="shop-check"><input v-model="remember" type="checkbox">{{ tr("保持登入") }}</label><router-link to="/shop/forgot-password" class="forgot">{{ tr("忘記密碼？") }}</router-link></div>
      <p v-if="error" class="shop-error" role="alert">{{ tr(error) }}</p><button class="shop-button" :disabled="pending">{{ pending?tr('登入中…'):tr('登入會員') }}</button>
    </form>
    <SocialLogin />
    <p style="margin-top:24px">{{ tr("還沒有帳號？") }}<router-link to="/shop/register">{{ tr("建立顧客帳號") }}</router-link></p>
  </section>
</template>
<style scoped>
.login-row{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.forgot{font-size:14px}
</style>
