<script setup lang="ts">
import '@/components/layout/compact-records.css'
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'
// 營運狀態（Commerce V2 Phase 7）：服務健康與待處理事項。錯誤只顯示代碼與類型，不含個資。
import { onMounted, ref } from 'vue'
import { opsStatus, type OpsStatus } from '@/api/ops'
const deliveryStates: Record<string, string> = {
  PENDING: '等待派送', RETRY: '等待重試', SENT: '模擬派送完成', DEAD: '重試已用盡'
}
const s = ref<OpsStatus>(), error = ref(''), loading = ref(false)
async function load() { loading.value = true; error.value = ''; try { s.value = await opsStatus() } catch (e: any) { error.value = e.response?.data?.message || e.message } finally { loading.value = false } }
onMounted(load)
</script>
<template>
 <section class="card"><div class="card-body">
  <h1>{{ tr('營運狀態') }}</h1>
  <p v-if="error" role="alert">{{ error }}</p>
  <button :disabled="loading" @click="load">{{ tr('重新檢查') }}</button>
  <template v-if="s">
   <ul class="grid">
    <li :class="s.database ? 'ok' : 'bad'">{{ tr('資料庫：{value}', { value: toDisplayString(s.database ? tr('正常') : tr('異常')) }) }}</li>
    <li :class="s.redis ? 'ok' : 'bad'">{{ tr('Redis：{value}', { value: toDisplayString(s.redis ? tr('正常') : tr('異常')) }) }}</li>
    <li>{{ tr('通知佇列：') }}<span v-for="(n, k) in s.notifications" :key="k">{{ tr(deliveryStates[k] || String(k)) }} {{ n }}　</span></li>
    <li :class="{ warn: s.warehouseOverdue > 0 }">{{ tr('倉庫暫存逾期：{warehouseOverdue}', { warehouseOverdue: toDisplayString(s.warehouseOverdue) }) }}</li>
    <li :class="{ warn: s.adjustmentsPending > 0 }">{{ tr('待審運費調整：{adjustmentsPending}', { adjustmentsPending: toDisplayString(s.adjustmentsPending) }) }}</li>
    <li :class="{ warn: s.ticketsWaiting > 0 }">{{ tr('待回覆客服單：{ticketsWaiting}', { ticketsWaiting: toDisplayString(s.ticketsWaiting) }) }}</li>
    <li>{{ tr('送審中頁面：{pagesInReview}', { pagesInReview: toDisplayString(s.pagesInReview) }) }}</li>
    <li :class="{ warn: s.serverErrors > 0 }">{{ tr('伺服器錯誤（本次啟動後）：{serverErrors}', { serverErrors: toDisplayString(s.serverErrors) }) }}</li>
   </ul>
   <h2>{{ tr('最近錯誤') }}</h2>
   <p v-if="!s.recentErrors.length">{{ tr('沒有。') }}</p>
   <table class="compact-records" v-else><thead><tr><th>{{ tr('錯誤代碼') }}</th><th>{{ tr('類型') }}</th><th>{{ tr('路徑') }}</th><th>{{ tr('時間') }}</th></tr></thead><tbody>
    <tr v-for="e in s.recentErrors" :key="String(e.errorId)"><td :data-label="tr('錯誤代碼')">{{ e.errorId }}</td><td :data-label="tr('類型')">{{ e.type }}</td><td :data-label="tr('路徑')">{{ e.path }}</td><td :data-label="tr('時間')">{{ e.at }}</td></tr>
   </tbody></table>
   <p><small>{{ tr('檢查時間 {checkedAt}。長期監控請以伺服器日誌依錯誤代碼查詢。', { checkedAt: toDisplayString(s.checkedAt) }) }}</small></p>
  </template>
 </div></section>
</template>
<style scoped>
.grid { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr)); gap: 8px; margin: 12px 0; }
.grid li { border: 1px solid #e3e5ec; border-radius: 8px; padding: 10px; }
.ok { border-color: #86efac !important; } .bad { border-color: #fca5a5 !important; background: #fef2f2; } .warn { background: #fffbeb; }
table { width: 100%; table-layout: fixed; } td, th { padding: 6px 8px; }
</style>
