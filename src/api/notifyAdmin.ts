import api from './api'
import type { Identity } from './notify'
export interface PushDelivery {
  id: string; outbox_id: string; device_id: string; status: 'PENDING' | 'SENT' | 'FAILED' | 'DEAD' | 'SKIPPED'
  attempts: number; next_attempt_at: string | null; provider: string | null; error: string | null; sent_at: string | null; created_at: string
}
export const pushDeliveries = async (page = 1) => (await api.get<unknown, { data: PushDelivery[] }>('/admin/push-deliveries', { params: { page, pageSize: 20 } })).data
export const staffIdentities = async (customer: string) => (await api.get<unknown, { data: Identity[] }>('/admin/customers/' + encodeURIComponent(customer) + '/identities')).data
