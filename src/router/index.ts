import { locale, setLocale, storedLocale } from '@/i18n'
import { installPageLoad } from '@/utils/pageLoad'
import { isMaintenanceError } from '@/utils/maintenance'
import { resolveLocale, navigationLang, isShopPath } from '@/utils/i18n'
import { createRouter, createWebHistory } from 'vue-router'
import { useUserInfoStore } from '@/stores/userInfo'
import type { Permission } from '@/types/user'
import NotFound from '@/views/NotFound.vue'
import { getCustomer } from '@/api/customer'
import { rememberReturn } from '@/views/shop/guestCart'
import { useCustomerStore } from '@/stores/customer'
import { loyaltyAdminPath } from '@/utils/loyalty'
import { BUSINESS_REPORT_CODES, businessReportsAnchor, businessReportsPath } from '@/utils/imports'
import { aiAdminPath } from '@/utils/ai'

// P12: admin-only views are lazy so shop visitors do not download them (or Element Plus) up front.
const LayoutVue = () => import('@/components/layout/BaseLayout.vue')
const MainVue = () => import('@/components/layout/Main.vue')
const LoginVue = () => import('@/views/Login.vue')
const UserResetPasswordVue = () => import('@/views/user/UserResetPassword.vue')
const UserInfoVue = () => import('@/views/user/UserInfo.vue')
const UserAccountVue = () => import('@/views/account/UserAccount.vue')
const RoleListVue = () => import('@/views/role/RoleList.vue')
const PermissionListVue = () => import('@/views/role/PermissionList.vue')
const router = createRouter({ history: createWebHistory(),
  scrollBehavior(to, from, saved) {
    // Wait for the rows to mount before restoring a deep position from a product.
    if (saved && saved.top && to.meta.catalog && !document.querySelector('[data-catalog-ready]')) {
      return new Promise<typeof saved>(resolve => {
        const done = () => { observer.disconnect(); clearTimeout(timer); resolve(saved) }
        const observer = new MutationObserver(() => { if (document.querySelector('[data-catalog-ready]')) done() })
        const timer = setTimeout(done, 4000)
        observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-catalog-ready'] })
      })
    }
    if (saved) return saved
    if (to.meta.catalog && (to.query.page !== from.query.page || to.query.q !== from.query.q)) return { top: 0 }
    if (to.hash) {
      const el = document.getElementById(to.hash.slice(1))
      if (el) return { el, top: document.querySelector('.shop-header, .fg-topbar')?.clientHeight ?? 0 }
    }
    return to.path !== from.path ? { left: 0, top: 0 } : false
  },
  routes: [
  { path: '/shop', component: () => import('@/views/shop/ShopLayout.vue'), meta: { audience: 'customer' }, children: [
    { path: '', component: () => import('@/views/shop/ShopHome.vue'), meta: { public: true, wideStorefront: true } },
    { path: 'preorders', component: () => import('@/views/shop/Preorders.vue'), meta: { public: true, wideStorefront: true } },
    // 直接預購改走統一結帳（同一套運費、優惠、點數規則）；舊網址導向結帳頁
    { path: 'preorders/:id/checkout', redirect: to => ({ path: '/shop/checkout', query: { batch: String(to.params.id), qty: '1' } }) },
    { path: 'preorder-orders', component: () => import('@/views/shop/CustomerPreorders.vue') },
    { path: 'preorders/:id', component: () => import('@/views/shop/Preorders.vue'), meta: { public: true, wideStorefront: true } },
    ...['products', 'products/in-stock', 'category/:department(pvc|action-figures|gk|prize)'].map(path => ({
      path, component: () => import('@/views/shop/ProductList.vue'), meta: { public: true, wideStorefront: true, catalog: true }
    })),
    { path: 'image-search', component: () => import('@/views/shop/ImageSearch.vue'), meta: { public: true, wideStorefront: true } },
    { path: 'products/:id', component: () => import('@/views/shop/ProductDetail.vue'), meta: { public: true, wideStorefront: true } },
    { path: 'login', component: () => import('@/views/shop/CustomerLogin.vue'), meta: { public: true } },
    { path: 'oidc/:provider/callback', name: 'oidc-callback', component: () => import('@/views/shop/OidcCallback.vue'), meta: { public: true, oidcCallback: true } },
    { path: 'register', component: () => import('@/views/shop/CustomerRegister.vue'), meta: { public: true } },
    { path: 'forgot-password', component: () => import('@/views/shop/CustomerForgotPassword.vue'), meta: { public: true } },
    { path: 'reset-password', component: () => import('@/views/shop/CustomerResetPassword.vue'), meta: { public: true } },
    { path: 'verify-email', component: () => import('@/views/shop/CustomerVerifyEmail.vue'), meta: { public: true } },
    { path: 'account', component: () => import('@/views/shop/CustomerAccount.vue') },
    { path: 'account/security', component: () => import('@/views/shop/AccountSecurity.vue'), meta: { personalAccount: true } },
    { path: 'account/privacy', component: () => import('@/views/shop/AccountPrivacy.vue'), meta: { personalAccount: true } },
    { path: 'coupons', component: () => import('@/views/shop/CustomerCoupons.vue') },
    { path: 'member', component: () => import('@/views/shop/CustomerMember.vue') },
    { path: 'invoice-settings', component: () => import('@/views/shop/InvoiceSettings.vue') },
    { path: 'invoices', component: () => import('@/views/shop/CustomerInvoices.vue') },
    { path: 'promotions', component: () => import('@/views/shop/ShopPromotions.vue'), meta: { public: true, wideStorefront: true } },
    { path: 'calendar', component: () => import('@/views/shop/ReleaseCalendar.vue'), meta: { public: true, wideStorefront: true } },
    { path: 'reviews', component: () => import('@/views/shop/CustomerReviews.vue') },
    { path: 'my-orders', component: () => import('@/views/shop/OrderCenter.vue') },
    { path: 'orders', component: () => import('@/views/shop/CustomerOrders.vue') },
    { path: 'checkout', component: () => import('@/views/shop/CustomerCheckout.vue') },
    // 舊的直接購買網址：轉到結帳頁（帶同樣的 product／sku／qty）
    { path: 'buy-now', redirect: to => ({ path: '/shop/checkout', query: to.query }) },
    { path: 'cart', component: () => import('@/views/shop/CustomerCart.vue'), meta: { public: true } },
    { path: 'addresses', component: () => import('@/views/shop/CustomerAddresses.vue') },
    { path: 'guides', component: () => import('@/views/shop/ShopGuides.vue'), meta: { public: true } },
    { path: 'guides/:slug', component: () => import('@/views/shop/ShopGuides.vue'), meta: { public: true } },
    { path: 'pages', component: () => import('@/views/shop/ShopPolicies.vue'), meta: { public: true } },
    { path: 'pages/:slug', component: () => import('@/views/shop/ShopPolicies.vue'), meta: { public: true } },
    { path: 'support', component: () => import('@/views/shop/CustomerSupport.vue') },
    { path: 'shipments', component: () => import('@/views/shop/CustomerShipments.vue') },
    { path: 'favorites', component: () => import('@/views/shop/SavedProducts.vue'), meta: { public: true } },
    { path: 'notifications/settings', component: () => import('@/views/shop/NotificationSettings.vue') },
    { path: 'notifications', component: () => import('@/views/shop/CustomerNotifications.vue') },
    { path: ':pathMatch(.*)*', component: NotFound, meta: { public: true } }
  ] },
  { path: '/admin/login', name: 'login', component: LoginVue, meta: { title: '員工登入' } },
  { path: '/app/oidc/:provider/callback', component: () => import('@/views/shop/AppLinkFallback.vue'), meta: { public: true, audience: 'customer' } },
  { path: '/not-found', component: NotFound },
  { path: '/', component: LayoutVue, name: 'Layout', redirect: '/home', children: [
    { path: '/home', component: MainVue, meta: { title: '工作首頁' } },
    { path: '/admin/user/resetPassword', component: UserResetPasswordVue },
    { path: '/admin/user/info', component: UserInfoVue },
    { path: '/admin/security', component: () => import('@/views/user/StaffSecurity.vue'), meta: { title: '帳號安全' } }
  ] },
  { path: '/:pathMatch(.*)*', component: NotFound }
] })
const components = new Map<string, any>([['promotions.list', () => import('@/views/ops/PromotionsAdmin.vue')], ['preorders.arrivals.read', () => import('@/views/preorders/PreorderArrivalsAdmin.vue')], ['preorder-orders.read', () => import('@/views/preorders/PreorderOrdersAdmin.vue')], ['preorders.read', () => import('@/views/preorders/PreorderAdmin.vue')], ['notifications.read', () => import('@/views/notifications/NotificationAdmin.vue')], ['masters.read', () => import('@/views/catalog/MastersAdmin.vue')], ['access.staff.read', UserAccountVue], ['access.roles.read', RoleListVue], ['access.permissions.read', PermissionListVue], ['access.audit.read', () => import('@/views/role/AccessAudit.vue')], ['catalog.read.list', () => import('@/views/catalog/ProductAdmin.vue')], ['orders.read.list', () => import('@/views/orders/StaffOrders.vue')], ['shipments.read', () => import('@/views/orders/ShipmentsAdmin.vue')], ['shipping.methods.read', () => import('@/views/orders/ShippingMethodsAdmin.vue')], ['warehouse.read', () => import('@/views/orders/WarehouseAdmin.vue')], ['shipping.adjustments.read', () => import('@/views/orders/AdjustmentsAdmin.vue')], ['pages.read', () => import('@/views/support/SitePagesAdmin.vue')], ['support.read', () => import('@/views/support/SupportAdmin.vue')], ['reports.sales', () => import('@/views/ops/ReportsAdmin.vue')], ['reports.low-stock', () => import('@/views/ops/ReportsAdmin.vue')], ['ops.status', () => import('@/views/ops/OpsStatus.vue')]])
let signature = ''
components.set('members.list', () => import('@/views/ops/MembersAdmin.vue'))
components.set('tiers.list', () => import('@/views/ops/MemberTiersAdmin.vue'))
components.set('members.segments', () => import('@/views/ops/MemberSegmentsAdmin.vue'))
components.set('finance.recon.list', () => import('@/views/ops/FinanceAdmin.vue'))
components.set('finance.invoices.list', () => import('@/views/ops/InvoicesAdmin.vue'))
components.set('fulfillment.batches.list', () => import('@/views/ops/FulfillmentAdmin.vue'))
components.set('stock.balances', () => import('@/views/ops/StockAdmin.vue'))
components.set('stock.stocktakes.list', () => import('@/views/ops/StocktakesAdmin.vue'))
components.set('stock.reports.aging', () => import('@/views/ops/StockReportsAdmin.vue'))
components.set('purchasing.suppliers.list', () => import('@/views/ops/SuppliersAdmin.vue'))
components.set('purchasing.orders.list', () => import('@/views/ops/PurchasingAdmin.vue'))
components.set('imports.list', () => import('@/views/ops/ImportsAdmin.vue'))
components.set('reviews.list', () => import('@/views/ops/ReviewsAdmin.vue'))
components.set('push.deliveries.list', () => import('@/views/ops/PushDeliveriesAdmin.vue'))
components.set('fx.read', () => import('@/views/ops/ExchangeRatesAdmin.vue'))
components.set('privacy.read', () => import('@/views/ops/PrivacyAdmin.vue'))
components.set('risk.read', () => import('@/views/ops/RiskAdmin.vue'))
components.set('ai.status.read', () => import('@/views/ops/AiAdmin.vue'))
components.set('ai.ops.ask', () => import('@/views/ops/AiAdmin.vue'))
for (const code of BUSINESS_REPORT_CODES) components.set(code, () => import('@/views/ops/BusinessReportsAdmin.vue'))
let removeRoutes: (() => void)[] = []
export function addDynamicRoutes(permissions: Permission[]) {
  const nextSignature = JSON.stringify(permissions.map(p => [p.code || p.name, p.adminRouter]).sort())
  if (signature === nextSignature) return false
  removeRoutes.forEach(remove => remove()); removeRoutes = []
  const anchor = businessReportsAnchor(permissions.map(p => p.code || p.name))
  permissions.forEach(permission => {
    const component = components.get(permission.code || permission.name)
    const path = aiAdminPath(permission.code || permission.name, businessReportsPath(permission.code || permission.name, anchor, loyaltyAdminPath(permission.code || permission.name, permission.adminRouter)), permissions.some(p => (p.code || p.name) === 'ai.status.read'))
    if (component && path) removeRoutes.push(router.addRoute('Layout', {
      path, name: permission.code || permission.name, component,
      meta: { title: permission.name, permission: permission.code || permission.name }
    }))
  })
  if (permissions.some(p => (p.code || p.name) === 'promotions.detail')) removeRoutes.push(router.addRoute('Layout', {
    path: '/admin/promotions/:id', name: 'promotion-detail', component: () => import('@/views/ops/PromotionsAdmin.vue'),
    meta: { title: '行銷活動詳情', permission: 'promotions.detail' }
  }))
  if (permissions.some(p => (p.code || p.name) === 'members.detail')) removeRoutes.push(router.addRoute('Layout', {
    path: '/admin/members/:id', name: 'member-detail', component: () => import('@/views/ops/MembersAdmin.vue'),
    meta: { title: '會員詳情', permission: 'members.detail' }
  }))
  signature = nextSignature; return true
}
installPageLoad(router)
router.beforeEach(async (to, from) => {
  const query = navigationLang(to.path, to.query, from.path, from.query, locale.value)
  if (query !== to.query) return { path: to.path, query: query as typeof to.query, hash: to.hash, replace: true }
  if (isShopPath(to.path)) {
    const language = resolveLocale(to.path, to.query.lang, storedLocale())
    // Persisted preferences must have an explicit SEO URL too, including direct entry.
    if (to.query.lang === undefined && language !== 'zh-Hant') return { path: to.path, query: { ...to.query, lang: language }, hash: to.hash, replace: true }
    setLocale(language)
  } else setLocale(resolveLocale(to.path, to.query.lang, storedLocale()))
  if (to.meta.audience === 'customer') {
    if (to.meta.public) return true
    const customer = useCustomerStore()
    try {
      customer.profile = await getCustomer()
      if (to.meta.personalAccount && customer.profile.sharedDemo) return '/shop/account'
      return true
    }
    catch (error) {
      // Refused for maintenance (refresh blocked): keep the session and stay; the banner explains.
      if (isMaintenanceError(error)) return true
      customer.clear(); rememberReturn(to.fullPath); return '/shop/login'
    }
  }
  const store = useUserInfoStore()
  if (to.path === '/admin/login') {
    store.removeInfo(); removeRoutes.forEach(remove => remove()); removeRoutes = []; signature = ''
    return true
  }
  try {
    // Loaded on demand: the staff API client (and Element Plus messages) is not part of the shop entry.
    const { getUserInfoService } = await import('@/api/user')
    const result = await getUserInfoService()
    store.setInfo(result.data); store.setPermissions(result.data.permissions || [])
    // 系統管理員／店長尚未完成備援碼保存確認：只能停在帳號安全頁（伺服器也會拒絕業務 API）
    if (result.data.mfaBackupAckPending && to.path !== '/admin/security') return '/admin/security'
    if (addDynamicRoutes(store.permissions)) return { path: to.fullPath, replace: true }
    if (to.meta.permission && !store.permissions.some(p => (p.code || p.name) === to.meta.permission)) return '/not-found'
    return true
  } catch (error) {
    if (isMaintenanceError(error)) return true
    store.removeInfo(); return '/admin/login'
  }
})
export default router
