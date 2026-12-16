export type PurchaseOrderType = 'FRESH' | 'DRY_PACKAGING'

export type PurchaseOrderStatus =
  | 'DRAFT'
  | 'APPROVED'
  | 'SENT'
  | 'PARTIALLY_RECEIVED'
  | 'RECEIVED'
  | 'CLOSED_SHORT'
  | 'CANCELLED'

export type StockMovementReason =
  | 'RECEIPT'
  | 'ISSUE_TO_KITCHEN'
  | 'DISCARD_EXPIRED'
  | 'DISCARD_DAMAGED'

export interface Supplier {
  id: string
  name: string
  email: string | null
  phone: string | null
  address: string | null
}

export interface PurchaseOrderItem {
  id: string
  purchase_order_id: string
  ingredient_id: string
  ingredient_name: string
  unit: string
  ordered_qty: number
  received_qty_total: number
  unit_price: number | null
  default_lot_code: string
  default_expiry_date: string
}

export interface PurchaseOrderDetail {
  id: string
  po_code: string
  supplier_id: string
  supplier_name: string
  supplier_email: string | null
  delivery_day_plan_id: string | null
  approved_by_user_id: string | null
  po_type: PurchaseOrderType
  status: PurchaseOrderStatus
  expected_date: string | null
  sent_at: string | null
  shortage_resolution: 'EMERGENCY_PO' | 'SHORTAGE_P6' | null
  parent_po_id?: string | null
  emergency_po_code?: string | null
  estimated_total_vnd?: number | null
  pricing_status?: 'PRICED' | 'MISSING_PRICE'
  items: PurchaseOrderItem[]
}

export interface InventoryLot {
  id: string
  ingredient_id: string
  ingredient_name: string
  unit: string
  purchase_order_item_id: string | null
  lot_code: string
  received_qty: number
  quantity_on_hand: number
  reserved_qty: number
  received_at: string
  expiry_date: string
}

export interface StockMovement {
  id: string
  inventory_lot_id: string
  lot_code: string
  ingredient_name: string
  unit: string
  production_batch_id: string | null
  created_by_user_id: string | null
  reason: StockMovementReason
  qty: number
  moved_at: string
}

export interface ProcurementInventoryData {
  suppliers: Supplier[]
  paused_supplier_ids?: string[]
  purchase_orders: PurchaseOrderDetail[]
  inventory_lots: InventoryLot[]
  stock_movements: StockMovement[]
}

export interface ReceivePoItemInput {
  purchase_order_item_id: string
  lot_code: string
  received_qty: number
  expiry_date: string
}

export interface ReceivePoPayload {
  purchase_order_id: string
  is_partial: boolean
  items: ReceivePoItemInput[]
}

export interface IssueFefoPayload {
  inventory_lot_id: string
  production_batch_id: string
  qty: number
  delivery_date?: string
}

export interface DiscardLotPayload {
  inventory_lot_id: string
  reason: 'DISCARD_EXPIRED' | 'DISCARD_DAMAGED'
  qty: number
}

export interface CreateSupplierPayload {
  id?: string
  name: string
  email: string | null
  phone: string | null
  address: string | null
  is_active?: boolean
}

export interface CreateManualPoPayload {
  supplier_id: string
  po_type: PurchaseOrderType
  expected_date: string
  ingredient_name: string
  unit: string
  ordered_qty: number
  unit_price: number
}

export interface UpdatePoPricesPayload {
  purchase_order_id: string
  items: Array<{
    purchase_order_item_id: string
    unit_price: number
  }>
}
