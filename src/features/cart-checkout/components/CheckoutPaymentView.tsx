import { useEffect, useState } from 'react'
import { App as AntdApp, Button, Skeleton } from 'antd'
import { Link, useParams } from 'react-router'
import { isMockEnabled } from '../../../shared/api/client'
import { OrderStepProgress, QueryStateBoundary, StatusChip } from '../../../shared/ui'
import { formatVnd } from '../../../shared/utils/format'
import {
  useCheckoutOrder,
  useExpirePaymentLink,
  useRecreatePaymentLink,
  useSimulatePaymentSuccess,
} from '../hooks'
import './cart-checkout.css'

function formatRemainingMmSs(expiresAtIso: string, nowMs: number): {
  text: string
  isExpired: boolean
} {
  const diff = Math.max(0, new Date(expiresAtIso).getTime() - nowMs)
  const totalSec = Math.floor(diff / 1000)
  const mm = String(Math.floor(totalSec / 60)).padStart(2, '0')
  const ss = String(totalSec % 60).padStart(2, '0')
  return { text: `${mm}:${ss}`, isExpired: totalSec === 0 }
}

function VietQrGraphic({ code }: { code: string }) {
  return (
    <svg
      width="180"
      height="180"
      viewBox="0 0 180 180"
      role="img"
      aria-label={`Mã VietQR cho đơn ${code}`}
    >
      <rect width="180" height="180" fill="#FFFFFF" />
      {/* Top-left finder */}
      <rect x="12" y="12" width="44" height="44" rx="6" fill="none" stroke="#191C1E" strokeWidth="6" />
      <rect x="24" y="24" width="20" height="20" rx="2" fill="#006B2C" />
      {/* Top-right finder */}
      <rect x="124" y="12" width="44" height="44" rx="6" fill="none" stroke="#191C1E" strokeWidth="6" />
      <rect x="136" y="24" width="20" height="20" rx="2" fill="#006B2C" />
      {/* Bottom-left finder */}
      <rect x="12" y="124" width="44" height="44" rx="6" fill="none" stroke="#191C1E" strokeWidth="6" />
      <rect x="24" y="136" width="20" height="20" rx="2" fill="#006B2C" />
      {/* Pattern modules */}
      <g fill="#191C1E">
        <rect x="68" y="16" width="10" height="10" />
        <rect x="86" y="16" width="10" height="10" />
        <rect x="104" y="26" width="10" height="10" />
        <rect x="68" y="38" width="10" height="10" />
        <rect x="86" y="48" width="18" height="10" />
        <rect x="16" y="72" width="12" height="12" />
        <rect x="38" y="72" width="18" height="10" />
        <rect x="68" y="70" width="44" height="40" rx="8" fill="#E7F6EC" />
        <text
          x="90"
          y="95"
          textAnchor="middle"
          fill="#006B2C"
          fontSize="12"
          fontWeight="700"
          fontFamily="Inter, sans-serif"
        >
          payOS
        </text>
        <rect x="126" y="72" width="12" height="12" />
        <rect x="148" y="72" width="16" height="10" />
        <rect x="16" y="96" width="18" height="10" />
        <rect x="44" y="96" width="12" height="12" />
        <rect x="126" y="96" width="18" height="10" />
        <rect x="152" y="98" width="12" height="12" />
        <rect x="72" y="124" width="12" height="12" />
        <rect x="94" y="124" width="14" height="10" />
        <rect x="120" y="124" width="14" height="14" />
        <rect x="146" y="124" width="18" height="10" />
        <rect x="72" y="146" width="22" height="12" />
        <rect x="104" y="148" width="12" height="16" />
        <rect x="128" y="148" width="14" height="14" />
        <rect x="150" y="146" width="14" height="18" />
      </g>
    </svg>
  )
}

