import api from './api'

/** V38 / StockPayloads.Strict: construct writes explicitly; never spread response rows. */
export interface Applied<T = unknown> { current: T; replayed: boolean }
export interface Versioned { id: string; version: number }
export interface Command { requestId: string; expectedVersion: number; note: string }
export type WarehouseType = 'SELLABLE' | 'QUARANTINE' | 'SCRAP'
export interface Warehouse extends Versioned { code: string; name: string; type: WarehouseType; enabled: boolean }
export interface Location extends Versioned { warehouseId: string; code: string; enabled: boolean }
export interface WarehouseWrite { requestId: string; expectedVersion: number; code: string; name: string; type: WarehouseType; enabled: boolean }
export interface LocationWrite { requestId: string; expectedVersion: number; warehouseId: string; code: string; enabled: boolean }
export interface Position { warehouseId: string; locationId: string | null }
export interface Inventory { skuId: string; quantity: number; reserved: number; available: number; version: number }
export interface Balance extends Versioned { skuId: string; warehouseId: string; locationId: string | null; onHand: number; warehouseCode: string; locationCode: string | null; type: WarehouseType }
export interface Balances { balances: Balance[]; initialized?: boolean; inventory?: Inventory; avgCost?: number | null }
export interface Movement { id: string; skuId: string; fromWarehouseId: string | null; fromLocationId: string | null; toWarehouseId: string | null; toLocationId: string | null; qty: number; kind: string; ref: string | null; unitCost: number | null; actorId: number | null; requestId: string; createdAt: string }
export interface Initialize extends Command { skuId: string }
export type MoveAction = 'transfers' | 'quarantine' | 'release' | 'scrap'
export interface Move extends Initialize { from: Position; to: Position; qty: number }
export interface PolicyWrite { requestId: string; expectedVersion: number; safetyStock: number; reorderPoint: number; reorderQty: number }
export interface Policy extends Omit<PolicyWrite, 'requestId' | 'expectedVersion'> { skuId: string; version: number }
export interface LowStock { skuId: string; productId: string; title: string; label: string; quantity: number; reserved: number; available: number; safetyStock: number; reorderPoint: number; reorderQty: number; policyVersion: number; inTransit: number; suggestedQty: number }
export interface TakeLine { skuId: string; locationId: string | null }
export interface TakeCreate { requestId: string; warehouseId: string; lines: TakeLine[] }
export interface CountLine { lineId: string; countedQty: number }
export interface Counts { requestId: string; expectedVersion: number; lines: CountLine[] }
export interface StocktakeLine extends TakeLine { id: string; systemQty: number; countedQty: number | null; postingQty: number | null; postedDelta: number | null; interveningMovement: boolean }
export type TakeAction = 'count' | 'post' | 'cancel'
export interface Stocktake extends Versioned { warehouseId: string; status: 'OPEN' | 'COUNTED' | 'POSTED' | 'CANCELLED'; createdBy: number; createdAt: string }
export interface StocktakeDetail extends Stocktake { lines: StocktakeLine[] }
export interface Supplier extends Versioned { code: string; name: string; contact: string | null; phone: string | null; email: string | null; paymentTerms: string | null; leadDays: number; enabled: boolean }
export interface SupplierWrite { requestId: string; expectedVersion: number; code: string; name: string; contact: string | null; phone: string | null; email: string | null; paymentTerms: string | null; leadDays: number; enabled: boolean }
export interface SupplierItem extends Versioned { supplierId: string; skuId: string; supplierSku: string; unitCost: number; moq: number; leadDays: number; enabled: boolean }
export interface SupplierItemWrite { requestId: string; expectedVersion: number; skuId: string; supplierSku: string; unitCost: number; moq: number; leadDays: number }
export interface SupplierStats { receivedOrders: number; onTimeRate: number | null; averageLeadDays: number | null; purchaseTwd: number; netPurchaseTwd: number; defectiveRate: number | null; shortRate: number | null }
export type PoStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'PARTIAL' | 'RECEIVED' | 'CLOSED' | 'CANCELLED'
export type PoAction = 'submit' | 'approve' | 'cancel' | 'close'
export interface PoLineWrite { skuId: string; qty: number; unitCost: number; preorderBatchId: string | null }
export interface PoWrite extends Command { supplierId: string; expectedAt: string; lines: PoLineWrite[] }
export interface PurchaseOrder extends Versioned { supplierId: string; status: PoStatus; expectedAt: string; paymentStatus: string; paidTwd: number; createdBy: number; approvedBy: number | null; approvedAt: string | null; createdAt: string }
export interface PoLine extends PoLineWrite { id: string; poId: string; received: number; accepted: number; defective: number; short: number; returned: number }
export interface SupplierPayment { id: string; poId: string; amount: number; paidAt: string; note: string; requestId: string; actorId: number; createdAt: string }
export interface Receipt { id: string; poId: string; warehouseId: string; requestId: string; actorId: number; note: string; createdAt: string }
export interface PurchaseReturn { id: string; poLineId: string; warehouseId: string; locationId: string | null; qty: number; requestId: string; actorId: number; note: string; createdAt: string }
export interface PoDetail extends PurchaseOrder { lines: PoLine[]; payments: SupplierPayment[]; receipts: Receipt[]; returns: PurchaseReturn[]; payableTwd: number; overpaidTwd: number; paymentRecordsOnly: true }
export interface PoHistory { id: string; poId: string; requestId: string; actorId: number; action: string; beforeSnapshot: unknown; afterSnapshot: unknown; note: string; createdAt: string }
export interface OpenLine extends PoLine { supplierId: string; status: PoStatus; expectedAt: string; overdue: boolean; openQty: number }
export interface ReceiptLineWrite { poLineId: string; accepted: number; defective: number; shortQty: number; locationId: string | null }
export interface ReceiptWrite extends Command { poId: string; warehouseId: string; lines: ReceiptLineWrite[] }
export interface ReceiptDetail extends Receipt { lines: { poLineId: string; locationId: string | null; accepted: number; defective: number; short: number }[] }
export interface ReturnWrite extends Command { poLineId: string; inventoryVersion: number; from: Position; qty: number }
export interface PaymentWrite extends Command { poId: string; amount: number; paidAt: string }
export interface RequestWrite { requestId: string; skuId: string; qty: number; reason: string }
export interface PurchaseRequest extends Versioned { skuId: string; qty: number; reason: string; status: 'OPEN' | 'REJECTED' | 'CONVERTED'; poId: string | null; createdBy: number; createdAt: string }
export interface ConvertWrite extends Command { supplierId: string; unitCost: number; expectedAt: string }
export type Report = 'aging' | 'slow-moving' | 'turnover' | 'margin'
export interface ReportQuery { days?: number; from?: string; to?: string }
export interface Aging { skuId: string; warehouseId: string; warehouseCode: string; type: WarehouseType; days030: number; days3190: number; days91180: number; daysOver180: number; onHand: number; missingCostQty: number }
export interface SlowMoving { skuId: string; productId: string; code: string; title: string; quantity: number; reserved: number; lastSaleAt: string | null; trackedSince: string | null }
export interface Turnover { skuId: string; openingQty: number; closingQty: number; soldQty: number; averageQty: number; turnover: number | null; trackedSince: string | null; incompleteHistory: boolean }
export type MarginColumn = 'mock' | 'test' | 'real'
export type MarginRow = { id: string; name: string } & Record<`${MarginColumn}${'RevenueTwd' | 'KnownCostTwd' | 'MissingCostQty'}`, number> & Record<`${MarginColumn}${'CostTwd' | 'MarginTwd' | 'MarginRate'}`, number | null> & Record<`${MarginColumn}CostPending`, boolean>
export interface Margin { from: string; to: string; total: MarginRow; products: MarginRow[]; brands: MarginRow[]; categories: MarginRow[]; note: string }

