import { getMockTimeline } from '../../shared/admin/mockDates'
import {
  ADMIN_STORAGE_KEYS,
  DEMO_CUSTOMER_USER_ID,
  getCurrentMockSession,
  recomputeOrderCompletionByCode,
  syncAdminCaseAndRefundToCustomer,
  syncAdminOrderCancelToCustomer,
} from '../../shared/admin/mockSync'
import { apiRequest, isMockEnabled, mockDelay } from '../../shared/api/client'
import type { ConsultationTicket } from '../customer-support/types'
import {
  buildSeedAdminOrders,
  buildSeedAdminRefunds,
  buildSeedAdminSupportCases,
} from './mock'
import type {
  AdminOrderRecord,
  AdminRefundRecord,
  AdminSupportCaseRecord,
  CancelOrderPayload,
  RejectRefundPayload,
  ResolveSupportCasePayload,
  UpdateSupportCaseBankPayload,
} from './types'
import {
  computeDynamicAlreadyRefunded,
  evaluateAdminOrderCancelEligibility,
} from './utils'

const ADMIN_ORDERS_KEY = ADMIN_STORAGE_KEYS.orders
const ADMIN_CASES_KEY = ADMIN_STORAGE_KEYS.cases
const ADMIN_REFUNDS_KEY = ADMIN_STORAGE_KEYS.refunds
const CONSULTATIONS_KEY = ADMIN_STORAGE_KEYS.consultations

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

function readOrSeed<T>(key: string, seeder: () => T): T {
  try {
    const raw = window.localStorage.getItem(key)
    if (raw) return JSON.parse(raw) as T
  } catch {
    // ignore
  }
  const initial = seeder()
  try {
    window.localStorage.setItem(key, JSON.stringify(initial))
  } catch {
    // ignore
  }
  return initial
}

function writeStorage<T>(key: string, data: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(data))
  } catch {
    // ignore
  }
}

function genCode(prefix: 'HD' | 'RF'): string {
  const now = new Date()
  const yy = String(now.getFullYear()).slice(-2)
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  const seq = String(Math.floor(1000 + Math.random() * 9000))
  return prefix === 'HD' ? `HD-${yy}${mm}-${seq}` : `RF-${yy}${mm}${dd}-${seq}`
}

function hydrateRefundTotals(refunds: AdminRefundRecord[]): AdminRefundRecord[] {
  return refunds.map((r) => ({
    ...r,
    already_refunded_amount: computeDynamicAlreadyRefunded(refunds, r.payment_id, r.id),
  }))
}

export async function getAdminOrders(signal?: AbortSignal): Promise<AdminOrderRecord[]> {
  if (isMockEnabled()) {
    await mockDelay(220, signal)
    const raw = readOrSeed(ADMIN_ORDERS_KEY, buildSeedAdminOrders)
    return raw.map((rec) => {
      const check = evaluateAdminOrderCancelEligibility(rec)
      return {
        ...rec,
        can_cancel_order: check.canCancel,
        cancel_block_reason: check.reason,
      }
    })
  }
  return apiRequest<AdminOrderRecord[]>('/admin/orders', { signal })
}

