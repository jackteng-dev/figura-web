<script setup lang="ts">
import { variantLabel } from './variantLabel'
import { collectible, conceptMaterial, focusOrigin } from '@/utils/collectibleDisplay'
import ProductCover from './ProductCover.vue'
import { categoryLink, categoryName, conceptDescription } from '@/utils/shopCategories'
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import { toDisplayString } from 'vue'
import { tr } from '@/i18n'
import { locale } from '@/i18n'
import ReferencePrice from '@/components/ReferencePrice.vue'
import TranslationNotice from '@/components/TranslationNotice.vue'
import FavoriteButton from './FavoriteButton.vue'
import ProductAlertPanel from './ProductAlertPanel.vue'
import { computed, nextTick, ref, watch } from 'vue'
import ProductGallery from './ProductGallery.vue'
import ProductMedia from './ProductMedia.vue'
import {publicGallery,type GalleryImage} from '@/api/gallery'
import ProductCard from './ProductCard.vue'
import { recordGuestView, useFavorites } from './useFavorites'
import ProductReviews from './ProductReviews.vue'
import { recommendations, recordBrowsing, type Card } from '@/api/reviews'
import { recommendationLabel } from '@/utils/reviews'
import { useCustomerStore } from '@/stores/customer'
import { useRoute, useRouter } from 'vue-router'
import { publicProduct, money, scaleLabel, MATERIAL_LABELS, TYPE_LABELS, EDITION_LABELS, AVAILABILITY_LABELS, type PublicProduct } from '@/api/catalog'
import { getCart,setCartItem,setCartPreorder } from '@/api/shopping'
import { getCustomer,CustomerApiError } from '@/api/customer'
import { taipeiTime } from '@/api/preorders'
import { useCatalog, daysLeft, shortDate } from './useCatalog'
import { addGuest, serverCount, countOf, MAX_PRE_QTY } from './guestCart'
import { selectProductSku } from '@/utils/shopProduct'
const quantity=ref(1),adding=ref(false),message=ref(''),addError=ref(''),uncertain=ref(false)
const galleryImages=ref<GalleryImage[]>([]),galleryError=ref('')
// 規格表：只列出有資料的欄位；AI 概念商品的設定材質另列並標示為概念設定，不當作製造規格
const isAiConcept = computed(() => product.value?.contentOrigin === 'AI_CONCEPT' || !!product.value?.description.startsWith('AI 生成概念圖｜展示商品'))
const design = computed(() => product.value && collectible(product.value))
const showWhole = ref(false)
const heightCm = computed(() => {
  const mm = product.value?.specs?.heightMm
  const cm = mm != null ? mm / 10 : design.value?.cm
  return cm && Number.isFinite(cm) && cm > 0 ? Math.round(cm*10)/10 : undefined
})
const scaleStep = computed(() => Math.max(10, Math.ceil((heightCm.value ?? 0)/30)*10))
const specRows = computed(() => {
  const p = product.value; if (!p) return [] as { k: string; v: string }[]
  const s = p.specs
  const release = s?.releaseDate || s?.releaseMonth || ''
  const rows: [string, string | null | undefined][] = [
    [tr('角色'), s?.characterName], [tr('作品／系列'), p.work], [tr('品牌'), p.brand], [tr('製造商'), s?.manufacturer], [tr('分類'), categoryName(p.category)],
    [tr('商品類型'), s?.productType ? tr(TYPE_LABELS[s.productType] || s.productType) : null], [tr('比例'), s?.scale ? tr(scaleLabel(s.scale)) : null],
    [tr('設定高度'), design.value && tr('約 {cm} 公分', { cm: design.value.cm })],
    [tr('設定材質（概念）'), design.value && conceptMaterial(design.value)],
    [tr('全高'), s?.heightMm ? tr('約 {amount}', {amount: s.heightMm + ' mm'}) : null], [tr('尺寸'), s?.dimensions],
    [tr('材質'), s?.materials?.length ? s.materials.map(m => tr(MATERIAL_LABELS[m] || m)).join('、') : null],
    [tr('設定材質（概念）'), isAiConcept.value && s?.conceptMaterials?.length ? tr('{materials}（AI 概念設定，非實際製造規格）', { materials: s.conceptMaterials.map(m => tr(MATERIAL_LABELS[m] || m)).join('、') }) : null],
    [tr('版本'), s?.edition ? tr(EDITION_LABELS[s.edition] || s.edition) : null], [tr('限定商品'), s?.limited ? tr('是') : null],
    [tr('預計發售'), release ? tr('{release}（預定，可能變更）', { release }) : null], [tr('款式'), p.skus.map(x => variantLabel(x.label)).join('、')]
  ]
  return rows.filter(([, v]) => v).map(([k, v]) => ({ k, v: v as string }))
})
const route = useRoute(), product = ref<PublicProduct>(), selected = ref(''), error = ref(''), loading = ref(false)
const catalog = useCatalog(), router = useRouter(), customerStore = useCustomerStore(), recs = ref<Card[]>([])
let request = 0, recordedFor = 0
watch(design, () => { showWhole.value = false })
let selectionProductId = ''
// Views are recorded by an explicit POST (detail GET stays read-only), once per visit; waits for the profile to be restored
// on direct entry/refresh. Best-effort: the API ignores it when personalization is off.
watch(() => [product.value?.id, customerStore.profile?.id, customerStore.sessionChecked] as const, ([id, owner, checked]) => {
  if (!id || (!owner && !checked) || recordedFor === request) return
  recordedFor = request
  if (owner) recordBrowsing(id).catch(() => {})
  else recordGuestView(id)
})
async function load() {
  const id = String(route.params.id), previousProductId = selectionProductId
  if (id !== selectionProductId) {
    selected.value = ''
    quantity.value = 1
    message.value = addError.value = ''
  }
  selectionProductId = id
  const generation = ++request; loading.value = true; error.value = ''; product.value = undefined; galleryImages.value=[];galleryError.value='';recs.value=[]
  const catalogReady = catalog.load()
  try {
    const [result, images] = await Promise.all([
      publicProduct(id),
      publicGallery(id).then(items => ({ items, error: '' }))
        .catch(e => ({ items: [] as GalleryImage[], error: (e as Error).message }))
    ])
    // A direct visit must not briefly show a sold-out form while the preorder batches load.
    if (!result.skus.some(s => s.available)) await catalogReady
    if (generation !== request) return
    galleryImages.value = images.items
    galleryError.value = images.error
    product.value = result
    selected.value = selectProductSku(result, previousProductId, selected.value)
    recommendations(id).then(items => { if (generation === request) recs.value = items }).catch(() => { if (generation === request) recs.value = [] })
  } catch (e: any) { if (generation === request) error.value = e.message }
  finally { if (generation === request) loading.value = false }
}
const cartSuccess = ref(0)
async function add(){
  if(adding.value||uncertain.value||!selected.value)return;adding.value=true;message.value='';addError.value=''
  const skuId=selected.value,amount=quantity.value,ownerProduct=product.value!.id
  if(!Number.isInteger(amount)||amount<1||amount>99){addError.value=tr('數量需為 1–99 的整數。');adding.value=false;return}
  try{
    // 未登入：放進這台裝置的訪客購物車，結帳時再登入
    try{await getCustomer()}catch(e){if(e instanceof CustomerApiError&&e.status===401){addGuest(ownerProduct,skuId,amount);message.value=tr('已加入購物車。');cartSuccess.value++;return}throw e}
    const cart=await getCart();const old=cart.items.find(i=>i.skuId===skuId);const total=(old?.quantity||0)+amount
    if(!Number.isInteger(total)||total<1||total>99)throw new Error(tr('同款式最多 99 件，請核對購物車數量。'))
    serverCount.value=countOf(await setCartItem(skuId,total,cart.version));message.value=tr('已加入購物車。');cartSuccess.value++
  }catch(e){if(e instanceof CustomerApiError&&e.status===401){addError.value=tr('登入狀態已失效，請重新加入或先登入。')}else if(e instanceof TypeError||e instanceof SyntaxError||(e instanceof CustomerApiError&&e.status>=500)){uncertain.value=true;addError.value=tr('回應未確認，請先到購物車核對，再決定是否加入。')}else addError.value=e instanceof Error?e.message:tr('操作失敗，請核對購物車。')}finally{adding.value=false}
}
/**
 * 預購加入購物車（每個批次一個品項；和現貨一起結帳時，系統自動拆成各批次的預購訂單）。購物車不保留配額。
 * 結果未確認時不自動重送，請先到購物車核對。
 */
