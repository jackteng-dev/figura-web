<script setup lang="ts">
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
}, { confirmation: '已確認。' })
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
 begin('上傳匯入檔案', requestId => write(() => imports.uploadImport(originalFile, originalType, requestId)), current => {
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
 if (!window.confirm('確認執行驗證通過的列？每列獨立交易；人工修改可能被覆寫，取消不會回滾已完成列。')) return
 const id = d.id, body = { expectedVersion: d.version, acknowledgeDuplicate: acknowledgeDuplicate.value }
 begin('確認匯入', requestId => write(() => imports.confirmImport(id, { requestId, ...body })))
}
function cancel() {
 const d = detail.value
 if (!d || !has('imports.cancel') || frozen.value || !ready.value || disabled.value || !['VALIDATED', 'QUEUED', 'RUNNING'].includes(d.status)) return
 if (!window.confirm('取消剩餘匯入列？已完成的列不會回滾。')) return
 const id = d.id, expectedVersion = d.version
 begin('取消匯入', requestId => write(() => imports.cancelImport(id, { requestId, expectedVersion })))
}
function preview(value: unknown): string { return value == null ? '—' : JSON.stringify(value, null, 2) }
onMounted(load)
</script>
<template><section class="phase9"><h1>匯入工作</h1>
 <aside class="import-warning" role="note"><strong>執行前請核對</strong><ul><li>每列是一筆獨立交易，整份檔案不是原子操作；部分列可能成功、部分列失敗。</li><li>目前值於讀取時計算，預覽及確認後的人工修改可能被匯入覆寫。</li><li>取消只停止剩餘列，已完成的列不會回滾。</li></ul></aside>
 <p v-if="disabled" role="status" class="import-warning">匯入功能尚未啟用。仍可查看既有工作、下載範本與錯誤列；匯出與報表照常提供。啟用後請重新載入再操作。</p>
 <StockActionStatus :busy="busy" :frozen="frozen" :error="shownError" :notice="notice" :pending="pending" @reload="reload" @retry="execute" />
 <form @submit.prevent="upload"><fieldset :disabled="frozen"><legend>匯入類型與檔案</legend>
  <label>類型<select v-model="type"><option v-for="(label, code) in importTypes" :key="code" :value="code">{{ label }}</option></select></label>
  <a v-if="has('imports.templates')" :href="imports.importTemplateUrl(type)" target="_blank" rel="noopener">下載此類型 CSV 範本 ↗</a>
  <template v-if="has('imports.upload')"><label>CSV／XLSX（最多 2 MB）<input ref="fileInput" type="file" accept=".csv,.xlsx" :disabled="disabled" @change="chooseFile"></label><span v-if="file">已選取：{{ file.name }}</span><button type="submit" :disabled="!ready || !file || disabled">上傳並預覽</button></template>
  <p>UTF-8 CSV 或無巨集 XLSX（只讀第一個工作表）；最多 5,000 列、40 欄、每格 1,000 字元。上傳後仍需確認才會排程執行。</p>
 </fieldset></form>
 <template v-if="ready && jobs"><h2>工作列表</h2><div class="table-scroll"><table><thead><tr><th>檔案／工作編號</th><th>類型</th><th>狀態</th><th>總列／驗證通過／完成／失敗</th><th>建立時間</th><th>操作</th></tr></thead><tbody>
  <tr v-for="job in jobs.items" :key="job.id"><td>{{ job.fileName }}<br>{{ job.id }}</td><td>{{ importTypes[job.type] }}</td><td>{{ importStatus(job.status) }}</td><td>{{ job.rowCount }}／{{ job.validCount }}／{{ job.doneCount }}／{{ job.failedCount }}</td><td>{{ loyaltyTime(job.createdAt) }}</td><td><button v-if="has('imports.detail')" :disabled="frozen" @click="open(job.id)">詳情</button></td></tr>
  <tr v-if="!jobs.items.length"><td colspan="6">尚無匯入工作。</td></tr>
 </tbody></table></div><div class="actions"><button :disabled="frozen || jobs.page <= 1" @click="listPage(jobs.page - 1)">{{ tr("上一頁") }}</button><span>第 {{ jobs.page }} 頁 · 共 {{ jobs.total }} 筆</span><button :disabled="frozen || jobs.page * jobs.pageSize >= jobs.total" @click="listPage(jobs.page + 1)">{{ tr("下一頁") }}</button></div></template>
 <section v-if="ready && detail"><h2>工作詳情</h2><p>{{ detail.fileName }} · {{ detail.id }} · {{ importTypes[detail.type] }} · {{ importStatus(detail.status) }} · 版本 {{ detail.version }}</p>
  <p>總列 {{ detail.rowCount }} · 驗證通過 {{ detail.validCount }} · 完成 {{ detail.doneCount }} · 失敗 {{ detail.failedCount }}</p><p>{{ detail.note }}</p>
  <p v-if="detail.status === 'QUEUED' || detail.status === 'RUNNING'">請重新載入查看進度；已排程不代表執行完成，工作排程器未啟用時會維持等待。</p>
  <fieldset v-if="duplicateWarning" :disabled="frozen || disabled"><legend>重複檔案警告</legend><p>相同類型的檔案在近 30 天已有完成紀錄。再次執行可能重複調整庫存或其他資料。{{ detail.duplicateOfJobId ? '原工作：' + detail.duplicateOfJobId : '' }}</p><label><input v-model="acknowledgeDuplicate" type="checkbox">我已核對原工作，明確同意重複匯入</label></fieldset>
  <p v-if="has('imports.confirm') && !canConfirm">確認需具備此類型的業務權限與匯入列檢視權限。供應品項若包含停用，另需供應品項停用權限；伺服器會再次核對。</p>
  <div class="actions"><button v-if="canConfirm" :disabled="frozen || disabled || detail.status !== 'VALIDATED' || (duplicateWarning && !acknowledgeDuplicate)" @click="confirm">確認匯入驗證通過列</button><button v-if="has('imports.cancel')" :disabled="frozen || disabled || !['VALIDATED','QUEUED','RUNNING'].includes(detail.status)" @click="cancel">取消剩餘列</button><a v-if="has('imports.errors')" :href="imports.importErrorsUrl(detail.id)" target="_blank" rel="noopener">下載錯誤 CSV ↗</a></div>
  <template v-if="has('imports.rows')"><fieldset :disabled="frozen"><legend>列狀態篩選</legend><label>狀態<select v-model="status" @change="rowsPage()"><option value="">全部</option><option v-for="s in ['VALID','INVALID','PENDING','DONE','FAILED','SKIPPED']" :key="s" :value="s">{{ importStatus(s) }}</option></select></label></fieldset>
   <template v-if="rows"><p>{{ rows.note }}</p><div class="table-scroll"><table><thead><tr><th>列／狀態</th><th>目前值（讀取當下）</th><th>新值（預計套用）</th><th>錯誤／執行結果</th></tr></thead><tbody><tr v-for="row in rows.items" :key="row.rowNo"><td>{{ row.rowNo }} · {{ importStatus(row.status) }}</td><td><pre>{{ preview(row.currentValues) }}</pre><p v-if="row.currentError" class="error">{{ row.currentError }}</p></td><td><pre>{{ preview(row.newValues) }}</pre></td><td><p v-if="row.error" class="error">{{ row.error }}</p><pre>{{ preview(row.resultRef) }}</pre></td></tr><tr v-if="!rows.items.length"><td colspan="4">沒有符合條件的列。</td></tr></tbody></table></div>
    <div class="actions"><button :disabled="frozen || rows.page <= 1" @click="rowsPage(rows.page - 1)">上一頁列</button><span>第 {{ rows.page }} 頁 · 共 {{ rows.total }} 列</span><button :disabled="frozen || rows.page * rows.pageSize >= rows.total" @click="rowsPage(rows.page + 1)">下一頁列</button></div>
   </template>
  </template>
 </section>
</section></template>
<style scoped>.import-warning{padding:16px;background:#fff8e6;border:1px solid #e8c872;border-radius:8px;margin:16px 0}.import-warning ul{margin-bottom:0}pre{min-width:180px}</style>
