import { apiRequest, isMockEnabled, mockDelay } from '../../shared/api/client'
import {
  VIETNAM_BANKS,
  buildComplaintEligibleDeliveries,
  buildSeedSupportCases,
} from './mock'
import type {
  BankOption,
  ComplaintEligibleDelivery,
  Refund,
  SubmitComplaintRequest,
  SubmitRefundAccountRequest,
  SupportCaseDetail,
} from './types'

const SUPPORT_CASES_STORAGE_KEY = 'eatclean_mock_support_cases_v2'

function loadMockSupportCases(): SupportCaseDetail[] {
  try {
    const raw = window.localStorage.getItem(SUPPORT_CASES_STORAGE_KEY)
    if (raw) {
      return JSON.parse(raw) as SupportCaseDetail[]
    }
  } catch {
    // fallback to seed
  }
  const seed = buildSeedSupportCases()
  try {
    window.localStorage.setItem(SUPPORT_CASES_STORAGE_KEY, JSON.stringify(seed))
  } catch {
    // ignore
  }
  return seed
}

function saveMockSupportCases(cases: SupportCaseDetail[]): void {
  try {
    window.localStorage.setItem(SUPPORT_CASES_STORAGE_KEY, JSON.stringify(cases))
  } catch {
    // ignore
  }
}

function generateCode(prefix: 'KN' | 'RF'): string {
  const now = new Date()
  const yy = String(now.getFullYear()).slice(-2)
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  const seq = String(Math.floor(1000 + Math.random() * 9000))
  return prefix === 'KN' ? `KN-${yy}${mm}-${seq}` : `RF-${yy}${mm}${dd}-${seq}`
}

export function getBankOptions(): BankOption[] {
  return VIETNAM_BANKS
}

export async function getSupportCases(signal?: AbortSignal): Promise<SupportCaseDetail[]> {
  if (isMockEnabled()) {
    await mockDelay(250, signal)
    return loadMockSupportCases()
  }
  return apiRequest<SupportCaseDetail[]>('/support-cases/me', { signal })
}

export async function getComplaintEligibleDeliveries(
  signal?: AbortSignal,
): Promise<ComplaintEligibleDelivery[]> {
  if (isMockEnabled()) {
    await mockDelay(200, signal)
    const cases = loadMockSupportCases()
    return buildComplaintEligibleDeliveries().map((del) => {
      const hasOpen = cases.some(
        (c) =>
          c.case_type === 'COMPLAINT' &&
          c.status === 'OPEN' &&
          c.order_delivery_id === del.order_delivery_id,
      )
      return { ...del, has_open_complaint: hasOpen }
    })
  }
  return apiRequest<ComplaintEligibleDelivery[]>('/support-cases/eligible-deliveries', { signal })
}

export async function submitComplaint(
  payload: SubmitComplaintRequest,
): Promise<SupportCaseDetail> {
  if (isMockEnabled()) {
    await mockDelay(300)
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
          payment_id: '01937303-0000-7000-8000-000000000002',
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
    const nowIso = new Date().toISOString()

    const nextCases = cases.map((c) => {
      if (c.id !== payload.support_case_id) return c
      const newRefund: Refund = {
        id: `01937602-0000-7000-8000-${Date.now().toString().slice(-12)}`,
        support_case_id: c.id,
        payment_id: '01937303-0000-7000-8000-000000000002',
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

      updatedCase = {
        ...c,
        refund_bank_bin: payload.refund_bank_bin,
        refund_account_no: payload.refund_account_no.trim(),
        refund_account_name: payload.refund_account_name.trim().toUpperCase(),
        refunds: [newRefund, ...c.refunds],
      }
      return updatedCase
    })

    if (!updatedCase) {
      throw new Error('Không tìm thấy yêu cầu hỗ trợ cần cập nhật tài khoản.')
    }
    saveMockSupportCases(nextCases)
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
