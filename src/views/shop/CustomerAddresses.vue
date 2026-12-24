<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import { isMaintenanceError } from '@/utils/maintenance'
import { tr } from '@/i18n'
import { computed,onMounted,ref } from 'vue'
import { useRouter } from 'vue-router'
import { CustomerApiError } from '@/api/customer'
import { getAddresses,saveAddress,deleteAddress,type AddressView,type AddressWrite } from '@/api/shopping'
import AddressForm from './AddressForm.vue'
const router=useRouter(),addresses=ref<AddressView[]>([]),busy=ref(false),error=ref(''),success=ref(''),editing=ref(''),needsReload=ref(false),loaded=ref(false)
const editingAddress=computed(()=>addresses.value.find(a=>a.id===editing.value))
function edit(a?:AddressView){if(busy.value||needsReload.value)return;editing.value=a?.id||crypto.randomUUID();success.value='';error.value=''}
async function failure(e:unknown){error.value=e instanceof Error?e.message:tr('操作失敗');if(e instanceof CustomerApiError&&e.status===401)await router.replace('/shop/login')}
async function load(){if(busy.value)return;busy.value=true;error.value='';try{addresses.value=await getAddresses();loaded.value=true;needsReload.value=false;editing.value=''}catch(e){await failure(e)}finally{busy.value=false}}
async function save(form:AddressWrite){if(busy.value||needsReload.value)return;busy.value=true;error.value='';success.value='';try{await saveAddress(editing.value,form);addresses.value=await getAddresses();editing.value='';success.value=tr('地址已儲存。')}catch(e){if(isMaintenanceError(e)){error.value=tr('系統維護中，尚未儲存；輸入內容已保留，請稍後再儲存。');return}needsReload.value=!(e instanceof CustomerApiError&&e.status===400);await failure(e);if(!(e instanceof CustomerApiError))error.value=tr('回應未確認，請重新核對地址後再操作。')}finally{busy.value=false}}
async function remove(a:AddressView){if(busy.value||needsReload.value||!window.confirm(tr('確定刪除此收件地址？')))return;busy.value=true;error.value='';success.value='';try{await deleteAddress(a.id,a.version);addresses.value=await getAddresses();if(editing.value===a.id)editing.value='';success.value=tr('地址已刪除。')}catch(e){if(isMaintenanceError(e)){error.value=tr('系統維護中，地址尚未刪除，請稍後再試。');return}needsReload.value=!(e instanceof CustomerApiError&&e.status===400);await failure(e)}finally{busy.value=false}}
onMounted(load)
</script>
<template>
 <section><h1>{{ tr('我的收件地址') }}</h1><p>{{ tr('目前保存台灣收件資料，最多 10 個地址。地址尚未連接訂單或物流服務。') }}</p><p v-if="error" role="alert" class="shop-error">{{ error }}</p><p v-if="success" role="status" class="shop-success">{{ success }}</p>
 <div class="address-actions"><button class="shop-button" :disabled="busy||needsReload||!loaded||addresses.length>=10" @click="edit()">{{ tr('新增地址') }}</button><button class="shop-button" :disabled="busy" @click="load">{{ tr('重新核對地址') }}</button></div>
 <EmptyState v-if="loaded&&!addresses.length" data-testid="addresses-empty" compact icon="geo-alt">{{ tr('尚未保存收件地址。') }}</EmptyState>
 <div class="address-grid"><article v-for="a in addresses" :key="a.id" :data-testid="'address-'+a.id" class="address-card"><h2>{{ a.recipientName }}</h2><p>{{ a.phone }}</p><p>{{ a.postalCode }} {{ a.city }}{{ a.district }}{{ a.street }}</p><div class="address-actions"><button class="shop-button" :disabled="busy||needsReload" @click="edit(a)">{{ tr('編輯地址') }}</button><button class="shop-button" :disabled="busy||needsReload" @click="remove(a)">{{ tr('刪除地址') }}</button></div></article></div>
 <AddressForm v-if="editing" :key="editing" class="address-edit" :address="editingAddress" :disabled="busy||needsReload" @save="save" @cancel="editing=''" />
 </section>
</template>
<style scoped>
.address-actions{display:flex;gap:12px;flex-wrap:wrap;margin:16px 0}.address-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:20px;margin-top:24px}.address-card{background:#ffffff;padding:24px;border:1px solid #e3e5ec;border-radius:12px;overflow-wrap:anywhere}.address-card h2{font-size:22px}.address-edit{max-width:560px;margin-top:32px}
</style>
