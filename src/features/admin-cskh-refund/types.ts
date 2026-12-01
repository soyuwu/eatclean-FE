import type { DeliveryStatus, Order, OrderDelivery, OrderStatus } from '../cart-checkout'
import type {
  DeliveryFailedReasonCode,
  Refund,
  RefundStatus,
  SupportCase,
  SupportCaseItem,
  SupportCaseStatus,
  SupportCaseType,
} from '../customer-support'

export interface AdminOrderRecord {
  order: Order
  package_code: string
  package_name: string
  payment_id: string
  payment_amount: number
  payment_status: 'UNPAID' | 'PAID' | 'EXPIRED' | 'CANCELLED'
  deliveries: OrderDelivery[]
  is_schedule_locked: boolean
  can_cancel_order: boolean
  cancel_block_reason: string | null
}

export interface AdminSupportCaseRecord extends SupportCase {
  case_code: string
  order_code: string
  delivery_code: string | null
  customer_name: string
  customer_phone: string
  payment_id: string
  payment_amount: number
  delivery_fee: number
  sla_hours_elapsed: number
  estimated_refund_amount: number
  items: SupportCaseItem[]
  has_active_refund: boolean
}

export interface AdminRefundRecord extends Refund {
  case_code: string
  case_type: SupportCaseType
  order_code: string
  customer_name: string
  payment_amount: number
  already_refunded_amount: number
  is_simulated: boolean
}

export interface CancelOrderPayload {
  order_id: string
  reason: string
  refund_bank_bin?: string
  refund_account_no?: string
  refund_account_name?: string
}

export interface ResolveSupportCasePayload {
  support_case_id: string
  decision: 'ACCEPT_REFUND' | 'RESOLVE_NO_REFUND' | 'REJECT_COMPLAINT'
  delivery_failed_reason?: DeliveryFailedReasonCode
  note?: string
  refund_bank_bin?: string
  refund_account_no?: string
  refund_account_name?: string
}

export interface UpdateSupportCaseBankPayload {
  support_case_id: string
  refund_bank_bin: string
  refund_account_no: string
  refund_account_name: string
}

export interface RejectRefundPayload {
  refund_id: string
  reason: string
}

export type {
  DeliveryStatus,
  OrderStatus,
  RefundStatus,
  SupportCaseStatus,
  SupportCaseType,
  DeliveryFailedReasonCode,
}
