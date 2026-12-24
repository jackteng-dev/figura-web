<script setup lang="ts">
import { tr } from '@/i18n'
import { computed, onMounted, ref } from 'vue'
import { aiStatus, askOps, type AiStatus, type OpsResult } from '@/api/ai'
import { AI_FEATURES, AI_OPS_NOTE, aiCapabilities, aiDisplayReason, aiTextValid, aiKeepsRequestId, aiUnknownMessage } from '@/utils/ai'
import { useFinanceAction } from './useFinanceAction'
import StockActionStatus from './StockActionStatus.vue'
import './finance.css'
const status = ref<AiStatus>(), tab = ref<'status' | 'ops'>('status'), question = ref(''), answer = ref<OpsResult>()
const capabilities = computed(() => status.value ? aiCapabilities(status.value) : undefined)
const flags = [
  ['enabled', '語意搜尋、商品草稿與營運問答'],
  ['supportEnabled', '政策小幫手（另需 AI 主開關）'],
  ['imageSearchEnabled', '以圖搜圖（不需模型）'],
  ['indexWorkerEnabled', '商品與政策索引更新']
] as const
const { busy, ready, error, notice, pending, frozen, has, load, begin, execute } = useFinanceAction(async () => {
  if (has('ai.status.read')) status.value = await aiStatus()
}, { confirmation: "已確認。", keepsRequestId: aiKeepsRequestId, unknownMessage: aiUnknownMessage })
onMounted(() => { if (!has('ai.status.read')) tab.value = 'ops'; void load() })
function ask() {
  if (!has('ai.ops.ask') || !aiTextValid(question.value, 2, 500)) return
  const body = question.value.trim(); answer.value = undefined
  begin(tr('營運問答'), async requestId => {
    try { return { current: await askOps({ requestId, question: body }), replayed: false } }
    catch (e: any) {
      if (e.response?.status === 403) throw Object.assign(new Error(tr('沒有該報表的權限，請使用已授權報表。')), { status: 403 })
      throw e
    }
  }, result => { answer.value = result as OpsResult })
}
</script>
<template><section class="phase9"><h1>{{ tr('AI 助手') }}</h1>
  <nav class="ai-tabs" :aria-label="tr('AI 功能')"><button v-if="has('ai.status.read')" :disabled="frozen" :aria-pressed="tab === 'status'" @click="tab = 'status'">{{ tr('狀態') }}</button><button v-if="has('ai.ops.ask')" :disabled="frozen" :aria-pressed="tab === 'ops'" @click="tab = 'ops'">{{ tr('營運問答') }}</button></nav>
  <StockActionStatus :busy="busy" :frozen="frozen" :error="error" :notice="notice" :pending="pending" @reload="load" @retry="execute" />
  <template v-if="tab === 'status' && has('ai.status.read')">
    <template v-if="status">
      <p>{{ tr('本頁顯示目前設定。若模型連續三次未回應，系統會暫停呼叫一分鐘。') }}</p>
      <table v-if="capabilities" class="ai-capabilities"><caption>{{ tr('功能可用狀態') }}</caption><thead><tr><th>{{ tr('功能') }}</th><th>{{ tr('狀態') }}</th><th>{{ tr('說明') }}</th></tr></thead><tbody><tr v-for="[key, label] in AI_FEATURES" :key="key" :data-feature="key"><td>{{ tr(label) }}</td><td>{{ capabilities[key].available ? tr('可用') : tr('尚未啟用') }}</td><td>{{ capabilities[key].available ? tr(aiDisplayReason(capabilities[key].note) || '已開放使用。') : tr(aiDisplayReason(capabilities[key].reason)) }}</td></tr></tbody></table>
      <details><summary>{{ tr('本機模型與索引詳情') }}</summary>
      <table><thead><tr><th>{{ tr('用途') }}</th><th>{{ tr('目前') }}</th></tr></thead><tbody><tr v-for="f in flags" :key="f[0]"><td>{{ tr(f[1]) }}</td><td>{{ status[f[0]] ? tr('開啟') : tr('關閉') }}</td></tr></tbody></table>
      <dl><dt>{{ tr('Embedding 模型') }}</dt><dd>{{ status.embedModel || tr('未設定') }}</dd><dt>{{ tr('Chat 模型') }}</dt><dd>{{ status.chatModel || tr('未設定') }}</dd><dt>Loopback</dt><dd>{{ status.loopback ? tr('是（API 主機自身）') : tr('否') }}</dd><dt>{{ tr('斷路器') }}</dt><dd>{{ status.circuitOpen ? tr('開路（暫停呼叫模型）') : tr('閉路') }}</dd></dl>
      <table><thead><tr><th>{{ tr('目前公開索引覆蓋') }}</th><th>{{ tr('數量') }}</th></tr></thead><tbody><tr><td>{{ tr('目前模型的商品向量') }}</td><td>{{ status.coverage.productEmbeddings }}</td></tr><tr><td>{{ tr('目前已發布政策版本片段') }}</td><td>{{ status.coverage.policyChunks }}</td></tr><tr><td>{{ tr('目前商品主圖簽章') }}</td><td>{{ status.coverage.imageSignatures }}</td></tr></tbody></table>
      </details>
    </template>
  </template>
  <template v-if="tab === 'ops' && has('ai.ops.ask')">
    <p>{{ tr('只查詢已授權的白名單報表。AI 未啟用或無法使用時，請從側欄進入既有報表。') }}</p>
    <p v-if="capabilities && !capabilities.opsAsk.available" role="status">{{ tr('營運問答尚未啟用：{reason}', { reason: tr(aiDisplayReason(capabilities.opsAsk.reason)) }) }}</p>
    <template v-else><p v-if="capabilities?.opsAsk.note" role="status">{{ tr(aiDisplayReason(capabilities.opsAsk.note)) }}</p><form @submit.prevent="ask"><fieldset :disabled="frozen || !ready"><label for="ops-ai-question">{{ tr('營運問題（2–500 字）') }}</label><textarea id="ops-ai-question" v-model="question" rows="3" /><button :disabled="!aiTextValid(question, 2, 500)">{{ tr('詢問') }}</button></fieldset></form></template>
    <div v-if="answer" class="result" role="status"><p v-if="answer.tool === null">{{ tr('無法對應到可用報表') }}</p><template v-else><p><strong>{{ tr(AI_OPS_NOTE) }}</strong></p><p class="plain">{{ answer.summary }}</p><h2>{{ tr('工具') }}</h2><p>{{ answer.tool }}</p><h3>{{ tr('參數') }}</h3><pre>{{ JSON.stringify(answer.params, null, 2) }}</pre><h3>{{ tr('data（原始報表資料）') }}</h3><pre>{{ JSON.stringify(answer.data, null, 2) }}</pre></template></div>
  </template>
</section></template>
<style scoped>
.ai-tabs { display: flex; gap: 12px; margin: 16px 0; } pre, .plain, dd { white-space: pre-wrap; overflow-wrap: anywhere; } pre { max-height: 600px; overflow: auto; padding: 12px; background: #f4f5f8; } dl { margin: 20px 0; } textarea { width: 100%; } table { width: 100%; }
caption { caption-side:top; font-weight:700; color:#1b2844; }
summary { cursor:pointer; padding:14px 0; font-weight:700; }
@media(max-width:760px) {
  .phase9 table :is(td, th) { min-width:0; padding:10px 5px; overflow-wrap:anywhere; }
  .ai-capabilities td:nth-child(2) { white-space:nowrap; }
}
</style>
