<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, watch, ref } from 'vue'
import { tr } from '@/i18n'
import type { Stage, SceneKind } from './collectionStage.js'
import type { PublicProduct } from '@/api/catalog'
import ProductCover from './ProductCover.vue'
import { buyState, productPrice, shortDate } from './useCatalog'

const props = defineProps<{ pieces: { kind: SceneKind; product: PublicProduct }[]; embedded?: boolean }>()
const idx = ref(0)
const current = computed(() => props.pieces[idx.value] || props.pieces[0])
const offer = computed(() => buyState(current.value.product))
const status = computed(() => {
  const state = offer.value
  if (state.kind === 'pre') return tr('開放預購・{value} 截單', { value: shortDate(state.batch.deadlineAt) })
  if (state.kind === 'pre-full') return tr('預購額滿')
  if (state.kind === 'out') return tr('暫無庫存')
  return tr('現貨供應中')
})
const kind = computed(() => current.value.kind)
const story = computed(
  () =>
    ({
      lamp: tr('入夜後，牠靠尾巴上的一盞杏燈，把最後一封信送到山的另一頭。'),
      compass: tr('霧氣遮住了燈塔。跟著引水員胸前的金色羅盤，尋找回港的方向。'),
      glass: tr('風砂車站的末班車快到了。翻轉小駝背上的砂鐘，等最後一粒沙落下。'),
    })[kind.value],
)
const detail = ref(false),
  pitch = ref(0),
  zoom = ref(1)
const name = computed(() => ({ lamp: tr('提燈'), compass: tr('羅盤'), glass: tr('砂鐘') })[kind.value])
const host = ref<HTMLElement>(),
  canvas = ref<HTMLCanvasElement>(),
  back = ref<HTMLCanvasElement>()
let stage: Stage | undefined,
  observer: ResizeObserver | undefined,
  dead = false
const ready = ref(false),
  failed = ref(false),
  lit = ref(true),
  split = ref(0),
  span = ref(7),
  angle = ref(0)
// Anchor labels in scene units at the designed front view. Rotating the model
// hides them so a label never points to the wrong part on the far side.
const figureLabels = computed(
  () =>
    (
      ({
        lamp: [
          [tr('頭部'), -2.59, 2.17],
          [tr('披肩'), -1.93, 0.81],
          [tr('軀幹'), 1.07, -0.3],
          [tr('前肢'), -2.97, -1.21],
          [tr('後肢'), 2.99, -1.23],
          [tr('尾巴'), 2.22, 2.15],
          [tr('提燈'), 3.37, 0.86],
          [tr('底座'), 1.68, -3.1],
        ],
        compass: [
          [tr('頭部'), -1.84, 2.7],
          [tr('皮帶'), 1.04, 1.19],
          [tr('羅盤'), -2.86, 0.49],
          [tr('軀幹'), 1.05, 0.17],
          [tr('尾鰭'), 3.16, -0.26],
          [tr('前鰭'), -2.95, -1.64],
          [tr('礁岩'), 1.88, -3.14],
        ],
        glass: [
          [tr('頭部'), -2.72, 2.7],
          [tr('行李捲'), 2.21, 2.28],
          [tr('鞍袋'), 1.91, 1.31],
          [tr('砂鐘'), 3.19, 0.14],
          [tr('前肢'), -2.85, -1.32],
          [tr('後肢'), 2.88, -1.38],
          [tr('底座'), 1.61, -3.14],
        ],
      }) as const
    )[kind.value],
)
const parts = computed(() =>
  !detail.value
    ? figureLabels.value
    : ([
        [tr('吊環'), 0.48, 2.29],
        [tr('杏紋燈罩'), -1.76, 1.19],
        [tr('燈芯'), 0, 1],
        [tr('燈座'), 0.81, -1.59],
        [tr('流蘇'), -0.31, -2.58],
      ] as const),
)
const labels = computed(() =>
  !detail.value
    ? tr('已拆解為 {count} 個部件', { count: { lamp: 10, compass: 8, glass: 12 }[kind.value] })
    : kind.value === 'lamp'
      ? parts.value.map((p) => p[0]).join(' · ')
      : kind.value === 'compass'
        ? tr('外殼 · 刻度盤 · 磁針 · 金環')
        : tr('頂蓋 · 支柱 · 玻璃罩 · 底座'),
)
const motion = matchMedia('(prefers-reduced-motion: reduce)')
let frame = 0,
  scrollFrame = 0,
  manual = false,
  fx = 0,
  drag: { x: number; y: number } | undefined
