<script setup lang="ts">
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'
import { money } from '@/api/catalog'
import type { PublicPromotion } from '@/api/promotions'
import { promotionKinds, promotionTime } from '@/utils/promotions'
defineProps<{ promotion: PublicPromotion }>()
</script>
<template>
 <article class="promo-card">
  <span class="badge">{{ tr(promotionKinds[promotion.kind]) }} · {{ { AUTO: tr('自動套用'), CODE: tr('優惠碼'), CLAIM: tr('會員領券') }[promotion.triggerMode] }}</span>
  <h3>{{ promotion.name }}</h3><p>{{ promotion.description }}</p>
  <p v-if="promotion.amountTwd">{{ tr('折抵 {amountTwd}', { amountTwd: toDisplayString(money(promotion.amountTwd)) }) }}</p><p v-if="promotion.percent">{{ tr('折抵 {percent}%', { percent: toDisplayString(promotion.percent) }) }}</p>
  <p v-if="promotion.buy && promotion.get">{{ tr('買 {buy} 件送 {get} 件（依適用商品計算）', { buy: toDisplayString(promotion.buy), get: toDisplayString(promotion.get) }) }}</p>
  <ul v-if="promotion.tiers?.length"><li v-for="tier in promotion.tiers" :key="tier.threshold">{{ tr('滿 {threshold}{value}，折抵 {value2}{value3}', { threshold: toDisplayString(tier.threshold), value: toDisplayString(promotion.kind === 'MULTI_BUY' ? tr(' 件') : tr(' 元')), value2: toDisplayString(tier.value), value3: toDisplayString(promotion.kind === 'MULTI_BUY' ? '%' : tr(' 元')) }) }}</li></ul>
  <p>{{ tr('最低消費 {minSubtotalTwd}', { minSubtotalTwd: toDisplayString(money(promotion.minSubtotalTwd)) }) }}<template v-if="promotion.maxDiscountTwd"> {{ tr('· 最高折抵 {maxDiscountTwd}', { maxDiscountTwd: toDisplayString(money(promotion.maxDiscountTwd)) }) }}</template></p>
  <p>{{ { ALL: tr('全商品類型'), STOCK: tr('現貨'), PREORDER: tr('預購') }[promotion.scope] || promotion.scope }} · {{ promotion.audience === 'NEW_MEMBER' ? tr('從未有已付款訂單的會員') : tr('所有會員') }} · {{ promotion.stackable ? tr('可疊加') : tr('不可疊加') }}</p>
  <p>{{ tr('{startsAt} ～ {endsAt}（台北）', { startsAt: toDisplayString(promotionTime(promotion.startsAt)), endsAt: toDisplayString(promotionTime(promotion.endsAt)) }) }}</p>
  <p v-if="promotion.soldOut">{{ tr('名額或預算已用完') }}</p><p class="fine">{{ tr('適用商品與最終折抵以購物車結帳報價為準。') }}</p>
  <slot />
 </article>
</template>
<style scoped>.promo-card{background:#fff;border:1px solid #e3e5ec;border-radius:14px;padding:20px;overflow-wrap:anywhere}.promo-card h3{font-size:20px;margin:12px 0}.promo-card p{font-size:14px}.badge{color:#9a3412;background:#fff7ed;border-radius:20px;padding:5px 10px;font-size:13px}.fine{color:#62687a}</style>
