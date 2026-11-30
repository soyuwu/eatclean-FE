/**
 * Shared storage keys and cross-module mock state synchronization helpers
 * so F08 (CSKH/Refund) <-> F09 (Planning) <-> F10 (Procurement/FEFO)
 * <-> F11 (Production/Packing) <-> F12 (Delivery Dispatch) stay in sync in mock mode.
 */
import type { AdminSupportCaseRecord } from '../../features/admin-cskh-refund/types'
import type { DispatchDeliveryRecord } from '../../features/admin-delivery-dispatch/types'
import type { DeliveryDayPlanMaterial, DraftPurchaseOrderSummary } from '../../features/admin-planning-bom/types'
import type {
  InventoryLot,
  ProcurementInventoryData,
  PurchaseOrderDetail,
} from '../../features/admin-procurement-inventory/types'
import type {
  OrderPackingDetail,
  OrderPackingItemDetail,
  ProductionPackingData,
} from '../../features/admin-production-packing/types'

export const ADMIN_STORAGE_KEYS = {
  orders: 'eatclean_admin_orders_v2',
  cases: 'eatclean_admin_cases_v2',
  refunds: 'eatclean_admin_refunds_v2',
  consultations: 'eatclean_consultations_v1',
  planning: 'eatclean_admin_planning_v2',
  procurement: 'eatclean_admin_procurement_v3',
  production: 'eatclean_admin_production_v3',
  dispatch: 'eatclean_admin_dispatch_v3',
  catalog: 'eatclean_admin_catalog_system_v3',
} as const

function safeRead<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

function safeWrite<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // ignore storage quota error
  }
}

/** F09 -> F10: Push newly generated draft PO from cutoff into Procurement PO list */
export function syncCutoffPoToProcurement(
  summary: DraftPurchaseOrderSummary,
  materials: DeliveryDayPlanMaterial[],
): void {
  const proc = safeRead<ProcurementInventoryData>(ADMIN_STORAGE_KEYS.procurement)
  if (!proc) return
  if (proc.purchase_orders.some((p) => p.po_code === summary.po_code)) return

  const toBuyMaterials = materials.filter((m) => m.to_buy_qty > 0 && m.category === 'FRESH')
  if (toBuyMaterials.length === 0) return

  const supplier = proc.suppliers[0]
  const newPo: PurchaseOrderDetail = {
    id: summary.id,
    po_code: summary.po_code,
    supplier_id: supplier?.id ?? 'sup-1',
    supplier_name: summary.supplier_name,
    supplier_email: supplier?.email ?? 'donhang@vietsinhfoods.vn',
    delivery_day_plan_id: summary.delivery_day_plan_id,
    approved_by_user_id: null,
    po_type: summary.po_type,
    status: 'DRAFT',
    expected_date: summary.expected_date,
    sent_at: null,
    shortage_resolution: null,
    items: toBuyMaterials.map((m, idx) => ({
      id: `poi-auto-${Date.now()}-${idx}`,
      purchase_order_id: summary.id,
      ingredient_id: m.ingredient_id,
      ingredient_name: m.ingredient_name,
      unit: m.unit,
      ordered_qty: m.to_buy_qty,
      received_qty_total: 0,
      unit_price: 95000,
      default_lot_code: `LOT-${m.ingredient_id.toUpperCase()}-${summary.expected_date.replace(/-/g, '').slice(2)}`,
      default_expiry_date: summary.expected_date,
    })),
  }

  proc.purchase_orders.unshift(newPo)
  safeWrite(ADMIN_STORAGE_KEYS.procurement, proc)
}

