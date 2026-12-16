/**
 * Shared storage keys and bidirectional cross-module mock state synchronization helpers
 * so Storefront (F00–F06) <-> Admin Operations (F07–F13) stay consistent in mock mode,
 * including cold-start seeding when target modules have not been opened yet.
 */
import { buildSeedCatalogSystemData } from '../../features/admin-catalog-system/mock'
import { isMockEnabled } from '../api/client'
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
  PlanningBomResponse,
} from '../../features/admin-planning-bom/types'
import { buildSeedProcurementData } from '../../features/admin-procurement-inventory/mock'
import type {
  InventoryLot,
  ProcurementInventoryData,
  PurchaseOrderDetail,
} from '../../features/admin-procurement-inventory/types'
import {
  buildEmptyProductionPackingData,
  buildSeedProductionPackingByDate,
} from '../../features/admin-production-packing/mock'
import type {
  OrderPackingDetail,
  OrderPackingItemDetail,
  ProductionBatchDetail,
  ProductionPackingData,
} from '../../features/admin-production-packing/types'
import {
  INITIAL_CUSTOMER_PROFILE,
  MOCK_DELIVERY_ZONES,
  MOCK_ROLES,
  MOCK_USERS,
} from '../../features/auth-account/mock'
import type { AuthSession, CustomerProfile, User } from '../../features/auth-account/types'
import type { CheckoutOrderRecord, DeliveryStatus } from '../../features/cart-checkout/types'
import { buildSeedSupportCases } from '../../features/customer-support/mock'
import type { Refund, SupportCaseDetail } from '../../features/customer-support/types'
import {
  MOCK_DISHES,
  MOCK_PACKAGES,
} from '../../features/meal-catalog/mock'
import {
  addDays,
  getMinSelectableDeliveryDate,
  getMondayOfWeek,
  isWeekend,
  parseIsoDate,
  toIsoDate,
} from '../../features/meal-catalog/schedule'
import { buildSeedCustomerOrders } from '../../features/my-orders/mock'
import type { CustomerOrderDetail, Shipment } from '../../features/my-orders/types'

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
  profilesByUser: 'eatclean_mock_profiles_by_user_v2',
  allergiesByUser: 'eatclean_mock_allergies_by_user_v2',
  tdeeByUser: 'eatclean_tdee_survey_by_user_v2',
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
  const byUser = safeRead<Record<string, CustomerProfile>>(STOREFRONT_STORAGE_KEYS.profilesByUser)
  if (byUser?.[userId]?.id) {
    return byUser[userId].id
  }
  return `profile-${userId}`
}

export interface StoredCustomerAllergy {
  id: string
  customer_profile_id: string
  allergen_id: string
}

export function getActiveStorageOwnerKey(): string {
  return getCurrentMockSession()?.user.id ?? 'guest'
}

export function buildEmptyCustomerProfile(ownerKey: string): CustomerProfile {
  return {
    id: ownerKey === DEMO_CUSTOMER_USER_ID ? DEMO_CUSTOMER_PROFILE_ID : `profile-${ownerKey}`,
    user_id: ownerKey,
    gender: null,
    birth_date: null,
    height_cm: null,
    weight_kg: null,
    activity_level: null,
    goal: null,
  }
}

export function readUserProfile(ownerKey: string): CustomerProfile {
  const byUser = safeRead<Record<string, CustomerProfile>>(STOREFRONT_STORAGE_KEYS.profilesByUser)
  if (byUser && byUser[ownerKey]) {
    return byUser[ownerKey]
  }
  if (ownerKey === DEMO_CUSTOMER_USER_ID) {
    return { ...INITIAL_CUSTOMER_PROFILE }
  }
  return buildEmptyCustomerProfile(ownerKey)
}

export function writeUserProfile(ownerKey: string, profile: CustomerProfile): void {
  const byUser =
    safeRead<Record<string, CustomerProfile>>(STOREFRONT_STORAGE_KEYS.profilesByUser) ?? {}
  byUser[ownerKey] = {
    ...profile,
    id: ownerKey === DEMO_CUSTOMER_USER_ID ? DEMO_CUSTOMER_PROFILE_ID : `profile-${ownerKey}`,
    user_id: ownerKey,
  }
  safeWrite(STOREFRONT_STORAGE_KEYS.profilesByUser, byUser)
}

export function readUserAllergies(ownerKey: string): StoredCustomerAllergy[] {
  const byUser = safeRead<Record<string, StoredCustomerAllergy[]>>(
    STOREFRONT_STORAGE_KEYS.allergiesByUser,
  )
  if (byUser && Object.prototype.hasOwnProperty.call(byUser, ownerKey)) {
    return byUser[ownerKey] ?? []
  }
  return []
}

export function writeUserAllergies(ownerKey: string, allergies: StoredCustomerAllergy[]): void {
  const byUser =
    safeRead<Record<string, StoredCustomerAllergy[]>>(STOREFRONT_STORAGE_KEYS.allergiesByUser) ?? {}
  byUser[ownerKey] = allergies
  safeWrite(STOREFRONT_STORAGE_KEYS.allergiesByUser, byUser)
}

export function readUserTdeeResult<T>(ownerKey: string): T | null {
  const byUser = safeRead<Record<string, T | null>>(STOREFRONT_STORAGE_KEYS.tdeeByUser)
  if (byUser && Object.prototype.hasOwnProperty.call(byUser, ownerKey)) {
    return byUser[ownerKey] ?? null
  }
  return null
}

export function writeUserTdeeResult<T>(ownerKey: string, result: T | null): void {
  const byUser = safeRead<Record<string, T | null>>(STOREFRONT_STORAGE_KEYS.tdeeByUser) ?? {}
  byUser[ownerKey] = result
  safeWrite(STOREFRONT_STORAGE_KEYS.tdeeByUser, byUser)
}

/**
 * When a guest completes TDEE + Allergies and then registers a new account,
 * attach that guest's profile, allergies, and TDEE result to the new user instead of wiping them.
 */
