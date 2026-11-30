// Callback credentials and provider email never enter browser storage or registration URLs.
let registrationEmail = ''
export function offerRegistrationEmail(email: string | null) { registrationEmail = typeof email === 'string' ? email : '' }
export function takeRegistrationEmail() { const email = registrationEmail; registrationEmail = ''; return email }
const attempted = new Set<string>()
export function claimCallback(state: string): boolean {
  if (attempted.has(state)) return false
  attempted.add(state)
  return true
}
