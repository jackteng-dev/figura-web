import api from './api'
import type { importTypes } from '@/utils/imports'

export type ImportType = keyof typeof importTypes
export interface Page<T> { items: T[]; page: number; pageSize: number; total: number; note?: string }
export interface ImportJob {
 id: string; type: ImportType; status: string; fileName: string; rowCount: number; validCount: number; doneCount: number; failedCount: number
 duplicateOfJobId: string | null; version: number; createdAt: string; completedAt: string | null; note: string
}
export interface ImportRow { rowNo: number; status: string; currentValues: unknown; newValues: unknown; currentError?: string; error: string | null; resultRef: unknown }
export interface Applied { current: ImportJob; replayed: boolean }
export interface Cancel { requestId: string; expectedVersion: number }
export interface Confirm extends Cancel { acknowledgeDuplicate: boolean }
export const reportNames = { repurchase: '回購', conversion: '結帳轉換', promotions: '促銷', preorders: '預購', refunds: '退款', 'supplier-lead-time': '供應交期' } as const
export type ReportName = keyof typeof reportNames
export type ExportKind = 'products' | 'inventory' | 'orders' | 'promotion-redemptions'
export interface Period { from: string; to: string }
export interface BusinessReport extends Period { rows: Record<string, unknown>[]; columns: string[]; note: string }
const base = '/admin/imports'
const path = (id: string) => base + '/' + encodeURIComponent(id)
const get = async <T>(url: string, params?: object) => (await api.get<unknown, { data: T }>(url, { params })).data
export const importJobs = (page = 1) => get<Page<ImportJob>>(base, { page })
export const importJob = (id: string) => get<ImportJob>(path(id))
export const importRows = (id: string, page = 1, status?: string) => get<Page<ImportRow>>(path(id) + '/rows', { page, status })
/** Rebuild only the multipart envelope on retry; retain the original File, type and requestId. Let axios set the boundary. */
export async function uploadImport(file: File, type: ImportType, requestId: string): Promise<Applied> {
 const body = new FormData(); body.append('file', file); body.append('type', type); body.append('requestId', requestId)
 return (await api.post<unknown, { data: Applied }>(base, body)).data
}
export const confirmImport = async (id: string, body: Confirm) => (await api.post<unknown, { data: Applied }>(path(id) + '/confirm', body)).data
export const cancelImport = async (id: string, body: Cancel) => (await api.post<unknown, { data: Applied }>(path(id) + '/cancel', body)).data
export const importTemplateUrl = (type: ImportType) => '/api' + base + '/templates/' + type + '.csv'
export const importErrorsUrl = (id: string) => '/api' + path(id) + '/errors.csv'
export const businessReport = (name: ReportName, period: Period) => get<BusinessReport>('/admin/reports/' + name, period)
export const businessReportCsvUrl = (name: ReportName, period: Period) => '/api/admin/reports/' + name + '.csv?' + new URLSearchParams({ ...period })
export const commerceExportUrl = (kind: ExportKind, period?: Period) => '/api/admin/exports/' + kind + '.csv' + (period ? '?' + new URLSearchParams({ ...period }) : '')
