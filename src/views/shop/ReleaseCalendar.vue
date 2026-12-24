<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import { tr } from '@/i18n'
import { locale } from '@/i18n'
import TranslationNotice from '@/components/TranslationNotice.vue'
import { computed, ref, watch } from 'vue'
import { calendarEvents, privateIcsUrl, publicIcsUrl, type CalendarEvent } from '@/api/reviews'
import { EVENT_LABELS, eventDateText, calendarMonth, groupByMonth, shiftMonth } from '@/utils/reviews'
import { useCustomerStore } from '@/stores/customer'

/** Public release / preorder calendar (§6.1). Month-only releases never get an invented day. */
const now = new Date(), start = ref(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`), months = 3
const events = ref<CalendarEvent[]>([]), loading = ref(false), error = ref('')
let generation = 0
const store = useCustomerStore()
const groups = computed(() => groupByMonth(events.value))
async function load() {
  const seq = ++generation; loading.value = true; error.value = ''
  try { const value = await calendarEvents(start.value, months); if(seq === generation) events.value = value } catch (e) { if(seq !== generation) return; error.value = e instanceof Error ? e.message : tr('行事曆暫時無法載入'); events.value = [] } finally { if(seq === generation) loading.value = false }
}
watch([start, locale], load, { immediate: true })
</script>

<template>
 <section class="shop-panel">
  <h1>{{ tr('發售與預購行事曆') }}</h1>
  <p class="muted">{{ tr('日期以官方公告為準，可能變更。只知道月份的商品會標示「日期未定」。') }}</p>
  <div class="nav"><button class="shop-button" :disabled="loading" @click="start = shiftMonth(start, -1)">{{ tr('← 上個月') }}</button><strong>{{ tr('{month}起 {months} 個月', { month: calendarMonth(start), months }) }}</strong><button class="shop-button" :disabled="loading" @click="start = shiftMonth(start, 1)">{{ tr('下個月 →') }}</button></div>
  <p class="downloads"><a :href="publicIcsUrl(start, months)" download>{{ tr('下載行事曆（.ics）') }}</a>
   <template v-if="store.profile"> {{ tr('・') }} <a :href="privateIcsUrl(start, months)" download>{{ tr('下載含我的預購期限的行事曆（含個人資料，請勿分享）') }}</a></template></p>
  <p v-if="error" class="shop-error" role="alert">{{ error }} <button class="link-btn" @click="load">{{ tr('重新載入') }}</button></p>
  <EmptyState v-else-if="!loading && !events.length" icon="calendar3">{{ tr('這段期間沒有發售或預購事件。') }}<template #actions><router-link class="shop-button" to="/shop/products">{{ tr('逛逛商品') }}</router-link></template></EmptyState>
  <section v-for="g in groups" :key="g.month"><h2>{{ g.month === '未定' ? tr('日期未定') : calendarMonth(g.month) }}</h2>
   <ul class="events"><li v-for="e in g.items" :key="e.type + e.id">
    <span class="type" :data-type="e.type">{{ tr(EVENT_LABELS[e.type]) || e.type }}</span>
    <span class="date">{{ eventDateText(e) }}</span>
    <router-link v-if="e.productId" :to="'/shop/products/' + e.productId">{{ e.title }}</router-link><span v-else>{{ e.title }}</span><TranslationNotice :content="e" :fields="{title: e.title}" />
   </li></ul>
  </section>
 </section>
</template>

<style scoped>
.nav{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin:12px 0}.downloads{font-size:14px}.muted{color:#4b5060;font-size:14px}
.events{list-style:none;padding:0;margin:0;display:grid;gap:8px}.events li{display:grid;grid-template-columns:auto auto 1fr;gap:10px;align-items:baseline;border-bottom:1px solid #eef0f4;padding:6px 0}
@media (max-width:560px){.events li{grid-template-columns:1fr}}
.type{font-size:12px;font-weight:700;padding:2px 8px;border-radius:999px;background:#e8eefc;color:#1e3a8a}.type[data-type=PREORDER_DEADLINE]{background:#fff1e8;color:#9a3412}.type[data-type=PREORDER_ARRIVAL]{background:#ecfdf3;color:#166534}
.date{font-size:14px;color:#374151}.link-btn{border:0;background:transparent;color:#1d4ed8;text-decoration:underline;font:inherit;cursor:pointer}
</style>
