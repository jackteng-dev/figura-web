<script setup lang="ts">
import { tr } from '@/i18n'
import CurrencySelector from '@/components/CurrencySelector.vue'
import ImageSearchDialog from './ImageSearchDialog.vue'
import { provideImageSession } from './imageSession'
import CatalogNav from './CatalogNav.vue'
import { semanticDisabled, imageSearchDisabled } from './aiAvailability'
import { locale } from '@/i18n'
import LanguageSwitcher from '@/components/LanguageSwitcher.vue'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useCustomerStore } from '@/stores/customer'
import { useCatalog } from './useCatalog'
import { bindFavorites, useFavorites } from './useFavorites'
import { CustomerApiError, getCustomer } from '@/api/customer'
import { getCart } from '@/api/shopping'
import { guestCount, serverCount, countOf, rememberReturn } from './guestCart'
import NotificationBell from './NotificationBell.vue'
import { refreshUnread, clearUnread } from './useNotices'
const route = useRoute(), router = useRouter(), customer = useCustomerStore(), { load } = useCatalog()
const keyword = ref(typeof route.query.q === 'string' ? route.query.q : '')
watch(() => route.query.q, q => { keyword.value = typeof q === 'string' ? q : '' })
watch(() => route.fullPath, () => { if (customer.profile) void refreshUnread() })
// 頁首購物車件數：登入看伺服器購物車，未登入看這台裝置的訪客購物車
const cartCount = computed(() => customer.profile ? (serverCount.value ?? 0) : guestCount.value)
// 從頁首點登入：登入後回到目前頁面
if (!customer.profile) {
  customer.sessionChecked = false
  customer.sessionError = false
}
bindFavorites()
const { ids: savedIds, notice: savedNotice, ready: savedReady } = useFavorites()
const loginFromHere = () => rememberReturn(route.fullPath)
watch(locale, () => { if (!route.meta.catalog) void load(true) })
const { modal: imageModal, open: openImage } = provideImageSession()
const smart = ref(route.query.smart === '1')
watch(() => route.fullPath, () => { smart.value = route.query.smart === '1' })
const scoped = computed(() => !!route.params.department || route.path === '/shop/products/in-stock')
// 暱稱與帳號名稱已停用：登入後一律顯示「我的帳號」
const memberName = computed(() => customer.profile ? tr('我的帳號') : '')
const mobilePanel = ref<'menu' | 'search' | null>(null)
const menuButton = ref<HTMLButtonElement>()
const searchButton = ref<HTMLButtonElement>()
function closePanel() {
  if (!mobilePanel.value) return
  const button = mobilePanel.value === 'menu' ? menuButton : searchButton
  mobilePanel.value = null
  button.value?.focus()
}
async function togglePanel(panel: 'menu' | 'search') {
  mobilePanel.value = mobilePanel.value === panel ? null : panel
  if (mobilePanel.value === 'search') {
    await nextTick()
    document.getElementById('shop-search-input')?.focus()
  }
}
watch(() => route.fullPath, () => { mobilePanel.value = null })
const smartOn = computed(() => smart.value && !semanticDisabled.value)
const suggestions = ref(false)
const recentTerms = ref<string[]>([])
watch([() => customer.profile?.id, locale], () => { recentTerms.value = []; suggestions.value = false })
watch(() => route.fullPath, () => { suggestions.value = false })
function leaveSearch(e:FocusEvent) {
  if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) suggestions.value=false
}
function suggest(term:string, ai=false) {
  keyword.value=term
  smart.value=ai
  search()
}
const searchField = ref<HTMLInputElement>()
function toggleSmart() {
  suggestions.value=false
  smart.value = !smart.value
  searchField.value?.focus()
}
function search() {
  const q = keyword.value.trim()
  if (smartOn.value && !q) { searchField.value?.focus(); return }
  suggestions.value=false
  if (q) recentTerms.value=[q,...recentTerms.value.filter(v=>v!==q)].slice(0,5)
  closePanel()
  const useSmart = q && smartOn.value
  if (scoped.value && !useSmart) {
    router.push({ path: route.path, query: { ...route.query, q: q || undefined, smart: undefined, page: undefined, sort: undefined } })
  } else {
    router.push({ path: '/shop/products', query: q ? { q, smart: useSmart ? '1' : undefined } : {} })
  }
}
// 靜默讀取登入狀態，只用於頁首顯示會員名稱；未登入時忽略錯誤。
onMounted(() => {
  const loadCount = () => getCart().then(c => { serverCount.value = countOf(c) }).catch(() => {})
  // The callback owns profile restoration; a parallel pre-login read could overwrite its new session.
  watch(() => /^\/shop\/oidc\/[^/]+\/callback$/.test(route.path), (callback, _, cleanup) => {
    if (callback || customer.profile) return
    let stale = false
    cleanup(() => { stale = true })
    getCustomer().then(p => {
      if (!stale && !customer.profile) customer.profile = p
    }).catch(e => {
      if (stale || customer.profile) return
      if (e instanceof CustomerApiError && e.status === 401) customer.clear()
      else customer.sessionError = true
    })
  }, { immediate: true })
  // 登入（或靜默讀到登入狀態）後讀一次伺服器購物車件數；登出時歸零
  watch(() => customer.profile?.id, id => { if (id) { loadCount(); refreshUnread() } else { serverCount.value = null; clearUnread() } }, { immediate: true })
})
</script>

