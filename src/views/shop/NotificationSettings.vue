<script setup lang="ts">
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import { tr } from '@/i18n'
import { computed, onMounted, ref } from 'vue'
import { CustomerApiError } from '@/api/customer'
import { preferences, savePreferences, type Preferences } from '@/api/engagement'
import { CATEGORY_LABELS, CHANNEL_LABELS, NOTIFY_CATEGORIES, NOTIFY_CHANNELS, preferenceGrid, preferenceLocked, type ChannelPreference } from '@/utils/notify'
import PushDevices from './PushDevices.vue'
const pref = ref<Preferences>(), prefSaving = ref(false), prefMsg = ref(''), prefErr = ref('')
const draft = ref<ChannelPreference[]>([]), prefLoading = ref(false)
const gridRows = computed(() => NOTIFY_CATEGORIES.map(category => ({ category, cells: draft.value.filter(c => c.category === category) })))
const emailSelected = computed(() => draft.value.some(c => c.channel === 'EMAIL' && c.enabled))
async function loadPref(keepEdits = false) {
  if (prefLoading.value) return
  prefLoading.value = true
  try { const p = await preferences(); pref.value = p; if (!keepEdits || !draft.value.length) draft.value = preferenceGrid(p.channels, p) }
  catch (e) { pref.value = undefined; prefErr.value = e instanceof Error ? e.message : tr('通知設定暫時無法載入') }
  finally { prefLoading.value = false }
}
async function savePref() {
  if (!pref.value || prefSaving.value || prefLoading.value) return
  prefSaving.value = true; prefMsg.value = ''; prefErr.value = ''
  const body = { channels: preferenceGrid(draft.value), expectedVersion: pref.value.version }
  try { pref.value = await savePreferences(body); draft.value = preferenceGrid(pref.value.channels, pref.value); prefMsg.value = tr('通知設定已儲存。') }
  catch (e) {
    if (e instanceof CustomerApiError && e.status === 409) { pref.value = undefined; await loadPref(true); prefErr.value = pref.value ? tr('設定已在其他裝置變更，已載入最新版本並保留你的編輯。請確認後再次按儲存。') : tr('設定衝突，最新版本讀取失敗；已保留你的編輯，請先重新載入。') }
    else prefErr.value = e instanceof Error ? e.message : tr('儲存失敗，請稍後再試')
  } finally { prefSaving.value = false }
}
onMounted(() => { void loadPref() })
</script>
<template>
 <div class="notice-settings">
  <router-link to="/shop/notifications">← {{ tr('通知中心') }}</router-link>
  <section class="shop-panel" aria-labelledby="pref-title">
    <h1 id="pref-title">{{ tr('通知設定') }}</h1>
    <p class="muted">{{ tr('現貨與預購訂單的站內通知固定開啟。促銷預設關閉，可自行選擇。推播派送目前只有模擬，不會實際送出。') }}</p>
    <p v-if="prefErr" class="shop-error" role="alert">{{ prefErr }}</p>
    <button v-if="!pref" type="button" class="link" :disabled="prefLoading" @click="loadPref(true)"><LoadingSkeleton v-if="prefLoading" inline /><template v-else>{{ tr('重新載入通知設定（保留編輯）') }}</template></button>
    <form v-if="draft.length" @submit.prevent="savePref">
      <div class="grid-scroll"><table><caption class="visually-hidden">{{ tr('通知類別與通道偏好') }}</caption><thead><tr><th scope="col">{{ tr('類別') }}</th><th v-for="c in NOTIFY_CHANNELS" :key="c" scope="col">{{ tr(CHANNEL_LABELS[c]) }}</th></tr></thead><tbody><tr v-for="row in gridRows" :key="row.category"><th scope="row">{{ tr(CATEGORY_LABELS[row.category]) }}</th><td v-for="cell in row.cells" :key="cell.channel"><input v-model="cell.enabled" type="checkbox" :aria-label="tr(CATEGORY_LABELS[row.category]) + ' ' + tr(CHANNEL_LABELS[cell.channel])" :disabled="prefSaving || prefLoading || preferenceLocked(cell.category, cell.channel)"><span v-if="preferenceLocked(cell.category, cell.channel)" class="visually-hidden">{{ tr('固定開啟') }}</span></td></tr></tbody></table></div>
      <p v-if="emailSelected && pref && !pref.emailVerified" class="warn">{{ tr('你的 Email 尚未驗證，驗證後才會寄出。') }}<router-link to="/shop/account">{{ tr('前往會員資料 →') }}</router-link></p>
      <p v-if="pref && !pref.emailDeliveryActive" class="warn">{{ tr('目前 Email 不會實際寄出。') }}</p>
      <button class="shop-button" :disabled="prefSaving || prefLoading || !pref">{{ prefSaving ? tr('儲存中…') : tr('儲存設定') }}</button>
      <p v-if="prefMsg" class="shop-success" role="status">{{ prefMsg }}</p>
    </form>
  </section>
  <PushDevices />
 </div>
</template>
<style scoped>
.notice-settings { max-width: 880px; margin: 16px auto; }
.notice-settings > :deep(.shop-panel) { max-width: none; }
.notice-settings > a { display: inline-flex; min-height: 44px; align-items: center; }
.notice-settings h1 { margin-bottom: 12px; }
.notice-settings .link { background: none; border: 0; color: var(--blue); min-height:44px; }
.grid-scroll { overflow-x: auto; } table { width: 100%; border-collapse: collapse; margin: 12px 0; } th, td { padding: 10px; border-bottom: 1px solid #e3e5ec; text-align: center; } input[type=checkbox] { width: 20px; height: 20px; }
.warn { color: var(--orange-ink); }
@media (max-width: 500px) { th, td { padding: 9px 3px; font-size: 13px; } }
</style>
