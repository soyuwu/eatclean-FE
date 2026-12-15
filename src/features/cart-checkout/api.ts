import {
  getActiveStorageOwnerKey,
  getCurrentMockSession,
  getCustomerProfileIdForUser,
  isDeliveryDatePlanLocked,
  readAdminCatalogIfPresent,
  readUserAllergies,
  syncCustomerOrderToAdmin,
} from '../../shared/admin/mockSync'
import { apiRequest, isMockEnabled, mockDelay } from '../../shared/api/client'
import { formatDateVn } from '../../shared/utils/format'
import { buildEffectiveMockCatalog } from '../meal-catalog/api'
import {
  addDays,
  buildFiveDaySchedule,
  getMinSelectableDeliveryDate,
  isDeliveryDateDisabled,
  parseIsoDate,
  toIsoDate,
} from '../meal-catalog/schedule'
import type { WeeklyMenu } from '../meal-catalog/types'
import {
  MOCK_ADD_ON_PRODUCTS,
  MOCK_ZONE_DELIVERY_FEES,
} from './mock'
import type {
  AddOnProduct,
  CheckoutOrderRecord,
  CreateOrderRequest,
  OrderDelivery,
  Payment,
} from './types'

const ORDERS_STORAGE_KEY = 'eatclean_mock_orders_v1'
const DRAFT_SELECTION_KEY = 'eatclean_selected_plan_draft_v1'

export interface SavedPlanDraft {
  package_id: string
  package_code: string
  delivery_zone_id: string
  start_delivery_date: string
  saved_at: string
}

function readOrders(): CheckoutOrderRecord[] {
  try {
    const raw = window.localStorage.getItem(ORDERS_STORAGE_KEY)
    if (!raw) return []
    return JSON.parse(raw) as CheckoutOrderRecord[]
  } catch {
    return []
  }
}

function writeOrders(records: CheckoutOrderRecord[]): void {
  try {
    window.localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(records))
  } catch {
    // Ignore storage quota errors
  }
}

export function readSavedPlanDraft(): SavedPlanDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_SELECTION_KEY)
    if (!raw) return null
    return JSON.parse(raw) as SavedPlanDraft
  } catch {
    return null
  }
}

function generateOrderCode(): string {
  const now = new Date()
  const yy = String(now.getFullYear()).slice(-2)
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  const seq = String(Math.floor(1000 + Math.random() * 9000))
  return `EC-${yy}${mm}${dd}-${seq}`
}

function computePaymentExpiryIso(): string {
  const now = new Date()
  const plus15 = new Date(now.getTime() + 15 * 60 * 1000)
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59)
  const effective = plus15.getTime() < endOfDay.getTime() ? plus15 : endOfDay
  return effective.toISOString()
}

