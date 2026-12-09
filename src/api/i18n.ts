import api from './api'
import { parseRateJson, type ReferenceCurrency } from '@/utils/i18n'
export interface Translation { locale: 'en' | 'ja'; title: string | null; description: string | null; specNote: string | null; name: string | null; version: number }
export interface TranslationWrite { requestId: string; expectedVersion: number; title?: string; description?: string; specNote?: string; name?: string }
export const translations = async (kind: 'products' | 'masters', id: string) => (await api.get<unknown, {data: Translation[]}>(`/admin/${kind}/${encodeURIComponent(id)}/translations`)).data
export const saveTranslation = async (kind: 'products' | 'masters', id: string, locale: 'en' | 'ja', body: TranslationWrite) => (await api.put<unknown, {data: {translation: Translation; replayed: boolean}}>(`/admin/${kind}/${encodeURIComponent(id)}/translations/${locale}`, body)).data
export interface Rate { currency: ReferenceCurrency; twdPerUnit: string; effectiveAt: string; rateId: string; source?: string; sourceUrl?: string | null }
export interface PublicRates { base: 'TWD'; rates: Rate[]; notice: string; rounding: {USD: number; JPY: number} }
export interface RateHistory { id: string; currency: ReferenceCurrency; twdPerUnit: string; previousTwdPerUnit: string | null; effectiveAt: string; note: string; createdBy: number; createdAt: string; scheduled: boolean }
export interface AdminRates { current: Rate[]; history: {items: RateHistory[]; page: number; pageSize: number; total: number} }
export interface RateWrite { requestId: string; currency: ReferenceCurrency; twdPerUnit: string; effectiveAt?: string; note: string; confirmLargeChange: boolean }
export async function publicRates(): Promise<PublicRates> {
 const response = await fetch('/api/catalog/exchange-rates', {credentials: 'same-origin'})
 const body = parseRateJson(await response.text()) as {code: number; data: PublicRates}
 if (!response.ok || body.code !== 0) throw new Error('Exchange rates unavailable')
 return body.data
}
// Custom response transform preserves the original decimal rate token as a string.
const exactJson = { transformResponse: [(text: string) => parseRateJson(text)] }
export const adminRates = async (page: number) => (await api.get<unknown, {data: AdminRates}>('/admin/exchange-rates', {...exactJson, params: {page, pageSize: 20}})).data
export const saveRate = async (body: RateWrite) => (await api.post<unknown, {data: {rate: RateHistory; replayed: boolean}}>('/admin/exchange-rates', body, exactJson)).data
