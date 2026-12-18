import { reactive } from 'vue'

/**
 * API maintenance read-only mode (figura-api item B): writes answer 503 with errorCode MAINTENANCE_READ_ONLY.
 * The banner and the disabled admin forms last until the next probe window: at most 60 seconds (or the server's shorter
 * Retry-After), because the CD usually switches read-only off well before its TTL. A write that succeeds clears it at once.
 */
export const MAINTENANCE_CODE = 'MAINTENANCE_READ_ONLY'
export const MAX_DISPLAY_SECONDS = 60
export const maintenance = reactive({ active: false, until: 0 })
let timer: ReturnType<typeof setTimeout> | undefined

export function isMaintenance(status: number | undefined, body: unknown): boolean {
  return status === 503 && !!body && typeof body === 'object' && (body as { errorCode?: unknown }).errorCode === MAINTENANCE_CODE
}
/** Seconds to keep the read-only state: the shorter Retry-After (body or header), capped to the probe window; 0 means "now". */
export function displaySeconds(body: unknown, header?: string | null): number {
  const values = [Number((body as { data?: { retryAfterSeconds?: unknown } } | undefined)?.data?.retryAfterSeconds), header == null || header === '' ? NaN : Number(header)]
    .filter(v => Number.isFinite(v) && v >= 0)
  const seconds = values.length ? Math.min(...values) : MAX_DISPLAY_SECONDS
  return Math.min(MAX_DISPLAY_SECONDS, Math.max(0, Math.ceil(seconds)))
}
/** Error raised for a write refused by maintenance (by the API, or locally while the banner is shown). */
export class MaintenanceError extends Error {
  readonly maintenance = true
  constructor(message = 'MAINTENANCE_READ_ONLY') { super(message) }
}
/** True for any error that means "refused for maintenance": route guards must keep the session for these. */
export function isMaintenanceError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const e = error as { maintenance?: unknown; errorCode?: unknown; response?: { status?: number; data?: unknown } }
  return e.maintenance === true || e.errorCode === MAINTENANCE_CODE || isMaintenance(e.response?.status, e.response?.data)
}
/** While the banner is shown, writes are refused locally (no request), which keeps every submit button inert without blocking reads. */
export function writeBlocked(method: string | undefined): boolean {
  return maintenance.active && !['GET', 'HEAD', 'OPTIONS'].includes((method || 'GET').toUpperCase())
}
export function noteMaintenance(body: unknown, header?: string | null): void {
  const seconds = displaySeconds(body, header)
  if (seconds === 0) { clearMaintenance(); return }
  maintenance.active = true
  maintenance.until = Date.now() + seconds * 1000
  if (timer) clearTimeout(timer)
  timer = setTimeout(clearMaintenance, seconds * 1000)
}
export function clearMaintenance(): void {
  if (timer) clearTimeout(timer)
  timer = undefined
  maintenance.active = false
  maintenance.until = 0
}
/** Call after a successful write: the API accepted it, so read-only is over. */
export function noteWriteSucceeded(method: string | undefined): void {
  if (maintenance.active && !['GET', 'HEAD', 'OPTIONS'].includes((method || 'GET').toUpperCase())) clearMaintenance()
}
