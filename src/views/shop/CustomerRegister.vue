<script setup lang="ts">
import { isStoreDemo } from './storeDemo'
import { tr } from '@/i18n'
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { registerCustomer, normalizePhone } from '@/api/customer'
import PasswordField from '@/components/PasswordField.vue'
import SocialLogin from './SocialLogin.vue'
import { offerLoginIdentifier, takeRegistrationEmail } from './oidcFlow'
const router=useRouter(),phone=ref(''),email=ref(takeRegistrationEmail()),password=ref(''),pending=ref(false),error=ref('')
// 台灣手機：與後端／App 相同的正規化規則（允許空白、連字號、括號、+886／886）
const phoneOk=(v:string)=>normalizePhone(v)!==null
async function submit() {
 if(pending.value)return
 if(!phoneOk(phone.value)){error.value=tr('手機號碼格式不正確，請輸入 09 開頭的 10 碼手機');return}
 if(new TextEncoder().encode(password.value).length>72){error.value=tr('密碼過長，請縮短後再試');return}
 pending.value=true;error.value=''
 try {
  const created=await registerCustomer({phone:phone.value.trim(),email:email.value.trim(),password:password.value})
  password.value=''
  offerLoginIdentifier(created.email||email.value.trim())
  await router.replace({path:'/shop/login',query:{registered:'1'}})
 }
 catch(e){error.value=e instanceof Error?e.message:tr('建立帳號失敗，請稍後再試')}
 finally{pending.value=false}
}
</script>
<template>
 <section class="shop-panel"><h1>{{ tr("註冊會員") }}</h1><p>{{ isStoreDemo ? tr("展示站請使用虛構的手機與 Email。驗證信只會模擬寄送，註冊後即可登入。") : tr("填寫手機、Email 與密碼即可建立帳號；註冊後會寄出 Email 驗證信。") }}</p><form @submit.prevent="submit">
  <label for="new-phone">{{ tr("手機號碼") }}</label>
  <div class="phone-row"><span class="cc" aria-hidden="true">TW +886</span><input id="new-phone" v-model="phone" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="0912 345 678" required maxlength="20"></div>
  <label for="new-email">Email</label><input id="new-email" v-model="email" type="email" autocomplete="email" required maxlength="254" placeholder="name@example.com">
  <label for="new-password">{{ tr("密碼") }}</label><PasswordField id="new-password" v-model="password" autocomplete="new-password" required minlength="12" /><p class="hint">{{ tr("至少 12 個字元。") }}</p>
  <p v-if="error" class="shop-error" role="alert">{{ error }}</p><button class="shop-button" :disabled="pending">{{ pending?tr('建立中…'):tr('建立帳號') }}</button>
 </form>
 <SocialLogin />
 <p style="margin-top:24px">{{ tr("已有帳號？") }}<router-link to="/shop/login">{{ tr("顧客登入") }}</router-link></p></section>
</template>
<style scoped>
.phone-row{display:flex;align-items:stretch;gap:8px}.phone-row input{flex:1;min-width:0}
.cc{display:inline-flex;align-items:center;padding:0 12px;border:1px solid #d5d8e1;border-radius:10px;background:#f3f4f8;font-size:14px;color:#15161a;white-space:nowrap}
.hint{font-size:12px;margin:8px 0}
</style>
