<script setup lang="ts">
import { uiLocale, tr } from '@/i18n'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { CustomerApiError, getCustomer } from '@/api/customer'
import { useCustomerStore } from '@/stores/customer'
import { inbox, markRead, preferences, savePreferences, type Notice, type Preferences } from '@/api/engagement'
import { unreadCount, setUnread } from './useNotices'
import { readAllNotifications } from '@/api/notify'
import { CATEGORY_LABELS, CHANNEL_LABELS, NOTIFY_CATEGORIES, NOTIFY_CHANNELS, newestNoticeBefore, preferenceGrid, preferenceLocked, type ChannelPreference } from '@/utils/notify'
import { noticeLabel, noticeMessage } from '@/utils/inboxDisplay'
import PushDevices from './PushDevices.vue'
const router = useRouter()
const customer = useCustomerStore(), owner = customer.profile?.id
const PAGE = 20
const items = ref<Notice[]>([]), total = ref(0), page = ref(1), onlyUnread = ref(false), loading = ref(false), error = ref('')
async function load(p = page.value) {
  if (loading.value || reading.value) return
  loading.value = true; error.value = ''
  try { const r = await inbox(p, PAGE, onlyUnread.value); items.value = r.items; total.value = r.total; page.value = r.page; setUnread(r.unread) }
  catch (e) { error.value = e instanceof Error ? e.message : tr('通知暫時無法載入') }
  finally { loading.value = false }
}
function target(n: Notice) {
  if (n.productId) return '/shop/products/' + n.productId
  if (n.preorderOrderId) return '/shop/preorder-orders'
  if (n.orderId) return '/shop/my-orders'
  return null
}
async function open(n: Notice) {
  if (reading.value || readPending.value) return
  if (!n.readAt) { try { setUnread((await markRead({ ids: [n.id] })).unread); n.readAt = new Date().toISOString() } catch { /* 標記失敗不阻擋查看 */ } }
  const to = target(n); if (to) await router.push(to)
}
const readPending = shallowRef<{ requestId: string; before: string }>(), reading = ref(false), readMsg = ref('')
async function readAll() {
  if (reading.value || loading.value) return
  if (!readPending.value) {
    const before = newestNoticeBefore(items.value)
    if (!before) return
    readPending.value = Object.freeze({ requestId: crypto.randomUUID(), before })
  }
  reading.value = true; readMsg.value = ''
  try {
    if (!owner || (await getCustomer()).id !== owner) throw new CustomerApiError(401, tr('登入會員已變更，請重新載入後核對通知。'))
    const result = await readAllNotifications(readPending.value)
    if (!Number.isFinite(result?.unread) || !Number.isFinite(result?.updated)) throw new Error(tr('無法確認標記結果'))
    setUnread(result.unread)
    readPending.value = undefined; readMsg.value = tr('已標記本次載入時間以前的通知。')
  } catch (e) {
    if (e instanceof CustomerApiError && [400,401,403,404,409,422].includes(e.status)) { readPending.value = undefined; readMsg.value = e.message }
    else readMsg.value = tr('結果未確認，請重試原操作。會保留同一操作編號與截止時間；重新整理前請先核對通知。')
  } finally { reading.value = false }
  if (!readPending.value) await load(1)
}
onBeforeRouteLeave(() => !reading.value && (!readPending.value || window.confirm(tr('標記結果未確認，離開將遺失原操作編號。確定離開？'))))
const guardUnload = (e: BeforeUnloadEvent) => { if (readPending.value) { e.preventDefault(); e.returnValue = '' } }
window.addEventListener('beforeunload', guardUnload)
onBeforeUnmount(() => window.removeEventListener('beforeunload', guardUnload))
const time = (v: string) => new Date(v).toLocaleString(uiLocale(), { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })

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
onMounted(() => { void load(1); void loadPref() })
</script>
<template>
  <section class="shop-panel">
    <h1>{{ tr('通知') }}</h1>
    <div class="bar">
      <label class="shop-check"><input v-model="onlyUnread" type="checkbox" :disabled="loading || reading" @change="load(1)"> {{ tr('只看未讀') }}</label>
      <button type="button" class="link" :disabled="reading || loading || (!readPending && (!items.length || !unreadCount))" @click="readAll">{{ reading ? tr('標記中…') : readPending ? tr('重試原標記操作') : tr('全部標為已讀') }}</button>
    </div>
    <p v-if="readMsg" role="status">{{ readMsg }}</p>
    <p v-if="loading && !items.length" role="status">{{ tr('正在載入通知…') }}</p>
    <div v-else-if="error" class="shop-error" role="alert">{{ error }} <button class="shop-button" @click="load()">{{ tr('重新載入') }}</button></div>
    <div v-else-if="!items.length" class="shop-empty">{{ onlyUnread ? tr('沒有未讀通知。') : tr('目前沒有通知。訂單狀態與你設定的商品提醒會出現在這裡。') }}</div>
    <ul v-else class="notice-list">
      <li v-for="n in items" :key="n.id" :class="{ unread: !n.readAt }">
        <button type="button" :disabled="reading || !!readPending" @click="open(n)">
          <span class="cat">{{ tr(noticeLabel(n.kind, n.category)) }}</span>
          <span class="t">{{ n.title }}<span v-if="!n.readAt" class="visually-hidden">{{ tr('（未讀）') }}</span></span>
          <span class="m">{{ customer.profile?.sharedDemo && n.kind.startsWith('SECURITY_') ? tr('共用展示帳號已隱藏裝置資訊。') : noticeMessage(n.kind, n.message) }}</span>
          <time :datetime="n.createdAt">{{ time(n.createdAt) }}</time>
        </button>
      </li>
    </ul>
    <nav v-if="total > PAGE" class="pager" :aria-label="tr('通知分頁')">
      <button type="button" :disabled="page <= 1 || loading || reading" @click="load(page - 1)">{{ tr('上一頁') }}</button>
      <span>{{ page }} / {{ Math.ceil(total / PAGE) }}</span>
      <button type="button" :disabled="page * PAGE >= total || loading || reading" @click="load(page + 1)">{{ tr('下一頁') }}</button>
    </nav>
  </section>

  <section class="shop-panel" aria-labelledby="pref-title">
    <h2 id="pref-title">{{ tr('通知設定') }}</h2>
    <p class="muted">{{ tr('現貨與預購訂單的站內通知固定開啟。促銷預設關閉，可自行選擇。推播派送目前只有模擬，不會實際送出。') }}</p>
    <p v-if="prefErr" class="shop-error" role="alert">{{ prefErr }}</p>
    <button v-if="!pref" type="button" class="link" :disabled="prefLoading" @click="loadPref(true)">{{ prefLoading ? tr('載入中…') : tr('重新載入通知設定（保留編輯）') }}</button>
    <form v-if="draft.length" @submit.prevent="savePref">
      <div class="grid-scroll"><table><caption class="visually-hidden">{{ tr('通知類別與通道偏好') }}</caption><thead><tr><th scope="col">{{ tr('類別') }}</th><th v-for="c in NOTIFY_CHANNELS" :key="c" scope="col">{{ tr(CHANNEL_LABELS[c]) }}</th></tr></thead><tbody><tr v-for="row in gridRows" :key="row.category"><th scope="row">{{ tr(CATEGORY_LABELS[row.category]) }}</th><td v-for="cell in row.cells" :key="cell.channel"><input v-model="cell.enabled" type="checkbox" :aria-label="tr(CATEGORY_LABELS[row.category]) + ' ' + tr(CHANNEL_LABELS[cell.channel])" :disabled="prefSaving || prefLoading || preferenceLocked(cell.category, cell.channel)"><span v-if="preferenceLocked(cell.category, cell.channel)" class="visually-hidden">{{ tr('固定開啟') }}</span></td></tr></tbody></table></div>
      <p v-if="emailSelected && pref && !pref.emailVerified" class="warn">{{ tr('你的 Email 尚未驗證，驗證後才會寄出。') }}<router-link to="/shop/account">{{ tr('前往會員資料 →') }}</router-link></p>
      <p v-if="pref && !pref.emailDeliveryActive" class="warn">{{ tr('目前 Email 不會實際寄出。') }}</p>
      <button class="shop-button" :disabled="prefSaving || prefLoading || !pref">{{ prefSaving ? tr('儲存中…') : tr('儲存設定') }}</button>
      <p v-if="prefMsg" class="shop-success" role="status">{{ prefMsg }}</p>
    </form>
  </section>
  <PushDevices />
