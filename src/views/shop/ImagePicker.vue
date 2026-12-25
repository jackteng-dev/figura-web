<script setup lang="ts">
import { inject, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { tr } from '@/i18n'
import { searchImage, AiPublicError } from '@/api/ai'
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import { disableImageSearch, imageSearchDisabled } from './aiAvailability'
import { imageSessionKey } from './imageSession'
import { useImagePreview } from './useImagePreview'

const props = defineProps<{ popup?: boolean }>()
const { finish, modal } = inject(imageSessionKey)!
const { file, url, checking, error, select, clear } = useImagePreview()
const input = ref<HTMLInputElement>(), camera = ref<HTMLInputElement>()
const busy = ref(false), dragging = ref(false)
let controller: AbortController | undefined

// Opening the header dialog supersedes any pending inline request.
watch(modal, opened => {
  if (opened && !props.popup) controller?.abort()
})
function choose(files?: FileList | null) {
  dragging.value = false
  if (!busy.value && files?.length) void select(files)
}
function picked(event: Event) {
  const el = event.target as HTMLInputElement
  choose(el.files)
  el.value = ''
}
function paste(event: ClipboardEvent) {
  if (modal.value !== !!props.popup || imageSearchDisabled.value || event.defaultPrevented) return
  if (!props.popup && (event.target as Element)?.closest?.('input, textarea, [contenteditable], dialog')) return
  if (event.clipboardData?.files.length) {
    event.preventDefault()
    choose(event.clipboardData.files)
  }
}
async function submit() {
  const query = file.value
  if (!query || busy.value || checking.value || imageSearchDisabled.value) return
  busy.value = true
  error.value = ''
  controller = new AbortController()
  const { signal } = controller
  try {
    const data = await searchImage(query, signal)
    if (!signal.aborted) await finish(query, data, signal)
  } catch (e) {
    if (signal.aborted) return
    const status = e instanceof AiPublicError ? e.status : 0
    if (status === 404) { clear(); disableImageSearch() }
    else if (status === 429) error.value = tr('搜尋次數較多，請稍後再試。')
    else if ([400, 413, 415, 422].includes(status)) error.value = tr('無法讀取圖片，請換一張試試。')
    else error.value = tr('圖片暫時無法比對，請稍後再試。')
  } finally { busy.value = false }
}
onMounted(() => document.addEventListener('paste', paste))
onBeforeUnmount(() => {
  controller?.abort()
  document.removeEventListener('paste', paste)
})
</script>

<template>
  <div class="picker" :aria-busy="checking || busy">
    <p v-if="imageSearchDisabled" role="status">{{ tr('以圖搜圖尚未開放') }}</p>
    <template v-else>
      <p class="intro">{{ tr('上傳一張照片，找找外型相似的公仔。') }}</p>
      <input :id="popup ? 'ai-image-dialog' : 'ai-image'" ref="input" hidden type="file" accept="image/png,image/jpeg" @change="picked">
      <input ref="camera" hidden type="file" accept="image/jpeg,image/png" capture="environment" @change="picked">
      <div class="workspace">
        <div class="drop" :class="{ dragging, ready: url }"
          @dragover.prevent="dragging = !busy" @dragleave.self="dragging = false" @drop.prevent="choose($event.dataTransfer?.files)">
          <template v-if="url">
            <img class="preview" :src="url" :alt="tr('搜尋圖片預覽')">
            <button type="button" class="remove" :aria-label="tr('移除圖片')" :disabled="busy" @click="clear">×</button>
          </template>
          <template v-else>
            <svg class="illustration" viewBox="0 0 136 98" fill="none" stroke="#1b1f3b" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
              <rect x="20" y="23" width="68" height="61" rx="8" fill="#ffd442" transform="rotate(-12 54 53)"/>
              <g transform="rotate(7 68 47)">
                <rect x="34" y="11" width="68" height="70" rx="8" fill="white"/>
                <rect x="41" y="18" width="54" height="47" rx="4" fill="#dbeafe" stroke="none"/>
                <path d="M49 48 51 28 62 36Q68 34 74 36L85 28 87 48Q87 61 68 61T49 48Z" fill="#ffcb80"/>
                <path d="M60 46v2m16-2v2m-11 4q3 4 6 0M62 73h12"/>
              </g>
              <circle cx="94" cy="60" r="17" fill="#fff" fill-opacity=".68" stroke-width="5"/>
              <path d="m106 73 12 13" stroke-width="8"/>
              <path d="M14 11v10m-5-5h10m97 12v10m-5-5h10" stroke="#c2410c"/>
            </svg>
            <strong class="desktop">{{ tr('將圖片拖曳到這裡') }}</strong>
            <span class="formats">{{ tr('支援 JPG、PNG，最大 5 MB') }}</span>
          </template>
          <div class="actions">
            <button class="shop-button" :class="{ ghost: url }" type="button" :disabled="busy" @click="input?.click()">{{ url ? tr('更換圖片') : tr('選擇圖片') }}</button>
            <button v-if="!url" class="shop-button ghost snap" type="button" :disabled="busy" @click="camera?.click()">{{ tr('拍照') }}</button>
            <button v-else class="shop-button primary run-image" type="button" :disabled="busy" @click="submit">{{ tr('搜尋相似商品') }}</button>
          </div>
          <span v-if="!url" class="desktop paste">{{ tr('也可以按 Ctrl + V 或 ⌘ + V 貼上圖片') }}</span>
        </div>
        <div v-if="checking || busy" class="mask"><LoadingSkeleton :rows="2" /></div>
      </div>
      <p v-if="error" class="problem" role="alert">{{ error }}</p>
      <p class="privacy">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m12 2 8 3v6q0 7-8 11-8-4-8-11V5Z"/><path d="m8 11 3 3 5-5"/></svg>
        {{ tr('確認搜尋後才會上傳，圖片僅用於這次比對。') }}
      </p>
    </template>
  </div>
</template>

<style scoped>
.picker { text-align:center; }
.picker .intro { margin:6px 0 20px; font-size:15px; }
.workspace { position:relative; }
.drop { position:relative; display:flex; flex-direction:column; align-items:center; gap:8px; padding:24px 14px; border:2px dashed #bec8dc; border-radius:16px; background:#f7f9fe; }
.drop.ready { border-style:solid; border-color:#e4e8f1; padding-top:16px; }
.drop.dragging { border-color:var(--blue); background:var(--blue-soft); }
.drop.dragging > * { pointer-events:none; }
.illustration { width:126px; max-height:18dvh; margin-bottom:4px; }
.drop strong { font-size:18px; color:var(--navy); }
.formats,.paste,.picker .privacy { font-size:13px; color:var(--muted); }
.actions { margin:10px 0 4px; display:flex; gap:10px; justify-content:center; flex-wrap:wrap; }
.actions button { min-width:126px; }
.picker .privacy { display:flex; justify-content:center; gap:6px; align-items:center; margin:16px 0 0; }
.privacy svg { flex:none; }
.drop .remove { position:absolute; top:10px; right:10px; width:38px; height:38px; border-radius:50%; background:var(--navy); color:white; font:24px/1 system-ui; border:2px solid white; cursor:pointer; }
.preview { height:clamp(120px,32dvh,270px); width:100%; object-fit:contain; border-radius:10px; }
.mask { position:absolute; inset:0; display:grid; align-content:center; background:#f9fafef5; border-radius:16px; }
.picker .problem { color:var(--danger); margin:12px 0 0; font-size:14px; }
.snap { display:none; }
@media (pointer:coarse), (max-width:600px) {
  .desktop { display:none; }
  .snap { display:block; }
  .actions { width:100%; }
  .actions button { min-width:0; flex:1 1 auto; padding:10px 12px; font-size:14px; }
  .picker .privacy { font-size:12px; }
}
</style>
