export type DeliveryDayPlanStatus = 'OPEN' | 'LOCKED' | 'CLOSED'

export type DeliveryStatusKey =
  | 'SCHEDULED'
  | 'PLANNED'
  | 'IN_PRODUCTION'
  | 'PACKED'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'FAILED'

export type AlertSeverity = 'danger' | 'warning' | 'info'

export interface DashboardKpiSnapshot {
  delivery_date: string
  plan_status: DeliveryDayPlanStatus
  total_orders: number
  total_revenue_vnd: number
  aov_vnd: number | null
  food_cost_pct: number | null
  material_waste_pct: number | null
  packing_error_pct: number | null
  on_time_delivery_pct: number | null
  reorder_rate_pct: number | null
  support_sla_48h_pct: number | null
}

export interface DailyDeliveryVolume {
  delivery_date: string
  label: string
  total_deliveries: number
  total_meals: number
}

export interface DeliveryPipelineStage {
  status: DeliveryStatusKey
  label: string
  count: number
  total: number
}

export interface DishPortionSummary {
  dish_id: string
  dish_name: string
  meal_slot: 'BREAKFAST' | 'LUNCH' | 'DINNER'
  portion_factor: number
  planned_portions: number
  batch_status: 'PLANNED' | 'IN_PROGRESS' | 'QC_PASSED' | 'PORTIONED'
}

export interface MaterialShortageAlert {
  ingredient_id: string
  ingredient_name: string
  unit: string
  required_qty: number
  available_qty: number
  shortage_qty: number
  affected_portions: number
}

export interface OperationalActionItem {
  id: string
  title: string
  subtitle: string
  severity: AlertSeverity
  action_label: string
  target_path: string
}

export interface AdminDashboardResponse {
  kpi_period?: { start_date: string; end_date: string; timezone: string }
  kpi_status?: Record<string, string>
  kpi_metrics?: Record<string, { numerator: number; denominator: number; rate_pct?: number | null; [key: string]: unknown }>
  kpi: DashboardKpiSnapshot
  daily_volumes: DailyDeliveryVolume[]
  pipeline_stages: DeliveryPipelineStage[]
  dish_portions: DishPortionSummary[]
  material_shortages: MaterialShortageAlert[]
  action_items: OperationalActionItem[]
}