let repaint = () => {}
function fallback() {
  failed.value = true
  ready.value = false
  stage?.dispose()
  stage = undefined
}
function draw() {
  if (!stage || dead) return
  try {
    span.value =
      stage.draw(kind.value, split.value, angle.value, lit.value, fx, detail.value, pitch.value, zoom.value) ||
      7
  } catch {
    fallback()
  }
}
function stop() {
  manual = true
  cancelAnimationFrame(frame)
  cancelAnimationFrame(scrollFrame)
  scrollFrame = 0
}
function tween(ms: number, step: (p: number) => void) {
  stop()
  const start = performance.now()
  function tick(time: number) {
    const f = motion.matches ? 1 : Math.min(1, Math.max(0, (time - start) / ms))
    step(f * f * (3 - 2 * f))
    draw()
    if (f < 1) frame = requestAnimationFrame(tick)
  }
  tick(start)
}
const backView = computed(() => Math.cos(angle.value - 0.86) < -0.7)
function rear() {
  const start = angle.value,
    target = backView.value ? 0 : -1.63
  const delta = Math.atan2(Math.sin(target - start), Math.cos(target - start))
  const initial = pitch.value
  tween(620, (p) => {
    angle.value = p === 1 ? target : start + p * delta
    pitch.value = initial * (1 - p)
  })
}
function enlarge() {
  const from = zoom.value,
    to = from > 1.05 ? 1 : 1.48
  tween(340, (p) => (zoom.value = from + (to - from) * p))
}
function toggle() {
  const elevation = pitch.value,
    magnification = zoom.value
  const from = split.value,
    to = from < 0.5 ? 1 : 0,
    a = angle.value % (Math.PI * 2)
  tween(900, (p) => {
    pitch.value = elevation * (1 - p)
    zoom.value = 1 + (magnification - 1) * (1 - p)
    split.value = from + (to - from) * p
    angle.value = (a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a) * (1 - p)
  })
}
function action() {
  if (kind.value === 'lamp') {
    lit.value = !lit.value
    draw()
    return
  }
  const start = fx,
    end = fx < 0.5 ? 1 : 0
  tween(850, (p) => (fx = start + (end - start) * p))
}
function scrub(e: Event) {
  stop()
  zoom.value = 1
  split.value = Number((e.target as HTMLInputElement).value) / 100
  draw()
}
function rotate(d: number, dy = 0) {
  if (!detail.value) pitch.value = Math.min(0.95, Math.max(-0.72, pitch.value + dy))
  stop()
  angle.value += d
  draw()
}
function down(e: PointerEvent) {
  if (!e.isPrimary || !ready.value) return
  stop()
  drag = { x: e.clientX, y: e.clientY }
  canvas.value?.setPointerCapture(e.pointerId)
}
function move(e: PointerEvent) {
  if (e.isPrimary && drag != null) {
    rotate((e.clientX - drag.x) * 0.012, (e.clientY - drag.y) * 0.008)
    drag = { x: e.clientX, y: e.clientY }
  }
}
function changeMode() {
  detail.value = !detail.value
  reset()
}
function reset() {
  stop()
  angle.value = 0
  split.value = 0
  pitch.value = 0
  zoom.value = 1
  drag = undefined
  fx = 0
  lit.value = true
  draw()
}
function scroll() {
  if (manual || !ready.value || motion.matches || innerWidth < 900 || scrollFrame) return
  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = 0
    const rect = host.value?.getBoundingClientRect()
    if (!rect || rect.bottom <= 0) return
    const t = Math.min(1, Math.max(0, (115 - rect.top) / (rect.height * 0.43)))
    if (t !== split.value) {
      split.value = t
      draw()
    }
  })
}
watch(kind, () => {
  detail.value = false
  reset()
  repaint()
})
onMounted(async () => {
  try {
    const mod = await import('./collectionStage.js')
    if (dead) return
    repaint = () => {
      if (back.value) mod.sky(back.value, kind.value)
    }
    stage = mod.createStage(canvas.value!, fallback)
    observer = new ResizeObserver(() => {
      repaint()
      draw()
    })
    observer.observe(canvas.value!)
    observer.observe(host.value!)
    if (!props.embedded) window.addEventListener('scroll', scroll, { passive: true })
    ready.value = true
    draw()
  } catch {
    fallback()
  }
})
onBeforeUnmount(() => {
  dead = true
  stop()
  observer?.disconnect()
  window.removeEventListener('scroll', scroll)
  stage?.dispose()
})
</script>
<template>
  <section ref="host" class="showcase" :class="[kind, { embedded }]" :aria-label="tr('收藏特寫')">
    <canvas class="sky" ref="back" aria-hidden="true" />
    <div v-if="!embedded" class="intro" :key="kind">
      <div class="eyebrow">{{ current.product.work }} <span> / </span> {{ tr('收藏特寫') }}</div>
      <h1>{{ current.product.title }}</h1>
      <p>{{ story }}</p>
      <div class="offer">
        <div class="terms" aria-live="polite">
          <strong>{{ productPrice(current.product, offer) }}</strong>
          <span>{{ status }}</span>
        </div>
        <router-link class="go" :to="'/shop/products/' + current.product.id">
          {{ tr('查看商品') }} <span aria-hidden="true">↗</span>
        </router-link>
      </div>
    </div>
    <div v-if="!embedded" class="switch" :aria-label="tr('切換展示商品')" role="group">
      <button
        v-for="(piece, i) in pieces"
        :key="piece.kind"
        :aria-pressed="kind === piece.kind"
        :aria-label="piece.product.title"
        :title="piece.product.title"
        @click="idx = i"
      >
        <ProductCover :image="piece.product.image" eager sizes="100px" />
      </button>
    </div>
    <div class="panel">
      <div class="stage">
        <canvas
          v-show="!failed"
          ref="canvas"
          class="model"
          :class="{ visible: ready }"
          :tabindex="ready ? 0 : -1"
          :aria-label="tr('{name}，使用左右方向鍵旋轉', { name: detail ? name : current.product.title })"
          @keydown.up.prevent="rotate(0, 0.14)"
          @keydown.down.prevent="rotate(0, -0.14)"
          role="group"
          @keydown.left.prevent="rotate(-0.2)"
          @keydown.right.prevent="rotate(0.2)"
          @keydown.home="reset"
          @pointerdown="down"
          @pointermove="move"
          @lostpointercapture="drag = undefined"
          @pointercancel="drag = undefined"
          @pointerup="drag = undefined"
        />
        <ProductCover
          v-if="!ready"
          class="poster"
          :image="current.product.image"
          eager
          priority
          sizes="360px"
        />
        <div
          v-if="
            ready &&
            split > 0.96 &&
            zoom === 1 &&
            Math.abs(pitch) < 0.02 &&
            Math.cos(angle) > 0.995 &&
            (!detail || kind === 'lamp')
          "
          class="tags"
          aria-hidden="true"
        >
          <span
            v-for="[text, x, y] in parts"
            :key="text"
            :class="{ rev: x < 0, mid: x === 0 }"
            :style="{
              left: 'calc(50% + ' + (100 * x) / span + 'cqh)',
              top: 50 - (100 * (y + (detail ? 0.25 : 0))) / span + '%',
            }"
            >{{ text }}</span
          >
        </div>
      </div>
      <template v-if="ready">
        <div class="buttons">
          <button class="gold" @click="toggle">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5" /></svg
            >{{
              !detail
                ? split < 0.5
                  ? tr('拆解公仔')
                  : tr('組合公仔')
                : split < 0.5
                  ? tr('拆解{name}', { name })
                  : tr('組合{name}', { name })
            }}
          </button>
          <button class="act" @click="action">
            {{
              kind === 'lamp'
                ? lit
                  ? tr('熄燈')
                  : tr('點燈')
                : kind === 'glass'
                  ? tr('翻轉砂鐘')
                  : tr('轉動磁針')
            }}
          </button>
        </div>
        <div class="controls">
          <button :aria-label="tr('向左旋轉')" @click="rotate(-0.38)">↶</button>
          <input
            type="range"
            min="0"
            max="100"
            :aria-label="tr('拆解程度')"
            :aria-valuetext="Math.round(split * 100) + '%'"
            :value="Math.round(split * 100)"
            @input="scrub"
          />
          <button :aria-label="tr('向右旋轉')" @click="rotate(0.38)">↷</button>
        </div>
        <div class="tip">
          <button class="mode" @click="changeMode">
            {{ detail ? tr('回到公仔') : tr('配件特寫') }}
          </button>
          <button v-if="!detail" class="back-view" @click="rear">
            {{ backView ? tr('看正面') : tr('看背面') }}
          </button>
          <button class="zoom" @click="enlarge">{{ zoom > 1.05 ? tr('縮小') : tr('放大') }}</button>
          <button class="reset" @click="reset">{{ tr('重設') }}</button>
        </div>
        <div class="hint">
          <span v-if="embedded && split===1 && !detail" class="parts-list">{{ figureLabels.map(p=>p[0]).join(' · ') }}</span>
          <span aria-live="polite">{{ split === 1 ? labels : tr('左右拖曳旋轉 · 滑動拆解') }}</span>
        </div>
      </template>
      <span v-else-if="failed">{{ tr('3D 暫時無法載入，請先欣賞商品圖片。') }}</span>
    </div>
    <div class="notice">{{ tr('公仔與配件為 3D 概念模型，拆解僅供示意。') }}</div>
  </section>
