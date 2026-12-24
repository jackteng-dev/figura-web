<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { tr } from '@/i18n'
import { unreadCount } from './useNotices'
import NotificationFeed from './NotificationFeed.vue'

const route = useRoute()
const emit = defineEmits<{ open: [] }>()
const root = ref<HTMLElement>(), trigger = ref<HTMLButtonElement>()
const feed = ref<InstanceType<typeof NotificationFeed>>()
const expanded = ref(false), locked = ref(false)
function close(restore = false) {
  if (!expanded.value) return
  if (locked.value && (!restore || !feed.value?.canLeave())) return
  locked.value = false
  expanded.value = false
  if (restore) trigger.value?.focus()
}
function toggle() {
  if (expanded.value) return close(true)
  emit('open')
  if (route.path === '/shop/notifications') {
    const feed = document.querySelector<HTMLElement>('#shop-main .inbox')
    feed?.focus({ preventScroll: true })
    feed?.scrollIntoView({ block: 'start' })
    return
  }
  expanded.value = true
}
function outside(e: Event) {
  if (e.target instanceof Node && !root.value?.contains(e.target)) close()
}
watch(() => route.fullPath, () => { expanded.value = false; locked.value = false })
onMounted(() => {
  document.addEventListener('pointerdown', outside)
  document.addEventListener('focusin', outside)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', outside)
  document.removeEventListener('focusin', outside)
})
</script>

<template>
  <div ref="root" class="bell" @keydown.esc.stop="close(true)">
    <button ref="trigger" type="button" class="bell-trigger" :aria-expanded="expanded" :aria-controls="expanded ? 'notice-preview' : undefined" @click="toggle">
      <i class="bi bi-bell" aria-hidden="true"></i>
      <span class="visually-hidden">{{ tr('通知') }}</span>
      <span v-if="unreadCount" class="badge-count"><span class="visually-hidden">{{ tr('，未讀') }}</span>{{ unreadCount > 99 ? '99+' : unreadCount }}<span class="visually-hidden">{{ tr('則') }}</span></span>
    </button>
    <div v-if="expanded" id="notice-preview" class="preview">
      <NotificationFeed ref="feed" compact @lock="locked = $event" />
      <router-link class="more" to="/shop/notifications">{{ tr('查看全部通知') }} →</router-link>
    </div>
  </div>
</template>

<style scoped>
.bell-trigger { display: grid; place-items: center; position: relative; width: 44px; height: 44px; padding: 0; color: var(--navy); font-size: 20px; background: white; border: none; border-radius: 50%; }
.bell-trigger:hover, .bell-trigger[aria-expanded=true] { background: var(--bg); }
.badge-count { position: absolute; right: -3px; top: 0; color: white; background: #be123c; font-size: 11px; font-weight: 700; padding: 1px 5px; min-width: 18px; border-radius: 12px; }
.preview {
  position: absolute; top: 100%; right: 12px; z-index: 2;
  width: min(392px, 100% - 24px); height: min(620px, 62dvh);
  display: grid; grid-template-rows: minmax(0, 1fr) auto; overflow: hidden;
  background: white; border: 1px solid var(--line); border-radius: 16px; box-shadow: 0 12px 40px #151d3c30;
}
.more { background: white; display: block; text-align: center; font-weight: 600; font-size: 14px; padding: 14px; border-top: 1px solid var(--line); }
</style>
