<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'

// 出貨單（Phase 5）：合併／分開寄的包裹，整張出貨單一起出貨與送達。測試物流，不會實際寄送。
import { onMounted, ref } from 'vue'
import { useUserInfoStore } from '@/stores/userInfo'
import TrackingPanel from './TrackingPanel.vue'
import { money } from '@/api/catalog'
import { taipeiTime } from '@/api/preorders'
import { shipments, shipmentDetail, shipmentCommand, shipmentStatus, waitingText, type Shipment, type ShipmentDetail, type ShipmentCommand } from '@/api/shipping'

const user = useUserInfoStore()
const has = (code: string) => user.permissions.some(p => p.code === code)
const rows = ref<Shipment[]>([]), total = ref(0), page = ref(1), selected = ref<ShipmentDetail>(), note = ref(''), waive = ref(false)
const loading = ref(false), sending = ref(false), error = ref(''), message = ref(''), stale = ref(false)
// 結果未確認時凍結並以同一 requestId／內容重試
const pending = ref<{ id: string; action: 'ship' | 'deliver'; body: ShipmentCommand }>()
function failure(e: any) { return e.response?.data?.message || e.message || tr('暫時無法連線。') }
async function load() {
  if (sending.value || pending.value) return
  loading.value = true; error.value = ''
  try {
    const list = await shipments(page.value); rows.value = list.items; total.value = list.total
    if (selected.value) selected.value = await shipmentDetail(selected.value.shipment.id)
    stale.value = false
  } catch (e) { error.value = failure(e) } finally { loading.value = false }
}
async function inspect(s: Shipment) {
  if (loading.value || sending.value || pending.value) return
  loading.value = true; error.value = ''; message.value = ''; note.value = ''
  try { selected.value = await shipmentDetail(s.id); stale.value = false } catch (e) { error.value = failure(e) } finally { loading.value = false }
}
async function act(action: 'ship' | 'deliver') {
  const d = selected.value
  if (!pending.value) {
    if (!d || stale.value || !note.value.trim() || !has(action === 'ship' ? 'shipments.ship.mock' : 'shipments.deliver.mock')) return
    pending.value = { id: d.shipment.id, action, body: { requestId: crypto.randomUUID(), expectedVersion: d.shipment.version, note: note.value.trim(), ...(action === 'ship' && waive.value ? { waiveUnpaidFee: true } : {}) } }
  }
  sending.value = true; error.value = ''
  let done = false
  try {
    const p = pending.value!
    const r = await shipmentCommand(p.id, p.action, p.body)
    pending.value = undefined; done = true; selected.value = r.current; note.value = ''; waive.value = false
    message.value = r.replayed ? tr('操作已核對，沒有重複出貨。') : p.action === 'ship' ? tr('已整張出貨，測試貨件號 {trackingNumber}（測試物流）。', { trackingNumber: String((r.event.trackingNumber) ?? '') }) : tr('已標記整張送達（測試物流）。')
  } catch (e: any) {
    const status = e.response?.status
    if (status && status >= 400 && status < 500) { pending.value = undefined; stale.value = status === 409; error.value = failure(e) + (stale.value ? tr('；請重讀後再操作。') : '') }
    else error.value = tr('結果尚未確認。畫面暫時凍結，請重試同一操作。')
  } finally { sending.value = false }
  if (done) await load()
}
onMounted(load)
</script>

