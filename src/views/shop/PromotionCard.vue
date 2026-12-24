<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { tr } from '@/i18n'
import { money } from '@/api/catalog'
import type { PublicPromotion } from '@/api/promotions'
import { promotionKinds, promotionTime } from '@/utils/promotions'
import { audienceLabel, discountLabel, remainingLabel } from '@/utils/offerDisplay'

const props = defineProps<{ promotion: PublicPromotion }>()
const now = ref(Date.now())
let timer: ReturnType<typeof setInterval>
onMounted(() => { timer = setInterval(() => { now.value = Date.now() }, 30000) })
onBeforeUnmount(() => clearInterval(timer))
const expired = computed(() => !(Date.parse(props.promotion.endsAt) > now.value))
const icon = computed(() => {
  switch (props.promotion.kind) {
    case 'FREE_SHIPPING': return 'truck'
    case 'MULTI_BUY': case 'BUNDLE': return 'boxes'
    case 'PERCENT_OFF': return 'stars'
    default: return 'gift'
  }
})
const benefit = computed(() => {
  const p = props.promotion
  if (p.kind === 'MULTI_BUY' && p.tiers?.length === 1) return discountLabel(p.tiers[0]!.value)
  if (p.percent) return discountLabel(p.percent)
  if (p.amountTwd) return tr('折抵 {amountTwd}', { amountTwd: money(p.amountTwd) })
  if (p.buy && p.get) return tr('買 {buy} 送 {get}', { buy: p.buy, get: p.get })
  return tr(promotionKinds[p.kind])
})
</script>
<template>
  <article class="promo-card" :class="promotion.kind">
    <div class="stub">
      <i aria-hidden="true" class="bi" :class="'bi-' + icon"></i>
      <strong>{{ benefit }}</strong>
      <span v-if="promotion.kind === 'MULTI_BUY' && promotion.tiers?.length === 1">{{ tr('滿 {count} 件', {count: promotion.tiers[0]!.threshold}) }}</span>
      <span v-if="promotion.minSubtotalTwd">{{ tr('滿 {amount}', { amount: money(promotion.minSubtotalTwd) }) }}</span>
      <span v-else-if="promotion.kind !== 'MULTI_BUY'">{{ tr('不限金額') }}</span>
    </div>
    <div class="offer-body">
      <div class="meta">
        <span class="mode">{{ promotion.triggerMode === 'CLAIM' ? tr('會員領券') : promotion.triggerMode === 'AUTO' ? tr('自動套用') : tr('優惠碼') }}</span>
        <time :datetime="promotion.endsAt"><i aria-hidden="true" class="bi bi-clock"></i> {{ remainingLabel(promotion.endsAt, now) }}</time>
      </div>
      <h2>{{ promotion.name }}</h2>
      <p v-if="promotion.description">{{ promotion.description }}</p>
      <ul v-if="promotion.tiers?.length && !(promotion.kind === 'MULTI_BUY' && promotion.tiers.length === 1)">
        <li v-for="tier in promotion.tiers" :key="tier.threshold">
          {{ promotion.kind === 'MULTI_BUY' ? tr('滿 {count} 件', { count: tier.threshold }) + ' · ' + discountLabel(tier.value)
            : tr('滿 {amount}', { amount: money(tier.threshold) }) + ' · ' + tr('折抵 {amountTwd}', { amountTwd: money(tier.value) }) }}
        </li>
      </ul>
      <p v-if="promotion.maxDiscountTwd">{{ tr('最高折抵 {amount}', { amount: money(promotion.maxDiscountTwd) }) }}</p>
      <p class="limits">{{ audienceLabel(promotion.audience) }} · {{ promotion.scope === 'ALL' ? tr('現貨與預購') : promotion.scope === 'STOCK' ? tr('現貨') : tr('預購') }}
        <template v-if="promotion.kind !== 'FREE_SHIPPING'"> · {{ promotion.stackable ? tr('可疊加') : tr('商品折扣擇優') }}</template>
      </p>
      <div class="offer-foot">
        <span>{{ tr('至 {end}（台北）', { end: promotionTime(promotion.endsAt) }) }}</span>
        <span v-if="expired">{{ tr('已結束') }}</span>
        <span v-else-if="promotion.claimed">{{ tr('已領取') }}</span>
        <span v-else-if="promotion.soldOut">{{ tr('名額或預算已用完') }}</span>
        <slot v-else />
      </div>
    </div>
  </article>
</template>
<style scoped>
.promo-card {
  --paper: #fff1ce; --ink: #844509;
  display: grid; grid-template-columns: minmax(136px, 29%) minmax(0, 1fr);
  color: #191e39; background: white; border: 1px solid #dee2ec; border-radius: 16px; overflow: hidden;
  box-shadow: 0 3px 9px #15193805; overflow-wrap: anywhere;
}
.PERCENT_OFF { --paper: #e6eaff; --ink: #3d438e; }
.FREE_SHIPPING { --paper: #dcf5ed; --ink: #10614d; }
.MULTI_BUY { --paper: #ffe6df; --ink: #963d22; }
.stub {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  text-align: center; gap: 9px; padding: 18px 10px; background: var(--paper); color: var(--ink);
  border-right: 2px dashed #fff; font-size: 14px; font-weight: 600;
}
.stub i { font-size: 32px; line-height: 1; }
.stub strong { font-size: clamp(20px, 1.65vw, 25px); line-height: 1.3; font-weight: 900; text-wrap: balance; }
.offer-body { padding: 20px; display: flex; flex-direction: column; gap: 8px; }
.meta,.offer-foot { display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; font-size:13px; color:#515970; }
.mode { font-weight: 700; color:var(--ink); background:var(--paper); padding:4px 10px; border-radius:16px; }
.promo-card h2 { font-size:21px; margin: 4px 0 0; font-weight:800; }
.promo-card p,.promo-card ul { margin:0; font-size:14px; line-height:1.65; }
.promo-card .limits { color:#505971; font-size:13px; margin-bottom:6px; }
.offer-foot { margin-top:auto; padding-top:12px; border-top:1px solid #e6e9f0; }
.offer-foot :deep(.shop-button) { font-size:14px; padding:9px 14px; min-height:42px; }
@container (max-width: 510px) {
  .promo-card { display:flex; flex-direction:column; }
  .stub { flex-direction:row; flex-wrap:wrap; justify-content:flex-start; padding:16px; border:0; border-bottom:2px dashed white; }
  .stub i { font-size:23px; }
  .stub span { margin-left:auto; }
  .offer-body { padding:16px; flex:1; }
}
</style>
