<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import { tr } from '@/i18n'
import { onMounted, ref } from 'vue'
import { myInvoices, type CustomerInvoice } from '@/api/finance'
import { loyaltyFailure } from '@/utils/loyalty'
import InvoiceRecord from '@/components/finance/InvoiceRecord.vue'
const rows = ref<CustomerInvoice[]>([]), busy = ref(false), ready = ref(false), error = ref('')
async function load() {
 if (busy.value) return
 busy.value = true; ready.value = false; rows.value = []; error.value = ''
 try { rows.value = await myInvoices(); ready.value = true } catch (e) { error.value = loyaltyFailure(e) } finally { busy.value = false }
}
onMounted(load)
</script>
<template><section class="shop-panel"><p><router-link to="/shop/account">{{ tr('← 我的帳號') }}</router-link></p><h1>{{ tr('我的發票') }} <span class="mock">{{ tr('模擬') }}</span></h1><p>{{ tr('本頁為模擬發票，非政府核發電子發票。顯示最近 500 筆。') }}</p><p><router-link to="/shop/invoice-settings">{{ tr('發票設定 →') }}</router-link></p><button class="shop-button" :disabled="busy" @click="load">{{ tr('重新載入') }}</button><LoadingSkeleton v-if="busy" /><p v-if="error" role="alert" class="shop-error">{{ error }}</p><template v-if="ready"><InvoiceRecord v-for="invoice in rows" :key="invoice.id" :invoice="invoice" /><EmptyState v-if="!rows.length" compact icon="receipt">{{ tr('尚無模擬發票。') }}</EmptyState></template></section></template>
<style scoped>.mock{font-size:14px;background:#fff1e8;color:#9a3412;padding:4px 8px;border-radius:5px}</style>
