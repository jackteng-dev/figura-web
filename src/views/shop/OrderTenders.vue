<script setup lang="ts">
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'
import { onBeforeUnmount, ref, watch } from 'vue'
import { orderTenders, type OrderKind, type Tender } from '@/api/loyalty'
import { accountLabel, loyaltyFailure } from '@/utils/loyalty'
import { money } from '@/api/catalog'
const props = defineProps<{ kind: OrderKind; orderId: string; version: number }>()
const rows = ref<Tender[]>([]), error = ref(''), busy = ref(false)
let generation = 0
async function load() {
 const token = ++generation; rows.value = []; busy.value = true; error.value = ''
 try { const result = await orderTenders(props.kind, props.orderId); if (token === generation) rows.value = result }
 catch (e) { if (token === generation) error.value = loyaltyFailure(e) }
 finally { if (token === generation) busy.value = false }
}
watch(() => [props.kind, props.orderId, props.version], load, { immediate: true })
onBeforeUnmount(() => { generation++ })
</script>
<template><section :aria-label="tr('訂單點數與購物金折抵')"><LoadingSkeleton v-if="busy" :rows="1" /><p v-if="error" class="shop-error" role="alert">{{ error }} <button class="shop-button" :disabled="busy" @click="load">{{ tr('重新讀取折抵明細') }}</button></p><ul><li v-for="t in rows" :key="t.account">{{ tr('{account}折抵 −{amountTwd}{value}', { account: toDisplayString(accountLabel(t.account)), amountTwd: toDisplayString(money(t.amountTwd)), value: toDisplayString(t.reversed ? tr('（已歸還）') : '') }) }}</li></ul><p v-if="!busy && !error && !rows.length">{{ tr('此訂單未使用點數／購物金。') }}</p></section></template>
