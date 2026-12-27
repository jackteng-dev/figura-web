<script setup lang="ts">
import {ref} from 'vue'
import {tr} from '@/i18n'
import {validName,validPhone} from '@/utils/pickup'
defineProps<{disabled:boolean}>()
const name = defineModel<string>('name',{required:true})
const phone = defineModel<string>('phone',{required:true})
const checkName=ref(false), checkPhone=ref(false)
function sample() { name.value=tr('虛構取貨人'); phone.value='0900000000' }
</script>
<template>
 <div class="contacts">
  <div class="sample"><small>{{ tr('展示站請使用測試資料，勿填個資。') }}</small>
   <button type="button" :disabled="disabled" @click="sample">{{ tr('帶入測試資料') }}</button>
  </div>
  <label>{{ tr('取貨姓名') }}
   <input v-model="name" required data-testid="pickup-name" autocomplete="off" :disabled="disabled" maxlength="80"
    :aria-invalid="checkName && !validName(name)" @blur="checkName=true" :placeholder="tr('請輸入取貨人姓名')" />
   <small v-if="checkName && !validName(name)" role="alert">{{ tr('請填寫有效姓名') }}</small>
  </label>
  <label>{{ tr('手機號碼') }}
   <input v-model="phone" data-testid="pickup-phone" type="tel" inputmode="numeric" autocomplete="off" required
    :disabled="disabled" maxlength="10" :aria-invalid="checkPhone && !validPhone(phone)" @blur="checkPhone=true" placeholder="09XXXXXXXX" />
   <small v-if="checkPhone && !validPhone(phone)" role="alert">{{ tr('請填寫 09 開頭的 10 碼手機號碼') }}</small>
  </label>
 </div>
</template>
<style scoped>
.contacts{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.sample{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;color:#525d76}
.sample button{color:#2542a1;background:none;font-weight:600;font-size:14px;border:0;cursor:pointer;min-height:40px}
.contacts label{display:grid;align-content:start;min-width:0;gap:7px}
.contacts input{font-size:16px;width:100%;min-width:0;font-weight:400;border-radius:9px;padding:12px;border:1px solid #c9cedd}
.contacts small[role=alert]{color:#aa3310}
@media(max-width:600px){.contacts{grid-template-columns:1fr}}
</style>
