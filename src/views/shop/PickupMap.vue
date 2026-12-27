<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, shallowRef, ref, watch } from 'vue'
import { tr } from '@/i18n'
import type { PickupStore, PickupDirectory } from '@/api/shipping'
import { brandLabel,storeLabel,locationLabel,distance,normalize,searchIndex,mapTiles,
  project,unproject,groupPins,type Marker,type Point } from '@/utils/pickup'

const props=defineProps<{directory:PickupDirectory; selected?:PickupStore; recent:string[]}>()
const emit=defineEmits<{choose:[store:PickupStore]; close:[]}>()
const dialog=ref<HTMLDialogElement>(), map=ref<HTMLElement>(), list=ref<HTMLElement>()
const stores=props.directory.stores
const cities=[...new Set(stores.map(s=>s.city))].sort((a,b)=>a.localeCompare(b,'zh-TW'))
const brands=['7-ELEVEN','全家','萊爾富','OK mart']
const recentStores=props.recent.flatMap(id=>stores.filter(s=>s.storeId===id))
const city=ref(''), district=ref(''), brand=ref(''), query=ref(''), radius=ref(0)
const districts=computed(()=>[...new Set(stores.filter(s=>s.city===city.value).map(s=>s.district))])
const indexed=stores.map(s=>({s,text:searchIndex(s)}))
const initial=props.selected || recentStores[0] || stores.find(s=>s.city==='臺北市' && s.district==='中正區' && s.storeNumber && s.storeName) || stores[0]
const active=shallowRef<PickupStore|undefined>(initial)
const location=shallowRef<Point>(), locating=ref(false), denied=ref(false)
const distances=computed(()=>{
  const here=location.value
  return new Map(here ? stores.map(s=>[s.storeId,distance(here,s)]) : [])
})
function km(s:PickupStore){return distances.value.get(s.storeId) ?? Infinity}
function rangeText(s:PickupStore) {return km(s)<1 ? Math.round(km(s)*1000)+' m' : km(s).toFixed(1)+' km'}
const filtered=computed(()=>{
  const terms=query.value.trim().split(/\s+/).map(normalize).filter(Boolean)
  const rows=indexed.filter(({s,text})=>(!city.value || s.city===city.value)
    && (!district.value || s.district===district.value) && (!brand.value || brandLabel(s)===brand.value)
    && terms.every(term=>text.includes(term)) && (!radius.value || km(s)<=radius.value)).map(r=>r.s)
  return location.value ? rows.sort((a,b)=>km(a)-km(b)) : rows
})
const width=ref(0), height=ref(0), zoom=ref(14), offline=ref(false)
const center=shallowRef<Point>(initial)
const view=computed(()=>{
  const p=project(center.value,zoom.value)
  return {x:p.x-width.value/2,y:p.y-height.value/2,width:width.value,height:height.value,zoom:zoom.value}
})
const tiles=computed(()=>offline.value || !width.value || !filtered.value.length ? [] :
  mapTiles(view.value.x,view.value.y,width.value,height.value,zoom.value))
