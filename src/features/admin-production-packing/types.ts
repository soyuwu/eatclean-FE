export type ProductionBatchStatus = 'PLANNED' | 'IN_PROGRESS' | 'QC_PASSED' | 'PORTIONED'

export type DeliveryStatus =
  | 'SCHEDULED'
  | 'PLANNED'
  | 'IN_PRODUCTION'
  | 'PACKED'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'FAILED'
  | 'CANCELLED'

export interface BatchMaterialLot {
  id: string
  production_batch_id: string
  inventory_lot_id: string
  ingredient_id?: string
  lot_code: string
  ingredient_name: string
  used_qty: number
  unit: string
  expiry_date?: string
}

export interface BatchMaterialRequirement {
  id: string
  production_batch_id: string
  ingredient_id: string
  required_qty: number
}

export interface BatchCustomerNote {
  order_code: string
  ship_to_name: string
  meal_slot: 'BREAKFAST' | 'LUNCH' | 'DINNER'
  note: string
}

export interface ProductionBatchDetail {
  id: string
  delivery_day_plan_id: string
  delivery_date: string
  dish_id: string
  dish_name: string
  kcal: number
  protein_g: number
  carb_g: number
  fat_g: number
  shelf_life_days: number
  portion_factor: number
  planned_portions: number
  status: ProductionBatchStatus
  core_temp_c: number | null
  qc_note: string | null
  cooked_at: string | null
  qc_checked_at?: string | null
  expiry_date: string | null
  material_lots: BatchMaterialLot[]
  material_requirements?: BatchMaterialRequirement[]
  customer_notes?: BatchCustomerNote[]
}

export interface ColdStorageSlot {
  id: string
  code: string
  delivery_zone_id: string
  zone_name: string
  capacity_bags: number
  used_bags: number
}

export interface OrderPackingItemDetail {
  id: string
  order_packing_id: string
  order_item_id: string
  meal_slot: 'BREAKFAST' | 'LUNCH' | 'DINNER'
  dish_name: string
  is_checked: boolean
  is_missing: boolean
}

export interface OrderPackingDetail {
  id: string
  order_delivery_id: string
  delivery_code: string
  delivery_date: string
  day_sequence: number
  order_code: string
  ship_to_name: string
  ship_to_phone: string
  ship_to_address: string
  zone_name: string
  order_note?: string | null
  tracking_code: string | null
  delivery_status: DeliveryStatus
  packed_by_user_id: string | null
  cold_storage_slot_id: string | null
  packed_at: string | null
  items: OrderPackingItemDetail[]
}

export interface ProductionPackingData {
  delivery_date: string
  batches: ProductionBatchDetail[]
  packings: OrderPackingDetail[]
  cold_storage_slots: ColdStorageSlot[]
}

export interface RecordQcPayload {
  production_batch_id: string
  core_temp_c: number
  qc_note: string
}

export interface CompletePackingPayload {
  order_packing_id: string
  cold_storage_slot_id: string
}
