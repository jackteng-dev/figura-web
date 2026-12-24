<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'

import { computed, onMounted, ref } from 'vue'
import * as imports from '@/api/imports'
import { importFileError, importStatus, importTypes } from '@/utils/imports'
import { loyaltyFailure, loyaltyStatus, loyaltyTime } from '@/utils/loyalty'
import { useFinanceAction } from './useFinanceAction'
import StockActionStatus from './StockActionStatus.vue'
import './finance.css'

const type = ref<imports.ImportType>('INVENTORY_ADJUST'), file = ref<File>(), fileInput = ref<HTMLInputElement>()
const jobs = ref<imports.Page<imports.ImportJob>>(), rows = ref<imports.Page<imports.ImportRow>>(), detail = ref<imports.ImportJob>()
const selected = ref(''), page = ref(1), rowPage = ref(1), status = ref(''), acknowledgeDuplicate = ref(false), disabled = ref(false)
const { busy, ready, error, notice, pending, frozen, has, load, begin, execute } = useFinanceAction(async () => {
 detail.value = undefined; rows.value = undefined; acknowledgeDuplicate.value = false
 jobs.value = has('imports.list') ? await imports.importJobs(page.value) : undefined
 if (selected.value && has('imports.detail')) detail.value = await imports.importJob(selected.value)
 if (selected.value && has('imports.rows')) rows.value = await imports.importRows(selected.value, rowPage.value, status.value || undefined)
}, { confirmation: "已確認。" })
const shownError = computed(() => disabled.value && error.value.includes('匯入功能尚未啟用') ? '' : error.value)
const businessPermissions: Record<imports.ImportType, string> = { INVENTORY_ADJUST: 'inventory.adjust', SKU_PRICE: 'catalog.write.update', SUPPLIER_ITEM: 'purchasing.items.update', PROMOTION_CODE: 'promotions.codes' }
const canConfirm = computed(() => !!detail.value && has('imports.confirm') && has(businessPermissions[detail.value.type]) && has('imports.rows'))
const duplicateConflict = ref(false)
const duplicateWarning = computed(() => !!detail.value?.duplicateOfJobId || duplicateConflict.value)
async function write(run: () => Promise<imports.Applied>) {
 try { const result = await run(); disabled.value = false; return result }
 catch (e) {
  if (loyaltyStatus(e) === 404 && loyaltyFailure(e) === '匯入功能尚未啟用') disabled.value = true
  // A matching file can finish after the preview; the server checks duplicates again at confirmation.
  if (loyaltyStatus(e) === 409 && loyaltyFailure(e).includes('相同檔案已匯入')) duplicateConflict.value = true
  throw e
 }
}
function chooseFile(event: Event) {
 if (frozen.value) return
 const input = event.target as HTMLInputElement, chosen = input.files?.[0]
 file.value = undefined; error.value = ''
 if (!chosen) return
 const invalid = importFileError(chosen)
 if (invalid) { error.value = invalid; input.value = ''; return }
 file.value = chosen
}
function upload() {
 const originalFile = file.value, originalType = type.value
 if (!originalFile || !has('imports.upload') || disabled.value) return
 const invalid = importFileError(originalFile); if (invalid) { error.value = invalid; return }
 begin(tr('上傳匯入檔案'), requestId => write(() => imports.uploadImport(originalFile, originalType, requestId)), current => {
  selected.value = (current as imports.ImportJob).id; rowPage.value = 1; status.value = ''; duplicateConflict.value = false
  file.value = undefined; if (fileInput.value) fileInput.value.value = ''
 })
}
async function open(id: string) {
 if (frozen.value) return
 selected.value = id; rowPage.value = 1; status.value = ''; duplicateConflict.value = false; await load()
}
async function listPage(next: number) { if (frozen.value) return; page.value = next; await load() }
async function rowsPage(next = 1) { if (frozen.value) return; rowPage.value = next; await load() }
async function reload() { if (frozen.value) return; disabled.value = false; await load() }
function confirm() {
 const d = detail.value
 if (!d || !canConfirm.value || frozen.value || !ready.value || disabled.value || d.status !== 'VALIDATED' || (duplicateWarning.value && !acknowledgeDuplicate.value)) return
 if (!window.confirm(tr('要逐列匯入通過驗證的資料嗎？這可能覆寫手動修改，取消後已完成的資料仍會保留。'))) return
 const id = d.id, body = { expectedVersion: d.version, acknowledgeDuplicate: acknowledgeDuplicate.value }
 begin(tr('確認匯入'), requestId => write(() => imports.confirmImport(id, { requestId, ...body })))
}
function cancel() {
 const d = detail.value
 if (!d || !has('imports.cancel') || frozen.value || !ready.value || disabled.value || !['VALIDATED', 'QUEUED', 'RUNNING'].includes(d.status)) return
 if (!window.confirm(tr('確定要停止匯入嗎？已完成的資料仍會保留。'))) return
 const id = d.id, expectedVersion = d.version
 begin(tr('取消匯入'), requestId => write(() => imports.cancelImport(id, { requestId, expectedVersion })))
}
function preview(value: unknown): string { return value == null ? '—' : JSON.stringify(value, null, 2) }
onMounted(load)
</script>
<template><section class="phase9"><h1>{{ tr('匯入工作') }}</h1>
 <aside class="import-warning" role="note"><strong>{{ tr('執行前請核對') }}</strong><ul><li>{{ tr('系統會逐列匯入，部分資料可能成功，部分可能失敗。') }}</li><li>{{ tr('目前值於讀取時計算，預覽及確認後的人工修改可能被匯入覆寫。') }}</li><li>{{ tr('取消後只會停止後續匯入，已完成的資料仍會保留。') }}</li></ul></aside>
 <p v-if="disabled" role="status" class="import-warning">{{ tr('匯入功能尚未啟用。仍可查看既有工作、下載範本與錯誤列；匯出與報表照常提供。啟用後請重新載入再操作。') }}</p>
 <StockActionStatus :busy="busy" :frozen="frozen" :error="shownError" :notice="notice" :pending="pending" @reload="reload" @retry="execute" />
 <form @submit.prevent="upload"><fieldset :disabled="frozen"><legend>{{ tr('匯入類型與檔案') }}</legend>
  <label>{{ tr('類型') }}<select v-model="type"><option v-for="(label, code) in importTypes" :key="code" :value="code">{{ tr(label) }}</option></select></label>
  <a v-if="has('imports.templates')" :href="imports.importTemplateUrl(type)" target="_blank" rel="noopener">{{ tr('下載此類型 CSV 範本 ↗') }}</a>
  <template v-if="has('imports.upload')"><label>{{ tr('CSV／XLSX（最多 2 MB）') }}<input ref="fileInput" type="file" accept=".csv,.xlsx" :disabled="disabled" @change="chooseFile"></label><span v-if="file">{{ tr('已選取：{name}', { name: toDisplayString(file.name) }) }}</span><button type="submit" :disabled="!ready || !file || disabled">{{ tr('上傳並預覽') }}</button></template>
  <p>{{ tr('UTF-8 CSV 或無巨集 XLSX（只讀第一個工作表）；最多 5,000 列、40 欄、每格 1,000 字元。上傳後仍需確認才會排程執行。') }}</p>
 </fieldset></form>
 <template v-if="ready && jobs"><h2>{{ tr('工作列表') }}</h2><div class="table-scroll"><table><thead><tr><th>{{ tr('檔案／工作編號') }}</th><th>{{ tr('類型') }}</th><th>{{ tr('狀態') }}</th><th>{{ tr('總列／驗證通過／完成／失敗') }}</th><th>{{ tr('建立時間') }}</th><th>{{ tr('操作') }}</th></tr></thead><tbody>
  <tr v-for="job in jobs.items" :key="job.id"><td>{{ job.fileName }}<br>{{ job.id }}</td><td>{{ tr(importTypes[job.type]) }}</td><td>{{ importStatus(job.status) }}</td><td>{{ tr('{rowCount}／{validCount}／{doneCount}／{failedCount}', { rowCount: toDisplayString(job.rowCount), validCount: toDisplayString(job.validCount), doneCount: toDisplayString(job.doneCount), failedCount: toDisplayString(job.failedCount) }) }}</td><td>{{ loyaltyTime(job.createdAt) }}</td><td><button v-if="has('imports.detail')" :disabled="frozen" @click="open(job.id)">{{ tr('詳情') }}</button></td></tr>
  <tr v-if="!jobs.items.length"><td colspan="6"><EmptyState compact>{{ tr('尚無匯入工作。') }}</EmptyState></td></tr>
 </tbody></table></div><div class="actions"><button :disabled="frozen || jobs.page <= 1" @click="listPage(jobs.page - 1)">{{ tr("上一頁") }}</button><span>{{ tr('第 {page} 頁 · 共 {total} 筆', { page: toDisplayString(jobs.page), total: toDisplayString(jobs.total) }) }}</span><button :disabled="frozen || jobs.page * jobs.pageSize >= jobs.total" @click="listPage(jobs.page + 1)">{{ tr("下一頁") }}</button></div></template>
 <section v-if="ready && detail"><h2>{{ tr('工作詳情') }}</h2><p>{{ tr('{fileName} · {id} · {value} · {status} · 版本 {version}', { fileName: toDisplayString(detail.fileName), id: toDisplayString(detail.id), value: toDisplayString(tr(importTypes[detail.type])), status: toDisplayString(importStatus(detail.status)), version: toDisplayString(detail.version) }) }}</p>
  <p>{{ tr('總列 {rowCount} · 驗證通過 {validCount} · 完成 {doneCount} · 失敗 {failedCount}', { rowCount: toDisplayString(detail.rowCount), validCount: toDisplayString(detail.validCount), doneCount: toDisplayString(detail.doneCount), failedCount: toDisplayString(detail.failedCount) }) }}</p><p>{{ detail.note }}</p>
  <p v-if="detail.status === 'QUEUED' || detail.status === 'RUNNING'">{{ tr('請重新載入查看進度；已排程不代表執行完成，工作排程器未啟用時會維持等待。') }}</p>
  <fieldset v-if="duplicateWarning" :disabled="frozen || disabled"><legend>{{ tr('重複檔案警告') }}</legend><p>{{ tr('相同類型的檔案在近 30 天已有完成紀錄。再次執行可能重複調整庫存或其他資料。{value}', { value: toDisplayString(detail.duplicateOfJobId ? tr('原工作：{id}', { id: detail.duplicateOfJobId }) : '') }) }}</p><label><input v-model="acknowledgeDuplicate" type="checkbox">{{ tr('我已核對原工作，明確同意重複匯入') }}</label></fieldset>
  <p v-if="has('imports.confirm') && !canConfirm">{{ tr('確認需具備此類型的業務權限與匯入列檢視權限。供應品項若包含停用，另需供應品項停用權限；伺服器會再次核對。') }}</p>
  <div class="actions"><button v-if="canConfirm" :disabled="frozen || disabled || detail.status !== 'VALIDATED' || (duplicateWarning && !acknowledgeDuplicate)" @click="confirm">{{ tr('確認匯入驗證通過列') }}</button><button v-if="has('imports.cancel')" :disabled="frozen || disabled || !['VALIDATED','QUEUED','RUNNING'].includes(detail.status)" @click="cancel">{{ tr('取消剩餘列') }}</button><a v-if="has('imports.errors')" :href="imports.importErrorsUrl(detail.id)" target="_blank" rel="noopener">{{ tr('下載錯誤 CSV ↗') }}</a></div>
  <template v-if="has('imports.rows')"><fieldset :disabled="frozen"><legend>{{ tr('列狀態篩選') }}</legend><label>{{ tr('狀態') }}<select v-model="status" @change="rowsPage()"><option value="">{{ tr('全部') }}</option><option v-for="s in ['VALID','INVALID','PENDING','DONE','FAILED','SKIPPED']" :key="s" :value="s">{{ importStatus(s) }}</option></select></label></fieldset>
   <template v-if="rows"><p>{{ rows.note }}</p><div class="table-scroll"><table><thead><tr><th>{{ tr('列／狀態') }}</th><th>{{ tr('目前值（讀取當下）') }}</th><th>{{ tr('新值（預計套用）') }}</th><th>{{ tr('錯誤／執行結果') }}</th></tr></thead><tbody><tr v-for="row in rows.items" :key="row.rowNo"><td>{{ row.rowNo }} · {{ importStatus(row.status) }}</td><td><pre>{{ preview(row.currentValues) }}</pre><p v-if="row.currentError" class="error">{{ row.currentError }}</p></td><td><pre>{{ preview(row.newValues) }}</pre></td><td><p v-if="row.error" class="error">{{ row.error }}</p><pre>{{ preview(row.resultRef) }}</pre></td></tr><tr v-if="!rows.items.length"><td colspan="4"><EmptyState compact>{{ tr('沒有符合條件的列。') }}</EmptyState></td></tr></tbody></table></div>
    <div class="actions"><button :disabled="frozen || rows.page <= 1" @click="rowsPage(rows.page - 1)">{{ tr('上一頁列') }}</button><span>{{ tr('第 {page} 頁 · 共 {total} 列', { page: toDisplayString(rows.page), total: toDisplayString(rows.total) }) }}</span><button :disabled="frozen || rows.page * rows.pageSize >= rows.total" @click="rowsPage(rows.page + 1)">{{ tr('下一頁列') }}</button></div>
   </template>
  </template>
 </section>
</section></template>
<style scoped>.import-warning{padding:16px;background:#fff8e6;border:1px solid #e8c872;border-radius:8px;margin:16px 0}.import-warning ul{margin-bottom:0}pre{min-width:180px}</style>
