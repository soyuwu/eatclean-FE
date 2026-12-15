import { useEffect, useMemo, useState } from 'react'
import { App as AntdApp, Button, Empty, Radio } from 'antd'
import { Link, useNavigate } from 'react-router'
import { isDeliveryDatePlanLocked } from '../../../shared/admin/mockSync'
import { StatusChip } from '../../../shared/ui'
import { formatDateVn, formatKcalRange, formatVnd } from '../../../shared/utils/format'
import {
  buildFiveDaySchedule,
  isDeliveryDateDisabled,
  parseIsoDate,
  persistPlanSelection,
} from '../../meal-catalog'
import { buildEffectiveMockCatalog } from '../../meal-catalog/api'
import { findNextUnlockedStartDate } from '../api'
import { useShoppingCart } from '../cartStore'
import type { ShoppingCartItem } from '../cartStore'
import './cart-checkout.css'

function resolveEffectiveCartStartDate(savedStartDate: string): string {
  const now = new Date()
  const menus = buildEffectiveMockCatalog().weekly_menus
  const parsed = parseIsoDate(savedStartDate)
  if (!Number.isNaN(parsed.getTime()) && !isDeliveryDateDisabled(parsed, now)) {
    const fiveDays = buildFiveDaySchedule(savedStartDate, menus)
    if (
      fiveDays.every(
        (day) => !isDeliveryDatePlanLocked(day.delivery_date) && (menus.length === 0 || day.is_menu_published),
      )
    ) {
      return savedStartDate
    }
  }
  return findNextUnlockedStartDate(now, menus)
}