const points=computed(()=>filtered.value.map(store=>({store,...project(store,zoom.value)})))
const pins=computed(()=>{
  // The selected store anchors its own cluster so the highlighted pin stays accurate.
  const all=points.value
  const chosen=active.value && all.find(p=>p.store===active.value)
  return groupPins(chosen ? [chosen,...all.filter(p=>p!==chosen)] : all,view.value)
})
const areaOnly=ref(false), stack=shallowRef<PickupStore[]>(), count=ref(40)
const results=computed(()=>{
  if(stack.value)return stack.value
  if(areaOnly.value){
    const rows=pins.value.flatMap(p=>p.rows)
    // Reuse the distance ordering or catalog order on a wide view during drag.
    if(location.value || rows.length>500){
      const inFrame=new Set(rows)
      return filtered.value.filter(s=>inFrame.has(s))
    }
    return rows.sort((a,b)=>distance(center.value,a)-distance(center.value,b))
  }
  return filtered.value
})
const visibleRows=computed(()=>{
  const rows=results.value.slice(0,count.value)
  if(active.value && !rows.includes(active.value))rows.unshift(active.value)
  return rows
})
function top(){count.value=40;list.value?.scrollTo(0,0)}
function focus(s:PickupStore){
  active.value=s
  center.value=s
}
function chooseRow(s:PickupStore){
  cancelLocate()
  focus(s)
  if(zoom.value<16)zoom.value=16
}
let positionRequest=0
function cancelLocate(){
  positionRequest++
  locating.value=false
}
function reset(){
  cancelLocate()
  location.value=undefined
  city.value=''; district.value=''; brand.value=''; query.value=''; radius.value=0
  stack.value=undefined; areaOnly.value=false;denied.value=false
  top()
}
function clear(){
  reset()
  zoom.value=14
  focus(initial)
}
watch(filtered,rows=>{
  cancelLocate()
  stack.value=undefined;areaOnly.value=false;top()
  active.value=undefined
  if(rows.length){focus(rows[0]);zoom.value=rows.length===1?17:14}
},{flush:'sync'})
function recentStore(s:PickupStore){reset();chooseRow(s)}
function locate(){
  const request=++positionRequest
  locating.value=true
  denied.value=false
  function fail(){if(request===positionRequest){locating.value=false;denied.value=true}}
  if(!navigator.geolocation)return fail()
  navigator.geolocation.getCurrentPosition(({coords})=>{
    if(request!==positionRequest)return
    const chain=brand.value
    reset()
    brand.value=chain
    location.value={lat:coords.latitude,lng:coords.longitude}
  },fail,{timeout:8000,maximumAge:60000})
}
function allRows(){
  stack.value=undefined;areaOnly.value=false;top()
  if(filtered.value.length)focus(filtered.value[0])
}
function inspect(pin:Marker){
  top()
  if(pin.rows.length===1){chooseRow(pin.rows[0]);return}
  cancelLocate()
  const first=pin.rows[0]
  if(zoom.value>=18){
    areaOnly.value=true
    stack.value=pin.rows
    focus(first)
  }else{
    areaOnly.value=true
    stack.value=undefined
    active.value=undefined
    center.value=first
    zoom.value=Math.min(18,zoom.value+2)
  }
}
function changeZoom(by:number){
  zoom.value=Math.max(7,Math.min(18,zoom.value+by))
  if(stack.value){stack.value=undefined;areaOnly.value=true;top()}
}
let drag:{id:number;x:number;y:number;cx:number;cy:number}|undefined
function start(e:PointerEvent){
  if(e.button || !e.isPrimary || (e.target as Element).closest('button:not(.pin),a,.credit,.offline'))return
  const c=project(center.value,zoom.value)
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,cx:c.x,cy:c.y}
}
function move(e:PointerEvent){
  if(!drag || e.pointerId!==drag.id)return
  if(!(e.buttons & 1)){drag=undefined;return}
  const dx=drag.x-e.clientX,dy=drag.y-e.clientY
  // Touch browsers expand marker hit targets. Keep taps, capture a drag on the map.
  const el=map.value!
  if(!el.hasPointerCapture(e.pointerId)){
    if(Math.hypot(dx,dy)<6)return
    el.setPointerCapture(e.pointerId)
  }else if(Math.hypot(dx,dy)<4 && !areaOnly.value)return
  cancelLocate()
  const p=unproject(drag.cx+dx,drag.cy+dy,zoom.value)
  center.value={lat:Math.min(26.5,Math.max(21.7,p.lat)),lng:Math.min(122.2,Math.max(117.8,p.lng))}
  areaOnly.value=true;stack.value=undefined;active.value=undefined;top()
}
function pinName(pin:Marker){
  const s=pin.rows[0]
  return pin.rows.length>1?tr('查看 {n} 間門市',{n:pin.rows.length}):brandLabel(s)+' '+storeLabel(s)+' '+locationLabel(s)
}
function download(){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(props.directory)],{type:'application/json'}))
  a.download='figura-tw-osm.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
