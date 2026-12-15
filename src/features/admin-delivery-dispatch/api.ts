import {
  ADMIN_STORAGE_KEYS,
  syncDeliveryStatusToOrders,
  syncDispatchFailedToSupportCase,
  syncDispatchTrackingToPacking,
} from '../../shared/admin/mockSync'
import { apiRequest, isMockEnabled, mockDelay } from '../../shared/api/client'
import { buildSeedDispatchByDate } from './mock'
import type {
  DeliveryDispatchResponse,
  DispatchDeliveryRecord,
  SimulatedWebhookEvent,
} from './types'

const STORAGE_KEY = ADMIN_STORAGE_KEYS.dispatch

const EVENT_VN_LABEL: Record<SimulatedWebhookEvent, string> = {
  PICKED_UP: 'Tài xế đã lấy hàng',
  DELIVERED: 'Giao thành công',
  FAILED: 'Giao thất bại',
  CANCELLED: 'Hãng hủy chuyến',
}

function loadAllByDate(): Record<string, DispatchDeliveryRecord[]> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw) return JSON.parse(raw) as Record<string, DispatchDeliveryRecord[]>
  } catch {
    // ignore
  }
  const seed = buildSeedDispatchByDate()
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed))
  } catch {
    // ignore
  }
  return seed
}

function saveAllByDate(data: Record<string, DispatchDeliveryRecord[]>): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch {
    // ignore
  }
}

function findRecordAcrossDates(
  byDate: Record<string, DispatchDeliveryRecord[]>,
  order_delivery_id: string,
): DispatchDeliveryRecord | null {
  for (const list of Object.values(byDate)) {
    const found = list.find((r) => r.order_delivery_id === order_delivery_id)
    if (found) return found
  }
  return null
}

export async function getDeliveryDispatchData(
  delivery_date: string,
  signal?: AbortSignal,
): Promise<DeliveryDispatchResponse> {
  if (isMockEnabled()) {
    await mockDelay(220, signal)
    const all = loadAllByDate()
    return { delivery_date, records: all[delivery_date] ?? [] }
  }
  return apiRequest<DeliveryDispatchResponse>(
    `/admin/delivery-dispatch?delivery_date=${encodeURIComponent(delivery_date)}`,
    { signal },
  )
}

function currentYyMm(): string {
  const now = new Date()
  return `${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}`
}

export function getWebhookEventBlockReason(
  rec: DispatchDeliveryRecord,
  event: SimulatedWebhookEvent,
): string | null {
  if (
    rec.delivery_status === 'DELIVERED' ||
    rec.delivery_status === 'FAILED' ||
    rec.delivery_status === 'CANCELLED'
  ) {
    return 'Lần giao đã ở trạng thái kết thúc — không thể cập nhật thêm sự kiện vận chuyển.'
  }
  if (!rec.tracking_code) {
    return 'Chưa có mã vận đơn hợp lệ (đang lỗi API đặt chuyến) — cần Quản trị viên đặt lại chuyến trước.'
  }

  if (event === 'PICKED_UP') {
    if (rec.delivery_status === 'OUT_FOR_DELIVERY') {
      return 'Tài xế đã nhận hàng và đang giao.'
    }
    if (rec.delivery_status !== 'PACKED') {
      return 'Chặn bàn giao: Túi hàng chưa hoàn tất đóng gói (cần trạng thái Đã đóng gói).'
    }
    return null
  }

  if (event === 'DELIVERED') {
    if (rec.delivery_status !== 'OUT_FOR_DELIVERY') {
      return 'Chỉ được xác nhận giao thành công khi tài xế đã nhận hàng (Đang giao).'
    }
    return null
  }

  if (event === 'FAILED') {
    if (rec.delivery_status !== 'OUT_FOR_DELIVERY') {
      return 'Chỉ được ghi nhận giao thất bại khi tài xế đã nhận hàng (Đang giao).'
    }
    return null
  }

  if (event === 'CANCELLED') {
    if (rec.delivery_status === 'OUT_FOR_DELIVERY') {
      return 'Tài xế đã nhận hàng rời kho — không thể hủy chuyến đặt trước.'
    }
    if (
      rec.delivery_status !== 'PLANNED' &&
      rec.delivery_status !== 'IN_PRODUCTION' &&
      rec.delivery_status !== 'PACKED'
    ) {
      return 'Chỉ hãng hủy chuyến khi đơn đang ở trạng thái Đã chốt / Đang chế biến / Đã đóng gói.'
    }
    return null
  }

  return null
}