</template>
<style scoped>
.bar { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.grid-scroll { overflow-x: auto; } table { width: 100%; border-collapse: collapse; margin: 12px 0; } th, td { padding: 10px; border-bottom: 1px solid #e3e5ec; text-align: center; } input[type=checkbox] { width: 20px; height: 20px; }
.link { background: none; border: 0; color: #1d4ed8; cursor: pointer; text-decoration: underline; min-height: 40px; }
.link:disabled { color: #9ca0ad; cursor: default; text-decoration: none; }
.notice-list { list-style: none; padding: 0; margin: 12px 0 0; display: grid; gap: 8px; }
.notice-list button { width: 100%; text-align: left; display: grid; grid-template-columns: auto 1fr auto; grid-template-areas: "cat t time" "m m m"; gap: 4px 10px; background: #fff; border: 1px solid #e3e5ec; border-radius: 12px; padding: 12px; cursor: pointer; color: #2b2e38; }
.notice-list button:focus-visible { outline: 3px solid #1d4ed8; outline-offset: 2px; }
.unread button { border-color: #fdba74; background: #fffaf5; }
.unread .t { font-weight: 900; }
.cat { grid-area: cat; font-size: 12px; background: #eceef4; border-radius: 999px; padding: 2px 8px; align-self: center; }
.t { grid-area: t; }
.m { grid-area: m; font-size: 14px; color: #4b5060; }
time { grid-area: time; font-size: 12px; color: #6b7080; }
.muted { color: #4b5060; font-size: 14px; }
.warn { font-size: 14px; color: #92400e; background: #fef3c7; border-radius: 8px; padding: 6px 10px; }
.pager { display: flex; gap: 12px; align-items: center; justify-content: center; margin-top: 16px; }
.pager button { min-height: 40px; padding: 0 14px; }
</style>
