import { tr } from '../i18n/text.ts'
// Pure helpers for P11 account security / privacy / risk UI. No API or DOM imports (node --test).
export const EVENT_LABELS: Record<string, string> = {
  LOGIN_NEW_DEVICE: '新裝置登入', LOGIN_LOCKED: '登入嘗試過多，暫時鎖定', MFA_ENABLED: '啟用雙因素驗證', MFA_DISABLED: '停用雙因素驗證',
  MFA_BACKUP_REGENERATED: '重新產生備用碼', SESSION_REVOKED: '登出其他裝置', PASSWORD_CHANGED: '密碼已變更',
  PRIVACY_EXPORT: '匯出個人資料', DELETION_REQUESTED: '申請刪除帳號', DELETION_CANCELLED: '取消刪除申請'
}
export const eventLabel = (kind: string) => tr(EVENT_LABELS[kind] ?? kind)
export const DELETION_LABELS: Record<string, string> = { REQUESTED: '冷靜期／待審核', CANCELLED: '已取消', APPROVED: '已核准，等待執行', REJECTED: '已駁回', EXECUTED: '已刪除' }
export const deletionLabel = (status: string) => tr(DELETION_LABELS[status] ?? status)
export const realmLabel = (realm: string | null) => realm === 'APP' ? 'App' : realm === 'WEB' ? tr('網站') : '—'

/** TOTP code (6 digits) or backup code (10 chars, dashes/spaces allowed). Returns the trimmed value or null. */
export function normalizeMfaCode(raw: string, allowBackup: boolean): string | null {
  const v = raw.replace(/[\s-]/g, '').toUpperCase()
  if (/^\d{6}$/.test(v)) return v
  if (allowBackup && /^[A-HJ-NP-Z2-9]{10}$/.test(v)) return v
  return null
}
/** Plain-text backup code file; codes stay in memory and are only written by the browser download. */
export function backupCodesText(codes: string[], generatedAt: string): string {
  return [tr("Figura 雙因素驗證備用碼"), tr('產生時間：{generatedAt}', { generatedAt: String((generatedAt) ?? '') }), tr("每組只能使用一次，請妥善保存。"), '', ...codes.map((c, i) => `${String(i + 1).padStart(2, '0')}. ${c}`), ''].join('\n')
}
export const canCancelDeletion = (status: string, coolingUntil: string, now = Date.now()) => (status === 'REQUESTED' || status === 'APPROVED') && Date.parse(coolingUntil) > now