</template>
<style scoped>
.showcase {
  --accent: #ffcf88;
  isolation: isolate;
  position: relative;
  overflow: hidden;
  border-radius: 24px;
  display: grid;
  grid-template-columns: 43% 57%;
  grid-template-rows: auto auto auto;
  padding: 20px 4%;
  background:
    radial-gradient(ellipse at 70% 45%, #654044, #302945 32%, transparent 62%),
    linear-gradient(#0a122c, #182440 59%, #986656 90%, #13172b);
  color: #fff6e3;
}
.showcase.compass {
  background:
    radial-gradient(ellipse at 70% 45%, #357d83, transparent 60%),
    linear-gradient(#071933, #103f59 60%, #83aeb0 88%, #082c42);
}
.showcase.glass {
  background:
    radial-gradient(ellipse at 70% 45%, #9c513c, transparent 60%),
    linear-gradient(#211532, #502640 56%, #e49354 88%, #301d38);
}
.sky {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: -1;
  pointer-events: none;
}
.intro,
.switch,
.notice {
  grid-column: 1;
  margin-left: 8%;
}
.intro {
  align-self: end;
  min-width: 0;
  padding-top: 14px;
}
.eyebrow {
  color: var(--accent);
  font-weight: 700;
  letter-spacing: 0.16em;
  font-size: 15px;
}
.eyebrow span {
  opacity: 0.5;
  margin: 0 8px;
}
.showcase h1 {
  font:
    700 clamp(40px, 4.4vw, 78px) / 1.14 Georgia,
    'PMingLiU',
    serif;
  letter-spacing: 0.04em;
  color: inherit;
  overflow-wrap: anywhere;
  margin: 18px 0;
}
@media (min-width: 821px) {
  .showcase h1:lang(en),
  .showcase h1:lang(ja) {
    font-size: clamp(34px, 3vw, 54px);
    text-wrap: balance;
  }
}
.intro p {
  text-wrap: balance;
  font-size: clamp(16px, 1.16vw, 21px);
  max-width: 21em;
  letter-spacing: 0.04em;
  line-height: 1.85;
  margin: 0 0 20px;
  color: #f8ecdf;
}
.offer { display:flex; align-items:center; gap:14px 24px; flex-wrap:wrap; }
.terms { display:grid; gap:2px; font-size:14px; text-align:left; }
.terms strong { color:var(--accent); font-size:clamp(21px,1.8vw,30px); line-height:1.2; }
.showcase .go {
  color: #26182a;
  background:linear-gradient(110deg,#ffe7af,#ffc55c);
  border-radius:999px;
  padding:0 22px;
  font-weight: 700;
  font-size: 17px;
  display: inline-flex;
  align-items: center;
  gap: 12px;
  min-height: 44px;
}
.showcase .go:hover {
  background:#ffe4ae;
  color:#26182a;
}
.switch {
  display: flex;
  gap: 16px;
  margin-top: 20px;
  align-items: flex-start;
}
.showcase button {
  border: 0;
  background: none;
  font: inherit;
  color: inherit;
  padding: 0;
  cursor: pointer;
  min-height: 44px;
}
.switch button {
  width: clamp(76px, 7vw, 112px);
  border-radius: 16px;
  padding: 4px;
  border: 2px solid transparent;
  background: #ffffff29;
}
.switch button:is([aria-pressed='true'], :hover) {
  border-color: var(--accent);
}
.showcase :is(button, a, input, .model):focus-visible {
  outline: 3px solid #fff;
  outline-offset: 3px;
}
.panel {
  grid-column: 2;
  grid-row: 1/4;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 0;
  min-height: clamp(462px, min(39vw, 59vh), 660px);
  position: relative;
}
.stage {
  position: relative;
  width: 100%;
  height: clamp(320px, min(29vw, 45vh), 520px);
  container-type: size;
  user-select: none;
}
.model {
  width: 100%;
  height: 100%;
  display: block;
  cursor: grab;
  touch-action: pan-y;
  opacity: 0;
}
.model.visible {
  opacity: 1;
}
.model:active {
  cursor: grabbing;
}
.poster {
  position: absolute;
  inset: 0;
  margin: auto;
  width: min(75%, 82cqh);
  border-radius: 22px;
}
.tags {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.tags span {
  display: flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  position: absolute;
  transform: translateY(-50%);
  color: #fff3ce;
  font-size: 14px;
  text-shadow: 0 1px 3px #000;
}
.tags .rev {
  flex-direction: row-reverse;
  transform: translate(-100%, -50%);
}
.tags .mid {
  transform: translate(-50%, -50%);
}
.tags span:not(.mid):before {
  content: '';
  width: 5cqh;
  height: 1px;
  background: #ffd997;
}
.buttons,
.controls,
.tip,
.gold {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
}
.buttons {
  margin: 4px auto 10px;
  flex-wrap: wrap;
}
.buttons button {
  border-radius: 30px;
  border: 1px solid #ffe1af88;
  padding: 0 22px;
  background: #11172c88;
  font-weight: 700;
}
.buttons .gold {
  color: #231531;
  background: linear-gradient(120deg, #ffe39b, #ffb859);
  box-shadow: 0 4px 24px #ff9b3020;
}
.gold svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
}
.controls {
  border: 1px solid #ffffff40;
  border-radius: 27px;
  background: #0c1225bb;
  max-width: 100%;
}
.controls button {
  font-size: 24px;
  width: 46px;
  border-radius: 50%;
}
.controls input {
  width: clamp(105px, 13vw, 238px);
  min-width: 0;
  height: 32px;
  accent-color: #ffcb6b;
  cursor: pointer;
}
.controls button:hover,
.buttons .act:hover {
  background: #383248;
}
.buttons .gold:hover {
  background: #ffe5b6;
}
.tip,
.notice {
  font-size: 13px;
  color: #fff2dc;
  text-shadow: 0 1px 4px #110a23;
}
.tip button {
  color: var(--accent);
  text-decoration: underline;
  white-space: nowrap;
  text-underline-offset: 4px;
}
.notice {
  align-self: end;
  grid-row: 3;
}
@media (prefers-reduced-motion: no-preference) {
  .intro {
    animation: arrive 0.48s ease-out;
  }
  .model,
  .switch button {
    transition:
      opacity 0.35s,
      transform 0.3s;
  }
  .switch button:hover {
    transform: translateY(-4px);
  }
}
@keyframes arrive {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
}
@media (max-width: 950px) {
  .intro,
  .switch,
  .notice {
    margin-left: 0;
  }
  .switch {
    gap: 8px;
  }
  .showcase h1 {
    font-size: 36px;
  }
  .buttons button {
    padding: 0 14px;
  }
  .tags span {
    font-size: 12px;
  }
}
@media (max-width: 820px) {
  .showcase {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 18px 12px 12px;
    text-align: center;
    border-radius: 18px;
  }
  .intro {
    align-self: center;
    padding: 0;
  }
  .eyebrow {
    font-size: 12px;
  }
  .showcase h1 {
    font-size: clamp(28px, 8vw, 43px);
    margin: 6px 0;
  }
  .intro p {
    font-size: 14px;
    line-height: 1.65;
    margin: 0 auto;
  }
  .offer { justify-content:center; margin-top:12px; gap:8px 14px; }
  .terms { font-size:12px; }
  .showcase .go { padding:0 16px; font-size:14px; min-height:42px; }
  .panel {
    width: 100%;
    min-height: 0;
  }
  .stage {
    height: clamp(218px, 62vw, 335px);
  }
  .switch {
    margin: 9px auto 0;
    gap: 12px;
  }
  .switch button {
    width: 58px;
    padding: 2px;
  }
  .tags span {
    font-size: 11px;
    gap: 3px;
  }
  .tags span:not(.mid):before {
    width: 10px;
  }
  .notice {
    align-self: center;
    font-size: 11px;
  }
  .tip {
    font-size: 12px;
    gap: 8px;
  }
  .buttons {
    font-size: 14px;
    gap: 8px;
  }
  .buttons button {
    padding: 0 11px;
  }
  .gold {
    gap: 5px;
  }
  .controls input {
    width: min(37vw, 206px);
  }
}
@media (max-width: 820px) {
  .tags span:lang(ja) {
    font-size: 10px;
    letter-spacing: -0.07em;
  }
  .tags .rev:lang(ja) {
    max-width: 20%;
    white-space: normal;
    line-height: 1.15;
  }
  .showcase button {
    scroll-margin-block: 154px 80px;
  }
  .showcase .controls input {
    scroll-margin-block: 154px 80px;
  }
}
.hint {
  font-size: 12px;
  color: #ffefda;
  text-align: center;
  line-height: 1.4;
}
.tip {
  flex-wrap: wrap;
  gap: 0 18px;
}
.tags span {
  font-size: 13px;
  gap: 4px;
}
.tags span:not(.mid):before {
  width: min(3cqh, 18px);
}
@media (min-width: 821px) {
  .stage {
    height: clamp(335px, min(32vw, 48vh), 547px);
  }
  .panel {
    min-height: clamp(513px, min(42vw, 64vh), 715px);
  }
}
@media (max-width: 820px) {
  .tags span {
    font-size: 10px;
    gap: 2px;
  }
  .tags span:not(.mid):before {
    width: 7px;
  }
  .tip {
    gap: 0 12px;
  }
  .stage {
    height: clamp(236px, 72vw, 370px);
  }
  .tip button {
    font-size: 12px;
  }
  .hint {
    font-size: 11px;
  }
}
@media (max-width: 430px) {
  .tags span:lang(en),
  .tags span:lang(ja) {
    font-size: 9px;
    letter-spacing: -0.04em;
  }
  .tags span:not(.mid):before {
    width: 4px;
  }
  .tip:lang(en) {
    gap: 0 7px;
  }
}
/* Gallery mode keeps the controls in view and leaves scrolling to the shopper. */
.showcase.embedded {
  display:block;
  container-type:inline-size;
  padding:0 6px 12px;
  text-align:center;
  border-radius:14px;
}
.embedded .panel { min-height:0; width:100%; }
.embedded .stage { height:min(78cqw,46dvh,510px); }
.embedded .notice { margin:5px auto 0; font-size:11px; }
.embedded .controls input { width:min(44cqw,210px); }
.embedded .tip button { min-height:40px; }
@container (max-width: 490px) {
  .stage .tags span { font-size:10px; gap:2px; letter-spacing:-.04em; }
  .stage .tags span:not(.mid):before { width:4px; }
  .embedded .buttons { gap:6px; font-size:14px; }
  .embedded .buttons button { padding-inline:12px; }
  .embedded .tip { font-size:12px; column-gap:10px; }
  .embedded .hint { font-size:11px; }
}
.embedded .hint:has(.parts-list) { display:grid; height:auto; gap:4px; white-space:normal }
.parts-list { font-weight:700; color:#ffe0a5; line-height:1.6 }
</style>
