/**
 * Shared storage keys and bidirectional cross-module mock state synchronization helpers
 * so Storefront (F00–F06) <-> Admin Operations (F07–F13) stay consistent in mock mode,
 * including cold-start seeding when target modules have not been opened yet.
 */
import { buildSeedCatalogSystemData } from '../../features/admin-catalog-system/mock'
import type {
  AdminCatalogSystemData,
  AdminUserItem,
} from '../../features/admin-catalog-system/types'
import {
  buildSeedAdminOrders,
  buildSeedAdminRefunds,
  buildSeedAdminSupportCases,
} from '../../features/admin-cskh-refund/mock'
import type {
  AdminOrderRecord,
  AdminRefundRecord,
  AdminSupportCaseRecord,
} from '../../features/admin-cskh-refund/types'
import { computeDynamicAlreadyRefunded } from '../../features/admin-cskh-refund/utils'
import { buildSeedDispatchByDate } from '../../features/admin-delivery-dispatch/mock'
import type { DispatchDeliveryRecord } from '../../features/admin-delivery-dispatch/types'
import type {
  DeliveryDayPlanMaterial,
  DraftPurchaseOrderSummary,
} from '../../features/admin-planning-bom/types'
import { buildSeedProcurementData } from '../../features/admin-procurement-inventory/mock'
import type {
  InventoryLot,
  ProcurementInventoryData,
  PurchaseOrderDetail,
} from '../../features/admin-procurement-inventory/types'
import { buildSeedProductionPackingByDate } from '../../features/admin-production-packing/mock'
import type {
  OrderPackingDetail,
  OrderPackingItemDetail,
  ProductionPackingData,
} from '../../features/admin-production-packing/types'
import {
  INITIAL_CUSTOMER_PROFILE,
  MOCK_ROLES,
  MOCK_USERS,
} from '../../features/auth-account/mock'
import type { AuthSession, User } from '../../features/auth-account/types'
import type { CheckoutOrderRecord, DeliveryStatus } from '../../features/cart-checkout/types'
import { buildSeedSupportCases } from '../../features/customer-support/mock'
import type { Refund, SupportCaseDetail } from '../../features/customer-support/types'
import { addDays, parseIsoDate, toIsoDate } from '../../features/meal-catalog/schedule'
import { buildSeedCustomerOrders } from '../../features/my-orders/mock'
import type { CustomerOrderDetail } from '../../features/my-orders/types'

export const ADMIN_STORAGE_KEYS = {
  orders: 'eatclean_admin_orders_v4',
  cases: 'eatclean_admin_cases_v4',
  refunds: 'eatclean_admin_refunds_v4',
  consultations: 'eatclean_consultations_v4',
  planning: 'eatclean_admin_planning_v4',
  procurement: 'eatclean_admin_procurement_v4',
  production: 'eatclean_admin_production_v4',
  dispatch: 'eatclean_admin_dispatch_v4',
  catalog: 'eatclean_admin_catalog_system_v3',
} as const

export const STOREFRONT_STORAGE_KEYS = {
  session: 'eatclean_mock_session_v1',
  users: 'eatclean_mock_users_v1',
  profile: 'eatclean_mock_profile_v1',
  addresses: 'eatclean_mock_addresses_v1',
  checkoutOrders: 'eatclean_mock_orders_v1',
  myOrders: 'eatclean_mock_my_orders_v4',
  supportCases: 'eatclean_mock_support_cases_v4',
  consultations: 'eatclean_consultations_v4',
} as const

export const DEMO_CUSTOMER_USER_ID = MOCK_USERS[0].id
export const DEMO_CUSTOMER_PROFILE_ID = INITIAL_CUSTOMER_PROFILE.id

export function safeRead<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

export function safeWrite<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // ignore storage quota error
  }
}

export function readOrSeed<T>(key: string, seeder: () => T): T {
  const existing = safeRead<T>(key)
  if (existing !== null) return existing
  const seeded = seeder()
  safeWrite(key, seeded)
  return seeded
}

export function getCurrentMockSession(): AuthSession | null {
  return safeRead<AuthSession>(STOREFRONT_STORAGE_KEYS.session)
}

export function getCustomerProfileIdForUser(userId: string): string {
  if (userId === DEMO_CUSTOMER_USER_ID) {
    return DEMO_CUSTOMER_PROFILE_ID
  }
  const storedProfile = safeRead<{ id?: string; user_id?: string }>(STOREFRONT_STORAGE_KEYS.profile)
  if (storedProfile?.user_id === userId && storedProfile.id) {
    return storedProfile.id
  }
  return `profile-${userId}`
}

export interface ResolvedOrderPaymentInfo {
  order_id: string
  order_code: string
  payment_id: string
  payment_amount: number
  delivery_fee: number
  customer_name: string
  customer_phone: string
  customer_profile_id: string
}

