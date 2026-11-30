import api from './api'
import type { Shipment } from './shipping'
import type { Applied, MockDocument, FinanceAudit, VersionCommand, ReasonCommand, OrderKind } from './finance'

export type BatchStatus = 'OPEN' | 'PICKING' | 'SHIPPED' | 'CANCELLED'
export type ExceptionType = 'DAMAGED' | 'LOST' | 'RETURNED' | 'ADDRESS' | 'OTHER'
export interface FulfillmentBatch extends MockDocument { id: string; status: BatchStatus; createdBy: number; version: number; createdAt: string }
export interface BatchDetail extends FulfillmentBatch { shipments: Shipment[]; audit: FinanceAudit[] }
export interface PickSku { skuId: string; skuCode: string; title: string; label: string; quantity: number }
export interface PickLine extends PickSku { shipmentId: string; orderId: string; orderKind: OrderKind }
export interface PickList extends MockDocument { batchId: string; skus: PickSku[]; shipments: { shipmentId: string; items: PickLine[] }[] }
export interface ShipmentException extends MockDocument {
 id: string; shipmentId: string; type: ExceptionType; note: string; status: 'OPEN' | 'RESOLVED'; createdBy: number
 resolvedBy: number | null; resolutionNote: string | null; resolvedAt: string | null; version: number; createdAt: string
}
export interface BatchCreate { requestId: string; shipmentIds: string[] }
export interface BatchStatusCommand extends VersionCommand { status: Exclude<BatchStatus, 'OPEN'> }
export interface ExceptionCreate extends ReasonCommand { shipmentId: string; type: ExceptionType }
const base = '/admin/fulfillment'
const path = (id: string) => base + '/batches/' + encodeURIComponent(id)
export const fulfillmentBatches = async () => (await api.get<unknown, { data: FulfillmentBatch[] }>(base + '/batches')).data
export const fulfillmentDetail = async (id: string) => (await api.get<unknown, { data: BatchDetail }>(path(id))).data
export const createFulfillmentBatch = async (body: BatchCreate) => (await api.post<unknown, { data: Applied<BatchDetail> }>(base + '/batches', body)).data
export const changeBatchStatus = async (id: string, body: BatchStatusCommand) => (await api.post<unknown, { data: Applied<BatchDetail> }>(path(id) + '/status', body)).data
export const batchPickList = async (id: string) => (await api.get<unknown, { data: PickList }>(path(id) + '/pick-list')).data
export const batchLabelsUrl = (id: string) => '/api' + path(id) + '/labels'
export const batchExportUrl = (id: string) => '/api' + path(id) + '/export.csv'
export const shipmentExceptions = async () => (await api.get<unknown, { data: ShipmentException[] }>(base + '/exceptions')).data
export const createShipmentException = async (body: ExceptionCreate) => (await api.post<unknown, { data: Applied<ShipmentException> }>(base + '/exceptions', body)).data
export const resolveShipmentException = async (id: string, body: ReasonCommand) => (await api.post<unknown, { data: Applied<ShipmentException> }>(base + '/exceptions/' + encodeURIComponent(id) + '/resolve', body)).data
