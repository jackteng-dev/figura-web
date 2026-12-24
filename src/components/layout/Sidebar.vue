<script setup lang="ts">
import { tr } from '@/i18n'
import { menuLabels } from '@/i18n/adminMenus'
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useUserInfoStore } from '@/stores/userInfo'
import type { Permission } from '@/types/user'
import { loyaltyAdminPath } from '@/utils/loyalty'
import { businessReportsAnchor, businessReportsPath } from '@/utils/imports'
import { aiAdminPath } from '@/utils/ai'

defineProps<{ open: boolean; collapsed: boolean }>()
const emit = defineEmits<{ close: []; collapse: [] }>()
const route = useRoute()
const store = useUserInfoStore()

// 選單仍由權限決定；這裡只負責把已授權的頁面分組與排序。
// P13: grouped by task (what staff are trying to do), not by data table. Permission still decides visibility;
// any authorized page missing here still appears under「其他」so nothing becomes unreachable.
const GROUPS: { label: string; paths: string[] }[] = [
  { label: '訂單與出貨', paths: ['/admin/orders', '/admin/preorder-orders', '/admin/fulfillment', '/admin/shipments', '/admin/warehouse', '/admin/shipping-adjustments'] },
  { label: '商品與庫存', paths: ['/admin/products', '/admin/masters', '/admin/preorders', '/admin/preorder-arrivals', '/admin/stock', '/admin/low-stock', '/admin/stocktakes', '/admin/stock-reports'] },
  { label: '採購', paths: ['/admin/suppliers', '/admin/purchasing'] },
  { label: '會員與行銷', paths: ['/admin/members', '/admin/member-tiers', '/admin/members/segments', '/admin/promotions', '/admin/reviews'] },
  { label: '客服與通知', paths: ['/admin/support-tickets', '/admin/notifications', '/admin/push-deliveries'] },
  { label: '財務', paths: ['/admin/finance', '/admin/finance/invoices'] },
  { label: '報表與資料', paths: ['/admin/business-reports', '/admin/reports', '/admin/ops', '/admin/imports'] },
  { label: '網站設定', paths: ['/admin/site-pages', '/admin/shipping-methods', '/admin/exchange-rates', '/admin/ai'] },
  { label: '安全與權限', paths: ['/admin/risk', '/admin/privacy', '/admin/account', '/admin/roles', '/admin/permissions', '/admin/access/audit'] }
]
const groups = computed(() => {
  const anchor = businessReportsAnchor(store.permissions.map(p => p.code || p.name))
  const pages = store.permissions.map(p => ({ ...p, name: p.code === anchor ? tr('營運分析與匯出') : p.name, adminRouter: aiAdminPath(p.code || p.name, businessReportsPath(p.code || p.name, anchor, loyaltyAdminPath(p.code || p.name, p.adminRouter)), store.permissions.some(p => (p.code || p.name) === 'ai.status.read')) })).filter((p: Permission) => p.adminRouter)
  const used = new Set<string>()
  const result = GROUPS.map(g => {
    const items = g.paths.map(path => pages.find(p => p.adminRouter === path)).filter((p): p is Permission => !!p)
    items.forEach(p => used.add(p.adminRouter))
    return { label: g.label, items }
  }).filter(g => g.items.length)
  const rest = pages.filter(p => !used.has(p.adminRouter))
  if (rest.length) result.push({ label: '其他', items: rest })
  return result
})
const active = (path: string) => route.path === path || route.path.startsWith(path + '/')
</script>

