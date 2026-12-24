<script setup lang="ts">
import { isMaintenanceError } from '@/utils/maintenance'
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'
import { onMounted, ref } from 'vue'
import { customerLoyalty, loyaltyEntries, setBirthday, myReferral, applyReferral, type Summary, type Entry, type Account } from '@/api/loyalty'
import { getCustomer } from '@/api/customer'
import { loyaltyFailure } from '@/utils/loyalty'
import LoyaltySummary from '@/components/loyalty/LoyaltySummary.vue'
import LoyaltyLedger from '@/components/loyalty/LoyaltyLedger.vue'

const summary = ref<Summary>(), entries = ref<Entry[]>([]), account = ref<Account>('POINTS'), page = ref(1)
const busy = ref(false), ready = ref(false), ledgerReady = ref(false), error = ref(''), notice = ref(''), birthday = ref(''), referral = ref('')
let owner = ''
async function load() {
 if (busy.value) return
 busy.value = true; ready.value = false; ledgerReady.value = false; error.value = ''
 try {
  const me = await getCustomer()
  if (owner && me.id !== owner) { page.value = 1; referral.value = ''; summary.value = undefined }
  owner = me.id
  const s = await customerLoyalty(); summary.value = s; birthday.value = s.birthday || ''; ready.value = true
  entries.value = await loyaltyEntries(account.value, page.value); ledgerReady.value = true
 } catch (e) { error.value = loyaltyFailure(e) } finally { busy.value = false }
}
async function ledger(nextAccount: Account, nextPage: number) {
 if (busy.value || nextPage < 1 || nextPage > 10000) return
 busy.value = true; ledgerReady.value = false; error.value = ''; account.value = nextAccount; page.value = nextPage
 try { entries.value = await loyaltyEntries(nextAccount, nextPage); ledgerReady.value = true } catch (e) { error.value = loyaltyFailure(e) } finally { busy.value = false }
}
async function mutate(action: 'birthday' | 'generate' | 'referral') {
 if (busy.value || !ready.value || !summary.value) return
 if (action === 'birthday' && (!summary.value.birthdayEditable || !birthday.value || !window.confirm(tr('生日只能自行設定一次。確認儲存這個生日？')))) return
 const code = referral.value.trim().toUpperCase()
 if (action === 'referral' && (!summary.value.referralAvailable || !/^F[A-Z0-9]{7}$/.test(code))) { error.value = tr('請輸入 F 開頭的 8 碼推薦碼。'); return }
 busy.value = true; error.value = ''; notice.value = ''
 try {
  const me = await getCustomer()
  if (me.id !== owner) { ready.value = false; summary.value = undefined; throw new Error(tr('登入會員已變更，請重新載入後操作。')) }
  if (action === 'birthday') summary.value = await setBirthday(birthday.value)
  else if (action === 'referral') { summary.value = await applyReferral(code); referral.value = '' }
  else summary.value.referralCode = (await myReferral()).code
  notice.value = action === 'birthday' ? tr('生日已儲存。') : action === 'referral' ? tr('推薦碼已登記，獎勵於首次付款成功後發放。') : tr('推薦碼已取得。')
 } catch (e) {
  if (isMaintenanceError(e)) { error.value = tr('系統維護中，尚未儲存；輸入內容已保留，請稍後再儲存。'); return }
  ready.value = false; error.value = loyaltyFailure(e) + tr(' 請重新載入核對狀態後再操作。')
 } finally { busy.value = false }
}
async function copyCode() {
 if (!summary.value?.referralCode) return
 try { await navigator.clipboard.writeText(summary.value.referralCode); notice.value = tr('推薦碼已複製。') } catch { error.value = tr('無法自動複製，請選取推薦碼手動複製。') }
}
onMounted(load)
</script>
<template><section class="member-center">
 <div class="head"><div><p><router-link to="/shop/account">{{ tr('← 我的帳號') }}</router-link></p><h1>{{ tr('會員等級與點數') }}</h1></div><button class="shop-button" :disabled="busy" @click="load">{{ tr('重新載入') }}</button></div>
 <p><router-link to="/shop/invoice-settings">{{ tr('發票設定（模擬）') }}</router-link> · <router-link to="/shop/invoices">{{ tr('我的發票（模擬）') }}</router-link></p>
 <p v-if="error" class="shop-error" role="alert">{{ error }}</p><p v-if="notice" role="status">{{ notice }}</p><p v-if="busy" role="status">{{ tr('處理中…') }}</p>
 <template v-if="summary && ready"><p v-if="!summary.enabled" class="disabled-note">{{ tr('會員回饋功能尚未啟用，目前無法使用點數、購物金與推薦功能。') }}</p><LoyaltySummary :summary="summary" />
  <div class="details"><section class="card"><h2>{{ tr('生日') }}</h2><p>{{ tr('生日只能自行設定一次，如需更正請聯絡客服，由員工協助處理。生日禮依目前等級於生日當月發放。') }}</p>
   <form @submit.prevent="mutate('birthday')"><label for="member-birthday">{{ tr('生日') }}</label><input id="member-birthday" v-model="birthday" type="date" required :disabled="busy || !summary.birthdayEditable"><button class="shop-button" :disabled="busy || !summary.birthdayEditable">{{ summary.birthdayEditable ? tr('設定生日') : tr('生日已設定') }}</button></form>
  </section><section class="card"><h2>{{ tr('好友推薦') }}</h2><p>{{ tr('註冊 30 天內、首次付款前可填寫一次推薦碼，不可使用自己的碼；獎勵於首次付款成功後發放。') }}</p>
   <p v-if="summary.referralCode">{{ tr('我的推薦碼：') }}<strong class="referral-code">{{ summary.referralCode }}</strong> <button class="shop-button" :disabled="busy" @click="copyCode">{{ tr('複製推薦碼') }}</button></p><button v-else class="shop-button" :disabled="busy || !summary.enabled" @click="mutate('generate')">{{ tr('產生我的推薦碼') }}</button>
   <form v-if="summary.referralAvailable" @submit.prevent="mutate('referral')"><label for="friend-code">{{ tr('朋友的推薦碼') }}</label><input id="friend-code" v-model="referral" maxlength="8" pattern="[Ff][A-Za-z0-9]{7}" required autocomplete="off" :disabled="busy || !summary.enabled"><button class="shop-button" :disabled="busy || !summary.enabled">{{ tr('登記推薦碼') }}</button></form><p v-else>{{ tr('目前無法再填寫推薦碼。') }}</p>
  </section></div>
 </template>
 <section class="card"><h2>{{ tr('帳務明細') }}</h2><div class="tabs" role="group" :aria-label="tr('帳務類別')"><button class="shop-button" :aria-pressed="account === 'POINTS'" :disabled="busy" @click="ledger('POINTS', 1)">{{ tr('點數') }}</button><button class="shop-button" :aria-pressed="account === 'CREDIT'" :disabled="busy" @click="ledger('CREDIT', 1)">{{ tr('購物金') }}</button></div>
  <LoyaltyLedger v-if="ledgerReady" :entries="entries" /><p v-else>{{ tr('明細尚未載入，請重新載入。') }}</p><nav class="paging" :aria-label="tr('帳務分頁')"><button class="shop-button" :disabled="busy || page <= 1" @click="ledger(account, page - 1)">{{ tr('上一頁') }}</button><span>{{ tr('第 {page} 頁', { page: toDisplayString(page) }) }}</span><button class="shop-button" :disabled="busy || !ledgerReady || entries.length < 20 || page >= 10000" @click="ledger(account, page + 1)">{{ tr('下一頁') }}</button></nav>
 </section>
</section></template>
<style scoped>.member-center{display:flex;flex-direction:column;gap:20px;overflow-wrap:anywhere}.head,.tabs,.paging{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.head h1{margin:0}.tabs,.paging{justify-content:flex-start}.tabs [aria-pressed=true]{background:#1b1f3b;color:#fff}.details{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:16px}.card{background:#fff;border-radius:14px;padding:20px;min-width:0}h2{font-size:20px;margin:0 0 12px}form{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:16px}input{max-width:100%;width:auto!important}.referral-code{font-size:20px;letter-spacing:2px}.disabled-note{background:#fff7ed;color:#9a3412;padding:14px;border-radius:10px}.paging{margin-top:16px}</style>
