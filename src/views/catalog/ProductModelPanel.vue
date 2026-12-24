<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'

import { computed, onMounted, ref, watch } from 'vue'
import { productModels, runModelCommand, type ProductModel } from '@/api/models'
import { buildModelMeta, buildModelPatch, MODEL_SOURCES, modelFileError, modelKeepsRequestId, modelLicenseLink, modelMb, modelMetaError, type ModelPatchFields, type RetainedModelCommand } from '@/utils/models'
import { modelCommands } from '@/stores/modelCommands'
import { useUserInfoStore } from '@/stores/userInfo'
import { loyaltyFailure, loyaltyTime } from '@/utils/loyalty'
import { useFinanceAction } from '@/views/ops/useFinanceAction'

const props = defineProps<{ productId: string; disabled: boolean }>()
const emit = defineEmits<{ busy: [value: boolean] }>()
const productId = props.productId, user = useUserInfoStore()
const models = ref<ProductModel[]>([]), editId = ref<string>(), file = ref<File>(), inputKey = ref(0)
const empty = (): ModelPatchFields => ({ sourceType: 'SELF_MADE', licenseName: '', licenseUrl: '', attribution: '', aiGenerated: false, note: '', realScale: false, arEnabled: false, rightsConfirmed: false })
const fields = ref<ModelPatchFields>(empty())
const editing = computed(() => models.value.find(m => m.id === editId.value))
function resetForm() { editId.value = undefined; file.value = undefined; fields.value = empty(); inputKey.value++ }
async function read() {
  models.value = await productModels(productId)
  if (!pending.value) resetForm()
}
const { busy, ready, error, notice, pending, frozen, has, load, execute } = useFinanceAction(read, {
  confirmation: "已確認。", keepsRequestId: modelKeepsRequestId,
  unknownMessage: (_status, cause) => loyaltyFailure(cause) + tr(' 操作結果未確認，已保留原 requestId、檔案與內容；請重試原操作。重整後先核對模型版本。'),
})
const canPatch = computed(() => has('models.write') && has('models.write.patch'))
const formVisible = computed(() => {
  const command = pending.value && modelCommands.get(productId)
  return (!command || command.kind === 'upload' || command.kind === 'patch') && (editId.value ? canPatch.value : has('models.write'))
})
const labels = { OFFICIAL: '廠商提供', LICENSED: '取得授權', SELF_MADE: '店家自製', AI_GENERATED: 'AI 生成' }
function restore(command: RetainedModelCommand) {
  fields.value = { ...empty(), ...command.body }
  if (command.kind === 'upload') file.value = command.file
  else editId.value = command.modelId
  pending.value = { label: command.label, actor: command.actor, requestId: command.body.requestId, run: () => runModelCommand(command) }
}
const retained = modelCommands.get(productId)
if (retained) restore(retained)
watch(pending, (action, previous) => { if (!action && previous) modelCommands.resolve(productId, previous.requestId) }, { flush: 'sync' })
watch(busy, value => emit('busy', value), { immediate: true, flush: 'sync' })
watch(() => fields.value.realScale, value => { if (!value) fields.value.arEnabled = false }, { flush: 'sync' })
watch(() => fields.value.sourceType, value => { if (value === 'AI_GENERATED') fields.value.aiGenerated = true }, { flush: 'sync' })
onMounted(async () => {
  if (!pending.value) { await load(); return }
  // Retained commands remain retryable even when this read fails.
  busy.value = true
  try { await read() } catch (e) { error.value = loyaltyFailure(e) } finally { busy.value = false }
})
function select(model: ProductModel) {
  if (props.disabled || frozen.value || model.status !== 'DRAFT' || !canPatch.value) return
  editId.value = model.id; file.value = undefined
  fields.value = { ...buildModelMeta(model), realScale: model.realScale, arEnabled: model.arEnabled, rightsConfirmed: model.rightsConfirmedBy !== null }
  error.value = ''; notice.value = ''
}
async function chooseFile(event: Event) {
  if (props.disabled || frozen.value) return
  const picked = (event.target as HTMLInputElement).files?.[0]
  file.value = undefined; error.value = modelFileError(picked)
  if (error.value || !picked) return
  busy.value = true
  try {
    error.value = modelFileError(picked, new Uint8Array(await picked.slice(0, 4).arrayBuffer()))
    if (!error.value) file.value = picked
  } catch { error.value = tr('無法讀取模型檔案。') } finally { busy.value = false }
}
function retain(command: RetainedModelCommand) { restore(modelCommands.retain(command)); void execute() }
function submit() {
  if (props.disabled || frozen.value || !ready.value) return
  error.value = modelMetaError(fields.value)
  if (error.value) return
  const requestId = crypto.randomUUID(), actor = user.info?.id
  if (editId.value) {
    if (!canPatch.value || !editing.value || editing.value.status !== 'DRAFT' || (fields.value.rightsConfirmed && !has('models.activate'))) return
    retain({ kind: 'patch', productId, modelId: editId.value, actor, label: '修改模型草稿', body: buildModelPatch(fields.value, requestId, editing.value.version) })
  } else {
    if (!has('models.write')) return
    error.value = modelFileError(file.value)
    if (error.value || !file.value) return
    retain({ kind: 'upload', productId, actor, label: '上傳模型', file: file.value, body: { ...buildModelMeta(fields.value), requestId } })
  }
}
function command(kind: 'activate' | 'retire' | 'delete', model: ProductModel) {
  if (props.disabled || frozen.value || !ready.value) return
  const allowed = kind === 'activate' ? has('models.activate') && ['DRAFT', 'RETIRED'].includes(model.status)
    : kind === 'retire' ? has('models.activate') && has('models.activate.retire') && ['ACTIVE', 'DRAFT'].includes(model.status)
    : has('models.write') && has('models.write.delete') && ['DRAFT', 'RETIRED'].includes(model.status)
  if (!allowed) return
  const label = { activate: '啟用模型', retire: '退役模型', delete: '刪除模型' }[kind]
  const detail = kind === 'activate' ? tr('將取代目前啟用模型；商品已上架且公開功能開啟時，顧客可下載此模型。') : kind === 'delete' ? tr('檔案將延後清理，版本墓碑與稽核仍保留。') : tr('退役後不再提供新的公開下載；既有快取最長仍可保留一天。')
  if (!window.confirm(tr('確認{label}（版本 {versionNo}）？{detail}', { label: String((label) ?? ''), versionNo: String((model.versionNo) ?? ''), detail: String((detail) ?? '') }))) return
  retain({ kind, productId, modelId: model.id, actor: user.info?.id, label, body: { requestId: crypto.randomUUID(), expectedVersion: model.version } })
}
function retry() { if (!props.disabled) void execute() }
function cancelEdit() { if (!props.disabled && !frozen.value) resetForm() }
</script>

