<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, onUnmounted, ref, watch } from 'vue'
import { tr } from '@/i18n'
import type { PickupStore } from '@/api/shipping'
import { brandLabel, storeLabel, distance, matchesStore, mapTiles, project, type Point } from '@/utils/pickup'

const props = defineProps<{ stores:PickupStore[]; selected?:PickupStore; recent:string[] }>()
const emit = defineEmits<{ choose:[store:PickupStore]; close:[] }>()
const dialog = ref<HTMLDialogElement>(), map = ref<HTMLElement>(), list = ref<HTMLElement>()
const city = ref(props.selected?.city || ''), district = ref(''), brand = ref(''), query = ref('')
const focusId = ref(props.selected?.storeId || '')
const cities = computed(()=>[...new Set(props.stores.map(s=>s.city))])
const brands = computed(()=>[...new Set(props.stores.map(brandLabel))])
const districts = computed(()=>[...new Set(props.stores.filter(s=>s.city===city.value).map(s=>s.district))])
const recentStores = computed(()=>props.recent.flatMap(id=>props.stores.filter(s=>s.storeId===id)))
const origin = ref<Point>(), locating = ref(false), denied = ref(false)
const results = computed(()=>{
  const found = props.stores.filter(s=>(!city.value || s.city===city.value)
    && (!district.value || s.district===district.value) && (!brand.value || brandLabel(s)===brand.value)
    && matchesStore(s,query.value))
  found.sort((a,b)=>cities.value.indexOf(a.city)-cities.value.indexOf(b.city))
  const here = origin.value
  return here ? found.sort((a,b)=>distance(a,here)-distance(b,here)) : found
})
const active = computed(()=>results.value.find(s=>s.storeId===focusId.value) || results.value[0])
function reset() { city.value=''; district.value=''; brand.value=''; query.value=''; focusId.value='' }
function locate() {
  locating.value=true
  denied.value=false
  function fail(){ locating.value=false; denied.value=true }
  if(!navigator.geolocation) return fail()
  navigator.geolocation.getCurrentPosition(({coords})=>{
    locating.value=false
    reset()
    origin.value={lat:coords.latitude,lng:coords.longitude}
    list.value?.scrollTo(0,0)
  },fail,{timeout:8000,maximumAge:60000})
}

const width = ref(0), height = ref(0), zoom = ref(13), offline = ref(false)
const dx = ref(0), dy = ref(0)
function center() { dx.value=0; dy.value=0 }
function select(s:PickupStore,scroll=false) {
  focusId.value=s.storeId
  center()
  if(scroll) list.value?.querySelector<HTMLElement>('[data-id="'+s.storeId+'"]')?.scrollIntoView({block:'nearest'})
}
watch(results, rows=>{focusId.value=rows[0]?.storeId || ''; center(); list.value?.scrollTo(0,0)})
function recentStore(s:PickupStore) {
  reset()
  // Filters update the list before focusing the saved pin.
  nextTick(()=>select(s,true))
}
const view = computed(()=>{
  const p = project(active.value || props.stores[0],zoom.value)
  return {x:p.x-width.value/2-dx.value, y:p.y-height.value/2-dy.value}
})
const tiles = computed(()=>offline.value || !active.value || !width.value ? [] :
  mapTiles(view.value.x,view.value.y,width.value,height.value,zoom.value))
const pins = computed(()=>results.value.flatMap((s,i)=>{
  const p=project(s,zoom.value), x=p.x-view.value.x, y=p.y-view.value.y
  return x<0 || y<0 || x>width.value || y>height.value ? [] : [{s,x,y,num:i+1}]
}))
let drag:{pointer:number; x:number; y:number}|undefined
function start(e:PointerEvent) {
  if(e.button || !e.isPrimary || (e.target as Element).closest('button,a')) return
  map.value?.setPointerCapture(e.pointerId)
  drag={pointer:e.pointerId,x:e.clientX-dx.value,y:e.clientY-dy.value}
}
function move(e:PointerEvent) {
  if(!drag || e.pointerId!==drag.pointer) return
  const limit = 256 * 2**(zoom.value-10)
  dx.value=Math.max(-limit,Math.min(limit,e.clientX-drag.x))
  dy.value=Math.max(-limit,Math.min(limit,e.clientY-drag.y))
}
let observer:ResizeObserver
onMounted(()=>{
  dialog.value!.showModal()
  dialog.value!.querySelector<HTMLButtonElement>('.close-map')?.focus({preventScroll:true})
  observer=new ResizeObserver(([entry])=>{width.value=entry.contentRect.width; height.value=entry.contentRect.height})
  observer.observe(map.value!)
  if(active.value) select(active.value,true)
})
onBeforeUnmount(()=>dialog.value?.close())
onUnmounted(()=>observer?.disconnect())
</script>

