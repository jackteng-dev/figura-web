<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import { useDetailNavigation } from '@/utils/useDetailNavigation'
const { detailHeading, listHeading, showDetail, returnToList } = useDetailNavigation()
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'
import { computed, onMounted, ref } from 'vue'
import { useUserInfoStore } from '@/stores/userInfo'
import InventoryPanel from './InventoryPanel.vue'
import ImagePanel from './ImagePanel.vue'
import SpecsEditor from './SpecsEditor.vue'
import AiDraftPanel from './AiDraftPanel.vue'
import TranslationPanel from './TranslationPanel.vue'
import ProductModelPanel from './ProductModelPanel.vue'
import { aiCopyText, AI_COPY_LIMITS, type AiDraftField } from '@/utils/ai'
const imageLocked=ref(false)
const aiBusy=ref(false)
const modelBusy=ref(false)
const imageClean=computed(()=>!!selected.value&&!!form.value&&JSON.stringify(form.value)===JSON.stringify(productWrite(selected.value)))
import { adminProducts, adminProduct, saveProduct, publishProduct, archiveProduct, catalogError, money, emptySpecs, type AdminProduct, type ProductWrite, type Page, productWrite } from '@/api/catalog'
import { masterOptions, type Master } from '@/api/masters'
const brands=ref<Master[]>([]),categories=ref<Master[]>([]),works=ref<Master[]>([])
async function options(){[brands.value,categories.value,works.value]=await Promise.all([masterOptions('BRAND'),masterOptions('CATEGORY'),masterOptions('WORK')])}
const user = useUserInfoStore(), result = ref<Page<AdminProduct>>(), selected = ref<AdminProduct>(), form = ref<ProductWrite>(), page = ref(1), busy = ref(false), error = ref(''), notice = ref('')
const has = (code: string) => user.permissions.some(p => p.code === code)
const canSave = computed(() => selected.value ? has('catalog.write.update') : has('catalog.write.create'))
const canPublish = computed(() => has('catalog.publish'))
const editable = computed(() => !selected.value || selected.value.status === 'DRAFT')
const statusLabel = (status: string) => ({ DRAFT: '草稿', PUBLISHED: '已上架', ARCHIVED: '已封存' }[status] || status)
function choose(product: AdminProduct) { selected.value = product; form.value = productWrite(product) }
function create(event: Event) { if (busy.value || imageLocked.value || aiBusy.value || modelBusy.value) return; selected.value = undefined; form.value = { title: '', brand: '', category: '', description: '', brandId:'',categoryId:'',workId:null,expectedVersion: 0, skus: [{ code: '', label: '', priceTwd: 1, enabled: true }], specs: emptySpecs() }; error.value = ''; notice.value = ''; void showDetail(event.currentTarget) }
async function load(next = page.value) { result.value = await adminProducts(next); page.value = next }
async function action(run: () => Promise<void>) { busy.value = true; error.value = ''; notice.value = ''; try { await run() } catch (e) { error.value = catalogError(e) } finally { busy.value = false } }
async function open(product: AdminProduct, event: Event) { if (busy.value || imageLocked.value || aiBusy.value || modelBusy.value) return; const source = event.currentTarget
  await action(async () => {
    choose(await adminProduct(product.id))
    void showDetail(source)
  }) }