<template>
  <nav id="fg-sidebar" class="fg-sidebar" :class="{ open, collapsed }" :aria-label='tr("後台選單")'>
    <div class="fg-brand-row">
      <router-link to="/home" class="fg-brand" @click="emit('close')">
        <span class="mark" aria-hidden="true">F</span>
        <span class="words"><span class="name">Figura<span>.</span></span><span class="sub">{{ tr("員工後台") }}</span></span>
      </router-link>
      <!-- 桌機：收合側欄；手機：關閉選單 -->
      <button type="button" class="fg-collapse" :aria-label='tr("收合選單")' aria-controls="fg-sidebar" :title='tr("收合選單")' @click="open ? emit('close') : emit('collapse')">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" /><path d="M20 6l-6 6 6 6" /></svg>
      </button>
    </div>
    <div class="fg-nav">
      <div class="fg-group">
        <router-link to="/home" class="fg-link" :class="{ on: route.path === '/home' }" @click="emit('close')">{{ tr("工作首頁") }}</router-link>
      </div>
      <div v-for="g in groups" :key="g.label" class="fg-group">
        <span class="fg-group-label" aria-hidden="true">{{ tr(g.label) }}</span>
        <router-link v-for="item in g.items" :key="item.id" :to="item.adminRouter" class="fg-link" :class="{ on: active(item.adminRouter) }" @click="emit('close')">{{ menuLabels[item.adminRouter] ? tr(menuLabels[item.adminRouter]) : item.name }}</router-link>
      </div>
    </div>
    <a href="/shop" class="fg-shop-link" target="_blank" rel="noopener">{{ tr("前往商店 ↗") }}</a>
  </nav>
</template>

<style scoped>
.fg-sidebar { width: 248px; flex: none; background: #1b1f3b; color: #c9cce0; padding: 20px 14px; display: flex; flex-direction: column; gap: 18px; position: sticky; top: 0; height: 100vh; overflow-y: auto; box-sizing: border-box; z-index: 40; }
.fg-brand-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.fg-brand { display: flex; align-items: center; gap: 10px; padding: 0 8px; color: #fff !important; text-decoration: none; min-width: 0; }
.fg-collapse { width: 36px; height: 36px; flex: none; border: 0; border-radius: 10px; background: transparent; color: #c9cce0; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
.fg-collapse:hover { background: rgba(255, 255, 255, .08); color: #fff; }
.fg-collapse:focus-visible { outline: 2px solid #ffd23f; outline-offset: 2px; }
.fg-collapse svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.mark { width: 36px; height: 36px; background: #ffd23f; color: #1b1f3b; border-radius: 10px; display: flex; align-items: center; justify-content: center; font-weight: 900; font-size: 18px; }
.words { display: flex; flex-direction: column; line-height: 1.2; }
.name { font-weight: 900; font-size: 19px; }
.name span { color: #ffd23f; }
.sub { font-size: 11px; color: #9aa0c4; letter-spacing: 1px; }
.fg-nav { display: flex; flex-direction: column; gap: 16px; flex: 1; }
.fg-group { display: flex; flex-direction: column; gap: 2px; }
.fg-group-label { font-size: 11px; letter-spacing: 2px; color: #8f96bd; padding: 0 12px 6px; }
.fg-link { display: block; text-decoration: none; font-size: 14px; padding: 10px 12px; border-radius: 10px; color: #c9cce0 !important; }
.fg-link:hover { background: rgba(255, 255, 255, .06); color: #fff !important; }
.fg-link.on { background: #2a2f57; color: #fff !important; font-weight: 700; box-shadow: inset 3px 0 0 #ffd23f; }
.fg-shop-link { font-size: 13px; color: #c9cce0 !important; text-decoration: none; padding: 10px 12px; border: 1px solid #3a4070; border-radius: 10px; text-align: center; }
.fg-shop-link:hover { color: #fff !important; border-color: #ffd23f; }
@media (min-width: 992px) { .fg-sidebar.collapsed { display: none; } }
@media (max-width: 991.98px) {
  .fg-sidebar { position: fixed; left: 0; top: 0; transform: translateX(-100%); visibility: hidden; transition: transform .2s, visibility .2s; }
  .fg-sidebar.open { transform: none; visibility: visible; box-shadow: 8px 0 24px rgba(0, 0, 0, .2); }
}
</style>
