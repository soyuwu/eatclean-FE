export type DeliveryDayPlanStatus = 'OPEN' | 'LOCKED' | 'CLOSED'

export type IngredientCategory = 'FRESH' | 'DRY' | 'PACKAGING'

export type ProductionBatchStatus = 'PLANNED' | 'IN_PROGRESS' | 'QC_PASSED' | 'PORTIONED'

export type PurchaseOrderType = 'FRESH' | 'DRY_PACKAGING'

export type PurchaseOrderStatus =
  | 'DRAFT'
  | 'APPROVED'
  | 'SENT'
  | 'PARTIALLY_RECEIVED'
  | 'RECEIVED'
  | 'CANCELLED'

export interface DeliveryDayPlan {
  id: string
  delivery_date: string
  cutoff_at: string
  total_deliveries: number
  total_meals: number
  status: DeliveryDayPlanStatus
  locked_at: string | null
}

export interface DeliveryDayPlanMaterial {
  id: string
  delivery_day_plan_id: string
  ingredient_id: string
  ingredient_name: string
  unit: string
  category: IngredientCategory
  yield_rate: number
  net_qty: number
  gross_qty: number
  available_stock_qty: number
  incoming_qty: number
  to_buy_qty: number
}

export interface PlannedProductionBatch {
  id: string
  delivery_day_plan_id: string
  dish_id: string
  dish_name: string
  meal_slot: 'BREAKFAST' | 'LUNCH' | 'DINNER'
  portion_factor: number
  planned_portions: number
  status: ProductionBatchStatus
}

export interface DraftPurchaseOrderSummary {
  id: string
  po_code: string
  supplier_name: string
  delivery_day_plan_id: string
  po_type: PurchaseOrderType
  status: PurchaseOrderStatus
  expected_date: string
  item_count: number
  estimated_total_vnd: number | null
  pricing_status?: 'PRICED' | 'MISSING_PRICE'
}

export interface MissingRecipeDish {
  dish_id: string
  dish_name: string
  affected_portions: number
}

export interface PlanningBomResponse {
  bom_waste_pct?: number
  plan: DeliveryDayPlan
  batches: PlannedProductionBatch[]
  materials: DeliveryDayPlanMaterial[]
  draft_purchase_orders: DraftPurchaseOrderSummary[]
  missing_recipe_dishes: MissingRecipeDish[]
  shipment_booked_count: number
}

export interface ManualCutoffResult {
  plan: DeliveryDayPlan
  idempotent_skipped: boolean
  message: string
}
