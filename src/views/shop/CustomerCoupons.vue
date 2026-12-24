<script setup lang="ts">
import { computed, ref, toDisplayString } from 'vue'
import { tr } from '@/i18n'
import { couponTab, couponStatuses, promotionTime } from '@/utils/promotions'
import { money } from '@/api/catalog'
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import EmptyState from '@/components/EmptyState.vue'
import { useOffers } from './useOffers'
import OfferGrid from './OfferGrid.vue'

const { coupons, promotions, busy, ready, pending, error, success, load, claim } = useOffers(true)
const tab = ref<'available' | 'used' | 'expired'>('available')
const tabs = [{ id: 'available', label: '可使用' }, { id: 'used', label: '已使用' }, { id: 'expired', label: '已過期' }] as const
const rows = computed(() => coupons.value.filter(c => couponTab(c) === tab.value))
</script>
<template>
  <section>
    <div class="wallet-head">
      <h1>{{ tr('我的優惠券') }}</h1>
      <router-link to="/shop/promotions">{{ tr('查看優惠活動') }} →</router-link>
    </div>
    <p>{{ tr('結帳時選擇可用的會員券。訂單付款後即核銷，退款不補發。') }}</p>
    <div v-if="error" role="alert" class="shop-error">
      {{ error }}
      <button v-if="pending" class="shop-button" :disabled="busy" @click="claim()">{{ tr('重試原領券操作') }}</button>
      <button v-else class="shop-button" :disabled="busy" @click="load">{{ tr('重新載入') }}</button>
    </div>
    <p v-if="success" role="status" class="shop-success">{{ success }}</p>
    <div class="tabs" role="group" :aria-label="tr('優惠券狀態')">
      <button v-for="t in tabs" :key="t.id" :aria-pressed="tab === t.id" @click="tab = t.id">{{ tr(t.label) }}</button>
    </div>
    <LoadingSkeleton v-if="!ready && busy" />
    <template v-if="ready">
      <div id="coupon-panel" class="grid">
        <article v-for="c in rows" :key="c.id" class="coupon"><h2>{{ c.name }}</h2><p>{{ c.description }}</p><p>{{ tr(couponStatuses[c.status]) }}{{ c.status === 'AVAILABLE' && !c.usable ? tr('（目前不符合使用條件）') : '' }}</p><p>{{ tr('最低消費 {minSubtotalTwd}', { minSubtotalTwd: toDisplayString(money(c.minSubtotalTwd)) }) }}<template v-if="c.amountTwd"> {{ tr('· 折抵 {amountTwd}', { amountTwd: toDisplayString(money(c.amountTwd)) }) }}</template><template v-if="c.percent"> {{ tr('· 折抵 {percent}%', { percent: toDisplayString(c.percent) }) }}</template><template v-if="c.maxDiscountTwd"> {{ tr('· 最高折抵 {maxDiscountTwd}', { maxDiscountTwd: toDisplayString(money(c.maxDiscountTwd)) }) }}</template></p><p>{{ tr('有效至 {expiresAt}（台北）', { expiresAt: toDisplayString(promotionTime(c.expiresAt)) }) }}</p><router-link v-if="c.usable" to="/shop/cart">{{ tr('前往購物車使用 →') }}</router-link></article>
        <EmptyState v-if="!rows.length" compact icon="ticket-perforated">
          {{ tr('這個分類目前沒有優惠券。') }}
          <router-link v-if="tab === 'available' && promotions.some(p => !p.claimed && !p.soldOut)" to="#claim-center">{{ tr('前往領券 →') }}</router-link>
        </EmptyState>
      </div>
      <h2 id="claim-center">{{ tr('領券中心') }}</h2>
      <OfferGrid v-if="promotions.length" :offers="promotions" signed-in :disabled="busy || !!pending" @claim="claim" />
      <EmptyState v-else compact icon="ticket-perforated">
        {{ tr('目前沒有可領取的活動。') }}
        <router-link to="/shop/promotions">{{ tr('查看優惠活動') }} →</router-link>
      </EmptyState>
    </template>
  </section>
</template>
<style scoped>
.wallet-head { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:10px; }
.wallet-head h1 { margin:0; }
.tabs { display:flex; flex-wrap:wrap; gap:6px; margin:20px 0; }
.tabs button { padding:10px 14px; min-height:44px; background:white; color:var(--navy); border:1px solid #dce1ed; border-radius:10px; font-weight:700; }
.tabs [aria-pressed=true] { background:#1b1f3b; color:#fff; }
.grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr)); gap:16px; }
.coupon { background:#fff; padding:20px; border:1px solid #e3e5ec; border-radius:14px; overflow-wrap:anywhere; }
.coupon h2 { font-size:20px; }
#claim-center { margin:32px 0 16px; scroll-margin-top:155px; }
</style>