async function save() { if (!form.value || !canSave.value || busy.value || imageLocked.value || aiBusy.value || modelBusy.value) return; await action(async () => { choose(await saveProduct(selected.value?.id, form.value!)); await load(1); notice.value = tr('商品草稿已儲存。') }) }
async function publish(published: boolean) { if (busy.value || imageLocked.value || aiBusy.value || modelBusy.value || !selected.value) return; await action(async () => { choose(await publishProduct(selected.value!, published)); await load(); notice.value = published ? tr('商品已上架，顧客現在可瀏覽。') : tr('商品已下架。') }) }
async function archive() { if (busy.value || imageLocked.value || aiBusy.value || modelBusy.value || !selected.value || !window.confirm(tr('封存後無法再編輯或上架，確認封存此商品？'))) return; await action(async () => { await archiveProduct(selected.value!); selected.value = undefined; form.value = undefined; await load(); notice.value = tr('商品已封存，SKU 識別資料保留。') }) }
function applyAi(field: AiDraftField) {
  if (!form.value || !editable.value || !canSave.value || busy.value || imageLocked.value || modelBusy.value) return
  const f = form.value
  if (field.target === 'specNote') {
    const next = aiCopyText(f.specs?.specNote ?? null, field.value, !!field.append, AI_COPY_LIMITS.specNote)
    if (next === null) { error.value = tr('規格備註合併後超過 2000 字，請手動整理後再套用。'); return }
    f.specs ??= emptySpecs()
    f.specs.specNote = next
  } else {
    const next = aiCopyText(f[field.target], field.value, !!field.append, AI_COPY_LIMITS[field.target])
    if (next === null) { error.value = tr('套用後超過欄位長度，請手動整理。'); return }
    f[field.target] = next
  }
  notice.value = tr('已複製到表單，尚未儲存。請確認內容後儲存草稿。')
}
async function reloadImages(){busy.value=true;try{await load();if(selected.value)choose(await adminProduct(selected.value.id))}finally{busy.value=false}}
async function reload() { await action(async () => { await options(); await load(); if (selected.value) choose(await adminProduct(selected.value.id)) }) }
onMounted(() => action(async () => {await options();await load()}))
</script>
<template>
  <div class="catalog-admin"><div class="catalog-heading"><div><h1>{{ tr("商品管理") }}</h1><p>{{ tr("建立草稿與款式，再由具上架權限的店長發布。金額為新台幣整數元。") }}</p></div><button v-if="has('catalog.write.create')" class="btn btn-primary" :disabled="busy||imageLocked||aiBusy||modelBusy" @click="create">{{ tr("新增商品") }}</button></div>
    <div v-if="error" class="alert alert-danger" role="alert">{{ error }} <button class="btn btn-outline-dark btn-sm" :disabled="busy||imageLocked||aiBusy||modelBusy" @click="reload">{{ tr("重新載入商品") }}</button><p class="mb-0 mt-2">{{ tr("重新載入會以伺服器資料取代目前表單。") }}</p></div>
    <p v-if="notice" class="alert alert-success" role="status">{{ notice }}</p>
    <div class="catalog-workspace"><section class="card"><div class="card-body"><h2 ref="listHeading" tabindex="-1">{{ tr("商品列表") }}</h2><template v-if="!result"><LoadingSkeleton v-if="!error" /></template><EmptyState v-else-if="!result.items.length" compact>{{ tr("尚未建立商品。") }}</EmptyState>
      <button v-for="product in result?.items" :key="product.id" class="product-row" :class="{ on: selected?.id === product.id }" :disabled="busy||imageLocked||aiBusy||modelBusy" @click="open(product, $event)"><span><strong>{{ product.title }}</strong><small>{{ product.brand }} · {{ product.category }}</small></span><span class="row-status"><span class="status-pill" :class="'s-' + product.status">{{ tr(statusLabel(product.status)) }}</span><small>{{ tr("版本 {version}", { version: toDisplayString(product.version) }) }}</small></span></button>
      <div v-if="result && result.total > result.pageSize" class="admin-pagination"><button class="btn btn-outline-primary" :disabled="busy||imageLocked||aiBusy||modelBusy || page === 1" @click="action(() => load(page-1))">{{ tr("上一頁") }}</button><span>{{ tr("第 {page} 頁", { page: toDisplayString(page) }) }}</span><button class="btn btn-outline-primary" :disabled="busy||imageLocked||aiBusy||modelBusy || page*result.pageSize >= result.total" @click="action(() => load(page+1))">{{ tr("下一頁") }}</button></div>
    </div></section>
    <section class="card"><div class="card-body"><button v-if="form" class="back-to-list" type="button" @click="returnToList">← {{ tr('返回清單') }}</button>
    <h2 ref="detailHeading" class="detail-heading" tabindex="-1">{{ selected ? tr('商品詳情') : form ? tr('新增商品草稿') : tr('選擇商品開始管理') }}</h2><template v-if="form">
      <p v-if="selected">{{ tr('{status} · 版本 {version}', { status: statusLabel(selected.status), version: selected.version }) }} <router-link v-if="selected.status === 'PUBLISHED'" :to="'/shop/products/' + selected.id">{{ tr("查看公開頁面 →") }}</router-link></p>
      <p v-if="!editable">{{ selected?.status === 'PUBLISHED' ? tr('需先下架才能修改商品內容與 SKU。') : tr('此商品已封存，保留資料供查核。') }}</p>
      <form @submit.prevent="save"><fieldset :disabled="busy||imageLocked||aiBusy||modelBusy || !editable || !canSave"><label for="product-title">{{ tr("商品名稱") }}</label><input id="product-title" v-model="form.title" class="form-control" required maxlength="120"><div class="metadata-grid"><div><label for="product-brand">{{ tr("品牌") }}</label><select id="product-brand" v-model="form.brandId" class="form-control" required><option value="" disabled>{{ tr("選擇品牌") }}</option><option v-for="m in brands" :key="m.id" :value="m.id" :disabled="!m.enabled&&m.id!==selected?.brandId">{{m.name}}{{m.enabled?'':tr('（停用）')}}</option></select></div><div><label for="product-category">{{ tr("分類") }}</label><select id="product-category" v-model="form.categoryId" class="form-control" required><option value="" disabled>{{ tr("選擇分類") }}</option><option v-for="m in categories" :key="m.id" :value="m.id" :disabled="!m.enabled&&m.id!==selected?.categoryId">{{m.name}}{{m.enabled?'':tr('（停用）')}}</option></select></div></div><label for="product-work">{{ tr("作品（選填）") }}</label><select id="product-work" v-model="form.workId" class="form-control"><option :value="null">{{ tr("未指定作品") }}</option><option v-for="m in works" :key="m.id" :value="m.id" :disabled="!m.enabled&&m.id!==selected?.workId">{{m.name}}{{m.enabled?'':tr('（停用）')}}</option></select><p>{{ tr("停用主檔可保留既有草稿關聯；重新上架前必須更換或啟用。") }}</p><label for="product-description">{{ tr("商品說明") }}</label><textarea id="product-description" v-model="form.description" class="form-control" rows="5" required maxlength="8000" /><SpecsEditor v-if="form.specs" v-model="form.specs" />
      <h3>{{ tr("SKU 款式") }}</h3><p>{{ tr("既有 SKU 編碼不可變更或刪除；不販售的款式請停用。") }}</p><section v-for="(sku,index) in form.skus" :key="sku.id || index" class="sku-editor"><label :for="'sku-code-' + index">{{ tr("SKU 編碼 {value}", { value: toDisplayString(index+1) }) }}</label><input :id="'sku-code-' + index" v-model="sku.code" class="form-control" required maxlength="64" pattern="[A-Za-z0-9_-]+" :readonly="!!sku.id"><label :for="'sku-label-' + index">{{ tr("款式名稱 {value}", { value: toDisplayString(index+1) }) }}</label><input :id="'sku-label-' + index" v-model="sku.label" class="form-control" required maxlength="80"><label :for="'sku-price-' + index">{{ tr("價格（TWD）{value}", { value: toDisplayString(index+1) }) }}</label><input :id="'sku-price-' + index" v-model.number="sku.priceTwd" type="number" class="form-control" min="1" max="99999999" step="1" required><label class="sku-enabled"><input v-model="sku.enabled" type="checkbox"> {{ tr("啟用此款式 ·") }} {{ money(sku.priceTwd || 0) }}</label><button v-if="!sku.id && form.skus.length > 1" type="button" class="btn btn-outline-danger btn-sm" @click="form.skus.splice(index,1)">{{ tr("移除未儲存款式") }}</button></section>
      <button v-if="form.skus.length < 50" type="button" class="btn btn-outline-primary" @click="form.skus.push({ code: '',label: '',priceTwd: 1,enabled: true })">{{ tr("新增 SKU") }}</button><button class="btn btn-primary ms-2" type="submit">{{ busy ? tr('處理中…') : tr('儲存草稿') }}</button></fieldset></form>
      <div v-if="selected" class="publication-actions"><button v-if="canPublish && selected.status !== 'ARCHIVED'" class="btn btn-success" :disabled="busy||imageLocked||aiBusy||modelBusy" @click="publish(selected.status !== 'PUBLISHED')">{{ selected.status === 'PUBLISHED' ? tr('下架商品') : tr('上架商品') }}</button><p v-else-if="!canPublish">{{ tr("目前帳號沒有上架／下架權限。") }}</p><button v-if="has('catalog.write.archive') && selected.status === 'DRAFT'" class="btn btn-outline-danger" :disabled="busy||imageLocked||aiBusy||modelBusy" @click="archive">{{ tr("封存商品") }}</button></div>
      <ImagePanel v-if="selected&&has('catalog.images.read')" :key="selected.id" :product="selected" :can-edit="editable&&imageClean" :disabled="busy || aiBusy || modelBusy" :refresh="reloadImages" @locked="imageLocked=$event" />
      <AiDraftPanel v-if="has('ai.product-drafts.create') || has('ai.product-drafts.read')" :key="selected?.id || 'new'" :product-id="selected?.id" :can-apply="editable && canSave" :disabled="busy || imageLocked || modelBusy" @apply="applyAi" @busy="aiBusy = $event" />
      <ProductModelPanel v-if="selected && has('models.read')" :key="selected.id" :product-id="selected.id" :disabled="busy || imageLocked || aiBusy" @busy="modelBusy = $event" />
      <TranslationPanel v-if="selected && has('i18n.read')" :key="'translation-' + selected.id" kind="products" :target-id="selected.id" />
      <InventoryPanel v-if="selected && has('inventory.read')" :key="selected.id" :product-id="selected.id" :skus="selected.skus" :archived="selected.status === 'ARCHIVED'" />
    </template></div></section></div>
  </div>
