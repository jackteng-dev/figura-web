<script setup lang="ts">
import { uiLocale, tr } from '@/i18n'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRouter } from 'vue-router'
import { CustomerApiError, getCustomer } from '@/api/customer'
import { useCustomerStore } from '@/stores/customer'
import { inbox, markRead, type Notice, type InboxGroup } from '@/api/engagement'
import { unreadCount, setUnread } from './useNotices'
import { readAllNotifications } from '@/api/notify'
import { newestNoticeBefore } from '@/utils/notify'
import { noticeLabel, noticeMessage, noticePeriod, noticeTarget } from '@/utils/inboxDisplay'

const props = defineProps<{ compact?: boolean }>()
const emit = defineEmits<{ lock: [value: boolean] }>()
const router = useRouter()
const customer = useCustomerStore(), owner = customer.profile?.id
const shared = computed(() => customer.profile?.sharedDemo)
const groups: Record<InboxGroup, string> = {
  ALL: '全部', ORDERS: '訂單物流', PRODUCT: '商品提醒', OFFERS: '優惠活動', SECURITY: '帳號安全',
}
const shortNames: Record<InboxGroup, string> = {
  ALL: '全部', ORDERS: '訂單', PRODUCT: '商品', OFFERS: '優惠', SECURITY: '安全',
}
const group = ref<InboxGroup>('ALL')
const available = computed(() => (Object.keys(groups) as InboxGroup[]).filter(k => k !== 'SECURITY' || !shared.value))
const size = props.compact ? 4 : 15
const items = ref<Notice[]>([]), total = ref(0), page = ref(1), onlyUnread = ref(false)
const requestedPage = ref(1)
const loading = ref(false), error = ref(''), start = ref<HTMLElement>()
const now = ref(new Date())
const periods = computed(() => {
  const days = new Map<string, Notice[]>()
  for (const item of items.value) {
    const key = props.compact ? '' : noticePeriod(item.createdAt, now.value)
    if (!days.has(key)) days.set(key, [])
    days.get(key)!.push(item)
  }
  return days
})
function when(timestamp: string) {
  const date = new Date(timestamp)
  const minutes = Math.floor((now.value.getTime() - date.getTime()) / 60000)
  const fmt = new Intl.RelativeTimeFormat(uiLocale(), { numeric: 'auto' })
  if (minutes === 0) return tr('剛剛')
  if (minutes > 0 && minutes < 60) return fmt.format(-minutes, 'minute')
  if (minutes >= 60 && noticePeriod(timestamp, now.value) === '今天') return fmt.format(-Math.floor(minutes / 60), 'hour')
  return date.toLocaleString(uiLocale(), { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', year: date.getFullYear() === now.value.getFullYear() ? undefined : 'numeric' })
}
const readPending = shallowRef<{ requestId: string; before: string }>(), reading = ref(false), readMsg = ref('')
const busy = computed(() => loading.value || reading.value || !!readPending.value)
const current = () => !!owner && customer.profile?.id === owner && !disposed
let disposed = false
async function load(p = page.value) {
  if (busy.value || !current()) return
  requestedPage.value = p
  loading.value = true; error.value = ''
  try {
    let result = await inbox(p, size, onlyUnread.value, group.value)
    if (!result.items.length && p > 1) result = await inbox(1, size, onlyUnread.value, group.value)
    if (!current()) return
    // Never project device details on a shared account, even during a staggered rollout.
    if (shared.value && result.items.some(n => n.kind.startsWith('SECURITY_') || n.category === 'SECURITY')) {
      throw new Error(tr('通知暫時無法載入'))
    }
    items.value = result.items; total.value = result.total; page.value = result.page
    now.value = new Date(); setUnread(result.unread)
  } catch (e) {
    items.value = []; total.value = 0
    error.value = e instanceof Error ? e.message : tr('通知暫時無法載入')
  } finally { loading.value = false }
}
async function change(next: InboxGroup, p = 1) {
  if (busy.value) return
  const paginating = p !== page.value
  group.value = next; readMsg.value = ''
  await load(p)
  if (paginating) { start.value?.focus({ preventScroll: true }); start.value?.scrollIntoView({ block: 'start' }) }
}
async function open(n: Notice) {
  if (busy.value || !current()) return
  const to = noticeTarget(n)
  if (!n.readAt) {
    reading.value = true; readMsg.value = ''
    try {
      const result = await markRead({ ids: [n.id] })
      if (!current()) return
      setUnread(result.unread); n.readAt = new Date().toISOString()
    } catch { readMsg.value = tr('無法確認標記結果') }
    finally { reading.value = false }
  }
  if (!current()) return
  if (to) await router.push(to)
  else if (onlyUnread.value) await load()
}
async function readAll() {
  if (reading.value || loading.value) return
  if (!readPending.value) {
    const before = newestNoticeBefore(items.value)
    if (!before) return
    readPending.value = Object.freeze({ requestId: crypto.randomUUID(), before })
  }
  emit('lock', true)
  reading.value = true; readMsg.value = ''
  try {
    if (!owner || (await getCustomer()).id !== owner) throw new CustomerApiError(401, tr('登入會員已變更，請重新載入後核對通知。'))
    const result = await readAllNotifications(readPending.value)
    if (!Number.isFinite(result?.unread) || !Number.isFinite(result?.updated)) throw new Error(tr('無法確認標記結果'))
    if (!current()) return
    setUnread(result.unread)
    readPending.value = undefined; readMsg.value = tr('已標記本次載入時間以前的通知。')
  } catch (e) {
    if (e instanceof CustomerApiError && [400,401,403,404,409,422].includes(e.status)) { readPending.value = undefined; readMsg.value = e.message }
    else readMsg.value = tr('結果未確認，請重試原操作。會保留同一操作編號與截止時間；重新整理前請先核對通知。')
  } finally { reading.value = false }
  if (!readPending.value) { emit('lock', false); await load(1) }
}
const canLeave = () => !reading.value && (!readPending.value || window.confirm(tr('標記結果未確認，離開將遺失原操作編號。確定離開？')))
defineExpose({ canLeave })
onBeforeRouteLeave(canLeave)
onBeforeRouteUpdate(() => !props.compact || canLeave())
const guardUnload = (e: BeforeUnloadEvent) => { if (readPending.value) { e.preventDefault(); e.returnValue = '' } }
window.addEventListener('beforeunload', guardUnload)
onBeforeUnmount(() => window.removeEventListener('beforeunload', guardUnload))
let clock: ReturnType<typeof setInterval>
void load(1)
onMounted(() => {
  clock = setInterval(() => { now.value = new Date() }, 60000)
})
onBeforeUnmount(() => { disposed = true; clearInterval(clock) })
</script>

<template>
  <section ref="start" class="inbox" :class="{ compact }" tabindex="-1" :aria-label="tr('通知中心')">
    <div class="inbox-heading">
      <component :is="compact ? 'h2' : 'h1'">{{ tr('通知中心') }}</component>
      <router-link v-if="!compact" to="/shop/notifications/settings" class="settings">
        <i class="bi bi-sliders" aria-hidden="true"></i>{{ tr('通知設定') }}
      </router-link>
      <button v-else-if="unreadCount || readPending" class="text-action" :disabled="reading || loading || !items.length" @click="readAll">
        {{ readPending ? tr('重試原標記操作') : tr('全部標為已讀') }}
      </button>
    </div>
    <div v-if="!compact" class="groups" role="group" :aria-label="tr('通知分類')">
      <button v-for="key in available" :key="key" type="button" :aria-label="key === 'ALL' && unreadCount ? tr(groups[key]) + tr('，未讀') + unreadCount + tr('則') : tr(groups[key])" :aria-pressed="group === key" :disabled="busy" @click="change(key)">
        <span class="full">{{ tr(groups[key]) }}</span><span class="short">{{ tr(shortNames[key]) }}</span><span class="group-badge" v-if="key === 'ALL' && unreadCount">{{ unreadCount }}</span>
      </button>
    </div>
    <div v-if="!compact" class="toolbar">
      <label><input v-model="onlyUnread" type="checkbox" :disabled="busy" @change="change(group)"> {{ tr('只看未讀') }}</label>
      <button v-if="group === 'ALL' && page === 1 && (unreadCount || readPending)" type="button" class="text-action" :disabled="reading || loading || !items.length" @click="readAll">
        {{ reading ? tr('標記中…') : readPending ? tr('重試原標記操作') : tr('全部標為已讀') }}
      </button>
    </div>
    <div v-if="compact && loading" class="preview-loading" role="status">
      <div class="placeholders" aria-hidden="true">
        <div v-for="row in size" :key="row"><span></span></div>
      </div>
      <span class="loading-label">{{ tr('正在載入通知…') }}</span>
    </div>
    <div v-else class="feed-content">
      <p v-if="readMsg" class="status" role="status">{{ readMsg }}</p>
      <p v-if="loading" :class="items.length ? 'visually-hidden' : 'status'" role="status">{{ tr('正在載入通知…') }}</p>
      <div v-else-if="error" class="shop-error" role="alert">{{ error }} <button class="text-action" @click="load(requestedPage)">{{ tr('重新載入') }}</button></div>
      <div v-else-if="!items.length" class="nothing">
        <i class="bi bi-bell" aria-hidden="true"></i>
        <strong>{{ onlyUnread ? tr('沒有未讀通知。') : tr('目前沒有通知') }}</strong>
        <p v-if="!onlyUnread && group === 'ALL'">{{ tr('訂單進度和你訂閱的商品提醒會顯示在這裡。') }}</p>
        <router-link v-if="!compact && group === 'ALL' && !onlyUnread" to="/shop/products">{{ tr('瀏覽商品') }} →</router-link>
      </div>
      <template v-for="[day, notices] in periods" :key="day">
        <h2 v-if="day" class="day">{{ tr(day) }}</h2>
        <ul class="notice-list" :aria-busy="loading">
          <li v-for="n in notices" :key="n.id" :class="{ unread: !n.readAt }">
            <button type="button" class="entry" :disabled="busy || (!!n.readAt && !noticeTarget(n))" @click="open(n)">
              <span class="cat">{{ tr(noticeLabel(n.kind, n.category)) }}</span>
              <span class="t">{{ n.title }}<span v-if="!n.readAt" class="visually-hidden">{{ tr('（未讀）') }}</span></span>
              <time :datetime="n.createdAt" :title="new Date(n.createdAt).toLocaleString(uiLocale())">{{ when(n.createdAt) }}</time>
              <span class="message">{{ noticeMessage(n.kind, n.message) }}</span>
              <i v-if="noticeTarget(n)" class="bi bi-chevron-right" aria-hidden="true"></i>
            </button>
          </li>
        </ul>
      </template>
    </div>
    <nav v-if="!compact && total > size" class="pager" :aria-label="tr('通知分頁')">
      <button type="button" :disabled="page <= 1 || busy" @click="change(group,page-1)">{{ tr('上一頁') }}</button>
      <span>{{ page }} / {{ Math.ceil(total / size) }}</span>
      <button type="button" :disabled="page * size >= total || busy" @click="change(group,page+1)">{{ tr('下一頁') }}</button>
    </nav>
  </section>
</template>
<style scoped>
.inbox { max-width: 960px; margin: 16px auto; scroll-margin-top: 185px; text-align: start; }
.inbox-heading, .toolbar, .pager { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.inbox-heading { margin-bottom: 20px; }
.inbox-heading h1, .inbox-heading h2 { margin: 0; font-weight: 800; color: var(--navy); }
.settings, .toolbar label { display: inline-flex; align-items: center; min-height: 44px; gap: 8px; font-weight: 600; cursor: pointer; }
.inbox .settings { padding: 8px 14px; color: var(--navy); border: 1px solid var(--line); background: white; border-radius: 10px; }
.inbox button { font: inherit; border: 0; border-radius: 8px; background: none; color: var(--navy); min-height: 44px; }
.inbox button:enabled { cursor: pointer; }
.inbox button:disabled { cursor: default; }
.inbox button.text-action { font-size: 14px; font-weight: 600; color: var(--blue); padding: 4px 0; }
.inbox .text-action:hover { text-decoration: underline; }
.groups { display: flex; flex-wrap: wrap; gap: 6px; }
.groups button { padding: 8px 16px; font-weight: 600; }
.groups button:hover, .settings:hover { background: #e6e9f2; }
.groups button[aria-pressed=true] { color: white; background: var(--navy); }
.short { display: none; }
.group-badge { font-size: 13px; margin-left: 6px; padding: 1px 7px; background: var(--yellow); color: var(--navy); border-radius: 15px; }
.toolbar { margin: 6px 0; font-size: 14px; }
.toolbar input { width: 18px; height: 18px; accent-color: var(--navy); }
.day { font-size: 14px; color: var(--muted); font-weight: 700; margin: 12px 0 8px; }
.notice-list, .nothing { list-style: none; padding: 0; margin: 0; background: white; border-radius: 16px; border: 1px solid var(--line); }
.notice-list[aria-busy=true] { opacity: .55; }
.notice-list li + li { border-top: 1px solid var(--line); }
.notice-list li:first-child, .notice-list li:first-child .entry { border-top-left-radius: inherit; border-top-right-radius: inherit; }
.notice-list li:last-child, .notice-list li:last-child .entry { border-bottom-left-radius: inherit; border-bottom-right-radius: inherit; }
.notice-list .entry { width: 100%; display: grid; grid-template-columns: 8px auto 1fr auto 16px; grid-template-areas: "dot tag title time arrow" ". . message message arrow"; padding: 20px; gap: 5px 12px; align-items: center; text-align: start; border-radius: 0; overflow-wrap: anywhere; }
.unread .entry { background: #f5f8ff; }
.unread .entry::before { content: ""; grid-area: dot; width: 8px; height: 8px; border-radius: 50%; background: #265ec5; }
.entry:enabled:hover { background: #edf2fb; }
.cat { grid-area: tag; background: #e7ebf4; border-radius: 6px; color: #334265; padding: 3px 8px; font-size: 12px; font-weight: 600; }
.t { grid-area: title; font-weight: 600; }
.unread .t { font-weight: 800; }
.message { grid-area: message; color: var(--muted); font-size: 14px; line-height: 1.65; }
.entry time { grid-area: time; font-size: 12px; color: var(--muted); }
.entry i { grid-area: arrow; font-size: 14px; }
.nothing, .status { text-align: center; padding: 48px 20px; color: var(--muted); }
.nothing i { display: grid; place-items: center; font-size: 26px; color: var(--navy); background: #fff4c8; width: 60px; height: 60px; border-radius: 50%; margin: 0 auto 16px; }
.nothing strong { display: block; color: var(--navy); font-size: 18px; }
.nothing p { margin: 6px 0 12px; }
.pager { justify-content:center; margin: 20px auto; }
.pager button { background: white; padding: 6px 14px; }
.pager button:disabled { color: var(--subtle); }
.compact { margin: 0; font-size: 14px; display: grid; grid-template-rows: auto minmax(0, 1fr); }
.compact .feed-content { overflow-y: auto; overscroll-behavior: contain; }
.compact .feed-content:has(.nothing, .shop-error) { display: grid; align-content: safe center; }
.preview-loading { position: relative; display: grid; place-items: center; isolation: isolate; overflow: hidden; }
.placeholders { position: absolute; inset: 0; z-index: -1; background: #f9fafe; }
.placeholders div { padding: 20px 28px; border-bottom: 1px solid var(--line); }
.placeholders span, .placeholders div::before, .placeholders div::after {
  content: ""; display: block; height: 12px; background: #e5e9f2; border-radius: 6px;
}
.placeholders div::before { width: 20%; height: 18px; }
.placeholders span { margin: 12px 0; width: 48%; }
.placeholders div::after { width: 88%; }
.loading-label {
  display: inline-flex; align-items: center; gap: 10px; padding: 10px 16px; border-radius: 24px;
  background: white; color: var(--navy); font-weight: 600; box-shadow: 0 3px 18px #1b1f3b20;
}
.loading-label::before {
  content: ""; width: 16px; height: 16px; border-radius: 50%;
  border: 2px solid var(--line); border-top-color: var(--navy); animation: notice-spin .85s linear infinite;
}
@keyframes notice-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .loading-label::before { animation: none; } }
.compact .inbox-heading { padding: 8px 16px; min-height: 61px; margin: 0; border-bottom: 1px solid var(--line); }
.compact h2 { font-size: 18px; }
.compact .notice-list, .compact .nothing { border: none; border-radius: 0; }
.compact .nothing, .compact .status { padding: 20px; }
.compact .nothing p { margin-bottom: 0; }
.compact .message { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.compact .entry { grid-template-columns: 8px 1fr auto; grid-template-areas: "dot tag time" ". title title" ". message message"; gap: 4px 8px; padding: 14px 16px; }
.compact .cat { justify-self: start; }
.compact .entry i { display: none; }
@media (max-width: 640px) {
  .inbox { margin-top: 0; scroll-margin-top: 140px; }
  .inbox-heading { margin-bottom: 12px; }
  .groups { gap: 4px; }
  .groups button { padding: 6px 9px; font-size: 14px; }
  .groups .full { display: none; }
  .groups .short { display: inline; }
  .groups .group-badge { margin-left: 4px; padding-inline: 5px; }
  .toolbar { margin: 6px 0; }
  .day { margin-top: 6px; }
  .notice-list .entry { grid-template-columns: 8px 1fr auto; grid-template-areas: "dot tag time" ". title title" ". message message"; gap: 5px 8px; padding: 14px; }
  .entry i { display: none; }
  .cat { justify-self: start; }
}
</style>
