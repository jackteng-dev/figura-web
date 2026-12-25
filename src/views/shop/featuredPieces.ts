import { collectible } from '../../utils/collectibleDisplay.ts'
import type { SceneKind } from './collectionStage.js'

const featured: [SceneKind, string][] = [
  ['lamp', '杏燈巡夜貓'],
  ['compass', '苔航引水員'],
  ['glass', '砂鐘小駝'],
]

// Match the reviewed design across languages and demo resets. Never attach a
// model to a lookalike title or a product with its own physical specifications.
export function featuredPieces<P extends Parameters<typeof collectible>[0]>(items: P[]) {
  const matches = items.map((product) => ({ product, name: collectible(product)?.title['zh-Hant'] }))
  return featured.flatMap(([kind, title]) => {
    const match = matches.find((row) => row.name === title)
    return match ? [{ kind, product: match.product }] : []
  })
}

export function countdown(deadline: string, now: number) {
  const ms = Date.parse(deadline) - now
  if (!(ms > 0)) return
  const seconds = Math.ceil(ms / 1000)
  const clock = [3600, 60, 1]
    .map((unit) => String(Math.floor(seconds / unit) % (unit === 3600 ? 24 : 60)).padStart(2, '0'))
    .join(':')
  return { days: Math.floor(seconds / 86400), clock }
}
