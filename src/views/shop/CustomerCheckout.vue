<script setup lang="ts">
import EmptyState from '@/components/EmptyState.vue'
import LoadingSkeleton from '@/components/LoadingSkeleton.vue'
import TranslatedText from '@/components/TranslatedText.vue'
import { toDisplayString } from 'vue'
import { locale, tr } from '@/i18n'
import ReferencePrice from '@/components/ReferencePrice.vue'
// 結帳頁：購物車結帳與「直接購買」共用同一頁。
// - 購物車結帳：/shop/checkout，讀本人購物車（現貨＋預購）與伺服器分組報價，下單呼叫 POST /customer/checkout（帶整車版本與總額），
//   伺服器在同一個交易拆成一張現貨訂單＋每個預購批次一張訂單，任何一張失敗全部回滾。
// - 直接購買：/shop/checkout?product=&sku=&qty=（現貨）或 ?batch=&qty=（預購），只買這一款，不讀也不清購物車；
//   與購物車結帳同一個 POST /customer/checkout（帶 direct），運費、優惠、點數與購物金規則完全相同。
//   舊版 POST /customer/orders/direct 只用來重試舊頁面留下的未確認操作。
// 進入本頁、選地址、新增／編輯地址都不保留庫存；只有按「確認下單」才建立訂單並保留 30 分鐘。
// 送出前先向伺服器重讀金額／版本／地址，與畫面不同就停下讓顧客確認；伺服器仍會再核對一次。
// 超取原操作限記憶體重試，分頁重整後只查訂單。宅配沿用依顧客分開的原操作保存。
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { MAINTENANCE_CODE } from '@/utils/maintenance'
import ProductCover from './ProductCover.vue'
import InvoiceFields from './InvoiceFields.vue'
import { invoiceProfile } from '@/api/finance'
import { invoiceDraft, profileError } from '@/utils/finance'
import PickupMap from './PickupMap.vue'
import PickupFields from './PickupFields.vue'
import { brandLabel, storeLabel, locationLabel, validContact, pickupReceipt } from '@/utils/pickup'
import AddressForm from './AddressForm.vue'
import { money, publicProduct } from '@/api/catalog'
import { getCart, getAddresses, saveAddress, issueText, type AddressView, type AddressWrite, type CartView } from '@/api/shopping'
import { placeOrder, placeDirectOrder, getQuote, placeCheckout, lookupCheckout, type PlaceOrder, type DirectOrder, type Quote, type CheckoutPlace, type CheckoutDirect, type PlacedOrder } from '@/api/orders'
import { detailLink } from '@/api/orderCenter'
import { checkStore, pickupDirectory, type PickupDirectory, type PickupStore } from '@/api/shipping'
import { CustomerApiError, getCustomer } from '@/api/customer'
import { useCustomerStore } from '@/stores/customer'
import { rememberReturn, reviewItems, loadReview, serverCount, countOf, reloadGuest, guestLines, lastMerge } from './guestCart'
import { useCatalog } from './useCatalog'
import { customerCoupons, type Coupon } from '@/api/promotions'
import { promotionLines, validCode } from '@/utils/promotions'
import { clampRedemption } from '@/utils/loyalty'

// legacyCart：舊版（只結帳現貨）留下的未確認操作，仍用原 API 原內容重試
// direct：舊版直接購買（原價免運）留下的未確認操作；新的直接購買是 kind 'cart' 且 body.direct 有值
type Pending = { kind: 'cart'; body: CheckoutPlace; lookupOnly?:boolean } | { kind: 'legacyCart'; body: PlaceOrder } | { kind: 'direct'; body: DirectOrder }
const amountOf = (p: Pending) => (p.kind === 'cart' ? p.body.expectedTotalTwd : p.body.expectedSubtotalTwd)
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const PENDING_KEY = 'figura.checkout.pending.v1'
const LEGACY_BUY_NOW_KEY = 'figura.buyNow.pending.v1' // 舊「直接購買」頁保存的未確認操作，仍要能接手
const route = useRoute(), router = useRouter(), store = useCustomerStore(), catalog = useCatalog()
const q = (name: string) => typeof route.query[name] === 'string' ? route.query[name] as string : ''
const directProductId = UUID.test(q('product')) ? q('product') : '', directSkuId = UUID.test(q('sku')) ? q('sku') : ''
const directBatchId = UUID.test(q('batch')) ? q('batch') : ''
const hasDirectQuery = !!(directBatchId || (directProductId && directSkuId))
const rawQty = Number(q('qty'))
const queryQty = Number.isInteger(rawQty) && rawQty >= 1 && rawQty <= 99 ? rawQty : 1
const quantity = ref(queryQty)
const kind = ref<'cart' | 'direct'>(hasDirectQuery ? 'direct' : 'cart')

const loading = ref(true), busy = ref(false), error = ref(''), notice = ref(''), needsReload = ref(false)
const cart = ref<CartView>(), quote = ref<Quote>(), addresses = ref<AddressView[]>([]), addressId = ref('')
const attempt = ref<Pending>(), unknown = ref(false)
const couponCodes = ref<string[]>([]), couponIds = ref<string[]>([]), promoCode = ref(''), coupons = ref<Coupon[]>([]), couponError = ref('')
const pointsToUse = ref(0), creditToUse = ref(0)
async function changeTender(account: 'POINTS' | 'CREDIT', all = false) {
  if (busy.value || unknown.value || !quote.value) return
  if (account === 'POINTS') pointsToUse.value = clampRedemption(all ? quote.value.pointsBalance : pointsToUse.value, quote.value.pointsBalance)
  else creditToUse.value = clampRedemption(all ? quote.value.creditBalance : creditToUse.value, quote.value.creditBalance)
  await changeShipping()
}
const appliedLines = computed(() => quote.value ? promotionLines(quote.value.promotions) : [])
async function addCode() {
  if (busy.value || unknown.value) return
  const code = promoCode.value.trim().toUpperCase()
  if (!validCode(code)) { couponError.value = tr('優惠碼需為 3–32 碼英數字、_ 或 -。'); return }
  if (couponCodes.value.length >= 3) { couponError.value = tr('最多使用 3 個優惠碼。'); return }
  if (couponCodes.value.includes(code)) { couponError.value = tr('此優惠碼已加入。'); return }
  couponCodes.value.push(code); promoCode.value = ''; await changeShipping()
}
async function removeCode(code: string) { if (busy.value || unknown.value) return; couponCodes.value = couponCodes.value.filter(c => c !== code); await changeShipping() }
async function toggleCoupon(id: string) {
  if (busy.value || unknown.value) return
  if (couponIds.value.includes(id)) couponIds.value = couponIds.value.filter(c => c !== id)
  else if (couponIds.value.length < 3) couponIds.value.push(id)
  else return
  await changeShipping()
}
let attemptOwner = '' // 這次操作屬於哪位會員；換人登入時不得沿用
let viewOwner = '' // 畫面上的購物車／地址／未確認操作是哪位會員的
// placedId：已確認建立的訂單；之後只導向付款，不再送任何下單請求
// storageBroken：無法讀寫這個分頁的保存空間，無法保證未知結果時重試同一操作，停止下單
// 配送（Phase 5；購物車結帳與直接購買相同）：方式、合併／分開寄、模擬超商取貨
const shipMethod = ref<'HOME' | 'CVS'>('HOME'), shipStrategy = ref<'SPLIT' | 'COMBINED'>('SPLIT'), storeId = ref(''), directory = shallowRef<PickupDirectory>()
const stores = computed(()=>directory.value?.stores || [])
const chains = computed(()=>[...new Set(stores.value.map(brandLabel))].join(' · '))
const placedId = ref(''), placedOrders = ref<PlacedOrder[]>([]), storageBroken = ref(false)
const pickupName = ref(''), pickupPhone = ref(''), picking = ref(false)
const contact = computed(()=>({recipientName:pickupName.value.trim(),phone:pickupPhone.value.trim()}))
const selectedStore = computed(()=>stores.value.find(s=>s.storeId===storeId.value))
const recent = ref<string[]>([])
const lookupOnly = computed(()=>unknown.value && attempt.value?.kind==='cart' && attempt.value.lookupOnly)
const recentKey = (id:string)=>'figura.pickup.recent.'+id
function chooseStore(s:PickupStore) {
  storeId.value=s.storeId
  picking.value=false
  recent.value=[s.storeId,...recent.value.filter(id=>id!==s.storeId)].slice(0,3)
  try { sessionStorage.setItem(recentKey(viewOwner),recent.value.join(',')) } catch { /* optional */ }
}
async function loadStores() {
  const data=await pickupDirectory()
  directory.value=Array.isArray(data?.stores) ? data : undefined
}
const editingAddress = ref(''), addressBusy = ref(false), addressError = ref(''), addressNeedsReload = ref(false)
// 登入時訪客購物車沒有合併完成（仍有訪客商品或合併失敗）：購物車結帳要先回購物車完成核對
const guestUnmerged = ref(false)

