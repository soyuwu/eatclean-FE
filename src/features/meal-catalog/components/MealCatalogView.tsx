import { useEffect, useMemo, useState } from 'react'
import { App as AntdApp, Button, Empty, Modal, Skeleton } from 'antd'
import { useNavigate, useSearchParams } from 'react-router'
import { addPackageToCart } from '../../cart-checkout/cartStore'
import { findNextUnlockedStartDate } from '../../cart-checkout/api'
import { OrderStepProgress, QueryStateBoundary, StatusChip } from '../../../shared/ui'
import { formatKcalRange, formatVnd } from '../../../shared/utils/format'
import { persistPlanSelection, useMealCatalog } from '../hooks'
import type { MealSlot, PackageCategoryFilter, PackageDetail } from '../types'
import './meal-catalog.css'

const CATEGORY_FILTERS: { key: PackageCategoryFilter; label: string }[] = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'LOSE_WEIGHT', label: 'Giảm cân' },
  { key: 'MAINTAIN', label: 'Giữ dáng' },
  { key: 'GAIN_MUSCLE', label: 'Tăng cơ' },
  { key: 'VEGAN', label: 'Thuần chay' },
]

const MEAL_SLOT_LABEL: Record<MealSlot, string> = {
  BREAKFAST: 'Sáng',
  LUNCH: 'Trưa',
  DINNER: 'Tối',
}

const DEFAULT_ZONE_ID = '01937002-0000-7000-8000-000000000001'

