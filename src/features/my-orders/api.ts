import {
  STOREFRONT_STORAGE_KEYS,
  getCurrentMockSession,
  getCustomerProfileIdForUser,
  syncCustomerCancelToAdmin,
  syncCustomerOrderDatesToAdmin,
} from '../../shared/admin/mockSync'
import { apiRequest, isMockEnabled, mockDelay } from '../../shared/api/client'
import type { CheckoutOrderRecord } from '../cart-checkout'
import { buildSeedSupportCases } from '../customer-support/mock'
import { buildMockCatalog } from '../meal-catalog/mock'
import {
  buildFiveDaySchedule,
  isDeliveryDateDisabled,
  parseIsoDate,
} from '../meal-catalog/schedule'
import { buildSeedCustomerOrders } from './mock'
import type {
  CustomerOrderDetail,
  Review,
  SubmitReviewRequest,
  UpdateDeliveryScheduleRequest,
} from './types'

const MY_ORDERS_STORAGE_KEY = STOREFRONT_STORAGE_KEYS.myOrders
const CHECKOUT_ORDERS_STORAGE_KEY = STOREFRONT_STORAGE_KEYS.checkoutOrders
const SUPPORT_CASES_STORAGE_KEY = STOREFRONT_STORAGE_KEYS.supportCases

export interface CancelMyOrderOptions {
  reason?: string
  refund_bank_bin?: string
  refund_account_no?: string
  refund_account_name?: string
}

function getActiveCustomerProfileId(): string | null {
  const session = getCurrentMockSession()
  if (!session) return null
  return getCustomerProfileIdForUser(session.user.id)
}

function readOpenComplaintDeliveryIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(SUPPORT_CASES_STORAGE_KEY)
    const cases = raw
      ? (JSON.parse(raw) as {
          case_type?: string
          status?: string
          order_delivery_id?: string | null
        }[])
      : buildSeedSupportCases()
    return new Set(
      cases
        .filter(
          (c) =>
            c.case_type === 'COMPLAINT' &&
            c.status === 'OPEN' &&
            typeof c.order_delivery_id === 'string',
        )
        .map((c) => c.order_delivery_id as string),
    )
  } catch {
    return new Set()
  }
}

function readCheckoutOrders(): CheckoutOrderRecord[] {
  try {
    const raw = window.localStorage.getItem(CHECKOUT_ORDERS_STORAGE_KEY)
    if (!raw) return []
    return JSON.parse(raw) as CheckoutOrderRecord[]
  } catch {
    return []
  }
}

function convertCheckoutRecord(rec: CheckoutOrderRecord): CustomerOrderDetail {
  return {
    order: rec.order,
    package_code: rec.package_code,
    package_name: rec.package_name,
    total_paid_amount: rec.payment.amount,
    payment: {
      status: rec.payment.status,
      amount: rec.payment.amount,
      paid_at: rec.payment.paid_at,
      transaction_ref: rec.payment.transaction_ref,
    },
    deliveries: rec.order_deliveries.map((del) => ({
      ...del,
      shipment: null,
      review: null,
      meals: rec.order_items
        .filter((item) => item.item_type === 'DISH' && item.day_sequence === del.day_sequence)
        .map((item) => ({
          id: item.id,
          meal_slot: item.meal_slot,
          dish_name: item.dish_name ?? 'Suất ăn EatClean theo thực đơn tuần',
          kcal: 500,
        })),
    })),
  }
}

function loadMergedMockOrders(): CustomerOrderDetail[] {
  let saved: CustomerOrderDetail[] | null = null
  try {
    const raw = window.localStorage.getItem(MY_ORDERS_STORAGE_KEY)
    if (raw) {
      saved = JSON.parse(raw) as CustomerOrderDetail[]
    }
  } catch {
    saved = null
  }

  const base = saved ?? buildSeedCustomerOrders()
  const checkoutRecords = readCheckoutOrders().map(convertCheckoutRecord)
  const checkoutByCode = new Map(checkoutRecords.map((o) => [o.order.order_code, o]))

  const syncedBase = base.map((existing) => {
    const freshCheckout = checkoutByCode.get(existing.order.order_code)
    if (!freshCheckout) return existing

    // Sync latest payment & order status from checkout only while still PLACED (or newly CANCELLED),
    // never overwriting operational status progressions (IN_FULFILLMENT / COMPLETED) backward to CONFIRMED
    const isStillPlaced = existing.order.status === 'PLACED'
    const nextOrder = isStillPlaced
      ? freshCheckout.order
      : freshCheckout.order.status === 'CANCELLED'
        ? { ...existing.order, status: 'CANCELLED' as const }
        : existing.order
    return {
      ...existing,
      order: nextOrder,
      total_paid_amount: freshCheckout.total_paid_amount,
      payment: freshCheckout.payment,
      deliveries: existing.deliveries.map((del, idx) => {
        const freshDel = freshCheckout.deliveries[idx]
        if (!freshDel) return del
        return isStillPlaced
          ? {
              ...del,
              delivery_date: freshDel.delivery_date,
              original_delivery_date: freshDel.original_delivery_date,
            }
          : del
      }),
    }
  })

  const existingCodes = new Set(syncedBase.map((o) => o.order.order_code))
  const merged = [
    ...checkoutRecords.filter((o) => !existingCodes.has(o.order.order_code)),
    ...syncedBase,
  ]

  const openComplaintDeliveryIds = readOpenComplaintDeliveryIds()
  const withComplaintFlags = merged.map((orderDetail) => ({
    ...orderDetail,
    deliveries: orderDetail.deliveries.map((del) => ({
      ...del,
      has_open_complaint: openComplaintDeliveryIds.has(del.id),
    })),
  }))

  try {
    window.localStorage.setItem(MY_ORDERS_STORAGE_KEY, JSON.stringify(withComplaintFlags))
  } catch {
    // Ignore storage quota errors
  }

  return withComplaintFlags
}