/** 直接購買的品項：未確認操作優先（重試送出的就是它），否則取網址與畫面上的數量。舊版直接購買的未確認操作不再報價。 */
function directTarget(): CheckoutDirect | undefined {
  const a = attempt.value
  if (a?.kind === 'cart' && a.body.direct) return a.body.direct
  if (a?.kind === 'direct' || !hasDirectQuery) return undefined
  return directBatchId ? { batchId: directBatchId, quantity: quantity.value } : { productId: directProductId, skuId: directSkuId, quantity: quantity.value }
}
const isDirectBody = (p: Pending) => p.kind === 'direct' || (p.kind === 'cart' && !!p.body.direct)
let quotedQty = 0 // 目前報價對應的直接購買數量
const selectedAddress = computed(() => addresses.value.find(a => a.id === addressId.value))
const validQty = computed(() => Number.isInteger(quantity.value) && quantity.value >= 1 && quantity.value <= 99)
const imageOf = (productId: string) => catalog.products.value.find(p => p.id === productId)?.image
/**
 * 直接購買的顯示名稱：報價（價格與下單依據）不帶語系，另以公開商品 API 取目前語系的名稱，只影響顯示。
 * 讀取失敗就顯示報價的原文名稱。
 */
const localTitles = ref<Record<string, string>>({})
const titleOf = (productId: string, fallback: string) => kind.value === 'direct' ? localTitles.value[locale.value + ':' + productId] || fallback : fallback
async function readLocalTitles() {
  if (kind.value !== 'direct') return
  const language = locale.value
  for (const id of new Set((quote.value?.groups || []).flatMap(g => g.lines.map(l => l.productId)))) {
    if (localTitles.value[language + ':' + id]) continue
    try { const p = await publicProduct(id); localTitles.value = { ...localTitles.value, [language + ':' + id]: p.title } } catch { /* 顯示原文 */ }
  }
}
watch([locale, quote], () => { void readLocalTitles() })
/** 畫面顯示的商品行：購物車結帳與直接購買都取伺服器報價。 */
const lines = computed(() => (quote.value?.groups || []).flatMap(g => g.lines.map(l => ({ key: (l.batchId || l.skuId), productId: l.productId, title: titleOf(l.productId, l.title), label: l.label, quantity: l.quantity, issue: l.issue }))))
const subtotal = computed(() => unknown.value && attempt.value ? amountOf(attempt.value) : quote.value?.totalTwd || 0)
const itemsReady = computed(() => !!quote.value?.groups.length && !!quote.value.ready && (kind.value === 'cart' || (validQty.value && quotedQty === quantity.value)))
// 已保存的未確認操作（unknown）只送原本的 requestId＋內容，不依賴畫面上重讀的資料，所以讀取失敗也仍可重試
const deliveryFee = computed(()=>quote.value?.shippingTwd === 0 && quote.value.shippingAvailable ? tr('免運') : money(quote.value?.shippingTwd || 0))
const destinationReady = computed(()=>shipMethod.value==='HOME'
  ? !editingAddress.value && !addressNeedsReload.value && !!selectedAddress.value
  : !!selectedStore.value && validContact(contact.value))
const invoice=ref(invoiceDraft()), saveInvoice=ref(false), invoiceReady=ref(false), invoiceLoaded=ref(false)
const invoiceError=computed(()=>invoiceReady.value ? profileError(invoice.value,store.profile?.id || '') : '')
async function loadInvoice(){
  invoiceLoaded.value=false
  invoiceReady.value=false
  invoice.value=invoiceDraft()
  saveInvoice.value=false
  const profile=await invoiceProfile()
  invoiceLoaded.value=true
  if(profile.writable===true){
    invoice.value=invoiceDraft(profile)
    invoiceReady.value=true
  }
}
const canSubmit = computed(() => !busy.value && !loading.value && !placedId.value && !storageBroken.value
  && (unknown.value || (invoiceLoaded.value && !invoiceError.value && !needsReload.value && quote.value?.shippingAvailable && quote.value.shippingMethod===shipMethod.value && destinationReady.value && itemsReady.value && !(kind.value === 'cart' && guestUnmerged.value))))

// ---- 未確認操作保存（依顧客分開）----
const keyOf = (customerId: string) => PENDING_KEY + '.' + customerId
/** 保存成功才回傳 true；保存失敗就不能送出（否則回應遺失、重新整理後會變成新的操作）。 */
function savePending(customerId: string, p: Pending) {
  try {
    // 分頁重整後只查詢結果，不保存發票、取貨人、電話或可用於比對個資的資料。
    const saved = p.kind==='cart' && (p.body.pickupContact || p.body.invoice) ? pickupReceipt(p.body) : p
    sessionStorage.setItem(keyOf(customerId),JSON.stringify({customerId,...saved}))
    return true
  } catch { return false }
}
function clearPending() { const id = store.profile?.id; if (!id) return; try { sessionStorage.removeItem(keyOf(id)); sessionStorage.removeItem(LEGACY_BUY_NOW_KEY + '.' + id) } catch { /* ignore */ } }
/** 讀取失敗（儲存空間無法使用）會丟出錯誤，由呼叫端停止下單，不能當成「沒有未確認操作」。 */
function readPending(customerId: string): Pending | undefined {
  let raw: string | null, rawOld: string | null
  try { raw = sessionStorage.getItem(keyOf(customerId)); rawOld = sessionStorage.getItem(LEGACY_BUY_NOW_KEY + '.' + customerId) } catch { throw new StorageUnavailable() }
  try {
    const v = JSON.parse(raw || 'null')
    if (v && v.customerId === customerId && (v.kind === 'cart' || v.kind === 'legacyCart' || v.kind === 'direct') && v.body && UUID.test(v.body.requestId)) {
      // 舊版購物車結帳（只有現貨、帶 expectedSubtotalTwd）的未確認操作
      if (v.kind === 'cart' && typeof v.body.expectedTotalTwd !== 'number') return { kind: 'legacyCart', body: v.body }
      return { kind: v.kind, body: v.body, lookupOnly:v.lookupOnly===true }
    }
    const old = JSON.parse(rawOld || 'null')
    if (old && old.customerId === customerId && old.body && UUID.test(old.body.requestId)) return { kind: 'direct', body: old.body }
  } catch { /* 內容損毀：不是本頁格式，當作沒有 */ }
  return undefined
}
class StorageUnavailable extends Error {}
const STORAGE_MSG = tr('這個瀏覽器無法保存下單紀錄（可能停用了網站資料或空間已滿）。為避免結果不明時重複下單，已停止送出；請改用一般視窗或清出空間後重新整理。')
async function toLogin() { rememberReturn(route.fullPath); await router.replace('/shop/login') }
const message = (e: unknown, fallback: string) => e instanceof Error && e.message ? e.message : fallback

