// Keep only public product IDs. Never treat storage contents as trusted API paths.
export const FAVORITE_LIMIT = 100
export const RECENT_LIMIT = 20
const idPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
export function parseList(raw: string | null, limit: number): string[] {
  try {
    const list: unknown = JSON.parse(raw || '[]')
    if (!Array.isArray(list)) return []
    return [...new Set(list.filter((id): id is string => typeof id === 'string' && idPattern.test(id)))].slice(0, limit)
  } catch { return [] }
}
export function revisit(list: string[], id: string) {
  return [id, ...list.filter(item => item !== id)].slice(0, RECENT_LIMIT)
}
