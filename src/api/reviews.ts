import { tr } from '../i18n/text.ts'
import { localeUrl } from '@/i18n'
import type { LocalizedContent } from '@/utils/i18n'
import api from './api'
import { customerRequest } from './customer'

/** Commerce V3 Phase 5 — API contract §6. Public reads never enter the staff interceptor. */
export type ReviewStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'HIDDEN' | 'DELETED'
export type ReportReason = 'SPAM' | 'ABUSE' | 'INAPPROPRIATE' | 'OTHER'
export type RecommendationReason = 'SAME_WORK' | 'SAME_BRAND' | 'SAME_CATEGORY' | 'BOUGHT_TOGETHER' | 'RECENTLY_VIEWED' | string
export interface ReviewImage { position: number; width: number; height: number; url: string }
export interface PublicReview {
  id: string; rating: number; title: string; body: string; displayName: string; purchased: boolean
  isDemo: boolean; demoLabel: string | null; helpfulCount: number; replyLabel: string | null; replyBody: string | null; replyAt: string | null
  images: ReviewImage[]; version: number
}
export interface OwnReview { id: string; productId: string; rating: number; title: string; body: string; status: ReviewStatus; version: number; images: ReviewImage[] }
export interface RatingSummary { average: number | null; stars: Record<string, number>; total: number }
export interface Applied { id: string; status: ReviewStatus; version: number; replayed: boolean }
export interface Card extends LocalizedContent { productId: string; title: string; reason: RecommendationReason }
export interface CalendarEvent extends LocalizedContent {
  thumbnailUrl?: string
  type: 'RELEASE' | 'PREORDER_DEADLINE' | 'PREORDER_ARRIVAL' | string; id: string; productId: string | null; title: string
  start: string | null; end: string | null; allDay: boolean; monthOnly: boolean; month: string | null; estimated: boolean
}
export interface HomeSections { bestSellers: Card[]; newProducts: Card[]; upcoming: CalendarEvent[]; salesNote: string }
export interface ReviewWrite { requestId: string; expectedVersion: number; rating: number; title: string; body: string }
export interface Command { requestId: string; expectedVersion: number }

async function publicGet<T>(path: string): Promise<T> {
  const response = await fetch(localeUrl('/api/catalog' + path), { credentials: 'same-origin' })
  const result = await response.json().catch(() => ({}))
  if (!response.ok || result.code !== 0) throw new Error(result.message || tr('資料暫時無法載入，請稍後重試。'))
  return result.data
}
const id = (value: string) => encodeURIComponent(value)
export const productReviews = (product: string, page = 1) => publicGet<PublicReview[]>(`/products/${id(product)}/reviews?page=${page}`)
export const recommendations = (product: string) => publicGet<Card[]>(`/products/${id(product)}/recommendations`)
export const homeSections = () => publicGet<HomeSections>('/home-sections')
export const calendarEvents = (from: string, months: number) => publicGet<CalendarEvent[]>(`/calendar?from=${id(from)}&months=${months}`)
export const publicIcsUrl = (from: string, months: number) => localeUrl(`/api/catalog/calendar.ics?from=${id(from)}&months=${months}`)
export const privateIcsUrl = (from: string, months: number) => `/api/customer/calendar.ics?from=${id(from)}&months=${months}`

export const ownReviews = () => customerRequest<OwnReview[]>('/reviews')
export const writeReview = (product: string, body: ReviewWrite) => customerRequest<Applied>(`/reviews/products/${id(product)}`, 'PUT', body)
export const deleteReview = (review: string, body: Command) => customerRequest<Applied>(`/reviews/${id(review)}`, 'DELETE', body)
export function uploadReviewImage(review: string, command: Command, file: File) {
  const form = new FormData()
  form.append('command', new Blob([JSON.stringify(command)], { type: 'application/json' }))
  form.append('file', file)
  return customerRequest<Applied>(`/reviews/${id(review)}/images`, 'POST', form)
}
export const deleteReviewImage = (review: string, position: number, body: Command) => customerRequest<Applied>(`/reviews/${id(review)}/images/${position}`, 'DELETE', body)
export const voteReview = (review: string, body: Command & { helpful: boolean }) => customerRequest<Applied>(`/reviews/${id(review)}/vote`, 'PUT', body)
export const reportReview = (review: string, body: Command & { reason: ReportReason; note: string }) => customerRequest<Applied>(`/reviews/${id(review)}/reports`, 'POST', body)
export const recordBrowsing = (product: string) => customerRequest<void>(`/browsing/${id(product)}`, 'POST')
export const browsing = () => customerRequest<Card[]>(localeUrl('/api/customer/browsing').replace('/api/customer', ''))
export const clearBrowsing = () => customerRequest<void>('/browsing', 'DELETE')
export const personalization = () => customerRequest<{ enabled: boolean }>('/personalization')
export const setPersonalization = (enabled: boolean) => customerRequest<{ enabled: boolean }>('/personalization', 'PUT', { enabled })

// Staff: rows come from JdbcTemplate with SQL column names.
export interface StaffReview {
  id: string; product_id: string; rating: number; title: string; body: string; status: ReviewStatus; is_demo: boolean | number
  helpful_count: number; report_open_count: number; reply_body: string | null; version: number; created_at: string
}
export interface StaffAudit { request_id: string; action: string; before_status: string; after_status: string; before_version: number; after_version: number; created_at: string }
export interface StaffReviewDetail extends StaffReview { images: ReviewImage[]; audit: StaffAudit[] }
export interface StaffReport { id: string; review_id: string; reason: ReportReason; note: string; status: 'OPEN' | 'DISMISS' | 'HIDE'; created_at: string; handled_at: string | null }
export const staffReviews = async (status?: ReviewStatus) => (await api.get<unknown, { data: StaffReview[] }>('/admin/reviews', { params: { status } })).data
export const staffReview = async (review: string) => (await api.get<unknown, { data: StaffReviewDetail }>('/admin/reviews/' + id(review))).data
export const staffReports = async () => (await api.get<unknown, { data: StaffReport[] }>('/admin/review-reports')).data
export const moderateReview = async (review: string, body: Command & { status: 'APPROVED' | 'REJECTED' | 'HIDDEN' }) => (await api.post<unknown, { data: Applied }>(`/admin/reviews/${id(review)}/moderation`, body)).data
export const replyReview = async (review: string, body: Command & { body: string }) => (await api.put<unknown, { data: Applied }>(`/admin/reviews/${id(review)}/reply`, body)).data
export const handleReport = async (review: string, report: string, body: Command & { action: 'DISMISS' | 'HIDE' }) => (await api.post<unknown, { data: Applied }>(`/admin/reviews/${id(review)}/reports/${id(report)}/handle`, body)).data
