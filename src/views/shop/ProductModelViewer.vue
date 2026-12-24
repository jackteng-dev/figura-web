<script setup lang="ts">
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import { isStoreDemo } from './storeDemo'
import { tr } from '@/i18n'
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import type { PublicModel } from '@/api/models'
import { modelLicenseLink, modelMb } from '@/utils/models'

const props = defineProps<{ model: PublicModel; title: string }>()
const visible = ref(false), importing = ref(false), registered = ref(false), failed = ref(false), loaded = ref(false), canAr = ref(false)
type Viewer = HTMLElement & { canActivateAR: boolean }
const viewer = ref<Viewer>()
const licenseLink = computed(() => modelLicenseLink(props.model.licenseUrl))
// model-viewer otherwise generates USDZ automatically for Quick Look. No API-provided USDZ exists.
const isAppleMobile = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const enableAr = computed(() => props.model.arEnabled && !isAppleMobile)
let generation = 0, arTimer: ReturnType<typeof setInterval> | undefined
function checkAr() { canAr.value = enableAr.value && viewer.value?.canActivateAR === true }
function stopArCheck() { if (arTimer) clearInterval(arTimer); arTimer = undefined; canAr.value = false }
function images() { ++generation; visible.value = false; importing.value = false; stopArCheck() }
function fallback() { failed.value = true; images() }
function hasWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    if (!gl) return false
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch { return false }
}
async function open() {
  if (visible.value || importing.value || failed.value) return
  const current = ++generation
  visible.value = true; importing.value = true; loaded.value = false
  if (!hasWebGL()) { fallback(); return }
  try {
    // This is the only runtime model-viewer import; never load it with the shop entry.
    if (!customElements.get('model-viewer')) await import('@google/model-viewer')
    if (current !== generation) return
    registered.value = true; importing.value = false
    await nextTick()
    if (current !== generation) return
    checkAr()
    // AR mode selection is async and has no dedicated capability-change event.
    arTimer = setInterval(checkAr, 750)
  } catch { if (current === generation) fallback() }
}
function modelLoaded() { loaded.value = true; checkAr() }
onBeforeUnmount(() => { ++generation; stopArCheck() })
</script>

<template>
  <section class="model-media" :aria-label='tr("商品圖片與 3D 模型")'>
    <div class="media-buttons" role="group" :aria-label='tr("檢視方式")'>
      <button type="button" class="shop-button" :aria-pressed="!visible" @click="images">{{ tr("商品圖片") }}</button>
      <button type="button" class="shop-button secondary" :aria-pressed="visible" :disabled="failed || importing" @click="open">{{ tr("3D 檢視") }}</button>
    </div>
    <p v-if="isStoreDemo" class="size">{{ tr('示範模型供體驗操作，外觀可能與商品圖不同。') }}</p>
    <p v-if="visible && loaded" class="size">{{ tr('拖曳旋轉，縮放查看細節。') }}</p>
    <p v-else-if="!visible && !failed && model.sizeBytes > 0" class="size">{{ tr('3D 模型約 {size}，點選「3D 檢視」後載入。', {size: modelMb(model.sizeBytes)}) }}</p>
    <p v-if="failed" role="alert">{{ tr("此裝置無法顯示 3D 模型") }}</p>
    <div v-if="!visible"><slot /></div>
    <div v-else class="viewer-area">
      <LoadingSkeleton v-if="!failed && (importing || !loaded)" :rows="1" />
      <model-viewer v-if="registered && !importing" ref="viewer" :src="model.url" :alt="tr('{title}的 3D 模型', {title})"
        camera-controls touch-action="pan-y" loading="lazy" reveal="auto"
        :ar="enableAr" ar-modes="webxr scene-viewer quick-look" ar-scale="fixed"
        @load="modelLoaded" @error="fallback" @ar-status="checkAr">
        <button v-show="canAr" slot="ar-button" type="button" class="shop-button ar-button">{{ tr("以 AR 檢視（實際尺寸）") }}</button>
      </model-viewer>
      <p v-if="model.arEnabled">{{ tr("AR 依裝置支援而定，尺寸僅供參考") }}</p>
    </div>
    <div class="model-notices">
      <p v-for="(text, index) in model.notices" :key="index">{{ text }}</p>
      <p v-if="model.attribution">{{ model.attribution }}</p>
      <p v-if="model.licenseName || model.licenseUrl">{{ tr("授權：") }}{{ model.licenseName }}
        <a v-if="licenseLink" :href="licenseLink" target="_blank" rel="noopener noreferrer nofollow">{{ tr("授權說明") }}</a>
        <span v-else-if="model.licenseUrl">{{ model.licenseUrl }}</span>
      </p>
    </div>
  </section>
</template>

<style scoped>
.media-buttons { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
.size { font-size: 14px; color: #4b5060; }
model-viewer { display: block; width: 100%; height: clamp(300px, 60vw, 540px); background: #f3f4f8; border-radius: 12px; }
.ar-button { position: absolute; bottom: 20px; left: 50%; transform: translateX(-50%); width: max-content; max-width: 95%; }
.model-notices { margin-top: 14px; font-size: 14px; overflow-wrap: anywhere; white-space: pre-wrap; }
.model-notices p { margin-bottom: 8px; }
</style>
