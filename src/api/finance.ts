import api from './api'
import { customerRequest } from './customer'

/** V37：金額為整數 TWD；所有文件均為模擬。Map 回應由 FinanceSupport.camel 轉換。 */
export interface MockDocument { mock: true; label: string }
export interface Applied<T> extends MockDocument { current: T; replayed: boolean }
export interface VersionCommand { requestId: string; expectedVersion: number }
export interface ReasonCommand extends VersionCommand { note: string }
export type Provider = 'MOCK' | 'ECPAY_TEST'
export type OrderKind = 'STOCK' | 'PREORDER'
export type InvoiceType = 'PERSONAL' | 'COMPANY' | 'DONATION'
export type CarrierType = 'NONE' | 'MOBILE' | 'CITIZEN' | 'MEMBER'
export interface InvoiceProfileWrite {
 expectedVersion: number; type: InvoiceType; carrierType: CarrierType; carrierId: string | null
 taxId: string | null; companyName: string | null; donationCode: string | null
}
export interface InvoiceProfile extends MockDocument {
 writable?: boolean
 type: InvoiceType; carrierType: CarrierType; version: number; carrierId?: string | null
 taxId?: string | null; companyName?: string | null; donationCode?: string | null
}
export interface Allowance extends MockDocument { id: string; invoiceId?: string; amountTwd: number; note?: string; createdAt: string; provider: 'MOCK' }
export interface CustomerInvoice extends MockDocument {
 id: string; orderKind: OrderKind; orderId: string; buyerSnapshot: Omit<InvoiceProfile, 'mock' | 'label'>; amountTwd: number; taxTwd: number
 number: string; status: 'ISSUED' | 'VOIDED'; issuedAt: string; voidedAt: string | null; provider: 'MOCK'
 allowanceTwd: number; version: number; allowances: Allowance[]
}
export interface Invoice extends CustomerInvoice { customerId: string; voidReason: string | null; refundProcessed: boolean }
export interface FinanceAudit {
 requestId: string; targetId: string; actorId: number | null; actorUsername: string; action: string
 fingerprint: string; beforeVersion: number | null; afterVersion: number; note: string; createdAt: string
}
export type ReconStatus = 'MATCHED' | 'AMOUNT_MISMATCH' | 'MISSING_IN_STATEMENT' | 'MISSING_IN_SYSTEM'
export interface ReconItem extends MockDocument {
 id: string; batchId: string; source: OrderKind | null; paymentId: string | null; orderId: string | null
 transactionId: string; systemTwd: number | null; statementTwd: number | null; feeTwd: number; settledAt: string | null
 status: ReconStatus; resolution: 'OPEN' | 'RESOLVED'; note: string | null; resolvedBy: number | null; resolvedAt: string | null; version: number
}
export interface ReconBatch extends MockDocument {
 id: string; provider: Provider; fromAt: string; toAt: string; status: 'DRAFT' | 'CLOSED'; statementImported: boolean
 systemCount: number; systemTwd: number; statementCount: number; statementTwd: number; feeTwd: number
 createdBy: number; version: number; createdAt: string; closedAt: string | null
}
export interface ReconDetail extends ReconBatch { items: ReconItem[]; audit: FinanceAudit[] }
export interface FinanceSummary { provider: Provider | 'REAL'; receiptsTwd: number; refundsTwd: number; feesTwd: number; netTwd: number; mock: boolean; label: string }
export interface ReconCreate { requestId: string; provider: Provider; from: string; to: string }
export interface StatementCommand extends VersionCommand { csv: string }
export interface IssueCommand { requestId: string; orderKind: OrderKind; orderId: string }
export interface AllowanceCommand extends ReasonCommand { amountTwd: number }
export interface InvoiceQuery { status?: 'ISSUED' | 'VOIDED'; from?: string; to?: string; q?: string }
const recon = (id: string) => '/admin/finance/recon-batches/' + encodeURIComponent(id)
const invoice = (id: string) => '/admin/finance/invoices/' + encodeURIComponent(id)
export const invoiceProfile = () => customerRequest<InvoiceProfile>('/invoice-profile')
// Profile DTO explicitly rejects requestId; optimistic concurrency only.
export const saveInvoiceProfile = (body: InvoiceProfileWrite) => customerRequest<InvoiceProfile>('/invoice-profile', 'PUT', body)
export const myInvoices = () => customerRequest<CustomerInvoice[]>('/invoices')
export const reconBatches = async () => (await api.get<unknown, { data: ReconBatch[] }>('/admin/finance/recon-batches')).data
export const reconDetail = async (id: string) => (await api.get<unknown, { data: ReconDetail }>(recon(id))).data
export const createRecon = async (body: ReconCreate) => (await api.post<unknown, { data: Applied<ReconDetail> }>('/admin/finance/recon-batches', body)).data
export const importStatement = async (id: string, body: StatementCommand) => (await api.post<unknown, { data: Applied<ReconDetail> }>(recon(id) + '/statement', body)).data
export const resolveRecon = async (id: string, body: ReasonCommand) => (await api.post<unknown, { data: Applied<ReconItem> }>('/admin/finance/recon-items/' + encodeURIComponent(id) + '/resolve', body)).data
export const closeRecon = async (id: string, body: VersionCommand) => (await api.post<unknown, { data: Applied<ReconDetail> }>(recon(id) + '/close', body)).data
export const reconExportUrl = (id: string) => '/api' + recon(id) + '/export.csv'
export const financeSummary = async (from: string, to: string) => (await api.get<unknown, { data: FinanceSummary[] }>('/admin/finance/summary', { params: { from, to } })).data
export const invoices = async (params: InvoiceQuery = {}) => (await api.get<unknown, { data: Invoice[] }>('/admin/finance/invoices', { params })).data
export const invoiceDetail = async (id: string) => (await api.get<unknown, { data: Invoice }>(invoice(id))).data
export const issueInvoice = async (body: IssueCommand) => (await api.post<unknown, { data: Applied<Invoice> }>('/admin/finance/invoices/issue', body)).data
export const voidInvoice = async (id: string, body: ReasonCommand) => (await api.post<unknown, { data: Applied<Invoice> }>(invoice(id) + '/void', body)).data
export const allowInvoice = async (id: string, body: AllowanceCommand) => (await api.post<unknown, { data: Applied<Invoice> }>(invoice(id) + '/allowances', body)).data