export async function cancelAdminOrder(payload: CancelOrderPayload): Promise<AdminOrderRecord> {
  if (isMockEnabled()) {
    await mockDelay(280)
    const orders = readOrSeed(ADMIN_ORDERS_KEY, buildSeedAdminOrders)
    const cases = readOrSeed(ADMIN_CASES_KEY, buildSeedAdminSupportCases)
    const refunds = readOrSeed(ADMIN_REFUNDS_KEY, buildSeedAdminRefunds)

    const target = orders.find((o) => o.order.id === payload.order_id)
    if (!target) throw new Error('Không tìm thấy đơn hàng.')

    const eligibility = evaluateAdminOrderCancelEligibility(target)
    if (!eligibility.canCancel) {
      throw new Error(eligibility.reason ?? 'Đơn không đủ điều kiện hủy cả đơn.')
    }

    const nowIso = new Date().toISOString()
    const updatedOrder: AdminOrderRecord = {
      ...target,
      order: {
        ...target.order,
        status: 'CANCELLED',
      },
      deliveries: target.deliveries.map((d) => ({ ...d, status: 'CANCELLED' })),
      is_schedule_locked: true,
      can_cancel_order: false,
      cancel_block_reason: 'Đơn hàng này đã bị hủy.',
    }

    const bankBin = payload.refund_bank_bin?.trim() || null
    const accountNo = payload.refund_account_no?.trim() || null
    const accountName = payload.refund_account_name?.trim().toUpperCase() || null
    const hasCompleteBank = Boolean(bankBin && accountNo && accountName)

    const caseId = `01937600-0000-7000-8000-${Date.now().toString().slice(-12)}`
    const caseCode = genCode('HD')
    const newCase: AdminSupportCaseRecord = {
      id: caseId,
      case_code: caseCode,
      order_id: target.order.id,
      order_code: target.order.order_code,
      order_delivery_id: null,
      delivery_code: null,
      customer_name: target.order.ship_to_name,
      customer_phone: target.order.ship_to_phone,
      payment_id: target.payment_id,
      payment_amount: target.payment_amount,
      delivery_fee: 0,
      case_type: 'CANCEL_ADJUST',
      reason_code: 'CANCEL_ORDER',
      status: 'OPEN',
      description: payload.reason.trim() || 'CSKH hủy cả đơn theo yêu cầu khách trước mốc chốt X−3.',
      image_url: null,
      refund_bank_bin: bankBin,
      refund_account_no: accountNo,
      refund_account_name: accountName,
      handled_by_user_id: '01937001-0000-7000-8000-000000000003',
      created_at: nowIso,
      resolved_at: null,
      sla_hours_elapsed: 0,
      estimated_refund_amount: target.payment_amount,
      items: [],
      has_active_refund: hasCompleteBank,
    }

    writeStorage(
      ADMIN_ORDERS_KEY,
      orders.map((o) => (o.order.id === payload.order_id ? updatedOrder : o)),
    )
    writeStorage(ADMIN_CASES_KEY, [newCase, ...cases])

    if (hasCompleteBank && bankBin && accountNo && accountName) {
      const newRefund: AdminRefundRecord = {
        id: `01937700-0000-7000-8000-${Date.now().toString().slice(-12)}`,
        support_case_id: caseId,
        payment_id: target.payment_id,
        refund_code: genCode('RF'),
        amount: target.payment_amount,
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
        order_code: target.order.order_code,
        customer_name: target.order.ship_to_name,
        payment_amount: target.payment_amount,
        already_refunded_amount: computeDynamicAlreadyRefunded(refunds, target.payment_id),
        is_simulated: true,
      }
      writeStorage(ADMIN_REFUNDS_KEY, [newRefund, ...refunds])
    }

    syncAdminOrderCancelToCustomer(updatedOrder, newCase)
    return updatedOrder
  }

  const { order_id: _orderId, ...cancelBody } = payload
  void _orderId
  return apiRequest<AdminOrderRecord>(
    `/admin/orders/${encodeURIComponent(payload.order_id)}/cancel`,
    { method: 'POST', body: cancelBody },
  )
}

export async function getAdminSupportCases(
  signal?: AbortSignal,
): Promise<AdminSupportCaseRecord[]> {
  if (isMockEnabled()) {
    await mockDelay(220, signal)
    const cases = readOrSeed(ADMIN_CASES_KEY, buildSeedAdminSupportCases)
    const refunds = readOrSeed(ADMIN_REFUNDS_KEY, buildSeedAdminRefunds)
    return cases.map((c) => ({
      ...c,
      has_active_refund: refunds.some(
        (r) =>
          r.support_case_id === c.id &&
          (r.status === 'PENDING' || r.status === 'PROCESSING' || r.status === 'SUCCEEDED'),
      ),
    }))
  }
  return apiRequest<AdminSupportCaseRecord[]>('/admin/support-cases', { signal })
}

