import { getMockTimeline } from '../../shared/admin/mockDates'
import {
  ADMIN_STORAGE_KEYS,
  DEMO_CUSTOMER_PROFILE_ID,
  DEMO_CUSTOMER_USER_ID,
  STOREFRONT_STORAGE_KEYS,
  getCurrentMockSession,
  getCustomerProfileIdForUser,
  readOrSeed,
  resolveOrderPaymentInfo,
  safeWrite,
  syncCustomerRefundAccountToAdmin,
  syncCustomerSupportCaseToAdmin,
} from '../../shared/admin/mockSync'
import { apiRequest, isMockEnabled, mockDelay } from '../../shared/api/client'
import { buildSeedCustomerOrders } from '../my-orders/mock'
import type { CustomerOrderDetail } from '../my-orders/types'
import { parseIsoDate } from '../meal-catalog/schedule'
import {
  VIETNAM_BANKS,
  buildComplaintEligibleDeliveries,
  buildSeedSupportCases,
} from './mock'
import type {
  BankOption,
  ComplaintEligibleDelivery,
  ConsultationTicket,
  CreateConsultationRequest,
  Refund,
  SubmitComplaintRequest,
  SubmitRefundAccountRequest,
  SupportCaseDetail,
} from './types'

const SUPPORT_CASES_STORAGE_KEY = STOREFRONT_STORAGE_KEYS.supportCases
const CONSULTATIONS_STORAGE_KEY = ADMIN_STORAGE_KEYS.consultations

function buildSeedConsultations(): ConsultationTicket[] {
  const tl = getMockTimeline()
  return [
    {
      id: 'cons-002',
      ticket_code: `TV-${tl.yymm}-0018`,
      topic: 'Thắc mắc thực đơn & dị ứng',
      question:
        'Mình bị dị ứng tôm và đậu phộng, đặt gói FIT 3 thì ghi chú trực tiếp trong đơn bếp có tách riêng giúp không?',
      status: 'OPEN',
      reply: null,
      created_at: `${tl.dayX}T08:20:00+07:00`,
      replied_at: null,
      user_id: DEMO_CUSTOMER_USER_ID,
    },
    {
      id: 'cons-001',
      ticket_code: `TV-${tl.yymm}-0012`,
      topic: 'Tư vấn chọn gói & calo',
      question: 'Mình cao 1m62 nặng 56kg, tập gym 3 buổi/tuần thì nên chọn gói FIT 3 hay FULL?',
      status: 'ANSWERED',
      reply:
        'Chào bạn, với mục tiêu giảm mỡ nhẹ và tập 3 buổi/tuần, gói FIT 3 (Trưa & Tối, 1.100–1.200 kcal) kết hợp bữa sáng nhẹ sẽ rất phù hợp. Nếu bạn muốn bếp lo trọn 3 bữa cả ngày có thể chọn gói FULL nhé!',
      created_at: `${tl.dayXMinus2}T09:15:00+07:00`,
      replied_at: `${tl.dayXMinus2}T09:42:00+07:00`,
      user_id: DEMO_CUSTOMER_USER_ID,
    },
  ]
}

function loadMockSupportCases(): SupportCaseDetail[] {
  return readOrSeed<SupportCaseDetail[]>(SUPPORT_CASES_STORAGE_KEY, buildSeedSupportCases)
}

function saveMockSupportCases(cases: SupportCaseDetail[]): void {
  safeWrite(SUPPORT_CASES_STORAGE_KEY, cases)
}

function generateCode(prefix: 'KN' | 'RF' | 'TV'): string {
  const now = new Date()
  const yy = String(now.getFullYear()).slice(-2)
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  const seq = String(Math.floor(1000 + Math.random() * 9000))
  if (prefix === 'RF') return `RF-${yy}${mm}${dd}-${seq}`
  return `${prefix}-${yy}${mm}-${seq}`
}

function computeDaysRemaining(deliveryDateIso: string, now: Date = new Date()): number {
  const delDate = parseIsoDate(deliveryDateIso)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const diffDays = Math.floor((today.getTime() - delDate.getTime()) / (1000 * 60 * 60 * 24))
  return Math.max(0, 5 - diffDays)
}

