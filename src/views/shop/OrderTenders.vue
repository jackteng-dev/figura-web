<script setup lang="ts">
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
<template><section aria-label="訂單點數與購物金折抵"><p v-if="busy" role="status">點數／購物金明細讀取中…</p><p v-if="error" class="shop-error" role="alert">{{ error }} <button class="shop-button" :disabled="busy" @click="load">重新讀取折抵明細</button></p><ul><li v-for="t in rows" :key="t.account">{{ accountLabel(t.account) }}折抵 −{{ money(t.amountTwd) }}{{ t.reversed ? '（已歸還）' : '' }}</li></ul><p v-if="!busy && !error && !rows.length">此訂單未使用點數／購物金。</p></section></template>