// ---- 載入 ----
async function readItems() {
  if (kind.value === 'cart') { const [c, qt] = await Promise.all([getCart(), getQuote(shipMethod.value, shipStrategy.value, couponCodes.value, couponIds.value, pointsToUse.value, creditToUse.value)]); cart.value = c; quote.value = qt; if (!unknown.value) { pointsToUse.value = qt.pointsTwd; creditToUse.value = qt.creditTwd }; serverCount.value = countOf(c); if (shipMethod.value === 'CVS' && !stores.value.length) await loadStores(); return }
  const d = directTarget()
  if (!d) { quote.value = undefined; return } // 舊版直接購買的未確認操作：只能用原內容重試或核對
  const qt = await getQuote(shipMethod.value, shipStrategy.value, couponCodes.value, couponIds.value, pointsToUse.value, creditToUse.value, d)
  quote.value = qt; quotedQty = d.quantity
  if (!unknown.value) { pointsToUse.value = qt.pointsTwd; creditToUse.value = qt.creditTwd }
  if (shipMethod.value === 'CVS' && !stores.value.length) await loadStores()
}
/** 直接購買改數量：重新報價（運費、優惠依新數量）；報價對應的數量與畫面相同才可下單。 */
async function requote() {
  while (kind.value === 'direct' && !unknown.value && validQty.value && quotedQty !== quantity.value && !busy.value) {
    const before = quantity.value
    await changeShipping()
    if (quotedQty !== before) break // 報價失敗：停在錯誤訊息，等顧客重新讀取
  }
}
watch(quantity, () => { void requote() })
function pickAddress(list: AddressView[], prefer?: string) {
  addresses.value = list
  if (prefer && list.some(a => a.id === prefer)) addressId.value = prefer
  else if (!list.some(a => a.id === addressId.value)) addressId.value = list[0]?.id || ''
}
/** 回傳是否讀取成功；失敗時鎖住下單（needsReload），直到重新讀取成功。 */
async function load(): Promise<boolean> {
  if (busy.value) return false
  busy.value = true; loading.value = true; error.value = ''; notice.value = ''
  try {
    const me = await getCustomer()
    if (viewOwner && viewOwner !== me.id) {
      picking.value=false; pickupName.value=''; pickupPhone.value=''; storeId.value=''; shipMethod.value='HOME'
      addresses.value=[]; addressId.value=''; editingAddress.value=''; addressNeedsReload.value=false; addressError.value=''
      couponCodes.value = []; couponIds.value = []; coupons.value = []; promoCode.value = ''; pointsToUse.value = 0; creditToUse.value = 0; quote.value = undefined }
    store.profile = me; viewOwner = ''
    try { recent.value=sessionStorage.getItem(recentKey(me.id))?.split(',').slice(0,3) || [] } catch { recent.value=[] }
    loadReview(me.id)
    let pending: Pending | undefined
    try { pending = readPending(me.id); storageBroken.value = false } catch { storageBroken.value = true }
    // 身分與保存紀錄已依這位會員讀取（商品／地址讀取失敗也不影響這件事）
    viewOwner = me.id
    reloadGuest(); guestUnmerged.value = guestLines.value.length > 0 || !!lastMerge.value?.error
    // 換了會員（例如另一分頁登入別人）：丟掉畫面上前一位會員的操作狀態（其保存紀錄仍留在他自己的 key）
    if (attemptOwner && attemptOwner !== me.id) { attempt.value = undefined; unknown.value = false; attemptOwner = ''; kind.value = hasDirectQuery ? 'direct' : 'cart'; quantity.value = queryQty; quote.value = undefined; cart.value = undefined }
    if (pending) {
      attempt.value = pending; attemptOwner = me.id; unknown.value = true; kind.value = isDirectBody(pending) ? 'direct' : 'cart'
      if (pending.kind==='cart' && pending.lookupOnly) {
        quote.value=undefined
        needsReload.value=false
        error.value=tr('上次超取下單結果未確認，請先查詢原訂單。')
        return true
      }
      if (pending.kind === 'direct') quantity.value = pending.body.quantity
      else if (pending.kind === 'cart' && pending.body.direct) quantity.value = pending.body.direct.quantity
      // 畫面顯示原操作的配送選擇（重試送出的就是這份內容）
      if (pending.kind === 'cart') { shipMethod.value = pending.body.shippingMethod || 'HOME'; shipStrategy.value = pending.body.deliveryStrategy || 'SPLIT'; storeId.value = pending.body.pickupStoreId || ''; couponCodes.value = [...(pending.body.couponCodes || [])]; couponIds.value = [...(pending.body.couponIds || [])]; pointsToUse.value = pending.body.pointsToUse || 0; creditToUse.value = pending.body.creditToUse || 0 }
    }
    if (kind.value === 'direct' && !pending && !hasDirectQuery) { error.value = tr('找不到要購買的商品，請回商品頁重新選擇。'); return false }
    if (!pending) await loadInvoice()
    await Promise.all([readItems(), shipMethod.value === 'HOME' ? reloadAddresses(pending?.body.addressId) : undefined])
    couponError.value = ''
    try { coupons.value = await customerCoupons() } catch { coupons.value = []; couponError.value = tr('會員券讀取失敗，請重新讀取；已選的券仍會送交伺服器核對。') }
    if (storageBroken.value) error.value = STORAGE_MSG
    else if (pending) error.value = tr('上一次下單結果未確認，請按「用同一操作重試」，或到我的訂單核對；不要重新建立另一筆。')
    needsReload.value = false
    return true
  } catch (e) {
    if (e instanceof CustomerApiError && e.status === 401) { busy.value = false; await toLogin(); return false }
    needsReload.value = true; error.value = message(e, tr('無法載入結帳資料')) + tr('，請按「重新讀取」。')
    return false
  } finally { busy.value = false; loading.value = false }
}

// ---- 地址：同頁新增／編輯，儲存後重讀清單取得最新版本 ----
const editingTarget = computed(() => addresses.value.find(a => a.id === editingAddress.value))
function editAddress(a?: AddressView) { if (busy.value || unknown.value || addressNeedsReload.value) return; addressError.value = ''; editingAddress.value = a?.id || crypto.randomUUID() }
async function saveAddressForm(form: AddressWrite) {
  if (addressBusy.value || addressNeedsReload.value) return
  addressBusy.value = true; addressError.value = ''
  const id = editingAddress.value
  // 先確認登入的還是同一位會員，避免把前一位會員填的收件資料存到別人名下；確認失敗就不送
  try {
    const me = await getCustomer()
    if (me.id !== viewOwner) { addressBusy.value = false; editingAddress.value = ''; store.profile = me; if (await load()) error.value = tr('登入的會員已變更，未儲存地址，已重新讀取這位會員的結帳資料。'); return }
  } catch (e) {
    addressBusy.value = false
    if (e instanceof CustomerApiError && e.status === 401) { await toLogin(); return }
    addressError.value = tr('無法確認登入狀態（{reason}），地址尚未儲存，請稍後再試。', { reason: message(e, tr('連線失敗')) }); return
  }
  try {
    await saveAddress(id, form)
    pickAddress(await getAddresses(), id); editingAddress.value = ''; notice.value = tr('收件地址已儲存，請確認下方資訊。')
  } catch (e) {
    if (e instanceof CustomerApiError && e.status === 401) { addressBusy.value = false; await toLogin(); return }
    if (e instanceof CustomerApiError && e.status === 400) { addressError.value = message(e, tr('地址格式不正確')); return }
    // Maintenance: definitely not written. Keep the form and its unsaved details; the customer saves again later.
    if (e instanceof CustomerApiError && e.errorCode === MAINTENANCE_CODE) { addressError.value = tr('系統維護中，地址尚未儲存；表單內容已保留，請稍後再按儲存。'); return }
    // 409（別處改過）或結果未確認：不重送；成功重讀地址前鎖住地址與下單
    const why = e instanceof CustomerApiError ? message(e, tr('地址已變更')) : tr('儲存結果未確認')
    addressNeedsReload.value = true; addressBusy.value = false
    await reloadAddresses(id, why)
  } finally { addressBusy.value = false }
}

/** 重讀地址；成功才解除鎖定。 */
async function reloadAddresses(prefer?: string, why?: string) {
  if (addressBusy.value) return
  addressBusy.value = true
  try {
    pickAddress(await getAddresses(), prefer); editingAddress.value = ''; addressNeedsReload.value = false
    addressError.value = why ? why + tr('，已重新讀取地址，請確認下方收件資訊後再操作。') : ''
  } catch (e) {
    if (e instanceof CustomerApiError && e.status === 401) { addressBusy.value = false; await toLogin(); return }
    addressError.value = (why ? why + '；' : '') + tr('無法重新讀取地址，請按「重新讀取地址」後再操作。')
  } finally { addressBusy.value = false }
}

