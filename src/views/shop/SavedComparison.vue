<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { createOfferReader } from '@/utils/savedOffers'
import { tr } from '@/i18n'
import { MATERIAL_LABELS, type PublicProduct } from '@/api/catalog'
import { collectible, conceptMaterial } from '@/utils/collectibleDisplay'
import { buyState, productPrice, shortDate } from './useCatalog'
import { arrivalLabel } from '@/utils/shopTiming'
import ProductCover from './ProductCover.vue'

const props = defineProps<{ items: PublicProduct[] }>()
const dialog = ref<HTMLDialogElement>()
const selection = ref<string[]>([])
const changes=createOfferReader()
const notices=ref<{id:string;title:string;labels:string[]}[]>([])
watch(()=>props.items,items=>{
  notices.value=items.flatMap(item=>{
    const state=changes(item,Date.now())
    const labels=[]
    if(state.closing) labels.push(tr('48 小時內截單'))
    if(state.cheaper) labels.push(tr('較上次查看時降價'))
    if(state.restocked) labels.push(tr('已補貨'))
    return labels.length ? [{id:item.id,title:item.title,labels}] : []
  })
},{immediate:true})
const selected = computed(()=>props.items.filter(p=>selection.value.includes(p.id)))
watch(()=>props.items.map(p=>p.id), ids=>{
  selection.value=selection.value.filter(id=>ids.includes(id))
  if(ids.length<2) dialog.value?.close()
})
function facts(p:PublicProduct) {
  const design=collectible(p)
  const state=buyState(p)
  const batch=state.kind==='pre'||state.kind==='stock-pre'?state.batch:undefined
  return [
    productPrice(p,state),
    design ? tr('約 {cm} 公分',{cm:design.cm}) : p.specs?.heightMm ? p.specs.heightMm+' mm':'—',
    design ? conceptMaterial(design) : p.specs?.materials?.map(key=>tr(MATERIAL_LABELS[key]||key)).join('、') || '—',
    batch ? shortDate(batch.deadlineAt) : '—',
    batch ? arrivalLabel(p.preorder ?? batch) || '—' : '—'
  ]
}
const labels=computed(()=>[tr('價格'),tr('全高'),tr('材質'),tr('截單'),tr('預計到貨')])
const rows=computed(()=>selected.value.map(p=>({p,values:facts(p)})))
</script>
<template>
  <p v-for="notice in notices" :key="notice.id" class="offer-notice">
    <router-link :to="'/shop/products/'+notice.id">{{ notice.title }} · {{ notice.labels.join(' · ') }} →</router-link>
  </p>
  <button v-if="items.length>=2" type="button" class="shop-button ghost compare-trigger" @click="dialog?.showModal()">{{ tr('比較商品') }}</button>
  <dialog ref="dialog" class="compare" :aria-label="tr('比較商品')">
    <header><h2>{{ tr('比較商品') }}</h2><button type="button" :aria-label="tr('關閉')" @click="dialog?.close()">×</button></header>
    <p>{{ tr('從本頁挑選 2 至 4 款。AI 商品尺寸與材質為概念設定。') }}</p>
    <div class="choices" role="group" :aria-label="tr('比較商品')">
      <label v-for="p in items" :key="p.id"><input v-model="selection" type="checkbox" :value="p.id" :disabled="selection.length>=4&&!selection.includes(p.id)"> {{ p.title }}</label>
    </div>
    <div class="compare-table" v-if="rows.length>=2" tabindex="0">
      <table :aria-label="tr('比較商品')">
        <thead><tr><th scope="col"><span class="visually-hidden">{{ tr('商品規格') }}</span></th><th scope="col" v-for="{p} in rows" :key="p.id">
          <router-link :to="'/shop/products/'+p.id" @click="dialog?.close()"><ProductCover :image="p.image" :category="p.category" sizes="105px"/>{{ p.title }}</router-link>
        </th></tr></thead>
        <tbody><tr v-for="(label,i) in labels" :key="label">
          <th scope="row">{{ label }}</th><td v-for="row in rows" :key="row.p.id">{{ row.values[i] }}</td>
        </tr></tbody>
      </table>
    </div>
  </dialog>
</template>
<style scoped>
.offer-notice { padding:10px 14px; background:#fff4d9; border-radius:10px; overflow-wrap:anywhere }
.compare-trigger { margin:0 0 16px }
.compare { border:0; border-radius:20px; padding:clamp(12px,3vw,24px); width:min(840px,95vw); max-width:95vw; max-height:88dvh; color:var(--navy); overscroll-behavior:contain }
.compare::backdrop { background:#11183099 }
header { display:flex; align-items:center; justify-content:space-between; position:sticky; top:0; background:white; z-index:2 }
header button { border:none; border-radius:50%; width:44px; height:44px; font-size:22px; cursor:pointer }
.compare p { color:var(--muted); font-size:14px; margin-block:10px }
.choices { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:18px }
.choices label { display:flex; align-items:center; gap:6px; padding:8px; min-height:42px; border:1px solid var(--line); border-radius:10px; font-size:14px; cursor:pointer; overflow-wrap:anywhere }
.choices label:has(:checked) { background:#fff6d5; border-color:#d8a12a }
.compare-table { overflow:auto }
table { width:100%; border-collapse:collapse; font-size:14px; text-align:center }
th,td { border-bottom:1px solid var(--line); padding:12px 4px; min-width:122px; max-width:205px; overflow-wrap:anywhere }
tr>:first-child { min-width:60px; position:sticky; left:0; background:white; z-index:1 }
.compare :deep(.cover) { width:92px; aspect-ratio:1; margin:0 auto 8px; border-radius:12px; overflow:hidden }
</style>