const inventory = '/admin/inventory', purchasing = '/admin/purchasing'
const path = (base: string, id: string) => base + '/' + encodeURIComponent(id)
const get = async <T>(url: string, params?: object) => (await api.get<unknown, { data: T }>(url, { params })).data
const post = async <T = unknown>(url: string, body: object) => (await api.post<unknown, { data: Applied<T> }>(url, body)).data
const put = async <T = unknown>(url: string, body: object) => (await api.put<unknown, { data: Applied<T> }>(url, body)).data
const disable = async <T = unknown>(url: string, data: Command) => (await api.delete<unknown, { data: Applied<T> }>(url, { data })).data
export const warehouses = () => get<Warehouse[]>(inventory + '/warehouses')
export const createWarehouse = (body: WarehouseWrite) => post<Warehouse>(inventory + '/warehouses', body)
export const updateWarehouse = (id: string, body: WarehouseWrite) => put<Warehouse>(path(inventory + '/warehouses', id), body)
export const disableWarehouse = (id: string, body: Command) => disable<Warehouse>(path(inventory + '/warehouses', id), body)
export const locations = (warehouse: string) => get<Location[]>(inventory + '/locations', { warehouse })
export const createLocation = (body: LocationWrite) => post<Location>(inventory + '/locations', body)
export const updateLocation = (id: string, body: LocationWrite) => put<Location>(path(inventory + '/locations', id), body)
export const disableLocation = (id: string, body: Command) => disable<Location>(path(inventory + '/locations', id), body)
export const balances = (params: { sku?: string; warehouse?: string } = {}) => get<Balances>(inventory + '/balances', params)
export const movements = (sku?: string) => get<Movement[]>(inventory + '/movements', { sku })
export const initialize = (body: Initialize) => post<Balances>(inventory + '/initializations', body)
export const move = (action: MoveAction, body: Move) => post<Balances>(inventory + '/' + action, body)
export const savePolicy = (sku: string, body: PolicyWrite) => put<Policy>(path(inventory + '/policies', sku), body)
export const lowStock = () => get<LowStock[]>(inventory + '/low-stock')
export const stocktakes = () => get<Stocktake[]>(inventory + '/stocktakes')
export const stocktake = (id: string) => get<StocktakeDetail>(path(inventory + '/stocktakes', id))
export const createStocktake = (body: TakeCreate) => post<StocktakeDetail>(inventory + '/stocktakes', body)
export const saveCounts = (id: string, body: Counts) => put<StocktakeDetail>(path(inventory + '/stocktakes', id) + '/lines', body)
export const stocktakeCommand = (id: string, action: TakeAction, body: Command) => post<StocktakeDetail>(path(inventory + '/stocktakes', id) + '/' + action, body)
export const suppliers = () => get<Supplier[]>(purchasing + '/suppliers')
export const supplier = (id: string) => get<Supplier>(path(purchasing + '/suppliers', id))
export const createSupplier = (body: SupplierWrite) => post<Supplier>(purchasing + '/suppliers', body)
export const updateSupplier = (id: string, body: SupplierWrite) => put<Supplier>(path(purchasing + '/suppliers', id), body)
export const disableSupplier = (id: string, body: Command) => disable<Supplier>(path(purchasing + '/suppliers', id), body)
export const supplierStats = (id: string) => get<SupplierStats>(path(purchasing + '/suppliers', id) + '/stats')
export const supplierItems = (id: string) => get<SupplierItem[]>(path(purchasing + '/supplier-items', id))
export const saveSupplierItem = (id: string, body: SupplierItemWrite) => put<SupplierItem>(path(purchasing + '/supplier-items', id), body)
export const disableSupplierItem = (id: string, sku: string, body: Command) => disable<SupplierItem>(path(path(purchasing + '/supplier-items', id), sku), body)
export const purchaseOrders = () => get<PurchaseOrder[]>(purchasing + '/orders')
export const purchaseOrder = (id: string) => get<PoDetail>(path(purchasing + '/orders', id))
export const createPurchaseOrder = (body: PoWrite) => post<PoDetail>(purchasing + '/orders', body)
export const updatePurchaseOrder = (id: string, body: PoWrite) => put<PoDetail>(path(purchasing + '/orders', id), body)
export const purchaseOrderCommand = (id: string, action: PoAction, body: Command) => post<PoDetail>(path(purchasing + '/orders', id) + '/' + action, body)
export const orderHistory = (id: string) => get<PoHistory[]>(path(purchasing + '/order-history', id))
export const openLines = () => get<OpenLine[]>(purchasing + '/open-lines')
export const receipts = () => get<Receipt[]>(purchasing + '/receipts')
export const receipt = (id: string) => get<ReceiptDetail>(path(purchasing + '/receipts', id))
export const receive = (body: ReceiptWrite) => post<{ receipt: ReceiptDetail; order: PoDetail }>(purchasing + '/receipts', body)
export const purchaseReturn = (body: ReturnWrite) => post(purchasing + '/returns', body)
export const supplierPayment = (body: PaymentWrite) => post(purchasing + '/payments', body)
export const purchaseRequests = () => get<PurchaseRequest[]>(purchasing + '/requests')
export const createRequest = (body: RequestWrite) => post<PurchaseRequest>(purchasing + '/requests', body)
export const rejectRequest = (id: string, body: Command) => post<PurchaseRequest>(path(purchasing + '/requests', id) + '/reject', body)
export const convertRequest = (id: string, body: ConvertWrite) => post<PoDetail>(path(purchasing + '/requests', id) + '/convert', body)
export const aging = () => get<Aging[]>(inventory + '/reports/aging')
export const slowMoving = (days: number) => get<SlowMoving[]>(inventory + '/reports/slow-moving', { days })
export const turnover = (from: string, to: string) => get<Turnover[]>(inventory + '/reports/turnover', { from, to })
export const margin = (from: string, to: string) => get<Margin>(inventory + '/reports/margin', { from, to })
export function reportExportUrl(report: Report, query: ReportQuery = {}) {
 const params = new URLSearchParams()
 for (const [key, value] of Object.entries(query)) if (value !== undefined) params.set(key, String(value))
 return '/api' + path(inventory + '/report-exports', report) + (params.size ? '?' + params.toString() : '')
}