// ---- 送出 ----
/** 送出前最後一次向伺服器核對：內容、金額或地址和畫面不同就停下，請顧客確認新內容。 */
/** 換配送方式或寄送方式：重新向伺服器報價（運費依伺服器規則）。 */
async function changeShipping() {
  if (busy.value || unknown.value) return
  busy.value = true; error.value = ''; couponError.value = ''; needsReload.value = true
  try {
    await readItems()
    if(shipMethod.value==='HOME' && !addresses.value.length && !editingAddress.value) await reloadAddresses()
    needsReload.value = false
  } catch (e) { error.value = message(e, tr('結帳報價讀取失敗，請重新讀取')) } finally { busy.value = false }
}
async function recheck(): Promise<Pending | undefined> {
  const shown = { subtotal: subtotal.value, version: quote.value?.cartVersion, points: quote.value?.pointsTwd, credit: quote.value?.creditTwd, groups: JSON.stringify(quote.value?.groups), address: selectedAddress.value, method: shipMethod.value, strategy: shipStrategy.value, store: storeId.value }
  let destination:Pick<CheckoutPlace,'addressId'|'addressVersion'|'pickupStoreId'|'pickupContact'>
  if (shown.method === 'HOME') {
    const [, list] = await Promise.all([readItems(), getAddresses()])
    pickAddress(list, shown.address?.id)
    const address = list.find(a=>a.id===shown.address?.id)
    if (!address || address.version !== shown.address?.version) { error.value = tr('收件地址已變更或刪除，請重新確認收件資訊後再下單。'); return }
    destination={addressId:address.id,addressVersion:address.version}
  } else {
    const before=selectedStore.value
    const [, matches] = await Promise.all([readItems(),checkStore(shown.store)])
    const latest=matches.find(s=>s.storeId===shown.store)
    if (!before || !latest || before.lat!==latest.lat || before.lng!==latest.lng || before.storeNumber!==latest.storeNumber || before.address!==latest.address || before.storeName!==latest.storeName || before.brand!==latest.brand) {
      storeId.value=''; directory.value=undefined
      try { await loadStores() } catch { /* the empty picker offers a retry */ }
      error.value=tr('門市資料已更新，請重新選擇。'); return
    }
    destination={pickupStoreId:shown.store,pickupContact:contact.value}
  }
  if (!itemsReady.value) { error.value = kind.value === 'cart' ? tr('購物車有商品無法購買，請回購物車調整。') : tr('這個款式目前無法購買。'); return }
  if (subtotal.value !== shown.subtotal || quote.value!.cartVersion !== shown.version || quote.value!.pointsTwd !== shown.points || quote.value!.creditTwd !== shown.credit || JSON.stringify(quote.value!.groups) !== shown.groups) { error.value = tr('商品內容、折抵或金額已更新，請確認新的金額後再按一次「確認下單」。'); return }
  if (shown.method === 'CVS' && !shown.store) { error.value = tr('請選擇超商取貨門市。'); return }
  const requestId = crypto.randomUUID(), direct = kind.value === 'direct' ? directTarget() : undefined
  if (kind.value === 'direct' && !direct) { error.value = tr('找不到要購買的商品，請回商品頁重新選擇。'); return }
  const billing = invoiceReady.value ? {profile:{...invoice.value},saveDefault:saveInvoice.value} : undefined
  const common = { requestId, invoice:billing, ...destination, expectedTotalTwd: quote.value!.totalTwd, shippingMethod: shown.method, deliveryStrategy: shown.strategy, couponCodes: [...couponCodes.value], couponIds: [...couponIds.value], pointsToUse: quote.value!.pointsTwd, creditToUse: quote.value!.creditTwd }
  return { kind: 'cart', body: direct ? { ...common, direct: { ...direct } } : { ...common, cartVersion: quote.value!.cartVersion } }
}
async function submit() {
  if (!canSubmit.value || !store.profile) return
  busy.value = true; error.value = ''; notice.value = ''
  // 先向伺服器確認目前登入的是誰：別的分頁可能已換成其他會員。這一步失敗不代表下單失敗，不能清除任何保存的操作
  let me: Awaited<ReturnType<typeof getCustomer>>
  try { me = await getCustomer() }
  catch (e) {
    busy.value = false
    if (e instanceof CustomerApiError && e.status === 401) { if (attempt.value) error.value = tr('登入已失效，請重新登入後用同一操作重試。'); await toLogin(); return }
    error.value = tr('無法確認登入狀態（{reason}），請稍後再試；尚未送出訂單。', { reason: message(e, tr('連線失敗')) }); return
  }
  // 畫面資料（或未確認操作）不是這位會員的：停止這次送出，改讀這位會員自己的資料與保存紀錄
  if (me.id !== viewOwner || (unknown.value && me.id !== attemptOwner)) { busy.value = false; store.profile = me; if (await load()) error.value = tr('登入的會員已變更，已重新讀取這位會員的結帳資料，請確認後再操作。'); return }
  store.profile = me
  try {
    if (!unknown.value) {
      const fresh = await recheck()
      if (!fresh) return
      // 送出前先保存：回應遺失或離頁後回來仍是同一操作；保存不了就不送
      if (!savePending(store.profile.id, fresh)) { storageBroken.value = true; error.value = STORAGE_MSG; return }
      attempt.value = fresh; attemptOwner = store.profile.id
    }
    const p = attempt.value!
    let created: PlacedOrder[]
    if (p.kind === 'cart') {
      const result = p.lookupOnly ? await lookupCheckout(p.body.requestId) : await placeCheckout(p.body)
      if (!result || !Array.isArray(result.orders) || !result.orders.length || result.orders.some(o => typeof o?.id !== 'string' || !UUID.test(o.id))) throw new TypeError(tr('無法判讀下單回應'))
      created = result.orders
    } else {
      const result = p.kind === 'legacyCart' ? await placeOrder(p.body) : await placeDirectOrder(p.body)
      const id = result?.order?.id
      if (typeof id !== 'string' || !UUID.test(id)) throw new TypeError(tr('無法判讀下單回應')) // 視為結果未確認，保留原操作
      created = [{ kind: 'STOCK', id, status: result.order.status, totalTwd: result.order.totalTwd, expiresAt: result.order.expiresAt, title: '' }]
    }
    // 訂單已建立：之後只導向付款，不再送任何下單請求
    placedOrders.value = created; placedId.value = created[0].id; clearPending(); unknown.value = false; attempt.value = undefined
    if(p.kind==='cart' && p.lookupOnly) {
      serverCount.value=null
      await router.replace('/shop/my-orders').catch(()=>{})
      return
    }
    if (!isDirectBody(p)) serverCount.value = (cart.value?.preorders.length && p.kind === 'legacyCart') ? null : 0
    // 只有一張訂單就直接到它的付款區；拆成多張時留在本頁列出每一張
    if (created.length === 1) await goPay()
  } catch (e) {
    if (e instanceof CustomerApiError && e.status === 401) {
      // 未授權不能證明先前沒有成功：有已送出的操作就保留，重新登入後回到這頁用同一操作重試
      if (attempt.value) { unknown.value = true; error.value = tr('登入已失效，請重新登入後用同一操作重試。') }
      busy.value = false; await toLogin(); return
    }
    if (lookupOnly.value) {
      error.value=e instanceof CustomerApiError && e.status===404
        ? tr('暫時查不到這筆訂單，可能仍在處理。請稍後再查或到我的訂單核對。')
        : tr('目前無法查詢，請稍後再試。')
      return
    }
    if (!attempt.value) { error.value = message(e, tr('無法核對最新內容，請重試。')); return } // 送出前的重讀失敗：還沒下單
    // 410：舊版直接下單已停用且伺服器沒有這筆操作（確定未建立訂單）
    const known = e instanceof CustomerApiError && ([400, 404, 409].includes(e.status) || (e.status === 410 && attempt.value.kind === 'direct'))
    if (known) {
      // 伺服器明確拒絕、沒有建立訂單：清除這次操作並重讀最新內容（不重送）
      const why = message(e, tr('下單失敗'))
      clearPending(); unknown.value = false; attempt.value = undefined; busy.value = false
      const why2 = error.value
      if (await load()) error.value = why + tr('。已重新讀取最新內容，請確認後再下單。')
      else if (needsReload.value) error.value = why + '；' + (error.value || why2)
    } else { unknown.value = true; error.value = tr('下單結果未確認，請按「用同一操作重試」，或到我的訂單核對；不要重新建立另一筆。') }
  } finally { busy.value = false }
}
async function goPay(order: PlacedOrder | undefined = placedOrders.value[0]) {
  if (!order) return
  try { await router.replace(order.kind === 'STOCK' ? { path: '/shop/orders', query: { pay: order.id } } : detailLink(order)) }
  catch { /* 導頁失敗：畫面保留「前往付款」按鈕 */ }
}
/** 核對後放棄：只有顧客確認已在我的訂單核對過才清除保存的操作。 */
function abandon() {
  if (!window.confirm(tr('確定已在「我的訂單」核對過，要放棄這次未確認的下單嗎？'))) return
  clearPending(); unknown.value = false; attempt.value = undefined; error.value = ''
  kind.value = hasDirectQuery ? 'direct' : 'cart'; quantity.value = queryQty; quote.value = undefined; quotedQty = 0; void load()
}
function bump(delta: number) { const next = quantity.value + delta; if (next >= 1 && next <= 99) quantity.value = next }
onBeforeRouteLeave(to => {
  // 本頁自己的去向（成功後到付款、登入失效到登入頁）一律放行
  if (['/shop/orders', '/shop/preorder-orders', '/shop/my-orders', '/shop/login'].includes(to.path)) return true
  if (busy.value) return false
  if (unknown.value) return window.confirm(tr('下單結果尚未確認。離開後回到此頁仍會保留同一操作，確定離開？'))
  return true
})
onMounted(() => { catalog.load(); void load() })
</script>