let observer:ResizeObserver
onMounted(()=>{
  dialog.value!.showModal()
  dialog.value!.querySelector<HTMLButtonElement>('.close-map')?.focus({preventScroll:true})
  observer=new ResizeObserver(([entry])=>{width.value=entry.contentRect.width;height.value=entry.contentRect.height})
  observer.observe(map.value!)
})
onBeforeUnmount(()=>{cancelLocate();dialog.value?.close();observer?.disconnect()})
</script>
<template>
 <Teleport to="body">
  <dialog ref="dialog" class="finder" aria-labelledby="finder-heading" @cancel.prevent="emit('close')">
   <div class="frame">
    <header>
     <div><h2 id="finder-heading">{{ tr('選擇取貨門市') }}</h2><small>{{ tr('模擬取貨，不寄送。部分門市資訊不完整。') }}</small></div>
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
      <button type="button" v-for="s in recentStores" :key="s.storeId" @click="recentStore(s)" :title="locationLabel(s)">{{ brandLabel(s) }} · {{ s.storeName || s.storeNumber || locationLabel(s) }}</button>
     </div>
     <div v-if="location" class="near">
      <span>{{ tr('依直線距離排序') }}</span>
      <select v-model.number="radius" :aria-label="tr('附近範圍')">
       <option :value="0">{{ tr('不限距離') }}</option>
       <option v-for="r in [1,3,5]" :value="r" :key="r">{{ r }} km</option>
      </select>
     </div>
    </div>
    <div class="split">
     <div class="map" ref="map" @pointerdown="start" @pointermove="move" @pointerup="drag=undefined" @pointercancel="drag=undefined" @lostpointercapture.self="drag=undefined">
      <img v-for="tile in tiles" :key="tile.url" :src="tile.url" alt="" draggable="false" referrerpolicy="origin" :style="{left:tile.left+'px',top:tile.top+'px'}" @error="offline=true" />
      <small v-if="offline" class="offline">{{ tr('底圖暫時無法載入，顯示相對位置') }} <button type="button" @click="offline=false">{{ tr('重試') }}</button></small>
      <div class="controls" v-if="filtered.length">
       <button type="button" :aria-label="tr('放大')" :disabled="zoom>=18" @click="changeZoom(1)">+</button>
       <button type="button" :aria-label="tr('縮小')" :disabled="zoom<=7" @click="changeZoom(-1)">−</button>
       <button type="button" :aria-label="tr('回到搜尋結果')" @click="allRows();zoom=15"><i class="bi bi-crosshair" aria-hidden="true"></i></button>
      </div>
      <button type="button" v-for="pin in pins" :key="pin.rows[0].storeId" class="pin" :class="{cluster:pin.rows.length>1}"
        :style="{left:pin.x+'px',top:pin.y+'px'}" :aria-pressed="!!active && pin.rows.includes(active)"
        :aria-label="pinName(pin)" :title="pinName(pin)" @click="inspect(pin)">
       <span><b v-if="pin.rows.length>1">{{ pin.rows.length }}</b><b v-else><i class="bi bi-shop" aria-hidden="true"></i></b></span>
      </button>
      <div class="credit">
       <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>
       <button type="button" @click="download" :aria-label="tr('下載門市資料')+' (ODbL)'">{{ directory.sourceTime.slice(0,10) }} · ODbL <i class="bi bi-download" aria-hidden="true"></i></button>
      </div>
     </div>
     <div class="results" ref="list">
      <div class="tools">
       <strong role="status">{{ areaOnly ? tr('地圖範圍') : tr('搜尋結果') }} · {{ results.length.toLocaleString() }}</strong>
       <button type="button" v-if="areaOnly" @click="allRows">{{ tr('回到搜尋結果') }}</button>
       <button type="button" v-else @click="clear">{{ tr('清除篩選') }}</button>
      </div>
      <p v-if="!results.length" class="no-results">{{ tr('找不到符合條件的門市') }}</p>
      <button v-for="s in visibleRows" :key="s.storeId" type="button" :data-id="s.storeId" :aria-pressed="active===s" @click="chooseRow(s)">
       <i class="bi" :class="active===s?'bi-check-circle-fill':'bi-geo-alt'" aria-hidden="true"></i>
       <span><strong>{{ brandLabel(s) }} · {{ storeLabel(s) }}</strong> <small v-if="location" class="distance">{{ rangeText(s) }}</small>
       <small class="address">{{ locationLabel(s) }}<template v-if="s.storeNumber && s.storeName"> · {{ tr('店號') }} {{ s.storeNumber }}</template></small></span>
      </button>
      <button type="button" class="more" v-if="results.length>count" @click="count+=40">{{ tr('顯示更多') }}</button>
     </div>
    </div>
    <footer>
     <div aria-live="polite">
      <template v-if="active"><strong>{{ brandLabel(active) }} · {{ storeLabel(active) }}</strong><small class="address">{{ locationLabel(active) }}</small></template>
      <template v-else>{{ tr('請選擇門市') }}</template>
     </div>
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
.filters>*{min-width:0}
.close-map{flex:none}
.near,.tools{display:flex;align-items:center;gap:8px;font-size:13px}
.near{grid-column:1/-1}
.near select{min-height:34px;padding:4px 10px}
.tools{position:sticky;top:0;z-index:1;justify-content:space-between;background:#f5f7fb;padding:3px 14px;border-bottom:1px solid #e3e7f0}
.results .tools button,.credit button{width:auto;min-height:32px;border:0;padding:3px 5px;background:transparent;color:#164eb4}
.results i{font-size:18px;color:#666e86}
.results [aria-pressed=true] i,.distance{color:#ad3c0a}
.results .more{justify-content:center;color:#164eb4}
.no-results{padding:16px}
.distance{margin-inline-start:6px;white-space:nowrap}
header small{display:block;text-wrap:balance}
.pin.cluster{transform:translate(-50%,-50%)}
.cluster span{border-radius:50%;background:#284c9d;box-shadow:0 0 0 4px #284c9d33;width:38px;height:38px;font-size:13px}
.cluster b{font-variant-numeric:tabular-nums}
.offline{top:8px;left:6px;bottom:auto;right:auto;max-width:calc(100% - 64px)}
.credit{display:flex;align-items:center;flex-wrap:wrap;gap:4px;justify-content:end;line-height:1.2}
.credit button{font-size:11px;min-height:24px}
.credit a{color:inherit}
@media(max-width:680px){.frame{min-height:640px}.credit{font-size:10px}.credit button{font-size:10px}.tools{padding-block:0}}
</style>