export async function retryBookShipment(order_delivery_id: string): Promise<void> {
  if (isMockEnabled()) {
    await mockDelay(260)
    const all = loadAllByDate()
    const rec = findRecordAcrossDates(all, order_delivery_id)
    if (!rec) throw new Error('Không tìm thấy lần giao.')
    const newTracking = `GRB-${currentYyMm()}-${Math.floor(1000 + Math.random() * 8999)}`
    rec.shipment_id = `shp-retry-${Date.now()}`
    rec.carrier_code = 'GRAB_EXPRESS'
    rec.carrier_name = 'GrabExpress'
    rec.tracking_code = newTracking
    rec.shipment_status = 'BOOKED'
    rec.api_retry_count = 0
    rec.api_last_error = null
    rec.events.unshift({
      id: `ev-${Date.now()}`,
      shipment_id: rec.shipment_id,
      external_event_id: `grb_retry_${Date.now()}`,
      status: 'BOOKED',
      raw_payload: JSON.stringify({ event: 'BOOKED', tracking_code: newTracking }),
      occurred_at: new Date().toISOString(),
      received_at: new Date().toISOString(),
    })
    saveAllByDate(all)
    syncDispatchTrackingToPacking(rec.delivery_code, newTracking)
    return
  }
  await apiRequest<void>(`/admin/deliveries/${order_delivery_id}/retry-book`, { method: 'POST' })
}

export async function simulateCarrierWebhook(
  order_delivery_id: string,
  event: SimulatedWebhookEvent,
): Promise<string> {
  if (isMockEnabled()) {
    await mockDelay(240)
    const all = loadAllByDate()
    const rec = findRecordAcrossDates(all, order_delivery_id)
    if (!rec) throw new Error('Không tìm thấy lần giao.')
    const blockReason = getWebhookEventBlockReason(rec, event)
    if (blockReason) {
      throw new Error(blockReason)
    }

    const nowIso = new Date().toISOString()
    if (event === 'PICKED_UP') {
      rec.delivery_status = 'OUT_FOR_DELIVERY'
      rec.shipment_status = 'IN_TRANSIT'
      syncDeliveryStatusToOrders(
        rec.order_delivery_id,
        rec.delivery_code,
        rec.order_code,
        'OUT_FOR_DELIVERY',
      )
    } else if (event === 'DELIVERED') {
      rec.delivery_status = 'DELIVERED'
      rec.shipment_status = 'DELIVERED'
      syncDeliveryStatusToOrders(
        rec.order_delivery_id,
        rec.delivery_code,
        rec.order_code,
        'DELIVERED',
      )
    } else if (event === 'FAILED') {
      rec.delivery_status = 'FAILED'
      rec.shipment_status = 'FAILED'
      syncDispatchFailedToSupportCase(rec)
      syncDeliveryStatusToOrders(
        rec.order_delivery_id,
        rec.delivery_code,
        rec.order_code,
        'FAILED',
      )
    } else if (event === 'CANCELLED') {
      const oldTracking = rec.tracking_code
      const nextTracking = `GRB-${currentYyMm()}-${Math.floor(1000 + Math.random() * 8999)}`
      rec.rebooked_from_tracking_code = oldTracking
      rec.tracking_code = nextTracking
      rec.carrier_code = 'GRAB_EXPRESS'
      rec.carrier_name = 'GrabExpress'
      rec.shipment_status = 'BOOKED'
      syncDispatchTrackingToPacking(rec.delivery_code, nextTracking)
    }

    rec.events.unshift({
      id: `ev-${Date.now()}`,
      shipment_id: rec.shipment_id ?? 'shp-sim',
      external_event_id: `sim_${event.toLowerCase()}_${Date.now()}`,
      status: event,
      raw_payload: JSON.stringify({
        event,
        delivery_code: rec.delivery_code,
        tracking_code: rec.tracking_code,
        occurred_at: nowIso,
      }),
      occurred_at: nowIso,
      received_at: nowIso,
    })

    saveAllByDate(all)
    if (event === 'CANCELLED') {
      return `Hãng hủy chuyến — đã tự đặt lại vận đơn mới ${rec.tracking_code} và đồng bộ sang bộ phận đóng gói (cần in lại phiếu A6).`
    }
    if (event === 'FAILED') {
      return `Đã ghi nhận giao thất bại cho ${rec.delivery_code} và tự mở hồ sơ hỗ trợ sang CSKH.`
    }
    return `Đã đồng bộ sự kiện "${EVENT_VN_LABEL[event]}" cho túi ${rec.delivery_code}.`
  }

  const res = await apiRequest<{ message: string }>('/webhooks/carrier/simulate', {
    method: 'POST',
    body: { order_delivery_id, event },
  })
  return res.message
}
