<script setup lang="ts">
import { tr } from '@/i18n'
defineProps<{ staff?: boolean; pending: boolean }>()
defineEmits<{ customer: []; staffLogin: [role: 'manager' | 'staff'] }>()
</script>

<template>
  <section class="demo-login" :aria-label="tr('快速體驗')">
    <div class="demo-head">
      <strong>{{ tr('快速體驗') }}</strong>
      <router-link :to="staff ? '/shop/login' : '/admin/login'">{{ staff ? tr('顧客登入') : tr('員工登入') }} →</router-link>
    </div>
    <div class="demo-actions">
      <template v-if="staff">
        <button type="button" :disabled="pending" @click="$emit('staffLogin', 'manager')">{{ tr('系統管理員登入') }}</button>
        <button type="button" :disabled="pending" @click="$emit('staffLogin', 'staff')">{{ tr('一般員工登入') }}</button>
      </template>
      <button v-else type="button" :disabled="pending" @click="$emit('customer')">{{ tr('訪客一鍵登入') }}</button>
    </div>
    <small>{{ tr('共用測試帳號，資料每日重置。請勿輸入真實個資。') }}</small>
  </section>
</template>

<style scoped>
.demo-login { display:grid; gap:10px; padding:16px; border-radius:14px; color:#1b1f3b; background:#f2f4fa; }
.demo-head { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px; }
.demo-head a { font-size:14px; text-decoration:underline; color:#303e73; }
.demo-actions { display:flex; flex-wrap:wrap; gap:8px; }
.demo-actions button { flex:1 1 112px; min-height:46px; padding:10px 6px; border:1px solid #1b1f3b; border-radius:10px; background:#1b1f3b; color:#fff; font:inherit; font-size:15px; font-weight:700; cursor:pointer; }
.demo-actions button + button { background:white; color:#1b1f3b; }
.demo-actions button:hover:not(:disabled) { background:#ffd23f; color:#1b1f3b; }
.demo-actions button:disabled { opacity:.55; cursor:wait; }
.demo-login small { font-size:13px; line-height:1.55; color:#4b5060; }
</style>