export function ShoppingCartView() {
  const navigate = useNavigate()
  const { message } = AntdApp.useApp()
  const { items, removeItem } = useShoppingCart()

  const [selectedItemId, setSelectedItemId] = useState<string>(() => items[0]?.id ?? '')

  useEffect(() => {
    if (items.length > 0 && !items.some((i) => i.id === selectedItemId)) {
      setSelectedItemId(items[0].id)
    } else if (items.length === 0) {
      setSelectedItemId('')
    }
  }, [items, selectedItemId])

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedItemId) ?? items[0] ?? null,
    [items, selectedItemId],
  )

  const handleProceedCustomize = (item: ShoppingCartItem) => {
    const effectiveStartDate = resolveEffectiveCartStartDate(item.start_delivery_date)
    persistPlanSelection({
      package_id: item.package_id,
      package_code: item.package_code,
      delivery_zone_id: item.delivery_zone_id,
      start_delivery_date: effectiveStartDate,
      saved_at: new Date().toISOString(),
    })
    navigate(
      `/cart/customize?item=${encodeURIComponent(item.id)}&package=${encodeURIComponent(item.package_code)}`,
    )
  }

  const handleRemove = (item: ShoppingCartItem) => {
    removeItem(item.id)
    message.info(`Đã xóa ${item.package_name} khỏi giỏ hàng.`)
  }

  if (items.length === 0) {
    return (
      <div
        className="ec-cart-section-card"
        style={{
          maxWidth: 640,
          margin: '24px auto',
          padding: '48px 24px',
          textAlign: 'center',
          alignItems: 'center',
        }}
      >
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--ec-text-primary)' }}>
                Giỏ hàng của bạn đang trống
              </span>
              <span className="ec-meta-text">
                Chọn một gói ăn 5 ngày để thêm vào giỏ hoặc mua ngay.
              </span>
            </div>
          }
        >
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link to="/order">
              <Button type="primary" size="large">
                Chọn gói ăn 5 ngày
              </Button>
            </Link>
            <Link to="/menu">
              <Button size="large">Xem thực đơn tuần</Button>
            </Link>
          </div>
        </Empty>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h1 className="ec-page-title">Giỏ hàng của bạn ({items.length})</h1>
          <p className="ec-meta-text" style={{ margin: '4px 0 0', fontSize: 13.5 }}>
            Mỗi đơn hàng áp dụng cho 1 gói ăn 5 ngày. Chọn gói bạn muốn cấu hình món, thêm nước ép và
            thanh toán VietQR.
          </p>
        </div>

        <Link to="/order">
          <Button type="default">+ Thêm gói khác</Button>
        </Link>
      </div>

      <div className="ec-cart-layout">
        {/* Left: Package List with Radio Selection (single primary CTA lives in summary) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {items.map((item) => {
            const isSelected = selectedItem?.id === item.id
            return (
              <article
                key={item.id}
                className="ec-cart-section-card"
                onClick={() => setSelectedItemId(item.id)}
                style={{
                  padding: 16,
                  display: 'flex',
                  flexDirection: 'row',
                  gap: 14,
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  cursor: 'pointer',
                  borderColor: isSelected ? 'var(--ec-primary)' : undefined,
                  backgroundColor: isSelected ? '#F4FBF6' : undefined,
                }}
              >
                <Radio
                  checked={isSelected}
                  onChange={() => setSelectedItemId(item.id)}
                  aria-label={`Chọn ${item.package_name}`}
                />

                <div
                  style={{
                    width: 108,
                    height: 80,
                    borderRadius: 10,
                    overflow: 'hidden',
                    flexShrink: 0,
                    backgroundColor: '#eef3ef',
                  }}
                >
                  <img
                    src={item.image_url}
                    alt={item.package_name}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                </div>

                <div style={{ flex: 1, minWidth: 190, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{item.package_name}</h2>
                    <StatusChip label={item.package_code} tone="brand" />
                  </div>

                  <div className="ec-meta-text tabular-nums">
                    {item.total_meals} suất / 5 ngày · {formatKcalRange(item.kcal_min, item.kcal_max)}
                  </div>

                  <div className="ec-meta-text tabular-nums">
                    Dự kiến bắt đầu giao:{' '}
                    <strong>{formatDateVn(resolveEffectiveCartStartDate(item.start_delivery_date))}</strong>
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-end',
                    gap: 10,
                    marginLeft: 'auto',
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div
                    className="tabular-nums"
                    style={{ fontSize: 18, fontWeight: 800, color: 'var(--ec-primary)' }}
                  >
                    {formatVnd(item.price)}
                  </div>

                  <div style={{ display: 'flex', gap: 8 }}>
                    <Button type="text" danger onClick={() => handleRemove(item)}>
                      Xóa
                    </Button>
                    <Button type="default" onClick={() => handleProceedCustomize(item)}>
                      Chỉnh sửa món
                    </Button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>

        {/* Right: Single Selected Package Checkout Summary */}
        <aside>
          {selectedItem && (
            <div className="ec-cart-section-card" style={{ gap: 14 }}>
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Thanh toán gói đã chọn</h2>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, gap: 8 }}>
                <span className="ec-meta-text">Gói đang chọn</span>
                <strong style={{ textAlign: 'right' }}>{selectedItem.package_name}</strong>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5 }}>
                <span className="ec-meta-text">Khẩu phần</span>
                <span className="tabular-nums">{selectedItem.total_meals} suất / 5 ngày</span>
              </div>

              {items.length > 1 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span className="ec-meta-text">Tổng gói lưu trong giỏ</span>
                  <span className="tabular-nums">{items.length} gói (thanh toán từng gói 5 ngày)</span>
                </div>
              )}

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  paddingTop: 12,
                  borderTop: '1px solid var(--ec-storefront-border)',
                }}
              >
                <span style={{ fontWeight: 700 }}>Tạm tính gói ăn</span>
                <span
                  className="tabular-nums"
                  style={{ fontSize: 20, fontWeight: 800, color: 'var(--ec-primary)' }}
                >
                  {formatVnd(selectedItem.price)}
                </span>
              </div>

              <p className="ec-meta-text" style={{ margin: 0 }}>
                Phí giao hàng TP.HCM (× 5 ngày) và sản phẩm mua kèm sẽ được tính ở bước tiếp theo.
              </p>

              <Button
                type="primary"
                size="large"
                block
                onClick={() => handleProceedCustomize(selectedItem)}
              >
                Tiếp tục chỉnh sửa &amp; Thanh toán
              </Button>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
