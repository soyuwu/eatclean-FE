import { Tag } from 'antd'

export type StatusTone =
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'neutral'
  | 'brand'
  | 'orange'

const TONE_STYLES: Record<StatusTone, { bg: string; color: string }> = {
  success: { bg: '#DCFCE7', color: '#13723A' },
  warning: { bg: '#FEF3C7', color: '#9A5B00' },
  danger: { bg: '#FFDAD6', color: '#BA1A1A' },
  info: { bg: '#E0F2FE', color: '#0B5E8E' },
  neutral: { bg: '#ECEEF0', color: '#3E4A3D' },
  brand: { bg: '#E7F6EC', color: '#006B2C' },
  orange: { bg: '#FFEDE3', color: '#A73A00' },
}

const STATUS_META: Record<string, { label: string; tone: StatusTone }> = {
  // Order status
  PLACED: { label: 'Chờ thanh toán', tone: 'warning' },
  CONFIRMED: { label: 'Đã xác nhận', tone: 'brand' },
  IN_FULFILLMENT: { label: 'Đang thực hiện', tone: 'info' },
  COMPLETED: { label: 'Hoàn tất', tone: 'success' },
  CANCELLED: { label: 'Đã hủy', tone: 'neutral' },

  // Delivery status
  SCHEDULED: { label: 'Đã lên lịch', tone: 'neutral' },
  PLANNED: { label: 'Đã chốt kế hoạch', tone: 'info' },
  IN_PRODUCTION: { label: 'Đang chế biến', tone: 'orange' },
  PACKED: { label: 'Đã đóng gói', tone: 'brand' },
  OUT_FOR_DELIVERY: { label: 'Đang giao', tone: 'info' },
  DELIVERED: { label: 'Đã giao', tone: 'success' },
  FAILED: { label: 'Thất bại', tone: 'danger' },

  // Payment & Refund status
  UNPAID: { label: 'Chưa thanh toán', tone: 'warning' },
  PAID: { label: 'Đã thanh toán', tone: 'success' },
  EXPIRED: { label: 'Hết hạn', tone: 'neutral' },
  PENDING: { label: 'Chờ duyệt', tone: 'warning' },
  PROCESSING: { label: 'Đang chuyển khoản', tone: 'info' },
  SUCCEEDED: { label: 'Đã hoàn tiền', tone: 'success' },

  // Planning, PO & Production
  OPEN: { label: 'Đang mở', tone: 'warning' },
  LOCKED: { label: 'Đã khóa sổ', tone: 'brand' },
  CLOSED: { label: 'Đã đóng', tone: 'neutral' },
  DRAFT: { label: 'Nháp', tone: 'neutral' },
  APPROVED: { label: 'Đã duyệt', tone: 'brand' },
  SENT: { label: 'Đã gửi NCC', tone: 'info' },
  PARTIALLY_RECEIVED: { label: 'Nhận một phần', tone: 'orange' },
  RECEIVED: { label: 'Đã nhập kho', tone: 'success' },
  CLOSED_SHORT: { label: 'Đóng – nhận thiếu', tone: 'neutral' },
  IN_PROGRESS: { label: 'Đang nấu', tone: 'orange' },
  QC_PASSED: { label: 'Đạt QC', tone: 'brand' },
  PORTIONED: { label: 'Đã chia suất', tone: 'success' },

  // Shipment
  BOOKED: { label: 'Đã đặt chuyến', tone: 'info' },
  ASSIGNING: { label: 'Đang tìm tài xế', tone: 'warning' },
  ACCEPTED: { label: 'Tài xế đã nhận', tone: 'brand' },
  IN_TRANSIT: { label: 'Đang vận chuyển', tone: 'info' },

  // Support case
  RESOLVED: { label: 'Đã xử lý', tone: 'success' },
  REJECTED: { label: 'Từ chối', tone: 'danger' },

  // Account & Catalog
  ACTIVE: { label: 'Hoạt động', tone: 'success' },
  INACTIVE: { label: 'Ngừng bán', tone: 'neutral' },
  DEACTIVATED: { label: 'Ngừng hoạt động', tone: 'neutral' },
}

export interface StatusChipProps {
  status?: string
  label?: string
  tone?: StatusTone
  className?: string
}

export function StatusChip({ status, label, tone, className }: StatusChipProps) {
  const mapped = status ? STATUS_META[status] : undefined
  const resolvedTone: StatusTone = tone ?? mapped?.tone ?? 'neutral'
  const resolvedLabel = label ?? mapped?.label ?? status ?? '—'
  const palette = TONE_STYLES[resolvedTone]

  return (
    <Tag
      bordered={false}
      className={className}
      style={{
        margin: 0,
        padding: '3px 10px',
        borderRadius: 999,
        backgroundColor: palette.bg,
        color: palette.color,
        fontFamily: 'var(--ec-font-numeric)',
        fontSize: 12,
        fontWeight: 600,
        lineHeight: '16px',
        letterSpacing: '0.2px',
        display: 'inline-flex',
        alignItems: 'center',
      }}
    >
      {resolvedLabel}
    </Tag>
  )
}