<template>
 <section class="checkout">
  <div class="head">
   <h1>{{ tr("結帳") }}</h1>
   <ol class="steps" :aria-label='tr("結帳步驟")'>
    <li v-if="kind === 'cart'"><router-link to="/shop/cart">{{ tr("1 購物車") }}</router-link></li>
    <li aria-current="step">{{ tr("{value} 確認訂單", { value: toDisplayString(kind === 'cart' ? '2' : '1') }) }}</li><li>{{ tr("{value} 付款", { value: toDisplayString(kind === 'cart' ? '3' : '2') }) }}</li>
   </ol>
  </div>
  <p v-if="error" role="alert" class="shop-error">{{ error }} <button v-if="needsReload" type="button" class="link" :disabled="busy" @click="load">{{ tr("重新讀取") }}</button><router-link v-if="unknown" to="/shop/my-orders">{{ tr("到我的訂單核對 →") }}</router-link> <button v-if="unknown" type="button" class="link" :disabled="busy" @click="abandon">{{ tr("已核對，放棄這次下單") }}</button></p>
  <p v-if="notice" role="status" class="shop-success">{{ tr(notice) }}</p>
  <div v-if="placedId" class="placed" role="status" data-testid="checkout-placed">
   <template v-if="placedOrders.length > 1">
    <p>{{ tr("已依商品類型拆成 {length} 張訂單，每張各自付款、各自保留期限：", { length: toDisplayString(placedOrders.length) }) }}</p>
    <ul class="placed-list">
     <li v-for="o in placedOrders" :key="o.id"><span class="tag" :class="o.kind === 'PREORDER' ? 'pre' : 'stock'">{{ o.kind === 'PREORDER' ? tr('預購') : tr('現貨') }}</span> {{ o.title }} · {{ money(o.totalTwd) }} <router-link class="shop-button primary" :to="o.kind === 'STOCK' ? { path: '/shop/orders', query: { pay: o.id } } : detailLink(o)">{{ tr("前往付款") }}</router-link></li>
    </ul>
    <router-link to="/shop/my-orders?stage=PENDING_PAYMENT">{{ tr("到我的訂單查看全部 →") }}</router-link>
   </template>
   <template v-else><p>{{ tr("訂單已建立（編號 {value}），請前往付款。", { value: toDisplayString(placedId.slice(0, 8)) }) }}</p><button class="shop-button primary" @click="goPay()">{{ tr("前往付款") }}</button></template>
  </div>
  <LoadingSkeleton v-if="loading" />
  <div v-if="!loading && kind === 'cart' && guestUnmerged && !unknown" class="merge-warn top" role="alert" data-testid="checkout-guest-unmerged"><TranslatedText :source="'登入前加入的商品還沒有合併進購物車。請先{cart}完成合併與核對，再結帳。'"><template #cart><router-link to="/shop/cart">{{ tr("回購物車") }}</router-link></template></TranslatedText></div>

  <!-- 未確認、但商品資料讀不到時仍能重試或核對 -->
  <div v-if="!loading && unknown && attempt && !lines.length" class="pending-box" data-testid="checkout-pending">
   <p v-if="lookupOnly">{{ tr('上次結帳金額 {amount}。查詢不會重新送單。',{amount:money(amountOf(attempt))}) }}</p>
   <p v-else>{{ tr("上一次下單：金額 {value}。商品資料目前無法讀取，仍可用同一操作重試或到我的訂單核對。", { value: toDisplayString(money(amountOf(attempt))) }) }}</p>
   <button class="shop-button primary" :disabled="busy" @click="submit">{{ lookupOnly ? tr('查詢原訂單') : tr("用同一操作重試") }}</button>
  </div>

  <EmptyState v-else-if="!loading && kind === 'cart' && quote && !quote.groups.length" data-testid="checkout-empty" icon="cart3">{{ tr("購物車目前是空的，沒有可結帳的商品。") }}<template #actions><router-link class="shop-button primary" to="/shop/products">{{ tr("逛逛所有商品") }}</router-link></template></EmptyState>

  <div v-else-if="!loading && lines.length && !placedId" class="layout">
   <div class="main">
    <div v-if="kind === 'cart' && !guestUnmerged && reviewItems.length" class="merge-warn" role="status">{{ tr("登入前加入的部分商品需要核對（可能未加入或結果未確認）。") }}<router-link to="/shop/cart">{{ tr("回購物車核對 →") }}</router-link></div>

    <!-- ① 商品 -->
    <section class="card" aria-labelledby="co-items">
     <div class="card-head"><h2 id="co-items">{{ tr("商品明細") }}</h2><router-link v-if="kind === 'cart' && !unknown" to="/shop/cart" class="edit-link">{{ tr("修改購物車") }}</router-link></div>
     <p v-if="kind === 'cart' && quote && quote.groups.length > 1" class="split-note" data-testid="checkout-split-note">{{ tr("這次結帳會拆成 {length} 張訂單：現貨一張、每個預購批次各一張，各自付款，依所選寄送方式出貨。", { length: toDisplayString(quote.groups.length) }) }}</p>
     <template v-if="quote">
      <div v-for="g in quote.groups" :key="g.key" class="group" :data-testid="'checkout-group-' + g.key">
       <p class="group-head"><span class="tag" :class="g.kind === 'PREORDER' ? 'pre' : 'stock'">{{ g.kind === 'PREORDER' ? tr('預購') : tr('現貨') }}</span> <strong>{{ g.kind === 'PREORDER' ? g.title : tr('現貨訂單') }}</strong>
        <span v-if="g.arrivalFrom" class="arrival">{{ tr('預計 {arrivalFrom} ～ {arrivalTo} 到貨', { arrivalFrom: toDisplayString(g.arrivalFrom), arrivalTo: toDisplayString(g.arrivalTo) }) }}</span><span v-else class="arrival">{{ quote?.deliveryStrategy === 'COMBINED' && quote.groups.length > 1 ? tr('付款後等預購到齊一起寄出') : tr('付款後出貨') }}</span></p>
       <ul class="lines">
        <li v-for="l in g.lines" :key="l.batchId || l.skuId" class="line" :class="{ issue: l.issue }" :data-testid="'checkout-line-' + (l.batchId || l.skuId)">
         <router-link class="thumb" :to="'/shop/products/' + l.productId" :aria-label="tr('查看商品 {title}', {title: l.title})"><ProductCover :image="imageOf(l.productId)" /></router-link>
         <div class="line-info"><h3>{{ l.title }}</h3><p>{{ tr("款式：{label}", { label: toDisplayString(l.label) }) }}</p><p>{{ tr("{value}／件", { value: toDisplayString(money(l.unitPriceTwd)) }) }}</p><p v-if="l.issue" class="shop-error">{{ l.batchId ? tr('此預購目前無法下單') : tr(issueText(l.issue as any)) }}</p></div>
         <span class="qty-text">× {{ l.quantity }}</span>
         <strong class="line-total">{{ money(l.lineTotalTwd) }}</strong>
        </li>
       </ul>
       <p v-if="!unknown && g.discountTwd > 0" class="group-total">{{ tr("優惠折抵 −{value}", { value: toDisplayString(money(g.discountTwd)) }) }}</p>
       <p v-if="!unknown && g.pointsTwd > 0" class="group-total">{{ tr("點數折抵 −{value}", { value: toDisplayString(money(g.pointsTwd)) }) }}</p>
       <p v-if="!unknown && g.creditTwd > 0" class="group-total">{{ tr("購物金折抵 −{value}", { value: toDisplayString(money(g.creditTwd)) }) }}</p>
       <p class="group-total">{{ tr("訂單合計") }} {{ money(g.totalTwd) }}<template v-if="g.payLaterTwd"> {{ tr("· 現在付 {value}，之後付 {value1}", { value: toDisplayString(money(g.payNowTwd)), value1: toDisplayString(money(g.payLaterTwd)) }) }}</template></p>
      </div>
     </template>
     <div v-if="kind === 'direct' && !unknown" class="qty-step fg-focus-group" role="group" :aria-label='tr("購買數量")'>
      <button type="button" :aria-label='tr("減少數量")' :disabled="busy || quantity <= 1" @click="bump(-1)">−</button><input v-model.number="quantity" :aria-label='tr("數量")' type="number" inputmode="numeric" min="1" max="99" step="1" :disabled="busy"><button type="button" :aria-label='tr("增加數量")' :disabled="busy || quantity >= 99" @click="bump(1)">+</button>
     </div>
     <p v-if="kind === 'direct'" class="fine">{{ tr("只購買這一款，不會改動購物車。") }}</p>
     <p v-if="kind === 'direct' && !validQty" class="shop-error">{{ tr("數量需為 1–99 的整數。") }}</p>
     <p v-if="kind === 'direct' && quote && !quote.ready" class="shop-error">{{ tr("這個商品目前無法購買，請回商品頁重新選擇。") }}</p>
     <p v-if="kind === 'cart' && quote && !quote.ready" class="shop-error"><TranslatedText :source="'有商品無法購買，請{cart}調整後再結帳。'"><template #cart><router-link to="/shop/cart">{{ tr("回購物車") }}</router-link></template></TranslatedText></p>
    </section>

    <section class="card" aria-labelledby="co-delivery">
     <h2 id="co-delivery">{{ tr("配送方式") }}</h2>
     <template v-if="quote">
      <fieldset class="choices methods" :disabled="busy || unknown || addressBusy"><legend class="sr-only">{{ tr("配送方式") }}</legend>
       <label v-for="m in quote.methods" :key="m.code" class="choice" :class="{ off: !m.enabled, selected:shipMethod===m.code }"><input type="radio" name="ship-method" :value="m.code" v-model="shipMethod" :disabled="!m.enabled" @change="changeShipping" :data-testid="'ship-' + m.code"> <strong><i class="bi" :class="m.code==='CVS'?'bi-shop':'bi-truck'" aria-hidden="true"></i> {{ m.name }}</strong><small>{{ m.enabled ? (m.freeThresholdTwd ? tr('運費 {fee}，滿 {threshold} 免運', { fee: money(m.feeTwd), threshold: money(m.freeThresholdTwd) }) : tr('運費 {amount}', { amount: money(m.feeTwd) })) : tr('暫停使用') }}</small></label>
      </fieldset>
      <fieldset v-if="quote.groups.length > 1" class="choices" :disabled="busy || unknown || addressBusy"><legend>{{ tr("寄送方式") }}</legend>
       <label class="choice"><input type="radio" name="ship-strategy" value="SPLIT" v-model="shipStrategy" @change="changeShipping" data-testid="strategy-SPLIT"> <strong>{{ tr("分開寄") }}</strong><small>{{ tr("現貨付款後先寄，預購到貨後再各自寄出（每個包裹各自計運費）") }}</small></label>
       <label class="choice"><input type="radio" name="ship-strategy" value="COMBINED" v-model="shipStrategy" @change="changeShipping" data-testid="strategy-COMBINED"> <strong>{{ tr("一起寄") }}</strong><small>{{ tr("全部到齊後一次寄出（只算一次運費）；現貨會等最晚到貨的預購") }}</small></label>
      </fieldset>
      <p v-if="!unknown && quote.shippingAvailable && quote.shippingMethod===shipMethod" class="fine" data-testid="shipment-plan">{{ tr("共 {length} 個包裹 · {value} · 模擬配送，不會實際寄送。", { length: toDisplayString(quote.shipments.length), value: quote.shippingTwd ? tr('運費 {amount}', {amount:deliveryFee}) : deliveryFee }) }}</p>
     </template>
     <p v-else-if="unknown" class="fine">{{ tr("將以原操作的配送方式重試。") }}</p>
     <LoadingSkeleton v-else-if="busy && !error" :rows="1" />
    </section>

    <section v-if="shipMethod === 'HOME' || editingAddress" v-show="shipMethod === 'HOME'" class="card" aria-labelledby="co-ship">
     <div class="card-head"><h2 id="co-ship">{{ tr("宅配收件資訊") }}</h2><button v-if="!unknown && !editingAddress && addresses.length > 0 && addresses.length < 10" type="button" class="edit-link" :disabled="busy || addressNeedsReload" @click="editAddress()">{{ tr("新增地址") }}</button></div>
     <p v-if="addressError" role="alert" class="shop-error">{{ tr(addressError) }} <button v-if="addressNeedsReload" type="button" class="link" :disabled="addressBusy" @click="reloadAddresses(editingAddress || addressId)">{{ tr("重新讀取地址") }}</button></p>
     <template v-if="addresses.length && !editingAddress">
      <label for="checkout-address">{{ tr("收件地址") }}</label>
      <select id="checkout-address" v-model="addressId" :disabled="busy || unknown">
       <option v-for="a in addresses" :key="a.id" :value="a.id">{{ a.recipientName }} · {{ a.city }}{{ a.district }}{{ a.street }}</option>
      </select>
      <div v-if="selectedAddress" class="ship-to" data-testid="checkout-shipping">
       <p><strong>{{ selectedAddress.recipientName }}</strong>　{{ selectedAddress.phone }}</p>
       <p>{{ selectedAddress.postalCode }} {{ selectedAddress.city }}{{ selectedAddress.district }}{{ selectedAddress.street }}</p>
       <button v-if="!unknown" type="button" class="link" :disabled="busy || addressNeedsReload" @click="editAddress(selectedAddress)">{{ tr("編輯這個地址") }}</button>
      </div>
     </template>
     <p v-if="!addresses.length && !editingAddress && !addressNeedsReload" class="no-address" data-testid="checkout-no-address">{{ tr("還沒有收件地址，請先新增一個。") }}<button type="button" class="shop-button" :disabled="busy || unknown" @click="editAddress()">{{ tr("新增收件地址") }}</button></p>
     <AddressForm v-if="editingAddress" :key="editingAddress" id-prefix="co-" :address="editingTarget" :disabled="addressBusy || addressNeedsReload" :save-label='tr("儲存並使用這個地址")' @save="saveAddressForm" @cancel="editingAddress = ''; addressError = ''" />
    </section>

    <section v-if="shipMethod==='CVS'" class="card pickup" aria-labelledby="co-pickup">
     <div class="card-head"><h2 id="co-pickup">{{ tr('超商取貨') }}</h2><span class="tag">{{ tr('模擬取貨') }}</span></div>
     <div class="pickup-place" :class="{chosen:selectedStore}">
      <div v-if="selectedStore">
       <strong>{{ brandLabel(selectedStore) }} · {{ storeLabel(selectedStore) }}</strong>
       <p class="fine">{{ locationLabel(selectedStore) }}<span v-if="selectedStore.storeNumber && selectedStore.storeName"> · {{ tr('店號') }} {{ selectedStore.storeNumber }}</span></p>
      </div>
      <div v-else>
       <strong>{{ tr('取貨門市') }}</strong>
       <p class="fine">{{ stores.length ? chains : busy ? '' : tr('門市暫時無法載入') }}</p>
      </div>
      <button v-if="!unknown" class="shop-button" type="button" :disabled="busy" data-testid="pickup-store" @click="stores.length ? picking=true : changeShipping()">
       <i class="bi bi-map" aria-hidden="true"></i> {{ selectedStore ? tr('更換門市') : stores.length || busy ? tr('地圖選店') : tr('重新載入') }}
      </button>
     </div>
     <PickupFields v-if="!unknown" v-model:name="pickupName" v-model:phone="pickupPhone" :disabled="busy" />
     <PickupMap v-if="picking && !busy && !unknown && directory && stores.length" :selected="selectedStore" :directory="directory" :recent="recent" @choose="chooseStore" @close="picking=false" />
    </section>
    <section v-if="invoiceReady && !unknown" class="card" aria-labelledby="co-invoice">
     <div class="card-head"><h2 id="co-invoice">{{ tr('發票資訊') }}</h2><span class="tag">{{ tr('模擬發票') }}</span></div>
     <p class="fine">{{ tr('僅供模擬，請勿填寫真實資料。') }}</p>
     <InvoiceFields v-model="invoice" :owner="store.profile?.id || ''" :disabled="busy" />
     <label class="invoice-default"><input type="checkbox" v-model="saveInvoice" :disabled="busy" data-testid="invoice-default" />
      {{ tr('設為預設發票資料') }}</label>
     <p class="fine warn" v-if="saveInvoice && store.profile?.sharedDemo">{{ tr('這是共用展示帳號，其他訪客也能看到儲存的設定。') }}</p>
    </section>
    <section v-if="kind === 'cart' || quote" class="card" aria-labelledby="co-coupons">
     <h2 id="co-coupons">{{ tr("優惠碼與會員券") }}</h2>
     <p class="fine">{{ tr("優惠碼、會員券各最多選 3 個，適用條件與折抵金額以最新報價為準。") }}<router-link to="/shop/coupons">{{ tr("前往領券中心") }}</router-link></p>
     <fieldset class="choices" :disabled="busy || unknown || loading">
      <form @submit.prevent="addCode"><label for="checkout-code">{{ tr("優惠碼") }}</label><div class="coupon-entry"><input id="checkout-code" v-model="promoCode" maxlength="32" autocomplete="off" :placeholder='tr("輸入優惠碼")'><button type="submit" class="shop-button" :disabled="couponCodes.length >= 3">{{ tr("加入優惠碼") }}</button></div></form>
      <ul class="coupon-chips"><li v-for="code in couponCodes" :key="code">{{ code }} <button type="button" :aria-label="tr('移除優惠碼 {code}', {code})" @click="removeCode(code)">×</button></li></ul>
      <label v-for="c in coupons.filter(c => c.usable || couponIds.includes(c.id))" :key="c.id" class="choice"><input type="checkbox" :checked="couponIds.includes(c.id)" :disabled="!couponIds.includes(c.id) && (!c.usable || couponIds.length >= 3)" @change="toggleCoupon(c.id)"> {{ c.name }} {{ tr("· 最低消費") }} {{ money(c.minSubtotalTwd) }}</label>
      <label v-for="id in couponIds.filter(id => !coupons.some(c => c.id === id))" :key="id" class="choice"><input type="checkbox" checked @change="toggleCoupon(id)"> {{ tr("已選優惠券") }} {{ id }}{{ tr("（請核對報價原因）") }}</label>
     </fieldset>
     <p v-if="couponError" role="alert" class="shop-error">{{ tr(couponError) }}</p>
     <p v-if="unknown" class="fine">{{ tr("下單結果未確認，將以原優惠碼與會員券重試；下方最新報價不代表原訂單分攤。") }}</p>
     <template v-else-if="quote && !needsReload">
      <ul><li v-for="(p, i) in appliedLines" :key="i">{{ tr("已套用：{label} · −{value}", { label: toDisplayString(p.label), value: toDisplayString(money(p.amountTwd)) }) }}</li></ul>
      <ul :aria-label='tr("未套用優惠原因")'><li v-for="(p, i) in quote.promotions.rejected" :key="i">{{ tr('{value}：{reason}', { value: toDisplayString(p.name || p.code || tr('會員券')), reason: toDisplayString(p.reason) }) }}</li></ul>
     </template>
    </section>
    <section v-if="quote" class="card" aria-labelledby="co-loyalty">
     <h2 id="co-loyalty">{{ tr("點數與購物金") }}</h2>
     <p class="fine">{{ tr("1 點折 1 元，先折點數再折購物金，每張訂單至少支付 1 元；訂金制只折尾款。可用額度與實際分攤以伺服器最新報價為準。") }}<router-link to="/shop/member">{{ tr("會員等級與點數") }}</router-link></p>
     <fieldset class="choices" :disabled="busy || unknown || loading || needsReload">
      <label for="checkout-points">{{ tr("使用點數（可用 {pointsBalance} 點）", { pointsBalance: toDisplayString(quote.pointsBalance) }) }}</label><div class="coupon-entry"><input id="checkout-points" v-model.number="pointsToUse" type="number" min="0" :max="Math.min(99999999, quote.pointsBalance)" step="1" inputmode="numeric" @change="changeTender('POINTS')"><button type="button" class="shop-button" @click="changeTender('POINTS', true)">{{ tr("全部使用點數") }}</button></div>
      <label for="checkout-credit">{{ tr('使用購物金（可用 {creditBalance}）', { creditBalance: toDisplayString(money(quote.creditBalance)) }) }}</label><div class="coupon-entry"><input id="checkout-credit" v-model.number="creditToUse" type="number" min="0" :max="Math.min(99999999, quote.creditBalance)" step="1" inputmode="numeric" @change="changeTender('CREDIT')"><button type="button" class="shop-button" @click="changeTender('CREDIT', true)">{{ tr("全部使用購物金") }}</button></div>
     </fieldset>
     <p v-if="unknown && attempt?.kind === 'cart'" class="fine">{{ tr("下單結果未確認，將以原操作的點數 {value} 點、購物金 {value1} 重試；目前餘額不代表原訂單的折抵結果。", { value: toDisplayString(attempt.body.pointsToUse || 0), value1: toDisplayString(money(attempt.body.creditToUse || 0)) }) }}</p>
    </section>
    <section class="card" aria-labelledby="co-pay">
     <h2 id="co-pay">{{ tr("付款方式") }}</h2>
     <p class="fine">{{ tr("建立訂單後，在「我的訂單」選擇付款：信用卡（綠界測試環境）或付款模擬。兩者都不會實際扣款；付款結果以伺服器收到的通知為準。") }}</p>
    </section>
   </div>

   <!-- ⑤ 金額 ⑥ 送出 -->
   <aside class="panel" aria-labelledby="co-summary">
    <h2 id="co-summary">{{ tr("訂單金額") }}</h2>
    <p v-if="needsReload && !unknown" class="fine warn" role="status">{{ tr("報價尚未更新，下方為上次報價。請重新讀取後再確認下單。") }}</p>
    <div v-if="kind === 'cart' && quote && quote.groups.length > 1" class="sum-row"><span>{{ tr("訂單數") }}</span><span>{{ tr("{length} 張", { length: toDisplayString(quote.groups.length) }) }}</span></div>
    <div v-if="!unknown && quote" class="sum-row"><span>{{ tr("商品小計") }}</span><span>{{ money(quote.subtotalTwd) }}</span></div>
    <template v-if="quote && quote.payLaterTwd > 0 && !unknown"><div class="sum-row" data-testid="pay-now"><span>{{ tr("下單後先付（含訂金）") }}</span><span>{{ money(quote.payNowTwd) }}</span></div><div class="sum-row"><span>{{ tr("預購尾款（到貨通知後付）") }}</span><span>{{ money(quote.payLaterTwd) }}</span></div></template>
    <div class="sum-row"><span>{{ tr("運費") }}</span><span data-testid="shipping-fee">{{ unknown ? tr('依原操作（已含在應付金額）') : deliveryFee }}</span></div>
    <div v-if="quote && !unknown && quote.discountTwd > 0" class="sum-row"><span>{{ tr("優惠折抵") }}</span><span>−{{ money(quote.discountTwd) }}</span></div>
    <div v-if="quote && !unknown && quote.pointsTwd > 0" class="sum-row"><span>{{ tr("點數折抵") }}</span><span>−{{ money(quote.pointsTwd) }}</span></div>
    <div v-if="quote && !unknown && quote.creditTwd > 0" class="sum-row"><span>{{ tr("購物金折抵") }}</span><span>−{{ money(quote.creditTwd) }}</span></div>
    <div class="sum-row total"><span>{{ tr("應付金額") }}</span><strong data-testid="order-total">{{ money(subtotal) }}<ReferencePrice :twd="subtotal" notice /></strong></div>
    <div v-if="shipMethod==='CVS' && selectedStore" class="mini-ship">{{ tr('取貨門市') }} · {{ brandLabel(selectedStore) }} {{ storeLabel(selectedStore) }}</div>
    <div v-if="shipMethod==='HOME' && selectedAddress" class="mini-ship">{{ tr('寄送給 {recipientName}・{city}{district}', { recipientName: toDisplayString(selectedAddress.recipientName), city: toDisplayString(selectedAddress.city), district: toDisplayString(selectedAddress.district) }) }}</div>
    <p v-if="!unknown && invoiceReady && invoiceError" class="fine warn"><a href="#co-invoice">{{ tr('請先填妥發票資訊') }}</a></p>
    <button class="shop-button primary submit" data-testid="checkout-submit" :disabled="!canSubmit" @click="submit">{{ busy ? tr('處理中…') : unknown ? tr('用同一操作重試') : tr('確認下單') }}</button>
    <p v-if="quote && !unknown && !quote.shippingAvailable" class="fine warn">{{ tr('此配送方式暫停使用，請改選其他方式。') }}</p>
    <p v-else-if="!unknown && shipMethod==='CVS' && !destinationReady" class="fine warn">{{ selectedStore ? tr('請填妥取貨姓名與手機號碼。') : tr('請選擇超商取貨門市。') }}</p>
    <p v-if="!unknown && shipMethod==='HOME' && !selectedAddress" class="fine warn">{{ tr("請先選擇或新增收件地址。") }}</p>
    <p class="fine">{{ tr("按下「確認下單」才會建立訂單並保留庫存／預購配額 30 分鐘（預購不超過截單時間），請在時限內完成付款，逾時自動取消。多張訂單會一起建立，任一張無法建立就全部不建立。") }}</p>
   </aside>
  </div>
 </section>