function persistMockOrders(orders: CustomerOrderDetail[]): void {
  try {
    window.localStorage.setItem(MY_ORDERS_STORAGE_KEY, JSON.stringify(orders))
  } catch {
    // Ignore storage quota errors
  }
}

export function isSameDayBeforeMidnight(placedAtIso: string, now: Date = new Date()): boolean {
  const placed = new Date(placedAtIso)
  return (
    placed.getFullYear() === now.getFullYear() &&
    placed.getMonth() === now.getMonth() &&
    placed.getDate() === now.getDate()
  )
}

export function getComplaintDaysRemaining(deliveryDateIso: string, now: Date = new Date()): number {
  const delDate = parseIsoDate(deliveryDateIso)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const diffDays = Math.floor((today.getTime() - delDate.getTime()) / (1000 * 60 * 60 * 24))
  return Math.max(0, 5 - diffDays)
}

export function getOrderCancelEligibility(
  detail: CustomerOrderDetail,
  now: Date = new Date(),
): { canCancel: boolean; reason: string | null } {
  if (detail.order.status === 'CANCELLED') {
    return { canCancel: false, reason: 'Đơn hàng đã được hủy.' }
  }
  if (detail.order.status !== 'CONFIRMED') {
    return {
      canCancel: false,
      reason: 'Đơn hàng đang thực hiện hoặc đã hoàn tất nên không thể hủy.',
    }
  }
  const allScheduled = detail.deliveries.every((d) => d.status === 'SCHEDULED')
  if (!allScheduled) {
    return {
      canCancel: false,
      reason: 'Đơn đã vào khâu chuẩn bị bếp nên không thể hủy.',
    }
  }
  const firstDelivery = detail.deliveries[0]
  if (!firstDelivery) {
    return { canCancel: false, reason: 'Không xác định được ngày giao đầu tiên.' }
  }
  const firstDate = parseIsoDate(firstDelivery.delivery_date)
  const deadline = new Date(
    firstDate.getFullYear(),
    firstDate.getMonth(),
    firstDate.getDate() - 3,
    23,
    59,
    59,
  )
  if (now.getTime() > deadline.getTime()) {
    return {
      canCancel: false,
      reason: 'Đã quá hạn hủy đơn (trước 23:59 của 3 ngày trước lần giao đầu).',
    }
  }
  return { canCancel: true, reason: null }
}

export async function cancelMyOrder(
  orderCode: string,
  options?: CancelMyOrderOptions,
): Promise<CustomerOrderDetail> {
  if (isMockEnabled()) {
    await mockDelay(260)
    const profileId = getActiveCustomerProfileId()
    if (!profileId) {
      throw new Error('Vui lòng đăng nhập để hủy đơn hàng.')
    }
    const all = loadMergedMockOrders()
    const target = all.find(
      (o) => o.order.order_code === orderCode && o.order.customer_profile_id === profileId,
    )
    if (!target) {
      throw new Error('Không tìm thấy đơn hàng thuộc tài khoản của bạn.')
    }
    const check = getOrderCancelEligibility(target)
    if (!check.canCancel) {
      throw new Error(check.reason ?? 'Đơn hàng không đủ điều kiện hủy.')
    }
    const updated: CustomerOrderDetail = {
      ...target,
      order: {
        ...target.order,
        status: 'CANCELLED',
      },
      deliveries: target.deliveries.map((del) => ({
        ...del,
        status: 'CANCELLED',
      })),
    }
    const nextAll = all.map((o) => (o.order.order_code === orderCode ? updated : o))
    persistMockOrders(nextAll)
    syncCustomerCancelToAdmin(updated, options)
    return updated
  }

  return apiRequest<CustomerOrderDetail>(`/orders/${encodeURIComponent(orderCode)}/cancel`, {
    method: 'POST',
    body: options,
  })
}