const preBusy=ref(''),preMessage=ref<Record<string,string>>({}),preError=ref<Record<string,string>>({}),preUncertain=ref(false)
// Observe confirmed outcomes only. Animation failures cannot affect cart writes.
watch(cartSuccess, (_count,_previous,onCleanup)=>{
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
 const image=document.querySelector<HTMLImageElement>('.product-gallery .expand img')
 const cart=document.querySelector('.shop-header .cart-link')
 if(!image?.naturalWidth||!image.clientWidth||!cart||!image.animate)return
 const from=image.getBoundingClientRect(),to=cart.getBoundingClientRect()
 const x=from.left+from.width/2,y=Math.max(to.bottom+65,Math.min(innerHeight-50,from.top+from.height/2))
 const copy=document.createElement('img')
 copy.src=image.currentSrc
 copy.alt=''
 copy.style.cssText='position:fixed;pointer-events:none;z-index:9999;border-radius:18px;width:92px;height:92px;object-fit:cover;left:'+(x-46)+'px;top:'+(y-46)+'px'
 const animation=copy.animate([{transform:'translate(0,0) scale(1)'},{transform:'translate('+(to.left+to.width/2-x)+'px,'+(to.top+to.height/2-y)+'px) scale(.2)',opacity:.35}],{duration:560,easing:'cubic-bezier(.4,0,.55,1)'})
 animation.onfinish=animation.oncancel=()=>copy.remove()
 onCleanup(()=>{animation.cancel();copy.remove()})
 document.body.append(copy)
},{flush:'post'})
async function addPreorder(b:{id:string;skuLabel:string;availableQuota:number}){
  const item = product.value
  if (!item || b.availableQuota < 1) return
  if(preBusy.value||preUncertain.value)return;preBusy.value=b.id;preMessage.value={};preError.value={}
  try{
    try{await getCustomer()}catch(e){if(e instanceof CustomerApiError&&e.status===401){addGuest(item.id,item.skus.find(s=>s.label===b.skuLabel)?.id||'',1,b.id);preMessage.value={[b.id]:tr('已加入購物車。')};cartSuccess.value++;return}throw e}
    const cart=await getCart();const old=(cart.preorders||[]).find(p=>p.batchId===b.id);const total=(old?.quantity||0)+1
    if(total>MAX_PRE_QTY)throw new Error(tr('同一批次最多 {max} 件，請核對購物車數量。', {max: MAX_PRE_QTY}))
    serverCount.value=countOf(await setCartPreorder(b.id,total,cart.version));preMessage.value={[b.id]:tr('已加入購物車。')};cartSuccess.value++
  }catch(e){
    if(e instanceof TypeError||e instanceof SyntaxError||(e instanceof CustomerApiError&&e.status>=500)){preUncertain.value=true;preError.value={[b.id]:tr('回應未確認，請先到購物車核對，再決定是否加入。')}}
    else preError.value={[b.id]:e instanceof Error?e.message:tr('無法加入購物車')}
  }finally{preBusy.value=''}
}
/** 直接購買：只買這一款、不放進購物車，進入結帳頁。未登入時路由會先導向登入，登入後回到結帳頁。 */
async function buyNow(){
  if(adding.value||uncertain.value||!selected.value)return
  const amount=quantity.value
  if(!Number.isInteger(amount)||amount<1||amount>99){addError.value=tr('數量需為 1–99 的整數。');return}
  await router.push({path:'/shop/checkout',query:{product:product.value!.id,sku:selected.value,qty:String(amount)}})
}
watch(() => [route.params.id, locale.value], load, { immediate: true })