export function resolveOrderPaymentInfo(orderCodeOrId: string): ResolvedOrderPaymentInfo {
  const adminOrders = readOrSeed<AdminOrderRecord[]>(ADMIN_STORAGE_KEYS.orders, buildSeedAdminOrders)
  const adminHit = adminOrders.find(
    (o) => o.order.order_code === orderCodeOrId || o.order.id === orderCodeOrId,
  )
  if (adminHit) {
    return {
      order_id: adminHit.order.id,
      order_code: adminHit.order.order_code,
      payment_id: adminHit.payment_id,
      payment_amount: adminHit.payment_amount,
      delivery_fee: adminHit.deliveries[0]?.delivery_fee ?? 22000,
      customer_name: adminHit.order.ship_to_name,
      customer_phone: adminHit.order.ship_to_phone,
      customer_profile_id: adminHit.order.customer_profile_id,
    }
  }

  const checkoutOrders = safeRead<CheckoutOrderRecord[]>(STOREFRONT_STORAGE_KEYS.checkoutOrders) ?? []
  const checkoutHit = checkoutOrders.find(
    (o) => o.order.order_code === orderCodeOrId || o.order.id === orderCodeOrId,
  )
  if (checkoutHit) {
    return {
      order_id: checkoutHit.order.id,
      order_code: checkoutHit.order.order_code,
      payment_id: checkoutHit.payment.id,
      payment_amount: checkoutHit.payment.amount,
      delivery_fee: checkoutHit.order_deliveries[0]?.delivery_fee ?? 22000,
      customer_name: checkoutHit.order.ship_to_name,
      customer_phone: checkoutHit.order.ship_to_phone,
      customer_profile_id: checkoutHit.order.customer_profile_id,
    }
  }

  const customerOrders = readOrSeed<CustomerOrderDetail[]>(
    STOREFRONT_STORAGE_KEYS.myOrders,
    buildSeedCustomerOrders,
  )
  const myHit = customerOrders.find(
    (o) => o.order.order_code === orderCodeOrId || o.order.id === orderCodeOrId,
  )
  if (myHit) {
    return {
      order_id: myHit.order.id,
      order_code: myHit.order.order_code,
      payment_id: `pay-${myHit.order.order_code}`,
      payment_amount: myHit.total_paid_amount,
      delivery_fee: myHit.deliveries[0]?.delivery_fee ?? 22000,
      customer_name: myHit.order.ship_to_name,
      customer_phone: myHit.order.ship_to_phone,
      customer_profile_id: myHit.order.customer_profile_id,
    }
  }

  return {
    order_id: `order-${orderCodeOrId}`,
    order_code: orderCodeOrId,
    payment_id: `pay-${orderCodeOrId}`,
    payment_amount: 760000,
    delivery_fee: 22000,
    customer_name: 'Khách hàng EATCLEAN',
    customer_phone: '',
    customer_profile_id: DEMO_CUSTOMER_PROFILE_ID,
  }
}

function genSyncCode(prefix: 'HD' | 'RF' | 'SH' | 'GT'): string {
  const now = new Date()
  const yy = String(now.getFullYear()).slice(-2)
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  const seq = String(Math.floor(1000 + Math.random() * 9000))
  return prefix === 'RF' ? `RF-${yy}${mm}${dd}-${seq}` : `${prefix}-${yy}${mm}-${seq}`
}

function adminRefundToCustomerRefund(r: AdminRefundRecord): Refund {
  return {
    id: r.id,
    support_case_id: r.support_case_id,
    payment_id: r.payment_id,
    refund_code: r.refund_code,
    amount: r.amount,
    bank_bin: r.bank_bin,
    account_no: r.account_no,
    account_name: r.account_name,
    payos_payout_id: r.payos_payout_id,
    status: r.status,
    failure_reason: r.failure_reason,
    approved_by_user_id: r.approved_by_user_id,
    created_at: r.created_at,
    approved_at: r.approved_at,
    refunded_at: r.refunded_at,
  }
}

/* ============================================================================
 * 1. ADMIN OPERATIONS CROSS-MODULE SYNC (Cold-start safe via readOrSeed)
 * ============================================================================ */

