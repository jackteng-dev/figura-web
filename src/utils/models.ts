import { tr } from '../i18n/text.ts'
export const MAX_MODEL_BYTES = 15 * 1024 * 1024
export const MODEL_SOURCES = ['OFFICIAL', 'LICENSED', 'SELF_MADE', 'AI_GENERATED'] as const
export type ModelSource = typeof MODEL_SOURCES[number]
export interface ModelMeta {
  sourceType: ModelSource; licenseName: string | null; licenseUrl: string | null
  attribution: string | null; aiGenerated: boolean; note: string | null
}
export interface ModelPatchFields extends ModelMeta { realScale: boolean; arEnabled: boolean; rightsConfirmed: boolean }
export interface ModelUpload extends ModelMeta { requestId: string }
export interface ModelCommandBody { requestId: string; expectedVersion: number }
export interface ModelPatch extends ModelPatchFields, ModelCommandBody {}

/** Cheap client check only; the API validates the complete GLB structure. */
export function modelFileError(file?: { name: string; size: number }, header?: Uint8Array): string {
  if (!file || !/\.glb$/i.test(file.name)) return tr('請選擇 .glb 模型檔案。')
  if (!Number.isSafeInteger(file.size) || file.size < 4 || file.size > MAX_MODEL_BYTES) return tr('模型檔案須為非空 GLB，且不可超過 15 MB。')
  if (header && (header.length < 4 || [0x67, 0x6c, 0x54, 0x46].some((byte, i) => header[i] !== byte))) return tr('模型檔案表頭必須為 glTF。')
  return ''
}
export const modelMb = (bytes: number): string =>
  bytes > 0 && bytes < 1024 * 1024 ? Math.max(1, Math.round(bytes / 1024)) + ' KB' : `${(Math.max(0, Number.isFinite(bytes) ? bytes : 0) / (1024 * 1024)).toFixed(1)} MB`
/** Absolute HTTP(S) only; no relative, credential-bearing or executable URLs. */
export function modelLicenseLink(value?: string | null): string | null {
  if (!value || !/^https?:\/\//i.test(value.trim()) || /[\u0000-\u001f\u007f\\]/.test(value)) return null
  try {
    const url = new URL(value.trim())
    return ['http:', 'https:'].includes(url.protocol) && !!url.hostname && !url.username && !url.password ? url.href : null
  } catch { return null }
}
const text = (value: string | null) => value?.trim() || null
export function buildModelMeta(fields: ModelMeta): ModelMeta {
  return { sourceType: fields.sourceType, licenseName: text(fields.licenseName), licenseUrl: text(fields.licenseUrl), attribution: text(fields.attribution), aiGenerated: fields.sourceType === 'AI_GENERATED' || fields.aiGenerated, note: text(fields.note) }
}
export function modelMetaError(fields: ModelMeta): string {
  if (!MODEL_SOURCES.includes(fields.sourceType)) return tr('請選擇模型來源。')
  const m = buildModelMeta(fields)
  if ((m.sourceType !== 'SELF_MADE' && !m.licenseName) || (['OFFICIAL', 'LICENSED'].includes(m.sourceType) && !m.attribution)) return tr('請填寫模型來源與授權')
  if ((m.licenseName?.length || 0) > 200 || (m.licenseUrl?.length || 0) > 1000 || (m.attribution?.length || 0) > 1000 || (m.note?.length || 0) > 2000) return tr('模型欄位超過長度限制。')
  return m.licenseUrl && !modelLicenseLink(m.licenseUrl) ? tr('授權網址不正確') : ''
}
/** Explicit allowlist: no View fields or client owner/actor can enter the patch. */
export function buildModelPatch(fields: ModelPatchFields, requestId: string, expectedVersion: number): ModelPatch {
  return { ...buildModelMeta(fields), requestId, expectedVersion, realScale: fields.realScale, arEnabled: fields.realScale && fields.arEnabled, rightsConfirmed: fields.rightsConfirmed }
}
export const modelKeepsRequestId = (status?: number): boolean => !status || ![400, 401, 403, 404, 409, 413, 415, 422].includes(status)

export type RetainedModelCommand = Readonly<{ productId: string; actor: number | undefined; label: string } & (
  { kind: 'upload'; file: File; body: Readonly<ModelUpload> } |
  { kind: 'patch'; modelId: string; body: Readonly<ModelPatch> } |
  { kind: 'activate' | 'retire' | 'delete'; modelId: string; body: Readonly<ModelCommandBody> }
)>
/** One immutable unresolved command per product. File stays in memory, never browser storage. */
export function createModelCommandStore() {
  const commands = new Map<string, RetainedModelCommand>()
  return {
    get(productId: string) { return commands.get(productId) },
    retain(command: RetainedModelCommand): RetainedModelCommand {
      const previous = commands.get(command.productId)
      if (previous) return previous
      const retained = Object.freeze({ ...command, body: Object.freeze({ ...command.body }) }) as RetainedModelCommand
      commands.set(command.productId, retained)
      return retained
    },
    resolve(productId: string, requestId: string) {
      if (commands.get(productId)?.body.requestId === requestId) commands.delete(productId)
    },
  }
}