/** F10 -> F11: Reflect FEFO kitchen issue onto target production batch material_lots */
export function syncFefoIssueToProduction(
  lot: InventoryLot,
  production_batch_id: string,
  qty: number,
): void {
  const byDate = safeRead<Record<string, ProductionPackingData>>(ADMIN_STORAGE_KEYS.production)
  if (!byDate) return

  let changed = false
  for (const key of Object.keys(byDate)) {
    const dayData = byDate[key]
    const batch = dayData.batches.find((b) => b.id === production_batch_id)
    if (!batch) continue
    const existing = batch.material_lots.find((m) => m.inventory_lot_id === lot.id)
    if (existing) {
      existing.used_qty = Number((existing.used_qty + qty).toFixed(3))
      existing.expiry_date = lot.expiry_date
    } else {
      batch.material_lots.push({
        id: `bml-sync-${Date.now()}`,
        production_batch_id,
        inventory_lot_id: lot.id,
        lot_code: lot.lot_code,
        ingredient_name: lot.ingredient_name,
        used_qty: qty,
        unit: lot.unit,
        expiry_date: lot.expiry_date,
      })
    }
    changed = true
  }

  if (changed) safeWrite(ADMIN_STORAGE_KEYS.production, byDate)
}

/** F11 -> F08: Create OPEN SHORTAGE support_case when Packer flags missing meal box */
export function syncPackingShortageToSupportCase(
  packing: OrderPackingDetail,
  item: OrderPackingItemDetail,
): void {
  const cases = safeRead<AdminSupportCaseRecord[]>(ADMIN_STORAGE_KEYS.cases)
  if (!cases) return

  const alreadyOpen = cases.some(
    (c) =>
      c.case_type === 'SHORTAGE' &&
      c.delivery_code === packing.delivery_code &&
      c.status === 'OPEN' &&
      c.items.some((ci) => ci.order_item_id === item.order_item_id),
  )
  if (alreadyOpen) return

  const nowIso = new Date().toISOString()
  const caseId = `01937600-0000-7000-8000-${Date.now().toString().slice(-12)}`
  const newCase: AdminSupportCaseRecord = {
    id: caseId,
    case_code: `SH-${String(Math.floor(1000 + Math.random() * 9000))}`,
    order_id: `order-${packing.order_code}`,
    order_code: packing.order_code,
    order_delivery_id: packing.order_delivery_id,
    delivery_code: packing.delivery_code,
    customer_name: packing.ship_to_name,
    customer_phone: packing.ship_to_phone,
    payment_id: `pay-${packing.order_code}`,
    payment_amount: 760000,
    delivery_fee: 20000,
    case_type: 'SHORTAGE',
    reason_code: null,
    status: 'OPEN',
    description: `Bàn đóng gói báo thiếu hộp "${item.dish_name}" tại túi ${packing.delivery_code}. Đã gửi thông báo mời khách nhập tài khoản nhận hoàn.`,
    image_url: null,
    refund_bank_bin: null,
    refund_account_no: null,
    refund_account_name: null,
    handled_by_user_id: null,
    created_at: nowIso,
    resolved_at: null,
    sla_hours_elapsed: 0,
    estimated_refund_amount: 55000,
    items: [
      {
        id: `sci-sync-${Date.now()}`,
        support_case_id: caseId,
        order_item_id: item.order_item_id,
        quantity: 1,
        item_name: item.dish_name,
        item_type: 'DISH',
        unit_price: 55000,
      },
    ],
    has_active_refund: false,
  }

  cases.unshift(newCase)
  safeWrite(ADMIN_STORAGE_KEYS.cases, cases)
}

