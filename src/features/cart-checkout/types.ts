import type { DishDetail, MealSlot } from '../meal-catalog'

export type OrderStatus = 'PLACED' | 'CONFIRMED' | 'IN_FULFILLMENT' | 'COMPLETED' | 'CANCELLED'

export type OrderItemType = 'DISH' | 'ADDON'

export type DeliveryStatus =
  | 'SCHEDULED'
  | 'PLANNED'
  | 'IN_PRODUCTION'
  | 'PACKED'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'FAILED'
  | 'CANCELLED'

export type PaymentStatus = 'UNPAID' | 'PAID' | 'EXPIRED' | 'CANCELLED'

export interface AddOnProduct {
  id: string
  name: string
  price: number
  is_active: boolean
  unit_label: string
  image_url: string
}

export interface Order {
  id: string
  order_code: string
  customer_profile_id: string
  package_id: string
  package_price: number
  ship_to_name: string
  ship_to_phone: string
  ship_to_address: string
  delivery_zone_id: string
  order_note?: string | null
  custom_count: number
  allergen_confirmed_at: string | null
  status: OrderStatus
  placed_at: string
  confirmed_at: string | null
  rescheduled_at: string | null
}

export interface OrderItem {
  id: string
  order_id: string
  day_sequence: 1 | 2 | 3 | 4 | 5
  meal_slot: MealSlot
  slot_index: number | null
  item_type: OrderItemType
  dish_id: string | null
  add_on_product_id: string | null
  quantity: number
  unit_price: number
}

export interface OrderDelivery {
  id: string
  order_id: string
  delivery_day_plan_id: string | null
  delivery_code: string
  day_sequence: 1 | 2 | 3 | 4 | 5
  delivery_date: string
  original_delivery_date: string
  delivery_fee: number
  status: DeliveryStatus
}

export interface Payment {
  id: string
  order_id: string
  payos_order_code: number
  payment_link_id: string | null
  transaction_ref: string | null
  amount: number
  status: PaymentStatus
  expires_at: string
  paid_at: string | null
}

export interface CartMealEntry {
  day_sequence: 1 | 2 | 3 | 4 | 5
  meal_slot: MealSlot
  slot_index: number
  dish: DishDetail | null
  default_dish: DishDetail | null
  is_customized: boolean
}

export interface CreateOrderRequest {
  package_id: string
  package_code: string
  package_name: string
  package_price: number
  delivery_zone_id: string
  ship_to_name: string
  ship_to_phone: string
  ship_to_address: string
  order_note?: string | null
  custom_count: number
  allergen_confirmed_at: string | null
  delivery_fee_per_day: number
  delivery_dates: string[]
  items: {
    day_sequence: 1 | 2 | 3 | 4 | 5
    meal_slot: MealSlot
    slot_index: number | null
    item_type: OrderItemType
    dish_id: string | null
    dish_name?: string
    add_on_product_id: string | null
    add_on_name?: string
    quantity: number
    unit_price: number
  }[]
}

export interface PaymentInstruction {
  bank_code: string
  bank_name: string
  account_number: string
  account_name: string | null
  transfer_content: string
  amount: number
  qr_url: string
}

export interface CheckoutOrderRecord {
  order: Order
  package_code: string
  package_name: string
  order_items: (OrderItem & { dish_name?: string; add_on_name?: string })[]
  order_deliveries: OrderDelivery[]
  payment: Payment
  payment_simulation_enabled?: boolean
  payment_instruction?: PaymentInstruction | null
}
