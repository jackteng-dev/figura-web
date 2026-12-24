<script setup lang="ts">
import './compact-records.css'
import { tr } from '@/i18n'
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import Sidebar from '@/components/layout/Sidebar.vue'
import Header from '@/components/layout/Header.vue'

// 新版後台外框：不再使用 Mantis 的 pc-* 版型與 pcoded.js，側欄與使用者選單由 Vue 自行控制。
const route = useRoute()
const navOpen = ref(false)
watch(() => route.fullPath, () => { navOpen.value = false })
// 桌機側欄收合：只記在這台裝置的瀏覽器（介面偏好），讀寫失敗時預設展開
const KEY = 'fgSidebarCollapsed'
const collapsed = ref(false)
try { collapsed.value = localStorage.getItem(KEY) === '1' } catch { /* 無法使用 storage 時維持展開 */ }
watch(collapsed, v => { try { localStorage.setItem(KEY, v ? '1' : '0') } catch { /* 忽略 */ } })
const desktop = () => window.matchMedia('(min-width: 992px)').matches
function openMenu() { if (desktop()) collapsed.value = false; else navOpen.value = true }
</script>

<template>
  <div class="fg-admin fg-shell">
    <a class="fg-skip" href="#fg-main">{{ tr('跳到主要內容') }}</a>
    <Sidebar :open="navOpen" :collapsed="collapsed" @close="navOpen = false" @collapse="collapsed = true" />
    <div v-if="navOpen" class="fg-scrim" aria-hidden="true" @click="navOpen = false"></div>
    <div class="fg-body">
      <Header :collapsed="collapsed" @menu="openMenu" />
      <main id="fg-main" class="fg-main"><router-view /></main>
    </div>
  </div>
</template>

<style scoped>
.fg-shell { display: flex; min-height: 100vh; }
.fg-body { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.fg-main { padding: 16px 12px 40px; flex: 1; min-width: 0; }
@media (min-width: 576px) { .fg-main { padding: 20px 16px 40px; } }
@media (min-width: 992px) { .fg-main { padding: 24px 24px 48px; } }
@media (min-width: 1400px) { .fg-main { padding: 28px 32px 56px; } }
.fg-skip { position: absolute; left: -9999px; top: 8px; z-index: 100; background: #1b1f3b; color: #fff !important; padding: 10px 16px; border-radius: 8px; }
.fg-skip:focus { left: 8px; }
.fg-scrim { position: fixed; inset: 0; background: rgba(21, 22, 26, .45); z-index: 35; }
/* Consistent default controls without overriding custom action buttons. */
.fg-main :deep(:where(button:not([class]), select:not([class]), input[type=date])) {
  border:1px solid #cbd3e0; border-radius:8px; min-height:40px; max-width:100%;
  padding:7px 12px; background:#fff; color:#1b2844; font:inherit;
}
.fg-main :deep(button:not([class]):enabled:hover) { background:#edf2fc; border-color:#5a71a0; }
.fg-main :deep(button:not([class]):disabled) { opacity:.55; cursor:not-allowed; }
.fg-main :deep(:is(button, a, select, input):focus-visible) { outline:3px solid #315fd0; outline-offset:2px; }
@media(max-width:760px) {
  .fg-main :deep(.compact-records tbody tr td) { padding:8px 0; min-width:0; }
}
</style>