</template>

<style scoped>
#co-invoice{scroll-margin-top:170px}
.checkout .invoice-default{display:flex;flex-direction:row;align-items:center;gap:9px;margin:0;min-height:34px;cursor:pointer;font-size:14px}
.checkout .invoice-default input{width:18px;height:18px;min-height:0;margin:0;accent-color:#191e39}
.coupon-entry{display:flex;flex-wrap:wrap;gap:8px}.coupon-entry input{flex:1;min-width:140px}.coupon-chips{display:flex;flex-wrap:wrap;gap:8px;list-style:none;padding:0}.coupon-chips li{background:#eef2ff;border-radius:20px;padding:4px 12px}.coupon-chips button{border:0;background:transparent;font:inherit}
.head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px}.head h1{margin:0}
.steps{list-style:none;margin:0;padding:0;display:flex;gap:8px;flex-wrap:wrap;font-size:14px}.steps li{background:#fff;color:#4b5060;padding:7px 14px;border-radius:999px}.steps li a{color:inherit;text-decoration:none}.steps li[aria-current]{background:#1b1f3b;color:#fff;font-weight:700}
.layout{display:flex;flex-wrap:wrap;gap:24px;align-items:flex-start}
.main{flex:999 1 560px;min-width:0;display:flex;flex-direction:column;gap:16px}
.card{margin:0;background:#fff;border-radius:14px;padding:20px;display:flex;flex-direction:column;gap:10px;overflow-wrap:anywhere}
.card h2{font-size:18px;margin:0}.card-head{display:flex;justify-content:space-between;align-items:center;gap:12px}
.edit-link{font-size:14px;border:0;background:transparent;color:#1d4ed8;text-decoration:underline;cursor:pointer;font-family:inherit;padding:4px}
.lines{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:12px}
.line{display:grid;grid-template-columns:72px minmax(0,1fr) auto auto;gap:14px;align-items:center;padding-bottom:12px;border-bottom:1px solid #eef0f4}.line:last-child{border-bottom:0;padding-bottom:0}
.line.issue{background:#fff5f5;border-radius:10px;padding:8px}
.thumb{display:block;width:72px}.thumb :deep(.cover-empty small){display:none}
.line-info h3{font-size:15px;margin:0 0 4px;line-height:1.45}.shop-shell .line-info p{margin:0;font-size:13px}
.qty-text{font-size:15px;color:#4b5060;white-space:nowrap}.line-total{font-size:16px;white-space:nowrap}
.qty-step{display:inline-flex;width:max-content;align-items:stretch;border:1px solid #d6d9e2;border-radius:10px;overflow:hidden;background:#fff;height:40px}
.qty-step button{width:38px;border:0;background:#f3f4f8;color:#15161a;font:inherit;font-size:18px;line-height:1;cursor:pointer}.qty-step button:hover:not(:disabled){background:#e6e8ef}.qty-step button:disabled{color:#b5b8c4;cursor:not-allowed}
.shop-shell .qty-step input{width:48px;min-height:0;border:0;border-left:1px solid #d6d9e2;border-right:1px solid #d6d9e2;border-radius:0;padding:0;margin:0;text-align:center;font-size:15px;font-weight:700;appearance:textfield;-moz-appearance:textfield}.qty-step input::-webkit-inner-spin-button,.qty-step input::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}
.card label{font-size:14px;font-weight:700}.card select{padding:10px;border:1px solid #d5d8e0;border-radius:8px;font:inherit;max-width:100%}
.ship-to{background:#f3f4f8;border-radius:10px;padding:12px 14px;font-size:14px}.shop-shell .ship-to p{margin:0 0 4px}
.no-address{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin:0}
.option{margin:0;font-weight:700;display:flex;align-items:center;gap:8px}.tag{font-size:12px;font-weight:400;background:#eef2ff;color:#3730a3;border-radius:999px;padding:2px 10px}
.panel{flex:1 1 320px;min-width:0;background:#fff;border-radius:16px;padding:24px;display:flex;flex-direction:column;gap:10px;position:sticky;top:140px}
.panel h2{margin:0 0 4px;font-size:20px}.sum-row{display:flex;justify-content:space-between;gap:12px;font-size:14px;color:#4b5060}
.sum-row.total{border-top:1px solid #e3e5ec;padding-top:12px;margin-top:4px;color:#15161a;align-items:baseline;font-weight:700}.sum-row.total strong{font-size:24px;font-weight:900;color:#c2410c}
.mini-ship{font-size:13px;color:#4b5060;background:#f3f4f8;border-radius:8px;padding:8px 10px}
.submit{margin-top:6px;padding:16px;font-size:17px}.fine{font-size:12px;color:#4b5060;margin:0}.warn{color:#b42318}
.pending-box,.empty{background:#fff;border-radius:14px;padding:20px;display:flex;flex-direction:column;gap:12px;align-items:flex-start}
.placed{background:#fff;border-radius:14px;padding:20px;display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin-bottom:16px}.shop-shell .placed p{margin:0}
.split-note{margin:0;font-size:14px;background:#fff7ed;color:#9a3412;border-radius:10px;padding:8px 12px}
.group{border:1px solid #eef0f4;border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px}.shop-shell .group-head{margin:0;display:flex;flex-wrap:wrap;align-items:center;gap:8px}.arrival{font-size:13px;color:#4b5060}.shop-shell .group-total{margin:0;text-align:right;font-size:14px;font-weight:700}
.tag.stock{background:#eef2ff;color:#3730a3}.tag.pre{background:#fff7ed;color:#9a3412}.placed-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px;width:100%}.placed-list li{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.choices{border:0;padding:0;margin:0;display:flex;flex-direction:column;gap:8px}.choices legend{font-weight:700;margin-bottom:4px}.choice{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px;border:1px solid #e3e5ec;border-radius:10px;padding:10px 12px;cursor:pointer}.choice small{flex-basis:100%;color:#4b5060}.choice.off{opacity:.55}
.methods.choices{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.methods .choice{padding:16px;align-content:center;gap:8px}
.methods .choice.selected{border-color:#1b203c;box-shadow:inset 0 0 0 1px #1b203c;background:#fff9e6}
.methods .choice strong{font-size:16px}
.methods .choice small{padding-left:26px}
.pickup-place{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:18px;border:1px dashed #bfc6d8;border-radius:12px;background:#f7f8fc}
.pickup-place.chosen{border-style:solid}
.pickup-place .shop-button{display:inline-flex;align-items:center;justify-content:center;gap:8px}
@media(max-width:600px){.methods.choices{grid-template-columns:1fr}.pickup-place .shop-button{width:100%}}
.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.merge-warn.top{margin-bottom:16px}
.merge-warn{background:#fff7f1;border:1px solid #fed7bd;border-radius:12px;padding:12px 14px;font-size:14px;color:#7c2d12}
.link{border:0;background:transparent;color:#1d4ed8;text-decoration:underline;cursor:pointer;font:inherit;padding:0}
@media(max-width:768px){.line{grid-template-columns:64px minmax(0,1fr)}.thumb{width:64px}.qty-step,.qty-text{grid-column:2;justify-self:start}.line-total{grid-column:2}.panel{position:static}}
</style>
