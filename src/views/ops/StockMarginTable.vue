<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'
import type { MarginColumn, MarginRow } from '@/api/stock'
import { costText, rateText } from '@/utils/stock'
defineProps<{ rows: MarginRow[] }>()
const sources: { key: MarginColumn; label: string }[] = [{ key: 'mock', label: '模擬' }, { key: 'test', label: '綠界測試' }, { key: 'real', label: '真實交易' }]
</script>
<template><div class="table-scroll"><table><thead><tr><th rowspan="2">{{ tr('名稱') }}</th><th v-for="s in sources" :key="s.key" colspan="4">{{ tr(s.label) }}</th></tr><tr><template v-for="s in sources" :key="s.key"><th>{{ tr('營收') }}</th><th>{{ tr('成本') }}</th><th>{{ tr('毛利') }}</th><th>{{ tr('毛利率／成本狀況') }}</th></template></tr></thead><tbody><tr v-for="r in rows" :key="r.id"><th scope="row">{{ r.name }}<br>{{ r.id }}</th><template v-for="s in sources" :key="s.key"><td>{{ tr(costText(r[`${s.key}RevenueTwd`])) }}</td><td>{{ tr(costText(r[`${s.key}CostTwd`])) }}</td><td>{{ tr(costText(r[`${s.key}MarginTwd`])) }}</td><td>{{ r[`${s.key}MarginRate`] == null ? tr('成本未知') : rateText(r[`${s.key}MarginRate`]) }}<br>{{ tr('缺成本 {value} 件', { value: toDisplayString(r[`${s.key}MissingCostQty`]) }) }}<span v-if="r[`${s.key}CostPending`]"> {{ tr('· 待尾款確認') }}</span><br>{{ tr('已知成本 {value}', { value: toDisplayString(tr(costText(r[`${s.key}KnownCostTwd`]))) }) }}</td></template></tr><tr v-if="!rows.length"><td colspan="13"><EmptyState compact icon="boxes">{{ tr('沒有資料。') }}</EmptyState></td></tr></tbody></table></div></template>
