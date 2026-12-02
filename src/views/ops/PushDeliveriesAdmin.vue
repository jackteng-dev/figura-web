<script setup lang="ts">
import { tr } from '@/i18n'

import { onMounted, ref } from 'vue'
import { pushDeliveries, type PushDelivery } from '@/api/notifyAdmin'
import { loyaltyTime } from '@/utils/loyalty'
import { useFinanceAction } from './useFinanceAction'
const rows = ref<PushDelivery[]>([]), page = ref(1)
const { busy, ready, error, has, load } = useFinanceAction(async () => {
  if (!has('push.deliveries.list')) throw new Error('沒有查看推播派送紀錄的權限。')
  rows.value = await pushDeliveries(page.value)
})
const labels: Record<string, string> = { PENDING: '待處理', SENT: '模擬送達', FAILED: '失敗／待重試', DEAD: '已停止重試', SKIPPED: '已略過' }
async function changePage(next: number) { if (busy.value) return; page.value = next; await load() }
onMounted(load)
</script>
<template><section class="phase9"><h1>推播派送紀錄</h1><p class="mock-badge">僅模擬派送，沒有向裝置實際送出推播</p>
  <p v-if="error" class="error" role="alert">{{ error }}</p><p v-if="busy" role="status">載入中…</p><button type="button" :disabled="busy" @click="load">{{ tr("重新載入") }}</button>
  <div v-if="ready" class="table-scroll"><table><caption>推播派送紀錄（模擬）</caption><thead><tr><th>派送編號</th><th>通知／裝置編號</th><th>狀態</th><th>嘗試次數</th><th>提供者</th><th>下次嘗試</th><th>送達時間</th><th>建立時間</th><th>錯誤</th></tr></thead><tbody><tr v-for="row in rows" :key="row.id"><td>{{ row.id }}</td><td>{{ row.outbox_id }}<br>{{ row.device_id }}</td><td>{{ labels[row.status] || row.status }}</td><td>{{ row.attempts }}</td><td>{{ row.provider || '—' }}</td><td>{{ loyaltyTime(row.next_attempt_at) }}</td><td>{{ loyaltyTime(row.sent_at) }}</td><td>{{ loyaltyTime(row.created_at) }}</td><td>{{ row.error || '—' }}</td></tr><tr v-if="!rows.length"><td colspan="9">目前沒有派送紀錄。</td></tr></tbody></table></div>
  <nav class="actions" aria-label="推播派送分頁"><button :disabled="busy || page <= 1" @click="changePage(page - 1)">{{ tr("上一頁") }}</button><span>第 {{ page }} 頁</span><button :disabled="busy || !ready || rows.length < 20 || page >= 10000" @click="changePage(page + 1)">{{ tr("下一頁") }}</button></nav>
</section></template>
<style scoped src="./finance.css"></style>
