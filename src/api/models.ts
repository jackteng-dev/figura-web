import api from '@/api/api'
import type { ModelMeta, ModelSource, ModelUpload, RetainedModelCommand } from '@/utils/models'

export interface PublicModel {
  id: string; url: string; sizeBytes: number; aiGenerated: boolean; sourceType: ModelSource
  attribution: string | null; licenseName: string | null; licenseUrl: string | null; arEnabled: boolean; notices: string[]
}
export interface ProductModel extends ModelMeta {
  id: string; productId: string; versionNo: number; version: number; status: 'DRAFT' | 'ACTIVE' | 'RETIRED' | 'DELETED'
  sizeBytes: number; triangleCount: number; vertexCount: number; imageCount: number; realScale: boolean; arEnabled: boolean
  rightsConfirmedBy: number | null; rightsConfirmedAt: string | null; createdBy: number; createdAt: string; updatedAt: string
}
export interface ModelApplied { current: ProductModel; replayed: boolean; event: { requestId: string; action: string } }
const path = (productId: string) => `/admin/products/${encodeURIComponent(productId)}/models`
export const productModels = async (productId: string) => (await api.get<any, { data: ProductModel[] }>(path(productId))).data
export function modelUploadParts(file: File, meta: Readonly<ModelUpload>): FormData {
  const body = new FormData()
  body.append('file', file)
  body.append('meta', new Blob([JSON.stringify(meta)], { type: 'application/json' }))
  return body
}
/** No automatic new command on failure: every retry uses this same immutable command. */
export async function runModelCommand(command: RetainedModelCommand): Promise<ModelApplied> {
  const base = path(command.productId)
  if (command.kind === 'upload') return (await api.post<any, { data: ModelApplied }>(base, modelUploadParts(command.file, command.body))).data
  const url = `${base}/${encodeURIComponent(command.modelId)}`
  if (command.kind === 'patch') return (await api.patch<any, { data: ModelApplied }>(url, command.body)).data
  if (command.kind === 'delete') return (await api.delete<any, { data: ModelApplied }>(url, { data: command.body })).data
  return (await api.post<any, { data: ModelApplied }>(`${url}/${command.kind}`, command.body)).data
}
