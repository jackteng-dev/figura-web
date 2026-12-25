import { tr } from '../i18n/text.ts'

// Display names only. Catalog masters, order snapshots and spec fields keep their original values.
export const departments = [
  { slug: 'pvc', name: '靜態公仔', aliases: ['PVC 完成品', 'PVC Finished Figure', 'PVC完成品'] },
  { slug: 'action-figures', name: '可動公仔', aliases: ['可動模型', 'Action Figure', '可動フィギュア'] },
  { slug: 'gk', name: '收藏雕像', aliases: ['GK 雕像', 'Garage Kit Statue', 'ガレージキット・スタチュー'] },
  { slug: 'prize', name: '景品・盒玩', aliases: ['景品・盒玩', 'Prize & Blind Box', 'プライズ・食玩'] }
]
export function department(name: string) {
  return departments.find(d => d.name === name || d.aliases.includes(name))
}
export function categoryName(name: string) {
  const d = department(name)
  return d ? tr(d.name) : name
}
export function categoryLink(name: string) {
  const d = department(name)
  return d ? '/shop/category/' + d.slug : { path: '/shop/products', query: { category: name } }
}
export function conceptDescription(text: string, name: string) {
  if (!text.startsWith('AI 生成概念圖｜展示商品') || !department(name)) return text
  return text.replace('推出的' + name + '概念款', '推出的' + categoryName(name) + '概念款')
}
export function scopedIds(slug: string, options: { label: string; value: string }[], selected: string[]) {
  if (!slug) return selected
  const match = options.find(o => department(o.label)?.slug === slug)
  return [match?.value || 'unknown']
}
