<script setup lang="ts">
import { computed,ref,watch } from 'vue'
import type { PublicProduct } from '@/api/catalog'
import { locale,tr } from '@/i18n'
import stories from '@/brand/seriesStories.json'
import { collectible } from '@/utils/collectibleDisplay'
import { useFavorites } from './useFavorites'
import ProductCover from './ProductCover.vue'
import FavoriteButton from './FavoriteButton.vue'

const props=defineProps<{items:PublicProduct[]}>()
const fav=useFavorites()
const cast=computed(()=>props.items.flatMap(item=>{
  const design=collectible(item)
  const series=design?.alt.match(/《(.+?)》/)?.[1]
  if (!design || !series || !Object.prototype.hasOwnProperty.call(stories,series)) return []
  return [{item,design,series,theme:stories[series as keyof typeof stories]}]
}))
const selected=ref('')
watch(()=>props.items,()=>{selected.value=''})
const hero=computed(()=>cast.value.find(row=>row.item.id===selected.value)??cast.value[0])
const saved=computed(()=>cast.value.filter(({item})=>fav.has(item.id)).length)
const consistent=computed(()=>hero.value && cast.value.length===props.items.length && cast.value.every(c=>c.series===hero.value.series))
</script>

<template>
  <section v-if="consistent && hero" class="series-show" :style="{'--base':hero.theme.base,'--accent':hero.theme.accent}" :aria-label="tr('角色圖鑑')">
    <div class="story">
      <small>{{ tr('作品系列') }} / {{ tr('角色圖鑑') }}</small>
      <h2>{{ hero.item.work }}</h2>
      <p>{{ hero.theme.story[locale] }}</p>
      <div v-if="fav.ready.value" class="progress-row">
        <span>{{ tr('已收藏') }} {{ saved }} / {{ cast.length }}</span>
        <progress :aria-label="tr('已收藏')" :max="cast.length" :value="saved"></progress>
      </div>
    </div>
    <div class="portrait" :key="hero.item.id">
      <router-link :to="'/shop/products/'+hero.item.id" :aria-label="hero.item.title"><ProductCover :image="hero.item.image" :category="hero.item.category" sizes="220px"/></router-link>
      <div aria-live="polite">
        <strong>{{ hero.item.title }}</strong>
        <p>{{ hero.design.caption[locale] }}</p>
        <router-link :to="'/shop/products/'+hero.item.id">{{ tr('查看商品') }} ↗</router-link>
        <FavoriteButton :product-id="hero.item.id" :title="hero.item.title" icon />
      </div>
    </div>
    <div class="cast" role="group" :aria-label="tr('角色圖鑑')">
      <button v-for="{item} in cast" :key="item.id" :aria-pressed="hero.item.id===item.id" :aria-label="item.title" type="button" @click="selected=item.id">
        <ProductCover :image="item.image" :category="item.category" sizes="72px"/>
        <span v-if="fav.ready.value && fav.has(item.id)" aria-hidden="true">♥</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.series-show { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1.15fr); align-items:center; gap:22px 6%; background:radial-gradient(ellipse at 68% 115%,var(--base),transparent 65%),linear-gradient(115deg,#101931,var(--base)); color:white; border-radius:22px; padding:clamp(18px,3vw,42px); margin-bottom:22px; overflow-wrap:anywhere }
.series-show h2 { color:white; font-size:clamp(26px,3vw,42px); letter-spacing:.04em; margin:8px 0; font-family:serif }
.series-show small { color:var(--accent); font-weight:bold; letter-spacing:.12em }
.series-show p { margin:8px 0 14px; max-width:33em; color:#f3f4fc; font-size:15px; line-height:1.8 }
.progress-row { display:flex; align-items:center; flex-wrap:wrap; gap:12px; font-size:14px }
progress { accent-color:var(--accent); height:10px; max-width:45% }
.portrait { display:grid; grid-template-columns:40% 1fr; align-items:center; gap:18px }
.portrait strong { font-size:21px }
.portrait div a { font-size:14px; color:var(--accent); margin-right:14px; font-weight:700 }
.series-show :deep(.cover) { width:100%; aspect-ratio:1; border-radius:14px; overflow:hidden }
.portrait :deep(.fav-wrap) { vertical-align:middle; position:relative }
.cast { grid-column:1/-1; display:flex; overflow-x:auto; gap:9px; padding:4px 4px 10px; scrollbar-width:thin }
.cast button { position:relative; flex:0 0 clamp(56px,6vw,76px); padding:3px; background:#ffffff15; border:2px solid transparent; border-radius:16px; cursor:pointer }
.cast button[aria-pressed=true] { border-color:var(--accent) }
.cast span { position:absolute; right:5px; bottom:5px; background:white; color:#be123c; width:20px; border-radius:50% }
@media(prefers-reduced-motion:no-preference) {
  .portrait { animation:arrive .28s ease-out }
  .cast button:hover { transform:translateY(-3px) }
  @keyframes arrive { from { opacity:.5; transform:translateY(6px) } }
}
@media(max-width:850px) {
  .series-show { grid-template-columns:minmax(0,1fr); gap:14px }
  .portrait { gap:12px; grid-template-columns:minmax(0,36%) minmax(0,1fr) }
  .portrait strong { font-size:17px }
  .series-show p { font-size:14px; line-height:1.6; margin:6px 0 }
}
</style>
