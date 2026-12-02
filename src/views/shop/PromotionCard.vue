<script setup lang="ts">
import { money } from '@/api/catalog'
import type { PublicPromotion } from '@/api/promotions'
import { promotionKinds, promotionTime } from '@/utils/promotions'
defineProps<{ promotion: PublicPromotion }>()
</script>
<template>
 <article class="promo-card">
  <span class="badge">{{ promotionKinds[promotion.kind] }} · {{ { AUTO: '自動套用', CODE: '優惠碼', CLAIM: '會員領券' }[promotion.triggerMode] }}</span>
  <h3>{{ promotion.name }}</h3><p>{{ promotion.description }}</p>
  <p v-if="promotion.amountTwd">折抵 {{ money(promotion.amountTwd) }}</p><p v-if="promotion.percent">折抵 {{ promotion.percent }}%</p>
  <p v-if="promotion.buy && promotion.get">買 {{ promotion.buy }} 件送 {{ promotion.get }} 件（依適用商品計算）</p>
  <ul v-if="promotion.tiers?.length"><li v-for="tier in promotion.tiers" :key="tier.threshold">滿 {{ tier.threshold }}{{ promotion.kind === 'MULTI_BUY' ? ' 件' : ' 元' }}，折抵 {{ tier.value }}{{ promotion.kind === 'MULTI_BUY' ? '%' : ' 元' }}</li></ul>
  <p>最低消費 {{ money(promotion.minSubtotalTwd) }}<template v-if="promotion.maxDiscountTwd"> · 最高折抵 {{ money(promotion.maxDiscountTwd) }}</template></p>
  <p>{{ { ALL: '全商品類型', STOCK: '現貨', PREORDER: '預購' }[promotion.scope] || promotion.scope }} · {{ promotion.audience === 'NEW_MEMBER' ? '從未有已付款訂單的會員' : '所有會員' }} · {{ promotion.stackable ? '可疊加' : '不可疊加' }}</p>
  <p>{{ promotionTime(promotion.startsAt) }} ～ {{ promotionTime(promotion.endsAt) }}（台北）</p>
  <p v-if="promotion.soldOut">名額或預算已用完</p><p class="fine">適用商品與最終折抵以購物車結帳報價為準。</p>
  <slot />
 </article>
</template>
<style scoped>.promo-card{background:#fff;border:1px solid #e3e5ec;border-radius:14px;padding:20px;overflow-wrap:anywhere}.promo-card h3{font-size:20px;margin:12px 0}.promo-card p{font-size:14px}.badge{color:#9a3412;background:#fff7ed;border-radius:20px;padding:5px 10px;font-size:13px}.fine{color:#62687a}</style>