/** F11 -> F12: Sync PACKED bag and cold storage slot into Dispatch queue */
export function syncPackingCompletedToDispatch(
  packing: OrderPackingDetail,
  slotCode: string,
): void {
  const byDate = safeRead<Record<string, DispatchDeliveryRecord[]>>(ADMIN_STORAGE_KEYS.dispatch)
  if (!byDate) return

  const dateKey = packing.delivery_date
  const records = byDate[dateKey] ?? []
  const existing = records.find((r) => r.delivery_code === packing.delivery_code)
  if (existing) {
    existing.delivery_status = 'PACKED'
    existing.cold_storage_slot_code = slotCode
  } else {
    records.unshift({
      order_delivery_id: packing.order_delivery_id,
      delivery_code: packing.delivery_code,
      order_code: packing.order_code,
      delivery_date: dateKey,
      delivery_status: 'PACKED',
      ship_to_name: packing.ship_to_name,
      ship_to_phone: packing.ship_to_phone,
      ship_to_address: packing.ship_to_address,
      delivery_zone_id: '01937002-0000-7000-8000-000000000005',
      zone_name: packing.zone_name,
      cold_storage_slot_code: slotCode,
      shipment_id: `shp-sync-${Date.now()}`,
      carrier_code: 'AHAMOVE',
      carrier_name: 'Ahamove',
      tracking_code: packing.tracking_code,
      shipment_status: packing.tracking_code ? 'BOOKED' : null,
      rebooked_from_tracking_code: null,
      api_retry_count: 0,
      api_last_error: null,
      events: [],
    })
    byDate[dateKey] = records
  }

  safeWrite(ADMIN_STORAGE_KEYS.dispatch, byDate)
}

/** F12 -> F11: Update tracking_code back on Packing record after retry/rebook */
export function syncDispatchTrackingToPacking(
  deliveryCode: string,
  trackingCode: string,
): void {
  const byDate = safeRead<Record<string, ProductionPackingData>>(ADMIN_STORAGE_KEYS.production)
  if (!byDate) return

  let changed = false
  for (const key of Object.keys(byDate)) {
    const packing = byDate[key].packings.find((p) => p.delivery_code === deliveryCode)
    if (packing) {
      packing.tracking_code = trackingCode
      changed = true
    }
  }
  if (changed) safeWrite(ADMIN_STORAGE_KEYS.production, byDate)
}

/** F12 -> F08: Open DELIVERY_FAILED support_case when carrier reports FAILED */
export function syncDispatchFailedToSupportCase(rec: DispatchDeliveryRecord): void {
  const cases = safeRead<AdminSupportCaseRecord[]>(ADMIN_STORAGE_KEYS.cases)
  if (!cases) return

  const alreadyOpen = cases.some(
    (c) =>
      c.case_type === 'DELIVERY_FAILED' &&
      c.delivery_code === rec.delivery_code &&
      c.status === 'OPEN',
  )
  if (alreadyOpen) return

  const nowIso = new Date().toISOString()
  const caseId = `01937600-0000-7000-8000-${Date.now().toString().slice(-12)}`
  const newCase: AdminSupportCaseRecord = {
    id: caseId,
    case_code: `GT-${String(Math.floor(1000 + Math.random() * 9000))}`,
    order_id: `order-${rec.order_code}`,
    order_code: rec.order_code,
    order_delivery_id: rec.order_delivery_id,
    delivery_code: rec.delivery_code,
    customer_name: rec.ship_to_name,
    customer_phone: rec.ship_to_phone,
    payment_id: `pay-${rec.order_code}`,
    payment_amount: 915000,
    delivery_fee: 18000,
    case_type: 'DELIVERY_FAILED',
    reason_code: null,
    status: 'OPEN',
    description: `Đối tác ${rec.carrier_name} báo giao thất bại cho túi ${rec.delivery_code}. Cần CSKH liên hệ khách xác định nguyên nhân.`,
    image_url: null,
    refund_bank_bin: null,
    refund_account_no: null,
    refund_account_name: null,
    handled_by_user_id: null,
    created_at: nowIso,
    resolved_at: null,
    sla_hours_elapsed: 0,
    estimated_refund_amount: 183000,
    items: [
      {
        id: `sci-fail-${Date.now()}`,
        support_case_id: caseId,
        order_item_id: `del-all-${rec.delivery_code}`,
        quantity: 2,
        item_name: `Toàn bộ suất ăn túi ${rec.delivery_code} + phí giao hàng`,
        item_type: 'DISH',
        unit_price: 82500,
      },
    ],
    has_active_refund: false,
  }

  cases.unshift(newCase)
  safeWrite(ADMIN_STORAGE_KEYS.cases, cases)
}
