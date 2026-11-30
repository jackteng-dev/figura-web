// Callback credentials and provider email never enter browser storage or registration URLs.
let registrationEmail = ''
export function offerRegistrationEmail(email: string | null) { registrationEmail = typeof email === 'string' ? email : '' }
export function takeRegistrationEmail() { const email = registrationEmail; registrationEmail = ''; return email }
// Login identifier handed from registration to the login page in memory only (never in the URL).
let loginIdentifier = ''
export function offerLoginIdentifier(value: string) { loginIdentifier = value }
export function takeLoginIdentifier() { const value = loginIdentifier; loginIdentifier = ''; return value }
const attempted = new Set<string>()
export function claimCallback(state: string): boolean {
  if (attempted.has(state)) return false
  attempted.add(state)
  return true
}