function getActiveCustomerProfileId(): string | null {
  const session = getCurrentMockSession()
  if (!session) return null
  return getCustomerProfileIdForUser(session.user.id)
}

export function getBankOptions(): BankOption[] {
  return VIETNAM_BANKS
}

export async function getSupportCases(signal?: AbortSignal): Promise<SupportCaseDetail[]> {
  if (isMockEnabled()) {
    await mockDelay(250, signal)
    const profileId = getActiveCustomerProfileId()
    if (!profileId) return []

    const allCases = loadMockSupportCases()
    return allCases.filter((c) => {
      const info = resolveOrderPaymentInfo(c.order_code)
      return info.customer_profile_id === profileId
    })
  }
  return apiRequest<SupportCaseDetail[]>('/support-cases/me', { signal })
}

function getItemClaimInfo(
  cases: SupportCaseDetail[],
  deliveryId: string,
  deliveryCode: string,
  orderItemId: string,
  itemName: string,
): { claimed: boolean; reason?: string } {
  for (const c of cases) {
    const matchesDelivery =
      c.order_delivery_id === deliveryId ||
      (Boolean(deliveryCode) && c.delivery_code === deliveryCode)
    if (!matchesDelivery) continue

    if (
      c.case_type === 'DELIVERY_FAILED' &&
      c.status !== 'REJECTED' &&
      c.reason_code !== 'CUSTOMER_ABSENT' &&
      (c.status === 'RESOLVED' ||
        c.refunds.some(
          (r) => r.status === 'PENDING' || r.status === 'PROCESSING' || r.status === 'SUCCEEDED',
        ))
    ) {
      return {
        claimed: true,
        reason: `Lần giao đã có hồ sơ hoàn tiền (${c.case_code})`,
      }
    }

    const itemMatched = c.items.some(
      (ci) =>
        ci.order_item_id === orderItemId ||
        ci.item_name.trim().toLowerCase() === itemName.trim().toLowerCase(),
    )
    if (!itemMatched) continue

    if (c.status === 'REJECTED' && c.case_type === 'COMPLAINT') {
      return {
        claimed: true,
        reason: `Đã bị từ chối khiếu nại (${c.case_code})`,
      }
    }

    const hasRefundedOrActive =
      c.status === 'OPEN' ||
      c.status === 'RESOLVED' ||
      c.refunds.some(
        (r) => r.status === 'PENDING' || r.status === 'PROCESSING' || r.status === 'SUCCEEDED',
      )
    if (!hasRefundedOrActive) continue

    const isRefunded =
      c.status === 'RESOLVED' || c.refunds.some((r) => r.status === 'SUCCEEDED')
    return {
      claimed: true,
      reason: isRefunded
        ? `Đã hoàn tiền (${c.case_code})`
        : `Đang xử lý hoàn tiền (${c.case_code})`,
    }
  }
  return { claimed: false }
}

