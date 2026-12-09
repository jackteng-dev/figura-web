import { uiLocale, tr } from '../i18n/text.ts'
import type { PoAction, PurchaseOrder } from '../api/stock'

export const stockLabel = (value: string) => tr(({ SELLABLE: '可售倉', QUARANTINE: '隔離倉', SCRAP: '報廢倉', DRAFT: '草稿', SUBMITTED: '待審核', APPROVED: '已審核', PARTIAL: '部分完成', RECEIVED: '已收齊', CLOSED: '已結案', CANCELLED: '已取消', OPEN: '待處理', COUNTED: '已盤點待過帳', POSTED: '已過帳', CONVERTED: '已轉採購單', REJECTED: '已拒絕', UNPAID: '未記錄付款', PAID: '已記錄全額付款', INIT: '初始化', RECEIVE: '採購收貨', TRANSFER: '調撥', COUNT_GAIN: '盤盈', COUNT_LOSS: '盤損', RELEASE: '解除隔離', SALE: '銷售', RETURN: '退貨回補', ADJUST: '庫存調整', PURCHASE_RETURN: '採購退貨' } as Record<string, string>)[value] || value)
export const costText = (value: number | null | undefined) => value == null ? tr('成本未知') : new Intl.NumberFormat(uiLocale(), { style: 'currency', currency: 'TWD', maximumFractionDigits: 0 }).format(value)
export const rateText = (value: number | null | undefined) => value == null ? '—' : new Intl.NumberFormat(uiLocale(), { style: 'percent', maximumFractionDigits: 2 }).format(value)
export function canPoAction(order: Pick<PurchaseOrder, 'status' | 'createdBy'>, action: PoAction, actor: number | undefined) {
 if (action === 'approve') return order.status === 'SUBMITTED' && actor !== undefined && order.createdBy !== actor
 if (action === 'submit') return order.status === 'DRAFT'
 if (action === 'cancel') return order.status === 'DRAFT' || order.status === 'SUBMITTED'
 return order.status === 'RECEIVED'
}
export const uuidPattern = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}'
