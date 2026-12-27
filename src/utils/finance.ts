import { tr } from '../i18n/text.ts'
import type { CarrierType, InvoiceProfileWrite, InvoiceProfile } from '../api/finance'

/** Mirrors InvoiceRules (expanded checksum divisible by 5, including the seventh-digit exception). Hint only. */
export function taxIdValid(value: string): boolean {
 if (!/^[0-9]{8}$/.test(value)) return false
 const sum = [1, 2, 1, 2, 1, 2, 4, 1].reduce((total, weight, i) => {
  const n = Number(value[i]) * weight; return total + Math.floor(n / 10) + n % 10
 }, 0)
 return sum % 5 === 0 || (value[6] === '7' && (sum + 1) % 5 === 0)
}
export const carrierHints: Record<CarrierType, string> = {
 NONE: '不使用載具，載具編號留空。', MOBILE: '/ 加 7 碼大寫英數或 +、-、.（例如 /ABC1234）。',
 CITIZEN: '2 個大寫英文字母加 14 位數字。', MEMBER: '只能使用目前登入的本人會員編號，系統自動填入。'
}
export function carrierValid(type: string, value: string | null, customerId?: string): boolean {
 if (type === 'NONE') return !value
 if (type === 'MOBILE') return /^\/[0-9A-Z+\-.]{7}$/.test(value || '')
 if (type === 'CITIZEN') return /^[A-Z]{2}[0-9]{14}$/.test(value || '')
 if (type === 'MEMBER') return /^[A-Za-z0-9_-]{1,64}$/.test(value || '') && (customerId === undefined || value === customerId)
 return false
}
export function invoiceDraft(p?:InvoiceProfile):InvoiceProfileWrite {
 const type=p?.type ?? 'PERSONAL'
 const carrierType=type==='PERSONAL' ? p?.carrierType ?? 'NONE' : 'NONE'
 return {expectedVersion:p?.version ?? 0,type,carrierType,
  carrierId:carrierType==='NONE'?null:p?.carrierId ?? null,
  taxId:type==='COMPANY'?p?.taxId ?? null:null,companyName:type==='COMPANY'?p?.companyName ?? null:null,
  donationCode:type==='DONATION'?p?.donationCode ?? null:null}
}

export function profileError(p: InvoiceProfileWrite, owner: string): string {
 if (!['PERSONAL', 'COMPANY', 'DONATION'].includes(p.type) || !carrierValid(p.carrierType, p.carrierId, owner)) return tr('請核對發票類型與載具格式。')
 if (p.type === 'COMPANY' && (!taxIdValid(p.taxId || '') || !p.companyName?.trim() || p.companyName.length > 120 || p.carrierType !== 'NONE' || !!p.donationCode)) return tr('公司類型需有效 8 碼統編與公司抬頭，不可使用載具或捐贈碼。')
 if (p.type !== 'COMPANY' && (p.taxId || p.companyName)) return tr('非公司類型請清空統編與公司抬頭。')
 if (p.type === 'DONATION' && (!/^[0-9]{3,7}$/.test(p.donationCode || '') || p.carrierType !== 'NONE')) return tr('捐贈碼需 3–7 位數字，不可混用載具。')
 if (p.type !== 'DONATION' && p.donationCode) return tr('非捐贈類型請清空捐贈碼。')
 return ''
}
export function financeStatus(value: string): string {
 return tr(({ DRAFT: '草稿', CLOSED: '已結案', MATCHED: '金額相符', AMOUNT_MISMATCH: '金額不符', MISSING_IN_STATEMENT: '對帳單缺漏', MISSING_IN_SYSTEM: '系統缺漏', OPEN: '待處理', RESOLVED: '已處理', ISSUED: '已開立', VOIDED: '已作廢', PICKING: '揀貨中', SHIPPED: '已出貨（模擬）', CANCELLED: '已取消', DAMAGED: '毀損', LOST: '遺失', RETURNED: '退回', ADDRESS: '地址問題', OTHER: '其他', READY: '可出貨', WAITING: '準備中', DELIVERED: '已送達（模擬）', MERGED: '已合併' } as Record<string, string>)[value] || value)
}
export const CSV_LIMIT = 1048576
export const CSV_HEADER = 'transaction_id,amount_twd,fee_twd,settled_at'
export function csvTextError(csv: string): string {
 if (csv.length > CSV_LIMIT || new TextEncoder().encode(csv).length > CSV_LIMIT) return tr('CSV 不可超過 1 MB。')
 const lines = csv.split(/\r?\n/); if (lines[lines.length - 1] === '') lines.pop()
 if (lines[0] !== CSV_HEADER) return tr('CSV 首列須為 {header}（UTF-8，無 BOM）。', { header: CSV_HEADER })
 if (lines.length > 5001) return tr('CSV 不可超過 5,000 筆資料。')
 return ''
}
/** Check size and extension BEFORE reading; MIME varies by browser/OS. Reject invalid UTF-8 rather than replacing bytes. */
export async function readStatementFile(file: Pick<File, 'name' | 'size' | 'arrayBuffer'>): Promise<string> {
 if (!/\.csv$/i.test(file.name)) throw new Error(tr('請選擇 .csv 檔案。'))
 if (file.size <= 0 || file.size > CSV_LIMIT) throw new Error(tr('CSV 檔案須為 1 byte 至 1 MB。'))
 const buffer = await file.arrayBuffer()
 if (buffer.byteLength > CSV_LIMIT) throw new Error(tr('CSV 不可超過 1 MB。'))
 const csv = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(buffer)
 const error = csvTextError(csv); if (error) throw new Error(error)
 return csv
}
/** Inputs explicitly use Taipei time; backend periods are [from,to), at most 366 days. */
export function financePeriod(from: string, to: string): { from: string; to: string } {
 const a = from + ':00+08:00', b = to + ':00+08:00', duration = +new Date(b) - +new Date(a)
 if (!Number.isFinite(duration) || duration <= 0 || duration > 366 * 86400000) throw new Error(tr('期間需遞增且不超過 366 天（起含迄不含，台北時間）。'))
 return { from: a, to: b }
}
export const uuidValid = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)
