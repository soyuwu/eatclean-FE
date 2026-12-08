import { getMockTimeline } from '../../shared/admin/mockDates'
import {
  ADMIN_STORAGE_KEYS,
  DEMO_CUSTOMER_PROFILE_ID,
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
          items: del.meals.map((m) => ({
            order_item_id: m.id,
            meal_slot: m.meal_slot,
            item_type: 'DISH',
            name: m.dish_name,
            max_quantity: 1,
            unit_price: unitPrice,
          })),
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

    const resolvedPayment = resolveOrderPaymentInfo(payload.order_code)
    const estimatedAmount = payload.items.reduce(
      (sum, item) => sum + item.unit_price * item.quantity,
      0,
    )
    const caseId = `01937600-0000-7000-8000-${Date.now().toString().slice(-12)}`
    const nowIso = new Date().toISOString()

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
      refunds: [
        {
          id: `01937602-0000-7000-8000-${Date.now().toString().slice(-12)}`,
          support_case_id: caseId,
          payment_id: resolvedPayment.payment_id,
          refund_code: generateCode('RF'),
          amount: estimatedAmount,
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
        },
      ],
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

    if (!updatedCase || !createdRefund) {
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
    return readOrSeed<ConsultationTicket[]>(CONSULTATIONS_STORAGE_KEY, buildSeedConsultations)
  }
  return apiRequest<ConsultationTicket[]>('/consultations/me', { signal })
}

export async function createConsultation(
  payload: CreateConsultationRequest,
): Promise<ConsultationTicket> {
  if (isMockEnabled()) {
    await mockDelay(220)
    const trimmed = payload.question.trim()
    if (trimmed.length < 8) {
      throw new Error('Vui lòng nhập nội dung câu hỏi tối thiểu 8 ký tự.')
    }
    const session = getCurrentMockSession()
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
      user_id: session?.user.id ?? null,
    }
    safeWrite(CONSULTATIONS_STORAGE_KEY, [nextTicket, ...current])
    return nextTicket
  }

  return apiRequest<ConsultationTicket>('/consultations', {
    method: 'POST',
    body: payload,
  })
}
