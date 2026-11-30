<script setup lang="ts">
import type { Entry } from '@/api/loyalty'
import { ledgerKindLabel, loyaltyTime } from '@/utils/loyalty'
defineProps<{ entries: Entry[] }>()
</script>
<template><div class="ledger"><table><thead><tr><th>時間</th><th>類型</th><th>異動</th><th>異動後餘額</th><th>尚未使用／到期時間</th><th>說明</th></tr></thead><tbody><tr v-for="e in entries" :key="e.id"><td>{{ loyaltyTime(e.createdAt) }}</td><td>{{ ledgerKindLabel(e.kind) }}</td><td :class="e.delta > 0 ? 'positive' : 'negative'">{{ e.delta > 0 ? '+' : '' }}{{ e.delta.toLocaleString('zh-TW') }}</td><td>{{ e.balanceAfter.toLocaleString('zh-TW') }}</td><td>{{ e.remaining ?? '—' }}／{{ loyaltyTime(e.expiresAt) }}</td><td>{{ e.note || '—' }}</td></tr><tr v-if="!entries.length"><td colspan="6">沒有明細。</td></tr></tbody></table></div></template>
<style scoped>.ledger{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:12px;border-bottom:1px solid #e3e5ec;min-width:110px;vertical-align:top;overflow-wrap:anywhere}td:last-child{white-space:pre-wrap}.positive{color:#146c43}.negative{color:#b42318}</style>
