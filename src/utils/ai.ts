import { tr } from '../i18n/text.ts'
/** Pure helpers: no transport, browser state, or model output interpreted as HTML. */
export const AI_IMAGE_NOTE = '依外觀相似度比對，不代表同款或正版'
export const AI_DISCLAIMER = 'AI 依政策頁整理，內容以政策頁原文為準'
export const AI_OPS_NOTE = 'AI 摘要，數字以 data 為準'
export function semanticFallbackNote(mode: string, reason?: string): string {
  return mode === 'KEYWORD' && ['UNAVAILABLE', 'NOT_INDEXED', 'RATE_LIMITED'].includes(reason || '') ? tr('目前以關鍵字搜尋顯示結果') : ''
}
export function aiTextValid(value: string, min: number, max: number): boolean {
  const length = [...value.trim()].length
  return length >= min && length <= max
}
export function semanticEligible(query: string, hasFilters: boolean, sort: string): boolean {
  return aiTextValid(query, 1, 200) && !hasFilters && sort === 'relevance'
}
export function aiImageError(file: { type: string; size: number } | undefined): string {
  if (!file) return tr('請選擇圖片。')
  if (!['image/png', 'image/jpeg'].includes(file.type)) return tr('請選擇 PNG 或 JPEG 圖片。')
  return file.size <= 0 || file.size > 5 * 1024 * 1024 ? tr('圖片需大於 0 且不超過 5 MB。') : ''
}
export function policyCitationLink(slug: string): string {
  return /^[a-z0-9][a-z0-9_-]{0,39}$/i.test(slug) ? '/shop/pages/' + encodeURIComponent(slug) : '/shop/pages'
}
/** A transport failure/5xx may follow a committed command. Freeze UUID AND body until a definite result. */
export function aiKeepsRequestId(status?: number): boolean {
  return !status || ![400, 401, 403, 404, 409, 422].includes(status)
}
export function aiUnknownMessage(status?: number): string {
  return (status === 503 ? tr('AI 服務暫時無法使用。') : '') + tr('結果未確認，請重試原操作（保留相同 requestId 與內容）；重整後先核對紀錄。')
}
export interface AiDraftField { target: 'title' | 'description' | 'specNote'; value: string; append?: boolean }
/** Product save DTO @Size limits count UTF-16 code units, unlike AI input limits. */
export const AI_COPY_LIMITS = { title: 120, description: 8000, specNote: 2000 } as const
/** Copy only after an explicit field action. Never truncate generated facts silently. */
export function aiCopyText(current: string | null, value: string, append: boolean, max: number): string | null {
  const next = append ? [current, value].filter(Boolean).join('\n') : value
  return next.length <= max ? next : null
}
export interface AiDraftCommand {
  readonly actor: number | undefined
  readonly body: Readonly<{ requestId: string; notes: string; productId?: string }>
}
/** Memory only. Each product (including the unsaved editor) keeps its original command until resolved. */
export function createAiDraftCommandStore() {
  const commands = new Map<string | undefined, AiDraftCommand>()
  return {
    get(productId?: string) { return commands.get(productId) },
    retain(productId: string | undefined, requestId: string, notes: string, actor: number | undefined): AiDraftCommand {
      const existing = commands.get(productId)
      if (existing) return existing
      const command = Object.freeze({ actor, body: Object.freeze({ requestId, notes, ...(productId ? { productId } : {}) }) })
      commands.set(productId, command)
      return command
    },
    resolve(productId: string | undefined, requestId: string) {
      if (commands.get(productId)?.body.requestId === requestId) commands.delete(productId)
    },
  }
}
/** V42 gives ops.ask no admin_router. Give ops-only roles an entry without granting status reads. */
export function aiAdminPath(code: string, fallback: string, hasStatus: boolean): string {
  return code === 'ai.ops.ask' ? hasStatus ? '' : '/admin/ai' : fallback
}
export type AiFeature = 'semanticSearch' | 'imageSearch' | 'policyAssistant' | 'productDraft' | 'opsAsk'
/** Untranslated source strings; templates pass reason/note through tr(). */
export interface AiCapability { available: boolean; reason: string; note: string }
export interface AiCapabilityStatus { enabled: boolean; supportEnabled: boolean; imageSearchEnabled: boolean; embedModel: string | null; chatModel: string | null; circuitOpen: boolean }
export const AI_FEATURES: readonly (readonly [AiFeature, string])[] = [
  ['semanticSearch', '智慧搜尋'], ['imageSearch', '以圖搜圖'], ['policyAssistant', '政策小幫手'], ['productDraft', '商品草稿'], ['opsAsk', '營運問答'],
]
/**
 * Mirrors the API gates (AiPublicService / AiAdminService): it only explains why a form is hidden.
 * The API still decides each call, so a stale status cannot enable anything.
 */
/** Java `trim().isBlank()`: trim drops chars <= U+0020; isBlank uses Character.isWhitespace (NBSP/BOM are not blank). */
export function javaBlank(value: string | null | undefined): boolean {
  return /^[\t-\r\x1c-\x20\u1680\u2000-\u2006\u2008-\u200a\u2028\u2029\u205f\u3000]*$/.test((value ?? '').replace(/^[\x00-\x20]+|[\x00-\x20]+$/g, ''))
}
export function aiCapabilities(status: AiCapabilityStatus): Record<AiFeature, AiCapability> {
  const embed = !javaBlank(status.embedModel), chat = !javaBlank(status.chatModel)
  const off = (reason: string): AiCapability => ({ available: false, reason, note: '' })
  const on = (model: boolean): AiCapability => ({ available: true, reason: '', note: model && status.circuitOpen ? '模型呼叫暫時暫停（斷路器開路），送出可能失敗；稍後可重試。' : '' })
  const master = (needsEmbed: boolean, needsChat: boolean, extra = true, extraReason = ''): AiCapability =>
    !status.enabled ? off('AI 主開關關閉（shop.ai.enabled）。')
      : !extra ? off(extraReason)
        : needsEmbed && !embed ? off('未設定 Embedding 模型（shop.ai.embed-model）。')
          : needsChat && !chat ? off('未設定 Chat 模型（shop.ai.chat-model），文字生成功能維持關閉。')
            : on(true)
  return {
    // Keyword search keeps working; only the semantic part is unavailable.
    semanticSearch: master(true, false),
    imageSearch: status.imageSearchEnabled ? on(false) : off('以圖搜圖開關關閉（shop.ai.image-search-enabled）。'),
    policyAssistant: master(true, true, status.supportEnabled, '政策小幫手開關關閉（shop.ai.support-enabled）。'),
    productDraft: master(false, true),
    opsAsk: master(false, true),
  }
}

// Keep configuration diagnostics in the capability result for troubleshooting.
const capabilityCopy: Record<string, string> = {
  '模型呼叫暫時暫停（斷路器開路），送出可能失敗；稍後可重試。': '模型暫時無法回應，請稍後再試。',
  'AI 主開關關閉（shop.ai.enabled）。': '目前未啟用 AI 服務。',
  '未設定 Embedding 模型（shop.ai.embed-model）。': '尚未設定語意搜尋模型。',
  '未設定 Chat 模型（shop.ai.chat-model），文字生成功能維持關閉。': '尚未設定文字生成模型。',
  '以圖搜圖開關關閉（shop.ai.image-search-enabled）。': '目前未開放以圖搜圖。',
  '政策小幫手開關關閉（shop.ai.support-enabled）。': '目前未開放政策問答。',
}
export const aiDisplayReason = (reason: string) => capabilityCopy[reason] ?? reason
