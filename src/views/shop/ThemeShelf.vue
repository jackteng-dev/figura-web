<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { tr } from '@/i18n'
import type { PublicProduct } from '@/api/catalog'
import { homePicks, type Theme } from './homePicks'
import { buyState } from './useCatalog'
import ProductCard from './ProductCard.vue'

const props = defineProps<{ products: PublicProduct[]; minute: number }>()
const themes = computed(() => homePicks(props.products, product => {
  const state = buyState(product)
  return state.kind === 'stock' || state.kind === 'stock-pre' ||
    (state.kind === 'pre' && Date.parse(state.batch.deadlineAt) > props.minute)
}))
const route = useRoute()
const router = useRouter()
function choose(theme: Theme) {
  void router.replace({ path: route.path, query: { ...route.query, theme } })
}
const selected = computed(() => themes.value.find(t => t.theme === route.query.theme) ?? themes.value[0])
const copy = computed(() => ({
  sky: [tr('星空'), tr('夜空觀測隊'), tr('在星座與軌道之間，找出藏在星圖裡的小動物。')],
  grove: [tr('森林'), tr('溫室裡的住客'), tr('玻璃屋裡，葉片、花窗和青苔都成了小動物的家。')],
  snow: [tr('冬日'), tr('雪夜修理舖'), tr('循著煙囪的暖光，看看今晚是誰在照顧火爐。')],
  candy: [tr('甜點'), tr('午後甜點攤'), tr('從奶泡到糖盒，挑一位陪你喝下午茶的夥伴。')],
}))
</script>

<template>
  <section v-if="selected" aria-labelledby="home-themes" class="themes">
    <div class="shop-section-head">
      <h2 id="home-themes">{{ tr('主題選物') }}</h2>
      <div v-if="themes.length > 1" class="choices" role="group" aria-labelledby="home-themes">
        <button v-for="{theme} in themes" :key="theme" type="button" :class="theme"
          :aria-pressed="selected.theme === theme" @click="choose(theme)">
          <span aria-hidden="true"></span>{{ copy[theme][0] }}
        </button>
      </div>
    </div>
    <div class="shelf" :key="selected.theme" :class="selected.theme">
      <div class="story">
        <svg viewBox="0 0 340 178" fill="none" aria-hidden="true">
          <g stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <g v-if="selected.theme === 'sky'">
              <ellipse cx="185" cy="101" rx="165" ry="55" transform="rotate(-20 185 101)" opacity=".5"/>
              <circle cx="200" cy="89" r="58" fill="var(--deep)"/>
              <path d="M145 71q29 13 74-36M148 112q46 12 105-48M178 142q47-6 79-45" opacity=".55"/>
              <ellipse cx="200" cy="89" rx="110" ry="13" transform="rotate(-22 200 89)"/>
              <circle cx="60" cy="122" r="9" fill="var(--accent)"/>
              <path d="m26 49 38 24 33-37 29 15" stroke-dasharray="3 5"/>
              <path d="M64 59v26M51 73h26M291 108v28M277 122h28"/>
            </g>
            <g v-else-if="selected.theme === 'grove'">
              <path d="M24 170Q171 112 283 34M219 170Q190 101 244 34Q282-15 321 13Q343 102 219 170Z"/>
              <path d="M219 170Q290 103 321 13M240 147l-5-48M264 117l50-38M282 91l5-54M130 153Q110 31 18 45Q11 126 130 153ZM27 52l102 101M74 99l-2-33M99 124l-47-14M129 152Q91 83 163 25Q212 82 129 152ZM160 40l-31 112"/>
              <circle cx="44" cy="17" r="4"/><circle cx="187" cy="144" r="7"/>
            </g>
            <g v-else-if="selected.theme === 'snow'">
              <path d="M0 140Q86 103 193 153T357 127M0 172Q187 116 340 154M103 94l72-62 73 62-10 9-63-53-62 53ZM120 98v37M231 98v41M140 62V35h14v15M143 24q-13-9 4-21M188 135v-34h20v34M175 77v20M164 87h21"/>
              <circle cx="175" cy="87" r="11"/>
              <path d="M24 126l19-29H32l16-21H37l18-33 20 33H64l16 21H69l18 29M268 124l24-34h-13l17-25h-11l18-36 22 36h-10l17 25h-14l21 34"/>
            </g>
            <g v-else>
              <path d="M40 157h260M93 143q-4-47 14-77h135q21 43 8 77zM100 93q19-20 35 1t36-1q18-19 34 0t42 0M101 124h150M87 144h173l-14 13H98ZM122 65q-2-18 20-28 5 16 25 17l9 11M188 65q0-23 38-27-6 8 4 27M182 31q-2-25 17-28"/>
              <circle cx="176" cy="46" r="17" fill="var(--deep)"/>
              <path d="M56 66v30M41 81h30M277 32v22M266 43h22"/>
            </g>
          </g>
          <g fill="currentColor">
            <path d="M98 26q1 9 10 10-9 1-10 10-1-9-10-10 9-1 10-10M261 15q1 8 9 9-8 1-9 9-1-8-9-9 8-1 9-9"/>
            <circle cx="16" cy="87" r="2"/><circle cx="125" cy="51" r="2.5"/><circle cx="309" cy="137" r="3"/>
          </g>
        </svg>
        <span>{{ selected.work }}</span>
        <h3 aria-live="polite">{{ copy[selected.theme][1] }}</h3>
        <p>{{ copy[selected.theme][2] }}</p>
        <router-link :to="{path:'/shop/products', query:{work:selected.work}}">
          {{ tr('逛完整系列') }} <span aria-hidden="true">↗</span>
        </router-link>
      </div>
      <ProductCard v-for="product in selected.picks" :key="product.id" :product="product" interactive />
    </div>
  </section>
