// Permission names are server data. Stable route labels keep the navigation translated
// without changing permissions or relying on a particular seed's display names.
export const menuLabels: Record<string, string> = {
 '/admin/orders': '訂單管理', '/admin/shipments': '出貨單', '/admin/warehouse': '私人倉庫',
 '/admin/shipping-adjustments': '運費調整', '/admin/notifications': '通知管理', '/admin/push-deliveries': '推播紀錄', '/admin/support-tickets': '客服單',
 '/admin/products': '商品管理', '/admin/masters': '品牌／作品／分類', '/admin/low-stock': '低庫存提醒',
 '/admin/promotions': '行銷活動', '/admin/reviews': '評價管理', '/admin/members': '會員管理', '/admin/member-tiers': '會員等級', '/admin/members/segments': '會員分群',
 '/admin/finance': '財務', '/admin/finance/invoices': '發票管理', '/admin/fulfillment': '出貨作業',
 '/admin/preorders': '預購批次', '/admin/preorder-orders': '預購訂單', '/admin/preorder-arrivals': '預購到貨',
 '/admin/reports': '銷售概覽', '/admin/business-reports': '營運分析與匯出', '/admin/ops': '營運狀態',
 '/admin/shipping-methods': '配送方式管理', '/admin/site-pages': '政策頁管理', '/admin/ai': 'AI 助手', '/admin/exchange-rates': '參考匯率', '/admin/risk': '限購與風險', '/admin/privacy': '個資刪除申請',
 '/admin/account': '員工管理', '/admin/roles': '角色管理', '/admin/permissions': '權限目錄', '/admin/access/audit': '存取稽核',
 '/admin/stock': '庫存管理', '/admin/stocktakes': '盤點作業', '/admin/stock-reports': '庫存與毛利報表',
 '/admin/suppliers': '供應商', '/admin/purchasing': '採購單', '/admin/imports': '匯入作業'
}
