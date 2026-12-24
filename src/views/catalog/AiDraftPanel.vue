<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'

import { onMounted, ref, watch } from 'vue'
import { aiStatus, createProductDraft, productDrafts, type Draft } from '@/api/ai'
import type { Page } from '@/api/catalog'
import { aiCapabilities, aiDisplayReason, aiTextValid, aiKeepsRequestId, aiUnknownMessage, type AiCapability, type AiDraftField } from '@/utils/ai'
import type { AiDraftCommand } from '@/utils/ai'
import { aiDraftCommands } from '@/stores/aiDraftCommands'
import { useUserInfoStore } from '@/stores/userInfo'
import { loyaltyTime } from '@/utils/loyalty'
import { useFinanceAction } from '@/views/ops/useFinanceAction'
const props = defineProps<{ productId?: string; canApply: boolean; disabled: boolean }>()
const emit = defineEmits<{ apply: [field: AiDraftField]; busy: [value: boolean] }>()
const productId = props.productId, user = useUserInfoStore()
const notes = ref(''), draft = ref<Draft>(), previous = ref<Page<Draft>>(), page = ref(1), capability = ref<AiCapability>(), checked = ref<number[]>([])
const { busy, ready, error, notice, pending, frozen, has, load, execute } = useFinanceAction(async () => {
  if (has('ai.status.read')) { try { capability.value = aiCapabilities(await aiStatus()).productDraft } catch { capability.value = undefined /* An unreadable status falls back to API gating, never to a stale "unavailable". */ } }
  if (props.productId && has('ai.product-drafts.read')) previous.value = await productDrafts(props.productId, page.value)
}, { confirmation: "已確認。請逐項核對後套用，最後使用商品表單儲存。", keepsRequestId: aiKeepsRequestId, unknownMessage: aiUnknownMessage })
function restore(command: AiDraftCommand) {
  notes.value = command.body.notes
  pending.value = {
    label: '產生 AI 草稿', requestId: command.body.requestId, actor: command.actor,
    run: async () => ({ current: await createProductDraft(command.body), replayed: false }),
    accepted: result => { draft.value = result as Draft },
  }
}
const retained = aiDraftCommands.get(productId)
if (retained) restore(retained)
watch(pending, (action, previousAction) => {
  if (!action && previousAction) aiDraftCommands.resolve(productId, previousAction.requestId)
}, { flush: 'sync' })
// Synchronous notification closes the gap before the parent can switch the keyed editor.
watch(busy, value => emit('busy', value), { immediate: true, flush: 'sync' })
watch(draft, () => { checked.value = [] })
onMounted(load)
function generate() {
  if (props.disabled || frozen.value || !ready.value || !has('ai.product-drafts.create') || !aiTextValid(notes.value, 1, 4000)) return
  restore(aiDraftCommands.retain(productId, crypto.randomUUID(), notes.value.trim(), user.info?.id))
  void execute()
}
function apply(field: AiDraftField) { if (props.canApply && !props.disabled && !frozen.value) emit('apply', field) }
async function turn(next: number) { if (frozen.value || props.disabled) return; page.value = next; await load() }
</script>
<template><section v-if="has('ai.product-drafts.create') || has('ai.product-drafts.read')" class="ai-drafts">
  <h3>{{ tr('AI 商品草稿') }}</h3><p>{{ tr('AI 草稿，請逐項確認。套用只會複製到編輯表單，仍須使用正常「儲存草稿」以目前商品版本儲存。') }}</p>
  <p v-if="error" role="alert">{{ error }}</p><p v-if="notice" role="status">{{ notice }}</p><p v-if="busy" role="status">{{ tr('處理中，請等待完成後再切換或新增商品。') }}</p>
  <button type="button" :disabled="disabled || frozen" @click="load">{{ tr("重新載入") }}</button>
  <template v-if="pending"><p>{{ tr('未確認操作：{value} · {requestId}', { value: toDisplayString(tr(pending.label)), requestId: toDisplayString(pending.requestId) }) }}</p>
    <p v-if="!busy" role="alert">{{ tr('此商品的 AI 草稿結果尚未確認，已保留原操作編號與完整內容。切換商品後再返回仍可重試；重整頁面會清除記憶體，請先核對歷史草稿。') }}</p>
    <button type="button" :disabled="disabled || busy" @click="execute">{{ tr('重試原操作（相同 requestId 與內容）') }}</button>
  </template>
  <p v-if="capability && !capability.available" role="status">{{ tr('AI 商品草稿尚未啟用：{reason}商品表單可照常編輯。', { reason: tr(aiDisplayReason(capability.reason)) }) }}</p>
  <p v-else-if="capability?.note" role="status">{{ tr(aiDisplayReason(capability.note)) }}</p>
  <form v-if="has('ai.product-drafts.create') && capability?.available !== false" @submit.prevent="generate"><fieldset :disabled="disabled || frozen || !ready"><label for="ai-product-facts">{{ tr('已確認事實（1–4000 字，請勿填個人資料）') }}</label><textarea id="ai-product-facts" v-model="notes" rows="4" /><button type="submit" class="btn btn-outline-primary" :disabled="!aiTextValid(notes, 1, 4000)">{{ tr('產生草稿') }}</button></fieldset></form>
  <template v-if="draft"><h4>{{ tr('AI 草稿，請逐項確認') }}</h4><p>{{ tr('{actorUsername}・{createdAt}・{model}', { actorUsername: toDisplayString(draft.actorUsername), createdAt: toDisplayString(loyaltyTime(draft.createdAt)), model: toDisplayString(draft.model) }) }}</p>
    <p v-if="!canApply">{{ tr('目前商品不可編輯或沒有儲存權限，僅可查看草稿。') }}</p>
    <dl><dt>{{ tr('名稱') }}</dt><dd>{{ draft.output.title }} <button type="button" :disabled="!canApply || disabled || frozen" @click="apply({ target: 'title', value: draft.output.title })">{{ tr('套用到表單（名稱）') }}</button></dd>
      <dt>{{ tr('副標題') }}</dt><dd>{{ draft.output.subtitle }} <button type="button" :disabled="!canApply || disabled || frozen" @click="apply({ target: 'description', value: draft.output.subtitle, append: true })">{{ tr('套用到表單（加入說明）') }}</button></dd>
      <dt>{{ tr('說明') }}</dt><dd>{{ draft.output.description }} <button type="button" :disabled="!canApply || disabled || frozen" @click="apply({ target: 'description', value: draft.output.description })">{{ tr('套用到表單（說明）') }}</button></dd>
      <template v-for="(s, i) in draft.output.specs" :key="i"><dt>{{ s.name }}</dt><dd>{{ s.value }} <button type="button" :disabled="!canApply || disabled || frozen" @click="apply({ target: 'specNote', value: s.name + '：' + s.value, append: true })">{{ tr('套用到表單（規格備註）') }}</button></dd></template>
      <dt>{{ tr('標籤') }}</dt><dd>{{ draft.output.tags.join('、') }} <button type="button" :disabled="!canApply || disabled || frozen" @click="apply({ target: 'specNote', value: '標籤：' + draft.output.tags.join('、'), append: true })">{{ tr('套用到表單（規格備註）') }}</button></dd>
    </dl>
    <h4>{{ tr('待確認事實') }}</h4><p v-if="!draft.output.missingFacts.length">{{ tr('未列出缺漏；仍請逐項確認。') }}</p><ul><li v-for="(fact, i) in draft.output.missingFacts" :key="i"><label><input v-model="checked" type="checkbox" :value="i"> {{ fact }}</label></li></ul>
  </template>
  <template v-if="productId && has('ai.product-drafts.read')"><h4>{{ tr('此商品歷史 AI 草稿') }}</h4><EmptyState v-if="previous && !previous.items.length" compact>{{ tr('尚無草稿。') }}</EmptyState>
    <ul><li v-for="d in previous?.items" :key="d.id"><button type="button" :disabled="disabled || frozen" @click="draft = d">{{ tr('{value}・{actorUsername}・{createdAt}', { value: toDisplayString(d.output.title || tr('未命名草稿')), actorUsername: toDisplayString(d.actorUsername), createdAt: toDisplayString(loyaltyTime(d.createdAt)) }) }}</button></li></ul>
    <div v-if="previous && previous.total > previous.pageSize"><button type="button" :disabled="disabled || frozen || page <= 1" @click="turn(page - 1)">{{ tr("上一頁") }}</button> {{ tr('第 {page} 頁', { page: toDisplayString(page) }) }} <button type="button" :disabled="disabled || frozen || page * previous.pageSize >= previous.total" @click="turn(page + 1)">{{ tr("下一頁") }}</button></div>
  </template>
  <p v-else-if="has('ai.product-drafts.read') && !productId">{{ tr('先儲存商品後，可查看與此商品關聯的歷史草稿。') }}</p>
</section></template>
<style scoped>
.ai-drafts { border-top: 1px solid #dce0e8; margin-top: 24px; padding-top: 16px; overflow-wrap: anywhere; } textarea { width: 100%; } dd { white-space: pre-wrap; margin-bottom: 16px; } fieldset { border: 0; padding: 0; } h4 { font-size: 17px; margin-top: 18px; } button { margin: 4px; } ul { padding-left: 20px; }
</style>
