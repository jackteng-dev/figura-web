import { uiLocale, tr } from '../i18n/text.ts'
import type { Adjust, TierWrite } from '../api/loyalty'

export const accountLabel = (account: string) => account === 'POINTS' ? tr('點數') : account === 'CREDIT' ? tr('購物金') : account
export function ledgerKindLabel(kind: string): string {
  return tr(({ EARN: '消費回饋', REDEEM: '結帳折抵', RELEASE: '取消／逾時歸還', RESTORE: '退款歸還', CLAWBACK: '退款收回回饋', EXPIRE: '到期扣除', BIRTHDAY: '生日禮', REFERRAL: '推薦獎勵', ADJUST: '人工調整' } as Record<string, string>)[kind] || kind)
}
export const tierReasonLabel = (reason: string) => tr(({ UPGRADE: '升級', DOWNGRADE: '降級', RENEW: '續級' } as Record<string, string>)[reason] || reason)
/** Only limits the input request. Redemption, allocation and totals always come from the server quote. */
export function clampRedemption(value: unknown, balance: number): number {
  const n = Number(value), max = Math.min(99999999, Math.max(0, Number.isFinite(balance) ? Math.floor(balance) : 0))
  return Number.isFinite(n) ? Math.min(max, Math.max(0, Math.floor(n))) : 0
}
export function tierProgress(spendTwd: number, nextTierGapTwd: number): number {
  const spend = Math.max(0, spendTwd), gap = Math.max(0, nextTierGapTwd)
  if (!Number.isFinite(spend + gap)) return 0
  return spend + gap === 0 ? 100 : Math.min(100, Math.max(0, Math.round(spend / (spend + gap) * 100)))
}
export function loyaltyTime(value: string | null): string {
  if (!value) return '—'
  // SQL timestamp values in tierHistory can be returned without an offset.
  const d = new Date(/(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? value : value.replace(' ', 'T') + '+08:00')
  return Number.isFinite(+d) ? new Intl.DateTimeFormat(uiLocale(), { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Taipei' }).format(d) : '—'
}
export function adjustmentError(body: Pick<Adjust, 'account' | 'delta' | 'reason'>): string {
  if (!['POINTS', 'CREDIT'].includes(body.account)) return tr('請選擇點數或購物金。')
  if (!Number.isInteger(body.delta) || body.delta === 0 || Math.abs(body.delta) > 1000000) return tr('調整量需為非零整數，範圍 −1,000,000 至 1,000,000。')
  if (!body.reason.trim() || body.reason.length > 500) return tr('請填寫 1–500 字的調整原因。')
  return ''
}
export function tierWriteError(body: TierWrite): string {
  if (!/^[A-Z][A-Z0-9_]{1,23}$/.test(body.code) || !body.name.trim() || body.name.length > 40) return tr('等級代碼需為 2–24 碼大寫英數或底線、英文字母開頭；名稱需為 1–40 字。')
  const ranges: [number, number, number][] = [[body.rank, 0, 100], [body.thresholdTwd, 0, Number.MAX_SAFE_INTEGER], [body.pointRateBp, 0, 2000], [body.birthdayPoints, 0, 100000]]
  if (ranges.some(([v, min, max]) => !Number.isSafeInteger(v) || v < min || v > max)) return tr('請核對整數欄位：順位 0–100、門檻非負、回饋基點 0–2000、生日點數 0–100000。')
  if ((body.benefits?.length || 0) > 500) return tr('權益說明最多 500 字。')
  return ''
}
export function loyaltyFailure(e: unknown): string {
  const err = e as { response?: { data?: { message?: string }; status?: number }; message?: string }
  return err.response?.data?.message || err.message || tr('暫時無法連線，請稍後重試。')
}
export const loyaltyStatus = (e: unknown) => (e as { response?: { status?: number }; status?: number }).response?.status || (e as { status?: number }).status
/** V36 permissions share one adminRouter; only these read permissions represent navigation pages. */
export function loyaltyAdminPath(code: string, fallback: string): string {
  if (code.startsWith('members.') || code.startsWith('tiers.')) return ({ 'members.list': '/admin/members', 'tiers.list': '/admin/member-tiers', 'members.segments': '/admin/members/segments' } as Record<string, string>)[code] || ''
  return fallback
}
