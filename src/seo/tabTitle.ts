import { tr } from '../i18n/text.ts'

/**
 * Browser-tab text only. Outside zh-Hant the server keeps static/listing titles in Chinese (those pages are noindex),
 * so translate each fixed segment from the UI dictionary. Product titles are content: left to the server's translation.
 */
export function tabTitle(m: { title: string; htmlLang?: string; ogType: string }): string {
  if (!m.htmlLang || m.htmlLang === 'zh-Hant' || m.ogType === 'product') return m.title
  return m.title.split('｜').map(part => tr(part)).join('｜')
}