<template>
  <div class="shop-shell">
    <a class="skip-link" href="#shop-main">{{ tr("跳到主要內容") }}</a>
    <div class="shop-notice">{{ tr("現貨下單保留庫存 30 分鐘・預購截單前保留配額") }}<span class="hide-sm">{{ tr("・本站付款與配送為模擬演練，不會實際收款") }}</span></div>

    <header class="shop-header" :class="{ 'show-search': mobilePanel === 'search', 'show-menu': mobilePanel === 'menu' }" @keydown.esc="closePanel">
      <div class="shop-header-row">
        <router-link class="shop-logo" to="/shop" :aria-label='tr("Figura 首頁")'>
          <span class="shop-logo-mark" aria-hidden="true">F</span>
          <span class="shop-logo-text">Figura<span>.</span></span>
        </router-link>
        <button ref="searchButton" type="button" class="mobile-control find" :aria-label="tr('搜尋商品')" :aria-expanded="mobilePanel === 'search'" aria-controls="store-search" @click="togglePanel('search')">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
        </button>
        <button ref="menuButton" type="button" class="mobile-control" :aria-label="tr('會員與設定')" :aria-expanded="mobilePanel === 'menu'" aria-controls="store-options store-member" @click="togglePanel('menu')">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18M3 12h18M3 19h18"/></svg>
        </button>
        <form id="store-search" @focusout="leaveSearch" @keydown.esc="suggestions=false" class="shop-search" :class="{ intelligent: smartOn }" role="search" @submit.prevent="search">
          <label for="shop-search-input" class="visually-hidden">{{ tr("搜尋商品") }}</label>
          <div class="search-row fg-focus-group">
            <input id="shop-search-input" @focus="suggestions=!keyword" @click="suggestions=!keyword" @input="suggestions=!($event.target as HTMLInputElement).value" :aria-expanded="suggestions" aria-controls="search-ideas" ref="searchField" :aria-describedby="smartOn ? 'smart-tip' : undefined" v-model="keyword" type="search" maxlength="200" :placeholder="smartOn ? tr('描述你想找的公仔') : scoped ? tr('搜尋此分類') : tr('輸入角色、作品、品牌')" autocomplete="off">
            <button v-if="!semanticDisabled" type="button" class="search-tool" :aria-label="tr('智慧搜尋')" :title="tr('智慧搜尋')" :aria-pressed="smart" @click="toggleSmart">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4 12.6 11 19 13.5 12.6 16 10 23 7.5 16 1 13.5 7.5 11Z M19 1v7m-3.5-3.5h7"/></svg>
            </button>
            <button v-if="!imageSearchDisabled" type="button" class="search-tool image-tool" aria-haspopup="dialog" @click="suggestions=false;openImage()" :aria-label="tr('以圖搜圖')" :title="tr('以圖搜圖')">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h4l2-3h6l2 3h4a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="4"/></svg>
            </button>
            <button type="submit">{{ tr("搜尋") }}</button>
          </div>
          <span v-if="smartOn" id="smart-tip" :class="{ submitted: route.query.smart === '1' }" role="status">
            <b>{{ tr('智慧搜尋') }}</b>{{ tr('搜尋全站商品，例如「提著燈籠的黑貓」') }}
          </span>
          <div v-show="suggestions" id="search-ideas" @mousedown.prevent @keydown.esc.stop="searchField?.focus();suggestions=false">
            <div v-if="recentTerms.length" class="idea-row">
              <strong>{{ tr('最近搜尋') }}</strong>
              <button type="button" class="erase" @click="recentTerms=[]">{{ tr('清除紀錄') }}</button>
              <button v-for="term in recentTerms" :key="term" type="button" @click="suggest(term)">{{ term }}</button>
            </div>
            <div v-if="!scoped" class="idea-row">
              <strong>{{ tr('探索商品') }}</strong>
              <router-link to="/shop/products?models=1">{{ tr('3D 互動') }}</router-link>
              <router-link to="/shop/products/in-stock">{{ tr('現貨商品') }}</router-link>
              <router-link to="/shop/preorders?tab=ending">{{ tr('即將截止') }}</router-link>
            </div>
            <div v-if="!semanticDisabled" class="idea-row">
              <strong>✧ {{ tr('智慧搜尋') }}</strong>
              <button v-for="term in [tr('提著燈籠的黑貓'),tr('戴著羅盤的海豹')]" :key="term" type="button" @click="suggest(term,true)">{{ term }}</button>
            </div>
            <button v-if="!imageSearchDisabled" class="idea-image" type="button" @click="suggestions=false;openImage()"><i class="bi bi-camera" aria-hidden="true"></i> {{ tr('以圖搜圖') }}</button>
          </div>
        </form>
        <div id="store-options"><LanguageSwitcher /><CurrencySelector /></div>
        <nav id="store-member" class="shop-member" :aria-label='tr("會員")'>
          <router-link v-if="memberName" to="/shop/account" class="member-link">{{ memberName }}</router-link>
          <router-link v-else to="/shop/login" class="member-link" @click="loginFromHere">{{ tr("登入 / 註冊") }}</router-link>
          <router-link v-if="customer.profile" to="/shop/coupons" class="member-link hide-sm">{{ tr("優惠券") }}</router-link>
          <router-link to="/shop/my-orders" class="member-link hide-sm">{{ tr("我的訂單") }}</router-link>
        </nav>
        <router-link to="/shop/favorites" class="saved-link" :aria-label="tr('我的收藏，共 {count} 件', { count: savedIds.size })" :title="tr('我的收藏')">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 7.8 3.6 4.5 7 4.5c2 0 3.6 1.1 5 2.9 1.4-1.8 3-2.9 5-2.9 3.4 0 5.6 3.3 4.3 6.8-1.8 4.6-9.3 9.2-9.3 9.2z"/></svg>
          <span v-if="savedReady && savedIds.size">{{ savedIds.size > 99 ? '99+' : savedIds.size }}</span>
        </router-link>
        <NotificationBell v-if="customer.profile" :key="customer.profile.id" @open="mobilePanel = null" />
        <router-link to="/shop/cart" class="cart-link">{{ tr("購物車") }}<span v-if="cartCount" class="cart-count"><span class="visually-hidden">{{ tr('，') }}</span>{{ cartCount > 99 ? '99+' : cartCount }}<span class="visually-hidden"> {{ tr("件") }}</span></span></router-link>
      </div>
      <CatalogNav />
    </header>

    <div class="saved-notice" role="status" aria-live="polite">
      <router-link v-if="savedNotice" to="/shop/favorites">{{ savedNotice }} · {{ tr('查看收藏') }} →</router-link>
    </div>
    <ImageSearchDialog v-if="imageModal" />
    <main id="shop-main" class="shop-main" :class="{
      'wide-area': route.meta.wideStorefront,
      'account-area': ['/shop/account', '/shop/member', '/shop/favorites', '/shop/coupons'].includes(route.path.replace(/\/$/, ''))
    }" @click="mobilePanel = null"><router-view /></main>

    <section class="shop-trust" :aria-label='tr("購物保障")'>
      <div><span class="ico blue" aria-hidden="true">{{ tr("展示") }}</span><span><b>{{ tr("AI 虛構商品") }}</b><br>{{ tr("圖片與價格僅供購物體驗") }}</span></div>
      <div><span class="ico orange" aria-hidden="true">{{ tr("預") }}</span><span><b>{{ tr("配額保留") }}</b><br>{{ tr("預購配額最多保留 30 分鐘") }}</span></div>
      <div><span class="ico blue" aria-hidden="true">{{ tr("貨") }}</span><span><b>{{ tr("進度可查") }}</b><br>{{ tr("模擬到貨、分配與出貨") }}</span></div>
      <div><span class="ico orange" aria-hidden="true">{{ tr("退") }}</span><span><b>{{ tr("退貨與退款") }}</b><br>{{ tr("可用操作以訂單頁為準") }}</span></div>
    </section>

    <footer class="shop-footer">
      <div class="shop-footer-grid">
        <div><div class="foot-logo">Figura<span>.</span></div>{{ tr("公仔與收藏品專門店") }}</div>
        <div><div class="foot-title">{{ tr("購物") }}</div><router-link to="/shop/products">{{ tr("所有商品") }}</router-link><br><router-link to="/shop/preorders">{{ tr("預購情報") }}</router-link><br><router-link to="/shop/cart">{{ tr("購物車") }}</router-link></div>
        <div><div class="foot-title">{{ tr("會員") }}</div><router-link to="/shop/member">{{ tr("會員等級與點數") }}</router-link><br><router-link to="/shop/my-orders">{{ tr("我的訂單（現貨＋預購）") }}</router-link><br><router-link to="/shop/addresses">{{ tr("收件地址") }}</router-link><br><router-link to="/shop/favorites">{{ tr("我的收藏") }}</router-link><br><router-link to="/shop/notifications">{{ tr("通知與設定") }}</router-link><br><router-link to="/shop/coupons">{{ tr("我的優惠券／領券中心") }}</router-link></div>
        <div><div class="foot-title">{{ tr("指南") }}</div><router-link to="/shop/guides/shopping">{{ tr("購物流程與常見問題") }}</router-link><br><router-link to="/shop/guides/preorder">{{ tr("預購怎麼運作") }}</router-link><br><router-link to="/shop/guides/materials">{{ tr("公仔常見材質") }}</router-link><br><router-link to="/shop/guides/scale">{{ tr("比例與尺寸") }}</router-link><br><router-link to="/shop/guides/ai-concept">{{ tr("AI 概念展示商品") }}</router-link></div>
        <div><div class="foot-title">{{ tr("其他") }}</div><router-link to="/shop/account">{{ tr("我的帳號") }}</router-link><br><router-link to="/shop/support">{{ tr("客服中心") }}</router-link><br><router-link to="/shop/pages">{{ tr("政策與說明") }}</router-link></div>
      </div>
      <p class="foot-note">{{ tr("付款、配送、退貨與退款皆為模擬演練，不會實際收款或轉帳。") }}</p>
    </footer>

    <nav class="shop-tabbar" :aria-label='tr("快速導覽")'>
      <router-link to="/shop" :class="{ on: route.path === '/shop' }"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" /></svg>{{ tr("首頁") }}</router-link>
      <router-link to="/shop/products" :class="{ on: route.meta.catalog || route.path.startsWith('/shop/products/') }"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="7" height="7" /><rect x="13" y="4" width="7" height="7" /><rect x="4" y="13" width="7" height="7" /><rect x="13" y="13" width="7" height="7" /></svg>{{ tr("商品") }}</router-link>
      <router-link to="/shop/my-orders" :class="{ on: ['/shop/my-orders','/shop/orders','/shop/preorder-orders'].some(p => route.path.startsWith(p)) }"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></svg>{{ tr("我的訂單") }}</router-link>
      <router-link to="/shop/account" :class="{ on: route.path.startsWith('/shop/account') }"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>{{ tr("會員") }}</router-link>
    </nav>
  </div>
