import type { DeliveryStatus, Order, OrderDelivery, OrderStatus, Payment } from '../cart-checkout'
import type { MealSlot } from '../meal-catalog'

export type ShipmentStatus =
  | 'BOOKED'
  | 'ASSIGNING'
  | 'ACCEPTED'
  | 'IN_TRANSIT'
  | 'DELIVERED'
  | 'FAILED'
  | 'CANCELLED'

export interface Shipment {
  id: string
  order_delivery_id: string
  carrier_id: string
  carrier_code: 'AHAMOVE' | 'GRAB_EXPRESS' | 'SIMULATED'
  carrier_name: string
  tracking_code: string
  fee: number
  is_simulated: boolean
  is_active: boolean | null
  status: ShipmentStatus
  booked_at: string
}

export interface Review {
  id: string
  order_delivery_id: string
  customer_profile_id: string
  rating: number
  comment: string | null
  created_at: string
}

export interface DeliveryMealPreview {
  id: string
  meal_slot: MealSlot
  dish_name: string
  kcal: number
}

export interface DeliveryAddonPreview {
  id: string
  add_on_name: string
  quantity: number
  unit_price: number
}

export interface DeliveryDetailItem extends OrderDelivery {
  shipment: Shipment | null
  review: Review | null
  meals: DeliveryMealPreview[]
  addons?: DeliveryAddonPreview[]
  support_note?: string
  has_open_complaint?: boolean
  is_fully_claimed?: boolean
}

export interface CustomerOrderDetail {
  order: Order
  package_code: string
  package_name: string
  total_paid_amount: number
  payment: Pick<Payment, 'status' | 'amount' | 'paid_at' | 'transaction_ref'>
  deliveries: DeliveryDetailItem[]
}

export interface SubmitReviewRequest {
  order_delivery_id: string
  rating: number
  comment: string
}

export interface UpdateDeliveryScheduleRequest {
  order_code: string
  start_delivery_date: string
}

export type OrderFilterTab = 'ALL' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED'

export type { DeliveryStatus, OrderStatus }
