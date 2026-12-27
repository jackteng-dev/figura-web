import type { PublicProduct } from '../api/catalog'

type Snapshot = { offer: string; price: number; stock: boolean }
const previous = new Map<string,Snapshot>()
export function resetOffers() { previous.clear() }

// Only compare identical offers during one storefront session, never across accounts.
export function changes(item:PublicProduct, now:number) {
  const stock = item.availability ? item.availability === 'IN_STOCK' : item.skus.some(s=>s.available)
  const batch = item.preorder
  const deadline = batch ? Date.parse(batch.deadlineAt) : NaN
  const open = batch?.orderingEnabled && deadline>now
  const last = previous.get(item.id)
  const single = item.skus.length===1 ? item.skus[0] : undefined
  const current = !stock && batch && open
    ? {offer:'batch:'+batch.batchId,price:batch.priceTwd,stock}
    : {offer:single ? 'sku:'+single.id : '',price:single?.priceTwd ?? 0,stock}
  previous.set(item.id,current)
  if(previous.size>100) previous.delete(previous.keys().next().value!)
  return {
    restocked: !!last && !last.stock && stock,
    cheaper: !!last && !!current.offer && last.offer===current.offer && current.price>0 && current.price<last.price && (stock || !!open),
    closing: !!open && deadline-now <= 48*3600000
  }
}
