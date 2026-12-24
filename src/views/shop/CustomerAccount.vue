<script setup lang="ts">
import { isStoreDemo } from './storeDemo'
import { tr } from '@/i18n'
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { logoutCustomer, resendVerification, getCustomer } from '@/api/customer'
import { forgetPushDevice, pushDeviceFor } from '@/utils/pushDevice'
/** Best effort: the browser stops holding a push subscription for the member who logged out. */
async function dropBrowserSubscription(){try{const reg=await navigator.serviceWorker?.getRegistration('/push/');await (await reg?.pushManager.getSubscription())?.unsubscribe()}catch{/* best effort */}}
import { serverCount } from './guestCart'
import { useCustomerStore } from '@/stores/customer'
import LinkedAccounts from './LinkedAccounts.vue'
const store=useCustomerStore(),router=useRouter(),pending=ref(false),error=ref('')
const resendMsg=ref(''),resending=ref(false)
async function resend(){if(resending.value)return;resending.value=true;resendMsg.value='';error.value='';try{await resendVerification();resendMsg.value=isStoreDemo ? tr('已模擬寄送驗證信，無須前往信箱。') : tr('驗證信已重新寄出，請到信箱開啟連結。')}catch(e){error.value=e instanceof Error?e.message:tr('重寄失敗')}finally{resending.value=false}}
// 重新讀取，取得最新的驗證狀態（例如剛在別的分頁完成驗證）
getCustomer().then(p=>{store.profile=p}).catch(()=>{})
async function logout() { if(pending.value)return;pending.value=true;error.value='';const me=store.profile?.id;try{await logoutCustomer(pushDeviceFor(me));forgetPushDevice(me);await dropBrowserSubscription();store.clear();serverCount.value=null;await router.replace('/shop/login')}catch(e){error.value=e instanceof Error?e.message:tr('登出失敗')}finally{pending.value=false} }
</script>
<template>
 <section class="shop-panel"><h1>{{ tr("我的帳號") }}</h1>
 <div v-if="store.profile?.sharedDemo" class="shared-note" role="note">
   <strong>{{ tr("共用訪客帳號") }}</strong>
   <p>{{ tr("其他訪客也能看到這個帳號的資料，請勿填寫真實個資。要體驗雙因素驗證或管理個人資料，請先登出，再使用自己的會員帳號。") }}</p>
 </div>
 <dl v-else class="contact">
  <template v-if="store.profile?.email"><dt>Email</dt><dd><span data-testid="member-username">{{ store.profile.email }}</span> <span :class="['badge', store.profile.emailVerified ? 'ok' : 'todo']" data-testid="email-status">{{ store.profile.emailVerified ? tr('已驗證') : tr('未驗證') }}</span>
   <button v-if="!store.profile.emailVerified" type="button" class="link-btn" :disabled="resending" @click="resend">{{ isStoreDemo ? tr("模擬寄送驗證信") : tr("重寄驗證信") }}</button></dd></template>
  <template v-if="store.profile?.phone"><dt>{{ tr("手機") }}</dt><dd>{{ store.profile.phone }}</dd></template>
 </dl>
 <p v-if="resendMsg" class="shop-success" role="status">{{ tr(resendMsg) }}</p><p v-if="error" class="shop-error" role="alert">{{ error }}</p>
 <nav class="account-nav" :aria-label='tr("會員選單")'>
  <section class="account-group"><h2>{{ tr("訂單與購物") }}</h2><ul>
   <li><router-link to="/shop/my-orders">{{ tr("我的訂單 →") }}</router-link></li>
   <li><router-link to="/shop/cart">{{ tr("我的購物車 →") }}</router-link></li>
   <li><router-link to="/shop/shipments">{{ tr("我的出貨（合併寄送、倉庫暫存）→") }}</router-link></li>
   <li><router-link to="/shop/addresses">{{ tr("管理收件地址 →") }}</router-link></li>
  </ul></section>
  <section class="account-group"><h2>{{ tr("會員權益") }}</h2><ul>
   <li><router-link to="/shop/member">{{ tr("會員等級、點數與購物金 →") }}</router-link></li>
   <li><router-link to="/shop/coupons">{{ tr("我的優惠券／領券中心 →") }}</router-link></li>
   <li><router-link to="/shop/favorites">{{ tr("我的收藏 →") }}</router-link></li>
   <li><router-link to="/shop/reviews">{{ tr("我的評價與最近瀏覽 →") }}</router-link></li>
  </ul></section>
  <section class="account-group"><h2>{{ tr("通知與服務") }}</h2><ul>
   <li><router-link to="/shop/notifications">{{ tr("通知與通知設定 →") }}</router-link></li>
   <li><router-link to="/shop/calendar">{{ tr("發售與預購行事曆 →") }}</router-link></li>
   <li><router-link to="/shop/support">{{ tr("客服中心 →") }}</router-link></li>
  </ul></section>
  <section class="account-group"><h2>{{ tr("帳號與隱私") }}</h2><ul>
   <li v-if="!store.profile?.sharedDemo"><router-link to="/shop/account/security">{{ tr("帳號安全（雙因素驗證、登入裝置）") }}</router-link></li>
   <li v-if="!store.profile?.sharedDemo"><router-link to="/shop/account/privacy">{{ tr("隱私與個人資料") }}</router-link></li>
   <li><router-link to="/shop/invoice-settings">{{ tr("發票設定（模擬）→") }}</router-link></li>
   <li><router-link to="/shop/invoices">{{ tr("我的發票（模擬）→") }}</router-link></li>
  </ul></section>
 </nav>
 <button class="shop-button" style="margin-top:24px;background:#4b5060" :disabled="pending" @click="logout">{{ tr("登出會員") }}</button></section>
 <LinkedAccounts v-if="store.profile && !store.profile.sharedDemo" />
</template>
<style scoped>
.shared-note{background:#f2f4fa;color:#1b1f3b;padding:16px;border-radius:12px}
.shared-note p{margin:6px 0 0;font-size:14px;line-height:1.6}
.contact{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:0 0 16px;font-size:14px}.contact dt{color:#4b5060}.contact dd{margin:0;overflow-wrap:anywhere}
.badge{font-size:12px;font-weight:700;padding:2px 8px;border-radius:999px;margin-left:6px}.badge.ok{background:#e8eefc;color:#1e3a8a}.badge.todo{background:#fff1e8;color:#9a3412}
.link-btn{border:0;background:transparent;color:#1d4ed8;text-decoration:underline;font:inherit;font-size:13px;cursor:pointer;padding:4px;margin-left:4px}.link-btn:disabled{opacity:.5}
.account-nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:14px;margin:18px 0}
.account-group{border:1px solid #e3e5ea;border-radius:12px;padding:12px 14px;background:#fff}
.account-group h2{font-size:15px;margin:0 0 6px;color:#1b1f3b}
.account-group ul{list-style:none;margin:0;padding:0}.account-group li{padding:5px 0;border-top:1px solid #f0f1f4}.account-group li:first-child{border-top:0}
.account-group a{display:block;text-decoration:none}.account-group a:hover,.account-group a:focus-visible{text-decoration:underline}
</style>
