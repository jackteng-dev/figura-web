<script setup lang="ts">
import { tr } from '@/i18n'
import { computed, ref } from 'vue'
import { useFavorites } from './useFavorites'
const props = defineProps<{ productId: string; title: string; icon?: boolean }>()
const fav = useFavorites()
const on = computed(() => fav.has(props.productId))
const burst=ref(false)
const error = ref('')
async function click() {
  error.value = ''
  try { await fav.setSaved(props.productId, !on.value); burst.value=on.value && !matchMedia('(prefers-reduced-motion: reduce)').matches } catch (e) { error.value = e instanceof Error ? e.message : tr('收藏失敗，請稍後再試') }
}
</script>
<template>
  <span class="fav-wrap" :class="{ icon }">
    <button type="button" class="fav" :class="{ on, burst }" @animationend="burst=false" :aria-pressed="on" :disabled="!fav.ready.value || fav.pending.value" :aria-label="on ? tr('取消收藏 {title}', { title }) : tr('收藏 {title}', { title })" @click="click">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 7.8 3.6 4.5 7 4.5c2 0 3.6 1.1 5 2.9 1.4-1.8 3-2.9 5-2.9 3.4 0 5.6 3.3 4.3 6.8-1.8 4.6-9.3 9.2-9.3 9.2z" /></svg>
      <template v-if="!icon">{{ on ? tr('已收藏') : tr('收藏') }}</template>
    </button>
    <small v-if="!icon && on && fav.guest.value" class="muted">{{ tr("（暫存在這台裝置，登入後會合併）") }}</small>
    <small v-if="error" class="shop-error" role="alert">{{ error }}</small>
  </span>
</template>
<style scoped>
.fav-wrap { display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.fav { display: inline-flex; align-items: center; gap: 6px; border: 1px solid #d4d7e2; background: #fff; color: #2b2e38; border-radius: 999px; padding: 8px 14px; font-weight: 700; font-size: 14px; cursor: pointer; min-height: 40px; }
.icon .fav { min-width:40px; padding:0; justify-content:center; box-shadow:0 2px 6px #1112; border:none; }
.icon small { position:absolute; right:0; top:100%; width:135px; padding:6px; }
.fav svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; }
.fav.on { border-color: #be123c; color: #be123c; background: #fff1f2; }
.fav.on svg { fill: currentColor; }
.fav:focus-visible { outline: 3px solid #1d4ed8; outline-offset: 2px; }
.fav:disabled { opacity: .6; cursor: wait; }
.muted { color: #6b7080; }
@media(prefers-reduced-motion:no-preference){
  .fav.burst {position:relative}
  .burst svg{animation:pop .48s ease-out}
  .burst::after{content:'';position:absolute;left:50%;top:50%;width:4px;height:4px;pointer-events:none;border-radius:50%;box-shadow:0 -17px #ef476f,17px 0 #e74476,0 17px #ffad49,-17px 0 #ffae43,12px -12px #ef476f,-12px 12px #fcc142,12px 12px #ffb351,-12px -12px #ed3a67;animation:spark .46s ease-out both}
}
@keyframes pop{40%{transform:scale(1.55)}70%{transform:scale(.9)}}
@keyframes spark{from{transform:scale(.3)}to{opacity:0;transform:scale(1.8)}}
</style>
