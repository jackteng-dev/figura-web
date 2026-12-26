import { collectible } from '../../utils/collectibleDisplay.ts'

// Reviewed designs, not mutable database IDs or translated display names.
import shelves from '../../brand/homePicks.json' with { type: 'json' }

export type Theme = keyof typeof shelves
type Item = Parameters<typeof collectible>[0] & { id: string; work?: string | null }
export function homePicks<P extends Item>(products: P[], available: (product: P) => boolean) {
  const byDesign = new Map<string, P>()
  for (const product of products) {
    const name = collectible(product)?.title['zh-Hant']
    if (name && product.work && !byDesign.has(name) && available(product)) byDesign.set(name, product)
  }
  return (Object.keys(shelves) as Theme[]).flatMap(theme => {
    const picks: P[] = []
    for (const title of shelves[theme]) {
      const product = byDesign.get(title)
      if (!product || (picks.length && product.work !== picks[0]!.work)) continue
      if (!picks.some(p => p.id === product.id)) picks.push(product)
      if (picks.length === 4) break
    }
    // Do not advertise an empty collection, or fill it with unrelated items.
    return picks.length === 4 ? [{ theme, work: picks[0]!.work!, picks }] : []
  })
}

type Campaign = { startsAt: string; endsAt: string; soldOut: boolean; name: string }
export function currentOffer<T extends Campaign>(offers: T[], now: number) {
  return offers.filter(o => !o.soldOut && o.name.trim() && Date.parse(o.startsAt) <= now && now < Date.parse(o.endsAt))
    .sort((a, b) => Date.parse(a.endsAt) - Date.parse(b.endsAt))[0]
}
