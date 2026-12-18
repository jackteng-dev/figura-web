<script setup lang="ts">
import { tr } from '@/i18n'
import { maintenance } from '@/utils/maintenance'
</script>

<template>
  <div v-if="maintenance.active" class="fg-maintenance" role="status" aria-live="polite">
    <strong>{{ tr('系統維護中，請稍後') }}</strong>
    <span>{{ tr('目前暫停資料異動，瀏覽不受影響；請稍後再送出。') }}</span>
  </div>
</template>

<style scoped>
.fg-maintenance { position: sticky; top: 0; z-index: 2000; display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: center; justify-content: center;
  padding: 10px 16px; background: #fff4e5; color: #7a4100; border-bottom: 1px solid #f0c48a; font-size: 14px; text-align: center; }
</style>
