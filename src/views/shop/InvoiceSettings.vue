<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { invoiceProfile, saveInvoiceProfile, type InvoiceProfileWrite, type InvoiceType, type CarrierType } from '@/api/finance'
import { getCustomer } from '@/api/customer'
import { carrierHints, profileError } from '@/utils/finance'
import { loyaltyFailure, loyaltyStatus } from '@/utils/loyalty'
const busy = ref(false), ready = ref(false), error = ref(''), notice = ref(''), version = ref(0)
const type = ref<InvoiceType>('PERSONAL'), carrierType = ref<CarrierType>('NONE'), carrierId = ref(''), taxId = ref(''), companyName = ref(''), donationCode = ref('')
let owner = ''
watch(type, () => { if (type.value !== 'PERSONAL') { carrierType.value = 'NONE'; carrierId.value = '' }; if (type.value !== 'COMPANY') { taxId.value = ''; companyName.value = '' }; if (type.value !== 'DONATION') donationCode.value = '' }, { flush: 'sync' })
watch(carrierType, () => { carrierId.value = carrierType.value === 'MEMBER' ? owner : '' }, { flush: 'sync' })
const body = computed<InvoiceProfileWrite>(() => ({ expectedVersion: version.value, type: type.value, carrierType: carrierType.value, carrierId: carrierType.value === 'NONE' ? null : carrierId.value, taxId: taxId.value || null, companyName: companyName.value || null, donationCode: donationCode.value || null }))
const hint = computed(() => profileError(body.value, owner))
async function read() {
 ready.value = false
 const me = await getCustomer(), p = await invoiceProfile()
 owner = me.id; type.value = p.type; carrierType.value = p.carrierType; carrierId.value = p.carrierId || ''; taxId.value = p.taxId || ''; companyName.value = p.companyName || ''; donationCode.value = p.donationCode || ''; version.value = p.version; ready.value = true
}
async function load() {
 if (busy.value) return
 busy.value = true; error.value = ''
 try { await read() } catch (e) { error.value = loyaltyFailure(e) } finally { busy.value = false }
}
async function save() {
 if (busy.value || !ready.value || hint.value) return
 const command = { ...body.value }
 busy.value = true; error.value = ''; notice.value = ''
 try {
  const me = await getCustomer()
  if (me.id !== owner) { await read(); error.value = '登入會員已變更，已重新載入。請核對後再操作。'; return }
  const result = await saveInvoiceProfile(command)
  version.value = result.version; notice.value = '模擬發票設定已儲存。'
 } catch (e) {
  ready.value = false
  error.value = loyaltyFailure(e)
  if (loyaltyStatus(e) === 409) {
   error.value = '設定已變更，正在重新載入；請核對後再儲存。'
   try { await read() } catch { error.value += ' 重新載入失敗。' }
  } else error.value += ' 請重新載入核對設定後再操作。'
 } finally { busy.value = false }
}
onMounted(load)
</script>
<template><section class="shop-panel invoice-settings"><p><router-link to="/shop/account">← 我的帳號</router-link> · <router-link to="/shop/invoices">我的發票</router-link></p><h1>發票設定（模擬）</h1><p>用於之後開立的模擬發票；已開立的買受人快照不會更動。非政府核發電子發票。</p><button class="shop-button" :disabled="busy" @click="load">重新載入</button><p v-if="busy" role="status">處理中…</p><p v-if="error" role="alert" class="shop-error">{{ error }}</p><p v-if="notice" role="status">{{ notice }}</p>
 <form v-if="ready" @submit.prevent="save"><fieldset :disabled="busy"><legend>模擬發票資料</legend><label>類型<select v-model="type"><option value="PERSONAL">個人</option><option value="COMPANY">公司</option><option value="DONATION">捐贈</option></select></label><template v-if="type === 'PERSONAL'"><label>載具<select v-model="carrierType"><option value="NONE">無載具</option><option value="MOBILE">手機條碼</option><option value="CITIZEN">自然人憑證</option><option value="MEMBER">會員載具</option></select></label><p id="carrier-hint">{{ carrierHints[carrierType] }}</p><label v-if="carrierType !== 'NONE'">載具編號<input v-model="carrierId" maxlength="64" required :readonly="carrierType === 'MEMBER'" aria-describedby="carrier-hint" autocomplete="off"></label></template>
 <template v-if="type === 'COMPANY'"><label>統一編號<input v-model="taxId" inputmode="numeric" maxlength="8" pattern="[0-9]{8}" required aria-describedby="tax-hint"></label><p id="tax-hint">8 位數字，檢查碼須符合伺服器規則（含第 7 碼為 7 的特例）；此處僅為格式提示。</p><label>公司抬頭<input v-model="companyName" maxlength="120" required></label></template><label v-if="type === 'DONATION'">捐贈碼（3–7 位數字）<input v-model="donationCode" inputmode="numeric" maxlength="7" pattern="[0-9]{3,7}" required></label><p v-if="hint" role="status">{{ hint }}</p><button class="shop-button" type="submit" :disabled="!!hint">儲存設定</button></fieldset></form>
</section></template>
<style scoped>.invoice-settings{max-width:800px}fieldset{border:1px solid #e3e5ec;padding:20px;border-radius:12px}legend{font-size:18px;width:auto;float:none}label{display:flex;flex-direction:column;gap:8px;margin:12px 0}input,select{font:inherit;padding:10px;border:1px solid #cbd0dc;border-radius:6px;max-width:100%}p{overflow-wrap:anywhere}</style>