<template>
 <Teleport to="body">
  <dialog ref="dialog" class="finder" aria-labelledby="finder-heading" @cancel.prevent="emit('close')">
   <div class="frame">
    <header>
     <div><h2 id="finder-heading">{{ tr('選擇取貨門市') }}</h2><small>{{ tr('展示門市與座標皆為模擬，請勿前往取貨。') }}</small></div>
     <button type="button" :aria-label="tr('關閉')" class="close-map" @click="emit('close')">×</button>
    </header>
    <div class="filters">
     <div class="search-line">
      <input type="search" v-model="query" autocomplete="off" :placeholder="tr('搜尋店名、地址或店號')" :aria-label="tr('搜尋店名、地址或店號')" />
      <button type="button" @click="locate" :disabled="locating"><i class="bi bi-crosshair" aria-hidden="true"></i> {{ locating ? tr('定位中') : tr('離我最近') }}</button>
     </div>
     <div class="filters-line">
      <select :aria-label="tr('超商品牌')" v-model="brand"><option value="">{{ tr('全部品牌') }}</option><option v-for="b in brands" :key="b">{{ b }}</option></select>
      <select :aria-label="tr('縣市')" v-model="city" @change="district=''"><option value="">{{ tr('全部縣市') }}</option><option v-for="c in cities" :key="c">{{ c }}</option></select>
      <select :aria-label="tr('行政區')" v-model="district" :disabled="!city"><option value="">{{ tr('全部區域') }}</option><option v-for="d in districts" :key="d">{{ d }}</option></select>
     </div>
     <small v-if="denied" role="status">{{ tr('無法定位，請改用縣市或關鍵字搜尋。') }}</small>
     <div v-if="recentStores.length" class="recent"><small>{{ tr('最近選過') }}</small>
      <button type="button" v-for="s in recentStores" :key="s.storeId" @click="recentStore(s)">{{ storeLabel(s) }}</button>
     </div>
    </div>
    <div class="split">
     <div class="map" ref="map" @pointerdown="start" @pointermove="move" @lostpointercapture="drag=undefined">
      <img v-for="tile in tiles" :key="tile.url" :src="tile.url" alt="" draggable="false" referrerpolicy="origin" :style="{left:tile.left+'px',top:tile.top+'px'}" @error="offline=true" />
      <small v-if="offline && active" class="offline">{{ tr('底圖暫時無法載入，顯示相對位置') }} <button type="button" @click="offline=false">{{ tr('重試') }}</button></small>
      <div class="controls" v-if="active">
       <button type="button" :aria-label="tr('放大')" :disabled="zoom>=17" @click="zoom++;center()">+</button>
       <button type="button" :aria-label="tr('縮小')" :disabled="zoom<=12" @click="zoom--;center()">−</button>
       <button type="button" :aria-label="tr('回到選取門市')" @click="center"><i class="bi bi-crosshair" aria-hidden="true"></i></button>
      </div>
      <button type="button" v-for="pin in pins" :key="pin.s.storeId" class="pin"
        :style="{left:pin.x+'px',top:pin.y+'px'}" :aria-pressed="pin.s===active"
        :aria-label="brandLabel(pin.s)+' '+storeLabel(pin.s)" @click="select(pin.s,true)">
       <span><b>{{ pin.num }}</b></span>
      </button>
      <a class="credit" v-if="!offline && active" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>
     </div>
     <div class="results" ref="list">
      <button v-for="(s,i) in results" :key="s.storeId" type="button" :data-id="s.storeId" :aria-pressed="active===s" @click="select(s)">
       <span class="num">{{ i+1 }}</span>
       <span><strong>{{ brandLabel(s) }} · {{ storeLabel(s) }}</strong> <small v-if="origin">{{ distance(s,origin).toFixed(1) }} km</small>
       <small class="address">{{ s.address }} · {{ s.storeId }}</small></span>
      </button>
     </div>
     <div v-if="!active" class="empty-map"><p>{{ tr('找不到符合條件的門市') }}</p><button type="button" @click="reset">{{ tr('清除篩選') }}</button></div>
    </div>
    <footer>
     <div v-if="active" aria-live="polite"><strong>{{ brandLabel(active) }} · {{ storeLabel(active) }}</strong><small class="address">{{ active.address }}</small></div>
     <button type="button" class="choose" :disabled="!active" @click="active && emit('choose',active)">{{ tr('確認門市') }}</button>
    </footer>
   </div>
  </dialog>
 </Teleport>
