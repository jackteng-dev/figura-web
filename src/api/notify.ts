import { customerRequest } from './customer'
export interface PushDevice { id: string; kind: 'WEB_PUSH' | 'FCM'; endpoint: string; label: string; enabled: boolean; createdAt: string; lastSeenAt: string | null }
export interface PushRegistration { requestId: string; kind: 'WEB_PUSH'; endpoint: string; p256dh: string; auth: string; label: string }
export interface Identity { provider: string; linked_at: string }
export interface OidcResult { status: 'LOGGED_IN' | 'UNLINKED' | 'LINKED' | 'MFA_REQUIRED'; returnTo: string; email: string | null; mfaRequired?: boolean; challenge?: string }
export const notificationUnread = () => customerRequest<{ unread: number }>('/notifications/unread-count')
export const readAllNotifications = (body: { requestId: string; before: string }) => customerRequest<{ updated: number; unread: number }>('/notifications/read-all', 'POST', body)
export const pushDevices = () => customerRequest<PushDevice[]>('/push-devices')
export const pushConfig = () => customerRequest<{ enabled: boolean; publicKey?: string; delivery?: 'MOCK' | 'REAL' }>('/push/config')
export const registerPushDevice = (body: PushRegistration) => customerRequest<PushDevice>('/push-devices', 'POST', body)
export const removePushDevice = (id: string) => customerRequest<void>('/push-devices/' + encodeURIComponent(id), 'DELETE')
export const oidcProviders = () => customerRequest<string[]>('/auth/oidc/providers')
export const startOidc = (provider: string, intent: 'LOGIN' | 'LINK', returnTo: string) => customerRequest<{ authorizationUrl: string }>('/auth/oidc/' + encodeURIComponent(provider) + '/start', 'POST', { intent, returnTo }, { retry: false })
// The code and state are one-use. Never enter the CSRF/session retry paths.
export const completeOidc = (provider: string, code: string, state: string) => customerRequest<OidcResult>('/auth/oidc/' + encodeURIComponent(provider) + '/callback?' + new URLSearchParams({ code, state }), 'GET', undefined, { retry: false })
export const customerIdentities = () => customerRequest<Identity[]>('/identities')
export const reauthCustomer = (password: string) => customerRequest<void>('/auth/reauth', 'POST', { password })
export const unlinkIdentity = (provider: string) => customerRequest<void>('/identities/' + encodeURIComponent(provider), 'DELETE')