export function CheckoutPaymentView() {
  const { orderCode = '' } = useParams<{ orderCode: string }>()
  const { message } = AntdApp.useApp()
  const [nowMs, setNowMs] = useState(() => Date.now())

  const orderQuery = useCheckoutOrder(orderCode)
  const simulatePaidMutation = useSimulatePaymentSuccess(orderCode)
  const expireLinkMutation = useExpirePaymentLink(orderCode)
  const recreateLinkMutation = useRecreatePaymentLink(orderCode)

  const record = orderQuery.data

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const countdown = record
    ? formatRemainingMmSs(record.payment.expires_at, nowMs)
    : { text: '15:00', isExpired: false }

  const isPaid = record?.payment.status === 'PAID'
  const isExpired =
    record?.payment.status === 'EXPIRED' || (!isPaid && countdown.isExpired)

  const handleSimulatePaid = async () => {
    try {
      await simulatePaidMutation.mutateAsync()
      message.success('Đã xác nhận thanh toán thành công và khởi tạo 5 lần giao!')
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Lỗi xác nhận thanh toán')
    }
  }

  const handleRecreateLink = async () => {
    try {
      await recreateLinkMutation.mutateAsync()
      message.success('Đã tạo liên kết thanh toán VietQR mới (hiệu lực 15 phút)')
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể tạo lại link')
    }
  }

  const handleExpireLink = async () => {
    try {
      await expireLinkMutation.mutateAsync()
      message.info('Đã giả lập hết hạn liên kết thanh toán 15 phút')
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể giả lập hết hạn link')
    }
  }

  return (
    <QueryStateBoundary
      isLoading={orderQuery.isLoading}
      isError={orderQuery.isError}
      error={orderQuery.error}
      onRetry={() => void orderQuery.refetch()}
      isEmpty={!record}
      emptyTitle="Không tìm thấy giao dịch thanh toán"
      emptyDescription="Đơn hàng không tồn tại hoặc chưa được khởi tạo từ giỏ món."
      emptyAction={
        <Link to="/cart">
          <Button type="primary">Quay về giỏ món</Button>
        </Link>
      }
      loadingSkeleton={
        <div className="ec-cart-section-card">
          <Skeleton active paragraph={{ rows: 6 }} />
        </div>
      }
    >
      {record && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <OrderStepProgress currentStep={isPaid ? 4 : 3} />

          {isPaid ? (
            <section
              className="ec-cart-section-card"
              style={{
                maxWidth: 560,
                margin: '0 auto',
                width: '100%',
                textAlign: 'center',
                padding: '36px 28px',
                gap: 16,
              }}
            >
              <div>
                <StatusChip label="THANH TOÁN THÀNH CÔNG" tone="success" />
              </div>

              <h1 className="ec-page-title">Đơn hàng {record.order.order_code} đã xác nhận</h1>

              <p className="ec-meta-text" style={{ margin: 0, fontSize: 14, lineHeight: '22px' }}>
                Cảm ơn bạn đã đặt <strong>{record.package_name}</strong>. Giao dịch{' '}
                <strong className="tabular-nums">{record.payment.transaction_ref}</strong> đã được
                xác nhận tự động với số tiền{' '}
                <strong className="tabular-nums" style={{ color: 'var(--ec-primary)' }}>
                  {formatVnd(record.payment.amount)}
                </strong>
                .
              </p>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  gap: 12,
                  flexWrap: 'wrap',
                  marginTop: 8,
                }}
              >
                <Link to={`/orders/${encodeURIComponent(record.order.order_code)}`}>
                  <Button type="primary" size="large">
                    Xem chi tiết đơn hàng
                  </Button>
                </Link>
                <Link to="/">
                  <Button type="default" size="large">
                    Về trang chủ
                  </Button>
                </Link>
              </div>
            </section>
          ) : (
            <div
              style={{
                maxWidth: 580,
                margin: '0 auto',
                width: '100%',
                display: 'flex',
                flexDirection: 'column',
                gap: 20,
              }}
            >
              {/* Centered QR & Transfer Info Card */}
              <section className="ec-cart-section-card" style={{ alignItems: 'center', padding: 24 }}>
                <div
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    flexWrap: 'wrap',
                  }}
                >
                  <span style={{ fontSize: 16, fontWeight: 700 }}>
                    Quét mã VietQR để thanh toán
                  </span>
                  <StatusChip
                    label={isExpired ? 'Đã hết hạn' : `Còn ${countdown.text}`}
                    tone={isExpired ? 'danger' : 'orange'}
                  />
                </div>

                <div className="ec-qr-frame" style={{ opacity: isExpired ? 0.35 : 1 }}>
                  <VietQrGraphic code={record.order.order_code} />
                </div>

                <div
                  className="tabular-nums"
                  style={{ fontSize: 28, fontWeight: 800, color: 'var(--ec-primary)' }}
                >
                  {formatVnd(record.payment.amount)}
                </div>

                <div
                  style={{
                    width: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    paddingTop: 14,
                    borderTop: '1px solid var(--ec-storefront-border)',
                  }}
                >
                  <div className="ec-summary-row">
                    <span className="ec-meta-text">Ngân hàng</span>
                    <strong>Vietcombank (CN TP.HCM)</strong>
                  </div>
                  <div className="ec-summary-row">
                    <span className="ec-meta-text">Số tài khoản</span>
                    <strong className="tabular-nums">1038 6868 9999</strong>
                  </div>
                  <div className="ec-summary-row">
                    <span className="ec-meta-text">Chủ tài khoản</span>
                    <strong>CONG TY TNHH EATCLEAN TP.HCM</strong>
                  </div>
                  <div className="ec-summary-row">
                    <span className="ec-meta-text">Nội dung chuyển khoản</span>
                    <strong className="tabular-nums" style={{ color: 'var(--ec-primary)' }}>
                      {record.order.order_code}
                    </strong>
                  </div>
                </div>

                {isExpired ? (
                  <div
                    style={{
                      width: '100%',
                      padding: 14,
                      borderRadius: 12,
                      backgroundColor: 'var(--ec-danger-soft)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ec-danger)' }}>
                      Mã thanh toán đã hết hạn sau 15 phút
                    </div>
                    <Button
                      type="primary"
                      size="large"
                      block
                      loading={recreateLinkMutation.isPending}
                      onClick={() => void handleRecreateLink()}
                    >
                      Tạo lại mã thanh toán mới
                    </Button>
                  </div>
                ) : isMockEnabled() ? (
                  <div
                    style={{
                      width: '100%',
                      paddingTop: 12,
                      borderTop: '1px dashed var(--ec-storefront-border)',
                      display: 'flex',
                      justifyContent: 'center',
                      gap: 10,
                      flexWrap: 'wrap',
                    }}
                  >
                    <Button
                      type="primary"
                      loading={simulatePaidMutation.isPending}
                      onClick={() => void handleSimulatePaid()}
                    >
                      Xác nhận đã chuyển khoản (Test)
                    </Button>
                    <Button
                      type="default"
                      loading={expireLinkMutation.isPending}
                      onClick={() => void handleExpireLink()}
                    >
                      Thử hết hạn 15p
                    </Button>
                  </div>
                ) : null}
              </section>

              {/* Compact Order Summary Below */}
              <section className="ec-cart-section-card" style={{ padding: 20 }}>
                <h2 className="ec-section-title">Tóm tắt đơn hàng</h2>
                <div className="ec-summary-row">
                  <span>{record.package_name}</span>
                  <strong className="tabular-nums">{formatVnd(record.order.package_price)}</strong>
                </div>
                <div className="ec-summary-row">
                  <span>Phí giao hàng (5 lần)</span>
                  <strong className="tabular-nums">
                    {formatVnd(record.order_deliveries.reduce((s, d) => s + d.delivery_fee, 0))}
                  </strong>
                </div>
                <div className="ec-summary-row">
                  <span className="ec-meta-text">Người nhận</span>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>
                    {record.order.ship_to_name} ·{' '}
                    <span className="tabular-nums">{record.order.ship_to_phone}</span>
                  </span>
                </div>
                <div className="ec-meta-text" style={{ textAlign: 'right' }}>
                  {record.order.ship_to_address}
                </div>
                <div
                  className="ec-summary-row"
                  style={{
                    paddingTop: 12,
                    marginTop: 4,
                    borderTop: '1px solid var(--ec-storefront-border)',
                  }}
                >
                  <strong>Tổng thanh toán</strong>
                  <strong
                    className="tabular-nums"
                    style={{ fontSize: 19, color: 'var(--ec-primary)' }}
                  >
                    {formatVnd(record.payment.amount)}
                  </strong>
                </div>
              </section>
            </div>
          )}
        </div>
      )}
    </QueryStateBoundary>
  )
}
