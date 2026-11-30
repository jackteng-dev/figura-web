import api from './api'
import { customerRequest } from './customer'

export type Account = 'POINTS' | 'CREDIT'
export type OrderKind = 'STOCK' | 'PREORDER'
export interface TierView {
  id: string; code: string; name: string; rank: number; thresholdTwd: number; pointRateBp: number
  birthdayPoints: number; benefits: string | null; enabled: boolean; version: number
}
export interface Summary {
  enabled: boolean; tier: TierView | null; nextTier: TierView | null; spendTwd: number; nextTierGapTwd: number
  tierValidUntil: string | null; pointsBalance: number; pointsExpiringSoon: number; nextExpiryAt: string | null
  creditBalance: number; birthday: string | null; birthdayEditable: boolean; referralCode: string | null; referralAvailable: boolean
}
export interface Entry {
  id: string; account: Account; kind: string; delta: number; balanceAfter: number; remaining: number | null
  expiresAt: string | null; note: string | null; createdAt: string
}
export interface Member {
  id: string; email: string | null; phone: string | null; displayName: string | null; tierName: string | null
  spendTwd: number; points: number; credit: number; createdAt: string
}
// tierHistory is returned from JdbcTemplate with SQL column names, not camelCase.
export interface TierHistory { reason: string; spend_twd: number; note: string | null; created_at: string; from_tier: string | null; to_tier: string | null }
export interface MemberDetail { member: Member; summary: Summary; points: Entry[]; credit: Entry[]; tierHistory: TierHistory[] }
export interface Segment { tierId: string | null; tierName: string; members: number; spendTwd: number; pointsBalance: number; creditBalance: number }
export interface Tender { account: Account; amountTwd: number; reversed: boolean }
export interface Adjust { requestId: string; account: Account; delta: number; reason: string }
export interface TierWrite { code: string; name: string; rank: number; thresholdTwd: number; pointRateBp: number; birthdayPoints: number; benefits: string | null; enabled: boolean; expectedVersion?: number }

export const customerLoyalty = () => customerRequest<Summary>('/loyalty')
export const loyaltyEntries = (account: Account, page = 1, pageSize = 20) => customerRequest<Entry[]>(`/loyalty/entries?${new URLSearchParams({ account, page: String(page), pageSize: String(pageSize) })}`)
export const setBirthday = (birthday: string) => customerRequest<Summary>('/birthday', 'PUT', { birthday })
export const myReferral = () => customerRequest<{ code: string }>('/referral')
export const applyReferral = (code: string) => customerRequest<Summary>('/referral', 'POST', { code })
export const orderTenders = (kind: OrderKind, id: string) => customerRequest<Tender[]>(`/order-tenders/${kind}/${encodeURIComponent(id)}`)
export const memberTiers = async () => (await api.get<unknown, { data: TierView[] }>('/admin/member-tiers')).data
export const createTier = async (body: TierWrite) => (await api.post<unknown, { data: TierView }>('/admin/member-tiers', body)).data
export const updateTier = async (id: string, body: TierWrite) => (await api.put<unknown, { data: TierView }>('/admin/member-tiers/' + encodeURIComponent(id), body)).data
export const members = async (q = '', tierId = '', page = 1, pageSize = 20) => (await api.get<unknown, { data: Member[] }>('/admin/members', { params: { q: q || undefined, tierId: tierId || undefined, page, pageSize } })).data
export const memberDetail = async (id: string) => (await api.get<unknown, { data: MemberDetail }>('/admin/members/' + encodeURIComponent(id))).data
export const adjustMember = async (id: string, body: Adjust) => (await api.post<unknown, { data: Entry }>(`/admin/members/${encodeURIComponent(id)}/adjustments`, body)).data
export const correctBirthday = async (id: string, birthday: string) => (await api.put<unknown, { data: Summary }>(`/admin/members/${encodeURIComponent(id)}/birthday`, { birthday })).data
export const memberSegments = async () => (await api.get<unknown, { data: Segment[] }>('/admin/member-segments')).data
