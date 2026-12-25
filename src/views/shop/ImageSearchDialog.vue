<script setup lang="ts">
import { inject, onBeforeUnmount, onMounted, ref } from 'vue'
import { tr } from '@/i18n'
import ImagePicker from './ImagePicker.vue'
import { imageSessionKey } from './imageSession'

const { dismiss } = inject(imageSessionKey)!
const dialog = ref<HTMLDialogElement>()
onMounted(() => dialog.value?.showModal())
onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
  <dialog ref="dialog" class="image-dialog" aria-labelledby="image-search-title"
    @cancel.prevent="dismiss" @click.self="dismiss" @dragover.prevent @drop.prevent>
    <div class="inner">
      <button type="button" class="dismiss" :aria-label="tr('關閉')" @click="dismiss">×</button>
      <h2 id="image-search-title">{{ tr('以圖搜圖') }}</h2>
      <ImagePicker popup />
    </div>
  </dialog>
</template>

<style scoped>
:global(html:has(.image-dialog[open])) { overflow:hidden; }
.image-dialog { width:min(520px,calc(100% - 28px)); max-width:none; max-height:calc(100dvh - 32px); padding:0; margin:auto; border:0; border-radius:22px; color:var(--navy); background:white; box-shadow:0 24px 80px #0b102855; overscroll-behavior:contain; }
.image-dialog::backdrop { background:rgba(14,19,42,.58); backdrop-filter:blur(3px); }
.inner { position:relative; padding:30px; }
.inner h2 { font-family:inherit; margin:0 30px; font-size:24px; text-align:center; }
.dismiss { position:absolute; right:12px; top:12px; background:transparent; border:none; color:var(--muted); width:40px; height:40px; border-radius:50%; font:26px/1 system-ui; cursor:pointer; }
.dismiss:hover { background:var(--bg); color:var(--navy); }
@media (max-width:520px) {
  .inner { padding:24px 16px 18px; }
  .inner h2 { font-size:21px; }
}
</style>