function isSameCalendarDate(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

export function findLockedDatesInSchedule(dates: string[]): string[] {
  return dates.filter((d) => isDeliveryDatePlanLocked(d))
}

export function findNextUnlockedStartDate(
  now: Date = new Date(),
  weeklyMenus?: Pick<WeeklyMenu, 'week_start_date' | 'published_at'>[],
): string {
  const effectiveMenus = weeklyMenus ?? buildEffectiveMockCatalog().weekly_menus
  const minDate = getMinSelectableDeliveryDate(now)
  let firstUnlockedFallback: string | null = null

  for (let offset = 0; offset < 45; offset += 1) {
    const candidate = addDays(minDate, offset)
    if (isDeliveryDateDisabled(candidate, now)) continue
    const candidateIso = toIsoDate(candidate)
    const fiveDays = buildFiveDaySchedule(candidateIso, effectiveMenus)
    const allUnlocked = fiveDays.every((day) => !isDeliveryDatePlanLocked(day.delivery_date))
    if (!allUnlocked) continue
    if (!firstUnlockedFallback) firstUnlockedFallback = candidateIso
    if (effectiveMenus.length === 0 || fiveDays.every((day) => day.is_menu_published)) {
      return candidateIso
    }
  }
  return firstUnlockedFallback ?? toIsoDate(minDate)
}

export async function getAddOnProducts(signal?: AbortSignal): Promise<AddOnProduct[]> {
  if (isMockEnabled()) {
    await mockDelay(180, signal)
    const adminCatalog = readAdminCatalogIfPresent()
    if (adminCatalog) {
      const refById = new Map(MOCK_ADD_ON_PRODUCTS.map((a) => [a.id, a]))
      return adminCatalog.add_on_products
        .filter((p) => p.is_active)
        .map((p) => {
          const ref = refById.get(p.id)
          return {
            id: p.id,
            name: p.name,
            price: p.price,
            is_active: p.is_active,
            unit_label: ref?.unit_label ?? 'phần',
            image_url: ref?.image_url ?? '/images/addon-juice.jpg',
          }
        })
    }
    return MOCK_ADD_ON_PRODUCTS.filter((p) => p.is_active)
  }
  return apiRequest<AddOnProduct[]>('/add-on-products', { signal })
}

export async function getCustomerAllergenIds(signal?: AbortSignal): Promise<string[]> {
  if (isMockEnabled()) {
    await mockDelay(120, signal)
    const ownerKey = getActiveStorageOwnerKey()
    return readUserAllergies(ownerKey)
      .map((item) => item.allergen_id)
      .filter((id): id is string => typeof id === 'string' && id.length > 0)
  }
  return apiRequest<string[]>('/account/allergies', { signal })
}

export async function getDeliveryFeeQuote(
  delivery_zone_id: string,
  signal?: AbortSignal,
): Promise<{ delivery_fee_per_day: number; total_delivery_fee: number }> {
  if (isMockEnabled()) {
    await mockDelay(150, signal)
    const perDay = MOCK_ZONE_DELIVERY_FEES[delivery_zone_id] ?? 22000
    return {
      delivery_fee_per_day: perDay,
      total_delivery_fee: perDay * 5,
    }
  }
  return apiRequest<{ delivery_fee_per_day: number; total_delivery_fee: number }>(
    `/shipping/quote?delivery_zone_id=${encodeURIComponent(delivery_zone_id)}`,
    { signal },
  )
}

export async function createOrderAndPayment(
  payload: CreateOrderRequest,
): Promise<CheckoutOrderRecord> {
  if (isMockEnabled()) {
    await mockDelay(300)
    const now = new Date()
    const nowIso = now.toISOString()

    const scheduledDates = payload.delivery_dates.slice(0, 5)
    if (scheduledDates.length < 5) {
      throw new Error('Lịch giao phải đủ 5 ngày giao hàng hợp lệ.')
    }
    if (isDeliveryDateDisabled(parseIsoDate(scheduledDates[0]), now)) {
      throw new Error(
        `Ngày bắt đầu giao ${formatDateVn(scheduledDates[0])} không hợp lệ (chỉ nhận T2–T6 từ D+3 trở đi).`,
      )
    }
    const lockedDates = findLockedDatesInSchedule(scheduledDates)
    if (lockedDates.length > 0) {
      throw new Error(
        `Ngày giao ${lockedDates.map(formatDateVn).join(', ')} đã bị khóa sổ chốt nhu cầu (LOCKED) — vui lòng chọn ngày bắt đầu giao khác.`,
      )
    }

    const orderId = `01937300-0000-7000-8000-${Date.now().toString().slice(-12)}`
    const orderCode = generateOrderCode()

    const addOnTotal = payload.items
      .filter((item) => item.item_type === 'ADDON')
      .reduce((sum, item) => sum + item.unit_price * item.quantity, 0)

    const totalAmount = payload.package_price + payload.delivery_fee_per_day * 5 + addOnTotal

    const orderItems = payload.items.map((item, idx) => ({
      id: `01937301-0000-7000-8000-${String(Date.now() + idx).slice(-12)}`,
      order_id: orderId,
      day_sequence: item.day_sequence,
      meal_slot: item.meal_slot,
      slot_index: item.slot_index,
      item_type: item.item_type,
      dish_id: item.dish_id,
      dish_name: item.dish_name,
      add_on_product_id: item.add_on_product_id,
      add_on_name: item.add_on_name,
      quantity: item.quantity,
      unit_price: item.unit_price,
    }))

    const orderDeliveries: OrderDelivery[] = payload.delivery_dates.slice(0, 5).map((dateIso, i) => {
      const seq = (i + 1) as 1 | 2 | 3 | 4 | 5
      return {
        id: `01937302-0000-7000-8000-${String(Date.now() + i).slice(-12)}`,
        order_id: orderId,
        delivery_day_plan_id: null,
        delivery_code: `${orderCode}-${seq}`,
        day_sequence: seq,
        delivery_date: dateIso,
        original_delivery_date: dateIso,
        delivery_fee: payload.delivery_fee_per_day,
        status: 'SCHEDULED',
      }
    })

    const payment: Payment = {
      id: `01937303-0000-7000-8000-${Date.now().toString().slice(-12)}`,
      order_id: orderId,
      payos_order_code: Number(String(Date.now()).slice(-9)),
      payment_link_id: `payos_${orderCode}`,
      transaction_ref: null,
      amount: totalAmount,
      status: 'UNPAID',
      expires_at: computePaymentExpiryIso(),
      paid_at: null,
    }

    const session = getCurrentMockSession()
    if (!session) {
      throw new Error('Vui lòng đăng nhập tài khoản trước khi đặt đơn hàng.')
    }
    const customerProfileId = getCustomerProfileIdForUser(session.user.id)

    const record: CheckoutOrderRecord = {
      order: {
        id: orderId,
        order_code: orderCode,
        customer_profile_id: customerProfileId,
        package_id: payload.package_id,
        package_price: payload.package_price,
        ship_to_name: payload.ship_to_name.trim(),
        ship_to_phone: payload.ship_to_phone.trim(),
        ship_to_address: payload.ship_to_address.trim(),
        delivery_zone_id: payload.delivery_zone_id,
        order_note: payload.order_note?.trim() || null,
        custom_count: payload.custom_count,
        allergen_confirmed_at: payload.allergen_confirmed_at,
        status: 'PLACED',
        placed_at: nowIso,
        confirmed_at: null,
        rescheduled_at: null,
      },
      package_code: payload.package_code,
      package_name: payload.package_name,
      order_items: orderItems,
      order_deliveries: orderDeliveries,
      payment,
    }

    const existing = readOrders()
    writeOrders([record, ...existing])
    syncCustomerOrderToAdmin(record)
    return record
  }

  return apiRequest<CheckoutOrderRecord>('/orders', {
    method: 'POST',
    body: payload,
  })
}

function getActiveCheckoutProfileId(): string | null {
  const session = getCurrentMockSession()
  if (!session) return null
  return getCustomerProfileIdForUser(session.user.id)
}

export async function getCheckoutOrder(
  orderCode: string,
  signal?: AbortSignal,
): Promise<CheckoutOrderRecord | null> {
  if (isMockEnabled()) {
    await mockDelay(200, signal)
    const profileId = getActiveCheckoutProfileId()
    if (!profileId) return null
    return (
      readOrders().find(
        (r) =>
          r.order.order_code === orderCode && r.order.customer_profile_id === profileId,
      ) ?? null
    )
  }
  return apiRequest<CheckoutOrderRecord>(`/orders/${encodeURIComponent(orderCode)}/checkout`, {
    signal,
  })
}

export async function simulatePaymentSuccess(orderCode: string): Promise<CheckoutOrderRecord> {
  if (isMockEnabled()) {
    await mockDelay(300)
    const profileId = getActiveCheckoutProfileId()
    if (!profileId) {
      throw new Error('Vui lòng đăng nhập đúng tài khoản đặt hàng để xác nhận thanh toán.')
    }
    const nowIso = new Date().toISOString()
    const records = readOrders()
    const target = records.find(
      (rec) =>
        rec.order.order_code === orderCode && rec.order.customer_profile_id === profileId,
    )
    if (!target) throw new Error('Không tìm thấy đơn hàng thuộc tài khoản của bạn.')
    if (target.order.status !== 'PLACED') {
      throw new Error('Đơn hàng không còn ở trạng thái chờ thanh toán.')
    }
    const lockedDates = findLockedDatesInSchedule(
      target.order_deliveries.map((d) => d.delivery_date),
    )
    if (lockedDates.length > 0) {
      throw new Error(
        `Ngày giao ${lockedDates.map(formatDateVn).join(', ')} đã bị khóa sổ chốt nhu cầu (LOCKED) trước khi hoàn tất thanh toán. Vui lòng bấm "Tạo lại mã thanh toán mới" để cập nhật sang ngày giao mở gần nhất.`,
      )
    }

    let updated: CheckoutOrderRecord | null = null

    const next = records.map((rec) => {
      if (rec.order.order_code !== orderCode) return rec
      updated = {
        ...rec,
        order: {
          ...rec.order,
          status: 'CONFIRMED',
          confirmed_at: nowIso,
        },
        payment: {
          ...rec.payment,
          status: 'PAID',
          transaction_ref: `PAYOS-TX-${Date.now().toString().slice(-8)}`,
          paid_at: nowIso,
        },
      }
      return updated
    })

    if (!updated) throw new Error('Không tìm thấy đơn hàng cần xác nhận.')
    writeOrders(next)
    syncCustomerOrderToAdmin(updated)
    return updated
  }

  return apiRequest<CheckoutOrderRecord>(
    `/payments/${encodeURIComponent(orderCode)}/simulate-paid`,
    { method: 'POST' },
  )
}

export async function expirePaymentLink(orderCode: string): Promise<CheckoutOrderRecord> {
  if (isMockEnabled()) {
    await mockDelay(200)
    const profileId = getActiveCheckoutProfileId()
    if (!profileId) {
      throw new Error('Vui lòng đăng nhập đúng tài khoản đặt hàng để thao tác.')
    }
    const records = readOrders()
    const target = records.find(
      (rec) =>
        rec.order.order_code === orderCode && rec.order.customer_profile_id === profileId,
    )
    if (!target) throw new Error('Không tìm thấy đơn hàng thuộc tài khoản của bạn.')
    if (
      target.order.status !== 'PLACED' ||
      target.payment.status === 'PAID' ||
      target.payment.status === 'CANCELLED'
    ) {
      throw new Error('Chỉ đơn hàng đang chờ thanh toán mới có thể hết hạn liên kết VietQR.')
    }

    let updated: CheckoutOrderRecord | null = null

    const next = records.map((rec) => {
      if (rec.order.order_code !== orderCode) return rec
      updated = {
        ...rec,
        payment: {
          ...rec.payment,
          status: 'EXPIRED',
          expires_at: new Date(Date.now() - 1000).toISOString(),
        },
      }
      return updated
    })

    if (!updated) throw new Error('Không tìm thấy đơn hàng.')
    writeOrders(next)
    syncCustomerOrderToAdmin(updated)
    return updated
  }

  return apiRequest<CheckoutOrderRecord>(
    `/payments/${encodeURIComponent(orderCode)}/expire`,
    { method: 'POST' },
  )
}

export async function recreatePaymentLink(orderCode: string): Promise<CheckoutOrderRecord> {
  if (isMockEnabled()) {
    await mockDelay(250)
    const profileId = getActiveCheckoutProfileId()
    if (!profileId) {
      throw new Error('Vui lòng đăng nhập đúng tài khoản đặt hàng để tạo lại link thanh toán.')
    }
    const now = new Date()
    const records = readOrders()
    const target = records.find(
      (rec) =>
        rec.order.order_code === orderCode && rec.order.customer_profile_id === profileId,
    )
    if (!target) {
      throw new Error('Không tìm thấy đơn hàng thuộc tài khoản của bạn để tạo lại link thanh toán.')
    }
    if (target.order.status !== 'PLACED') {
      throw new Error('Chỉ đơn đang chờ thanh toán mới được tạo lại link VietQR.')
    }

    const placedAt = new Date(target.order.placed_at)
    if (now.getTime() - placedAt.getTime() >= 24 * 60 * 60 * 1000) {
      const cancelledRecords = records.map((rec) =>
        rec.order.order_code === orderCode
          ? {
              ...rec,
              order: { ...rec.order, status: 'CANCELLED' as const },
              payment: { ...rec.payment, status: 'CANCELLED' as const },
            }
          : rec,
      )
      writeOrders(cancelledRecords)
      const cancelledHit = cancelledRecords.find((r) => r.order.order_code === orderCode)
      if (cancelledHit) syncCustomerOrderToAdmin(cancelledHit)
      throw new Error('Đơn hàng đã quá hạn 24 giờ chưa thanh toán và tự động hủy. Vui lòng đặt đơn mới.')
    }

    let nextDeliveries = target.order_deliveries
    const crossedIntoNewDay = !isSameCalendarDate(placedAt, now)
    const firstDateIso = target.order_deliveries[0]?.delivery_date
    const firstDateInvalidForToday = firstDateIso
      ? isDeliveryDateDisabled(parseIsoDate(firstDateIso), now)
      : true
    const hasLockedDeliveryDate = target.order_deliveries.some((d) =>
      isDeliveryDatePlanLocked(d.delivery_date),
    )

    if (crossedIntoNewDay || firstDateInvalidForToday || hasLockedDeliveryDate) {
      const recalculatedStart =
        firstDateInvalidForToday || hasLockedDeliveryDate
          ? findNextUnlockedStartDate(now)
          : firstDateIso
      const catalogMenus = buildEffectiveMockCatalog().weekly_menus
      const recalculatedSchedule = buildFiveDaySchedule(recalculatedStart, catalogMenus)
      if (recalculatedSchedule.some((day) => !day.is_menu_published)) {
        throw new Error(
          'Lịch 5 ngày giao dự kiến mới rơi vào tuần chưa công bố thực đơn. Vui lòng đặt lại đơn mới.',
        )
      }
      const stillLocked = findLockedDatesInSchedule(
        recalculatedSchedule.map((day) => day.delivery_date),
      )
      if (stillLocked.length > 0) {
        throw new Error(
          `Ngày giao ${stillLocked.map(formatDateVn).join(', ')} đã bị khóa sổ chốt nhu cầu. Vui lòng đặt lại đơn mới với ngày bắt đầu khác.`,
        )
      }
      nextDeliveries = target.order_deliveries.map((del, idx) => ({
        ...del,
        delivery_date: recalculatedSchedule[idx]?.delivery_date ?? del.delivery_date,
        original_delivery_date:
          recalculatedSchedule[idx]?.delivery_date ?? del.original_delivery_date,
      }))
    }

    const updated: CheckoutOrderRecord = {
      ...target,
      order_deliveries: nextDeliveries,
      payment: {
        ...target.payment,
        id: `01937303-0000-7000-8000-${Date.now().toString().slice(-12)}`,
        payos_order_code: Number(String(Date.now()).slice(-9)),
        payment_link_id: `payos_${orderCode}_${Date.now().toString().slice(-4)}`,
        status: 'UNPAID',
        expires_at: computePaymentExpiryIso(),
        paid_at: null,
      },
    }

    const next = records.map((rec) => (rec.order.order_code === orderCode ? updated : rec))
    writeOrders(next)
    syncCustomerOrderToAdmin(updated)
    return updated
  }

  return apiRequest<CheckoutOrderRecord>(
    `/orders/${encodeURIComponent(orderCode)}/payment-link`,
    { method: 'POST' },
  )
}