const selectedSku = computed(() => product.value?.skus.find(s => s.id === selected.value))
const displayPrice = computed(() => {
  if (!product.value?.skus.length) return ''
  if (selectedSku.value) return money(selectedSku.value.priceTwd)
  const prices = product.value.skus.map(s => s.priceTwd)
  return new Set(prices).size > 1 ? tr('{price} 起', { price: money(Math.min(...prices)) }) : money(Math.min(...prices))
})
const batches = computed(() => product.value ? catalog.batchesByProduct.value.get(product.value.id) || [] : [])
// 僅預購：沒有任何現貨款式但有開放中的預購批次。此時不顯示現貨庫存與購物車，改引導到預購批次。
const preorderOnly = computed(() => !!product.value && batches.value.length > 0 && !product.value.skus.some(s => s.available))
// 從首頁等預購入口帶 #batch-<id> 進來時，商品與批次載入後捲到該批次並短暫標示。
const highlighted = ref('')
let scrolledFor = ''
watch([() => route.fullPath, product, loading, () => batches.value.length], async () => {
  const id = route.hash.startsWith('#batch-') ? route.hash.slice(7) : ''
  if (!id || !product.value || loading.value || scrolledFor === route.fullPath || !batches.value.some(b => b.id === id)) return
  scrolledFor = route.fullPath
  await nextTick()
  document.getElementById('batch-' + id)?.scrollIntoView({ behavior: 'auto', block: 'center' }) // 依 CSS：一般平滑，減少動態時瞬移
  highlighted.value = id
  window.setTimeout(() => { if (highlighted.value === id) highlighted.value = '' }, 2400)
}, { immediate: true })
const preorderPrice = computed(() => {
  const prices = batches.value.map(b => b.priceTwd)
  return prices.length ? (new Set(prices).size > 1 ? tr('{price} 起', { price: money(Math.min(...prices)) }) : money(Math.min(...prices))) : ''
})
function jumpTo(id:string) {
  const target = document.getElementById(id)
  target?.focus({preventScroll:true})
  target?.scrollIntoView({block:'start'})
}
function showOptions() {
  const options = document.getElementById('purchase-options')
  options?.focus({ preventScroll: true })
  options?.scrollIntoView({ block: 'start' })
}
const showFeedback = ref(false)
watch([message, addError, preMessage, preError], (_, __, cleanup) => {
  showFeedback.value = true
  const timer = window.setTimeout(() => { showFeedback.value = false }, 4000)
  cleanup(() => window.clearTimeout(timer))
})
const singleBatch = computed(() => preorderOnly.value && batches.value.length === 1 ? batches.value[0] : undefined)
const singleStock = computed(() => !batches.value.length && product.value?.skus.length === 1 && selectedSku.value?.available)
const saved = useFavorites()
const recentlySeen = computed(() => {
  if (!saved.ready.value || !saved.guest.value) return []
  const byId = new Map(catalog.products.value.map(p => [p.id,p]))
  return saved.recent.value.filter(id => id!==product.value?.id && byId.has(id)).slice(0,5).map(id=>byId.get(id)!)
})
const related = computed(() => {
  const p = product.value
  if (!p) return []
  const same = catalog.products.value.filter(x => x.id !== p.id && ((p.work && x.work === p.work) || x.brand === p.brand))
  return same.slice(0, 5)
})
const recommended = computed(() => recs.value.map(card => ({ card, product: catalog.products.value.find(p => p.id === card.productId) })))
const step = (d: number) => { const n = (Number(quantity.value) || 1) + d; quantity.value = Math.min(99, Math.max(1, n)) }
</script>

