import { tr } from '../i18n/text.ts'
import api from '@/api/api'
import { clearCsrfToken, getCsrfToken } from '@/api/csrf'
import { isMaintenance, noteMaintenance, noteWriteSucceeded } from '@/utils/maintenance'
import type { Page, PublicProduct } from '@/api/catalog'

export interface SearchResult { mode: 'SEMANTIC' | 'KEYWORD'; fallbackReason?: 'DISABLED' | 'UNAVAILABLE' | 'NOT_INDEXED' | 'RATE_LIMITED'; items: PublicProduct[] }
export interface Citation { slug: string; title: string; revision: number; excerpt: string }
export interface SupportResult { answered: boolean; answer?: string; citations: Citation[]; disclaimer: string; links?: { policies: string; support: string } }
export interface ImageResult { items: PublicProduct[]; note: string }
export interface DraftOutput { title: string; subtitle: string; description: string; specs: { name: string; value: string }[]; tags: string[]; missingFacts: string[] }
export interface Draft { id: string; requestId: string; actorId: number; actorUsername: string; productId: string | null; output: DraftOutput; model: string; createdAt: string }
export interface OpsResult { tool: string | null; params: Record<string, unknown>; data: unknown; summary: string | null; note: string }
export interface AiStatus { enabled: boolean; supportEnabled: boolean; imageSearchEnabled: boolean; indexWorkerEnabled: boolean; embedModel: string; chatModel: string; loopback: boolean; circuitOpen: boolean; coverage: { productEmbeddings: number; policyChunks: number; imageSignatures: number } }
export class AiPublicError extends Error { constructor(public status: number, message: string) { super(message) } }
/** Guest POSTs use the same CSRF handshake as customerRequest, without staff redirects/toasts. */
async function publicRequest<T>(path: string, body?: { question: string } | FormData, signal?: AbortSignal, retry = true): Promise<T> {
  const headers: Record<string, string> = {}
  if (body) headers['X-XSRF-TOKEN'] = await getCsrfToken()
  if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json'
  const response = await fetch('/api' + path, { method: body ? 'POST' : 'GET', credentials: 'same-origin', headers, body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined, signal })
  const result = await response.json().catch(() => ({}))
  if (retry && response.status === 403 && result.errorCode === 'CSRF_INVALID') {
    clearCsrfToken(); return publicRequest(path, body, signal, false)
  }
  if (isMaintenance(response.status, result)) { noteMaintenance(result, response.headers.get('Retry-After')); throw new AiPublicError(503, tr('系統維護中，請稍後')) }
  if (!response.ok || result.code !== 0) throw new AiPublicError(response.status, result.message || tr('功能暫時無法使用'))
  if (body) noteWriteSucceeded('POST')
  return result.data
}
export const semanticSearch = (q: string, limit = 24, signal?: AbortSignal) => publicRequest<SearchResult>('/catalog/semantic-search?' + new URLSearchParams({ q, limit: String(limit) }), undefined, signal)
export const askPolicy = (question: string, signal?: AbortSignal) => publicRequest<SupportResult>('/support/ai/ask', { question }, signal)
export const searchImage = (file: File, signal?: AbortSignal) => { const body = new FormData(); body.append('file', file); return publicRequest<ImageResult>('/catalog/image-search', body, signal) }
export const aiStatus = async () => (await api.get<any, { data: AiStatus }>('/admin/ai/status')).data
export const productDrafts = async (productId: string, page = 1) => (await api.get<any, { data: Page<Draft> }>('/admin/ai/product-drafts', { params: { productId, page } })).data
export const createProductDraft = async (body: { requestId: string; productId?: string; notes: string }) => (await api.post<any, { data: Draft }>('/admin/ai/product-drafts', body)).data
export const askOps = async (body: { requestId: string; question: string }) => (await api.post<any, { data: OpsResult }>('/admin/ai/ops-questions', body)).data
