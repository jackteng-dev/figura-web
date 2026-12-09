import type { MessageParams } from './text.ts'

/** Keep links/emphasis in named positions without HTML in translation messages. */
export function translatedParts(
  translate: (source: string, params: MessageParams) => string,
  source: string,
  params: MessageParams = {},
  slots: string[] = [],
): { text?: string; slot?: string }[] {
  const values = { ...params }
  const markers = new Map<string, string>()
  // Avoid collisions with user-supplied parameter text.
  let prefix = '\uFFFCslot:'
  while (Object.values(params).some(value => String(value).includes(prefix))) prefix += ':'
  for (const name of slots) {
    const marker = prefix + name + '\uFFFC'
    markers.set(marker, name)
    values[name] = marker
  }
  const text = translate(source, values)
  if (!markers.size) return [{ text }]
  const pattern = new RegExp('(' + [...markers.keys()].map(value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'g')
  return text.split(pattern).filter(Boolean).map(text => markers.has(text) ? { slot: markers.get(text)! } : { text })
}
