<script setup lang="ts">
import type { Summary } from '@/api/loyalty'
import { money } from '@/api/catalog'
import { tierProgress, loyaltyTime } from '@/utils/loyalty'
defineProps<{ summary: Summary }>()
</script>
<template><div class="loyalty-summary">
 <section class="tier"><h2>{{ summary.tier?.name || '未分級會員' }}</h2><p>近 365 天淨消費 {{ money(summary.spendTwd) }}</p><p>等級效期：{{ loyaltyTime(summary.tierValidUntil) }}</p>
  <template v-if="summary.nextTier"><label for="tier-progress">距離 {{ summary.nextTier.name }} 還差 {{ money(summary.nextTierGapTwd) }}</label><progress id="tier-progress" :value="tierProgress(summary.spendTwd, summary.nextTierGapTwd)" max="100" /><small>{{ tierProgress(summary.spendTwd, summary.nextTierGapTwd) }}%</small></template><p v-else>目前沒有下一級。</p>
  <p v-if="summary.tier">消費回饋 {{ summary.tier.pointRateBp / 100 }}% · 生日禮 {{ summary.tier.birthdayPoints }} 點</p><p v-if="summary.tier?.benefits" class="benefits">{{ summary.tier.benefits }}</p>
 </section>
 <section><h2>點數</h2><strong class="balance">{{ summary.pointsBalance.toLocaleString('zh-TW') }} 點</strong><p>1 點折 1 元</p><p v-if="summary.pointsExpiringSoon > 0" class="expiry" role="status">30 天內有 {{ summary.pointsExpiringSoon.toLocaleString('zh-TW') }} 點到期，請留意使用。</p><p v-if="summary.nextExpiryAt">最近到期：{{ loyaltyTime(summary.nextExpiryAt) }}</p></section>
 <section><h2>購物金</h2><strong class="balance">{{ money(summary.creditBalance) }}</strong><p>不會到期，不能儲值、提領或轉讓。</p></section>
</div></template>
<style scoped>.loyalty-summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:16px}.loyalty-summary section{background:#fff;border:1px solid #e3e5ec;border-radius:14px;padding:20px;min-width:0;overflow-wrap:anywhere}.tier{border-top:4px solid #1b1f3b!important}h2{font-size:20px;margin:0 0 14px}p,label,small{font-size:14px}progress{display:block;width:100%;height:12px;margin:12px 0;accent-color:#1b1f3b}.balance{font-size:27px;color:#1b1f3b}.expiry{color:#9a3412}.benefits{white-space:pre-line}</style>
