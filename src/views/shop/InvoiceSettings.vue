<script setup lang="ts">
import { isMaintenanceError } from '@/utils/maintenance'
import { tr } from '@/i18n'
import { computed, onMounted, ref } from 'vue'
import { invoiceProfile, saveInvoiceProfile } from '@/api/finance'
import { getCustomer } from '@/api/customer'
import { invoiceDraft, profileError } from '@/utils/finance'
import { loyaltyFailure, loyaltyStatus } from '@/utils/loyalty'
import InvoiceFields from './InvoiceFields.vue'
const busy=ref(false), ready=ref(false), error=ref(''), notice=ref('')
const body=ref(invoiceDraft())
let owner=''
const writable=ref(false), shared=ref(false)
const hint=computed(()=>profileError(body.value,owner))
async function read() {
 ready.value=false
 const me=await getCustomer(), p=await invoiceProfile()
 owner=me.id
 writable.value=p.writable===true
 shared.value=!!me.sharedDemo
 body.value=invoiceDraft(p)
 ready.value=true
}
async function load() {
 if (busy.value) return
 busy.value = true; error.value = ''; notice.value = ''
 try { await read() } catch (e) { error.value = loyaltyFailure(e) } finally { busy.value = false }
}
async function save() {
 if (busy.value || !ready.value || !writable.value || hint.value) return
 const command = { ...body.value }
 busy.value = true; error.value = ''; notice.value = ''
 try {
  const me = await getCustomer()
  if (me.id !== owner) { await read(); error.value = tr('登入會員已變更，已重新載入。請核對後再操作。'); return }
  const result = await saveInvoiceProfile(command)
  body.value = invoiceDraft(result); notice.value = tr('模擬發票設定已儲存。')
 } catch (e) {
  // Maintenance: definitely not written; keep the form and its unsaved fields.
  if (isMaintenanceError(e)) { error.value = tr('系統維護中，尚未儲存；輸入內容已保留，請稍後再儲存。'); return }
  ready.value = false
  error.value = loyaltyFailure(e)
  if (loyaltyStatus(e) === 409) {
   error.value = tr('設定已變更，正在重新載入；請核對後再儲存。')
   try { await read() } catch { error.value += tr(' 重新載入失敗。') }
  } else error.value += tr(' 請重新載入核對設定後再操作。')
 } finally { busy.value = false }
}
onMounted(load)
</script>
<template>
 <section class="shop-panel invoice-settings">
  <nav><router-link to="/shop/account">← {{ tr('我的帳號') }}</router-link>
   <router-link to="/shop/invoices">{{ tr('我的發票') }} →</router-link></nav>
  <h1>{{ tr('預設發票資料') }}</h1>
  <p>{{ tr('結帳時會自動帶入，可依每筆訂單修改。已成立的訂單不受影響。') }}</p>
  <p class="demo">{{ tr('僅供模擬，請勿填寫真實資料。') }}</p>
  <div v-if="busy && !ready" class="placeholder" role="status" :aria-label="tr('處理中…')"></div>
  <p v-if="ready && !writable" role="status">{{ tr('目前未開放修改發票設定。') }}</p>
  <form v-if="ready && writable" @submit.prevent="save">
   <InvoiceFields v-model="body" :owner="owner" :disabled="busy" />
   <p class="demo" v-if="shared">{{ tr('這是共用展示帳號，其他訪客也能看到儲存的設定。') }}</p>
   <button type="submit" class="shop-button" :disabled="busy || !!hint">{{ tr('儲存設定') }}</button>
  </form>
  <p v-if="notice" role="status">{{ notice }}</p>
  <p v-if="error" role="alert" class="shop-error">{{ error }}</p>
  <button v-if="!ready && !busy" class="shop-button" @click="load">{{ tr('重新載入') }}</button>
 </section>
</template>
<style scoped>
.invoice-settings{max-width:800px}
nav{display:flex;justify-content:space-between;gap:10px;font-size:14px}
h1{margin:24px 0 12px;font-size:25px}
p{margin:8px 0;overflow-wrap:anywhere}
.demo{font-size:14px;color:#754510}
form{margin-top:22px;border-top:1px solid #e4e7f0;padding-top:20px}
form button{margin-top:24px}
.placeholder{height:150px;background:#f2f4f9;border-radius:14px}
</style>
