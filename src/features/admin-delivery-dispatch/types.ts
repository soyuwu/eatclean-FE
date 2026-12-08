export type CarrierCode = 'AHAMOVE' | 'GRAB_EXPRESS'

export type ShipmentStatus =
  | 'BOOKED'
  | 'ASSIGNING'
  | 'ACCEPTED'
  | 'IN_TRANSIT'
  | 'DELIVERED'
  | 'FAILED'
  | 'CANCELLED'

export type DeliveryStatus =
  | 'SCHEDULED'
  | 'PLANNED'
  | 'IN_PRODUCTION'
  | 'PACKED'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'FAILED'
  | 'CANCELLED'

export interface ShipmentEventRecord {
  id: string
  shipment_id: string
  external_event_id: string
  status: string
  raw_payload: string
  occurred_at: string
  received_at: string
}

export interface DispatchDeliveryRecord {
  order_delivery_id: string
  delivery_code: string
  order_code: string
  delivery_date: string
  delivery_status: DeliveryStatus
  ship_to_name: string
  ship_to_phone: string
  ship_to_address: string
  delivery_zone_id: string
  zone_name: string
  cold_storage_slot_code: string | null
  shipment_id: string | null
  carrier_code: CarrierCode | null
  carrier_name: string | null
  tracking_code: string | null
  shipment_status: ShipmentStatus | null
  rebooked_from_tracking_code: string | null
  api_retry_count: number
  api_last_error: string | null
  events: ShipmentEventRecord[]
}

export interface DeliveryDispatchResponse {
  delivery_date: string
  records: DispatchDeliveryRecord[]
}

export type SimulatedWebhookEvent = 'PICKED_UP' | 'DELIVERED' | 'FAILED' | 'CANCELLED'
