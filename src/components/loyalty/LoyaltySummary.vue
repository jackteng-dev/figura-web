<script setup lang="ts">
import { toDisplayString } from 'vue'
import { uiLocale, tr } from '@/i18n'
import type { Summary } from '@/api/loyalty'
import { money } from '@/api/catalog'
import { tierProgress, loyaltyTime } from '@/utils/loyalty'
defineProps<{ summary: Summary }>()
</script>
<template><div class="loyalty-summary">
 <section class="tier"><h2>{{ summary.tier?.name || tr('未分級會員') }}</h2><p>{{ tr('近 365 天淨消費 {spendTwd}', { spendTwd: toDisplayString(money(summary.spendTwd)) }) }}</p><p>{{ tr('等級效期：{tierValidUntil}', { tierValidUntil: toDisplayString(loyaltyTime(summary.tierValidUntil)) }) }}</p>
  <template v-if="summary.nextTier"><label for="tier-progress">{{ tr('距離 {name} 還差 {nextTierGapTwd}', { name: toDisplayString(summary.nextTier.name), nextTierGapTwd: toDisplayString(money(summary.nextTierGapTwd)) }) }}</label><progress id="tier-progress" :value="tierProgress(summary.spendTwd, summary.nextTierGapTwd)" max="100" /><small>{{ tierProgress(summary.spendTwd, summary.nextTierGapTwd) }}%</small></template><p v-else>{{ tr('目前沒有下一級。') }}</p>
  <p v-if="summary.tier">{{ tr('消費回饋 {value}% · 生日禮 {birthdayPoints} 點', { value: toDisplayString(summary.tier.pointRateBp / 100), birthdayPoints: toDisplayString(summary.tier.birthdayPoints) }) }}</p><p v-if="summary.tier?.benefits" class="benefits">{{ summary.tier.benefits }}</p>
 </section>
 <section><h2>{{ tr('點數') }}</h2><strong class="balance">{{ tr('{value} 點', { value: toDisplayString(summary.pointsBalance.toLocaleString(uiLocale())) }) }}</strong><p>{{ tr('1 點折 1 元') }}</p><p v-if="summary.pointsExpiringSoon > 0" class="expiry" role="status">{{ tr('30 天內有 {value} 點到期，請留意使用。', { value: toDisplayString(summary.pointsExpiringSoon.toLocaleString(uiLocale())) }) }}</p><p v-if="summary.nextExpiryAt">{{ tr('最近到期：{nextExpiryAt}', { nextExpiryAt: toDisplayString(loyaltyTime(summary.nextExpiryAt)) }) }}</p></section>
 <section><h2>{{ tr('購物金') }}</h2><strong class="balance">{{ money(summary.creditBalance) }}</strong><p>{{ tr('不會到期，不能儲值、提領或轉讓。') }}</p></section>
</div></template>
<style scoped>.loyalty-summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:16px}.loyalty-summary section{background:#fff;border:1px solid #e3e5ec;border-radius:14px;padding:20px;min-width:0;overflow-wrap:anywhere}.tier{border-top:4px solid #1b1f3b!important}h2{font-size:20px;margin:0 0 14px}p,label,small{font-size:14px}progress{display:block;width:100%;height:12px;margin:12px 0;accent-color:#1b1f3b}.balance{font-size:27px;color:#1b1f3b}.expiry{color:#9a3412}.benefits{white-space:pre-line}</style>