</template>

<style scoped>
.sky { --deep:#24264c; --light:#414a83; --accent:#ffe09c; }
.grove { --deep:#153f38; --light:#347066; --accent:#d9eea3; }
.snow { --deep:#163659; --light:#3f6686; --accent:#bcefff; }
.candy { --deep:#61283a; --light:#a24757; --accent:#ffd1ba; }
.themes h2 { font-size:clamp(20px,1.8vw,29px); }
.choices { display:flex; flex-wrap:wrap; gap:6px; }
.choices button { display:flex; align-items:center; gap:8px; padding:0 17px; min-height:42px; font:inherit; font-size:15px; font-weight:700; cursor:pointer; border-radius:24px; color:var(--deep); border:1px solid #d9dfea; background:white; }
.choices span { width:9px; height:9px; border-radius:50%; background:var(--light); }
.choices button:hover { border-color:var(--deep); }
.choices button[aria-pressed=true] { color:white; background:var(--deep); border-color:var(--deep); }
.choices button[aria-pressed=true] span { background:var(--accent); }
.shelf { display:grid; grid-template-columns:1.24fr repeat(4,minmax(0,1fr)); gap:16px; }
.story { isolation:isolate; display:flex; flex-direction:column; align-items:flex-start; position:relative; overflow:hidden; border-radius:16px; padding:clamp(20px,2vw,34px); padding-bottom:130px; background:linear-gradient(140deg,var(--deep),var(--light)); color:white; overflow-wrap:anywhere; }
.story svg { color:var(--accent); position:absolute; bottom:-6px; left:0; width:100%; height:min(125px,38%); z-index:-1; opacity:.85; }
.story > span { color:var(--accent); font-weight:700; font-size:14px; letter-spacing:.09em; }
.story h3 { color:white; font:700 clamp(23px,2.1vw,37px)/1.25 Georgia, 'PMingLiU',serif; margin:12px 0; text-wrap:balance; }
.story p { margin:0 0 18px; font-size:15px; line-height:1.7; color:#fffffff0; }
.story a { display:inline-flex; align-items:center; gap:14px; min-height:42px; padding:0 18px; border-radius:24px; font-weight:700; font-size:14px; background:var(--accent); color:var(--deep); }
.story a:hover { background:white; }
.choices button:focus-visible,.story a:focus-visible { outline:3px solid #d99422; outline-offset:3px; }
@media (prefers-reduced-motion:no-preference) {
  .shelf { animation:unveil .28s ease-out; }
  .story svg { transition:transform .45s ease-out; }
  .story:hover svg { transform:translateY(-4px) scale(1.06); }
}
@keyframes unveil { from { opacity:.55; transform:translateY(5px); } }
@media(max-width:1140px) {
  .shelf { grid-template-columns:repeat(4,minmax(0,1fr)); gap:12px; }
  .story { grid-column:1/-1; padding:20px 38% 20px 24px; }
  .story svg { left:auto; right:2%; width:35%; height:100%; }
  .story h3 { margin:5px 0; }
  .story p { margin:0 0 10px; }
}
@media(max-width:820px) {
  .shelf { grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; }
  .choices button { padding:0 11px; font-size:14px; gap:5px; }
}
@media(max-width:570px) {
  .story { padding:18px; }
  .story svg { width:41%; height:auto; right:0; bottom:2px; }
  .story p { max-width:83%; padding-bottom:10px; }
  .choices { width:100%; display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:4px; }
  .choices button { padding:0 3px; justify-content:center; font-size:13px; }
  .choices span { flex-shrink:0; }
  .choices:lang(en),.choices:lang(ja) { grid-template-columns:repeat(2,minmax(0,1fr)); }
}
</style>
