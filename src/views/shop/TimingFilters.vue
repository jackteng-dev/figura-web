<script setup lang="ts">
import { tr } from '@/i18n'
defineProps<{ month: string; due: string }>()
const emit = defineEmits<{ change: [key: string, value: string] }>()
</script>
<template>
  <div class="timing">
    <label>{{ tr('預計到貨月份') }}
      <input type="month" :value="month" placeholder="YYYY-MM" @change="emit('change','month',($event.target as HTMLInputElement).value)">
    </label>
    <button v-if="month" type="button" @click="emit('change','month','')">{{ tr('清除月份') }}</button>
    <button v-for="d in ['today','week']" :key="d" type="button" :aria-pressed="due===d" @click="emit('change','due',due===d?'':d)">{{ d==='today'?tr('今日截單'):tr('本週截單') }}</button>
  </div>
</template>
<style scoped>
.timing,.timing label { display:flex; flex-wrap:wrap; align-items:center; gap:8px; min-width:0; font-size:14px }
.timing input { font:inherit; max-width:100%; min-width:0; padding:7px; color:var(--navy); border:1px solid var(--line); border-radius:8px }
.timing button { background:white; color:var(--navy); border:1px solid var(--line); border-radius:20px; padding:8px 12px; min-height:44px; cursor:pointer }
.timing button[aria-pressed=true] { background:var(--navy); color:white }
</style>
