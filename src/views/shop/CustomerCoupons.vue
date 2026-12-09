<script setup lang="ts">
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'
import { computed, onMounted, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { customerCoupons, customerPromotions, claimPromotion, type Coupon, type PublicPromotion } from '@/api/promotions'
import { CustomerApiError } from '@/api/customer'
import { couponTab, couponStatuses, promotionTime, validId } from '@/utils/promotions'
import { money } from '@/api/catalog'
import PromotionCard from './PromotionCard.vue'
const coupons = ref<Coupon[]>([]), promotions = ref<PublicPromotion[]>([]), tab = ref<'available' | 'used' | 'expired'>('available')
const tabs = [{ id: 'available', label: '可使用' }, { id: 'used', label: '已使用' }, { id: 'expired', label: '已過期' }] as const
const busy = ref(false), error = ref(''), success = ref(''), ready = ref(false), pending = ref<{ id: string; requestId: string }>()
const rows = computed(() => coupons.value.filter(c => couponTab(c) === tab.value))
async function read() { ready.value = false; const [c, p] = await Promise.all([customerCoupons(), customerPromotions()]); coupons.value = c; promotions.value = p; ready.value = true }
async function load() { if (busy.value || pending.value) return; busy.value = true; error.value = ''; try { await read() } catch (e) { error.value = e instanceof Error ? e.message : tr('讀取失敗') } finally { busy.value = false } }
async function claim(id?: string) {
 if (busy.value || (!pending.value && !id)) return
 pending.value ??= { id: id!, requestId: crypto.randomUUID() }
 busy.value = true; error.value = ''; success.value = ''
 try {
  const result = await claimPromotion(pending.value.id, pending.value.requestId)
  if (!validId(result?.id || '')) throw new Error(tr('無法判讀領券回應'))
  pending.value = undefined; success.value = tr('領券已確認，請於購物車結帳選用。')
  try { await read() } catch { ready.value = false; error.value = tr('領券已確認，列表讀取失敗，請重新載入核對。') }
 } catch (e) {
  if (e instanceof CustomerApiError && [400, 403, 404, 409, 422].includes(e.status)) {
   pending.value = undefined; error.value = e.message
   try { await read() } catch { ready.value = false; error.value += tr('；列表讀取失敗，請重新載入。') }
  } else error.value = tr('領券結果未確認，請重試原操作；重試會沿用相同操作編號。')
 } finally { busy.value = false }
}
onBeforeRouteLeave(() => !pending.value || window.confirm(tr('領券結果尚未確認。離開會失去原操作，請先重試並核對優惠券。確定離開？')))
onMounted(load)
</script>
<template><section><h1>{{ tr('我的優惠券') }}</h1><p>{{ tr('優惠券僅適用購物車結帳。保留中的券會在訂單付款後使用，符合釋放條件時才會歸還；退款不重發優惠券。') }}</p>
 <p v-if="error" role="alert" class="shop-error">{{ error }}</p><p v-if="success" role="status" class="shop-success">{{ success }}</p>
 <button class="shop-button" :disabled="busy || !!pending" @click="load">{{ busy ? tr('處理中…') : tr('重新載入') }}</button><button v-if="pending" class="shop-button" :disabled="busy" @click="claim()">{{ tr('重試原領券操作') }}</button>
 <div class="tabs" role="tablist" :aria-label="tr('優惠券狀態')"><button v-for="t in tabs" :id="'coupon-tab-' + t.id" :key="t.id" class="shop-button" role="tab" :aria-selected="tab === t.id" aria-controls="coupon-panel" @click="tab = t.id">{{ tr(t.label) }}</button></div>
 <div id="coupon-panel" role="tabpanel" :aria-labelledby="'coupon-tab-' + tab" class="grid"><article v-for="c in rows" :key="c.id" class="coupon"><h2>{{ c.name }}</h2><p>{{ c.description }}</p><p>{{ tr(couponStatuses[c.status]) }}{{ c.status === 'AVAILABLE' && !c.usable ? tr('（目前不符合使用條件）') : '' }}</p><p>{{ tr('最低消費 {minSubtotalTwd}', { minSubtotalTwd: toDisplayString(money(c.minSubtotalTwd)) }) }}<template v-if="c.amountTwd"> {{ tr('· 折抵 {amountTwd}', { amountTwd: toDisplayString(money(c.amountTwd)) }) }}</template><template v-if="c.percent"> {{ tr('· 折抵 {percent}%', { percent: toDisplayString(c.percent) }) }}</template><template v-if="c.maxDiscountTwd"> {{ tr('· 最高折抵 {maxDiscountTwd}', { maxDiscountTwd: toDisplayString(money(c.maxDiscountTwd)) }) }}</template></p><p>{{ tr('有效至 {expiresAt}（台北）', { expiresAt: toDisplayString(promotionTime(c.expiresAt)) }) }}</p><router-link v-if="c.usable" to="/shop/cart">{{ tr('前往購物車使用 →') }}</router-link></article><p v-if="ready && !rows.length">{{ tr('這個分類目前沒有優惠券。') }}</p></div>
 <h2 class="center-heading">{{ tr('領券中心') }}</h2><div class="grid"><PromotionCard v-for="p in promotions" :key="p.id" :promotion="p"><button v-if="p.triggerMode === 'CLAIM'" class="shop-button primary" :disabled="busy || !!pending || p.claimed || p.soldOut || !ready" @click="claim(p.id)">{{ p.claimed ? tr('已領取') : p.soldOut ? tr('已領完') : tr('領取優惠券') }}</button><p v-else>{{ tr('購物車結帳自動套用') }}</p></PromotionCard><p v-if="ready && !promotions.length">{{ tr('目前沒有可領取的活動。') }}</p></div>
</section></template>
<style scoped>.tabs{display:flex;gap:8px;flex-wrap:wrap;margin:20px 0}.tabs [aria-selected=true]{background:#1b1f3b;color:#fff}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:16px}.coupon{background:#fff;padding:20px;border:1px solid #e3e5ec;border-radius:14px;overflow-wrap:anywhere}.coupon h2{font-size:20px}.center-heading{margin:32px 0 16px}</style>
