import { tr } from '../i18n/text.ts'
import { navigation } from '@/utils/pageLoad'
import { clearCsrfToken, getCsrfToken } from '@/api/csrf'
import { MAINTENANCE_CODE, isMaintenance, noteMaintenance, noteWriteSucceeded, writeBlocked } from '@/utils/maintenance'
// email／phone／emailVerified 為 V19 新增；舊帳號（只有帳號名稱）可能為 null／false
/** 本人資料：會員 ID、Email、手機與驗證狀態（沒有帳號名稱或暱稱）。 */
export interface CustomerView { id: string; createdAt: string; email: string | null; phone: string | null; emailVerified: boolean; sharedDemo?: boolean }
/** 台灣手機正規化為 09xxxxxxxx，規則與後端 CustomerPayloads.normalizePhone、App identity.dart 相同；不合法回傳 null。 */
export function normalizePhone(raw: string): string | null {
  let d = raw.replace(/[\s\-()]/g, '')
  if (d.startsWith('+886')) d = d.slice(4)
  else if (d.startsWith('886') && d.length === 12) d = d.slice(3)
  if (/^9\d{8}$/.test(d)) d = '0' + d
  return /^09\d{8}$/.test(d) ? d : null
}
export class CustomerApiError extends Error { constructor(public status: number, message: string, public errorCode?: string) { super(message) } }
let refreshing: Promise<boolean | 'maintenance'> | undefined
async function send(path: string, method: string, body?: unknown, csrfRetry = true): Promise<Response> {
  const headers: Record<string, string> = {}
  if (path === '/auth/demo') headers['X-Demo-Device'] = (body as {deviceId: string}).deviceId
  const multipart = body instanceof FormData
  if (body !== undefined && !multipart) headers['Content-Type'] = 'application/json'
  if (!['GET','HEAD','OPTIONS'].includes(method)) headers['X-XSRF-TOKEN'] = await getCsrfToken()
  const response = await fetch('/api/customer' + path, { method, credentials: 'same-origin', headers, body: multipart ? body : body === undefined ? undefined : JSON.stringify(body) })
  if (response.status === 403 && csrfRetry) {
    const result = await response.clone().json()
    if (result.errorCode === 'CSRF_INVALID') { clearCsrfToken(); return send(path, method, body, false) }
  }
  return response
}
export async function customerRequest<T>(path: string, method = 'GET', body?: unknown, options: { retry?: boolean } = {}): Promise<T> {
  const background = ['/me', '/notifications/unread-count', '/cart'].includes(path) || path.startsWith('/auth/')
  const done = method === 'GET' && !background ? navigation.read() : undefined
  try { return await request<T>(path, method, body, options) }
  finally { done?.() }
}
async function request<T>(path: string, method: string, body: unknown, options: { retry?: boolean }): Promise<T> {
  if (writeBlocked(method)) throw new CustomerApiError(503, tr('系統維護中，請稍後'), MAINTENANCE_CODE)
  let response = await send(path,method,body,options.retry !== false)
  if (options.retry !== false && response.status === 401 && !path.startsWith('/auth/')) {
    refreshing ??= send('/auth/refresh','POST').then(async r => {
      if (r.status === 503) { const b = await r.clone().json().catch(() => ({})); if (isMaintenance(r.status, b)) { noteMaintenance(b, r.headers.get('Retry-After')); return 'maintenance' as const } }
      if (r.ok) noteWriteSucceeded('POST')
      return r.ok
    }).finally(() => { refreshing = undefined })
    const refreshed = await refreshing
    // Refused for maintenance: keep the session and report maintenance, not "please log in".
    if (refreshed === 'maintenance') throw new CustomerApiError(503, tr('系統維護中，請稍後'), MAINTENANCE_CODE)
    if (refreshed) response = await send(path,method,body)
  }
  const result = await response.json()
  if (isMaintenance(response.status, result)) {
    noteMaintenance(result, response.headers.get('Retry-After'))
    throw new CustomerApiError(503, tr('系統維護中，請稍後'), result.errorCode)
  }
  if (!response.ok || result.code !== 0) throw new CustomerApiError(response.status,result.message || tr('操作失敗，請稍後再試'))
  noteWriteSucceeded(method)
  return result.data as T
}
export const loginDemoCustomer = (deviceId: string) => customerRequest<CustomerView>('/auth/demo', 'POST', {deviceId})
export const getCustomer = () => customerRequest<CustomerView>('/me')
export const registerCustomer = (data: {email:string;phone:string;password:string}) => customerRequest<CustomerView>('/auth/register','POST',data)
export const verifyEmail = (token: string) => customerRequest<CustomerView>('/auth/email/verify','POST',{token})
export const forgotPassword = (email: string) => customerRequest<void>('/auth/password/forgot','POST',{email})
export const resetPassword = (token: string, password: string) => customerRequest<void>('/auth/password/reset','POST',{token,password})
export const resendVerification = () => customerRequest<void>('/email/verification','POST')
/** 登入：`username` 為後端沿用的欄位名稱，內容是手機或 Email。 */
export const loginCustomer = (data: {username:string;password:string;deviceId:string;rememberMe:boolean}) => customerRequest<CustomerView>('/auth/login','POST',data)
/** Logout; also disables this browser's own push device record so it stops receiving this member's notifications. */
export const logoutCustomer = (pushDeviceId?: string | null) => customerRequest<void>('/auth/logout','POST',pushDeviceId?{pushDeviceIds:[pushDeviceId]}:undefined)
