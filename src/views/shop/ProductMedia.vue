<script setup lang="ts">
import { computed, ref } from 'vue'
import { tr } from '@/i18n'
import type { PublicProduct } from '@/api/catalog'
import { featuredPieces } from './featuredPieces'
import CollectionHero from './CollectionHero.vue'

const props = defineProps<{ product: PublicProduct }>()
const pieces = computed(() => featuredPieces([props.product]))
const model = ref(false)
</script>

<template>
  <div v-if="pieces.length" class="media-switch" role="group" :aria-label="tr('商品展示方式')">
    <button type="button" :aria-pressed="!model" @click="model = false">
      <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.5"/><path d="m4 18 5-4 3 2 4-5 5 6"/></svg>
      {{ tr('商品圖片') }}
    </button>
    <button type="button" :aria-pressed="model" @click="model = true">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10"/></svg>
      {{ tr('3D 互動') }}
    </button>
  </div>
  <div v-show="!model || !pieces.length"><slot /></div>
  <CollectionHero v-if="model && pieces.length" :pieces="pieces" embedded />
</template>

<style scoped>
.media-switch { display:flex; padding:4px; border-radius:13px; background:#f0f2f7; margin:0 0 12px; }
.media-switch button { display:flex; align-items:center; justify-content:center; flex:1; gap:7px; min-height:42px; font:inherit; font-size:14px; font-weight:700; border:0; border-radius:10px; background:transparent; color:var(--navy); cursor:pointer; }
.media-switch button[aria-pressed=true] { color:white; background:var(--navy); box-shadow:0 2px 6px #141d3720; }
.media-switch button[aria-pressed=false]:hover { background:#e2e6f2; }
.media-switch svg { width:18px; height:18px; stroke:currentColor; fill:none; stroke-width:1.7; stroke-linejoin:round; }
.media-switch button:focus-visible { outline:3px solid #edb63c; outline-offset:1px; }
</style>
