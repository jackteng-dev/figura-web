<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { locale, tr, uiLocale } from '@/i18n'
import { calendarEvents, privateIcsUrl, publicIcsUrl, type CalendarEvent } from '@/api/reviews'
import { EVENT_LABELS, shiftMonth } from '@/utils/reviews'
import { byDay, eventsInMonth, kinds, listGroups, monthCells, taipeiDay } from '@/utils/releaseCalendar'
import { useCustomerStore } from '@/stores/customer'
import EmptyState from '@/components/EmptyState.vue'
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import CalendarItem from './CalendarItem.vue'

const store = useCustomerStore()
const now = ref(Date.now())
const today = computed(() => taipeiDay(now.value))
const month = ref(today.value.slice(0, 7))
const list = ref(window.matchMedia('(max-width: 760px)').matches)
const filter = ref('')
const selected = ref('')
const events = ref<CalendarEvent[]>([])
const loading = ref(false)
const error = ref(false)
const advanced = ref(false)
const downloads = ref<HTMLDetailsElement>()
const agenda = ref<HTMLElement>()
const clock = window.setInterval(() => { now.value = Date.now() }, 30000)
let generation = 0
let initial = true
onBeforeUnmount(() => { generation++; clearInterval(clock) })

const cells = computed(() => monthCells(month.value))
const visible = computed(() => events.value.filter(e => !filter.value || e.type === filter.value))
const days = computed(() => byDay(visible.value, month.value))
const undated = computed(() => visible.value.filter(e => e.monthOnly || !e.start))
const groups = computed(() => listGroups(visible.value))
const activeDay = computed(() => {
  if (selected.value && days.value.size) return selected.value
  const dates = cells.value.filter(d => days.value.has(d))
  return dates.find(d => d >= today.value) || dates[0] || ''
})
const filters = computed(() => ['', ...kinds].map(type => ({
  type, label: type ? tr(EVENT_LABELS[type]!) : tr('全部'),
  count: type ? events.value.filter(e => e.type === type).length : events.value.length
})))
function summary(day: string) {
  const rows = days.value.get(day) ?? []
  return kinds.map(type => ({ type, count: rows.filter(e => e.type === type).length })).filter(item => item.count)
}
function dateLabel(day: string, opts: Intl.DateTimeFormatOptions) {
  return new Date(day + 'T00:00:00Z').toLocaleDateString(uiLocale(), { ...opts, timeZone: 'UTC' })
}
function groupTitle(key: string) {
  if (key === 'unknown') return tr('日期未定')
  if (key === 'range') return tr('預估到貨區間')
  return dateLabel(key, { month: 'long', day: 'numeric', weekday: 'short' })
}
const weekdays = computed(() => Array.from({ length: 7 }, (_, i) =>
  dateLabel('2026-11-0' + (i + 1), { weekday: 'short' })))
const monthLabel = computed(() => dateLabel(month.value + '-01', { year: 'numeric', month: 'long' }))
const dayLabels = computed(() => cells.value.map(day => {
  const counts = summary(day)
  return { day, counts, label: day ? [groupTitle(day), ...counts.map(c => tr(EVENT_LABELS[c.type]!) + ' ' + c.count)].join(' · ') : '' }
}))

async function load(target: string, suggest = false) {
  const seq = ++generation
  loading.value = true
  error.value = false
  advanced.value = false
  selected.value = ''
  events.value = []
  month.value = target
  if (downloads.value) downloads.value.open = false
  try {
    const rows = await calendarEvents(target, suggest ? 3 : 1)
    if (seq !== generation) return
    // Never skip a month chosen by the visitor. The first visit can suggest the next populated month.
    if (suggest && rows.length && !eventsInMonth(rows, target).length) {
      const next = [1, 2].map(i => shiftMonth(target, i)).find(m => eventsInMonth(rows, m).length)
      if (next && next <= '2100-12') { month.value = next; advanced.value = true }
    }
    events.value = eventsInMonth(rows, month.value)
    initial = false
  } catch {
    if (seq === generation) error.value = true
  } finally {
    if (seq === generation) loading.value = false
  }
}
function reset() {
  filter.value = ''
  void load(today.value.slice(0, 7))
}
async function openDay(day: string) {
  selected.value = day
  if (!days.value.size || !window.matchMedia('(max-width: 960px)').matches) return
  await nextTick()
  agenda.value?.focus({ preventScroll: true })
  agenda.value?.scrollIntoView({ block: 'start' })
}
function choose(type: string) {
  selected.value = ''
  filter.value = type
}
watch(locale, () => load(month.value, initial), { immediate: true })
</script>

