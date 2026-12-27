<script setup lang="ts">
import { computed } from 'vue'
import { tr } from '@/i18n'
import type { InvoiceProfileWrite, InvoiceType, CarrierType } from '@/api/finance'
import { carrierHints, profileError, invoiceDraft } from '@/utils/finance'

const props=defineProps<{ owner:string; disabled:boolean }>()
const draft=defineModel<InvoiceProfileWrite>({required:true})
const types=computed(()=>[
  {id:'PERSONAL',label:tr('個人發票'),icon:'bi-person'},
  {id:'COMPANY',label:tr('公司發票'),icon:'bi-building'},
  {id:'DONATION',label:tr('捐贈發票'),icon:'bi-heart'}
] as const)
const type=computed({
  get:()=>draft.value.type,
  set:(value:InvoiceType)=>{draft.value={...invoiceDraft(),expectedVersion:draft.value.expectedVersion,type:value}}
})
const carrier=computed({
  get:()=>draft.value.carrierType,
  set:(value:CarrierType)=>{draft.value={...draft.value,carrierType:value,carrierId:value==='MEMBER'?props.owner:null}}
})
const error=computed(()=>profileError(draft.value,props.owner))
const warn=computed(()=>!!error.value && !!(draft.value.taxId || draft.value.companyName || draft.value.donationCode || draft.value.carrierId))
</script>

<template>
 <fieldset class="billing" :disabled="disabled" :aria-label="tr('發票資訊')">
  <div class="types">
   <label v-for="t in types" :key="t.id" :class="{active:type===t.id}">
    <input type="radio" name="invoice-type" v-model="type" :value="t.id" />
    <i class="bi" :class="t.icon" aria-hidden="true"></i>{{ t.label }}
   </label>
  </div>
  <div v-if="type==='PERSONAL'" class="fields">
   <label>{{ tr('發票載具') }}
    <select v-model="carrier" data-testid="invoice-carrier">
     <option value="NONE">{{ tr('無載具') }}</option>
     <option value="MOBILE">{{ tr('手機條碼') }}</option>
     <option value="CITIZEN">{{ tr('自然人憑證') }}</option>
     <option value="MEMBER">{{ tr('會員載具') }}</option>
    </select>
   </label>
   <label v-if="carrier==='MOBILE'||carrier==='CITIZEN'">{{ tr('載具編號') }}
    <input v-model.trim="draft.carrierId" :maxlength="carrier==='MOBILE'?8:16" required autocomplete="off" autocapitalize="characters" spellcheck="false" :placeholder="carrier==='MOBILE'?'/ABC1234':'AB12345678901234'" aria-describedby="carrier-hint" />
   </label>
   <small v-if="carrier!=='NONE'" id="carrier-hint">{{ carrier==='MEMBER'?tr('使用目前登入的會員帳號。'):tr(carrierHints[carrier]) }}</small>
  </div>
  <div v-else-if="type==='COMPANY'" class="fields">
   <label>{{ tr('統一編號') }}<input v-model.trim="draft.taxId" inputmode="numeric" maxlength="8" required autocomplete="off" :placeholder="tr('請輸入 8 位數統編')" /></label>
   <label>{{ tr('公司抬頭') }}<input v-model.trim="draft.companyName" maxlength="120" required autocomplete="off" :placeholder="tr('請輸入公司全名')" /></label>
  </div>
  <div v-else class="fields">
   <label>{{ tr('捐贈碼（3–7 位數字）') }}<input v-model.trim="draft.donationCode" inputmode="numeric" maxlength="7" required autocomplete="off" :placeholder="tr('請輸入愛心碼')" /></label>
  </div>
  <p role="status" class="validation" v-if="warn">{{ error }}</p>
 </fieldset>
</template>

<style scoped>
.billing{display:grid;min-width:0;gap:18px;border:0;padding:0;margin:0;color:#191e39}
.types,.fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.types label{display:flex;align-items:center;justify-content:center;gap:8px;border:1px solid #d5dce9;min-height:50px;cursor:pointer;padding:8px 4px;font-size:15px;font-weight:600;border-radius:11px;margin:0}
.types label:hover{background:#f5f7fb}
.types label.active{border-color:#191e39;background:#fffbea;box-shadow:inset 0 0 0 1px #191e39}
.types input{width:16px;height:16px;flex:none;margin:0;accent-color:#191e39}
.fields{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 16px}
.fields label{display:grid;gap:7px;font-size:14px;font-weight:600;margin:0}
.fields input,.fields select{border:1px solid #cbd2e2;border-radius:9px;color:inherit;background:white;min-width:0;min-height:44px;padding:9px 12px;line-height:1.5;font-family:inherit;font-size:16px;font-weight:400;width:100%;box-sizing:border-box}
.fields input:focus,.fields select:focus{outline:2px solid #3155c2;outline-offset:1px}
small{grid-column:1/-1;font-size:13px;color:#566078}
.validation{font-size:14px;margin:0;color:#ae370a}
@media(max-width:880px){.types i{display:none}}
@media(max-width:620px){
 .types{gap:6px}.types label{font-size:13px;gap:4px;flex-wrap:wrap;text-align:center}
 .types input{width:14px;height:14px}.fields{grid-template-columns:1fr;gap:12px}
}
</style>