<template>
  <nav class="shop-crumbs" :aria-label='tr("麵包屑")'>
    <router-link to="/shop">{{ tr("首頁") }}</router-link> {{ tr('／') }} <router-link to="/shop/products">{{ tr("所有商品") }}</router-link>
    <template v-if="product"> {{ tr('／') }} <router-link :to="categoryLink(product.category)">{{ categoryName(product.category) }}</router-link></template>
  </nav>
  <LoadingSkeleton v-if="loading" />
  <div v-else-if="error" class="shop-error" role="alert">{{ error }} <button class="shop-button" @click="load">{{ tr("重新載入") }}</button> <router-link to="/shop/products">{{ tr("← 返回商品列表") }}</router-link></div>
  <template v-else-if="product">
    <article class="product-detail">
      <header class="mobile-summary">
        <div><strong>{{ product.title }}</strong>
          <span v-if="product.availability" class="avail" :class="'a-' + product.availability">{{ tr(AVAILABILITY_LABELS[product.availability]) }}</span>
        </div>
        <b>{{ preorderOnly ? preorderPrice : displayPrice }}</b>
        <small v-if="singleBatch">{{ shortDate(singleBatch.deadlineAt) }} {{ tr('截單') }} · {{ tr('預計到貨') }} {{ tr('{arrivalFrom} ～ {arrivalTo}', { arrivalFrom: singleBatch.arrivalFrom, arrivalTo: singleBatch.arrivalTo }) }}</small>
      </header>
      <div class="gallery">
        <ProductMedia :key="product.id" :product="product">
          <ProductGallery :product-id="product.id" :image="product.image" :category="product.category" :images="galleryImages" :error="galleryError" />
        </ProductMedia>
      </div>

      <div id="purchase-options" class="buy" :class="{ feedback: showFeedback }" tabindex="-1">
        <div v-if="!singleBatch && !singleStock" class="purchase-dock options-link">
          <FavoriteButton icon :product-id="product.id" :title="product.title" />
          <button type="button" class="shop-button primary" @click="showOptions">{{ preorderOnly ? tr('選擇預購批次 ↓') : selectedSku ? tr('選擇款式') : tr('🔔 到貨／開賣提醒') }}</button>
        </div>
        <section class="shop-card info">
          <div class="tags eyebrow">
            <router-link :to="{ path: '/shop/products', query: { brand: product.brand } }">{{ product.brand }}</router-link>
            <router-link v-if="product.work" :to="{ path: '/shop/products', query: { work: product.work } }">{{ product.work }}</router-link>
            <router-link :to="categoryLink(product.category)">{{ categoryName(product.category) }}</router-link>
          </div>
          <h1>{{ product.title }}</h1>
          <TranslationNotice :content="product" :fields="{title: product.title, description: product.description, brand: product.brand, category: product.category, work: product.work, specNote: product.specs?.specNote}" />
          <p v-if="product.availability || isAiConcept" class="status-line">
            <span v-if="product.availability" class="avail" :class="'a-' + product.availability">{{ tr(AVAILABILITY_LABELS[product.availability]) }}</span>
            <span v-if="product.specs?.limited" class="avail a-limited">{{ tr("限定") }}</span>
            <span v-if="isAiConcept" class="ai-tag">{{ tr("AI 原創概念商品") }}</span>
          </p>
          <p v-if="design" class="design-line">
            {{ conceptMaterial(design) }} · {{ tr('約 {cm} 公分', { cm: design.cm }) }}
          </p>
          <div class="price-row"><span class="price">{{ preorderOnly ? preorderPrice : displayPrice }}</span><span class="muted" data-testid="shipping-rule">{{ tr("含稅・運費依配送方式於結帳時計算") }}</span></div>
          <ReferencePrice :twd="preorderOnly ? Math.min(...batches.map(b => b.priceTwd)) : selectedSku?.priceTwd ?? Math.min(...product.skus.map(s => s.priceTwd))" notice />
          <div class="engage-row"><FavoriteButton :product-id="product.id" :title="product.title" /></div>
          <nav class="detail-jumps" :aria-label="tr('商品介紹')">
            <a href="#desc-title" @click.prevent="jumpTo('desc-title')">{{ tr('商品介紹') }}</a>
            <a href="#spec-title" @click.prevent="jumpTo('spec-title')">{{ tr('商品規格') }}</a>
            <a href="#terms-title" @click.prevent="jumpTo('terms-title')">{{ tr('購買須知') }}</a>
          </nav>
          <ProductAlertPanel :product-id="product.id" :preorder="!!batches.length" :sold-out="!product.skus.some(s=>s.available)" />

          <template v-if="preorderOnly">
            <div v-if="batches.length > 1" class="preorder-only">
              <p>{{ tr("最近一批") }} <b>{{ shortDate(batches[0].deadlineAt) }}</b> {{ tr("截單、剩餘配額") }} <b>{{ batches[0].availableQuota }}</b> {{ tr("件。") }}</p>
              <a class="shop-button primary" :href="'#batch-' + batches[0].id">{{ tr("選擇預購批次 ↓") }}</a>
            </div>
          </template>
          <template v-else>
          <fieldset v-if="product.skus.length" class="sku-options">
            <legend>{{ tr("選擇款式") }}</legend>
            <label v-for="sku in product.skus" :key="sku.id" class="sku-choice" :class="{ on: selected === sku.id, off: !sku.available }">
              <input v-model="selected" type="radio" name="sku" :value="sku.id" :disabled="!sku.available">
              <span class="sku-name">{{ variantLabel(sku.label) }}<small class="sku-availability" :class="sku.available ? 'ok' : 'none'">{{ sku.available ? tr('有庫存') : tr('暫無庫存') }}</small></span>
              <strong>{{ money(sku.priceTwd) }}</strong>
            </label>
          </fieldset>

          <div v-if="selectedSku" class="stock-note">{{ tr("現貨供應中・確認下單後保留庫存 30 分鐘，付款後安排出貨") }}</div>
          <div v-else-if="product.skus.length" class="stock-note none">{{ tr("目前所有款式暫無現貨") }}<template v-if="batches.length">{{ tr("，可參考下方預購批次") }}</template></div>

          <form class="add-form" @submit.prevent="add()">
            <div class="qty-row">
              <label for="purchase-quantity">{{ tr("加入數量") }}</label>
              <div class="stepper fg-focus-group">
                <button type="button" :aria-label='tr("減少數量")' :disabled="adding||uncertain||!selected||quantity<=1" @click="step(-1)">−</button>
                <input id="purchase-quantity" v-model.number="quantity" type="number" min="1" max="99" step="1" required :disabled="adding||uncertain||!selected">
                <button type="button" :aria-label='tr("增加數量")' :disabled="adding||uncertain||!selected||quantity>=99" @click="step(1)">+</button>
              </div>
            </div>
            <div class="actions" :class="{ 'purchase-dock': singleStock }">
              <FavoriteButton v-if="singleStock" class="dock-fav" icon :product-id="product.id" :title="product.title" />
              <button class="shop-button ghost" :disabled="adding||uncertain||!selected">{{ tr("加入購物車") }}</button>
              <button type="button" class="shop-button primary" data-testid="buy-now" :disabled="adding||uncertain||!selected" @click="buyNow">{{ tr("直接購買") }}</button>
            </div>
            <p class="purchase-note">{{ tr("直接購買與購物車結帳相同：運費依配送方式計算，可使用優惠碼、會員券、點數與購物金。") }}</p>
          </form>
          <p v-if="message" class="shop-success" role="status">{{ tr(message) }} <router-link to="/shop/cart">{{ tr("查看購物車 →") }}</router-link></p>
          <p v-if="addError" class="shop-error" role="alert">{{ tr(addError) }} <router-link to="/shop/cart">{{ tr("核對購物車 →") }}</router-link></p>
          <p class="purchase-note">{{ tr("加入購物車不保留庫存，價格與可用狀態會在下單時重新核對。付款為綠界測試環境或模擬、配送為模擬演練，不會實際收款或出貨。") }}</p>
          </template>
        </section>

        <section v-for="b in batches" :id="'batch-' + b.id" :key="b.id" class="preorder-box" :class="{ flash: highlighted === b.id }" :aria-label="tr('預購批次 {name}', {name: b.name})">
          <div class="pre-head"><span class="pre-title">{{ isAiConcept && b.name.endsWith('展示預購') ? tr('{name} 預購', { name: product.title }) : tr("預購批次：{name}", { name: b.name }) }}</span><span class="pre-days">{{ tr("剩 {value} 天截單", { value: toDisplayString(daysLeft(b.deadlineAt)) }) }}</span></div>
          <p class="pre-sku">{{ tr('款式：{skuLabel}・', { skuLabel: variantLabel(b.skuLabel) }) }}<b>{{ money(b.priceTwd) }}</b></p>
          <dl class="pre-grid">
            <div><dt>{{ tr("截單（台北）") }}</dt><dd>{{ taipeiTime(b.deadlineAt) }}</dd></div>
            <div><dt>{{ tr("預計到貨") }}</dt><dd>{{ tr('{arrivalFrom} ～ {arrivalTo}', { arrivalFrom: toDisplayString(b.arrivalFrom), arrivalTo: toDisplayString(b.arrivalTo) }) }}</dd></div>
            <div><dt>{{ tr("付款方式") }}</dt><dd :data-testid="'pre-terms-' + b.id">{{ b.paymentMode === 'DEPOSIT' && b.depositTwd ? tr('訂金 {amount}／件，到貨通知後 {days} 天內付尾款', {amount: money(b.depositTwd), days: b.balanceDays ?? 0}) : tr('下單時付清全額') }}</dd></div>
            <div><dt>{{ tr("剩餘配額") }}</dt><dd>{{ tr("{availableQuota} 件", { availableQuota: toDisplayString(b.availableQuota) }) }}</dd></div>
          </dl>
          <p class="pre-note">{{ tr("可與現貨一起結帳，系統會分開建單。下單後保留配額，請於期限內付款，到貨前可整筆退款。") }}</p>
          <div class="actions" :class="{ 'purchase-dock': singleBatch }">
            <FavoriteButton v-if="singleBatch" class="dock-fav" icon :product-id="product.id" :title="product.title" />
            <button type="button" class="shop-button ghost" :data-testid="'pre-add-' + b.id" :disabled="!!preBusy || preUncertain || b.availableQuota < 1" @click="addPreorder(b)">{{ preBusy === b.id ? tr('加入中…') : tr('加入購物車') }}</button>
            <router-link v-if="b.availableQuota > 0 && !preBusy && !preUncertain" class="shop-button primary" :to="'/shop/preorders/' + b.id + '/checkout'">{{ tr("直接預購下單") }}</router-link>
            <button v-else disabled class="shop-button primary" type="button">{{ tr("直接預購下單") }}</button>
          </div>
          <p v-if="preMessage[b.id]" role="status" class="shop-success">{{ tr(preMessage[b.id]) }} <router-link to="/shop/cart">{{ tr("查看購物車 →") }}</router-link></p>
          <p v-if="preError[b.id]" role="alert" class="shop-error">{{ tr(preError[b.id]) }}</p>
        </section>
      </div>
    </article>

    <section class="shop-card desc" aria-labelledby="desc-title">
      <h2 id="desc-title" tabindex="-1">{{ tr("商品介紹") }}</h2>
      <div class="desc-body">
        <figure v-if="design" class="feature">
          <button type="button" class="detail-toggle" :class="{ magnified: !showWhole }"
            :style="{ '--focus': focusOrigin(design) }" @click="showWhole = !showWhole">
            <ProductCover :image="product.image" :category="product.category" sizes="(max-width: 800px) 94vw, 560px" />
            <span>{{ showWhole ? tr('查看特寫') : tr('查看全貌') }}</span>
          </button>
          <figcaption>
            <h3>{{ tr('造型特寫') }}</h3>
            <p>{{ design.caption[locale] }}</p>
            <details v-if="product.description?.trim()">
              <summary>{{ tr('概念設定') }}</summary>
              <p class="product-description">{{ conceptDescription(product.description, product.category) }}</p>
            </details>
          </figcaption>
        </figure>
        <p v-else class="product-description">{{ conceptDescription(product.description, product.category) || tr('尚無商品介紹。') }}</p>
        <div class="spec-block">
          <h3 id="spec-title" tabindex="-1">{{ tr("商品規格") }}</h3>
          <figure v-if="heightCm" class="height-guide">
            <figcaption>{{ isAiConcept ? tr('設定高度') : tr('全高') }} <strong>{{ tr('約 {cm} 公分', {cm:heightCm}) }}</strong></figcaption>
            <div class="scale-track" aria-hidden="true"><span :style="{ width: Math.min(100,100*heightCm/(scaleStep*3))+'%' }"></span></div>
            <div class="marks" aria-hidden="true"><span v-for="i in 4" :key="i" :style="{left:(i-1)*100/3+'%'}">{{ (i-1)*scaleStep }} cm</span></div>
          </figure>
          <table aria-labelledby="spec-title" data-testid="spec-table">
            <tbody>
              <tr v-for="r in specRows" :key="r.k"><th scope="row">{{ r.k }}</th><td>{{ r.v }}</td></tr>
            </tbody>
          </table>
          <template v-if="product.specs?.accessories?.length">
            <h3>{{ tr("配件與附屬品") }}</h3>
            <ul class="accessories"><li v-for="a in product.specs.accessories" :key="a">{{ a }}</li></ul>
          </template>
          <p v-if="isAiConcept && !product.specs?.accessories?.length" class="muted">{{ tr('圖中的配件和底座為造型示意，未提供包裝清單。') }}</p>
          <p v-if="product.specs?.specNote" class="spec-note">{{ product.specs.specNote }}</p>
          <p v-if="isAiConcept" class="ai-note" role="note">{{ tr("圖片與規格為 AI 生成的概念設計，僅供展示。") }}</p>
          <p v-else-if="specRows.length < 6" class="muted spec-missing">{{ tr("未列出的規格目前尚未提供。") }}</p>
        </div>
      </div>
    </section>

    <section class="shop-card terms" aria-labelledby="terms-title">
      <h2 id="terms-title" tabindex="-1">{{ tr('購買須知') }}</h2>
      <p class="muted">{{ tr('本站為展示站，付款、配送及退款均為模擬。') }}</p>
      <details>
        <summary>{{ tr('付款與配送') }}</summary>
        <p>{{ tr('選擇配送方式後可在結帳頁確認運費。展示站只模擬付款與配送，不會實際收款或寄送商品。') }}</p>
        <router-link to="/shop/guides/shopping">{{ tr('購物流程與常見問題') }} →</router-link>
      </details>
      <details v-if="batches.length">
        <summary>{{ tr('預購、分單與退款') }}</summary>
        <p>{{ tr('預購與現貨可一起結帳，系統會分開建單。預計到貨時間可能調整，付款條件依各批次為準。退款請至我的訂單查看可用操作。') }}</p>
        <router-link to="/shop/guides/preorder">{{ tr('預購怎麼運作') }} →</router-link>
      </details>
    </section>
    <ProductReviews v-if="!isAiConcept || product.ratingSummary?.total" :product-id="product.id" :summary="product.ratingSummary" :ai-concept="isAiConcept" />
    <section v-if="recommended.length" class="related" aria-labelledby="recommend-title">
      <div class="shop-section-head"><h2 id="recommend-title">{{ tr("推薦商品") }}</h2></div>
      <div class="shop-grid">
        <div v-for="r in recommended" :key="r.card.productId" class="rec">
          <span class="rec-reason">{{ tr(recommendationLabel(r.card.reason)) }}</span>
          <ProductCard v-if="r.product" :product="r.product" compact />
          <template v-else><router-link :to="'/shop/products/' + r.card.productId" class="rec-link">{{ r.card.title }}</router-link><TranslationNotice :content="r.card" :fields="{title: r.card.title}" /></template>
        </div>
      </div>
    </section>
    <section v-else-if="related.length" class="related" aria-labelledby="related-title">
      <div class="shop-section-head"><h2 id="related-title">{{ product.work ? tr('同作品・同品牌商品') : tr('同品牌商品') }}</h2></div>
      <div class="shop-grid"><ProductCard v-for="p in related" :key="p.id" :product="p" compact /></div>
    </section>
    <div v-if="product.work || recentlySeen.length" class="related">
      <div class="shop-section-head">
        <router-link v-if="product.work" :to="{path:'/shop/products',query:{work:product.work}}">{{ tr('逛完整系列') }} · {{ product.work }} →</router-link>
        <router-link v-if="recentlySeen.length" to="/shop/favorites?view=recent">{{ tr('最近瀏覽') }} →</router-link>
      </div>
      <div v-if="recentlySeen.length" class="shop-grid"><ProductCard v-for="item in recentlySeen" :key="item.id" :product="item" compact /></div>
    </div>
  </template>
