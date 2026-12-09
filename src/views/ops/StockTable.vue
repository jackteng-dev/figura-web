<script setup lang="ts">
import { tr } from '@/i18n'
import { costText, rateText, stockLabel } from '@/utils/stock'
import { loyaltyTime } from '@/utils/loyalty'
export interface Column { key: string; label: string; kind?: 'cost' | 'rate' | 'time' | 'boolean' | 'status' }
defineProps<{ rows: object[]; columns: Column[] }>()
function cell(row: object, col: Column) {
 const value = (row as Record<string, unknown>)[col.key]
 if (col.kind === 'cost') return costText(value as number | null)
 if (col.kind === 'rate') return rateText(value as number | null)
 if (col.kind === 'time') return loyaltyTime(value as string | null)
 if (col.kind === 'boolean') return value ? tr('是') : tr('否')
 if (value == null) return '—'
 return col.kind === 'status' ? tr(stockLabel(String(value))) : String(value)
}
</script>
<template><div class="table-scroll"><table><thead><tr><th v-for="col in columns" :key="col.key" scope="col">{{ tr(col.label) }}</th></tr></thead><tbody><tr v-for="(row, index) in rows" :key="index"><td v-for="col in columns" :key="col.key">{{ cell(row, col) }}</td></tr><tr v-if="!rows.length"><td :colspan="columns.length">{{ tr('沒有資料。') }}</td></tr></tbody></table></div></template>
