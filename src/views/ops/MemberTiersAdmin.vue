<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import { isMaintenanceError } from '@/utils/maintenance'
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'

import { computed, onMounted, ref } from 'vue'
import { useUserInfoStore } from '@/stores/userInfo'
import { createTier, memberTiers, updateTier, type TierView, type TierWrite } from '@/api/loyalty'
import { loyaltyFailure, loyaltyStatus, tierWriteError } from '@/utils/loyalty'
import { money } from '@/api/catalog'
const user = useUserInfoStore(), has = (code: string) => user.permissions.some(p => (p.code || p.name) === code)
const rows = ref<TierView[]>([]), busy = ref(false), ready = ref(false), error = ref(''), notice = ref(''), uncertain = ref(false)
const target = ref(''), form = ref<TierWrite>()
const maySave = computed(() => has(target.value ? 'tiers.update' : 'tiers.create'))
async function read() { ready.value = false; rows.value = await memberTiers(); ready.value = true }
async function load() {
 if (busy.value) return
 busy.value = true; error.value = ''; form.value = undefined
 try { await read(); uncertain.value = false } catch (e) { error.value = loyaltyFailure(e) } finally { busy.value = false }
}
function edit(t?: TierView) {
 if (busy.value || uncertain.value || !ready.value || !has(t ? 'tiers.update' : 'tiers.create')) return
 target.value = t?.id || ''
 form.value = t ? { code: t.code, name: t.name, rank: t.rank, thresholdTwd: t.thresholdTwd, pointRateBp: t.pointRateBp, birthdayPoints: t.birthdayPoints, benefits: t.benefits, enabled: t.enabled, expectedVersion: t.version }
  : { code: '', name: '', rank: 0, thresholdTwd: 0, pointRateBp: 0, birthdayPoints: 0, benefits: '', enabled: true }
 error.value = ''; notice.value = ''
}
async function save() {
 if (busy.value || uncertain.value || !ready.value || !form.value || !maySave.value) return
 const body: TierWrite = { ...form.value, name: form.value.name.trim(), code: form.value.code.trim() }
 const invalid = tierWriteError(body)
 if (invalid) { error.value = invalid; return }
 busy.value = true; error.value = ''; notice.value = ''
 try {
  if (target.value) await updateTier(target.value, body); else await createTier(body)
  form.value = undefined; notice.value = tr('會員等級已儲存。')
  try { await read() } catch { error.value = tr('儲存已確認，但清單讀取失敗，請重新載入。') }
 } catch (e) {
  if (isMaintenanceError(e)) { error.value = tr('系統維護中，尚未儲存；輸入內容已保留，請稍後再儲存。'); return }
  const status = loyaltyStatus(e)
  error.value = loyaltyFailure(e)
  if (status === 409) { form.value = undefined; ready.value = false; error.value += tr(' 請重新載入後，明確開啟新版等級再編輯。') }
  else if (!status || status >= 500) { uncertain.value = true; error.value = tr('儲存結果未確認，請重新載入清單核對等級代碼、內容與版本後再編輯。此操作沒有 requestId，不會自動重送。') }
 } finally { busy.value = false }
}
onMounted(load)
</script>
<template><section class="card tiers-admin"><div class="card-body"><nav class="actions" :aria-label="tr('會員管理')"><router-link v-if="has('members.list')" to="/admin/members">{{ tr('會員列表') }}</router-link><router-link v-if="has('members.segments')" to="/admin/members/segments">{{ tr('會員分群') }}</router-link></nav><h1>{{ tr('會員等級設定') }}</h1><p>{{ tr('依近 365 天淨消費評估。順位越高等級越高；升級即生效，降級於效期到期後由排程處理。') }}</p><p v-if="error" class="error" role="alert">{{ error }}</p><p v-if="notice" class="success" role="status">{{ notice }}</p><p v-if="busy" role="status">{{ tr('處理中…') }}</p><div class="actions"><button :disabled="busy" @click="load">{{ tr("重新載入") }}</button><button v-if="has('tiers.create')" :disabled="busy || !ready || uncertain" @click="edit()">{{ tr('新增等級') }}</button></div>
 <div v-if="ready" class="table-scroll"><table><thead><tr><th>{{ tr('等級／代碼') }}</th><th>{{ tr('順位') }}</th><th>{{ tr('消費門檻') }}</th><th>{{ tr('回饋') }}</th><th>{{ tr('生日禮') }}</th><th>{{ tr('權益') }}</th><th>{{ tr('狀態／版本') }}</th><th>{{ tr('操作') }}</th></tr></thead><tbody><tr v-for="t in rows" :key="t.id"><td>{{ t.name }}<br>{{ t.code }}</td><td>{{ t.rank }}</td><td>{{ money(t.thresholdTwd) }}</td><td>{{ t.pointRateBp / 100 }}%</td><td>{{ tr('{birthdayPoints} 點', { birthdayPoints: toDisplayString(t.birthdayPoints) }) }}</td><td class="benefits">{{ t.benefits || '—' }}</td><td>{{ tr('{value}／{version}', { value: toDisplayString(t.enabled ? tr('啟用') : tr('停用')), version: toDisplayString(t.version) }) }}</td><td><button v-if="has('tiers.update')" :disabled="busy || uncertain" @click="edit(t)">{{ tr("編輯") }}</button></td></tr><tr v-if="!rows.length"><td colspan="8"><EmptyState compact>{{ tr('尚未建立等級。') }}</EmptyState></td></tr></tbody></table></div>
 <form v-if="form" @submit.prevent="save"><fieldset :disabled="busy || uncertain || !ready || !maySave"><legend>{{ target ? tr('編輯等級') : tr('新增等級') }}</legend><p v-if="form.expectedVersion">{{ tr('目前編輯版本：{expectedVersion}', { expectedVersion: toDisplayString(form.expectedVersion) }) }}</p><div class="fields"><label>{{ tr('代碼') }}<input v-model="form.code" pattern="[A-Z][A-Z0-9_]{1,23}" maxlength="24" required></label><label>{{ tr('名稱') }}<input v-model="form.name" maxlength="40" required></label><label>{{ tr('順位（0–100，不可重複）') }}<input v-model.number="form.rank" type="number" min="0" max="100" step="1" required></label><label>{{ tr('近 365 天淨消費門檻（元）') }}<input v-model.number="form.thresholdTwd" type="number" min="0" step="1" required></label><label>{{ tr('回饋基點（100＝1%，最多 2000）') }}<input v-model.number="form.pointRateBp" type="number" min="0" max="2000" step="1" required></label><label>{{ tr('生日禮點數') }}<input v-model.number="form.birthdayPoints" type="number" min="0" max="100000" step="1" required></label><label>{{ tr('權益說明') }}<textarea v-model="form.benefits" maxlength="500" rows="4" /></label><label class="check"><input v-model="form.enabled" type="checkbox">{{ tr('啟用等級') }}</label></div><div class="actions"><button type="submit">{{ tr('儲存等級') }}</button><button type="button" @click="form = undefined">{{ tr("取消") }}</button></div></fieldset></form>
</div></section></template>
<style scoped>.tiers-admin{min-width:0;overflow-wrap:anywhere}h1{font-size:26px}.actions{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin:16px 0}.table-scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:12px;border-bottom:1px solid #e3e5ec;min-width:100px;vertical-align:top}.benefits{white-space:pre-wrap}fieldset{border:1px solid #e3e5ec;border-radius:12px;padding:18px;margin-top:24px;min-width:0}legend{float:none;width:auto;font-size:20px}.fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr));gap:16px}label{display:flex;flex-direction:column;gap:6px;font-size:14px}input,select,textarea{font:inherit;padding:8px;border:1px solid #cbd0dc;border-radius:6px;box-sizing:border-box;max-width:100%;min-width:0}.check{flex-direction:row;align-items:center}button{font:inherit;border:1px solid #cbd0dc;border-radius:6px;padding:8px 12px;background:#f5f6fa;color:#1b1f3b}button:disabled{opacity:.55}.error{color:#b42318}.success{color:#146c43}</style>
