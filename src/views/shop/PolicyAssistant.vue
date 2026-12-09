<script setup lang="ts">
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { askPolicy, type SupportResult } from '@/api/ai'
import { AI_DISCLAIMER, aiTextValid, policyCitationLink } from '@/utils/ai'
const route = useRoute(), question = ref(''), busy = ref(false), result = ref<SupportResult>(), message = ref('')
const valid = computed(() => aiTextValid(question.value, 2, 500))
let controller: AbortController | undefined
function clear() { controller?.abort(); question.value = ''; result.value = undefined; message.value = ''; busy.value = false }
watch(() => route.fullPath, clear)
onBeforeUnmount(clear)
async function ask() {
  if (busy.value || !valid.value) return
  controller?.abort(); controller = new AbortController(); const signal = controller.signal
  busy.value = true; result.value = undefined; message.value = ''
  try { const response = await askPolicy(question.value.trim(), signal); if (!signal.aborted) result.value = response }
  catch (e: any) {
    if (signal.aborted) return
    if (e.status === 429) message.value = tr('詢問次數較多，請稍後再試。')
    else result.value = { answered: false, citations: [], disclaimer: '' }
  } finally { if (!signal.aborted) busy.value = false }
}
</script>
<template><aside class="policy-assistant" :aria-label="tr('政策小幫手')">
  <h2>{{ tr('政策小幫手') }}</h2><p>{{ tr('只整理已發布政策，無對話記憶。訂單問題請使用客服中心。') }}</p>
  <form @submit.prevent="ask"><label for="policy-ai-question">{{ tr('政策問題（2–500 字）') }}</label><textarea id="policy-ai-question" v-model="question" rows="2" :disabled="busy" /><button class="shop-button" :disabled="busy || !valid">{{ busy ? tr('查詢中…') : tr('詢問') }}</button></form>
  <p v-if="message" role="status">{{ message }}</p>
  <div v-if="result" role="status">
    <template v-if="result.answered"><p class="answer">{{ result.answer }}</p><ul><li v-for="(c, i) in result.citations" :key="i"><router-link :to="policyCitationLink(c.slug)">{{ c.title }}</router-link>{{ tr('（第 {revision} 版）', { revision: toDisplayString(c.revision) }) }}<blockquote>{{ c.excerpt }}</blockquote></li></ul></template>
    <p v-else>{{ tr('找不到相關政策內容。') }}<router-link to="/shop/pages">{{ tr('政策與說明') }}</router-link>{{ tr('・') }}<router-link to="/shop/support">{{ tr('客服中心') }}</router-link></p>
    <small>{{ result.disclaimer || tr(AI_DISCLAIMER) }}</small>
  </div>
</aside></template>
<style scoped>
.policy-assistant { margin: 20px 0; padding: 16px; border: 1px solid #e3e5ec; border-radius: 12px; background: #fff; }
h2 { font-size: 18px; } form { display: grid; gap: 8px; } .answer, blockquote { white-space: pre-wrap; overflow-wrap: anywhere; } blockquote { font-size: 14px; margin: 8px 0; } small { color: #4b5060; }
</style>