export async function updateAdminSupportCaseBankAccount(
  payload: UpdateSupportCaseBankPayload,
): Promise<AdminSupportCaseRecord> {
  if (isMockEnabled()) {
    await mockDelay(220)
    const bankBin = payload.refund_bank_bin.trim()
    const accountNo = payload.refund_account_no.trim()
    const accountName = payload.refund_account_name.trim().toUpperCase()
    if (!bankBin || !accountNo || !accountName) {
      throw new Error('Vui lòng nhập đầy đủ ngân hàng, số tài khoản và tên chủ tài khoản.')
    }

    const cases = readOrSeed(ADMIN_CASES_KEY, buildSeedAdminSupportCases)
    const refunds = readOrSeed(ADMIN_REFUNDS_KEY, buildSeedAdminRefunds)
    const target = cases.find((c) => c.id === payload.support_case_id)
    if (!target) throw new Error('Không tìm thấy hồ sơ hỗ trợ.')

    const updatedCase: AdminSupportCaseRecord = {
      ...target,
      refund_bank_bin: bankBin,
      refund_account_no: accountNo,
      refund_account_name: accountName,
    }
    writeStorage(
      ADMIN_CASES_KEY,
      cases.map((c) => (c.id === payload.support_case_id ? updatedCase : c)),
    )

    // Also update any PENDING or FAILED refund bound to this support_case so it can be approved/retried
    let refundsTouched = false
    const nextRefunds = refunds.map((r) => {
      if (r.support_case_id === target.id && (r.status === 'PENDING' || r.status === 'FAILED')) {
        refundsTouched = true
        return {
          ...r,
          bank_bin: bankBin,
          account_no: accountNo,
          account_name: accountName,
        }
      }
      return r
    })
    if (refundsTouched) writeStorage(ADMIN_REFUNDS_KEY, nextRefunds)

    syncAdminCaseAndRefundToCustomer(target.id)
    return updatedCase
  }

  return apiRequest<AdminSupportCaseRecord>(
    `/admin/support-cases/${encodeURIComponent(payload.support_case_id)}/refund-account`,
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

export async function resolveAdminSupportCase(
  payload: ResolveSupportCasePayload,
): Promise<AdminSupportCaseRecord> {
  if (isMockEnabled()) {
    await mockDelay(260)
    const cases = readOrSeed(ADMIN_CASES_KEY, buildSeedAdminSupportCases)
    const refunds = readOrSeed(ADMIN_REFUNDS_KEY, buildSeedAdminRefunds)
    const target = cases.find((c) => c.id === payload.support_case_id)
    if (!target) throw new Error('Không tìm thấy yêu cầu hỗ trợ.')

    const nowIso = new Date().toISOString()
    const actorUserId = getCurrentMockSession()?.user.id ?? '01937001-0000-7000-8000-000000000003'
    let updatedCase: AdminSupportCaseRecord

    if (target.case_type === 'DELIVERY_FAILED' && !payload.delivery_failed_reason) {
      throw new Error('Vui lòng xác minh và chọn nguyên nhân giao thất bại trước khi xử lý.')
    }
    if (
      target.case_type === 'DELIVERY_FAILED' &&
      payload.delivery_failed_reason === 'CUSTOMER_ABSENT' &&
      payload.decision === 'ACCEPT_REFUND'
    ) {
      throw new Error(
        'Trường hợp khách vắng mặt không phát sinh hoàn tiền — vui lòng chọn đóng hồ sơ không hoàn tiền.',
      )
    }

    if (payload.decision === 'REJECT_COMPLAINT') {
      if (target.case_type !== 'COMPLAINT') {
        throw new Error('Chỉ yêu cầu khiếu nại món mới được phép từ chối.')
      }
      const rejectNote = payload.note?.trim() ?? ''
      if (rejectNote.length < 5) {
        throw new Error(
          'Vui lòng nhập lý do từ chối khiếu nại tối thiểu 5 ký tự để thông báo cho khách hàng.',
        )
      }
      const updatedDescription = target.description.includes('[Phản hồi từ chối của CSKH]:')
        ? target.description
        : `${target.description}\n\n[Phản hồi từ chối của CSKH]: ${rejectNote}`
      updatedCase = {
        ...target,
        description: updatedDescription,
        status: 'REJECTED',
        resolved_at: nowIso,
        has_active_refund: false,
        handled_by_user_id: actorUserId,
      }
      const nextRefunds = refunds.map((r) =>
        r.support_case_id === target.id && (r.status === 'PENDING' || r.status === 'FAILED')
          ? {
              ...r,
              status: 'CANCELLED' as const,
              failure_reason: rejectNote,
            }
          : r,
      )
      writeStorage(ADMIN_REFUNDS_KEY, nextRefunds)
    } else if (payload.decision === 'RESOLVE_NO_REFUND') {
      updatedCase = {
        ...target,
        reason_code: payload.delivery_failed_reason ?? target.reason_code,
        status: 'RESOLVED',
        resolved_at: nowIso,
        has_active_refund: false,
        handled_by_user_id: actorUserId,
      }
      const nextRefunds = refunds.map((r) =>
        r.support_case_id === target.id && (r.status === 'PENDING' || r.status === 'FAILED')
          ? {
              ...r,
              status: 'CANCELLED' as const,
              failure_reason:
                payload.note?.trim() || 'Hồ sơ đóng không hoàn tiền — hủy lệnh chi hoàn chờ.',
            }
          : r,
      )
      writeStorage(ADMIN_REFUNDS_KEY, nextRefunds)
    } else {
      const existingActive = refunds.find(
        (r) =>
          r.support_case_id === target.id &&
          (r.status === 'PENDING' || r.status === 'PROCESSING' || r.status === 'SUCCEEDED'),
      )
      if (existingActive) {
        throw new Error(
          `Hồ sơ ${target.case_code} đã có lệnh hoàn tiền ${existingActive.refund_code} đang hoạt động — không thể tạo trùng.`,
        )
      }

      const effectiveBankBin = (payload.refund_bank_bin ?? target.refund_bank_bin ?? '').trim()
      const effectiveAccountNo = (payload.refund_account_no ?? target.refund_account_no ?? '').trim()
      const effectiveAccountName = (payload.refund_account_name ?? target.refund_account_name ?? '')
        .trim()
        .toUpperCase()

      if (!effectiveBankBin || !effectiveAccountNo || !effectiveAccountName) {
        throw new Error(
          'Vui lòng bổ sung đầy đủ tài khoản nhận hoàn tiền của khách trước khi tạo lệnh hoàn tiền.',
        )
      }

      // Cancel any old FAILED refund for this support_case before opening the fresh PENDING refund
      const cleanedRefunds = refunds.map((r) =>
        r.support_case_id === target.id && r.status === 'FAILED'
          ? {
              ...r,
              status: 'CANCELLED' as const,
              failure_reason: 'Đã thay thế bằng lệnh hoàn tiền mới sau khi xác minh tài khoản.',
            }
          : r,
      )

      const alreadyRefunded = computeDynamicAlreadyRefunded(cleanedRefunds, target.payment_id)

      const newRefund: AdminRefundRecord = {
        id: `01937700-0000-7000-8000-${Date.now().toString().slice(-12)}`,
        support_case_id: target.id,
        payment_id: target.payment_id,
        refund_code: genCode('RF'),
        amount: target.estimated_refund_amount,
        bank_bin: effectiveBankBin,
        account_no: effectiveAccountNo,
        account_name: effectiveAccountName,
        payos_payout_id: null,
        status: 'PENDING',
        failure_reason: null,
        approved_by_user_id: null,
        created_at: nowIso,
        approved_at: null,
        refunded_at: null,
        case_code: target.case_code,
        case_type: target.case_type,
        order_code: target.order_code,
        customer_name: target.customer_name,
        payment_amount: target.payment_amount,
        already_refunded_amount: alreadyRefunded,
        is_simulated: true,
      }
      writeStorage(ADMIN_REFUNDS_KEY, [newRefund, ...cleanedRefunds])

      updatedCase = {
        ...target,
        reason_code: payload.delivery_failed_reason ?? target.reason_code,
        refund_bank_bin: effectiveBankBin,
        refund_account_no: effectiveAccountNo,
        refund_account_name: effectiveAccountName,
        has_active_refund: true,
        handled_by_user_id: actorUserId,
      }
    }

    writeStorage(
      ADMIN_CASES_KEY,
      cases.map((c) => (c.id === payload.support_case_id ? updatedCase : c)),
    )
    syncAdminCaseAndRefundToCustomer(target.id)
    if (payload.decision === 'RESOLVE_NO_REFUND' && target.case_type === 'DELIVERY_FAILED') {
      recomputeOrderCompletionByCode(target.order_code)
    }
    return updatedCase
  }

  const { support_case_id: _caseId, note: _note, ...resolveBody } = payload
  void _caseId
  void _note
  return apiRequest<AdminSupportCaseRecord>(
    `/admin/support-cases/${encodeURIComponent(payload.support_case_id)}/resolve`,
    { method: 'POST', body: resolveBody },
  )
}

export async function getAdminConsultations(signal?: AbortSignal): Promise<ConsultationTicket[]> {
  if (isMockEnabled()) {
    await mockDelay(180, signal)
    return readOrSeed(CONSULTATIONS_KEY, buildSeedConsultations)
  }
  return apiRequest<ConsultationTicket[]>('/admin/consultations', { signal })
}

export async function replyAdminConsultation(
  ticket_id: string,
  reply: string,
): Promise<ConsultationTicket> {
  if (isMockEnabled()) {
    await mockDelay(200)
    const list = readOrSeed(CONSULTATIONS_KEY, buildSeedConsultations)
    let updated: ConsultationTicket | null = null
    const next = list.map((t) => {
      if (t.id !== ticket_id) return t
      updated = {
        ...t,
        status: 'ANSWERED',
        reply: reply.trim(),
        replied_at: new Date().toISOString(),
      }
      return updated
    })
    if (!updated) throw new Error('Không tìm thấy câu hỏi tư vấn.')
    writeStorage(CONSULTATIONS_KEY, next)
    return updated
  }
  return apiRequest<ConsultationTicket>(
    `/admin/consultations/${encodeURIComponent(ticket_id)}/reply`,
    { method: 'POST', body: { reply } },
  )
}

export async function getAdminRefunds(signal?: AbortSignal): Promise<AdminRefundRecord[]> {
  if (isMockEnabled()) {
    await mockDelay(220, signal)
    const raw = readOrSeed(ADMIN_REFUNDS_KEY, buildSeedAdminRefunds)
    return hydrateRefundTotals(raw)
  }
  return apiRequest<AdminRefundRecord[]>('/admin/refunds', { signal })
}

export async function approveAdminRefund(refund_id: string): Promise<AdminRefundRecord> {
  if (isMockEnabled()) {
    await mockDelay(280)
    const refunds = readOrSeed(ADMIN_REFUNDS_KEY, buildSeedAdminRefunds)
    const target = refunds.find((r) => r.id === refund_id)
    if (!target) throw new Error('Không tìm thấy bản ghi hoàn tiền.')
    if (target.status !== 'PENDING') {
      throw new Error('Chỉ yêu cầu đang Chờ duyệt mới được phép duyệt chi hoàn.')
    }
    if (!target.bank_bin || !target.account_no || !target.account_name) {
      throw new Error('Thiếu thông tin tài khoản nhận hoàn tiền của khách hàng.')
    }

    const dynamicAlreadyRefunded = computeDynamicAlreadyRefunded(
      refunds,
      target.payment_id,
      target.id,
    )
    if (dynamicAlreadyRefunded + target.amount > target.payment_amount) {
      throw new Error(
        'Tổng số tiền đã hoàn và đang xử lý vượt quá tổng số tiền khách đã thanh toán cho đơn này.',
      )
    }

    const nowIso = new Date().toISOString()
    const approverId = getCurrentMockSession()?.user.id ?? '01937001-0000-7000-8000-000000000002'
    const updated: AdminRefundRecord = {
      ...target,
      status: 'PROCESSING',
      payos_payout_id: `POUT-SIM-${Date.now().toString().slice(-6)}`,
      approved_by_user_id: approverId,
      approved_at: nowIso,
      failure_reason: null,
      already_refunded_amount: dynamicAlreadyRefunded,
    }
    writeStorage(
      ADMIN_REFUNDS_KEY,
      refunds.map((r) => (r.id === refund_id ? updated : r)),
    )
    syncAdminCaseAndRefundToCustomer(target.support_case_id)
    return updated
  }

  return apiRequest<AdminRefundRecord>(
    `/admin/refunds/${encodeURIComponent(refund_id)}/approve`,
    { method: 'POST', body: {} },
  )
}

export async function retryFailedAdminRefund(refund_id: string): Promise<AdminRefundRecord> {
  if (isMockEnabled()) {
    await mockDelay(260)
    const refunds = readOrSeed(ADMIN_REFUNDS_KEY, buildSeedAdminRefunds)
    const target = refunds.find((r) => r.id === refund_id)
    if (!target) throw new Error('Không tìm thấy lệnh chi hoàn.')
    if (target.status !== 'FAILED') {
      throw new Error('Chỉ lệnh chi hoàn lỗi mới có thể thử gửi chi lại.')
    }
    if (!target.bank_bin || !target.account_no || !target.account_name) {
      throw new Error('Thiếu thông tin tài khoản nhận hoàn tiền của khách hàng.')
    }
    const dynamicAlreadyRefunded = computeDynamicAlreadyRefunded(
      refunds,
      target.payment_id,
      target.id,
    )
    if (dynamicAlreadyRefunded + target.amount > target.payment_amount) {
      throw new Error('Tổng số tiền hoàn vượt quá tổng thanh toán của đơn hàng.')
    }

    const updated: AdminRefundRecord = {
      ...target,
      status: 'PROCESSING',
      payos_payout_id: `POUT-RETRY-${Date.now().toString().slice(-6)}`,
      approved_at: new Date().toISOString(),
      failure_reason: null,
      already_refunded_amount: dynamicAlreadyRefunded,
    }
    writeStorage(
      ADMIN_REFUNDS_KEY,
      refunds.map((r) => (r.id === refund_id ? updated : r)),
    )
    syncAdminCaseAndRefundToCustomer(target.support_case_id)
    return updated
  }

  return apiRequest<AdminRefundRecord>(
    `/admin/refunds/${encodeURIComponent(refund_id)}/retry`,
    { method: 'POST', body: {} },
  )
}

export async function rejectAdminRefund(
  payload: RejectRefundPayload,
): Promise<AdminRefundRecord> {
  if (isMockEnabled()) {
    await mockDelay(240)
    const refunds = readOrSeed(ADMIN_REFUNDS_KEY, buildSeedAdminRefunds)
    const cases = readOrSeed(ADMIN_CASES_KEY, buildSeedAdminSupportCases)
    const target = refunds.find((r) => r.id === payload.refund_id)
    if (!target) throw new Error('Không tìm thấy bản ghi hoàn tiền.')
    if (target.status !== 'PENDING' && target.status !== 'FAILED') {
      throw new Error('Không thể hủy lệnh chi hoàn đang xử lý hoặc đã hoàn tất.')
    }
    const reasonText = payload.reason.trim()
    if (reasonText.length < 5) {
      throw new Error('Vui lòng nhập lý do từ chối tối thiểu 5 ký tự.')
    }

    const nowIso = new Date().toISOString()
    const updated: AdminRefundRecord = {
      ...target,
      status: 'CANCELLED',
      failure_reason: reasonText,
    }

    writeStorage(
      ADMIN_REFUNDS_KEY,
      refunds.map((r) => (r.id === payload.refund_id ? updated : r)),
    )
    const parentCase = cases.find((c) => c.id === target.support_case_id)
    writeStorage(
      ADMIN_CASES_KEY,
      cases.map((c) =>
        c.id === target.support_case_id
          ? {
              ...c,
              status: c.case_type === 'COMPLAINT' ? 'REJECTED' : 'RESOLVED',
              resolved_at: nowIso,
              has_active_refund: false,
            }
          : c,
      ),
    )
    syncAdminCaseAndRefundToCustomer(target.support_case_id)
    if (parentCase?.case_type === 'DELIVERY_FAILED') {
      recomputeOrderCompletionByCode(target.order_code)
    }
    return updated
  }

  return apiRequest<AdminRefundRecord>(
    `/admin/refunds/${encodeURIComponent(payload.refund_id)}/reject`,
    { method: 'POST', body: { reason: payload.reason } },
  )
}

export async function reconcileAdminRefund(refund_id: string): Promise<AdminRefundRecord> {
  if (isMockEnabled()) {
    await mockDelay(240)
    const refunds = readOrSeed(ADMIN_REFUNDS_KEY, buildSeedAdminRefunds)
    const cases = readOrSeed(ADMIN_CASES_KEY, buildSeedAdminSupportCases)
    const target = refunds.find((r) => r.id === refund_id)
    if (!target) throw new Error('Không tìm thấy lệnh chi.')

    const nowIso = new Date().toISOString()
    const updated: AdminRefundRecord = {
      ...target,
      status: 'SUCCEEDED',
      refunded_at: nowIso,
    }
    writeStorage(
      ADMIN_REFUNDS_KEY,
      refunds.map((r) => (r.id === refund_id ? updated : r)),
    )
    writeStorage(
      ADMIN_CASES_KEY,
      cases.map((c) =>
        c.id === target.support_case_id
          ? { ...c, status: 'RESOLVED', resolved_at: nowIso }
          : c,
      ),
    )
    syncAdminCaseAndRefundToCustomer(target.support_case_id)
    recomputeOrderCompletionByCode(target.order_code)
    return updated
  }

  return apiRequest<AdminRefundRecord>(
    `/admin/refunds/${encodeURIComponent(refund_id)}/reconcile`,
    { method: 'POST', body: {} },
  )
}
