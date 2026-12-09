<script setup lang="ts">
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'

import { onMounted, ref } from 'vue'
import type { PromotionWrite, Targets, PromotionKind } from '@/api/promotions'
import { promotionKinds, splitIds, cleanPromotionWrite, validatePromotion } from '@/utils/promotions'
import { searchProducts, money, type PublicProduct } from '@/api/catalog'
import { memberTiers, type TierView } from '@/api/loyalty'
import { loyaltyFailure } from '@/utils/loyalty'
const props = defineProps<{ initial?: PromotionWrite; disabled: boolean; lockKind: boolean }>()
const emit = defineEmits<{ save: [body: PromotionWrite]; cancel: [] }>()
const memberLevels = ref<TierView[]>([]), tierError = ref(''), tiersBusy = ref(false)
async function loadTiers() { tiersBusy.value = true; tierError.value = ''; try { memberLevels.value = await memberTiers() } catch (e) { tierError.value = loyaltyFailure(e) } finally { tiersBusy.value = false } }
onMounted(loadTiers)
const localTime = (iso: string) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) }
const now = new Date(), next = new Date(now.getTime() + 30 * 86400000)
const form = ref<PromotionWrite>(props.initial ? JSON.parse(JSON.stringify(props.initial)) : { requestId: '', name: '', description: '', kind: 'AMOUNT_OFF', triggerMode: 'AUTO', audience: 'ALL', scope: 'ALL', startsAt: now.toISOString(), endsAt: next.toISOString(), minSubtotalTwd: 0, priority: 0, stackable: false, tiers: [], salePrices: [] })
form.value.tierIds ||= []
const starts = ref(localTime(form.value.startsAt)), ends = ref(localTime(form.value.endsAt)), codes = ref(''), bundleIds = ref((form.value.bundleProductIds || []).join('\n'))
const targetFields: { key: keyof Targets; label: string; max: number }[] = [{ key: 'productIds', label: '商品 ID', max: 200 }, { key: 'skuIds', label: 'SKU ID', max: 200 }, { key: 'brandIds', label: '品牌 ID', max: 50 }, { key: 'workIds', label: '作品 ID', max: 50 }, { key: 'categoryIds', label: '分類 ID', max: 50 }, { key: 'excludeProductIds', label: '排除商品 ID', max: 200 }, { key: 'excludeSkuIds', label: '排除 SKU ID', max: 200 }]
const targets = ref(Object.fromEntries(targetFields.map(f => [f.key, (form.value.targets?.[f.key] || []).join('\n')])) as Record<keyof Targets, string>)
const limits: { key: 'totalLimit' | 'perCustomerLimit' | 'budgetTwd' | 'maxDiscountTwd'; label: string; max: number }[] = [{ key: 'totalLimit', label: '總使用次數上限', max: 10000000 }, { key: 'perCustomerLimit', label: '每人使用次數上限', max: 1000 }, { key: 'budgetTwd', label: '預算上限（元）', max: 9999999999 }, { key: 'maxDiscountTwd', label: '每次最高折抵（元）', max: 99999999 }]
const errors = ref<string[]>([]), query = ref(''), products = ref<PublicProduct[]>([]), searching = ref(false), searchError = ref('')
async function search() { searching.value = true; searchError.value = ''; try { products.value = (await searchProducts({ q: query.value, page: 1, pageSize: 12 })).items } catch (e) { searchError.value = e instanceof Error ? e.message : tr('搜尋失敗') } finally { searching.value = false } }
function addTarget(key: keyof Targets, id: string) { targets.value[key] = splitIds(targets.value[key] + '\n' + id).join('\n') }
function submit() {
 const body: PromotionWrite = JSON.parse(JSON.stringify(form.value))
 // number input 清空時 Vue 回傳空字串；可選上限應省略，不能傳給 strict DTO。
 const fields = body as unknown as Record<string, unknown>
 for (const key of Object.keys(fields)) if (fields[key] === '') delete fields[key]
 body.name = form.value.name; body.requestId = ''; body.startsAt = starts.value ? new Date(starts.value).toISOString() : ''; body.endsAt = ends.value ? new Date(ends.value).toISOString() : ''
 body.targets = Object.fromEntries(targetFields.map(f => [f.key, splitIds(targets.value[f.key])]))
 body.bundleProductIds = splitIds(bundleIds.value); body.codes = splitIds(codes.value).map(c => c.toUpperCase())
 const clean = cleanPromotionWrite(body)
 errors.value = validatePromotion(clean)
 if (!errors.value.length) emit('save', clean)
}
function changeKind() { if (form.value.kind === 'SALE_PRICE') form.value.triggerMode = 'AUTO' }
</script>
<template><form class="promotion-form" @submit.prevent="submit">
 <ul v-if="errors.length" role="alert"><li v-for="e in errors" :key="e">{{ e }}</li></ul>
 <fieldset :disabled="disabled"><legend>{{ initial ? tr('編輯活動') : tr('建立草稿') }}</legend>
  <div class="fields"><label>{{ tr('活動名稱') }}<input v-model="form.name" maxlength="80" required></label><label>{{ tr('活動說明') }}<textarea v-model="form.description" maxlength="500" rows="3" /></label>
   <label>{{ tr('優惠類型') }}<select v-model="form.kind" :disabled="lockKind" @change="changeKind"><option v-for="(label, kind) in promotionKinds" :key="kind" :value="kind as PromotionKind">{{ tr(label) }}</option></select></label>
   <label>{{ tr('取得方式') }}<select v-model="form.triggerMode" :disabled="lockKind || form.kind === 'SALE_PRICE'"><option value="AUTO">{{ tr('自動套用') }}</option><option value="CODE">{{ tr('輸入優惠碼') }}</option><option value="CLAIM">{{ tr('會員領券／發放') }}</option></select></label>
   <label>{{ tr('適用會員') }}<select v-model="form.audience"><option value="ALL">{{ tr('所有會員') }}</option><option value="NEW_MEMBER">{{ tr('從未有已付款訂單的會員') }}</option><option value="BIRTHDAY">{{ tr('當月壽星') }}</option><option value="TIER">{{ tr('指定會員等級') }}</option></select></label>
   <div v-if="form.audience === 'TIER'"><label>{{ tr('適用會員等級（可複選，最多 20 個）') }}<select v-model="form.tierIds" multiple :disabled="tiersBusy || !!tierError" required size="5"><option v-for="t in memberLevels" :key="t.id" :value="t.id">{{ t.name }}{{ t.enabled ? '' : tr('（已停用）') }}</option></select></label><p v-if="initial">{{ tr('API 詳情未提供原等級清單，儲存前請明確重選全部適用等級。') }}</p><p v-if="tierError" role="alert">{{ tierError }} <button type="button" :disabled="tiersBusy" @click="loadTiers">{{ tr('重新讀取等級') }}</button></p></div>
   <label>{{ tr('商品範圍') }}<select v-model="form.scope"><option value="ALL">{{ tr('現貨與預購') }}</option><option value="STOCK">{{ tr('現貨') }}</option><option value="PREORDER">{{ tr('預購') }}</option></select></label>
   <label>{{ tr('開始時間（本機時區）') }}<input v-model="starts" type="datetime-local" required></label><label>{{ tr('結束時間（本機時區，最長兩年）') }}<input v-model="ends" type="datetime-local" required></label>
   <label v-if="['AMOUNT_OFF', 'BUNDLE'].includes(form.kind)">{{ tr('折抵金額（元）') }}<input v-model.number="form.amountTwd" type="number" min="1" max="99999999" step="1" required></label>
   <label v-if="form.kind === 'PERCENT_OFF'">{{ tr('折抵百分比（例如 10 代表折抵 10%）') }}<input v-model.number="form.percent" type="number" min="1" max="99" step="1" required></label>
   <template v-if="form.kind === 'BUY_X_GET_Y'"><label>{{ tr('購買件數 X') }}<input v-model.number="form.buy" type="number" min="1" max="20" required></label><label>{{ tr('贈送件數 Y') }}<input v-model.number="form.get" type="number" min="1" max="20" required></label></template>
   <label v-if="form.kind === 'BUNDLE'">{{ tr('組合商品 UUID（每行一筆，2–10 種商品）') }}<textarea v-model="bundleIds" rows="4" required /></label>
  </div>
  <section v-if="['TIERED', 'MULTI_BUY'].includes(form.kind)"><h3>{{ tr('優惠級距') }}</h3><p>{{ tr('{value}門檻與折抵須依序遞增。', { value: toDisplayString(form.kind === 'MULTI_BUY' ? tr('件數 2–100、折抵 1–99%。') : tr('門檻與折抵單位為元，折抵須小於門檻。')) }) }}</p><div v-for="(tier, i) in form.tiers" :key="i" class="row-inputs"><label>{{ tr('第 {value} 級門檻', { value: toDisplayString(i + 1) }) }}<input v-model.number="tier.threshold" type="number" min="1" required></label><label>{{ tr('第 {value} 級折抵', { value: toDisplayString(i + 1) }) }}<input v-model.number="tier.value" type="number" min="1" required></label><button type="button" @click="form.tiers?.splice(i, 1)">{{ tr('移除級距 {value}', { value: toDisplayString(i + 1) }) }}</button></div><button type="button" :disabled="(form.tiers?.length || 0) >= 10" @click="(form.tiers ||= []).push({ threshold: 0, value: 0 })">{{ tr('新增級距') }}</button></section>
  <section v-if="form.kind === 'SALE_PRICE'"><h3>{{ tr('特價 SKU') }}</h3><p>{{ tr('必須低於原價，伺服器會重新核對；最多 200 筆。') }}</p><div v-for="(sale, i) in form.salePrices" :key="i" class="row-inputs"><label>{{ tr('第 {value} 筆 SKU UUID', { value: toDisplayString(i + 1) }) }}<input v-model="sale.skuId" required></label><label>{{ tr('特價（元）') }}<input v-model.number="sale.priceTwd" type="number" min="1" max="99999999" required></label><button type="button" @click="form.salePrices?.splice(i, 1)">{{ tr('移除特價 {value}', { value: toDisplayString(i + 1) }) }}</button></div><button type="button" :disabled="(form.salePrices?.length || 0) >= 200" @click="(form.salePrices ||= []).push({ skuId: '', priceTwd: 1 })">{{ tr('新增特價 SKU') }}</button></section>
  <section><h3>{{ tr('適用與排除對象') }}</h3><p>{{ tr('UUID 每行一筆；適用對象全部留空代表全站，排除優先。') }}</p><div class="fields"><label v-for="f in targetFields" :key="f.key">{{ tr('{value}（最多 {max} 筆）', { value: toDisplayString(tr(f.label)), max: toDisplayString(f.max) }) }}<textarea v-model="targets[f.key]" rows="3" /></label></div>
   <div class="row-inputs"><label>{{ tr('公開商品搜尋（草稿商品請直接填 ID）') }}<input v-model="query" type="search"></label><button type="button" :disabled="searching" @click="search">{{ searching ? tr('搜尋中…') : tr('搜尋商品') }}</button></div><p v-if="searchError" role="alert">{{ searchError }}</p><ul class="search-results"><li v-for="p in products" :key="p.id"><strong>{{ p.title }}</strong><p>{{ tr('商品 UUID：{id}', { id: toDisplayString(p.id) }) }} <button type="button" @click="addTarget('productIds', p.id)">{{ tr('加入適用商品') }}</button><button v-if="form.kind === 'BUNDLE'" type="button" @click="bundleIds = splitIds(bundleIds + '\n' + p.id).join('\n')">{{ tr('加入組合') }}</button></p><ul><li v-for="s in p.skus" :key="s.id">{{ tr('{value} · {priceTwd} · SKU：{id}', { value: toDisplayString(s.label), priceTwd: toDisplayString(money(s.priceTwd)), id: toDisplayString(s.id) }) }} <button type="button" @click="addTarget('skuIds', s.id)">{{ tr('加入適用 SKU') }}</button><button v-if="form.kind === 'SALE_PRICE'" type="button" @click="(form.salePrices ||= []).push({ skuId: s.id, priceTwd: Math.max(1, s.priceTwd - 1) })">{{ tr('加入特價 SKU') }}</button></li></ul></li></ul>
  </section>
  <h3>{{ tr('門檻與限制') }}</h3><p>{{ tr('可選上限留空代表不限制。') }}</p><div class="fields"><label>{{ tr('最低消費（元）') }}<input v-model.number="form.minSubtotalTwd" type="number" min="0" max="99999999" step="1"></label><label>{{ tr('疊加優先順序（越小越先）') }}<input v-model.number="form.priority" type="number" min="0" max="10000" step="1"></label><label v-for="l in limits" :key="l.key">{{ tr(l.label) }}<input v-model.number="form[l.key]" type="number" min="1" :max="l.max" step="1"></label><label class="check"><input v-model="form.stackable" type="checkbox">{{ tr('可與其他可疊加優惠併用') }}</label>
   <template v-if="form.triggerMode === 'CLAIM'"><label>{{ tr('發券上限') }}<input v-model.number="form.issueLimit" type="number" min="1" max="10000000" step="1"></label><label>{{ tr('領券有效天數（1–365，可留空）') }}<input v-model.number="form.couponValidDays" type="number" min="1" max="365" step="1"></label></template>
   <label v-if="form.triggerMode === 'CODE' && !initial">{{ tr('初始優惠碼（每行一筆，最多 20 筆）') }}<textarea v-model="codes" rows="4" required /></label>
  </div><div class="actions"><button type="submit">{{ tr('儲存草稿／修改') }}</button><button type="button" @click="emit('cancel')">{{ tr("取消編輯") }}</button></div>
 </fieldset>
</form></template>
<style scoped>.promotion-form{margin:20px 0;overflow-wrap:anywhere}fieldset{border:1px solid #e3e5ec;border-radius:12px;padding:18px;min-width:0}legend{float:none;width:auto;font-size:20px}h3{font-size:18px;margin:20px 0 12px}.fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:14px}label{display:flex;flex-direction:column;gap:6px;font-size:14px}input,select,textarea{font:inherit;border:1px solid #cbd0dc;border-radius:6px;padding:8px;min-width:0;width:100%;box-sizing:border-box}.row-inputs,.actions{display:flex;flex-wrap:wrap;align-items:end;gap:10px;margin:12px 0}.row-inputs label{flex:1;min-width:150px}.check{flex-direction:row;align-items:center}.check input{width:auto}.search-results{max-height:400px;overflow:auto;padding-left:20px}button{font:inherit;border:1px solid #cbd0dc;border-radius:6px;padding:8px 12px;background:#f5f6fa;color:#1b1f3b;white-space:normal}button:disabled{opacity:.55}button[type=submit]{background:#1b1f3b;color:#fff}</style>