</template>
<style scoped>
.catalog-admin { max-width:1400px; }.catalog-heading { display:flex;justify-content:space-between;align-items:start;gap:20px;margin-bottom:24px; }.catalog-heading h1 { font-size:28px; }.catalog-heading p { max-width:680px; }.catalog-workspace { display:grid;grid-template-columns:minmax(260px,1fr) minmax(0,2fr);gap:24px; }.catalog-workspace h2 { font-size:20px;margin-bottom:20px; }.catalog-workspace h3 { font-size:18px;margin:24px 0 12px; }.product-row { width:100%;border:0;border-bottom:1px solid #eceef4;background:white;padding:16px 0;text-align:left;display:flex;justify-content:space-between;gap:20px;overflow-wrap:anywhere; }.product-row small { display:block;font-size:12px;color:#4b5060;margin-top:6px; }.catalog-admin label { display:block;margin:16px 0 8px; }.metadata-grid { display:grid;grid-template-columns:1fr 1fr;gap:16px; }.sku-editor { padding:0 16px 16px;border:1px solid #e3e5ec;border-radius:6px;margin-bottom:16px; }.sku-editor .sku-enabled { display:flex;gap:8px;align-items:center; }.publication-actions { display:flex;flex-wrap:wrap;gap:16px;margin-top:28px;border-top:1px solid #e3e5ec;padding-top:20px; }.admin-pagination { display:flex;align-items:center;justify-content:space-between;margin-top:20px; }.catalog-admin input,textarea { min-width:0; }@media(max-width:950px) { .catalog-workspace { grid-template-columns:1fr; } }@media(max-width:500px) { .catalog-heading { flex-direction:column; }.metadata-grid { grid-template-columns:1fr; } }
/* 新版後台：列表選取狀態與狀態標籤 */
.product-row { padding: 12px 10px !important; border-radius: 10px; border-bottom: 1px solid #eceef4; cursor: pointer; align-items: center; }
.product-row:hover:not(:disabled) { background: #f3f4f8 !important; }
.product-row.on { background: #fffbea !important; box-shadow: inset 3px 0 0 #1b1f3b; }
.row-status { text-align: right; flex: none; }
.status-pill { display: inline-block; font-size: 12px; font-weight: 700; padding: 3px 10px; border-radius: 999px; background: #eceef4; color: #4b5060; white-space: nowrap; }
.status-pill.s-PUBLISHED { background: #e8eefc; color: #1e3a8a; }
.status-pill.s-DRAFT { background: #fff1e8; color: #9a3412; }

.back-to-list { display: none; }
@media (max-width: 950px) {
  .back-to-list { display: inline-flex; align-items:center; min-height:44px; border:0; padding:0 4px; background:none; color:#254bbb; font-weight:700; }
  .detail-heading { scroll-margin-top: 136px; }
}
</style>