export function attachGuestTdeeStateToNewUser(newUserId: string): CustomerProfile {
  const newProfileId = `profile-${newUserId}`

  const profilesByUser =
    safeRead<Record<string, CustomerProfile>>(STOREFRONT_STORAGE_KEYS.profilesByUser) ?? {}
  const guestProfile = profilesByUser.guest
  const migratedProfile: CustomerProfile = guestProfile
    ? {
        ...guestProfile,
        id: newProfileId,
        user_id: newUserId,
      }
    : buildEmptyCustomerProfile(newUserId)
  profilesByUser[newUserId] = migratedProfile
  delete profilesByUser.guest
  safeWrite(STOREFRONT_STORAGE_KEYS.profilesByUser, profilesByUser)

  const allergiesByUser =
    safeRead<Record<string, StoredCustomerAllergy[]>>(STOREFRONT_STORAGE_KEYS.allergiesByUser) ?? {}
  const guestAllergies = allergiesByUser.guest
  const migratedAllergies: StoredCustomerAllergy[] = Array.isArray(guestAllergies)
    ? guestAllergies.map((a, idx) => ({
        ...a,
        id: `allergy-${newUserId}-${idx + 1}`,
        customer_profile_id: newProfileId,
      }))
    : []
  allergiesByUser[newUserId] = migratedAllergies
  delete allergiesByUser.guest
  safeWrite(STOREFRONT_STORAGE_KEYS.allergiesByUser, allergiesByUser)

  const tdeeByUser =
    safeRead<Record<string, Record<string, unknown> | null>>(STOREFRONT_STORAGE_KEYS.tdeeByUser) ??
    {}
  const guestResult = tdeeByUser.guest
  if (guestResult && typeof guestResult === 'object') {
    tdeeByUser[newUserId] = {
      ...guestResult,
      customer_profile: migratedProfile,
      customer_allergies: migratedAllergies,
    }
  } else {
    tdeeByUser[newUserId] = null
  }
  delete tdeeByUser.guest
  safeWrite(STOREFRONT_STORAGE_KEYS.tdeeByUser, tdeeByUser)

  return migratedProfile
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
  const expFromExpected = toIsoDate(addDays(parseIsoDate(summary.expected_date), 3))
  const expFromToday = toIsoDate(addDays(new Date(), 3))
  const defaultExpiry = expFromExpected > expFromToday ? expFromExpected : expFromToday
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

/** Check if a delivery date already has a LOCKED or CLOSED plan in Admin Planning */
export function isDeliveryDatePlanLocked(deliveryDate: string): boolean {
  if (!isMockEnabled()) return false
  const plans = safeRead<Record<string, { plan?: { status?: string } }>>(
    ADMIN_STORAGE_KEYS.planning,
  )
  const status = plans?.[deliveryDate]?.plan?.status
  return status === 'LOCKED' || status === 'CLOSED'
}

/**
 * List upcoming weekday delivery dates from D+3 onwards (within lookahead window)
 * that are currently LOCKED/CLOSED in Admin Planning so Storefront can explain why they are disabled.
 */
export function getUpcomingLockedDeliveryDates(
  now: Date = new Date(),
  lookaheadDays = 21,
): string[] {
  if (!isMockEnabled()) return []
  const plans = safeRead<Record<string, { plan?: { status?: string } }>>(
    ADMIN_STORAGE_KEYS.planning,
  )
  if (!plans) return []
  const minDate = getMinSelectableDeliveryDate(now)
  const locked: string[] = []
  for (let offset = 0; offset < lookaheadDays; offset += 1) {
    const candidate = addDays(minDate, offset)
    if (isWeekend(candidate)) continue
    const iso = toIsoDate(candidate)
    const status = plans[iso]?.plan?.status
    if (status === 'LOCKED' || status === 'CLOSED') {
      locked.push(iso)
    }
  }
  return locked
}

/**
 * F09 Cutoff -> Orders (Admin + Customer MyOrders + Checkout):
 * Transition every SCHEDULED delivery on `deliveryDate` to PLANNED, and lock parent
 * CONFIRMED orders into IN_FULFILLMENT so neither customer nor CSKH can reschedule or cancel.
 */
export function syncCutoffDeliveriesToOrders(
  deliveryDate: string,
  deliveryDayPlanId: string,
): { affectedDeliveries: number; affectedOrders: number } {
  let affectedDeliveries = 0
  const affectedOrderCodes = new Set<string>()

  // 1. Admin Orders
  const adminOrders = readOrSeed<AdminOrderRecord[]>(
    ADMIN_STORAGE_KEYS.orders,
    buildSeedAdminOrders,
  )
  let adminChanged = false
  for (const rec of adminOrders) {
    if (rec.order.status === 'CANCELLED' || rec.order.status === 'PLACED') continue
    let orderTouched = false
    for (const del of rec.deliveries) {
      if (del.delivery_date === deliveryDate && del.status === 'SCHEDULED') {
        del.status = 'PLANNED'
        del.delivery_day_plan_id = deliveryDayPlanId
        orderTouched = true
        adminChanged = true
        affectedDeliveries += 1
      }
    }
    if (orderTouched) {
      affectedOrderCodes.add(rec.order.order_code)
      if (rec.order.status === 'CONFIRMED') {
        rec.order.status = 'IN_FULFILLMENT'
      }
      rec.is_schedule_locked = true
      rec.can_cancel_order = false
      rec.cancel_block_reason =
        'Có lần giao đã được chốt kế hoạch hoặc đang chế biến — không thể hủy cả đơn.'
    }
  }
  if (adminChanged) safeWrite(ADMIN_STORAGE_KEYS.orders, adminOrders)

  // 2. Customer MyOrders
  const myOrders = readOrSeed<CustomerOrderDetail[]>(
    STOREFRONT_STORAGE_KEYS.myOrders,
    buildSeedCustomerOrders,
  )
  let myChanged = false
  for (const rec of myOrders) {
    if (rec.order.status === 'CANCELLED' || rec.order.status === 'PLACED') continue
    let orderTouched = false
    for (const del of rec.deliveries) {
      if (del.delivery_date === deliveryDate && del.status === 'SCHEDULED') {
        del.status = 'PLANNED'
        del.delivery_day_plan_id = deliveryDayPlanId
        orderTouched = true
        myChanged = true
      }
    }
    if (orderTouched) {
      affectedOrderCodes.add(rec.order.order_code)
      if (rec.order.status === 'CONFIRMED') {
        rec.order.status = 'IN_FULFILLMENT'
      }
    }
  }
  if (myChanged) safeWrite(STOREFRONT_STORAGE_KEYS.myOrders, myOrders)

  // 3. Checkout Orders (for orders placed via Checkout before customer opened /orders)
  const checkoutOrders = safeRead<CheckoutOrderRecord[]>(STOREFRONT_STORAGE_KEYS.checkoutOrders)
  if (checkoutOrders) {
    let checkoutChanged = false
    for (const rec of checkoutOrders) {
      if (rec.order.status === 'CANCELLED' || rec.order.status === 'PLACED') continue
      let orderTouched = false
      for (const del of rec.order_deliveries) {
        if (del.delivery_date === deliveryDate && del.status === 'SCHEDULED') {
          del.status = 'PLANNED'
          del.delivery_day_plan_id = deliveryDayPlanId
          orderTouched = true
          checkoutChanged = true
        }
      }
      if (orderTouched) {
        affectedOrderCodes.add(rec.order.order_code)
        if (rec.order.status === 'CONFIRMED') {
          rec.order.status = 'IN_FULFILLMENT'
        }
      }
    }
    if (checkoutChanged) safeWrite(STOREFRONT_STORAGE_KEYS.checkoutOrders, checkoutOrders)
  }

  return {
    affectedDeliveries,
    affectedOrders: affectedOrderCodes.size,
  }
}

export interface LiveDeliveryMeal {
  order_item_id: string
  meal_slot: 'BREAKFAST' | 'LUNCH' | 'DINNER'
  dish_id: string
  dish_name: string
}

export interface LiveDeliveryForDate {
  order_id: string
  order_code: string
  order_delivery_id: string
  delivery_code: string
  day_sequence: number
  delivery_date: string
  delivery_status: DeliveryStatus
  ship_to_name: string
  ship_to_phone: string
  ship_to_address: string
  order_note: string | null
  delivery_zone_id: string
  zone_name: string
  package_id: string
  package_code: string
  portion_factor: number
  meals: LiveDeliveryMeal[]
  is_live_checkout_order: boolean
}

function resolveZoneName(zoneId: string): string {
  const adminCatalog = readAdminCatalogIfPresent()
  const adminZone = adminCatalog?.delivery_zones.find((z) => z.id === zoneId)
  if (adminZone) return adminZone.name
  return MOCK_DELIVERY_ZONES.find((z) => z.id === zoneId)?.name ?? 'TP.HCM'
}

function resolvePortionFactor(packageId: string, packageCode: string): number {
  const adminCatalog = readAdminCatalogIfPresent()
  const adminPkg = adminCatalog?.packages.find(
    (p) => p.id === packageId || p.code.toUpperCase() === packageCode.toUpperCase(),
  )
  if (adminPkg) return adminPkg.portion_factor
  const mockPkg = MOCK_PACKAGES.find(
    (p) => p.id === packageId || p.code.toUpperCase() === packageCode.toUpperCase(),
  )
  return mockPkg?.portion_factor ?? 1.0
}

function resolveDishMetaForBatch(dishId: string, dishName: string) {
  const adminCatalog = readAdminCatalogIfPresent()
  const normalized = dishName.trim().toLowerCase()
  const adminDish = adminCatalog?.dishes.find(
    (d) => d.id === dishId || d.name.trim().toLowerCase() === normalized,
  )
  if (adminDish) {
    return {
      id: adminDish.id,
      name: adminDish.name,
      kcal: adminDish.kcal,
      protein_g: adminDish.protein_g,
      carb_g: adminDish.carb_g,
      fat_g: adminDish.fat_g,
      shelf_life_days: adminDish.shelf_life_days,
    }
  }
  const mockDish = MOCK_DISHES.find(
    (d) => d.id === dishId || d.name.trim().toLowerCase() === normalized,
  )
  if (mockDish) {
    return {
      id: mockDish.id,
      name: mockDish.name,
      kcal: mockDish.kcal,
      protein_g: mockDish.protein_g,
      carb_g: mockDish.carb_g,
      fat_g: mockDish.fat_g,
      shelf_life_days: mockDish.shelf_life_days,
    }
  }
  return {
    id: dishId || `dish-${Date.now()}`,
    name: dishName,
    kcal: 480,
    protein_g: 36,
    carb_g: 44,
    fat_g: 14,
    shelf_life_days: 3,
  }
}

/**
 * Collect all confirmed / active customer deliveries scheduled for `deliveryDate`
 * from both Checkout orders (newly placed) and MyOrders (including seed orders).
 */
export function collectLiveDeliveriesForDate(deliveryDate: string): LiveDeliveryForDate[] {
  const results: LiveDeliveryForDate[] = []
  const seenDeliveryCodes = new Set<string>()

  const checkoutOrders = safeRead<CheckoutOrderRecord[]>(STOREFRONT_STORAGE_KEYS.checkoutOrders) ?? []
  for (const rec of checkoutOrders) {
    if (rec.order.status === 'CANCELLED' || rec.order.status === 'PLACED') continue
    for (const del of rec.order_deliveries) {
      if (del.delivery_date !== deliveryDate || del.status === 'CANCELLED') continue
      if (seenDeliveryCodes.has(del.delivery_code)) continue
      seenDeliveryCodes.add(del.delivery_code)
      const meals: LiveDeliveryMeal[] = rec.order_items
        .filter((it) => it.item_type === 'DISH' && it.day_sequence === del.day_sequence)
        .map((it) => ({
          order_item_id: it.id,
          meal_slot: it.meal_slot,
          dish_id: it.dish_id ?? '',
          dish_name: it.dish_name ?? 'Suất ăn EatClean',
        }))
      results.push({
        order_id: rec.order.id,
        order_code: rec.order.order_code,
        order_delivery_id: del.id,
        delivery_code: del.delivery_code,
        day_sequence: del.day_sequence,
        delivery_date: del.delivery_date,
        delivery_status: del.status,
        ship_to_name: rec.order.ship_to_name,
        ship_to_phone: rec.order.ship_to_phone,
        ship_to_address: rec.order.ship_to_address,
        order_note: rec.order.order_note?.trim() || null,
        delivery_zone_id: rec.order.delivery_zone_id,
        zone_name: resolveZoneName(rec.order.delivery_zone_id),
        package_id: rec.order.package_id,
        package_code: rec.package_code,
        portion_factor: resolvePortionFactor(rec.order.package_id, rec.package_code),
        meals,
        is_live_checkout_order: true,
      })
    }
  }

  const myOrders = readOrSeed<CustomerOrderDetail[]>(
    STOREFRONT_STORAGE_KEYS.myOrders,
    buildSeedCustomerOrders,
  )
  for (const rec of myOrders) {
    if (rec.order.status === 'CANCELLED' || rec.order.status === 'PLACED') continue
    for (const del of rec.deliveries) {
      if (del.delivery_date !== deliveryDate || del.status === 'CANCELLED') continue
      if (seenDeliveryCodes.has(del.delivery_code)) continue
      seenDeliveryCodes.add(del.delivery_code)
      const meals: LiveDeliveryMeal[] = del.meals.map((m) => {
        const meta = resolveDishMetaForBatch('', m.dish_name)
        return {
          order_item_id: m.id,
          meal_slot: m.meal_slot,
          dish_id: meta.id,
          dish_name: m.dish_name,
        }
      })
      results.push({
        order_id: rec.order.id,
        order_code: rec.order.order_code,
        order_delivery_id: del.id,
        delivery_code: del.delivery_code,
        day_sequence: del.day_sequence,
        delivery_date: del.delivery_date,
        delivery_status: del.status,
        ship_to_name: rec.order.ship_to_name,
        ship_to_phone: rec.order.ship_to_phone,
        ship_to_address: rec.order.ship_to_address,
        order_note: rec.order.order_note?.trim() || null,
        delivery_zone_id: rec.order.delivery_zone_id,
        zone_name: resolveZoneName(rec.order.delivery_zone_id),
        package_id: rec.order.package_id,
        package_code: rec.package_code,
        portion_factor: resolvePortionFactor(rec.order.package_id, rec.package_code),
        meals,
        is_live_checkout_order: rec.order.id.startsWith('01937300-'),
      })
    }
  }

  return results
}

/**
 * F09 Cutoff -> F11 Production & Packing + F12 Delivery Dispatch:
 * Materialize planned production batches, A6 packing bags, and booked carrier shipments
 * for `deliveryDate` so Kitchen, Packing, and Warehouse can process newly cut-off orders end-to-end.
 */
export function syncCutoffToProductionAndDispatch(
  deliveryDate: string,
  lockedPlan: PlanningBomResponse,
): { createdBatches: number; createdPackings: number; createdDispatches: number } {
  const prodByDate = readOrSeed<Record<string, ProductionPackingData>>(
    ADMIN_STORAGE_KEYS.production,
    buildSeedProductionPackingByDate,
  )
  const dayProd: ProductionPackingData = prodByDate[deliveryDate]
    ? {
        ...prodByDate[deliveryDate],
        batches: [...prodByDate[deliveryDate].batches],
        packings: [...prodByDate[deliveryDate].packings],
        cold_storage_slots: [...prodByDate[deliveryDate].cold_storage_slots],
      }
    : buildEmptyProductionPackingData(deliveryDate)

  let createdBatches = 0
  let createdPackings = 0
  let createdDispatches = 0

  const ensureBatch = (
    id: string,
    dishId: string,
    dishName: string,
    portionFactor: number,
    plannedPortions: number,
  ) => {
    const normalized = dishName.trim().toLowerCase()
    const existing = dayProd.batches.find((b) => b.dish_name.trim().toLowerCase() === normalized)
    if (existing) return existing
    const meta = resolveDishMetaForBatch(dishId, dishName)
    const batch: ProductionBatchDetail = {
      id,
      delivery_day_plan_id: lockedPlan.plan.id,
      delivery_date: deliveryDate,
      dish_id: meta.id,
      dish_name: meta.name,
      kcal: meta.kcal,
      protein_g: meta.protein_g,
      carb_g: meta.carb_g,
      fat_g: meta.fat_g,
      shelf_life_days: meta.shelf_life_days,
      portion_factor: portionFactor,
      planned_portions: Math.max(1, plannedPortions),
      status: 'PLANNED',
      core_temp_c: null,
      qc_note: null,
      cooked_at: null,
      expiry_date: null,
      material_lots: [],
    }
    dayProd.batches.push(batch)
    createdBatches += 1
    return batch
  }

  for (const pb of lockedPlan.batches) {
    ensureBatch(pb.id, pb.dish_id, pb.dish_name, pb.portion_factor, pb.planned_portions)
  }

  const liveDeliveries = collectLiveDeliveriesForDate(deliveryDate)
  const dispatchByDate = readOrSeed<Record<string, DispatchDeliveryRecord[]>>(
    ADMIN_STORAGE_KEYS.dispatch,
    buildSeedDispatchByDate,
  )
  const dayDispatches: DispatchDeliveryRecord[] = dispatchByDate[deliveryDate]
    ? [...dispatchByDate[deliveryDate]]
    : []

  const dateCompact = deliveryDate.replace(/-/g, '').slice(2)
  const nowIso = new Date().toISOString()

  liveDeliveries.forEach((del, idx) => {
    // Guarantee every dish in the bag has a production batch so Kitchen QC -> Packing works smoothly
    // and attach any customer order_note to the relevant batch for Kitchen visibility
    for (const meal of del.meals) {
      const batch = ensureBatch(
        `pb-ord-${dateCompact}-${idx + 1}-${meal.meal_slot.toLowerCase()}`,
        meal.dish_id,
        meal.dish_name,
        del.portion_factor,
        1,
      )
      if (del.order_note) {
        const existingNotes = batch.customer_notes ?? []
        const alreadyHas = existingNotes.some(
          (n) => n.order_code === del.order_code && n.meal_slot === meal.meal_slot,
        )
        if (!alreadyHas) {
          batch.customer_notes = [
            ...existingNotes,
            {
              order_code: del.order_code,
              ship_to_name: del.ship_to_name,
              meal_slot: meal.meal_slot,
              note: del.order_note,
            },
          ]
        }
      }
    }

    const existingDispatch = dayDispatches.find(
      (r) => r.order_delivery_id === del.order_delivery_id || r.delivery_code === del.delivery_code,
    )
    const existingPacking = dayProd.packings.find(
      (p) => p.order_delivery_id === del.order_delivery_id || p.delivery_code === del.delivery_code,
    )
    const trackingCode =
      existingDispatch?.tracking_code ??
      existingPacking?.tracking_code ??
      `AHM-${dateCompact}-${String(3001 + dayDispatches.length + idx)}`

    if (!existingPacking) {
      const packingId = `pack-${del.order_delivery_id}`
      const newPacking: OrderPackingDetail = {
        id: packingId,
        order_delivery_id: del.order_delivery_id,
        delivery_code: del.delivery_code,
        delivery_date: deliveryDate,
        day_sequence: del.day_sequence,
        order_code: del.order_code,
        ship_to_name: del.ship_to_name,
        ship_to_phone: del.ship_to_phone,
        ship_to_address: del.ship_to_address,
        zone_name: del.zone_name,
        order_note: del.order_note ?? null,
        tracking_code: trackingCode,
        delivery_status: del.delivery_status === 'SCHEDULED' ? 'PLANNED' : del.delivery_status,
        packed_by_user_id: null,
        cold_storage_slot_id: null,
        packed_at: null,
        items: del.meals.map((m, mIdx) => ({
          id: `opi-${del.order_delivery_id}-${mIdx + 1}`,
          order_packing_id: packingId,
          order_item_id: m.order_item_id,
          meal_slot: m.meal_slot,
          dish_name: m.dish_name,
          is_checked: false,
          is_missing: false,
        })),
      }
      dayProd.packings.push(newPacking)
      createdPackings += 1
    } else if (del.order_note && !existingPacking.order_note) {
      existingPacking.order_note = del.order_note
    }

    if (!existingDispatch) {
      const shipmentId = `shp-cut-${del.order_delivery_id}`
      dayDispatches.push({
        order_delivery_id: del.order_delivery_id,
        delivery_code: del.delivery_code,
        order_code: del.order_code,
        delivery_date: deliveryDate,
        delivery_status: del.delivery_status === 'SCHEDULED' ? 'PLANNED' : del.delivery_status,
        ship_to_name: del.ship_to_name,
        ship_to_phone: del.ship_to_phone,
        ship_to_address: del.ship_to_address,
        delivery_zone_id: del.delivery_zone_id,
        zone_name: del.zone_name,
        cold_storage_slot_code: null,
        shipment_id: shipmentId,
        carrier_code: 'AHAMOVE',
        carrier_name: 'Ahamove',
        tracking_code: trackingCode,
        shipment_status: 'BOOKED',
        rebooked_from_tracking_code: null,
        api_retry_count: 0,
        api_last_error: null,
        events: [
          {
            id: `ev-cut-${del.order_delivery_id}`,
            shipment_id: shipmentId,
            external_event_id: `ahm_booked_${dateCompact}_${idx + 1}`,
            status: 'BOOKED',
            raw_payload: JSON.stringify({
              event: 'BOOKED',
              carrier: 'AHAMOVE',
              tracking_code: trackingCode,
              delivery_code: del.delivery_code,
              source: 'cutoff_plan_lock',
            }),
            occurred_at: nowIso,
            received_at: nowIso,
          },
        ],
      })
      createdDispatches += 1
    }
  })

  prodByDate[deliveryDate] = dayProd
  safeWrite(ADMIN_STORAGE_KEYS.production, prodByDate)

  dispatchByDate[deliveryDate] = dayDispatches
  safeWrite(ADMIN_STORAGE_KEYS.dispatch, dispatchByDate)

  // Mirror newly booked shipment tracking codes into customer MyOrders immediately
  const myOrders = readOrSeed<CustomerOrderDetail[]>(
    STOREFRONT_STORAGE_KEYS.myOrders,
    buildSeedCustomerOrders,
  )
  let myShipmentChanged = false
  for (const ord of myOrders) {
    for (const del of ord.deliveries) {
      if (del.delivery_date !== deliveryDate) continue
      const dispatchHit = dayDispatches.find(
        (r) => r.order_delivery_id === del.id || r.delivery_code === del.delivery_code,
      )
      if (!dispatchHit) continue
      const nextShipment = buildCustomerShipmentFromDispatch(dispatchHit, del.delivery_fee)
      if (nextShipment) {
        del.shipment = nextShipment
        myShipmentChanged = true
      }
    }
  }
  if (myShipmentChanged) safeWrite(STOREFRONT_STORAGE_KEYS.myOrders, myOrders)

  return { createdBatches, createdPackings, createdDispatches }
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

function resolveDeliveryRefundBreakdown(
  orderCode: string,
  deliveryCode: string,
  fallbackDishCount?: number,
): {
  dishUnitPrice: number
  deliveryDishCount: number
  deliveryAddOnAmount: number
  deliveryFee: number
} {
  const resolved = resolveOrderPaymentInfo(orderCode)
  const checkoutOrders = safeRead<CheckoutOrderRecord[]>(STOREFRONT_STORAGE_KEYS.checkoutOrders) ?? []
  const checkoutHit = checkoutOrders.find((o) => o.order.order_code === orderCode)
  if (checkoutHit) {
    const allDishes = checkoutHit.order_items.filter((i) => i.item_type === 'DISH')
    const totalMainDishes = allDishes.length || 10
    const dishUnitPrice = Math.round(checkoutHit.order.package_price / totalMainDishes)
    const matchedDel = checkoutHit.order_deliveries.find((d) => d.delivery_code === deliveryCode)
    const daySeq = matchedDel?.day_sequence ?? 1
    const delDishes = allDishes.filter((i) => i.day_sequence === daySeq)
    const delAddOns = checkoutHit.order_items.filter(
      (i) => i.item_type === 'ADDON' && i.day_sequence === daySeq,
    )
    return {
      dishUnitPrice,
      deliveryDishCount: delDishes.length || fallbackDishCount || Math.round(totalMainDishes / 5),
      deliveryAddOnAmount: delAddOns.reduce((sum, a) => sum + a.unit_price * a.quantity, 0),
      deliveryFee: matchedDel?.delivery_fee ?? resolved.delivery_fee,
    }
  }

  const myOrders = readOrSeed<CustomerOrderDetail[]>(
    STOREFRONT_STORAGE_KEYS.myOrders,
    buildSeedCustomerOrders,
  )
  const myHit = myOrders.find((o) => o.order.order_code === orderCode)
  if (myHit) {
    const totalMainDishes = myHit.deliveries.reduce((sum, d) => sum + d.meals.length, 0) || 10
    const dishUnitPrice = Math.round(myHit.order.package_price / totalMainDishes)
    const matchedDel = myHit.deliveries.find((d) => d.delivery_code === deliveryCode)
    const delAddOnAmount = (matchedDel?.addons ?? []).reduce(
      (sum, a) => sum + a.unit_price * a.quantity,
      0,
    )
    return {
      dishUnitPrice,
      deliveryDishCount:
        matchedDel?.meals.length || fallbackDishCount || Math.round(totalMainDishes / 5),
      deliveryAddOnAmount: delAddOnAmount,
      deliveryFee: matchedDel?.delivery_fee ?? resolved.delivery_fee,
    }
  }

  const adminOrders = readOrSeed<AdminOrderRecord[]>(
    ADMIN_STORAGE_KEYS.orders,
    buildSeedAdminOrders,
  )
  const adminHit = adminOrders.find((o) => o.order.order_code === orderCode)
  if (adminHit) {
    const adminCatalog = readAdminCatalogIfPresent()
    const pkg =
      adminCatalog?.packages.find(
        (p) =>
          p.id === adminHit.order.package_id ||
          p.code.toUpperCase() === adminHit.package_code.toUpperCase(),
      ) ??
      MOCK_PACKAGES.find(
        (p) =>
          p.id === adminHit.order.package_id ||
          p.code.toUpperCase() === adminHit.package_code.toUpperCase(),
      )
    const totalMainDishes: number = pkg
      ? pkg.meal_slots.reduce((s, m) => s + m.dish_count * 5, 0)
      : 10
    const safeTotal = totalMainDishes > 0 ? totalMainDishes : 10
    const dishUnitPrice = Math.round(adminHit.order.package_price / safeTotal)
    const matchedDel = adminHit.deliveries.find((d) => d.delivery_code === deliveryCode)
    return {
      dishUnitPrice,
      deliveryDishCount: fallbackDishCount || Math.round(safeTotal / 5),
      deliveryAddOnAmount: 0,
      deliveryFee: matchedDel?.delivery_fee ?? resolved.delivery_fee,
    }
  }

  return {
    dishUnitPrice: 60000,
    deliveryDishCount: fallbackDishCount ?? 2,
    deliveryAddOnAmount: 0,
    deliveryFee: resolved.delivery_fee,
  }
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
  const pricing = resolveDeliveryRefundBreakdown(
    packing.order_code,
    packing.delivery_code,
    packing.items.length,
  )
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
    delivery_fee: pricing.deliveryFee,
    case_type: 'SHORTAGE',
    reason_code: null,
    status: 'OPEN',
    description: `Bàn đóng gói báo thiếu hộp "${item.dish_name}" tại túi ${packing.delivery_code} (đơn giá suất ${pricing.dishUnitPrice.toLocaleString('vi-VN')} ₫). Đã gửi thông báo mời khách nhập tài khoản nhận hoàn.`,
    image_url: null,
    refund_bank_bin: null,
    refund_account_no: null,
    refund_account_name: null,
    handled_by_user_id: null,
    created_at: nowIso,
    resolved_at: null,
    sla_hours_elapsed: 0,
    estimated_refund_amount: pricing.dishUnitPrice,
    items: [
      {
        id: `sci-sync-${Date.now()}`,
        support_case_id: caseId,
        order_item_id: item.order_item_id,
        quantity: 1,
        item_name: item.dish_name,
        item_type: 'DISH',
        unit_price: pricing.dishUnitPrice,
      },
    ],
    has_active_refund: false,
  }

  cases.unshift(newCase)
  safeWrite(ADMIN_STORAGE_KEYS.cases, cases)
  syncAdminCaseAndRefundToCustomer(caseId, packing.delivery_date)
}

/**
 * F11 -> F08 + Customer: Revoke OPEN SHORTAGE support_case (and cancel any unapproved PENDING refund)
 * when Packer cancels the missing-box flag or checks the box into the bag.
 */
export function revokePackingShortageSupportCase(
  packing: OrderPackingDetail,
  item: OrderPackingItemDetail,
): { revoked: boolean; blockedReason?: string } {
  const adminCases = readOrSeed<AdminSupportCaseRecord[]>(
    ADMIN_STORAGE_KEYS.cases,
    buildSeedAdminSupportCases,
  )
  const adminRefunds = readOrSeed<AdminRefundRecord[]>(
    ADMIN_STORAGE_KEYS.refunds,
    buildSeedAdminRefunds,
  )

  const normalizedDish = item.dish_name.trim().toLowerCase()
  const matchedCase = adminCases.find(
    (c) =>
      c.case_type === 'SHORTAGE' &&
      c.delivery_code === packing.delivery_code &&
      c.status === 'OPEN' &&
      c.items.some(
        (ci) =>
          ci.order_item_id === item.order_item_id ||
          ci.item_name.trim().toLowerCase() === normalizedDish,
      ),
  )
  if (!matchedCase) return { revoked: false }

  const lockedRefund = adminRefunds.find(
    (r) =>
      r.support_case_id === matchedCase.id &&
      (r.status === 'PROCESSING' || r.status === 'SUCCEEDED'),
  )
  if (lockedRefund) {
    return {
      revoked: false,
      blockedReason: `Hồ sơ thiếu hộp ${matchedCase.case_code} đã có lệnh hoàn tiền ${lockedRefund.refund_code} đang xử lý/đã chi — không thể hủy báo thiếu hộp.`,
    }
  }

  const nextAdminCases = adminCases.filter((c) => c.id !== matchedCase.id)
  safeWrite(ADMIN_STORAGE_KEYS.cases, nextAdminCases)

  const nextAdminRefunds = adminRefunds.filter((r) => r.support_case_id !== matchedCase.id)
  if (nextAdminRefunds.length !== adminRefunds.length) {
    safeWrite(ADMIN_STORAGE_KEYS.refunds, nextAdminRefunds)
  }

  const customerCases = readOrSeed<SupportCaseDetail[]>(
    STOREFRONT_STORAGE_KEYS.supportCases,
    buildSeedSupportCases,
  )
  const nextCustomerCases = customerCases.filter(
    (c) => c.id !== matchedCase.id && c.case_code !== matchedCase.case_code,
  )
  if (nextCustomerCases.length !== customerCases.length) {
    safeWrite(STOREFRONT_STORAGE_KEYS.supportCases, nextCustomerCases)
  }

  return { revoked: true }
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

export function buildCustomerShipmentFromDispatch(
  dispatchRec: DispatchDeliveryRecord,
  deliveryFee: number,
): Shipment | null {
  if (!dispatchRec.tracking_code || !dispatchRec.carrier_code) return null
  const earliestEvent = dispatchRec.events[dispatchRec.events.length - 1]
  return {
    id: dispatchRec.shipment_id ?? `shp-${dispatchRec.order_delivery_id}`,
    order_delivery_id: dispatchRec.order_delivery_id,
    carrier_id: dispatchRec.carrier_code === 'GRAB_EXPRESS' ? 'car-grab' : 'car-ahamove',
    carrier_code: dispatchRec.carrier_code,
    carrier_name:
      dispatchRec.carrier_name ??
      (dispatchRec.carrier_code === 'GRAB_EXPRESS' ? 'GrabExpress' : 'Ahamove'),
    tracking_code: dispatchRec.tracking_code,
    fee: deliveryFee,
    is_simulated: true,
    is_active: true,
    status: dispatchRec.shipment_status ?? 'BOOKED',
    booked_at: earliestEvent?.occurred_at ?? new Date().toISOString(),
  }
}

export function findDispatchRecordForDelivery(
  orderDeliveryId: string,
  deliveryCode: string,
): DispatchDeliveryRecord | null {
  const byDate = safeRead<Record<string, DispatchDeliveryRecord[]>>(ADMIN_STORAGE_KEYS.dispatch)
  if (!byDate) return null
  for (const list of Object.values(byDate)) {
    const hit = list.find(
      (r) => r.order_delivery_id === orderDeliveryId || r.delivery_code === deliveryCode,
    )
    if (hit) return hit
  }
  return null
}

/** F12 -> F11 & Customer MyOrders: Update tracking_code / shipment after retry or rebook */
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

  const dispatchHit = findDispatchRecordForDelivery('', deliveryCode)
  if (dispatchHit) {
    const myOrders = readOrSeed<CustomerOrderDetail[]>(
      STOREFRONT_STORAGE_KEYS.myOrders,
      buildSeedCustomerOrders,
    )
    let myChanged = false
    for (const ord of myOrders) {
      for (const del of ord.deliveries) {
        if (del.delivery_code === deliveryCode || del.id === dispatchHit.order_delivery_id) {
          const nextShipment = buildCustomerShipmentFromDispatch(dispatchHit, del.delivery_fee)
          if (nextShipment) {
            del.shipment = nextShipment
            myChanged = true
          }
        }
      }
    }
    if (myChanged) safeWrite(STOREFRONT_STORAGE_KEYS.myOrders, myOrders)
  }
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
  const prodByDate = safeRead<Record<string, ProductionPackingData>>(ADMIN_STORAGE_KEYS.production)
  const matchedPacking = prodByDate?.[rec.delivery_date]?.packings.find(
    (p) => p.delivery_code === rec.delivery_code || p.order_delivery_id === rec.order_delivery_id,
  )
  const pricing = resolveDeliveryRefundBreakdown(
    rec.order_code,
    rec.delivery_code,
    matchedPacking?.items.length,
  )

  // Subtract any non-rejected SHORTAGE cases already opened for this exact delivery_code
  // so missing boxes are never double-refunded when delivery also fails.
  const shortageCases = cases.filter(
    (c) =>
      c.case_type === 'SHORTAGE' &&
      c.delivery_code === rec.delivery_code &&
      c.status !== 'REJECTED',
  )
  const alreadyShortageAmount = shortageCases.reduce((sum, c) => sum + c.estimated_refund_amount, 0)
  const shortageBoxCount = shortageCases.reduce(
    (sum, c) => sum + c.items.reduce((s, ci) => s + ci.quantity, 0),
    0,
  )
  const remainingDishCount = Math.max(0, pricing.deliveryDishCount - shortageBoxCount)
  const grossMealValue =
    pricing.deliveryDishCount * pricing.dishUnitPrice + pricing.deliveryAddOnAmount
  const remainingMealValue = Math.max(0, grossMealValue - alreadyShortageAmount)
  const estimatedRefundAmount = remainingMealValue + pricing.deliveryFee

  const nowIso = new Date().toISOString()
  const caseId = `01937600-0000-7000-8000-${Date.now().toString().slice(-12)}`
  const items: AdminSupportCaseRecord['items'] = []
  if (remainingDishCount > 0) {
    items.push({
      id: `sci-fail-dish-${Date.now()}`,
      support_case_id: caseId,
      order_item_id: `del-all-${rec.delivery_code}`,
      quantity: remainingDishCount,
      item_name:
        shortageBoxCount > 0
          ? `${remainingDishCount} suất ăn thực giao túi ${rec.delivery_code} (đã trừ ${shortageBoxCount} hộp thiếu) + phí giao ${pricing.deliveryFee.toLocaleString('vi-VN')} ₫`
          : `Toàn bộ ${remainingDishCount} suất ăn túi ${rec.delivery_code} + phí giao ${pricing.deliveryFee.toLocaleString('vi-VN')} ₫`,
      item_type: 'DISH',
      unit_price: pricing.dishUnitPrice,
    })
  }
  if (pricing.deliveryAddOnAmount > 0) {
    items.push({
      id: `sci-fail-addon-${Date.now()}`,
      support_case_id: caseId,
      order_item_id: `del-addon-${rec.delivery_code}`,
      quantity: 1,
      item_name: `Sản phẩm mua kèm trong lần giao ${rec.delivery_code}`,
      item_type: 'ADDON',
      unit_price: pricing.deliveryAddOnAmount,
    })
  }

  const shortageNote =
    shortageBoxCount > 0
      ? ` (đã khấu trừ ${shortageBoxCount} hộp thiếu trị giá ${alreadyShortageAmount.toLocaleString('vi-VN')} ₫ đang hoàn riêng)`
      : ''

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
    delivery_fee: pricing.deliveryFee,
    case_type: 'DELIVERY_FAILED',
    reason_code: null,
    status: 'OPEN',
    description: `Đối tác ${rec.carrier_name ?? 'vận chuyển'} báo giao thất bại cho túi ${rec.delivery_code}${shortageNote}. Cần CSKH liên hệ khách xác định nguyên nhân.`,
    image_url: null,
    refund_bank_bin: null,
    refund_account_no: null,
    refund_account_name: null,
    handled_by_user_id: null,
    created_at: nowIso,
    resolved_at: null,
    sla_hours_elapsed: 0,
    estimated_refund_amount: estimatedRefundAmount,
    items,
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

  const dispatchHit = findDispatchRecordForDelivery(orderDeliveryId, deliveryCode)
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
        if (dispatchHit) {
          const syncedShipment = buildCustomerShipmentFromDispatch(dispatchHit, del.delivery_fee)
          if (syncedShipment) {
            del.shipment = syncedShipment
          }
        }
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

/** Storefront MyOrders -> Admin Orders & Checkout Orders: Sync rescheduled 5 delivery dates, meals, and rescheduled_at */
export function syncCustomerOrderDatesToAdmin(detail: CustomerOrderDetail): void {
  const adminOrders = readOrSeed<AdminOrderRecord[]>(
    ADMIN_STORAGE_KEYS.orders,
    buildSeedAdminOrders,
  )
  let changed = false
  for (const rec of adminOrders) {
    if (rec.order.order_code !== detail.order.order_code) continue
    rec.order = {
      ...rec.order,
      rescheduled_at: detail.order.rescheduled_at,
    }
    rec.deliveries = rec.deliveries.map((del, idx) => ({
      ...del,
      delivery_date: detail.deliveries[idx]?.delivery_date ?? del.delivery_date,
    }))
    changed = true
  }
  if (changed) safeWrite(ADMIN_STORAGE_KEYS.orders, adminOrders)

  const checkoutOrders = safeRead<CheckoutOrderRecord[]>(STOREFRONT_STORAGE_KEYS.checkoutOrders)
  if (checkoutOrders) {
    let checkoutChanged = false
    for (const rec of checkoutOrders) {
      if (rec.order.order_code !== detail.order.order_code) continue
      rec.order = {
        ...rec.order,
        rescheduled_at: detail.order.rescheduled_at,
      }
      rec.order_deliveries = rec.order_deliveries.map((del, idx) => ({
        ...del,
        delivery_date: detail.deliveries[idx]?.delivery_date ?? del.delivery_date,
      }))
      // Also update dish names on checkout order_items to match the newly rescheduled week menu
      rec.order_items = rec.order_items.map((item) => {
        if (item.item_type !== 'DISH') return item
        const matchedDel = detail.deliveries.find((d) => d.day_sequence === item.day_sequence)
        const matchedMeal = matchedDel?.meals.find((m) => m.id === item.id || m.meal_slot === item.meal_slot)
        if (!matchedMeal) return item
        const meta = resolveDishMetaForBatch(item.dish_id ?? '', matchedMeal.dish_name)
        return {
          ...item,
          dish_id: meta.id,
          dish_name: matchedMeal.dish_name,
        }
      })
      checkoutChanged = true
    }
    if (checkoutChanged) safeWrite(STOREFRONT_STORAGE_KEYS.checkoutOrders, checkoutOrders)
  }
}

/**
 * Storefront MyOrders -> Admin Orders & Checkout Orders:
 * When customer cancels an UNPAID (PLACED) order, mark order/deliveries/payment as CANCELLED
 * WITHOUT opening any CSKH support_case or refund record.
 */
export function syncCustomerUnpaidCancelToAdmin(detail: CustomerOrderDetail): void {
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
      payment_status: 'CANCELLED',
      deliveries: adminOrders[adminIdx].deliveries.map((d) => ({ ...d, status: 'CANCELLED' })),
      is_schedule_locked: true,
      can_cancel_order: false,
      cancel_block_reason: 'Đơn hàng này đã bị hủy.',
    }
    safeWrite(ADMIN_STORAGE_KEYS.orders, adminOrders)
  }

  const checkoutOrders = safeRead<CheckoutOrderRecord[]>(STOREFRONT_STORAGE_KEYS.checkoutOrders)
  if (checkoutOrders) {
    const nextCheckout = checkoutOrders.map((rec) =>
      rec.order.order_code === detail.order.order_code || rec.order.id === detail.order.id
        ? {
            ...rec,
            order: { ...rec.order, status: 'CANCELLED' as const },
            payment: { ...rec.payment, status: 'CANCELLED' as const },
            order_deliveries: rec.order_deliveries.map((d) => ({
              ...d,
              status: 'CANCELLED' as const,
            })),
          }
        : rec,
    )
    safeWrite(STOREFRONT_STORAGE_KEYS.checkoutOrders, nextCheckout)
  }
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

/** Customer Support (submitRefundAccount on SHORTAGE / FAILED refund / bank-only save) -> Admin Cases & Refunds */
export function syncCustomerRefundAccountToAdmin(
  detail: SupportCaseDetail,
  newRefund: Refund | null,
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
      has_active_refund: newRefund ? true : adminCases[caseIdx].has_active_refund,
    }
    safeWrite(ADMIN_STORAGE_KEYS.cases, adminCases)
  } else {
    syncCustomerSupportCaseToAdmin(detail)
  }

  if (!newRefund) return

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
  const catalog = readOrSeed<AdminCatalogSystemData>(
    ADMIN_STORAGE_KEYS.catalog,
    buildSeedCatalogSystemData,
  )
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

