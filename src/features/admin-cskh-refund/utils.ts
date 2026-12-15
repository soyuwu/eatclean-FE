import { formatDateVn } from '../../shared/utils/format'
import { addDays, parseIsoDate } from '../meal-catalog/schedule'
import type { AdminOrderRecord, AdminRefundRecord } from './types'

/**
 * Dynamic 3-condition check per docs/processes.md (P6):
 * 1. order.status === 'CONFIRMED'
 * 2. All 5 deliveries are 'SCHEDULED'
 * 3. now <= 23:59:59 of (first_delivery_date - 3 days)
 */
export function evaluateAdminOrderCancelEligibility(
  record: AdminOrderRecord,
  now: Date = new Date(),
): { canCancel: boolean; reason: string | null; deadlineLabel: string | null } {
  if (record.order.status === 'CANCELLED') {
    return { canCancel: false, reason: 'Đơn hàng này đã bị hủy trước đó.', deadlineLabel: null }
  }
  if (record.order.status === 'PLACED') {
    return {
      canCancel: false,
      reason: 'Đơn hàng chưa thanh toán (Chờ thanh toán) — không phát sinh hoàn tiền.',
      deadlineLabel: null,
    }
  }
  if (record.order.status !== 'CONFIRMED') {
    return {
      canCancel: false,
      reason: 'Chỉ hỗ trợ hủy cả đơn khi đơn đang ở trạng thái Đã xác nhận.',
      deadlineLabel: null,
    }
  }
  if (record.deliveries.length === 0) {
    return {
      canCancel: false,
      reason: 'Đơn hàng chưa có lịch giao để kiểm tra.',
      deadlineLabel: null,
    }
  }
  const allScheduled = record.deliveries.every((d) => d.status === 'SCHEDULED')
  if (!allScheduled) {
    return {
      canCancel: false,
      reason: 'Có lần giao đã được chốt kế hoạch hoặc đang chế biến — không thể hủy cả đơn.',
      deadlineLabel: null,
    }
  }

  const sortedDeliveries = [...record.deliveries].sort((a, b) =>
    a.delivery_date.localeCompare(b.delivery_date),
  )
  const firstDeliveryDate = parseIsoDate(sortedDeliveries[0].delivery_date)
  const cutoffDate = addDays(firstDeliveryDate, -3)
  const cutoffEndOfDay = new Date(
    cutoffDate.getFullYear(),
    cutoffDate.getMonth(),
    cutoffDate.getDate(),
    23,
    59,
    59,
    999,
  )
  const deadlineLabel = `23:59 ngày ${formatDateVn(
    `${cutoffDate.getFullYear()}-${String(cutoffDate.getMonth() + 1).padStart(2, '0')}-${String(cutoffDate.getDate()).padStart(2, '0')}`,
  )}`

  if (now.getTime() > cutoffEndOfDay.getTime()) {
    return {
      canCancel: false,
      reason: `Đã quá hạn hủy cả đơn (${deadlineLabel} — mốc X−3 của lần giao đầu tiên).`,
      deadlineLabel,
    }
  }

  return { canCancel: true, reason: null, deadlineLabel }
}

/** Dynamically compute already refunded/processing total for a payment_id */
export function computeDynamicAlreadyRefunded(
  refunds: AdminRefundRecord[],
  payment_id: string,
  excludeRefundId?: string,
): number {
  return refunds
    .filter(
      (r) =>
        r.payment_id === payment_id &&
        r.id !== excludeRefundId &&
        (r.status === 'PROCESSING' || r.status === 'SUCCEEDED'),
    )
    .reduce((sum, r) => sum + r.amount, 0)
}