<template>
 <section class="shipments card"><div class="card-body">
  <h1>{{ tr('出貨單') }}</h1>
  <p>{{ tr('一張出貨單＝一個包裹。結帳選「一起寄」的訂單在同一張出貨單，必須全部可出貨（已付款、預購已到貨並付清尾款、無待核對）才整張出貨；「分開寄」每張訂單各一張。物流為測試 adapter，不會實際寄送。') }}</p>
  <p v-if="error" role="alert">{{ error }}</p><p v-if="message" role="status">{{ message }}</p><LoadingSkeleton v-if="loading" />
  <div class="actions"><button :disabled="loading || sending || !!pending" @click="load">{{ tr('重讀資料') }}</button></div>
  <div class="table-wrap"><table><thead><tr><th>{{ tr('出貨單') }}</th><th>{{ tr('配送') }}</th><th>{{ tr('狀態') }}</th><th>{{ tr('操作') }}</th></tr></thead><tbody>
   <tr v-for="s in rows" :key="s.id"><td>{{ tr('{length} 張訂單 · {value}', { length: toDisplayString(s.orders.length), value: toDisplayString(s.strategy === 'COMBINED' ? tr('一起寄') : tr('分開寄')) }) }}<br><small>{{ s.id }}</small></td>
    <td>{{ s.methodName }} · {{ money(s.feeTwd) }}<br><small>{{ s.destination.type === 'CVS' ? tr('{name}（測試門市）', { name: s.destination.storeName || '' }) : (s.destination.city || '') + (s.destination.district || '') }}</small></td>
    <td>{{ tr(shipmentStatus[s.status]) }}<template v-if="s.waitingFor"><br><small>{{ tr(waitingText[s.waitingFor]) }}</small></template></td>
    <td><button v-if="has('shipments.detail')" :disabled="loading || sending || !!pending" @click="inspect(s)">{{ tr('查看 {value}', { value: toDisplayString(s.id.slice(0, 8)) }) }}</button></td></tr>
  </tbody></table></div>
  <EmptyState v-if="!loading && !error && !rows.length" compact>{{ tr('目前沒有出貨單。') }}</EmptyState>
  <div class="actions"><button :disabled="page === 1 || loading || !!pending" @click="page--; load()">{{ tr("上一頁") }}</button><span>{{ tr('第 {page} 頁 · 共 {total} 張', { page: toDisplayString(page), total: toDisplayString(total) }) }}</span><button :disabled="page * 20 >= total || loading || !!pending" @click="page++; load()">{{ tr("下一頁") }}</button></div>

  <section v-if="selected" class="detail" data-testid="shipment-detail">
   <h2>{{ tr('出貨單 {value}', { value: toDisplayString(selected.shipment.id.slice(0, 8)) }) }}</h2>
   <p>{{ tr('{methodName} · {value} · 運費 {feeTwd} · 商品 {goodsTwd}', { methodName: toDisplayString(selected.shipment.methodName), value: toDisplayString(selected.shipment.strategy === 'COMBINED' ? tr('一起寄') : tr('分開寄')), feeTwd: toDisplayString(money(selected.shipment.feeTwd)), goodsTwd: toDisplayString(money(selected.shipment.goodsTwd)) }) }}</p>
   <p>{{ tr('狀態：{value}', { value: toDisplayString(tr(shipmentStatus[selected.shipment.status])) }) }}<template v-if="selected.shipment.waitingFor">{{ tr('（{value}）', { value: toDisplayString(tr(waitingText[selected.shipment.waitingFor])) }) }}</template> {{ tr('· 版本 {version}', { version: toDisplayString(selected.shipment.version) }) }}</p>
   <p v-if="selected.shipment.destination.type === 'CVS'">{{ tr('取貨：{storeBrand} {storeName}（{storeId}，測試門市）', { storeBrand: toDisplayString(selected.shipment.destination.storeBrand), storeName: toDisplayString(selected.shipment.destination.storeName), storeId: toDisplayString(selected.shipment.destination.storeId) }) }}</p>
   <p v-else>{{ tr('寄送：{postalCode} {city}{district}{street}', { postalCode: toDisplayString(selected.shipment.destination.postalCode), city: toDisplayString(selected.shipment.destination.city), district: toDisplayString(selected.shipment.destination.district), street: toDisplayString(selected.shipment.destination.street) }) }}</p>
   <p>{{ tr('收件人：{recipientName} · {phone}', { recipientName: toDisplayString(selected.shipment.destination.recipientName), phone: toDisplayString(selected.shipment.destination.phone) }) }}</p>
   <ul><li v-for="o in selected.shipment.orders" :key="o.id">{{ o.kind === 'PREORDER' ? tr('預購') : tr('現貨') }} · {{ o.title }} · {{ o.status }} / {{ o.fulfillmentStatus }} <small>{{ o.id }}</small></li></ul>
   <p v-if="selected.shipment.trackingNumber">{{ tr('測試貨件號：{trackingNumber}', { trackingNumber: toDisplayString(selected.shipment.trackingNumber) }) }}</p>
   <p v-if="!selected.mockEnabled">{{ tr('此環境未啟用模擬配送。') }}</p>
   <p v-if="selected.shipment.status === 'SHIPPED' && !selected.canDeliver && selected.mockEnabled">{{ tr('此出貨單目前不能整張送達（可能有付款待核對／退貨中，或預購是用單筆出貨，請到「預購訂單」用原入口標記送達）。') }}</p>
   <form v-if="(selected.canShip && has('shipments.ship.mock')) || (selected.canDeliver && has('shipments.deliver.mock')) || pending" @submit.prevent>
    <label>{{ tr('操作原因') }}<textarea v-model="note" required maxlength="480" :disabled="sending || !!pending || stale" /></label>
    <label v-if="selected.shipment.waitingFor === 'FEE'" class="waive"><input v-model="waive" type="checkbox" :disabled="sending || !!pending" data-testid="waive-fee"> {{ tr('承擔運費的訂單已取消或退款、運費未收。確認免收運費並出貨其餘訂單（會寫入稽核）') }}</label>
    <button v-if="selected.canShip && has('shipments.ship.mock') && !pending" type="button" :disabled="sending || stale || !note.trim() || (selected.shipment.waitingFor === 'FEE' && !waive)" data-testid="shipment-ship" @click="act('ship')">{{ tr('整張出貨（測試物流）') }}</button>
    <button v-if="selected.canDeliver && has('shipments.deliver.mock') && !pending" type="button" :disabled="sending || stale || !note.trim()" @click="act('deliver')">{{ tr('整張標記送達') }}</button>
    <button v-if="pending" type="button" :disabled="sending" @click="act(pending.action)">{{ tr("重試同一操作") }}</button>
   </form>
   <TrackingPanel v-if="['SHIPPED', 'DELIVERED'].includes(selected.shipment.status)" :key="selected.shipment.id" :shipment-id="selected.shipment.id" :method="selected.shipment.method" staff />
   <h3>{{ tr('出貨紀錄') }}</h3>
   <EmptyState v-if="!selected.events.length" compact>{{ tr('尚無整張出貨紀錄。') }}</EmptyState>
   <details v-for="e in selected.events" :key="e.requestId"><summary>{{ taipeiTime(e.createdAt) }} · {{ e.action === 'SHIP' ? tr('出貨') : tr('送達') }} · {{ e.actorUsername }}</summary><p>{{ tr('操作 ID：{requestId}', { requestId: toDisplayString(e.requestId) }) }}</p><p>{{ tr('原因：{note}', { note: toDisplayString(e.note) }) }}</p><p>{{ tr('貨件號：{trackingNumber}', { trackingNumber: toDisplayString(e.trackingNumber) }) }}</p></details>
  </section>
 </div></section>
</template>

<style scoped>
.shipments{overflow-wrap:anywhere;min-width:0;max-width:1200px}.shipments h1{font-size:1.6rem}.shipments h2{font-size:1.15rem}.actions{display:flex;gap:.7rem;flex-wrap:wrap;align-items:center;margin:1rem 0}.shipments button{max-width:100%;white-space:normal;padding:.5rem .75rem;margin-right:.5rem;border:1px solid #1b1f3b;border-radius:5px;background:white;color:#1b1f3b}.shipments button:disabled{opacity:.5}.table-wrap{overflow-x:auto}table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #e3e5ec;padding:.6rem;text-align:left;vertical-align:top}.detail,form{border:1px solid #d5d8e1;padding:1rem;margin:1rem 0}label{display:block;margin:.8rem 0}textarea{display:block;width:100%;max-width:38rem;padding:.6rem;border:1px solid #d5d8e1;border-radius:4px}[role=alert]{color:#8a1c1c}details{border-bottom:1px solid #e3e5ec;padding:.6rem 0}
</style>