</template>
<style scoped>
:global(body:has(dialog.finder[open])){overflow:hidden}
.finder{width:min(980px,94vw);height:min(760px,92dvh);max-width:none;max-height:none;border:0;border-radius:20px;margin:auto;padding:0;color:#191e39;background:white;font:15px/1.45 system-ui,sans-serif;overflow:auto}
.finder::backdrop{background:#08133399}
.frame{height:100%;min-height:500px;display:flex;flex-direction:column}
header,footer,.search-line,.recent{display:flex;gap:10px;align-items:center;justify-content:space-between}
header,footer{padding:16px 22px}
h2{font-size:21px;color:inherit;margin:0 0 3px}
small{color:#535e74;font-size:13px}
button,select,input{padding:9px 12px;min-width:0;min-height:42px;background:white;color:inherit;border:1px solid #d4d9e5;border-radius:10px;font:inherit}
button{cursor:pointer;font-weight:600}
button:disabled,select:disabled{opacity:.55;cursor:default}
button:hover:enabled{background:#f2f5ff}
.close-map{font-size:24px;line-height:1;width:42px;padding:0}
.filters{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:0 22px 16px}
.search-line input{flex:1}
.filters-line{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.filters small,.recent{grid-column:1/-1}
.recent{justify-content:flex-start;gap:6px;overflow:auto;white-space:nowrap}
.recent button{font-size:13px;min-height:32px;border-radius:30px;padding:4px 9px}
.split{flex:1;min-height:0;display:grid;grid-template-columns:38% 1fr;grid-template-rows:100%;border-block:1px solid #dce0ec;position:relative}
.results{overflow:auto;overscroll-behavior:contain;grid-area:1/1}
.results button{display:flex;gap:12px;width:100%;border:0;border-radius:0;border-bottom:1px solid #e3e7f0;padding:16px;align-items:center;text-align:left;font-weight:400}
.results button[aria-pressed=true]{background:#fff7dc;box-shadow:inset 4px 0 #e69907}
.results button:focus-visible{outline-offset:-3px}
.address{display:block;margin-top:4px}
.num{display:grid;place-items:center;flex:none;width:30px;height:30px;border-radius:50%;background:#191e39;color:white}
[aria-pressed=true] .num{background:#ba420d}
.map{position:relative;overflow:hidden;touch-action:none;user-select:none;cursor:grab;isolation:isolate;background-color:#edf3f2;background-image:radial-gradient(#afc2c2 1px,transparent 1px);background-size:16px 16px}
.map:active{cursor:grabbing}
.map img{position:absolute;pointer-events:none;width:256px;height:256px;max-width:none}
.controls{display:grid;gap:4px;position:absolute;top:10px;right:10px;z-index:3}
.controls button{width:40px;padding:0;min-height:40px;font-size:20px;box-shadow:0 2px 8px #1e234020}
.credit,.offline{position:absolute;bottom:0;right:0;padding:3px 7px;font-size:11px;background:#fffffff0;color:#23395a;z-index:2}
.offline button{padding:3px 8px;min-height:30px}.pin{position:absolute;transform:translate(-50%,-90%);border:none;background:transparent!important;width:42px;height:44px;padding:3px;display:grid;place-items:center}
.pin span{width:34px;height:34px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#191e39;box-shadow:0 2px 8px #19244445;border:2px solid white;display:grid;place-items:center;color:white}
.pin b{transform:rotate(45deg)}
.pin[aria-pressed=true]{z-index:1}
.pin[aria-pressed=true] span,.pin:hover span{background:#ba420d}
.empty-map{position:absolute;inset:0;background:#f5f7fb;display:grid;place-content:center;text-align:center}
.choose{background:#191e39;color:white;padding:12px 22px;flex:none}
.choose:hover:enabled{background:#323a63}
@media(max-width:850px){.filters{grid-template-columns:1fr}.split{grid-template-columns:45% 1fr}}
@media(max-width:680px){
 .finder{width:100%;height:100dvh;border-radius:0;font-size:14px}
 .frame{min-height:560px}
 header,footer{padding:12px 14px}
 footer{padding-bottom:max(12px,env(safe-area-inset-bottom))}
 h2{font-size:18px}
 .filters{padding:0 14px 12px;gap:8px}
 select,input{font-size:16px;padding:6px}
 .filters-line select{font-size:14px}
 .split{grid-template-columns:100%;grid-template-rows:minmax(154px,46%) 1fr}
 .results{grid-area:2/1}
 .results button{padding:12px 14px}
 .choose{padding:12px}
 small{font-size:12px}
}
</style>