export async function getComplaintEligibleDeliveries(
  signal?: AbortSignal,
): Promise<ComplaintEligibleDelivery[]> {
  if (isMockEnabled()) {
    await mockDelay(200, signal)
    const profileId = getActiveCustomerProfileId()
    if (!profileId) return []

    const cases = loadMockSupportCases()
    const hasOpenComplaintFor = (deliveryId: string) =>
      cases.some(
        (c) =>
          c.case_type === 'COMPLAINT' &&
          c.status === 'OPEN' &&
          c.order_delivery_id === deliveryId,
      )

    const result: ComplaintEligibleDelivery[] = []
    const seenIds = new Set<string>()

    if (profileId === DEMO_CUSTOMER_PROFILE_ID) {
      for (const del of buildComplaintEligibleDeliveries()) {
        seenIds.add(del.order_delivery_id)
        result.push({
          ...del,
          has_open_complaint: hasOpenComplaintFor(del.order_delivery_id),
          items: del.items.map((item) => {
            const claim = getItemClaimInfo(
              cases,
              del.order_delivery_id,
              del.delivery_code,
              item.order_item_id,
              item.name,
            )
            return {
              ...item,
              already_claimed: claim.claimed,
              claimed_reason: claim.reason,
            }
          }),
        })
      }
    }

    // Also include DELIVERED deliveries from the logged-in user's own orders
    const myOrders = readOrSeed<CustomerOrderDetail[]>(
      STOREFRONT_STORAGE_KEYS.myOrders,
      buildSeedCustomerOrders,
    ).filter((o) => o.order.customer_profile_id === profileId)

    for (const ord of myOrders) {
      for (const del of ord.deliveries) {
        if (del.status !== 'DELIVERED' || seenIds.has(del.id)) continue
        seenIds.add(del.id)
        const totalMainDishes = ord.deliveries.reduce((sum, d) => sum + d.meals.length, 0) || 10
        const unitPrice = Math.round(ord.order.package_price / totalMainDishes)
        const dishOptions = del.meals.map((m) => {
          const claim = getItemClaimInfo(cases, del.id, del.delivery_code, m.id, m.dish_name)
          return {
            order_item_id: m.id,
            meal_slot: m.meal_slot,
            item_type: 'DISH' as const,
            name: m.dish_name,
            max_quantity: 1,
            unit_price: unitPrice,
            already_claimed: claim.claimed,
            claimed_reason: claim.reason,
          }
        })
        const addonOptions = (del.addons ?? []).map((a) => {
          const claim = getItemClaimInfo(cases, del.id, del.delivery_code, a.id, a.add_on_name)
          return {
            order_item_id: a.id,
            meal_slot: 'LUNCH' as const,
            item_type: 'ADDON' as const,
            name: a.add_on_name,
            max_quantity: a.quantity,
            unit_price: a.unit_price,
            already_claimed: claim.claimed,
            claimed_reason: claim.reason,
          }
        })
        result.push({
          order_id: ord.order.id,
          order_code: ord.order.order_code,
          order_delivery_id: del.id,
          delivery_code: del.delivery_code,
          delivery_date: del.delivery_date,
          delivery_status: 'DELIVERED',
          package_name: ord.package_name,
          package_price: ord.order.package_price,
          total_main_dishes: totalMainDishes,
          days_remaining: computeDaysRemaining(del.delivery_date),
          has_open_complaint: hasOpenComplaintFor(del.id),
          items: [...dishOptions, ...addonOptions],
        })
      }
    }

    return result
  }
  return apiRequest<ComplaintEligibleDelivery[]>('/support-cases/eligible-deliveries', { signal })
}

