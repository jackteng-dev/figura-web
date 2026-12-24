<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import { computed, ref, watch } from 'vue'
import { tr } from '@/i18n'
import { costText, rateText, stockLabel } from '@/utils/stock'
import { loyaltyTime } from '@/utils/loyalty'
export interface Column { key: string; label: string; kind?: 'cost' | 'rate' | 'time' | 'boolean' | 'status' }
const props = defineProps<{ rows: object[]; columns: Column[]; skuNames?: Map<string, string> }>()
const page = ref(0)
const size = 10
const visibleRows = computed(() => props.rows.slice(page.value * size, (page.value + 1) * size))
watch(() => props.rows, () => { page.value = 0 })
function skuName(row: object) {
 return props.skuNames?.get(String((row as { skuId?: string }).skuId))
}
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
<template>
 <EmptyState v-if="!rows.length" role="status" compact icon="boxes">{{ tr('沒有資料。') }}</EmptyState>
 <template v-else>
  <nav v-if="rows.length > size" class="actions" :aria-label="tr('表格分頁')">
   <button type="button" :disabled="page === 0" @click="page--">{{ tr('上一頁') }}</button>
   <span aria-live="polite">{{ page + 1 }} / {{ Math.ceil(rows.length / size) }}</span>
   <button type="button" :disabled="(page + 1) * size >= rows.length" @click="page++">{{ tr('下一頁') }}</button>
  </nav>
  <div class="table-scroll"><table class="compact-records">
   <thead><tr><th v-for="col in columns" :key="col.key" scope="col">{{ tr(col.label) }}</th></tr></thead>
   <tbody><tr v-for="(row, index) in visibleRows" :key="index">
    <td v-for="col in columns" :key="col.key" :data-label="tr(col.label)">
     <span><strong v-if="col.key === 'skuId' && skuName(row)">{{ skuName(row) }}<br></strong>{{ cell(row, col) }}</span>
    </td>
   </tr></tbody>
  </table></div>
 </template>
</template>