/** F09 -> F10: Push newly generated draft PO from cutoff into Procurement PO list */
export function syncCutoffPoToProcurement(
  summary: DraftPurchaseOrderSummary,
  materials: DeliveryDayPlanMaterial[],
): void {
  const proc = readOrSeed<ProcurementInventoryData>(
    ADMIN_STORAGE_KEYS.procurement,
    buildSeedProcurementData,
  )
  if (proc.purchase_orders.some((p) => p.po_code === summary.po_code)) return

  const toBuyMaterials = materials.filter((m) => m.to_buy_qty > 0 && m.category === 'FRESH')
  if (toBuyMaterials.length === 0) return

  const supplier = proc.suppliers[0]
  const defaultExpiry = toIsoDate(addDays(parseIsoDate(summary.expected_date), 3))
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
      default_expiry_date: defaultExpiry,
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
  const byDate = readOrSeed<Record<string, ProductionPackingData>>(
    ADMIN_STORAGE_KEYS.production,
    buildSeedProductionPackingByDate,
  )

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

/** F11 -> F08 + Customer: Create OPEN SHORTAGE support_case when Packer flags missing meal box */
export function syncPackingShortageToSupportCase(
  packing: OrderPackingDetail,
  item: OrderPackingItemDetail,
): void {
  const cases = readOrSeed<AdminSupportCaseRecord[]>(
    ADMIN_STORAGE_KEYS.cases,
    buildSeedAdminSupportCases,
  )

  const alreadyOpen = cases.some(
    (c) =>
      c.case_type === 'SHORTAGE' &&
      c.delivery_code === packing.delivery_code &&
      c.status === 'OPEN' &&
      c.items.some((ci) => ci.order_item_id === item.order_item_id),
  )
  if (alreadyOpen) return

  const resolved = resolveOrderPaymentInfo(packing.order_code)
  const nowIso = new Date().toISOString()
  const caseId = `01937600-0000-7000-8000-${Date.now().toString().slice(-12)}`
  const newCase: AdminSupportCaseRecord = {
    id: caseId,
    case_code: genSyncCode('SH'),
    order_id: resolved.order_id,
    order_code: packing.order_code,
    order_delivery_id: packing.order_delivery_id,
    delivery_code: packing.delivery_code,
    customer_name: packing.ship_to_name,
    customer_phone: packing.ship_to_phone,
    payment_id: resolved.payment_id,
    payment_amount: resolved.payment_amount,
    delivery_fee: resolved.delivery_fee,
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
  syncAdminCaseAndRefundToCustomer(caseId, packing.delivery_date)
}

/** F11 -> F12: Sync PACKED bag and cold storage slot into Dispatch queue */
export function syncPackingCompletedToDispatch(
  packing: OrderPackingDetail,
  slotCode: string,
): void {
  const byDate = readOrSeed<Record<string, DispatchDeliveryRecord[]>>(
    ADMIN_STORAGE_KEYS.dispatch,
    buildSeedDispatchByDate,
  )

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
  syncDeliveryStatusToOrders(
    packing.order_delivery_id,
    packing.delivery_code,
    packing.order_code,
    'PACKED',
  )
}

/** F12 -> F11: Update tracking_code back on Packing record after retry/rebook */
export function syncDispatchTrackingToPacking(
  deliveryCode: string,
  trackingCode: string,
): void {
  const byDate = readOrSeed<Record<string, ProductionPackingData>>(
    ADMIN_STORAGE_KEYS.production,
    buildSeedProductionPackingByDate,
  )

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

/** F12 -> F08 + Customer: Open DELIVERY_FAILED support_case when carrier reports FAILED */
export function syncDispatchFailedToSupportCase(rec: DispatchDeliveryRecord): void {
  const cases = readOrSeed<AdminSupportCaseRecord[]>(
    ADMIN_STORAGE_KEYS.cases,
    buildSeedAdminSupportCases,
  )

  const alreadyOpen = cases.some(
    (c) =>
      c.case_type === 'DELIVERY_FAILED' &&
      c.delivery_code === rec.delivery_code &&
      c.status === 'OPEN',
  )
  if (alreadyOpen) return

  const resolved = resolveOrderPaymentInfo(rec.order_code)
  const nowIso = new Date().toISOString()
  const caseId = `01937600-0000-7000-8000-${Date.now().toString().slice(-12)}`
  const newCase: AdminSupportCaseRecord = {
    id: caseId,
    case_code: genSyncCode('GT'),
    order_id: resolved.order_id,
    order_code: rec.order_code,
    order_delivery_id: rec.order_delivery_id,
    delivery_code: rec.delivery_code,
    customer_name: rec.ship_to_name,
    customer_phone: rec.ship_to_phone,
    payment_id: resolved.payment_id,
    payment_amount: resolved.payment_amount,
    delivery_fee: resolved.delivery_fee,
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
    estimated_refund_amount: 165000 + resolved.delivery_fee,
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
  syncAdminCaseAndRefundToCustomer(caseId, rec.delivery_date)
}

/* ============================================================================
 * 2. F12 / F08 -> ORDERS: Delivery status sync & auto-COMPLETED when 5/5 done
 * ============================================================================ */

function isDeliveryTerminalForOrderCompletion(
  status: DeliveryStatus,
  deliveryCode: string,
  adminCases: AdminSupportCaseRecord[],
): boolean {
  if (status === 'DELIVERED') return true
  if (status === 'FAILED') {
    const openFailCase = adminCases.find(
      (c) =>
        c.case_type === 'DELIVERY_FAILED' &&
        c.delivery_code === deliveryCode &&
        c.status === 'OPEN',
    )
    return !openFailCase
  }
  return false
}

export function recomputeOrderCompletionByCode(orderCode: string): void {
  const adminCases = readOrSeed<AdminSupportCaseRecord[]>(
    ADMIN_STORAGE_KEYS.cases,
    buildSeedAdminSupportCases,
  )

  const adminOrders = readOrSeed<AdminOrderRecord[]>(
    ADMIN_STORAGE_KEYS.orders,
    buildSeedAdminOrders,
  )
  let adminChanged = false
  for (const rec of adminOrders) {
    if (rec.order.order_code !== orderCode) continue
    if (rec.order.status === 'CANCELLED' || rec.order.status === 'PLACED') continue
    if (rec.deliveries.length === 0) continue

    const allTerminal = rec.deliveries.every((d) =>
      isDeliveryTerminalForOrderCompletion(d.status, d.delivery_code, adminCases),
    )
    if (allTerminal && rec.order.status !== 'COMPLETED') {
      rec.order.status = 'COMPLETED'
      rec.can_cancel_order = false
      rec.cancel_block_reason = 'Đơn hàng đã hoàn tất giao toàn bộ 5 lần.'
      adminChanged = true
    } else if (
      !allTerminal &&
      rec.order.status === 'CONFIRMED' &&
      rec.deliveries.some((d) => d.status !== 'SCHEDULED')
    ) {
      rec.order.status = 'IN_FULFILLMENT'
      rec.is_schedule_locked = true
      adminChanged = true
    }
  }
  if (adminChanged) safeWrite(ADMIN_STORAGE_KEYS.orders, adminOrders)

  const myOrders = readOrSeed<CustomerOrderDetail[]>(
    STOREFRONT_STORAGE_KEYS.myOrders,
    buildSeedCustomerOrders,
  )
  let myChanged = false
  for (const rec of myOrders) {
    if (rec.order.order_code !== orderCode) continue
    if (rec.order.status === 'CANCELLED' || rec.order.status === 'PLACED') continue
    if (rec.deliveries.length === 0) continue

    const allTerminal = rec.deliveries.every((d) =>
      isDeliveryTerminalForOrderCompletion(d.status, d.delivery_code, adminCases),
    )
    if (allTerminal && rec.order.status !== 'COMPLETED') {
      rec.order.status = 'COMPLETED'
      myChanged = true
    } else if (
      !allTerminal &&
      rec.order.status === 'CONFIRMED' &&
      rec.deliveries.some((d) => d.status !== 'SCHEDULED')
    ) {
      rec.order.status = 'IN_FULFILLMENT'
      myChanged = true
    }
  }
  if (myChanged) safeWrite(STOREFRONT_STORAGE_KEYS.myOrders, myOrders)

  const checkoutOrders = safeRead<CheckoutOrderRecord[]>(STOREFRONT_STORAGE_KEYS.checkoutOrders)
  if (checkoutOrders) {
    let checkoutChanged = false
    for (const rec of checkoutOrders) {
      if (rec.order.order_code !== orderCode) continue
      if (rec.order.status === 'CANCELLED' || rec.order.status === 'PLACED') continue
      if (rec.order_deliveries.length === 0) continue

      const allTerminal = rec.order_deliveries.every((d) =>
        isDeliveryTerminalForOrderCompletion(d.status, d.delivery_code, adminCases),
      )
      if (allTerminal && rec.order.status !== 'COMPLETED') {
        rec.order.status = 'COMPLETED'
        checkoutChanged = true
      } else if (
        !allTerminal &&
        rec.order.status === 'CONFIRMED' &&
        rec.order_deliveries.some((d) => d.status !== 'SCHEDULED')
      ) {
        rec.order.status = 'IN_FULFILLMENT'
        checkoutChanged = true
      }
    }
    if (checkoutChanged) safeWrite(STOREFRONT_STORAGE_KEYS.checkoutOrders, checkoutOrders)
  }
}

export function syncDeliveryStatusToOrders(
  orderDeliveryId: string,
  deliveryCode: string,
  orderCode: string,
  nextStatus: DeliveryStatus,
): void {
  const adminOrders = readOrSeed<AdminOrderRecord[]>(
    ADMIN_STORAGE_KEYS.orders,
    buildSeedAdminOrders,
  )
  let adminChanged = false
  for (const rec of adminOrders) {
    if (rec.order.order_code !== orderCode) continue
    for (const del of rec.deliveries) {
      if (del.id === orderDeliveryId || del.delivery_code === deliveryCode) {
        del.status = nextStatus
        adminChanged = true
      }
    }
  }
  if (adminChanged) safeWrite(ADMIN_STORAGE_KEYS.orders, adminOrders)

  const myOrders = readOrSeed<CustomerOrderDetail[]>(
    STOREFRONT_STORAGE_KEYS.myOrders,
    buildSeedCustomerOrders,
  )
  let myChanged = false
  for (const rec of myOrders) {
    if (rec.order.order_code !== orderCode) continue
    for (const del of rec.deliveries) {
      if (del.id === orderDeliveryId || del.delivery_code === deliveryCode) {
        del.status = nextStatus
        myChanged = true
      }
    }
  }
  if (myChanged) safeWrite(STOREFRONT_STORAGE_KEYS.myOrders, myOrders)

  const checkoutOrders = safeRead<CheckoutOrderRecord[]>(STOREFRONT_STORAGE_KEYS.checkoutOrders)
  if (checkoutOrders) {
    let checkoutChanged = false
    for (const rec of checkoutOrders) {
      if (rec.order.order_code !== orderCode) continue
      for (const del of rec.order_deliveries) {
        if (del.id === orderDeliveryId || del.delivery_code === deliveryCode) {
          del.status = nextStatus
          checkoutChanged = true
        }
      }
    }
    if (checkoutChanged) safeWrite(STOREFRONT_STORAGE_KEYS.checkoutOrders, checkoutOrders)
  }

  recomputeOrderCompletionByCode(orderCode)
}

/* ============================================================================
 * 3. STOREFRONT <-> ADMIN BIDIRECTIONAL SYNC (Orders, Support, Refunds, Users)
 * ============================================================================ */

/** Storefront Checkout -> Admin Orders: Upsert order on create / pay / expire / recreate */
export function syncCustomerOrderToAdmin(record: CheckoutOrderRecord): void {
  const adminOrders = readOrSeed<AdminOrderRecord[]>(
    ADMIN_STORAGE_KEYS.orders,
    buildSeedAdminOrders,
  )
  const adminRecord: AdminOrderRecord = {
    order: record.order,
    package_code: record.package_code,
    package_name: record.package_name,
    payment_id: record.payment.id,
    payment_amount: record.payment.amount,
    payment_status: record.payment.status,
    deliveries: record.order_deliveries,
    is_schedule_locked: record.order.status !== 'CONFIRMED' && record.order.status !== 'PLACED',
    can_cancel_order: record.order.status === 'CONFIRMED',
    cancel_block_reason: null,
  }

  const idx = adminOrders.findIndex(
    (o) => o.order.order_code === record.order.order_code || o.order.id === record.order.id,
  )
  if (idx >= 0) {
    adminOrders[idx] = adminRecord
  } else {
    adminOrders.unshift(adminRecord)
  }
  safeWrite(ADMIN_STORAGE_KEYS.orders, adminOrders)
}

/** Storefront MyOrders -> Admin Orders: Sync customer rescheduled 5 delivery dates */
export function syncCustomerOrderDatesToAdmin(detail: CustomerOrderDetail): void {
  const adminOrders = readOrSeed<AdminOrderRecord[]>(
    ADMIN_STORAGE_KEYS.orders,
    buildSeedAdminOrders,
  )
  let changed = false
  for (const rec of adminOrders) {
    if (rec.order.order_code !== detail.order.order_code) continue
    rec.deliveries = rec.deliveries.map((del, idx) => ({
      ...del,
      delivery_date: detail.deliveries[idx]?.delivery_date ?? del.delivery_date,
    }))
    changed = true
  }
  if (changed) safeWrite(ADMIN_STORAGE_KEYS.orders, adminOrders)
}

/**
 * Storefront MyOrders -> Admin Orders/Cases/Refunds + Customer Support:
 * When customer cancels an order themselves, update Admin Order AND open CANCEL_ADJUST
 * support_case (+ PENDING refund if customer supplied bank details).
 */
export function syncCustomerCancelToAdmin(
  detail: CustomerOrderDetail,
  options?: {
    reason?: string
    refund_bank_bin?: string
    refund_account_no?: string
    refund_account_name?: string
  },
): void {
  const nowIso = new Date().toISOString()
  const resolved = resolveOrderPaymentInfo(detail.order.order_code)

  // 1. Update Admin Orders
  const adminOrders = readOrSeed<AdminOrderRecord[]>(
    ADMIN_STORAGE_KEYS.orders,
    buildSeedAdminOrders,
  )
  const adminIdx = adminOrders.findIndex(
    (o) => o.order.order_code === detail.order.order_code || o.order.id === detail.order.id,
  )
  if (adminIdx >= 0) {
    adminOrders[adminIdx] = {
      ...adminOrders[adminIdx],
      order: { ...adminOrders[adminIdx].order, status: 'CANCELLED' },
      deliveries: adminOrders[adminIdx].deliveries.map((d) => ({ ...d, status: 'CANCELLED' })),
      is_schedule_locked: true,
      can_cancel_order: false,
      cancel_block_reason: 'Đơn hàng này đã bị hủy.',
    }
  } else {
    adminOrders.unshift({
      order: detail.order,
      package_code: detail.package_code,
      package_name: detail.package_name,
      payment_id: resolved.payment_id,
      payment_amount: detail.total_paid_amount,
      payment_status: detail.payment.status,
      deliveries: detail.deliveries.map((d) => ({
        id: d.id,
        order_id: d.order_id,
        delivery_day_plan_id: d.delivery_day_plan_id,
        delivery_code: d.delivery_code,
        day_sequence: d.day_sequence,
        delivery_date: d.delivery_date,
        original_delivery_date: d.original_delivery_date,
        delivery_fee: d.delivery_fee,
        status: 'CANCELLED',
      })),
      is_schedule_locked: true,
      can_cancel_order: false,
      cancel_block_reason: 'Đơn hàng này đã bị hủy.',
    })
  }
  safeWrite(ADMIN_STORAGE_KEYS.orders, adminOrders)

  // 2. Also mirror CANCELLED into checkoutOrders if present
  const checkoutOrders = safeRead<CheckoutOrderRecord[]>(STOREFRONT_STORAGE_KEYS.checkoutOrders)
  if (checkoutOrders) {
    const nextCheckout = checkoutOrders.map((rec) =>
      rec.order.order_code === detail.order.order_code
        ? {
            ...rec,
            order: { ...rec.order, status: 'CANCELLED' as const },
            order_deliveries: rec.order_deliveries.map((d) => ({
              ...d,
              status: 'CANCELLED' as const,
            })),
          }
        : rec,
    )
    safeWrite(STOREFRONT_STORAGE_KEYS.checkoutOrders, nextCheckout)
  }

  // 3. Create CANCEL_ADJUST support_case (avoid duplicate)
  const adminCases = readOrSeed<AdminSupportCaseRecord[]>(
    ADMIN_STORAGE_KEYS.cases,
    buildSeedAdminSupportCases,
  )
  const existingCase = adminCases.find(
    (c) => c.case_type === 'CANCEL_ADJUST' && c.order_code === detail.order.order_code,
  )
  if (existingCase) return

  const bankBin = options?.refund_bank_bin?.trim() || null
  const accountNo = options?.refund_account_no?.trim() || null
  const accountName = options?.refund_account_name?.trim().toUpperCase() || null
  const hasCompleteBank = Boolean(bankBin && accountNo && accountName)

  const caseId = `01937600-0000-7000-8000-${Date.now().toString().slice(-12)}`
  const caseCode = genSyncCode('HD')
  const newAdminCase: AdminSupportCaseRecord = {
    id: caseId,
    case_code: caseCode,
    order_id: detail.order.id,
    order_code: detail.order.order_code,
    order_delivery_id: null,
    delivery_code: null,
    customer_name: detail.order.ship_to_name,
    customer_phone: detail.order.ship_to_phone,
    payment_id: resolved.payment_id,
    payment_amount: detail.total_paid_amount,
    delivery_fee: 0,
    case_type: 'CANCEL_ADJUST',
    reason_code: 'CANCEL_ORDER',
    status: 'OPEN',
    description:
      options?.reason?.trim() ||
      'Khách hàng tự hủy cả đơn trước mốc chốt 23:59 ngày X−3. Yêu cầu hoàn tiền 100%.',
    image_url: null,
    refund_bank_bin: bankBin,
    refund_account_no: accountNo,
    refund_account_name: accountName,
    handled_by_user_id: null,
    created_at: nowIso,
    resolved_at: null,
    sla_hours_elapsed: 0,
    estimated_refund_amount: detail.total_paid_amount,
    items: [],
    has_active_refund: hasCompleteBank,
  }
  adminCases.unshift(newAdminCase)
  safeWrite(ADMIN_STORAGE_KEYS.cases, adminCases)

  // 4. Only create refunds row if customer provided complete NOT-NULL bank info
  if (hasCompleteBank && bankBin && accountNo && accountName) {
    const adminRefunds = readOrSeed<AdminRefundRecord[]>(
      ADMIN_STORAGE_KEYS.refunds,
      buildSeedAdminRefunds,
    )
    const newRefund: AdminRefundRecord = {
      id: `01937700-0000-7000-8000-${Date.now().toString().slice(-12)}`,
      support_case_id: caseId,
      payment_id: resolved.payment_id,
      refund_code: genSyncCode('RF'),
      amount: detail.total_paid_amount,
      bank_bin: bankBin,
      account_no: accountNo,
      account_name: accountName,
      payos_payout_id: null,
      status: 'PENDING',
      failure_reason: null,
      approved_by_user_id: null,
      created_at: nowIso,
      approved_at: null,
      refunded_at: null,
      case_code: caseCode,
      case_type: 'CANCEL_ADJUST',
      order_code: detail.order.order_code,
      customer_name: detail.order.ship_to_name,
      payment_amount: detail.total_paid_amount,
      already_refunded_amount: computeDynamicAlreadyRefunded(adminRefunds, resolved.payment_id),
      is_simulated: true,
    }
    adminRefunds.unshift(newRefund)
    safeWrite(ADMIN_STORAGE_KEYS.refunds, adminRefunds)
  }

  // 5. Mirror support_case + refund into customer /support storage
  syncAdminCaseAndRefundToCustomer(caseId)
}

/** Admin Orders Cancel -> Customer MyOrders + Checkout + Support */
export function syncAdminOrderCancelToCustomer(
  updatedOrder: AdminOrderRecord,
  newCase: AdminSupportCaseRecord,
): void {
  const myOrders = readOrSeed<CustomerOrderDetail[]>(
    STOREFRONT_STORAGE_KEYS.myOrders,
    buildSeedCustomerOrders,
  )
  let myChanged = false
  const nextMy = myOrders.map((rec) => {
    if (
      rec.order.order_code !== updatedOrder.order.order_code &&
      rec.order.id !== updatedOrder.order.id
    ) {
      return rec
    }
    myChanged = true
    return {
      ...rec,
      order: { ...rec.order, status: 'CANCELLED' as const },
      deliveries: rec.deliveries.map((d) => ({ ...d, status: 'CANCELLED' as const })),
    }
  })
  if (myChanged) safeWrite(STOREFRONT_STORAGE_KEYS.myOrders, nextMy)

  const checkoutOrders = safeRead<CheckoutOrderRecord[]>(STOREFRONT_STORAGE_KEYS.checkoutOrders)
  if (checkoutOrders) {
    const nextCheckout = checkoutOrders.map((rec) =>
      rec.order.order_code === updatedOrder.order.order_code || rec.order.id === updatedOrder.order.id
        ? {
            ...rec,
            order: { ...rec.order, status: 'CANCELLED' as const },
            order_deliveries: rec.order_deliveries.map((d) => ({
              ...d,
              status: 'CANCELLED' as const,
            })),
          }
        : rec,
    )
    safeWrite(STOREFRONT_STORAGE_KEYS.checkoutOrders, nextCheckout)
  }

  syncAdminCaseAndRefundToCustomer(newCase.id)
}

/** Customer Support (new COMPLAINT) -> Admin Cases & Refunds */
export function syncCustomerSupportCaseToAdmin(detail: SupportCaseDetail): void {
  const resolved = resolveOrderPaymentInfo(detail.order_code)
  const adminCases = readOrSeed<AdminSupportCaseRecord[]>(
    ADMIN_STORAGE_KEYS.cases,
    buildSeedAdminSupportCases,
  )
  const adminRefunds = readOrSeed<AdminRefundRecord[]>(
    ADMIN_STORAGE_KEYS.refunds,
    buildSeedAdminRefunds,
  )

  const hasPendingOrActive = detail.refunds.some(
    (r) => r.status === 'PENDING' || r.status === 'PROCESSING' || r.status === 'SUCCEEDED',
  )

  const adminCase: AdminSupportCaseRecord = {
    id: detail.id,
    case_code: detail.case_code,
    order_id: detail.order_id,
    order_code: detail.order_code,
    order_delivery_id: detail.order_delivery_id,
    delivery_code: detail.delivery_code,
    customer_name: resolved.customer_name,
    customer_phone: resolved.customer_phone,
    payment_id: detail.refunds[0]?.payment_id ?? resolved.payment_id,
    payment_amount: resolved.payment_amount,
    delivery_fee: resolved.delivery_fee,
    case_type: detail.case_type,
    reason_code: detail.reason_code,
    status: detail.status,
    description: detail.description,
    image_url: detail.image_url,
    refund_bank_bin: detail.refund_bank_bin,
    refund_account_no: detail.refund_account_no,
    refund_account_name: detail.refund_account_name,
    handled_by_user_id: detail.handled_by_user_id,
    created_at: detail.created_at,
    resolved_at: detail.resolved_at,
    sla_hours_elapsed: 0,
    estimated_refund_amount: detail.estimated_refund_amount,
    items: detail.items,
    has_active_refund: hasPendingOrActive,
  }

  const existingIdx = adminCases.findIndex((c) => c.id === detail.id)
  if (existingIdx >= 0) {
    adminCases[existingIdx] = adminCase
  } else {
    adminCases.unshift(adminCase)
  }
  safeWrite(ADMIN_STORAGE_KEYS.cases, adminCases)

  let refundsChanged = false
  for (const r of detail.refunds) {
    if (!r.bank_bin || !r.account_no || !r.account_name) continue
    if (adminRefunds.some((ar) => ar.id === r.id)) continue
    adminRefunds.unshift({
      ...r,
      case_code: detail.case_code,
      case_type: detail.case_type,
      order_code: detail.order_code,
      customer_name: resolved.customer_name,
      payment_amount: resolved.payment_amount,
      already_refunded_amount: computeDynamicAlreadyRefunded(adminRefunds, r.payment_id),
      is_simulated: true,
    })
    refundsChanged = true
  }
  if (refundsChanged) safeWrite(ADMIN_STORAGE_KEYS.refunds, adminRefunds)
}

/** Customer Support (submitRefundAccount on SHORTAGE / FAILED refund) -> Admin Cases & Refunds */
export function syncCustomerRefundAccountToAdmin(
  detail: SupportCaseDetail,
  newRefund: Refund,
): void {
  const resolved = resolveOrderPaymentInfo(detail.order_code)
  const adminCases = readOrSeed<AdminSupportCaseRecord[]>(
    ADMIN_STORAGE_KEYS.cases,
    buildSeedAdminSupportCases,
  )
  const adminRefunds = readOrSeed<AdminRefundRecord[]>(
    ADMIN_STORAGE_KEYS.refunds,
    buildSeedAdminRefunds,
  )

  const caseIdx = adminCases.findIndex(
    (c) => c.id === detail.id || c.case_code === detail.case_code,
  )
  if (caseIdx >= 0) {
    adminCases[caseIdx] = {
      ...adminCases[caseIdx],
      refund_bank_bin: detail.refund_bank_bin,
      refund_account_no: detail.refund_account_no,
      refund_account_name: detail.refund_account_name,
      has_active_refund: true,
    }
  } else {
    syncCustomerSupportCaseToAdmin(detail)
  }
  safeWrite(ADMIN_STORAGE_KEYS.cases, adminCases)

  // Cancel any stale PENDING/FAILED refund for the same case so there is no duplicate
  const cleanedRefunds = adminRefunds.map((r) =>
    r.support_case_id === detail.id && (r.status === 'PENDING' || r.status === 'FAILED')
      ? {
          ...r,
          status: 'CANCELLED' as const,
          failure_reason: 'Khách hàng đã cập nhật lại tài khoản nhận hoàn mới.',
        }
      : r,
  )

  const adminRefund: AdminRefundRecord = {
    ...newRefund,
    case_code: detail.case_code,
    case_type: detail.case_type,
    order_code: detail.order_code,
    customer_name: resolved.customer_name,
    payment_amount: resolved.payment_amount,
    already_refunded_amount: computeDynamicAlreadyRefunded(cleanedRefunds, newRefund.payment_id),
    is_simulated: true,
  }
  safeWrite(ADMIN_STORAGE_KEYS.refunds, [adminRefund, ...cleanedRefunds])
}

/** Admin Cases/Refunds -> Customer Support: Mirror latest status, bank account, and refunds */
export function syncAdminCaseAndRefundToCustomer(
  supportCaseId: string,
  deliveryDateHint?: string | null,
): void {
  const adminCases = readOrSeed<AdminSupportCaseRecord[]>(
    ADMIN_STORAGE_KEYS.cases,
    buildSeedAdminSupportCases,
  )
  const adminRefunds = readOrSeed<AdminRefundRecord[]>(
    ADMIN_STORAGE_KEYS.refunds,
    buildSeedAdminRefunds,
  )
  const targetAdminCase = adminCases.find((c) => c.id === supportCaseId)
  if (!targetAdminCase) return

  const matchingRefunds = adminRefunds
    .filter((r) => r.support_case_id === supportCaseId)
    .map(adminRefundToCustomerRefund)

  const customerCases = readOrSeed<SupportCaseDetail[]>(
    STOREFRONT_STORAGE_KEYS.supportCases,
    buildSeedSupportCases,
  )
  const idx = customerCases.findIndex(
    (c) => c.id === supportCaseId || c.case_code === targetAdminCase.case_code,
  )

  if (idx >= 0) {
    customerCases[idx] = {
      ...customerCases[idx],
      description: targetAdminCase.description,
      status: targetAdminCase.status,
      reason_code: targetAdminCase.reason_code,
      resolved_at: targetAdminCase.resolved_at,
      handled_by_user_id: targetAdminCase.handled_by_user_id,
      refund_bank_bin: targetAdminCase.refund_bank_bin,
      refund_account_no: targetAdminCase.refund_account_no,
      refund_account_name: targetAdminCase.refund_account_name,
      refunds: matchingRefunds,
    }
  } else {
    customerCases.unshift({
      id: targetAdminCase.id,
      case_code: targetAdminCase.case_code,
      order_id: targetAdminCase.order_id,
      order_code: targetAdminCase.order_code,
      order_delivery_id: targetAdminCase.order_delivery_id,
      delivery_code: targetAdminCase.delivery_code,
      delivery_date: deliveryDateHint ?? null,
      case_type: targetAdminCase.case_type,
      reason_code: targetAdminCase.reason_code,
      status: targetAdminCase.status,
      description: targetAdminCase.description,
      image_url: targetAdminCase.image_url,
      refund_bank_bin: targetAdminCase.refund_bank_bin,
      refund_account_no: targetAdminCase.refund_account_no,
      refund_account_name: targetAdminCase.refund_account_name,
      handled_by_user_id: targetAdminCase.handled_by_user_id,
      created_at: targetAdminCase.created_at,
      resolved_at: targetAdminCase.resolved_at,
      estimated_refund_amount: targetAdminCase.estimated_refund_amount,
      items: targetAdminCase.items,
      refunds: matchingRefunds,
    })
  }

  safeWrite(STOREFRONT_STORAGE_KEYS.supportCases, customerCases)
}

/** F13 Admin System -> Auth Users store */
export function syncAdminUsersToAuthStorage(adminUsers: AdminUserItem[]): void {
  const mapped: User[] = adminUsers.map((u) => ({
    id: u.id,
    role_id: MOCK_ROLES[u.role_code]?.id ?? MOCK_ROLES.CUSTOMER.id,
    email: u.email,
    full_name: u.full_name,
    phone: u.phone,
    status: u.status,
  }))
  safeWrite(STOREFRONT_STORAGE_KEYS.users, mapped)

  // If currently logged-in session belongs to a user whose status is no longer ACTIVE, clear session
  const session = getCurrentMockSession()
  if (session) {
    const fresh = mapped.find((u) => u.id === session.user.id)
    if (fresh && fresh.status !== 'ACTIVE') {
      try {
        window.localStorage.removeItem(STOREFRONT_STORAGE_KEYS.session)
      } catch {
        // ignore
      }
    } else if (fresh) {
      const role =
        Object.values(MOCK_ROLES).find((r) => r.id === fresh.role_id) ?? session.role
      safeWrite<AuthSession>(STOREFRONT_STORAGE_KEYS.session, {
        ...session,
        user: fresh,
        role,
      })
    }
  }
}

/** Storefront Auth Register / Profile Update -> F13 Admin System users list */
export function syncAuthUserToAdminCatalog(user: User): void {
  const catalog = safeRead<AdminCatalogSystemData>(ADMIN_STORAGE_KEYS.catalog)
  if (!catalog) return
  const role = Object.values(MOCK_ROLES).find((r) => r.id === user.role_id) ?? MOCK_ROLES.CUSTOMER
  const item: AdminUserItem = {
    id: user.id,
    role_code: role.code,
    role_name: role.name,
    email: user.email,
    full_name: user.full_name,
    phone: user.phone,
    status: user.status,
  }
  const idx = catalog.users.findIndex((u) => u.id === user.id)
  if (idx >= 0) {
    catalog.users[idx] = item
  } else {
    catalog.users.unshift(item)
  }
  safeWrite(ADMIN_STORAGE_KEYS.catalog, catalog)
}

/** Read Admin Catalog if initialized (without forcing seed if not needed) */
export function readAdminCatalogIfPresent(): AdminCatalogSystemData | null {
  return safeRead<AdminCatalogSystemData>(ADMIN_STORAGE_KEYS.catalog)
}

export function readOrSeedAdminCatalog(): AdminCatalogSystemData {
  return readOrSeed<AdminCatalogSystemData>(ADMIN_STORAGE_KEYS.catalog, buildSeedCatalogSystemData)
}