export async function getMyOrders(signal?: AbortSignal): Promise<CustomerOrderDetail[]> {
  if (isMockEnabled()) {
    await mockDelay(250, signal)
    const profileId = getActiveCustomerProfileId()
    if (!profileId) return []
    return loadMergedMockOrders().filter((o) => o.order.customer_profile_id === profileId)
  }
  return apiRequest<CustomerOrderDetail[]>('/orders/me', { signal })
}

export async function getOrderDetail(
  orderCode: string,
  signal?: AbortSignal,
): Promise<CustomerOrderDetail | null> {
  if (isMockEnabled()) {
    await mockDelay(200, signal)
    const profileId = getActiveCustomerProfileId()
    if (!profileId) return null
    const all = loadMergedMockOrders()
    return (
      all.find(
        (o) => o.order.order_code === orderCode && o.order.customer_profile_id === profileId,
      ) ?? null
    )
  }
  return apiRequest<CustomerOrderDetail>(`/orders/${encodeURIComponent(orderCode)}`, { signal })
}

export async function updateOrderDeliveryDates(
  payload: UpdateDeliveryScheduleRequest,
): Promise<CustomerOrderDetail> {
  if (isMockEnabled()) {
    await mockDelay(250)
    const profileId = getActiveCustomerProfileId()
    if (!profileId) {
      throw new Error('Vui lòng đăng nhập để thay đổi lịch giao hàng.')
    }
    const all = loadMergedMockOrders()
    const target = all.find(
      (o) =>
        o.order.order_code === payload.order_code && o.order.customer_profile_id === profileId,
    )
    if (!target) {
      throw new Error('Không tìm thấy đơn hàng.')
    }
    if (!isSameDayBeforeMidnight(target.order.placed_at)) {
      throw new Error('Đã quá 23:59 ngày đặt hàng. Lịch giao đã được khóa cứng.')
    }
    const orderDate = new Date(target.order.placed_at)
    const startCandidate = parseIsoDate(payload.start_delivery_date)
    if (isDeliveryDateDisabled(startCandidate, orderDate)) {
      throw new Error('Ngày giao mới bắt buộc là Thứ 2 – Thứ 6, từ 3 ngày sau ngày đặt.')
    }

    const catalogMenus = buildMockCatalog().weekly_menus
    const newSchedule = buildFiveDaySchedule(payload.start_delivery_date, catalogMenus)
    if (newSchedule.some((day) => !day.is_menu_published)) {
      throw new Error(
        'Lịch 5 ngày giao mới có ngày thuộc tuần chưa công bố thực đơn. Vui lòng chọn ngày trong phạm vi các tuần đang mở.',
      )
    }
    const updated: CustomerOrderDetail = {
      ...target,
      deliveries: target.deliveries.map((del, idx) => ({
        ...del,
        delivery_date: newSchedule[idx]?.delivery_date ?? del.delivery_date,
      })),
    }

    const nextAll = all.map((o) =>
      o.order.order_code === payload.order_code ? updated : o,
    )
    persistMockOrders(nextAll)
    syncCustomerOrderDatesToAdmin(updated)
    return updated
  }

  return apiRequest<CustomerOrderDetail>(
    `/orders/${encodeURIComponent(payload.order_code)}/delivery-schedule`,
    {
      method: 'PATCH',
      body: { start_delivery_date: payload.start_delivery_date },
    },
  )
}

export async function submitDeliveryReview(payload: SubmitReviewRequest): Promise<Review> {
  if (isMockEnabled()) {
    await mockDelay(250)
    const profileId = getActiveCustomerProfileId()
    if (!profileId) {
      throw new Error('Vui lòng đăng nhập để gửi đánh giá.')
    }
    const all = loadMergedMockOrders()
    const newReview: Review = {
      id: `01937407-0000-7000-8000-${Date.now().toString().slice(-12)}`,
      order_delivery_id: payload.order_delivery_id,
      customer_profile_id: profileId,
      rating: payload.rating,
      comment: payload.comment.trim() || null,
      created_at: new Date().toISOString(),
    }

    const nextAll = all.map((orderDetail) => ({
      ...orderDetail,
      deliveries: orderDetail.deliveries.map((del) =>
        del.id === payload.order_delivery_id ? { ...del, review: newReview } : del,
      ),
    }))
    persistMockOrders(nextAll)
    return newReview
  }

  return apiRequest<Review>('/reviews', {
    method: 'POST',
    body: payload,
  })
}
