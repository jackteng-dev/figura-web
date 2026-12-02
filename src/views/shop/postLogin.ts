// Shared post-login reconciliation (password and third-party login): merge the guest cart and favorites
// before leaving the login flow, so checkout/favorites see the same state either way.
import { guestLines, mergeGuestCart, reloadGuest } from './guestCart'
import { mergeGuestFavorites } from './useFavorites'
export async function reconcileGuestData(customerId: string | undefined) {
  reloadGuest()
  const hadGuest = guestLines.value.length > 0
  if (hadGuest && customerId) await mergeGuestCart(customerId).catch(() => null)
  await mergeGuestFavorites()
  return hadGuest
}