</template>

<style scoped>
.product-detail { display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start; overflow-wrap: anywhere; }
.gallery { flex: 1 1 480px; min-width: 0; background: #fff; border-radius: 16px; padding: 16px; position: sticky; top: 140px; }
.buy { flex: 1 1 420px; min-width: 0; display: flex; flex-direction: column; gap: 16px; }
.info { padding: 24px; display: flex; flex-direction: column; gap: 12px; }
.tags { display: flex; gap: 8px; flex-wrap: wrap; }
.shop-shell .tags a { background: #f3f4f8; color: #15161a; font-size: 13px; padding: 5px 10px; border-radius: 8px; }
.shop-shell .tags a:hover { background: #e3e5ec; }
.info h1 { margin: 0; }
.price-row { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.price { font-size: 32px; font-weight: 900; color: #c2410c; }
.muted { font-size: 13px; color: #4b5060; }
.sku-options { border: 0; padding: 0; margin: 4px 0 0; min-width: 0; }
.sku-options legend { font-size: 14px; font-weight: 700; margin-bottom: 8px; float: none; width: auto; }
.shop-shell .sku-choice { display: flex; gap: 12px; align-items: center; padding: 12px 14px; border: 1px solid #d5d8e1; border-radius: 12px; margin: 0 0 8px; cursor: pointer; background: #fff; }
.shop-shell .sku-choice.on { border: 2px solid #1b1f3b; background: #fffbea; padding: 11px 13px; }
.shop-shell .sku-choice.off { background: #f3f4f8; border-style: dashed; cursor: not-allowed; }
.sku-choice input { flex: 0 0 auto; }
.sku-name { min-width: 0; font-weight: 700; }
.sku-choice strong { margin-left: auto; white-space: nowrap; }
.sku-availability { display: block; font-size: 12px; font-weight: 400; margin-top: 2px; }
.sku-availability.ok { color: #1e3a8a; } .sku-availability.none { color: #6b7080; }
.preorder-only { background: #fff1e8; border-radius: 12px; padding: 16px; display: flex; flex-direction: column; gap: 10px; align-items: flex-start; }
.preorder-only p { margin: 0; font-size: 14px; line-height: 1.7; color: #15161a; }
.stock-note { background: #eef3ff; color: #1e3a8a; border-radius: 10px; padding: 10px 14px; font-size: 14px; }
.stock-note.none { background: #f3f4f8; color: #4b5060; }
.add-form { display: flex; flex-direction: column; gap: 12px; }
.qty-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.shop-shell .qty-row label { margin: 0; font-weight: 700; }
.stepper { display: flex; border: 1px solid #d5d8e1; border-radius: 10px; overflow: hidden; }
.stepper button { width: 44px; border: 0; background: #f3f4f8; font: inherit; font-size: 18px; cursor: pointer; }
.stepper button:disabled { color: #b3b7c4; cursor: not-allowed; }
.shop-shell .stepper input { width: 64px; border: 0; border-radius: 0; text-align: center; font-weight: 700; -moz-appearance: textfield; }
.stepper input::-webkit-outer-spin-button, .stepper input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
.actions { display: flex; gap: 10px; flex-wrap: wrap; }
.actions > * { flex: 1 1 180px; font-size: 16px; padding: 14px; }
.purchase-note { font-size: 13px; margin: 0; border-top: 1px solid #e3e5ec; padding-top: 12px; }
.preorder-box { background: #fff7f1; border: 1px solid #fed7bd; border-radius: 16px; padding: 20px; display: flex; flex-direction: column; gap: 10px; scroll-margin-top: 140px; transition: box-shadow .3s; }
.preorder-box.flash { box-shadow: 0 0 0 3px #c2410c; }
@media (prefers-reduced-motion: reduce) { .preorder-box { transition: none; } }
.pre-head { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
.pre-title { font-weight: 900; color: #9a3412; }
.pre-days { color: #9a3412; font-weight: 700; font-size: 14px; }
.shop-shell .pre-sku { margin: 0; color: #15161a; }
.pre-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin: 0; font-size: 13px; }
.pre-grid dt { color: #4b5060; font-weight: 400; }
.pre-grid dd { margin: 2px 0 0; font-weight: 700; }
.shop-shell .pre-note { font-size: 13px; margin: 0; }
.desc { margin-top: 24px; padding: 24px; }
.desc h2 { font-size: 20px; margin: 0 0 16px; }
.desc-body { display: flex; flex-wrap: wrap; gap: 32px; }
.design-line { color:var(--muted); font-size:14px; margin:10px 0 0; }
.feature { flex:2 1 455px; min-width:0; margin:0; display:flex; flex-wrap:wrap; align-items:flex-start; gap:20px; }
.detail-toggle { flex:1 1 200px; padding:0; background:var(--bg); position:relative; min-width:0; border:none; cursor:zoom-in; border-radius:12px; }
.detail-toggle.magnified { cursor:zoom-out; }
.detail-toggle span { position:absolute; bottom:10px; right:10px; padding:6px 10px; border-radius:8px; background:#12162cde; color:white; font-size:13px; }
.detail-toggle :deep(img) { transform-origin:var(--focus); }
.detail-toggle.magnified :deep(img) { transform:scale(2); }
@media (prefers-reduced-motion:no-preference) { .detail-toggle :deep(img) { transition:transform .22s; } }
.feature figcaption { flex:1 1 208px; min-width:0; }
.feature h3 { font-weight:700; font-size:18px; margin:0 0 10px; }
.feature p { line-height:1.85; text-wrap:pretty; }
.feature summary { color:var(--blue); cursor:pointer; padding:10px 0; }
.feature .product-description { font-size:14px; }
.product-description { flex: 2 1 420px; white-space: pre-wrap; margin: 0; color: #2b2e38; }
.engage-row { margin: 8px 0 0; }
.spec-block { flex: 1 1 320px; min-width: 0; }
.spec-block h3 { font-size: 16px; margin: 0 0 8px; }
.spec-block table { width: 100%; }
.accessories { margin: 0 0 12px; padding-left: 20px; }
.spec-note { white-space: pre-wrap; font-size: 14px; color: #4b5060; }
.ai-note { font-size: 13px; background: #f3f0ff; color: #4c1d95; border-radius: 10px; padding: 8px 12px; }
.status-line { display: flex; flex-wrap: wrap; gap: 6px; margin: 4px 0 8px; }
.avail, .ai-tag { font-size: 12px; font-weight: 700; padding: 3px 10px; border-radius: 999px; }
.a-IN_STOCK { background: #e7f6ec; color: #166534; } .a-PREORDER { background: #fff1e8; color: #9a3412; } .a-SOLD_OUT { background: #eceef4; color: #4b5060; } .a-limited { background: #fef3c7; color: #92400e; }
.ai-tag { background: #f3f0ff; color: #4c1d95; }
.desc table { flex: 1 1 260px; border-collapse: collapse; font-size: 14px; align-self: flex-start; }
.desc th { text-align: left; font-weight: 500; color: #4b5060; padding: 10px 12px 10px 0; width: min(40%, 10em); }
.desc tr { border-bottom: 1px solid #eceef4; }
.related { margin-top: 24px; }
.rec { display: grid; gap: 6px; align-content: start; }
.rec-reason { justify-self: start; font-size: 12px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: #e8eefc; color: #1e3a8a; }
.rec-link { padding: 12px; border: 1px solid #e5e7eb; border-radius: 8px; }
@media (max-width: 768px) {
  .gallery { position: static; padding: 10px; }
  .info { padding: 18px; }
  .price { font-size: 26px; }
  .pre-grid { grid-template-columns: 1fr 1fr; }
}
.mobile-summary, .actions .dock-fav, .options-link { display:none }
@media(max-width:768px) {
  .shop-crumbs, .engage-row { display:none }
  .product-detail { gap:12px }
  .mobile-summary { display:grid; gap:4px; flex:1 0 100%; min-width:0 }
  .mobile-summary div { display:flex; flex-wrap:wrap; align-items:center; gap:8px; font-size:20px }
  .mobile-summary b { color:#b64109; font-size:20px }
  .mobile-summary small { font-size:12px; color:var(--muted) }
  .buy { scroll-margin-top:125px }
  .purchase-dock { position:fixed; inset:auto 0 0; z-index:30; display:flex; flex-wrap:nowrap; align-items:center; gap:6px; background:white; padding:8px 10px calc(8px + env(safe-area-inset-bottom)); box-shadow:0 -3px 18px #131f3815; border-top:1px solid var(--line) }
  .purchase-dock .shop-button { flex:1; padding:8px 3px; min-width:0; min-height:46px; font-size:14px; text-align:center; line-height:1.25 }
  .purchase-dock .fav-wrap { display:flex; flex:0 0 44px; position:relative; padding:0 }
  .purchase-dock :deep(.fav-wrap small) { left:0; top:auto; bottom:100%; width:220px }
  .feedback .info:has(.add-form .purchase-dock) > :is(.shop-success,.shop-error), .feedback .purchase-dock ~ :is(.shop-success,.shop-error) {
    position:fixed; z-index:31; bottom:calc(72px + env(safe-area-inset-bottom)); left:12px; right:12px; margin:0; box-shadow:0 3px 16px #1626421c;
  }
}
.detail-jumps { display:flex; flex-wrap:wrap; gap:12px 18px; font-size:14px }
.detail-jumps a { padding:8px 0; border-bottom:1px solid var(--line) }
#desc-title,#spec-title,#terms-title { scroll-margin-top:150px }
.height-guide { padding:16px; border-radius:12px; margin:12px 0; background:#f3f6fb }
.height-guide strong { color:var(--navy); padding-left:8px }
.scale-track { margin:16px 0 6px; background:repeating-linear-gradient(to right,#b4bfd6 0 1px,transparent 1px 3.3333%); height:15px; border-right:1px solid #b4bfd6 }
.scale-track span { display:block; height:100%; background:#222c56; border-right:3px solid #f9b54f }
.marks { position:relative; height:18px; font-size:12px }
.marks span { position:absolute; transform:translateX(-50%); white-space:nowrap }
.marks span:first-child { transform:none }
.marks span:last-child { transform:translateX(-100%) }
.terms { margin-top:24px }
.terms details { border-top:1px solid var(--line); margin-top:12px; padding-top:12px; line-height:1.75 }
.terms summary { cursor:pointer; font-weight:700; padding:6px 0 }
.terms p { max-width:52em }

</style>
