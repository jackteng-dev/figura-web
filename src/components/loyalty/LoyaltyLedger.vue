<script setup lang="ts">
import { toDisplayString } from 'vue'
import { uiLocale, tr } from '@/i18n'
import type { Entry } from '@/api/loyalty'
import { ledgerKindLabel, loyaltyTime } from '@/utils/loyalty'
defineProps<{ entries: Entry[] }>()
</script>
<template><div class="ledger"><table><thead><tr><th>{{ tr('時間') }}</th><th>{{ tr('類型') }}</th><th>{{ tr('異動') }}</th><th>{{ tr('異動後餘額') }}</th><th>{{ tr('尚未使用／到期時間') }}</th><th>{{ tr('說明') }}</th></tr></thead><tbody><tr v-for="e in entries" :key="e.id"><td>{{ loyaltyTime(e.createdAt) }}</td><td>{{ tr(ledgerKindLabel(e.kind)) }}</td><td :class="e.delta > 0 ? 'positive' : 'negative'">{{ e.delta > 0 ? '+' : '' }}{{ e.delta.toLocaleString(uiLocale()) }}</td><td>{{ e.balanceAfter.toLocaleString(uiLocale()) }}</td><td>{{ tr('{value}／{expiresAt}', { value: toDisplayString(e.remaining ?? '—'), expiresAt: toDisplayString(loyaltyTime(e.expiresAt)) }) }}</td><td>{{ e.note || '—' }}</td></tr><tr v-if="!entries.length"><td colspan="6">{{ tr('沒有明細。') }}</td></tr></tbody></table></div></template>
<style scoped>.ledger{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:12px;border-bottom:1px solid #e3e5ec;min-width:110px;vertical-align:top;overflow-wrap:anywhere}td:last-child{white-space:pre-wrap}.positive{color:#146c43}.negative{color:#b42318}</style>