<template>
  <section v-if="has('models.read')" class="product-models">
    <h3>{{ tr('3D 模型') }}</h3>
    <p>{{ tr('每次可上傳一個 .glb 檔案（上限 15 MB）建立草稿。商品頁已暫停 3D 與 AR 展示，已啟用的模型仍可能公開下載。') }}</p>
    <p v-if="error" class="alert alert-danger" role="alert">{{ error }}</p>
    <p v-if="notice" class="alert alert-success" role="status">{{ notice }}</p>
    <p v-if="busy" role="status">{{ tr('處理中，請等待完成後再切換或新增商品。') }}</p>
    <button type="button" class="btn btn-outline-primary" :disabled="disabled || frozen" @click="load">{{ tr('重新載入模型') }}</button>
    <div v-if="pending" class="alert alert-warning">
      <p>{{ tr('未確認操作：{value} · {requestId}', { value: toDisplayString(tr(pending.label)), requestId: toDisplayString(pending.requestId) }) }}</p>
      <p>{{ tr('已保留原內容{value}。切換商品再返回仍可重試；重整會清除記憶體，請先核對版本列表。', { value: toDisplayString(file ? tr('與檔案「{name}」', { name: file.name }) : '') }) }}</p>
      <button type="button" class="btn btn-warning" :disabled="disabled || busy" @click="retry">{{ tr('重試原操作（相同 requestId 與內容）') }}</button>
    </div>
    <EmptyState v-if="ready && !models.length" compact>{{ tr('尚無模型版本。') }}</EmptyState>
    <article v-for="model in models" :key="model.id" class="model-version">
      <h4>{{ tr('版本 {versionNo} · {status}', { versionNo: toDisplayString(model.versionNo), status: toDisplayString(model.status) }) }}</h4>
      <p>{{ tr('{sizeBytes} · 三角形 {triangleCount} · 頂點 {vertexCount} · 圖片 {imageCount}', { sizeBytes: toDisplayString(modelMb(model.sizeBytes)), triangleCount: toDisplayString(model.triangleCount), vertexCount: toDisplayString(model.vertexCount), imageCount: toDisplayString(model.imageCount) }) }}</p>
      <p>{{ tr('來源：{value} · AI：{value2} · 已核對公尺比例：{value3} · AR：{value4}', { value: toDisplayString(tr(labels[model.sourceType])), value2: toDisplayString(model.aiGenerated ? tr('是') : tr('否')), value3: toDisplayString(model.realScale ? tr('是') : tr('否')), value4: toDisplayString(model.arEnabled ? tr('開啟') : tr('關閉')) }) }}</p>
      <p>{{ tr('授權：{value}', { value: toDisplayString(model.licenseName || '—') }) }} <a v-if="modelLicenseLink(model.licenseUrl)" :href="modelLicenseLink(model.licenseUrl)!" target="_blank" rel="noopener noreferrer nofollow">{{ tr('授權說明') }}</a><span v-else>{{ model.licenseUrl }}</span></p>
      <p v-if="model.attribution">{{ tr('署名：{attribution}', { attribution: toDisplayString(model.attribution) }) }}</p>
      <p>{{ tr('公開權利確認者：{value} · {rightsConfirmedAt}', { value: toDisplayString(model.rightsConfirmedBy ?? tr('未確認')), rightsConfirmedAt: toDisplayString(loyaltyTime(model.rightsConfirmedAt)) }) }}</p>
      <p>{{ tr('建立者：{createdBy} · {createdAt} · 資料版本 {version}', { createdBy: toDisplayString(model.createdBy), createdAt: toDisplayString(loyaltyTime(model.createdAt)), version: toDisplayString(model.version) }) }}</p>
      <p class="note">{{ tr('備註：{value}', { value: toDisplayString(model.note || '—') }) }}</p>
      <div class="model-actions">
        <button v-if="canPatch && model.status === 'DRAFT'" type="button" class="btn btn-outline-primary" :disabled="disabled || frozen || !ready" @click="select(model)">{{ tr('編輯模型草稿') }}</button>
        <button v-if="has('models.activate') && ['DRAFT', 'RETIRED'].includes(model.status)" type="button" class="btn btn-success" :disabled="disabled || frozen || !ready || model.rightsConfirmedBy === null" @click="command('activate', model)">{{ tr('啟用') }}</button>
        <button v-if="has('models.activate') && has('models.activate.retire') && ['ACTIVE', 'DRAFT'].includes(model.status)" type="button" class="btn btn-outline-secondary" :disabled="disabled || frozen || !ready" @click="command('retire', model)">{{ tr('退役') }}</button>
        <button v-if="has('models.write') && has('models.write.delete') && ['DRAFT', 'RETIRED'].includes(model.status)" type="button" class="btn btn-outline-danger" :disabled="disabled || frozen || !ready" @click="command('delete', model)">{{ tr("刪除") }}</button>
      </div>
    </article>
    <form v-if="formVisible" @submit.prevent="submit">
      <h4>{{ editId ? tr('編輯模型草稿（版本 {version}）', { version: editing?.versionNo ?? '—' }) : tr('上傳新模型版本') }}</h4>
      <fieldset :disabled="disabled || frozen || !ready">
        <label v-if="!editId">{{ tr('GLB 檔案') }}<input :key="inputKey" type="file" accept=".glb" @change="chooseFile"></label>
        <p v-if="file">{{ tr('已選：{name} · {size}', { name: toDisplayString(file.name), size: toDisplayString(modelMb(file.size)) }) }}</p>
        <label>{{ tr('來源') }}<select v-model="fields.sourceType"><option v-for="source in MODEL_SOURCES" :key="source" :value="source">{{ tr(labels[source]) }}</option></select></label>
        <label>{{ tr('授權名稱（自製以外必填）') }}<input v-model="fields.licenseName" maxlength="200" :required="fields.sourceType !== 'SELF_MADE'"></label>
        <label>{{ tr('授權網址（HTTP／HTTPS，選填）') }}<input v-model="fields.licenseUrl" type="url" maxlength="1000"></label>
        <label>{{ tr('作者署名（廠商提供／取得授權必填）') }}<textarea v-model="fields.attribution" maxlength="1000" :required="['OFFICIAL', 'LICENSED'].includes(fields.sourceType)" rows="2" /></label>
        <label class="check"><input v-model="fields.aiGenerated" type="checkbox" :disabled="fields.sourceType === 'AI_GENERATED'"> {{ tr('此模型包含 AI 生成內容') }}</label>
        <label>{{ tr('內部備註（選填）') }}<textarea v-model="fields.note" maxlength="2000" rows="3" /></label>
        <template v-if="editId">
          <label class="check"><input v-model="fields.realScale" type="checkbox"> {{ tr('已核對模型以公尺為單位，且與商品規格尺寸一致') }}</label>
          <label class="check"><input v-model="fields.arEnabled" type="checkbox" :disabled="!fields.realScale"> {{ tr('啟用 AR（須先核對公尺比例）') }}</label>
          <label class="check"><input v-model="fields.rightsConfirmed" type="checkbox" :disabled="!has('models.activate')"> {{ tr('我確認本店有權公開此模型') }}</label>
          <p v-if="!has('models.activate')">{{ tr('公開權利確認需要模型啟用權限；既有確認的草稿亦須由具此權限者儲存。') }}</p>
        </template>
        <button type="submit" class="btn btn-primary" :disabled="(!editId && !file) || (!!editId && fields.rightsConfirmed && !has('models.activate'))">{{ editId ? tr('儲存模型草稿') : tr('上傳模型') }}</button>
        <button v-if="editId" type="button" class="btn btn-outline-secondary" @click="cancelEdit">{{ tr("取消編輯") }}</button>
      </fieldset>
    </form>
  </section>
</template>

<style scoped>
.product-models { border-top: 1px solid #dce0e8; margin-top: 24px; padding-top: 16px; overflow-wrap: anywhere; }
.model-version { border: 1px solid #dce0e8; border-radius: 8px; padding: 16px; margin-top: 16px; }
h4 { font-size: 17px; margin-top: 18px; }
.model-version h4 { margin-top: 0; }
.model-actions { display: flex; gap: 8px; flex-wrap: wrap; }
fieldset { border: 0; padding: 0; }
label { display: grid; gap: 6px; margin: 14px 0; }
input:not([type=checkbox]), select, textarea { width: 100%; min-width: 0; padding: 8px; border: 1px solid #9ba3b7; border-radius: 5px; }
label.check { display: flex; align-items: start; gap: 8px; }
.note { white-space: pre-wrap; }
form button { margin-right: 8px; }
</style>
