export function noticeLabel(kind: string, category: string) {
  if (kind.startsWith('SECURITY_') || category === 'SECURITY') return '帳號安全'
  if (kind.startsWith('PROMOTION_') || kind.startsWith('LOYALTY_')) return '優惠活動'
  if (category === 'PRODUCT') return '商品提醒'
  if (category === 'ORDER' || category === 'PREORDER') return '訂單'
  return '系統通知'
}

export function noticeMessage(kind: string, message: string) {
  if (!kind.startsWith('SECURITY_')) return message
  return message.replace(/^\d{4}-\d\d-\d\dT[0-9:.+Z-]+[｜|]\s*/, '')
}

export function noticePeriod(timestamp: string, now: Date) {
  const date = new Date(timestamp)
  if (date.toDateString() === now.toDateString()) return '今天'
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  return date.toDateString() === yesterday.toDateString() ? '昨天' : '更早'
}

export function noticeTarget(n: { kind: string; productId: string | null; orderId: string | null; preorderOrderId: string | null }) {
  if (n.kind.startsWith('SECURITY_')) return '/shop/account/security'
  if (n.kind.startsWith('SHIPMENT_') || n.kind.startsWith('WAREHOUSE_')) return '/shop/shipments'
  if (n.productId) return '/shop/products/' + encodeURIComponent(n.productId)
  if (n.preorderOrderId) return '/shop/preorder-orders'
  if (n.orderId) return '/shop/my-orders'
  if (n.kind.startsWith('LOYALTY_')) return '/shop/member'
  if (n.kind.startsWith('PROMOTION_')) return '/shop/promotions'
  return null
}
