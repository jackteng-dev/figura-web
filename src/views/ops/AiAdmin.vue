<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { aiStatus, askOps, type AiStatus, type OpsResult } from '@/api/ai'
import { AI_OPS_NOTE, aiTextValid, aiKeepsRequestId, aiUnknownMessage } from '@/utils/ai'
import { useFinanceAction } from './useFinanceAction'
import StockActionStatus from './StockActionStatus.vue'
import './finance.css'
const status = ref<AiStatus>(), tab = ref<'status' | 'ops'>('status'), question = ref(''), answer = ref<OpsResult>()
const flags = [ ['enabled', 'shop.ai.enabled', '語意搜尋、商品草稿與營運問答'], ['supportEnabled', 'shop.ai.support-enabled', '政策小幫手（另需 AI 主開關）'], ['imageSearchEnabled', 'shop.ai.image-search-enabled', '以圖搜圖（不需模型）'], ['indexWorkerEnabled', 'shop.ai.index-worker-enabled', '商品向量、政策片段及圖片簽章排程'] ] as const
const { busy, ready, error, notice, pending, frozen, has, load, begin, execute } = useFinanceAction(async () => {
  if (has('ai.status.read')) status.value = await aiStatus()
}, { confirmation: '已確認。', keepsRequestId: aiKeepsRequestId, unknownMessage: aiUnknownMessage })
onMounted(() => { if (!has('ai.status.read')) tab.value = 'ops'; void load() })
function ask() {
  if (!has('ai.ops.ask') || !aiTextValid(question.value, 2, 500)) return
  const body = question.value.trim(); answer.value = undefined
  begin('營運問答', async requestId => {
    try { return { current: await askOps({ requestId, question: body }), replayed: false } }
    catch (e: any) {
      if (e.response?.status === 403) throw Object.assign(new Error('沒有該報表的權限，請使用已授權報表。'), { status: 403 })
      throw e
    }
  }, result => { answer.value = result as OpsResult })
}
</script>
<template><section class="phase9"><h1>本機 AI</h1>
  <nav class="ai-tabs" aria-label="AI 功能"><button v-if="has('ai.status.read')" :disabled="frozen" :aria-pressed="tab === 'status'" @click="tab = 'status'">狀態</button><button v-if="has('ai.ops.ask')" :disabled="frozen" :aria-pressed="tab === 'ops'" @click="tab = 'ops'">營運問答</button></nav>
  <StockActionStatus :busy="busy" :frozen="frozen" :error="error" :notice="notice" :pending="pending" @reload="load" @retry="execute" />
  <template v-if="tab === 'status' && has('ai.status.read')">
    <p>所有功能開關預設關閉，模型名稱預設空白；這裡只讀取狀態，不會啟用服務或探測模型。</p>
    <p>部署方式依 API 文件 <a href="https://github.com/jackteng-dev/figura-api/blob/feat/v3-ai/docs/commerce-v3/COMMERCE_V3_AI_DEPLOYMENT.md" target="_blank" rel="noopener noreferrer">COMMERCE_V3_AI_DEPLOYMENT.md</a>：只用本機或自架模型，不需雲端帳號或 API key。模型與私有設定留在 Git 以外；V42 須先由作者受控切換與驗收。</p>
    <template v-if="status"><table><thead><tr><th>開關（預設 off）</th><th>用途</th><th>目前</th></tr></thead><tbody><tr v-for="f in flags" :key="f[0]"><td>{{ f[1] }}</td><td>{{ f[2] }}</td><td>{{ status[f[0]] ? '開啟' : '關閉' }}</td></tr></tbody></table>
      <dl><dt>Embedding 模型</dt><dd>{{ status.embedModel || '未設定' }}</dd><dt>Chat 模型</dt><dd>{{ status.chatModel || '未設定' }}</dd><dt>Loopback</dt><dd>{{ status.loopback ? '是（API 主機自身）' : '否' }}</dd><dt>斷路器</dt><dd>{{ status.circuitOpen ? '開路（暫停呼叫模型）' : '閉路' }}</dd></dl>
      <p>連續 3 次失敗會開路 60 秒；開關已開啟不代表模型品質或實際功能已驗收。</p>
      <table><thead><tr><th>目前公開索引覆蓋</th><th>數量</th></tr></thead><tbody><tr><td>目前模型的商品向量</td><td>{{ status.coverage.productEmbeddings }}</td></tr><tr><td>目前已發布政策版本片段</td><td>{{ status.coverage.policyChunks }}</td></tr><tr><td>目前商品主圖簽章</td><td>{{ status.coverage.imageSignatures }}</td></tr></tbody></table>
    </template>
  </template>
  <template v-if="tab === 'ops' && has('ai.ops.ask')">
    <p>只查詢已授權的白名單報表。AI 未啟用或無法使用時，請從側欄進入既有報表。</p>
    <p v-if="status && !status.enabled">AI 功能目前關閉。</p>
    <form v-else @submit.prevent="ask"><fieldset :disabled="frozen || !ready"><label for="ops-ai-question">營運問題（2–500 字）</label><textarea id="ops-ai-question" v-model="question" rows="3" /><button :disabled="!aiTextValid(question, 2, 500)">詢問</button></fieldset></form>
    <div v-if="answer" class="result" role="status"><p v-if="answer.tool === null">無法對應到可用報表</p><template v-else><p><strong>{{ AI_OPS_NOTE }}</strong></p><p class="plain">{{ answer.summary }}</p><h2>工具</h2><p>{{ answer.tool }}</p><h3>參數</h3><pre>{{ JSON.stringify(answer.params, null, 2) }}</pre><h3>data（原始報表資料）</h3><pre>{{ JSON.stringify(answer.data, null, 2) }}</pre></template></div>
  </template>
</section></template>
<style scoped>
.ai-tabs { display: flex; gap: 12px; margin: 16px 0; } pre, .plain, dd { white-space: pre-wrap; overflow-wrap: anywhere; } pre { max-height: 600px; overflow: auto; padding: 12px; background: #f4f5f8; } dl { margin: 20px 0; } textarea { width: 100%; } table { width: 100%; }
</style>
