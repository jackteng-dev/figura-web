import { tr, uiLocale } from '../i18n/text.ts'
import type { PublicPromotion } from '../api/promotions'

export function discountLabel(percent: number) {
  if (!uiLocale().startsWith('zh')) return tr('{rate} 折', { rate: percent })
  const rate = (100 - percent) / 10
  return tr('{rate} 折', { rate: rate < 1 || Number.isInteger(rate) ? rate : 100 - percent })
}

export function remainingLabel(end: string, now: number) {
  const ms = Date.parse(end) - now
  if (!Number.isFinite(ms) || ms <= 0) return tr('已結束')
  if (ms >= 86400000) return tr('剩 {deadlineAt} 天', { deadlineAt: Math.floor(ms / 86400000) })
  if (ms >= 3600000) return tr('剩 {hours} 小時', { hours: Math.floor(ms / 3600000) })
  return tr('剩 {minutes} 分鐘', { minutes: Math.ceil(ms / 60000) })
}

export function audienceLabel(audience: PublicPromotion['audience']) {
  switch (audience) {
    case 'ALL': return tr('所有會員')
    case 'NEW_MEMBER': return tr('首購會員')
    case 'BIRTHDAY': return tr('當月壽星')
    case 'TIER': return tr('指定會員等級')
    default: return tr('限指定會員')
  }
}