export function MealCatalogView() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { message } = AntdApp.useApp()

  const catalogQuery = useMealCatalog()
  const catalog = catalogQuery.data

  const [categoryFilter, setCategoryFilter] = useState<PackageCategoryFilter>('ALL')
  const [activePackage, setActivePackage] = useState<PackageDetail | null>(null)

  const packages = catalog?.packages ?? []

  useEffect(() => {
    const pkgCodeParam = searchParams.get('package')
    if (pkgCodeParam && packages.length > 0) {
      const matched = packages.find(
        (p) => p.code.toLowerCase() === pkgCodeParam.trim().toLowerCase(),
      )
      if (matched) {
        setActivePackage(matched)
      }
    }
  }, [searchParams, packages])

  const filteredPackages = useMemo(() => {
    if (categoryFilter === 'ALL') return packages
    return packages.filter((p) => p.category === categoryFilter)
  }, [packages, categoryFilter])

  const handleAddToCart = (pkg: PackageDetail) => {
    addPackageToCart(pkg)
    setActivePackage(null)
    message.success(`Đã thêm ${pkg.name} vào giỏ hàng.`)
  }

  const handleBuyNow = (pkg: PackageDetail) => {
    const item = addPackageToCart(pkg)
    persistPlanSelection({
      package_id: pkg.id,
      package_code: pkg.code,
      delivery_zone_id: DEFAULT_ZONE_ID,
      start_delivery_date: findNextUnlockedStartDate(new Date()),
      saved_at: new Date().toISOString(),
    })
    setActivePackage(null)
    navigate(
      `/cart/customize?item=${encodeURIComponent(item.id)}&package=${encodeURIComponent(pkg.code)}`,
    )
  }

  return (
    <QueryStateBoundary
      isLoading={catalogQuery.isLoading}
      isError={catalogQuery.isError}
      error={catalogQuery.error}
      onRetry={() => void catalogQuery.refetch()}
      isEmpty={!catalog || packages.length === 0}
      emptyTitle="Chưa có gói ăn đang mở bán"
      emptyDescription="Danh mục gói ăn đang được cập nhật."
      loadingSkeleton={
        <div className="ec-order-pkg-grid">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="ec-meal-card" style={{ padding: 16 }}>
              <Skeleton active paragraph={{ rows: 2 }} />
            </div>
          ))}
        </div>
      }
    >
      <div>
        {/* Clean 4-Step Order Progress */}
        <OrderStepProgress currentStep={1} />

        {/* Clean Minimal Title + Filter Pills (Zero redundant zone/date boxes) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            marginBottom: 20,
          }}
        >
          <div>
            <h1 className="ec-page-title" style={{ textTransform: 'uppercase' }}>
              Chọn gói ăn
            </h1>
            <div className="ec-section-accent-bar" />
          </div>

          <div className="ec-filter-row" role="tablist" aria-label="Lọc gói ăn theo mục tiêu">
            {CATEGORY_FILTERS.map((filter) => (
              <button
                key={filter.key}
                type="button"
                role="tab"
                aria-selected={categoryFilter === filter.key}
                className={`ec-filter-chip${categoryFilter === filter.key ? ' is-active' : ''}`}
                onClick={() => setCategoryFilter(filter.key)}
              >
                {filter.key === 'ALL' ? `Tất cả (${packages.length})` : filter.label}
              </button>
            ))}
          </div>
        </div>

        {/* Clean 4-Col Visual Package Cards with BOTH "Thêm vào giỏ" & "Mua ngay" */}
        {filteredPackages.length === 0 ? (
          <div className="ec-catalog-box" style={{ padding: '32px 20px', textAlign: 'center' }}>
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={<span className="ec-meta-text">Chưa có gói ăn thuộc mục tiêu này.</span>}
            >
              <Button onClick={() => setCategoryFilter('ALL')}>
                Xem tất cả {packages.length} gói
              </Button>
            </Empty>
          </div>
        ) : (
          <div className="ec-order-pkg-grid">
            {filteredPackages.map((pkg) => (
              <article
                key={pkg.id}
                className="ec-meal-card"
                style={{ cursor: 'pointer' }}
                onClick={() => setActivePackage(pkg)}
              >
                <div className="ec-meal-card-media">
                  <img src={pkg.image_url} alt={pkg.name} loading="lazy" />
                  <div className="ec-meal-card-badge">
                    <StatusChip label={pkg.badge_label} tone={pkg.badge_tone} />
                  </div>
                </div>

                <div className="ec-meal-card-body">
                  <h2
                    style={{
                      margin: 0,
                      fontSize: 15,
                      lineHeight: '21px',
                      fontWeight: 700,
                      color: 'var(--ec-text-primary)',
                    }}
                  >
                    {pkg.name}
                  </h2>

                  <div className="ec-meta-text tabular-nums">
                    {pkg.total_meals} suất · {formatKcalRange(pkg.kcal_min, pkg.kcal_max)}
                  </div>

                  <div
                    className="tabular-nums"
                    style={{
                      fontSize: 17,
                      fontWeight: 800,
                      color: 'var(--ec-primary)',
                      marginTop: 4,
                    }}
                  >
                    {formatVnd(pkg.price)}
                    <span className="ec-meta-text" style={{ fontWeight: 500, marginLeft: 4 }}>
                      / 5 ngày
                    </span>
                  </div>

                  <div className="ec-pkg-card-actions" onClick={(e) => e.stopPropagation()}>
                    <Button type="default" size="middle" onClick={() => handleAddToCart(pkg)}>
                      Thêm vào giỏ
                    </Button>
                    <Button type="primary" size="middle" onClick={() => handleBuyNow(pkg)}>
                      Mua ngay
                    </Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* Package Detail Modal */}
        <Modal
          open={Boolean(activePackage)}
          onCancel={() => setActivePackage(null)}
          footer={null}
          width={560}
          destroyOnHidden
        >
          {activePackage && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div
                style={{
                  borderRadius: 12,
                  overflow: 'hidden',
                  aspectRatio: '16 / 9',
                  backgroundColor: '#eef3ef',
                }}
              >
                <img
                  src={activePackage.image_url}
                  alt={activePackage.name}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <h2 style={{ margin: '0 0 4px', fontSize: 20, fontWeight: 700 }}>
                    {activePackage.name}
                  </h2>
                  <p className="ec-meta-text" style={{ margin: 0, fontSize: 13 }}>
                    {activePackage.summary}
                  </p>
                </div>
                <StatusChip label={activePackage.badge_label} tone={activePackage.badge_tone} />
              </div>

              <div className="ec-macro-grid is-3col">
                <div className="ec-macro-cell">
                  <span className="ec-meta-text">Calo / ngày</span>
                  <strong className="tabular-nums" style={{ fontSize: 13 }}>
                    {formatKcalRange(activePackage.kcal_min, activePackage.kcal_max)}
                  </strong>
                </div>
                <div className="ec-macro-cell">
                  <span className="ec-meta-text">Bữa mỗi ngày</span>
                  <strong style={{ fontSize: 13 }}>
                    {activePackage.meal_slots.map((s) => MEAL_SLOT_LABEL[s.meal_slot]).join(' · ')}
                  </strong>
                </div>
                <div className="ec-macro-cell">
                  <span className="ec-meta-text">Tổng suất</span>
                  <strong className="tabular-nums" style={{ fontSize: 13 }}>
                    {activePackage.total_meals} suất / 5 ngày
                  </strong>
                </div>
              </div>

              <div
                style={{
                  paddingTop: 14,
                  borderTop: '1px solid var(--ec-storefront-border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <span
                    className="tabular-nums"
                    style={{ fontSize: 22, fontWeight: 800, color: 'var(--ec-primary)' }}
                  >
                    {formatVnd(activePackage.price)}
                  </span>
                  <span className="ec-meta-text" style={{ marginLeft: 6 }}>
                    / 5 ngày
                  </span>
                </div>

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <Button size="large" onClick={() => handleAddToCart(activePackage)}>
                    Thêm vào giỏ
                  </Button>
                  <Button type="primary" size="large" onClick={() => handleBuyNow(activePackage)}>
                    Mua ngay
                  </Button>
                </div>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </QueryStateBoundary>
  )
}
