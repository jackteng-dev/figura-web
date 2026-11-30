<script setup lang="ts">
import type { Warehouse, Location, Position } from '@/api/stock'
import { uuidPattern, stockLabel } from '@/utils/stock'
const props = defineProps<{ modelValue: Position; warehouses: Warehouse[]; locations?: Location[]; label: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: Position] }>()
function warehouse(event: Event) { emit('update:modelValue', { warehouseId: (event.target as HTMLInputElement).value, locationId: null }) }
function location(event: Event) { emit('update:modelValue', { ...props.modelValue, locationId: (event.target as HTMLInputElement).value || null }) }
</script>
<template><label>{{ label }}倉庫<select v-if="warehouses.length" :value="modelValue.warehouseId" required @change="warehouse"><option value="" disabled>選擇倉庫</option><option v-for="w in warehouses.filter(w => w.enabled)" :key="w.id" :value="w.id">{{ w.code }} · {{ w.name }}（{{ stockLabel(w.type) }}）</option></select><input v-else :value="modelValue.warehouseId" :pattern="uuidPattern" required placeholder="倉庫 UUID" @input="warehouse"></label><label>{{ label }}儲位（留空為無儲位）<select v-if="locations" :value="modelValue.locationId || ''" @change="location"><option value="">無儲位</option><option v-for="l in locations.filter(l => l.enabled && l.warehouseId === modelValue.warehouseId)" :key="l.id" :value="l.id">{{ l.code }}</option></select><input v-else :value="modelValue.locationId || ''" :pattern="uuidPattern" placeholder="儲位 UUID（選填）" @input="location"></label></template>
