import { tr } from '../i18n/text.ts'
// Commerce V3 P11: customer account security, privacy, and staff privacy/risk APIs.
// Contract: figura-api docs/commerce-v3/COMMERCE_V3_API_CONTRACT.md §11.
import api from './api'
import { customerRequest, CustomerApiError, getCustomer, type CustomerView } from './customer'

export interface MfaStatus { available: boolean; enabled: boolean; backupCodesRemaining: number }
export interface MfaSetup { setupToken: string; secret: string; otpauthUri: string }
export interface BackupCodes { codes: string[]; alreadyIssued: boolean }
export interface MfaChallenge { mfaRequired: true; challenge: string }
export interface SessionRow { realm: 'WEB' | 'APP'; deviceId: string; firstSeenAt: string; lastSeenAt: string; clientSummary: string; ipMasked: string; current: boolean }
export interface SecurityEvent { id: string; kind: string; realm: 'WEB' | 'APP' | null; clientSummary: string; ipMasked: string; createdAt: string }

export const isMfaChallenge = (v: unknown): v is MfaChallenge => !!v && typeof v === 'object' && (v as MfaChallenge).mfaRequired === true && typeof (v as MfaChallenge).challenge === 'string'
export const loginMfa = (challenge: string, code: string) => customerRequest<CustomerView>('/auth/login/mfa', 'POST', { challenge, code }, { retry: false })
export const mfaStatus = () => customerRequest<MfaStatus>('/security/mfa')
export const mfaSetup = (password: string) => customerRequest<MfaSetup>('/security/mfa/setup', 'POST', { password })
export const mfaEnable = (requestId: string, setupToken: string, code: string) => customerRequest<BackupCodes>('/security/mfa/enable', 'POST', { requestId, setupToken, code })
export const mfaDisable = (requestId: string, password: string, code: string) => customerRequest<void>('/security/mfa/disable', 'POST', { requestId, password, code })
export const mfaRegenerate = (requestId: string, code: string) => customerRequest<BackupCodes>('/security/mfa/backup-codes', 'POST', { requestId, code })
export const listSessions = () => customerRequest<SessionRow[]>('/security/sessions')
export const revokeSession = (realm: string, deviceId: string, requestId: string) => customerRequest<void>(`/security/sessions/${encodeURIComponent(realm)}/${encodeURIComponent(deviceId)}`, 'DELETE', { requestId })
export const revokeOtherSessions = (requestId: string) => customerRequest<void>('/security/sessions/revoke-others', 'POST', { requestId })
export const securityEvents = () => customerRequest<SecurityEvent[]>('/security/events')

export interface Consent { marketingEmail: boolean; marketingPush: boolean; version: number; updatedAt: string | null; history: { marketingEmail: boolean; marketingPush: boolean; source: string; version: number; createdAt: string }[] }
export interface ExportView { id: string; status: 'READY' | 'EXPIRED'; sizeBytes: number; createdAt: string; expiresAt: string }
export interface Deletion { id: string; status: 'REQUESTED' | 'CANCELLED' | 'APPROVED' | 'REJECTED' | 'EXECUTED'; reason: string | null; coolingUntil: string; retentionUntil: string | null; reviewNote: string | null; reviewedAt: string | null; executedAt: string | null; version: number; createdAt: string; blockers: string[] }

/** 404 means the privacy feature is off; callers hide the section. */
export async function privacyAvailable(): Promise<Consent | null> {
  try { return await customerRequest<Consent>('/privacy/consents') }
  catch (e) { if (e instanceof CustomerApiError && e.status === 404) return null; throw e }
}
export const saveConsent = (requestId: string, marketingEmail: boolean, marketingPush: boolean) => customerRequest<Consent>('/privacy/consents', 'PUT', { requestId, marketingEmail, marketingPush })
export const listExports = () => customerRequest<ExportView[]>('/privacy/exports')
export const requestExport = (requestId: string, password: string) => customerRequest<ExportView>('/privacy/exports', 'POST', { requestId, password })
export const listDeletions = () => customerRequest<Deletion[]>('/privacy/deletion-requests')
export const requestDeletion = (requestId: string, password: string, reason: string) => customerRequest<Deletion>('/privacy/deletion-requests', 'POST', { requestId, password, reason: reason.trim() || undefined })
export const cancelDeletion = (id: string, requestId: string) => customerRequest<Deletion>(`/privacy/deletion-requests/${encodeURIComponent(id)}/cancel`, 'POST', { requestId })

