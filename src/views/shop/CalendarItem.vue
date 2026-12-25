<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { CalendarEvent } from '@/api/reviews'
import { tr, uiLocale } from '@/i18n'
import { deadlineHint, shortTitle } from '@/utils/releaseCalendar'
import { EVENT_LABELS, lastDay } from '@/utils/reviews'
import { observeThumbnail } from '@/utils/calendarThumbnails'
import TranslationNotice from '@/components/TranslationNotice.vue'

const props = defineProps<{ entry: CalendarEvent; now: number }>()
const broken = ref('')
const title = computed(() => shortTitle(props.entry))
const url = computed(() => {
  const e = props.entry
  const src = e.thumbnailUrl
  return src && e.productId && src.startsWith('/api/catalog/products/' + encodeURIComponent(e.productId) + '/image/') ? src : ''
})
const cover = ref<HTMLElement>()
const ready = ref('')
watch([cover, url], ([el, src], _, cleanup) => {
  ready.value = ''
  broken.value = ''
  if (el && src) cleanup(observeThumbnail(el, () => { ready.value = src }))
}, { flush: 'post' })
const timing = computed(() => {
  const e = props.entry
  if (!e.start || e.monthOnly) return tr('日期未定')
  if (!e.allDay) return new Date(e.start).toLocaleTimeString(uiLocale(), {
    timeZone: 'Asia/Taipei', hourCycle: 'h23', hour: '2-digit', minute: '2-digit'
  })
  if (e.end && lastDay(e.end) > e.start) {
    const format = (s: string) => s.slice(0, 10).replace(/-/g, '/')
    return format(e.start) + ' – ' + format(lastDay(e.end))
  }
  return ''
})
const hint = computed(() => deadlineHint(props.entry, props.now))
</script>

<template>
  <component :is="entry.productId ? 'router-link' : 'article'" class="event-card"
    :to="entry.productId ? '/shop/products/' + entry.productId : undefined" :data-kind="entry.type">
    <span ref="cover" class="cover">
      <img v-if="url && ready === url && broken !== url" :src="url" alt="" width="72" height="72" loading="lazy"
        decoding="async" @error="broken = url">
      <i v-else class="bi bi-box-seam" aria-hidden="true"></i>
    </span>
    <span class="event-info">
      <span class="details">
        <span class="kind">{{ tr(EVENT_LABELS[entry.type] || entry.type) }}</span>
        <span v-if="timing">{{ timing }}</span>
        <strong v-if="hint">{{ hint }}</strong>
      </span>
      <span class="name">{{ title }}</span>
      <TranslationNotice :content="entry" :fields="{ title }" />
    </span>
    <i v-if="entry.productId" class="bi bi-chevron-right" aria-hidden="true"></i>
  </component>
</template>

<style scoped>
.event-card { display:flex; align-items:center; gap:14px; border-radius:12px; padding:12px; min-width:0; background:white; border:1px solid var(--line); }
a.event-card:hover { background:#f9faff; border-color:#b6bfd7; }
.cover { width:72px; aspect-ratio:1; flex:none; display:grid; place-items:center; background:#f2f4fa; color:#717b95; border-radius:10px; overflow:hidden; font-size:24px; }
.cover img { width:100%; height:100%; object-fit:cover; }
.event-info { flex:1; min-width:0; display:grid; gap:6px; }
.name { font-size:16px; font-weight:700; color:var(--ink); overflow-wrap:anywhere; }
.details { display:flex; flex-wrap:wrap; align-items:center; gap:5px 9px; font-size:13px; color:#49526c; font-variant-numeric:tabular-nums; }
.kind { color:var(--tone); background:var(--wash); padding:3px 8px; font-weight:700; border-radius:6px; }
strong { color:#af3913; }
.bi-chevron-right { color:#69738b; font-size:14px; }
@media (max-width:600px) {
  .event-card { gap:10px; padding:10px; }
  .cover { width:58px; }
  .details { font-size:12px; gap:4px 6px; }
  .name { font-size:15px; }
}
</style>
