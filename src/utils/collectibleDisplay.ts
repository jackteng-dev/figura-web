import collection from '../brand/collectibles.json' with { type: 'json' }
import { department } from './shopCategories.ts'
import { tr } from '../i18n/text.ts'

type Entry = typeof collection[number]
type Subject = {
  contentOrigin?: string
  category: string
  title: string
  image: { alt?: string | null } | null
  specs?: { heightMm?: number | null; conceptMaterials?: string[]; materials?: string[] }
}

// Reviewed against all 95 MAIN images and the original design briefs. Resetting the
// demo changes product UUIDs, so require the original cover alt, title and group.
const byCover = new Map(collection.map(row => [row.alt, row]))
export function collectible(p: Subject) {
  if (p.contentOrigin !== 'AI_CONCEPT' || !p.image?.alt) return
  const row = byCover.get(p.image.alt)
  if (!row || row.group !== department(p.category)?.slug || !Object.values(row.title).includes(p.title)) return
  if (p.specs?.heightMm != null || p.specs?.conceptMaterials?.length || p.specs?.materials?.length) return
  return row
}

export function conceptMaterial(row: Entry) {
  switch (row.group) {
    case 'action-figures': return tr('ABS 塗裝')
    case 'gk': return tr('手繪樹脂')
    case 'prize': return tr('霧面搪膠')
    case 'pvc': return tr('PVC 塗裝')
    default: return ''
  }
}

// At 2x, transforming around 2 * focus - 50 centers the selected feature.
// Clamp near the edges so a crop can never show outside the square cover.
export function focusOrigin(row: Pick<Entry, 'x' | 'y'>) {
  const origin = (v: number) => Math.min(100, Math.max(0, 2 * v - 50)) + '%'
  return origin(row.x) + ' ' + origin(row.y)
}