<template>
  <section class="release" aria-labelledby="calendar-heading">
    <header class="heading">
      <div>
        <h1 id="calendar-heading">{{ tr('發售與預購行事曆') }}</h1>
        <p>{{ tr('時間以台北時區顯示，實際日期以官方公告為準。') }}</p>
      </div>
      <details ref="downloads" class="download" @keydown.esc="downloads && (downloads.open = false)"
        @focusout="!($event.currentTarget as HTMLElement).contains($event.relatedTarget as Node | null) && downloads && (downloads.open = false)">
        <summary :aria-label="tr('下載行事曆')" :title="tr('下載行事曆')">
          <i class="bi bi-download" aria-hidden="true"></i>
          <span>{{ tr('下載行事曆') }}</span>
          <i class="bi bi-chevron-down" aria-hidden="true"></i>
        </summary>
        <div>
          <small>{{ tr('從 {month} 起共 3 個月，包含所有類型。', { month: monthLabel }) }}</small>
          <a :href="publicIcsUrl(month, 3)" download>{{ tr('公開行事曆（.ics）') }}</a>
          <a v-if="store.profile" :href="privateIcsUrl(month, 3)" download>{{ tr('下載含我的預購期限的行事曆（含個人資料，請勿分享）') }}</a>
        </div>
      </details>
    </header>
    <div class="toolbar">
      <div class="nav-month">
        <button :aria-label="tr('上個月')" :disabled="month <= '2000-01'" @click="load(shiftMonth(month, -1))"><i class="bi bi-chevron-left"></i></button>
        <h2 aria-live="polite">{{ monthLabel }}</h2>
        <button :aria-label="tr('下個月')" :disabled="month >= '2100-12'" @click="load(shiftMonth(month, 1))"><i class="bi bi-chevron-right"></i></button>
        <button class="current" @click="reset">{{ tr('回到本月') }}</button>
      </div>
      <div class="modes">
        <button :aria-pressed="!list" @click="list = false"><i class="bi bi-calendar3" aria-hidden="true"></i>{{ tr('月曆') }}</button>
        <button :aria-pressed="list" @click="list = true"><i class="bi bi-list-ul" aria-hidden="true"></i>{{ tr('清單') }}</button>
      </div>
    </div>
    <div v-if="loading" class="loading"><LoadingSkeleton :rows="5" /></div>
    <div v-else-if="error" class="shop-error" role="alert">
      {{ tr('行事曆暫時無法載入') }}
      <button class="shop-button" @click="load(month, initial)">{{ tr('重新載入') }}</button>
    </div>
    <template v-else>
      <div class="filters">
        <button v-for="f in filters" :key="f.type" :data-kind="f.type" :aria-pressed="filter === f.type" @click="choose(f.type)">
          <span v-if="f.type" class="dot"></span>{{ f.label }} <b>{{ f.count }}</b>
        </button>
        <small v-if="advanced">{{ tr('本月沒有活動，已顯示最近有活動的月份。') }}</small>
      </div>

      <div v-if="!list || !visible.length" class="planner" :class="{ solo: list }">
        <div v-if="!list" class="month-sheet">
          <div class="week" aria-hidden="true"><span v-for="d in weekdays" :key="d">{{ d }}</span></div>
          <div class="month-grid">
            <template v-for="({ day, counts, label }, i) in dayLabels" :key="day || i">
              <button v-if="day" :data-day="day" :aria-label="label" :aria-pressed="activeDay === day"
                :aria-current="day === today ? 'date' : undefined" @click="openDay(day)">
                <span class="number">{{ Number(day.slice(-2)) }}</span>
                <span class="badges">
                  <span v-for="c in counts" :key="c.type" :data-kind="c.type"><span class="dot"></span>{{ c.count }}</span>
                </span>
              </button>
              <span v-else class="blank"></span>
            </template>
          </div>
        </div>
        <div v-if="visible.length" ref="agenda" tabindex="-1" class="agenda" aria-labelledby="chosen-date">
          <h3 id="chosen-date" aria-live="polite">
            {{ activeDay ? groupTitle(activeDay) : tr('日期未定') }}
            <small>{{ tr('共 {count} 筆', { count: activeDay ? days.get(activeDay)?.length || 0 : undated.length }) }}</small>
          </h3>
          <div class="day-events">
            <CalendarItem v-for="e in (activeDay ? days.get(activeDay) : undated)" :key="e.type + e.id" :entry="e" :now="now" />
            <EmptyState v-if="activeDay && !days.has(activeDay)" compact icon="calendar3">
              {{ tr('這一天沒有符合的活動。') }}
              <template #actions><button class="shop-button" @click="selected = ''">{{ tr('查看有活動的日期') }}</button></template>
            </EmptyState>
          </div>
        </div>
        <EmptyState v-if="!visible.length" class="no-events" icon="calendar3">
          {{ events.length ? tr('這個月沒有符合篩選條件的活動。') : tr('這個月沒有發售或預購活動。') }}
          <template #actions>
            <button v-if="events.length" class="shop-button" @click="choose('')">{{ tr('查看全部') }}</button>
            <button v-else-if="month < '2100-12'" class="shop-button" @click="load(shiftMonth(month, 1))">{{ tr('查看下個月') }}</button>
            <router-link to="/shop/products">{{ tr('逛逛商品') }}</router-link>
          </template>
        </EmptyState>
        <div v-if="activeDay && undated.length" class="undated">
          <h3>{{ tr('日期未定') }}</h3>
          <div class="cards"><CalendarItem v-for="e in undated" :key="e.type + e.id" :entry="e" :now="now" /></div>
        </div>
      </div>
      <div v-else class="schedule">
        <section v-for="[key, rows] in groups" :key="key">
          <h3>{{ groupTitle(key) }} <small>{{ tr('共 {count} 筆', { count: rows.length }) }}</small></h3>
          <div class="cards"><CalendarItem v-for="e in rows" :key="e.type + e.id" :entry="e" :now="now" /></div>
        </section>
      </div>
    </template>
  </section>
