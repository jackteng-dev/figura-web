import { tr } from '../i18n/text.ts'
import api from './api'
import { customerRequest } from './customer'

export type PromotionKind = 'AMOUNT_OFF' | 'PERCENT_OFF' | 'TIERED' | 'FREE_SHIPPING' | 'MULTI_BUY' | 'BUY_X_GET_Y' | 'BUNDLE' | 'SALE_PRICE'
export type TriggerMode = 'AUTO' | 'CODE' | 'CLAIM'
export type PromotionStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ENDED'
export type OrderKind = 'STOCK' | 'PREORDER'
export interface Tier { threshold: number; value: number }
export interface SalePrice { skuId: string; priceTwd: number }
export interface Targets { productIds?: string[]; skuIds?: string[]; brandIds?: string[]; workIds?: string[]; categoryIds?: string[]; excludeProductIds?: string[]; excludeSkuIds?: string[] }
export interface PromotionWrite {
  requestId: string; expectedVersion?: number; name: string; description?: string | null; kind: PromotionKind; triggerMode: TriggerMode
  audience?: 'ALL' | 'NEW_MEMBER' | 'BIRTHDAY' | 'TIER'; scope?: 'ALL' | 'STOCK' | 'PREORDER'; tierIds?: string[]
  amountTwd?: number | null; percent?: number | null; tiers?: Tier[]; buy?: number | null; get?: number | null; bundleProductIds?: string[]; salePrices?: SalePrice[]; targets?: Targets
  minSubtotalTwd?: number; maxDiscountTwd?: number | null; stackable?: boolean; priority?: number; startsAt: string; endsAt: string
  couponValidDays?: number | null; totalLimit?: number | null; perCustomerLimit?: number | null; issueLimit?: number | null; budgetTwd?: number | null; codes?: string[]
}
export interface PromotionSummary {
  id: string; name: string; kind: PromotionKind; triggerMode: TriggerMode; audience: string; scope: string; status: PromotionStatus
  effectiveStatus: PromotionStatus | 'SCHEDULED'; startsAt: string; endsAt: string; usedCount: number; totalLimit: number | null; usedTwd: number; budgetTwd: number | null
  issuedCount: number; issueLimit: number | null; version: number; codes: string[]
}
export interface PromotionStats { reserved: number; consumed: number; released: number; discountTwd: number; reversedTwd: number; ordersTwd: number }
export interface PromotionAudit { requestId: string; action: string; actorUsername: string; beforeVersion: number | null; afterVersion: number; note: string | null; createdAt: string }
export interface PromotionDetail {
  summary: PromotionSummary; description: string | null; amountTwd: number | null; percent: number | null; tiers: Tier[] | null; buy: number | null; get: number | null
  bundleProductIds: string[] | null; salePrices: SalePrice[] | null; targets: Targets; minSubtotalTwd: number; maxDiscountTwd: number | null; stackable: boolean; priority: number
  couponValidDays: number | null; perCustomerLimit: number | null; stats: PromotionStats; audits: PromotionAudit[]
}
export interface PublicPromotion {
  id: string; name: string; description: string | null; kind: PromotionKind; triggerMode: TriggerMode; scope: string; audience: string; startsAt: string; endsAt: string
  minSubtotalTwd: number; maxDiscountTwd: number | null; amountTwd: number | null; percent: number | null; tiers: Tier[] | null; buy: number | null; get: number | null
  stackable: boolean; claimed: boolean; soldOut: boolean
}
export interface Coupon {
  id: string; promotionId: string; name: string; description: string | null; kind: PromotionKind; scope: string
  status: 'AVAILABLE' | 'RESERVED' | 'USED' | 'REVOKED' | 'EXPIRED'; expiresAt: string; claimedAt: string; usedAt: string | null
  minSubtotalTwd: number; amountTwd: number | null; percent: number | null; maxDiscountTwd: number | null; usable: boolean
}
export interface AppliedPromotion { promotionId: string; name: string; kind: PromotionKind; code: string | null; couponId: string | null; goodsDiscountTwd: number; shippingDiscountTwd: number }
export interface RejectedPromotion { promotionId: string | null; name: string | null; code: string | null; couponId: string | null; reason: string }
export interface PromotionPricing { applied: AppliedPromotion[]; rejected: RejectedPromotion[]; discountTwd: number }
export interface OrderDiscount { promotionId: string; name: string; code: string | null; lineType: string; skuId: string | null; amountTwd: number; reversed: boolean }
export interface StatusChange { requestId: string; expectedVersion: number; status: 'ACTIVE' | 'PAUSED' | 'ENDED'; note?: string }
export interface AddCodes { requestId: string; expectedVersion: number; codes: string[] }
export interface GrantCoupons { requestId: string; expectedVersion: number; customerIds: string[]; note?: string }
export interface PromotionPreview { items: { skuId: string; quantity: number; preorder?: boolean }[]; shippingTwd?: number; promotionIds?: string[] }
export interface PreviewResult { pricing: PromotionPricing; subtotalTwd: number; shippingTwd: number; totalTwd: number }
export interface PromotionApplied { promotion: PromotionDetail; replayed: boolean }
export interface Granted { granted: number; skipped: number; replayed: boolean }
const path = (id: string) => '/admin/promotions/' + encodeURIComponent(id)
export async function catalogPromotions(): Promise<PublicPromotion[]> {
  const response = await fetch('/api/catalog/promotions', { credentials: 'same-origin' })
  const result = await response.json()
  if (!response.ok || result.code !== 0) throw new Error(result.message || tr('活動讀取失敗'))
  return result.data
}
export const customerPromotions = () => customerRequest<PublicPromotion[]>('/promotions')
export const customerCoupons = () => customerRequest<Coupon[]>('/coupons')
export const claimPromotion = (id: string, requestId: string) => customerRequest<Coupon>(`/promotions/${encodeURIComponent(id)}/claim`, 'POST', { requestId })
export const customerOrderDiscounts = (kind: OrderKind, id: string) => customerRequest<OrderDiscount[]>(`/order-discounts/${kind}/${encodeURIComponent(id)}`)
export const adminPromotions = async (status?: PromotionStatus) => (await api.get<unknown, { data: PromotionSummary[] }>('/admin/promotions', { params: { status: status || undefined } })).data
export const adminPromotion = async (id: string) => (await api.get<unknown, { data: PromotionDetail }>(path(id))).data
export const createPromotion = async (body: PromotionWrite) => (await api.post<unknown, { data: PromotionApplied }>('/admin/promotions', body)).data
export const updatePromotion = async (id: string, body: PromotionWrite) => (await api.put<unknown, { data: PromotionApplied }>(path(id), body)).data
export const changePromotionStatus = async (id: string, body: StatusChange) => (await api.post<unknown, { data: PromotionApplied }>(path(id) + '/status', body)).data
export const addPromotionCodes = async (id: string, body: AddCodes) => (await api.post<unknown, { data: PromotionApplied }>(path(id) + '/codes', body)).data
export const grantPromotionCoupons = async (id: string, body: GrantCoupons) => (await api.post<unknown, { data: Granted }>(path(id) + '/grants', body)).data
export const previewPromotions = async (body: PromotionPreview) => (await api.post<unknown, { data: PreviewResult }>('/admin/promotions/preview', body)).data
export const adminOrderDiscounts = async (kind: OrderKind, id: string) => (await api.get<unknown, { data: OrderDiscount[] }>(`/admin/promotions/order-discounts/${kind}/${encodeURIComponent(id)}`)).data
