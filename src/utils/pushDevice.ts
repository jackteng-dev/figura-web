/**
 * Remembers which push device record belongs to THIS browser, per member, so logout can disable exactly it
 * (figura-api: POST /customer/auth/logout {pushDeviceIds}). Only the server-issued device ID is stored, never the
 * subscription endpoint or keys. Storage failures are ignored: logout still works, the device just stays registered.
 */
const key = (customerId: string) => 'figura.pushDevice.' + customerId
export function rememberPushDevice(customerId: string, deviceId: string): void {
  try { localStorage.setItem(key(customerId), deviceId) } catch { /* storage unavailable */ }
}
export function pushDeviceFor(customerId: string | undefined | null): string | null {
  if (!customerId) return null
  try { const v = localStorage.getItem(key(customerId)); return v && /^[0-9a-f-]{36}$/.test(v) ? v : null } catch { return null }
}
export function forgetPushDevice(customerId: string | undefined | null, deviceId?: string): void {
  if (!customerId) return
  try { if (!deviceId || localStorage.getItem(key(customerId)) === deviceId) localStorage.removeItem(key(customerId)) } catch { /* ignore */ }
}