// ---------------- risk rules (mirrors server RiskService.params)
export type RiskType = 'PRODUCT_LIMIT' | 'ORDER_VELOCITY' | 'NEW_ACCOUNT_HIGH_VALUE' | 'SHARED_ADDRESS'
export interface FieldSpec { key: string; label: string; min: number; max: number; required: boolean }
export const RISK_TYPES: { type: RiskType; label: string; hint: string }[] = [
  { type: 'PRODUCT_LIMIT', label: '商品限購', hint: '每筆或每人（期間內）可購買數量上限，現貨與預購合計' },
  { type: 'ORDER_VELOCITY', label: '下單頻率', hint: '同一顧客在指定分鐘內的訂單數上限' },
  { type: 'NEW_ACCOUNT_HIGH_VALUE', label: '新帳號高額', hint: '註冊未滿 N 天且訂單金額達門檻' },
  { type: 'SHARED_ADDRESS', label: '共用收件地址', hint: '同一收件地址在期間內被多少位顧客使用' }
]
export const riskTypeLabel = (t: string) => tr(RISK_TYPES.find(r => r.type === t)?.label ?? t)
export function riskFields(type: RiskType): FieldSpec[] {
  switch (type) {
    case 'PRODUCT_LIMIT': return [{ key: 'maxPerOrder', label: '每筆上限', min: 1, max: 1000, required: false }, { key: 'maxPerCustomer', label: '每人上限', min: 1, max: 10000, required: false }, { key: 'windowDays', label: '每人上限期間（天，空白＝不限）', min: 1, max: 3650, required: false }]
    case 'ORDER_VELOCITY': return [{ key: 'maxOrders', label: '訂單數上限', min: 1, max: 1000, required: true }, { key: 'windowMinutes', label: '期間（分鐘）', min: 1, max: 10080, required: true }]
    case 'NEW_ACCOUNT_HIGH_VALUE': return [{ key: 'accountAgeDays', label: '註冊未滿（天）', min: 1, max: 3650, required: true }, { key: 'minTotalTwd', label: '金額門檻（TWD）', min: 1, max: 100000000, required: true }]
    case 'SHARED_ADDRESS': return [{ key: 'maxCustomers', label: '顧客數上限', min: 1, max: 1000, required: true }, { key: 'windowDays', label: '期間（天）', min: 1, max: 3650, required: true }]
  }
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
/** Validates the form and returns params for the API, or an error message. */
export function buildRiskParams(type: RiskType, form: Record<string, string>): { params?: Record<string, string | number>; error?: string } {
  const params: Record<string, string | number> = {}
  if (type === 'PRODUCT_LIMIT') {
    const id = (form.productId ?? '').trim().toLowerCase()
    if (!UUID.test(id)) return { error: tr('請填寫正確的商品編號') }
    params.productId = id
  }
  for (const f of riskFields(type)) {
    const raw = (form[f.key] ?? '').trim()
    if (!raw) { if (f.required) return { error: tr('請填寫「{label}」', { label: tr(f.label) }) }; continue }
    if (!/^\d+$/.test(raw)) return { error: tr('「{label}」需為整數', { label: tr(f.label) }) }
    const n = Number(raw)
    if (n < f.min || n > f.max) return { error: tr('「{label}」需介於 {min}–{max}', { label: tr(f.label), min: f.min, max: f.max }) }
    params[f.key] = n
  }
  if (type === 'PRODUCT_LIMIT') {
    if (params.maxPerOrder === undefined && params.maxPerCustomer === undefined) return { error: tr('至少設定每筆或每人上限') }
    if (params.windowDays !== undefined && params.maxPerCustomer === undefined) return { error: tr('期間只適用於每人上限') }
  }
  return { params }
}
export function describeParams(type: string, params: Record<string, string | number>): string {
  const p = params
  switch (type) {
    case 'PRODUCT_LIMIT': return [p.maxPerOrder !== undefined ? tr('每筆 ≤ {maxPerOrder}', { maxPerOrder: String((p.maxPerOrder) ?? '') }) : '', p.maxPerCustomer !== undefined ? tr('每人 ≤ {maxPerCustomer}{value}', { maxPerCustomer: String((p.maxPerCustomer) ?? ''), value: String((p.windowDays !== undefined ? tr('（{windowDays} 天）', { windowDays: String((p.windowDays) ?? '') }) : '') ?? '') }) : ''].filter(Boolean).join('，') + tr('｜商品 {value}…', { value: String((String(p.productId).slice(0, 8)) ?? '') })
    case 'ORDER_VELOCITY': return tr('{windowMinutes} 分鐘內最多 {maxOrders} 筆', { windowMinutes: String((p.windowMinutes) ?? ''), maxOrders: String((p.maxOrders) ?? '') })
    case 'NEW_ACCOUNT_HIGH_VALUE': return tr('註冊未滿 {accountAgeDays} 天且金額 ≥ {minTotalTwd} TWD', { accountAgeDays: String((p.accountAgeDays) ?? ''), minTotalTwd: String((p.minTotalTwd) ?? '') })
    case 'SHARED_ADDRESS': return tr('{windowDays} 天內同地址最多 {maxCustomers} 位顧客', { windowDays: String((p.windowDays) ?? ''), maxCustomers: String((p.maxCustomers) ?? '') })
    default: return JSON.stringify(p)
  }
}

/**
 * Review fix (P11): while a command's result is unknown (network error / 5xx), its requestId AND body are
 * frozen; the next submit of the same kind resends exactly that body, even if the form changed meanwhile,
 * so a late original can never overwrite a newer choice. A definite answer (2xx or 4xx) releases the latch.
 */
export interface Latched<T> { kind: string; requestId: string; body: T; uncertain: boolean }
export class CommandLatch {
  state: Latched<unknown> | null = null
  private readonly newId: () => string
  constructor(newId: () => string) { this.newId = newId }
  prepare<T>(kind: string, body: T): { requestId: string; body: T; replay: boolean } {
    const s = this.state
    if (s && s.kind === kind && s.uncertain) return { requestId: s.requestId, body: s.body as T, replay: true }
    this.state = { kind, requestId: this.newId(), body, uncertain: false }
    return { requestId: this.state.requestId, body, replay: false }
  }
  /** `status` is the HTTP status when known; undefined means no response (network/parse error). */
  settle(failed: boolean, status?: number): void {
    if (!failed || (status !== undefined && status < 500)) { this.state = null; return }
    if (this.state) this.state.uncertain = true
  }
  blocking(kind: string): boolean { return !!this.state && this.state.kind === kind && this.state.uncertain }
}
