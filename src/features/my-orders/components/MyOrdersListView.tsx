import { useMemo, useState } from 'react'
import { Button, Progress, Skeleton } from 'antd'
import { Link, useNavigate } from 'react-router'
import { QueryStateBoundary, StatusChip } from '../../../shared/ui'
import { formatDateVn, formatShortCode, formatVnd } from '../../../shared/utils/format'
import { useAuthSession } from '../../auth-account'
import { findNextUnlockedStartDate } from '../../cart-checkout/api'
import {
  persistPlanSelection,
  useMealCatalog,
  useMidnightCountdown,
} from '../../meal-catalog'
import { isSameDayBeforeMidnight, useMyOrders } from '../hooks'
import type { CustomerOrderDetail, OrderFilterTab } from '../types'
import './my-orders.css'

const FILTER_TABS: { key: OrderFilterTab; label: string }[] = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'ACTIVE', label: 'Đang thực hiện' },
  { key: 'COMPLETED', label: 'Hoàn tất' },
  { key: 'CANCELLED', label: 'Đã hủy' },
]

export function MyOrdersListView() {
  const [filterTab, setFilterTab] = useState<OrderFilterTab>('ALL')
  const navigate = useNavigate()
  const { now } = useMidnightCountdown()
  const sessionQuery = useAuthSession()
  const session = sessionQuery.data ?? null
  const ordersQuery = useMyOrders(Boolean(session))
  const catalogQuery = useMealCatalog()
  const orders = ordersQuery.data ?? []

  const packageImageByCode = useMemo(() => {
    const map = new Map<string, string>()
    for (const pkg of catalogQuery.data?.packages ?? []) {
      map.set(pkg.code, pkg.image_url)
    }
    return map
  }, [catalogQuery.data?.packages])

  const filteredOrders = useMemo(() => {
    return orders.filter((item) => {
      const status = item.order.status
      if (filterTab === 'ALL') return true
      if (filterTab === 'ACTIVE') {
        return status === 'PLACED' || status === 'CONFIRMED' || status === 'IN_FULFILLMENT'
      }
      if (filterTab === 'COMPLETED') return status === 'COMPLETED'
      return status === 'CANCELLED'
    })
  }, [orders, filterTab])

  const handleReorder = (item: CustomerOrderDetail) => {
    persistPlanSelection({
      package_id: item.order.package_id,
      package_code: item.package_code,
      delivery_zone_id: item.order.delivery_zone_id,
      start_delivery_date: findNextUnlockedStartDate(new Date()),
      saved_at: new Date().toISOString(),
    })
    navigate(`/cart/customize?package=${encodeURIComponent(item.package_code)}`)
  }

  if (sessionQuery.isLoading) {
    return (
      <div className="ec-order-card" style={{ padding: 24 }}>
        <Skeleton active paragraph={{ rows: 4 }} />
      </div>
    )
  }

  if (!session) {
    return (
      <section
        className="ec-order-card"
        style={{
          maxWidth: 640,
          margin: '24px auto',
          padding: '40px 24px',
          textAlign: 'center',
          alignItems: 'center',
        }}
      >
        <h1 className="ec-page-title" style={{ fontSize: 22 }}>
          Đăng nhập để xem đơn hàng của bạn
        </h1>
        <p className="ec-meta-text" style={{ margin: 0, maxWidth: 440 }}>
          Lịch giao 5 ngày, tiến độ vận chuyển và thông tin thanh toán được bảo mật theo từng tài
          khoản khách hàng.
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to="/login" state={{ from: '/orders' }}>
            <Button type="primary" size="large">
              Đăng nhập ngay
            </Button>
          </Link>
          <Link to="/register" state={{ from: '/orders' }}>
            <Button size="large">Đăng ký tài khoản</Button>
          </Link>
        </div>
      </section>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h1 className="ec-page-title">Đơn hàng của tôi</h1>
        </div>

        <div className="ec-filter-row" role="tablist" aria-label="Lọc đơn hàng">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={filterTab === tab.key}
              className={`ec-filter-chip${filterTab === tab.key ? ' is-active' : ''}`}
              onClick={() => setFilterTab(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <QueryStateBoundary
        isLoading={ordersQuery.isLoading}
        isError={ordersQuery.isError}
        error={ordersQuery.error}
        onRetry={() => void ordersQuery.refetch()}
        isEmpty={filteredOrders.length === 0}
        emptyTitle="Chưa có đơn hàng nào"
        emptyDescription="Chọn một gói ăn 5 ngày chuẩn dinh dưỡng để bắt đầu."
        emptyAction={
          <Link to="/order">
            <Button type="primary" size="large">
              Chọn gói ăn ngay
            </Button>
          </Link>
        }
        loadingSkeleton={
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {[0, 1].map((idx) => (
              <div key={idx} className="ec-order-card">
                <Skeleton active paragraph={{ rows: 3 }} />
              </div>
            ))}
          </div>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {filteredOrders.map((item) => {
            const doneCount = item.deliveries.filter(
              (d) => d.status === 'DELIVERED' || d.status === 'FAILED',
            ).length
            const canEditDatesToday =
              isSameDayBeforeMidnight(item.order.placed_at, now) &&
              item.order.status === 'CONFIRMED' &&
              !item.order.rescheduled_at &&
              item.deliveries.every((d) => d.status === 'SCHEDULED')
            const pkgImage = packageImageByCode.get(item.package_code) ?? '/images/pkg-fit3.jpg'
            const firstDate = item.deliveries[0]?.delivery_date
            const lastDate = item.deliveries[item.deliveries.length - 1]?.delivery_date

            return (
              <article key={item.order.id} className="ec-order-card">
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span
                      className="tabular-nums"
                      style={{ fontSize: 15, fontWeight: 700 }}
                      title={item.order.order_code}
                    >
                      {formatShortCode(item.order.order_code)}
                    </span>
                    <StatusChip status={item.order.status} />
                    {canEditDatesToday && (
                      <StatusChip label="Đổi ngày trước 23:59" tone="brand" />
                    )}
                  </div>
                  <span className="ec-meta-text tabular-nums">
                    Đặt {formatDateVn(item.order.placed_at)}
                  </span>
                </div>

                {/* Visual Package Row (Photo + Concise Meta + Price) */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 14,
                    flexWrap: 'wrap',
                  }}
                >
                  <div
                    style={{
                      width: 96,
                      height: 72,
                      borderRadius: 10,
                      overflow: 'hidden',
                      flexShrink: 0,
                      backgroundColor: '#eef3ef',
                    }}
                  >
                    <img
                      src={pkgImage}
                      alt={item.package_name}
                      loading="lazy"
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                  </div>

                  <div style={{ flex: 1, minWidth: 180 }}>
                    <div style={{ fontSize: 15.5, fontWeight: 700 }}>{item.package_name}</div>
                    {firstDate && lastDate && (
                      <div className="ec-meta-text tabular-nums" style={{ marginTop: 2 }}>
                        Giao: {formatDateVn(firstDate).slice(0, 5)} →{' '}
                        {formatDateVn(lastDate).slice(0, 5)} ({doneCount}/5 lần)
                      </div>
                    )}
                    <Progress
                      percent={Math.round((doneCount / 5) * 100)}
                      showInfo={false}
                      strokeColor="#006B2C"
                      trailColor="#E2E6DF"
                      size="small"
                      style={{ marginTop: 6, maxWidth: 260 }}
                    />
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-end',
                      gap: 8,
                      marginLeft: 'auto',
                    }}
                  >
                    <div
                      className="tabular-nums"
                      style={{ fontSize: 18, fontWeight: 800, color: 'var(--ec-primary)' }}
                    >
                      {formatVnd(
                        item.order.status === 'PLACED'
                          ? item.payment.amount
                          : item.total_paid_amount || item.payment.amount,
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      {item.order.status === 'PLACED' ? (
                        <>
                          <Link to={`/checkout/${encodeURIComponent(item.order.order_code)}`}>
                            <Button type="primary" size="middle">
                              Tiếp tục thanh toán
                            </Button>
                          </Link>
                          <Link to={`/orders/${encodeURIComponent(item.order.order_code)}`}>
                            <Button type="default" size="middle">
                              Chi tiết
                            </Button>
                          </Link>
                        </>
                      ) : (
                        <>
                          <Button size="middle" onClick={() => handleReorder(item)}>
                            Đặt lại
                          </Button>
                          <Link to={`/orders/${encodeURIComponent(item.order.order_code)}`}>
                            <Button type="primary" size="middle">
                              Chi tiết
                            </Button>
                          </Link>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      </QueryStateBoundary>
    </div>
  )
}