/** Downloads the export as a file without keeping it in any storage. */
export async function downloadExport(id: string): Promise<void> {
  await getCustomer() // refreshes the access cookie if needed
  const response = await fetch(`/api/customer/privacy/exports/${encodeURIComponent(id)}/download`, { credentials: 'same-origin' })
  if (!response.ok) throw new CustomerApiError(response.status, response.status === 404 ? tr('匯出檔已過期或不存在') : tr('下載失敗，請稍後再試'))
  const blob = await response.blob(), url = URL.createObjectURL(blob)
  try { const a = document.createElement('a'); a.href = url; a.download = `figura-personal-data-${id.slice(0, 8)}.json`; document.body.appendChild(a); a.click(); a.remove() }
  finally { setTimeout(() => URL.revokeObjectURL(url), 1000) }
}

// ---------------- staff
export interface Page<T> { items: T[]; page: number; pageSize: number; total: number }
export interface DeletionAdmin { request: Deletion; customerId: string; customerName: string }
export interface DeletionReview { requestId: string; expectedVersion: number; note?: string; confirm?: boolean }
export const adminDeletions = async (status: string | undefined, page: number) => (await api.get<unknown, { data: Page<DeletionAdmin> }>('/admin/privacy/deletion-requests', { params: { status: status || undefined, page, pageSize: 20 } })).data
export const adminDeletion = async (id: string) => (await api.get<unknown, { data: DeletionAdmin }>(`/admin/privacy/deletion-requests/${encodeURIComponent(id)}`)).data
export const reviewDeletion = async (id: string, action: 'approve' | 'reject' | 'execute', body: DeletionReview) => (await api.post<unknown, { data: DeletionAdmin }>(`/admin/privacy/deletion-requests/${encodeURIComponent(id)}/${action}`, body)).data

export type RiskType = 'PRODUCT_LIMIT' | 'ORDER_VELOCITY' | 'NEW_ACCOUNT_HIGH_VALUE' | 'SHARED_ADDRESS'
export interface RiskRule { id: string; type: RiskType; params: Record<string, string | number>; action: 'BLOCK' | 'REVIEW'; publicMessage: string; enabled: boolean; version: number; createdAt: string; updatedAt: string }
export interface RiskRuleWrite { requestId: string; expectedVersion?: number; type: RiskType; params: Record<string, string | number>; action: 'BLOCK' | 'REVIEW'; publicMessage: string; enabled: boolean }
export interface RiskEvent { id: string; ruleId: string; ruleType: RiskType; customerId: string; orderKind: 'STOCK' | 'PREORDER'; orderId: string; status: 'OPEN' | 'APPROVED' | 'REJECTED'; detail: string; reviewedBy: number | null; reviewedAt: string | null; reviewNote: string | null; version: number; createdAt: string }
export const riskRules = async () => (await api.get<unknown, { data: RiskRule[] }>('/admin/risk/rules')).data
export const createRiskRule = async (body: RiskRuleWrite) => (await api.post<unknown, { data: RiskRule }>('/admin/risk/rules', body)).data
export const updateRiskRule = async (id: string, body: RiskRuleWrite) => (await api.put<unknown, { data: RiskRule }>(`/admin/risk/rules/${encodeURIComponent(id)}`, body)).data
export const riskEvents = async (status: string | undefined, page: number) => (await api.get<unknown, { data: Page<RiskEvent> }>('/admin/risk/events', { params: { status: status || undefined, page, pageSize: 20 } })).data
export const reviewRiskEvent = async (id: string, action: 'approve' | 'reject', body: { requestId: string; expectedVersion: number; note?: string }) => (await api.post<unknown, { data: RiskEvent }>(`/admin/risk/events/${encodeURIComponent(id)}/${action}`, body)).data
