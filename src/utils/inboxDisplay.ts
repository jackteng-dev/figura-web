export function noticeLabel(kind: string, category: string) {
  if (kind.startsWith('SECURITY_')) return '帳號安全'
  if (category === 'PRODUCT') return '商品提醒'
  if (category === 'ORDER' || category === 'PREORDER') return '訂單'
  return '系統通知'
}

export function noticeMessage(kind: string, message: string) {
  if (!kind.startsWith('SECURITY_')) return message
  return message.replace(/^\d{4}-\d\d-\d\dT[0-9:.+Z-]+[｜|]\s*/, '')
}
