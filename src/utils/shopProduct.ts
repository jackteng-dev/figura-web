/** Keep a purchasable selection only within the same product. Labels may change by locale. */
export function selectProductSku(product: { id: string; skus: readonly { id: string; available: boolean }[] }, previousProductId: string, selectedId: string): string {
  return (product.id === previousProductId && product.skus.find(s => s.id === selectedId && s.available)?.id)
    || product.skus.find(s => s.available)?.id || ''
}

interface ProductContent { title: string; contentLocale?: string; translatedFields?: string[] }
/** Display refreshes must not replace checkout prices, availability or SKU identities. */
export function checkoutDisplayProduct<T extends ProductContent>(snapshot: T, content: ProductContent): T {
  return { ...snapshot, title: content.title, contentLocale: content.contentLocale, translatedFields: content.translatedFields }
}

/** Retain the first quote while fetching display content for the latest locale.
 * An obsolete request may neither publish content nor publish a stale failure.
 * Initial read errors propagate; display-only failures leave the quote usable. */
export async function readLocalizedSnapshot<T>(read: () => Promise<T>, language: () => string, isCurrent: () => boolean,
  apply: (snapshot: T, content: T, contentFailed: boolean) => void) {
  let requestedLanguage: string, snapshot: T
  for (;;) {
    requestedLanguage = language()
    try { snapshot = await read(); break }
    catch (e) {
      if (!isCurrent()) return
      if (requestedLanguage === language()) throw e
    }
  }
  if (!isCurrent()) return
  let content = snapshot
  while (requestedLanguage !== language()) {
    requestedLanguage = language()
    try { content = await read() }
    catch {
      if (!isCurrent()) return
      if (requestedLanguage !== language()) continue
      apply(snapshot, content, true)
      return
    }
    if (!isCurrent()) return
  }
  // Apply synchronously with the final locale/sequence check: no await gap for a switch.
  apply(snapshot, content, false)
}
