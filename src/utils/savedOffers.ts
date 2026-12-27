import type { PublicProduct } from '../api/catalog'

type Snapshot = { offer: string; price: number; stock: boolean; closes:number }
const previous = new Map<string,Snapshot>()
export function resetOffers() { previous.clear() }

// Only compare identical offers during one storefront session, never across accounts.
export function createOfferReader() {
  // Keep a fixed baseline for this visit. Parent rerenders must not consume a notice.
  const baseline = new Map(previous)
  return (item: PublicProduct, now:number) => {
    const current = snapshot(item, now)
    const result = compare(baseline.get(item.id),current,now)
    previous.set(item.id,current)
    if (previous.size>100) previous.delete(previous.keys().next().value!)
    return result
  }
}

function snapshot(item:PublicProduct, now:number) {
  const stock = item.availability ? item.availability === 'IN_STOCK' : item.skus.some(s=>s.available)
  const batch = item.preorder
  const deadline = batch ? Date.parse(batch.deadlineAt) : NaN
  const open = batch?.orderingEnabled && deadline>now
  const single = item.skus.length===1 ? item.skus[0] : undefined
  const current = !stock && batch && open
    ? {offer:'batch:'+batch.batchId,price:batch.priceTwd,stock}
    : {offer:single ? 'sku:'+single.id : '',price:single?.priceTwd ?? 0,stock}
  return {...current,closes:open ? deadline : NaN}
}

function compare(last:Snapshot|undefined,current:Snapshot,now:number) {
  const {stock,closes}=current
  return {
    restocked: !!last && !last.stock && stock,
    cheaper: !!last && !!current.offer && last.offer===current.offer && current.price>0 && current.price<last.price && (stock || closes>now),
    closing: closes>now && closes-now <= 48*3600000
  }
}
