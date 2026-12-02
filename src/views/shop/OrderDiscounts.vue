<script setup lang="ts">
import { ref, watch } from 'vue'
import { customerOrderDiscounts, type OrderKind, type OrderDiscount } from '@/api/promotions'
import { money } from '@/api/catalog'
const props = defineProps<{ kind: OrderKind; orderId: string; discountTwd: number; version: number }>()
const rows = ref<OrderDiscount[]>([]), error = ref(''), busy = ref(false)
let generation = 0
async function load() { const token = ++generation; busy.value = true; error.value = ''; try { const result = await customerOrderDiscounts(props.kind, props.orderId); if (token === generation) rows.value = result } catch (e) { if (token === generation) error.value = e instanceof Error ? e.message : '折扣明細讀取失敗' } finally { if (token === generation) busy.value = false } }
watch(() => [props.kind, props.orderId, props.version], load, { immediate: true })
</script>
<template><section aria-label="訂單優惠分攤"><p v-if="discountTwd > 0"><strong>優惠折抵 −{{ money(discountTwd) }}</strong></p><p v-if="error" role="alert" class="shop-error">{{ error }} <button class="shop-button" :disabled="busy" @click="load">重新讀取折扣明細</button></p><p v-if="busy" role="status">優惠分攤讀取中…</p><ul><li v-for="(d, i) in rows" :key="i">{{ d.name }}<template v-if="d.code">（{{ d.code }}）</template> · {{ d.lineType === 'SHIPPING' ? '運費' : '商品' }}<template v-if="d.skuId">（SKU：{{ d.skuId }}）</template> · {{ money(d.amountTwd) }}<span v-if="d.reversed">（已回沖）</span></li></ul></section></template>