export async function submitComplaint(
  payload: SubmitComplaintRequest,
): Promise<SupportCaseDetail> {
  if (isMockEnabled()) {
    await mockDelay(300)
    const profileId = getActiveCustomerProfileId()
    if (!profileId) {
      throw new Error('Vui lòng đăng nhập để gửi yêu cầu khiếu nại.')
    }
    if (payload.items.length === 0) {
      throw new Error('Vui lòng chọn ít nhất 1 món bị ảnh hưởng.')
    }
    if (!payload.description.trim()) {
      throw new Error('Vui lòng nhập mô tả chi tiết sự cố.')
    }
    if (!payload.image_url) {
      throw new Error('Vui lòng tải lên 1 hình ảnh minh chứng (JPG/PNG ≤ 5MB).')
    }

    const cases = loadMockSupportCases()
    const alreadyOpen = cases.some(
      (c) =>
        c.case_type === 'COMPLAINT' &&
        c.status === 'OPEN' &&
        c.order_delivery_id === payload.order_delivery_id,
    )
    if (alreadyOpen) {
      throw new Error('Lần giao này đang có một yêu cầu khiếu nại chờ xử lý.')
    }

    for (const item of payload.items) {
      const claim = getItemClaimInfo(
        cases,
        payload.order_delivery_id,
        payload.delivery_code,
        item.order_item_id,
        item.item_name,
      )
      if (claim.claimed) {
        throw new Error(
          `Món "${item.item_name}" đã được giải quyết hoặc đang có hồ sơ hoàn tiền (${claim.reason ?? 'trùng món'}) — không thể gửi khiếu nại lại.`,
        )
      }
    }

    const estimatedAmount = payload.items.reduce(
      (sum, item) => sum + item.unit_price * item.quantity,
      0,
    )
    const caseId = `01937600-0000-7000-8000-${Date.now().toString().slice(-12)}`
    const nowIso = new Date().toISOString()

    // NOTE: Do NOT create a PENDING refund on customer submission.
    // CSKH must verify photo evidence in /admin/support and accept the complaint before creating a payout for Admin approval.
    const newCase: SupportCaseDetail = {
      id: caseId,
      case_code: generateCode('KN'),
      order_id: payload.order_id,
      order_code: payload.order_code,
      order_delivery_id: payload.order_delivery_id,
      delivery_code: payload.delivery_code,
      delivery_date: payload.delivery_date,
      case_type: 'COMPLAINT',
      reason_code: payload.reason_code,
      status: 'OPEN',
      description: payload.description.trim(),
      image_url: payload.image_url,
      refund_bank_bin: payload.refund_bank_bin,
      refund_account_no: payload.refund_account_no.trim(),
      refund_account_name: payload.refund_account_name.trim().toUpperCase(),
      handled_by_user_id: null,
      created_at: nowIso,
      resolved_at: null,
      estimated_refund_amount: estimatedAmount,
      items: payload.items.map((item, idx) => ({
        id: `01937601-0000-7000-8000-${String(Date.now() + idx).slice(-12)}`,
        support_case_id: caseId,
        order_item_id: item.order_item_id,
        quantity: item.quantity,
        item_name: item.item_name,
        item_type: item.item_type,
        unit_price: item.unit_price,
      })),
      refunds: [],
    }

    saveMockSupportCases([newCase, ...cases])
    syncCustomerSupportCaseToAdmin(newCase)
    return newCase
  }

  return apiRequest<SupportCaseDetail>('/support-cases/complaints', {
    method: 'POST',
    body: payload,
  })
}