</template>

<style>
/* ===== Figura 商店主題（B 熱血玩具屋）。全部以 .shop-shell 為範圍，避免影響員工後台。 ===== */
html:has(.shop-shell) { scrollbar-gutter: stable; }
.shop-shell {
  --shop-frame: 1648px;
  --shop-gutter: 24px;
  --shop-inset: max(var(--shop-gutter), (100% - var(--shop-frame)) / 2 + var(--shop-gutter));
  --ink: #15161a; --muted: #4b5060; --subtle: #6b7080; --line: #e3e5ec; --bg: #f3f4f8; --card: #fff;
  --navy: #1b1f3b; --yellow: #ffd23f; --orange: #c2410c; --orange-soft: #fff1e8; --orange-ink: #9a3412;
  --blue: #1d4ed8; --blue-soft: #e8eefc; --blue-ink: #1e3a8a; --danger: #8a1c1c; --danger-soft: #fdecec;
  min-height: 100vh; background: var(--bg); color: var(--ink);
  font-family: 'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', system-ui, sans-serif;
  font-size: 15px; line-height: 1.6;
}
.shop-shell a { color: var(--blue); text-decoration: none; }
.shop-shell a:hover { color: var(--blue-ink); }
.shop-shell .visually-hidden { position: absolute !important; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.shop-shell .skip-link { position: absolute; left: -9999px; top: 8px; z-index: 50; background: var(--navy); color: #fff; padding: 10px 16px; border-radius: 8px; }
.shop-shell .skip-link:focus { left: 8px; }
.shop-shell :focus-visible { outline: 3px solid var(--blue); outline-offset: 2px; }

.shop-notice { background: var(--yellow); color: var(--ink); font-size: 13px; font-weight: 700; text-align: center; padding: 8px 16px; }

.shop-header { background: #fff; border-bottom: 1px solid var(--line); position: sticky; top: 0; z-index: 20; }
.shop-header-row { position: relative; max-width: var(--shop-frame); margin: 0 auto; padding: 14px var(--shop-gutter); display: flex; flex-wrap: wrap; align-items: center; gap: 12px 20px; }
.shop-shell .shop-logo { display: flex; align-items: center; gap: 10px; color: var(--ink); }
.shop-logo-mark { width: 40px; height: 40px; background: var(--navy); color: var(--yellow); border-radius: 10px; display: flex; align-items: center; justify-content: center; font-weight: 900; font-size: 20px; }
.shop-logo-text { font-weight: 900; font-size: 24px; letter-spacing: .5px; }
.shop-logo-text span { color: var(--orange); }
.shop-search.intelligent button[type=submit] { background:var(--blue); }
#smart-tip { display:flex; align-items:baseline; gap:8px; font-size:13px; line-height:1.5; color:var(--muted); padding-top:6px; }
#smart-tip.submitted { display:none; }
#smart-tip b { color:var(--blue); flex:none; }
.shop-search { flex: 1 1 320px; min-width: 0; }
.search-row { display: flex; border-radius: 10px; }
.shop-shell .shop-header .shop-search input[type=search] { flex: 1; min-width: 0; width: auto; border: 1px solid #d4d7e2; border-right: 0; border-radius: 10px 0 0 10px; margin: 0; }
.shop-shell .shop-search .search-tool { display:grid; place-items:center; flex:none; width:40px; padding:0; border:0; background:white; color:var(--navy); cursor:pointer; border-block:1px solid #d4d7e2; }
.shop-search .search-tool svg { width:20px; height:20px; fill:none; stroke:currentColor; stroke-width:1.8; stroke-linejoin:round; stroke-linecap:round; }
.shop-shell .shop-search .search-tool:is(:hover,[aria-pressed=true]) { background:var(--blue-soft); color:var(--blue); }
.shop-shell .shop-search .search-tool[aria-pressed=true] svg { fill:currentColor; }
.shop-search button[type=submit] { background: var(--navy); color: #fff; border: 0; border-radius: 0 10px 10px 0; padding: 0 22px; font: inherit; font-weight: 700; cursor: pointer; }
.shop-member { display: flex; gap: 4px; align-items: center; flex-wrap: wrap; }
.shop-shell .member-link { color: var(--ink); font-size: 14px; padding: 10px 10px; border-radius: 8px; }
.shop-shell .member-link:hover { background: var(--bg); color: var(--ink); }
.shop-shell .cart-link { background: var(--orange); color: #fff; font-size: 14px; font-weight: 700; padding: 10px 18px; border-radius: 10px; }
.shop-shell .cart-link:hover { background: #9a3412; color: #fff; }
.shop-shell .cart-link { display: inline-flex; align-items: center; gap: 6px; }
.cart-count { background: #fff; color: #9a3412; font-size: 12px; font-weight: 900; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 999px; display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; }

.shop-cats { background: var(--navy); }
.shop-cats-row { max-width: var(--shop-frame); margin: 0 auto; padding: 0 calc(var(--shop-gutter) - 14px); display: flex; gap: 2px; overflow-x: auto; scrollbar-width: none; }
.shop-cats-row::-webkit-scrollbar { display: none; }
.shop-shell .shop-cats a { color: #fff; font-size: 15px; padding: 13px 14px; white-space: nowrap; }
.shop-shell .shop-cats a:hover { color: var(--yellow); }
.shop-shell .shop-cats a.on { color: var(--yellow); font-weight: 700; box-shadow: inset 0 -3px 0 var(--yellow); }

.shop-main { max-width: 1320px; margin: 0 auto; padding: 24px var(--shop-gutter) 56px; min-height: 50vh; }

.shop-trust { background: #fff; border-top: 1px solid var(--line); padding: 28px var(--shop-inset); display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; max-width: none; }
.shop-trust > div { display: flex; gap: 12px; align-items: center; font-size: 14px; color: var(--muted); min-width: 0; overflow-wrap: anywhere; }
.shop-trust b { color: var(--ink); }
.shop-trust .ico { width: 44px; height: 44px; flex: none; border-radius: 12px; display: flex; align-items: center; justify-content: center; font-weight: 900; }
.shop-trust .ico.blue { background: var(--blue-soft); color: var(--blue); }
.shop-trust .ico.orange { background: var(--orange-soft); color: var(--orange-ink); }

.shop-footer { background: var(--navy); color: #c9cce0; padding: 36px var(--shop-inset) 28px; }
.shop-footer-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 24px; font-size: 14px; line-height: 2; }
.shop-shell .shop-footer a { color: #c9cce0; }
.shop-shell .shop-footer a:hover { color: #fff; }
.foot-logo { color: #fff; font-weight: 900; font-size: 20px; }
.foot-logo span, .foot-title { color: var(--yellow); }
.foot-title { font-weight: 700; }
.shop-shell .foot-note { margin: 24px 0 0; font-size: 12px; color: #9aa0c4; }

.shop-tabbar { display: none; }

/* ===== 共用元件：其他商店頁面沿用這些 class ===== */
.shop-shell h1 { color: var(--ink); font-family: inherit; font-size: 28px; font-weight: 900; line-height: 1.35; margin: 0 0 14px; }
.shop-shell h2 { color: var(--ink); font-family: inherit; font-weight: 900; }
.shop-shell p { color: var(--muted); line-height: 1.75; }
.shop-shell label { display: block; font-size: 14px; font-weight: 500; margin: 16px 0 6px; color: var(--ink); }
.shop-shell input:not([type=checkbox]):not([type=radio]), .shop-shell select, .shop-shell textarea {
  width: 100%; border: 1px solid #d5d8e1; border-radius: 10px; padding: 11px 12px; background: #fff; color: var(--ink); font: inherit; min-height: 44px;
}
.shop-shell input:focus, .shop-shell select:focus, .shop-shell textarea:focus { border-color: var(--navy); outline: 2px solid rgba(27, 31, 59, .15); }
.shop-shell .shop-check { display: flex; align-items: center; gap: 8px; }
.shop-shell input[type=checkbox], .shop-shell input[type=radio] { accent-color: var(--navy); width: 18px; height: 18px; }
.shop-button { border: 0; border-radius: 10px; background: var(--navy); color: #fff; padding: 12px 20px; cursor: pointer; font: inherit; font-weight: 700; min-height: 44px; line-height: 1.3; }
.shop-button:hover { background: #2a2f57; }
.shop-button:disabled { opacity: .55; cursor: not-allowed; }
.shop-shell a.shop-button { color: #fff; display: inline-flex; align-items: center; justify-content: center; }
.shop-shell .shop-button.primary, .shop-shell a.shop-button.primary { background: var(--orange); }
.shop-shell .shop-button.primary:hover { background: #9a3412; }
.shop-shell .shop-button.ghost { background: #fff; color: var(--navy); border: 2px solid var(--navy); }
.shop-shell .shop-error { color: var(--danger); background: var(--danger-soft); padding: 10px 14px; border-radius: 10px; }
.shop-shell .shop-success { color: var(--blue-ink); background: var(--blue-soft); padding: 10px 14px; border-radius: 10px; }
.shop-panel { max-width: 460px; margin: 16px auto; background: #fff; padding: 32px; border-radius: 16px; box-shadow: 0 1px 0 var(--line); }
.shop-card { background: #fff; border-radius: 14px; padding: 20px; }
.shop-crumbs { font-size: 13px; color: var(--muted); margin-bottom: 14px; }
.shop-shell .shop-crumbs a { color: var(--muted); }
.shop-section-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 16px; }
.shop-shell .shop-section-head h2 { margin: 0; font-size: 22px; }
.shop-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 16px; }
.shop-empty { background: #fff; border-radius: 14px; padding: 40px 20px; text-align: center; color: var(--muted); }

.mobile-control { display:none; }
#store-options { display:contents; }
.shop-main.wide-area { max-width: var(--shop-frame); }
.shop-main.account-area { max-width: 1024px; }
.account-area > .shop-panel { max-width: none; }
@media (min-width: 1280px) and (max-width: 1439px) {
  .shop-header-row { column-gap: 12px; }
  .shop-shell .member-link { padding-inline: 6px; }
}
@media (max-width: 1279px) {
  .shop-header.show-menu { max-height:calc(100dvh - 75px); overflow-y:auto; }
  .mobile-control {
    display:inline-flex; align-items:center; justify-content:center; position:relative;
    width:44px; height:44px; padding:0; border:0; background:white; color:var(--navy); border-radius:10px;
  }
  .mobile-control[aria-expanded=true] { background:var(--blue-soft); }
  .mobile-control svg { width:22px; height:22px; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; }
  .shop-header:not(.show-menu) .shop-member,
  .shop-header:not(.show-menu) #store-options { display:none; }
  .show-menu #store-options, .show-menu .shop-member { display:flex; order:3; flex:1 1 100%; gap:8px; flex-wrap:wrap; }
  .show-menu .shop-member .member-link { display:flex; align-items:center; min-height:44px; padding-inline:12px; background:var(--bg); }
}
@media (min-width: 769px) and (max-width: 1279px) {
  .mobile-control.find { display:none; }
  .shop-header-row { column-gap: 12px; }
  .shop-search { flex-basis: 260px; }
}
@media (max-width: 768px) {
  .shop-shell { --shop-gutter: 16px; }
  .mobile-control.find { margin-left:auto; }
  .shop-header:not(.show-search) .shop-search { display:none; }
  .shop-cats-row { padding-inline:8px; }
  .shop-cats-row a { flex-shrink:0; }
  .shop-header .cart-link { min-height:42px; }
  .shop-main { scroll-margin-top:120px; }
  .shop-notice { font-size: 12px; padding: 6px 12px; }
  .shop-header-row { padding: 8px 12px; gap: 5px; }
  .shop-logo-mark { width: 34px; height: 34px; font-size: 17px; }
  .shop-logo-text { font-size: 20px; }
  .shop-search button[type=submit] { padding-inline:12px; }
  .shop-search { order: 3; flex-basis: 100%; }
  .shop-member { margin-left: auto; }
  .shop-shell .hide-sm { display: none; }
  .shop-shell .member-link { padding: 8px; }
  .shop-shell .cart-link { padding: 8px 14px; }
  .shop-main { padding: 16px var(--shop-gutter) 40px; }
  .shop-shell h1 { font-size: 24px; }
  .shop-panel { padding: 24px 18px; }
  .shop-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .shop-footer { padding-bottom: calc(96px + env(safe-area-inset-bottom)); }
  .shop-shell:has(.purchase-dock) .shop-tabbar { display:none }
  .shop-shell:has(.purchase-dock) .shop-main :focus { scroll-margin-bottom:110px }
  .shop-tabbar { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); position: fixed; left: 0; right: 0; bottom: 0; z-index: 30; background: #fff; border-top: 1px solid var(--line); padding: 4px 0 calc(6px + env(safe-area-inset-bottom)); }
  .shop-shell .shop-tabbar a { display: flex; flex-direction: column; align-items: center; gap: 2px; color: var(--muted); font-size: 11px; padding: 6px 0; min-height: 44px; }
  .shop-shell .shop-tabbar a.on { color: var(--navy); font-weight: 700; }
  .shop-tabbar svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 2; }
}
@media (max-width: 390px) {
  .shop-header-row:has(.bell) .shop-logo { gap: 5px; }
  .shop-header-row:has(.bell) .shop-logo-text { font-size: 18px; }
  .shop-header-row:has(.cart-count):has(.bell) .shop-logo-text { display: none; }
  .shop-header-row:has(.bell) .cart-link { padding-inline: 10px; }
}
@media (max-width: 359px) {
  .shop-header-row:has(.bell) .shop-logo-text { display: none; }
}

.shop-shell .saved-link { display:grid; place-items:center; width:44px; height:44px; position:relative; color:var(--navy); border-radius:50%; }
.saved-link svg { width:22px; height:22px; fill:none; stroke:currentColor; stroke-width:1.8; }
.shop-shell .saved-link:is(:hover,.router-link-active) { background:var(--bg); color:#bd123c; }
.saved-link span { position:absolute; top:-2px; right:-3px; background:#bd123c; color:white; font-size:11px; line-height:19px; min-width:19px; border-radius:12px; text-align:center; font-weight:700; padding:0 5px; }
.saved-notice { position:fixed; z-index:45; bottom:calc(94px + env(safe-area-inset-bottom)); left:50%; transform:translateX(-50%); width:max-content; max-width:92vw; }
.shop-shell .saved-notice a { display:block; background:var(--navy); color:white; font-size:14px; border-radius:24px; box-shadow:0 5px 20px #14184535; padding:12px 20px; }
@media(max-width:460px) {
  .shop-header-row { gap:2px; padding-inline:8px; }
  .saved-link span { top:-3px; right:1px; }
  .shop-header-row:has(.bell) .shop-logo-text, .shop-header-row:has(.cart-count) .shop-logo-text { display:none; }
  .shop-header-row .cart-link { padding-inline:9px; }
}
@media(max-width:385px) {
  .shop-logo-text { display:none; }
  .shop-header-row:has(.bell) :is(.saved-link,.mobile-control,.bell-trigger) { width:37px; }
}
#store-search { position:relative; z-index:5 }
.shop-header.show-search { overflow:visible }
#search-ideas { position:absolute; inset:calc(100% + 8px) 0 auto; border-radius:16px; border:1px solid var(--line); background:white; padding:16px; box-shadow:0 14px 38px #10193521; max-height:min(52dvh,430px); overflow:auto; display:grid; gap:14px }
.idea-row { display:flex; align-items:center; gap:8px; flex-wrap:wrap }
.idea-row strong { flex:1 0 100%; color:var(--navy); font-size:14px }
#search-ideas :is(button,a) { display:inline-flex; align-items:center; gap:8px; font:inherit; font-size:14px; line-height:1.4; padding:9px 12px; border-radius:10px; color:var(--navy); border:0; background:#f1f4f9; text-align:start; overflow-wrap:anywhere; cursor:pointer }
#search-ideas :is(button,a):hover { background:#fff2cd }
#search-ideas .idea-image { justify-content:center; color:white; background:var(--navy) }
#search-ideas .erase { background:transparent; color:var(--muted); padding:6px }
@media(max-width:768px) {
  #search-ideas { max-height: min(52dvh, calc(100dvh - 260px)); min-height:115px; padding:12px; gap:10px }
}
</style>