const AUTO_WEEK_PREFIX_RE = /^(Tuần hiện tại|Tuần sau|Tuần \+\d+(?:\s*\(Bản nháp\))?)\s*\(/
const SEED_WEEK_ID_RE = /^(wm-[1-5]|wm-auto-|wm-draft-)/
const SEED_DRAFT_ID_RE = /^(wm-5|wm-draft-)/

function getRollingBaseMonday(today: Date = new Date()): Date {
  return today.getDay() === 0 || today.getDay() === 6
    ? getMondayOfWeek(addDays(today, today.getDay() === 6 ? 2 : 1))
    : getMondayOfWeek(today)
}

/**
 * Keep cached Admin Catalog weekly_menus synchronized with the current calendar date:
 * - Always guarantee a 4-week rolling window of published weekly menus (currentMonday + 0..3 weeks)
 *   plus 1 upcoming draft week (+4) with dish-no-recipe for Admin publish-validation tests.
 * - Upgrade stale seed drafts (e.g. wm-5 from an earlier test date) once their week enters
 *   the 4-week published window, and drop obsolete past seed weeks.
 * - Preserve all Admin edits to existing dishes, recipes, packages, users, and manual draft menus.
 */
export function reconcileRollingWeeklyMenus(
  data: AdminCatalogSystemData,
  now: Date = new Date(),
): { data: AdminCatalogSystemData; changed: boolean } {
  const baseMonday = getRollingBaseMonday(now)
  const baseMondayIso = toIsoDate(baseMonday)
  const publishedStarts = [0, 1, 2, 3].map((w) => toIsoDate(addDays(baseMonday, w * 7)))
  const draftStart = toIsoDate(addDays(baseMonday, 4 * 7))

  const hasStalePastSeed = data.weekly_menus.some(
    (w) => w.week_start_date < baseMondayIso && SEED_WEEK_ID_RE.test(w.id),
  )
  const needsPublishedUpdate = publishedStarts.some((ws) => {
    const found = data.weekly_menus.find((w) => w.week_start_date === ws)
    if (!found) return true
    if (SEED_DRAFT_ID_RE.test(found.id) && found.published_at === null) return true
    return false
  })
  const hasDraftOrFuture = data.weekly_menus.some((w) => w.week_start_date === draftStart)

  if (!hasStalePastSeed && !needsPublishedUpdate && hasDraftOrFuture) {
    return { data, changed: false }
  }

  const freshSeed = buildSeedCatalogSystemData(now)
  const freshByStart = new Map(freshSeed.weekly_menus.map((w) => [w.week_start_date, w]))

  const nextMenus = data.weekly_menus
    .filter((w) => {
      if (w.week_start_date < baseMondayIso && SEED_WEEK_ID_RE.test(w.id)) {
        return false
      }
      if (
        SEED_DRAFT_ID_RE.test(w.id) &&
        w.published_at === null &&
        publishedStarts.includes(w.week_start_date)
      ) {
        return false
      }
      return true
    })
    .map((w) => {
      const freshMatch = freshByStart.get(w.week_start_date)
      if (
        freshMatch &&
        AUTO_WEEK_PREFIX_RE.test(w.week_label) &&
        w.week_label !== freshMatch.week_label
      ) {
        return { ...w, week_label: freshMatch.week_label }
      }
      return w
    })

  const usedIds = new Set(nextMenus.map((w) => w.id))
  const existingStarts = new Set(nextMenus.map((w) => w.week_start_date))

  for (const ws of publishedStarts) {
    if (!existingStarts.has(ws)) {
      const seedWeek = freshByStart.get(ws)
      if (seedWeek) {
        const id = usedIds.has(seedWeek.id) ? `wm-auto-${ws}` : seedWeek.id
        usedIds.add(id)
        existingStarts.add(ws)
        nextMenus.push({
          ...seedWeek,
          id,
        })
      }
    }
  }

  if (!existingStarts.has(draftStart)) {
    const seedDraft = freshByStart.get(draftStart)
    if (seedDraft) {
      const id = usedIds.has(seedDraft.id) ? `wm-draft-${draftStart}` : seedDraft.id
      usedIds.add(id)
      existingStarts.add(draftStart)
      nextMenus.push({
        ...seedDraft,
        id,
      })
    }
  }

  nextMenus.sort((a, b) => a.week_start_date.localeCompare(b.week_start_date))

  const needsNoRecipeDish = nextMenus.some((w) =>
    w.menu_items.some((mi) => mi.dish_id === 'dish-no-recipe'),
  )
  let nextDishes = data.dishes
  if (needsNoRecipeDish && !data.dishes.some((d) => d.id === 'dish-no-recipe')) {
    const seedNoRecipe = freshSeed.dishes.find((d) => d.id === 'dish-no-recipe')
    if (seedNoRecipe) {
      nextDishes = [...data.dishes, seedNoRecipe]
    }
  }

  return {
    data: {
      ...data,
      dishes: nextDishes,
      weekly_menus: nextMenus,
    },
    changed: true,
  }
}

/** Read Admin Catalog if initialized (without forcing seed if not needed) */
export function readAdminCatalogIfPresent(): AdminCatalogSystemData | null {
  const existing = safeRead<AdminCatalogSystemData>(ADMIN_STORAGE_KEYS.catalog)
  if (!existing) return null
  const { data, changed } = reconcileRollingWeeklyMenus(existing)
  if (changed) {
    safeWrite(ADMIN_STORAGE_KEYS.catalog, data)
  }
  return data
}

export function readOrSeedAdminCatalog(): AdminCatalogSystemData {
  const seededOrExisting = readOrSeed<AdminCatalogSystemData>(
    ADMIN_STORAGE_KEYS.catalog,
    buildSeedCatalogSystemData,
  )
  const { data, changed } = reconcileRollingWeeklyMenus(seededOrExisting)
  if (changed) {
    safeWrite(ADMIN_STORAGE_KEYS.catalog, data)
  }
  return data
}