</template>

<style scoped>
.release { color:var(--navy); --tone:#323952; --wash:#eef0f6; --pin:#656f87; }
[data-kind="PREORDER_DEADLINE"] { --pin:#e86b24; --tone:#a2380c; --wash:#fff0e5; }
[data-kind="RELEASE"] { --pin:#4174eb; --tone:#224fa4; --wash:#e8f0ff; }
[data-kind="PREORDER_ARRIVAL"] { --pin:#14977b; --tone:#086854; --wash:#dff7ef; }
.heading,.toolbar,.nav-month,.modes,.filters,.release button,.download summary,h3 { display:flex; align-items:center; }
.heading,.toolbar,h3 { justify-content:space-between; gap:12px; }
.heading { margin:4px 0 24px; flex-wrap:wrap; }
.heading h1 { margin:0 0 5px; }
.heading p { margin:0; font-size:14px; }
button,.download summary { background:white; border:1px solid var(--line); border-radius:10px; min-height:44px; padding:8px 14px; gap:8px; justify-content:center; color:var(--navy); font:inherit; font-weight:650; cursor:pointer; }
button:hover,.download summary:hover { background:#f6f8fe; border-color:#bac2d5; }
button:disabled { opacity:.45; cursor:default; }
button:focus-visible,summary:focus-visible { outline:3px solid #315bcc; outline-offset:2px; z-index:1; }
.download { position:relative; font-size:14px; }
.download summary { list-style:none; }
.download div { position:absolute; z-index:3; right:0; top:calc(100% + 6px); display:grid; gap:8px; width:min(300px, 88vw); padding:16px; background:white; border-radius:12px; box-shadow:0 8px 28px #19284c22; border:1px solid var(--line); }
.download a { padding:8px 0; }
.toolbar { flex-wrap:wrap; }
.nav-month { gap:10px; }
.nav-month button { padding:0 12px; }
.nav-month h2 { margin:0; text-align:center; min-width:156px; font-size:22px; }
.current { margin-left:5px; font-size:14px; }
.modes { padding:4px; border-radius:12px; background:#e3e7f0; }
.modes button { border:0; font-size:15px; min-height:38px; padding:6px 18px; background:transparent; }
.modes button[aria-pressed=true] { color:white; background:var(--navy); border-radius:9px; }
.filters { gap:8px; flex-wrap:wrap; margin:16px 0 20px; }
.filters button { font-size:14px; border-radius:24px; min-height:40px; }
.filters b { font-size:13px; font-variant-numeric:tabular-nums; }
.filters button[aria-pressed=true] { border-color:var(--tone); color:var(--tone); background:var(--wash); box-shadow:inset 0 0 0 1px var(--tone); }
.filters button:first-child[aria-pressed=true] { color:white; background:var(--navy); }
.filters small { margin-left:auto; }
.dot { background:var(--pin); width:9px; height:9px; border-radius:50%; flex:none; }
.planner { display:grid; grid-template-columns:minmax(0,1.72fr) minmax(360px,1fr); gap:22px; align-items:start; }
.month-sheet,.agenda { background:white; border:1px solid var(--line); border-radius:16px; min-width:0; }
.month-sheet { overflow:hidden; }
.week,.month-grid { display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); }
.week { text-align:center; background:#fafbfe; color:#555e77; font-size:14px; font-weight:700; padding:13px 0; }
.month-grid { gap:1px; background:#e5e8f1; border-top:1px solid #e5e8f1; }
.month-grid button { display:flex; align-items:flex-start; justify-content:space-between; flex-direction:column; padding:8px; min-height:85px; gap:4px; border:0; border-radius:0; font-size:15px; }
.month-grid button[aria-pressed=true] { background:#fff8de; box-shadow:inset 0 0 0 2px #edae10; }
.month-grid button:focus-visible { outline-offset:-3px; }
.blank { background:#f8f9fc; }
.number { display:grid; place-items:center; width:29px; height:29px; border-radius:50%; }
[aria-current=date] .number { background:var(--navy); color:white; }
.badges { display:flex; gap:3px; flex-wrap:wrap; }
.badges > span { display:flex; align-items:center; gap:4px; padding:2px 6px; border-radius:6px; background:var(--wash); color:var(--tone); font-size:13px; }
.badges .dot { width:7px; height:7px; }
.agenda { padding:20px; scroll-margin-top:130px; }
.release h3 { margin:0 0 14px; font-size:19px; font-weight:800; }
small { font-size:13px; color:#515b73; font-weight:500; }
.day-events,.cards,.schedule { display:grid; gap:12px; }
.day-events { max-height:440px; overflow:auto; }
.cards { grid-template-columns:repeat(auto-fit,minmax(min(100%,365px),1fr)); }
.undated { grid-column:1/-1; }
.schedule { gap:26px; }
.schedule section { min-width:0; }
.schedule h3 { justify-content:flex-start; border-left:4px solid #ffcc3e; padding-left:10px; }
.planner .no-events { grid-column:auto; border:1px solid var(--line); }
.planner.solo { grid-template-columns:1fr; }
.loading { margin:18px 0; }
@media(max-width:960px) {
  .planner { grid-template-columns:1fr; gap:16px; }
  .planner:not(.solo) .no-events { grid-row:1; padding:18px; gap:10px; }
  .day-events { max-height:none; overflow:visible; }
  .download div { left:0; right:auto; }
  .heading { align-items:flex-start; flex-direction:column; }
}
@media(max-width:640px) {
  .heading { position:relative; margin:0 0 16px; }
  .heading h1 { font-size:23px; margin-right:62px; min-height:44px; display:flex; align-items:center; }
  .heading p { font-size:13px; }
  .download { position:absolute; right:0; top:0; }
  .download summary { width:44px; padding:6px; font-size:18px; }
  .download summary span,.download .bi-chevron-down { display:none; }
  .download div { left:auto; right:0; }
  .nav-month { width:100%; gap:5px; }
  .nav-month h2 { font-size:17px; min-width:0; flex:1; }
  .nav-month button { padding:0 8px; min-width:40px; }
  .nav-month .current { font-size:13px; margin-left:auto; }
  .modes { width:100%; }
  .modes button { flex:1; }
  .filters { display:grid; grid-template-columns:1fr 1fr; gap:6px; margin:12px 0 16px; }
  .filters button { font-size:13px; padding:6px; gap:5px; border-radius:10px; min-height:44px; }
  .filters small { grid-column:1/-1; margin:4px 0 0; }
  .month-grid button { padding:4px 1px; align-items:center; min-height:62px; }
  .badges { justify-content:center; width:100%; }
  .badges > span { font-size:11px; gap:2px; padding:1px 3px; }
  .badges .dot { width:5px; height:5px; }
  .week { font-size:12px; }
  .agenda { padding:12px; }
  .release h3 { font-size:17px; margin-bottom:10px; }
  .cards,.day-events { gap:9px; }
}
</style>
