import type { MealSlot } from '../meal-catalog'

export type SupportCaseType = 'CANCEL_ADJUST' | 'SHORTAGE' | 'DELIVERY_FAILED' | 'COMPLAINT'

export type ComplaintReasonCode =
  | 'MISSING_ITEM'
  | 'WRONG_ITEM'
  | 'DAMAGED'
  | 'QUALITY'
  | 'OTHER'

export type DeliveryFailedReasonCode =
  | 'CUSTOMER_ABSENT'
  | 'CARRIER_FAULT'
  | 'KITCHEN_FAULT'

export type CancelAdjustReasonCode = 'CANCEL_ORDER'

export type SupportReasonCode =
  | ComplaintReasonCode
  | DeliveryFailedReasonCode
  | CancelAdjustReasonCode
  | null

export type SupportCaseStatus = 'OPEN' | 'RESOLVED' | 'REJECTED'

export type RefundStatus = 'PENDING' | 'PROCESSING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED'

export interface SupportCase {
  id: string
  order_id: string
  order_delivery_id: string | null
  case_type: SupportCaseType
  reason_code: SupportReasonCode
  status: SupportCaseStatus
  description: string
  image_url: string | null
  refund_bank_bin: string | null
  refund_account_no: string | null
  refund_account_name: string | null
  handled_by_user_id: string | null
  created_at: string
  resolved_at: string | null
}

export interface SupportCaseItem {
  id: string
  support_case_id: string
  order_item_id: string
  quantity: number
  item_name: string
  item_type: 'DISH' | 'ADDON'
  unit_price: number
}

export interface Refund {
  id: string
  support_case_id: string
  payment_id: string
  refund_code: string
  amount: number
  bank_bin: string
  account_no: string
  account_name: string
  payos_payout_id: string | null
  status: RefundStatus
  failure_reason: string | null
  approved_by_user_id: string | null
  created_at: string
  approved_at: string | null
  refunded_at: string | null
}

export interface SupportCaseDetail extends SupportCase {
  case_code: string
  order_code: string
  delivery_code: string | null
  delivery_date: string | null
  estimated_refund_amount: number
  items: SupportCaseItem[]
  refunds: Refund[]
}

export interface ComplaintOrderItemOption {
  order_item_id: string
  meal_slot: MealSlot
  item_type: 'DISH' | 'ADDON'
  name: string
  max_quantity: number
  unit_price: number
  already_claimed?: boolean
  claimed_reason?: string
}

export interface ComplaintEligibleDelivery {
  order_id: string
  order_code: string
  order_delivery_id: string
  delivery_code: string
  delivery_date: string
  delivery_status: 'DELIVERED'
  package_name: string
  package_price: number
  total_main_dishes: number
  days_remaining: number
  has_open_complaint: boolean
  items: ComplaintOrderItemOption[]
}

export interface SubmitComplaintRequest {
  order_id: string
  order_delivery_id: string
  delivery_code: string
  delivery_date: string
  order_code: string
  reason_code: ComplaintReasonCode
  description: string
  image_url: string
  refund_bank_bin: string
  refund_account_no: string
  refund_account_name: string
  items: {
    order_item_id: string
    quantity: number
    item_name: string
    item_type: 'DISH' | 'ADDON'
    unit_price: number
  }[]
}

export interface SubmitRefundAccountRequest {
  support_case_id: string
  refund_bank_bin: string
  refund_account_no: string
  refund_account_name: string
}

export interface BankOption {
  bank_bin: string
  short_name: string
  label: string
}

export interface ConsultationTicket {
  id: string
  ticket_code: string
  topic: string
  question: string
  status: 'OPEN' | 'ANSWERED'
  reply: string | null
  created_at: string
  replied_at: string | null
  user_id?: string | null
}

export interface CreateConsultationRequest {
  topic: string
  question: string
}
