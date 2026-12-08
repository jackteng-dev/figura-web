<script setup lang="ts">
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'
// 訂單詳情裡的出貨單（Phase 5）：配送方式、目的地、合併寄送的其他訂單、進度與測試貨件號。
import { computed } from 'vue'
import { money } from '@/api/catalog'
import { taipeiTime } from '@/api/preorders'
import { shipmentStatus, waitingText, type Shipment } from '@/api/shipping'
const props = defineProps<{ shipment: Shipment | null | undefined; orderId: string }>()
const others = computed(() => props.shipment?.orders.filter(o => o.id !== props.orderId) || [])
</script>
<template>
 <section v-if="shipment" class="shipment" data-testid="shipment-info">
  <h3>{{ tr('配送') }}</h3>
  <p><strong>{{ shipment.methodName }}</strong> · {{ tr(shipmentStatus[shipment.status]) }}<template v-if="shipment.status === 'WAITING' && shipment.waitingFor">{{ tr('（{value}）', { value: toDisplayString(tr(waitingText[shipment.waitingFor])) }) }}</template></p>
  <p v-if="shipment.destination.type === 'CVS'">{{ tr('取貨門市：{storeBrand} {storeName}（{storeAddress}）', { storeBrand: toDisplayString(shipment.destination.storeBrand), storeName: toDisplayString(shipment.destination.storeName), storeAddress: toDisplayString(shipment.destination.storeAddress) }) }}<span class="tag">{{ tr('測試門市') }}</span></p>
  <p v-else>{{ tr('寄送地址：{postalCode} {city}{district}{street}', { postalCode: toDisplayString(shipment.destination.postalCode), city: toDisplayString(shipment.destination.city), district: toDisplayString(shipment.destination.district), street: toDisplayString(shipment.destination.street) }) }}</p>
  <p>{{ tr('收件人：{recipientName} · {phone}', { recipientName: toDisplayString(shipment.destination.recipientName), phone: toDisplayString(shipment.destination.phone) }) }}</p>
  <p>{{ tr('這個包裹運費 {feeTwd}', { feeTwd: toDisplayString(money(shipment.feeTwd)) }) }}<template v-if="shipment.feeTwd === 0">{{ tr('（免運）') }}</template></p>
  <p v-if="others.length" data-testid="shipment-combined">{{ tr('與另外 {length} 張訂單合併寄送：{value}。全部可出貨後才一起寄出。', { length: toDisplayString(others.length), value: toDisplayString(others.map(o => (o.kind === 'PREORDER' ? tr('預購・') : tr('現貨・')) + o.title).join('、')) }) }}</p>
  <p v-if="shipment.trackingNumber">{{ tr('測試貨件號：{trackingNumber}（測試物流，沒有實際寄送）', { trackingNumber: toDisplayString(shipment.trackingNumber) }) }}</p>
  <p v-if="shipment.shippedAt">{{ tr('出貨：{shippedAt}', { shippedAt: toDisplayString(taipeiTime(shipment.shippedAt)) }) }}</p><p v-if="shipment.deliveredAt">{{ tr('送達：{deliveredAt}', { deliveredAt: toDisplayString(taipeiTime(shipment.deliveredAt)) }) }}</p>
 </section>
</template>
<style scoped>
.shipment{border-top:1px solid #e3e5ec;margin-top:16px;padding-top:12px;overflow-wrap:anywhere}.shipment h3{font-size:17px;margin:0 0 6px}.shipment p{margin:4px 0}.tag{margin-left:6px;font-size:12px;background:#fef3c7;color:#92400e;border-radius:999px;padding:2px 8px}
</style>