export async function submitRefundAccount(
  payload: SubmitRefundAccountRequest,
): Promise<SupportCaseDetail> {
  if (isMockEnabled()) {
    await mockDelay(250)
    const cases = loadMockSupportCases()
    let updatedCase: SupportCaseDetail | null = null
    let createdRefund: Refund | null = null
    const nowIso = new Date().toISOString()

    const nextCases = cases.map((c) => {
      if (c.id !== payload.support_case_id) return c
      const resolvedPayment = resolveOrderPaymentInfo(c.order_code)

      // Only create a PENDING refund automatically when eligibility is already confirmed:
      // - SHORTAGE / CANCEL_ADJUST
      // - Retrying a previously FAILED payout
      // - DELIVERY_FAILED after CSKH verified CARRIER_FAULT or KITCHEN_FAULT
      // Never auto-create a refund for an unverified DELIVERY_FAILED or unverified COMPLAINT!
      const hasRetryableFailedRefund = c.refunds.some((r) => r.status === 'FAILED')
      const isVerifiedDeliveryFailed =
        c.case_type === 'DELIVERY_FAILED' &&
        (c.reason_code === 'CARRIER_FAULT' || c.reason_code === 'KITCHEN_FAULT')
      const shouldCreatePendingRefund =
        c.case_type === 'SHORTAGE' ||
        c.case_type === 'CANCEL_ADJUST' ||
        isVerifiedDeliveryFailed ||
        hasRetryableFailedRefund

      if (!shouldCreatePendingRefund) {
        updatedCase = {
          ...c,
          refund_bank_bin: payload.refund_bank_bin,
          refund_account_no: payload.refund_account_no.trim(),
          refund_account_name: payload.refund_account_name.trim().toUpperCase(),
        }
        return updatedCase
      }

      const newRefund: Refund = {
        id: `01937602-0000-7000-8000-${Date.now().toString().slice(-12)}`,
        support_case_id: c.id,
        payment_id: c.refunds[0]?.payment_id ?? resolvedPayment.payment_id,
        refund_code: generateCode('RF'),
        amount: c.estimated_refund_amount,
        bank_bin: payload.refund_bank_bin,
        account_no: payload.refund_account_no.trim(),
        account_name: payload.refund_account_name.trim().toUpperCase(),
        payos_payout_id: null,
        status: 'PENDING',
        failure_reason: null,
        approved_by_user_id: null,
        created_at: nowIso,
        approved_at: null,
        refunded_at: null,
      }
      createdRefund = newRefund

      const cleanedOldRefunds = c.refunds.map((r) =>
        r.status === 'PENDING' || r.status === 'FAILED'
          ? {
              ...r,
              status: 'CANCELLED' as const,
              failure_reason: 'Đã thay thế bằng tài khoản nhận hoàn mới.',
            }
          : r,
      )

      updatedCase = {
        ...c,
        refund_bank_bin: payload.refund_bank_bin,
        refund_account_no: payload.refund_account_no.trim(),
        refund_account_name: payload.refund_account_name.trim().toUpperCase(),
        refunds: [newRefund, ...cleanedOldRefunds],
      }
      return updatedCase
    })

    if (!updatedCase) {
      throw new Error('Không tìm thấy yêu cầu hỗ trợ cần cập nhật tài khoản.')
    }
    saveMockSupportCases(nextCases)
    syncCustomerRefundAccountToAdmin(updatedCase, createdRefund)
    return updatedCase
  }

  return apiRequest<SupportCaseDetail>(
    `/support-cases/${encodeURIComponent(payload.support_case_id)}/refund-account`,
    {
      method: 'PUT',
      body: {
        refund_bank_bin: payload.refund_bank_bin,
        refund_account_no: payload.refund_account_no,
        refund_account_name: payload.refund_account_name,
      },
    },
  )
}

export async function getConsultations(signal?: AbortSignal): Promise<ConsultationTicket[]> {
  if (isMockEnabled()) {
    await mockDelay(180, signal)
    const session = getCurrentMockSession()
    if (!session) return []
    const all = readOrSeed<ConsultationTicket[]>(CONSULTATIONS_STORAGE_KEY, buildSeedConsultations)
    // Legacy untagged seed tickets (cons-001 / cons-002) belong strictly to Demo Customer
    return all.filter((ticket) => {
      const ownerId =
        ticket.user_id ??
        (ticket.id === 'cons-001' || ticket.id === 'cons-002' ? DEMO_CUSTOMER_USER_ID : null)
      return ownerId === session.user.id
    })
  }
  return apiRequest<ConsultationTicket[]>('/consultations/me', { signal })
}

export async function createConsultation(
  payload: CreateConsultationRequest,
): Promise<ConsultationTicket> {
  if (isMockEnabled()) {
    await mockDelay(220)
    const session = getCurrentMockSession()
    if (!session) {
      throw new Error('Vui lòng đăng nhập tài khoản để gửi câu hỏi tư vấn cho CSKH.')
    }
    const trimmed = payload.question.trim()
    if (trimmed.length < 8) {
      throw new Error('Vui lòng nhập nội dung câu hỏi tối thiểu 8 ký tự.')
    }
    const current = readOrSeed<ConsultationTicket[]>(
      CONSULTATIONS_STORAGE_KEY,
      buildSeedConsultations,
    )
    const nextTicket: ConsultationTicket = {
      id: `cons-${Date.now()}`,
      ticket_code: generateCode('TV'),
      topic: payload.topic,
      question: trimmed,
      status: 'OPEN',
      reply: null,
      created_at: new Date().toISOString(),
      replied_at: null,
      user_id: session.user.id,
    }
    safeWrite(CONSULTATIONS_STORAGE_KEY, [nextTicket, ...current])
    return nextTicket
  }

  return apiRequest<ConsultationTicket>('/consultations', {
    method: 'POST',
    body: payload,
  })
}
