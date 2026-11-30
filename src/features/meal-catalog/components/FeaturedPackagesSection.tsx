import { Skeleton } from 'antd'
import { Link } from 'react-router'
import { QueryStateBoundary, ShoppingBagIcon } from '../../../shared/ui'
import { formatKcalRange, formatVnd } from '../../../shared/utils/format'
import { useMealCatalog } from '../hooks'

export function FeaturedPackagesSection() {
  const catalogQuery = useMealCatalog()
  const packages = catalogQuery.data?.packages ?? []

  return (
    <section className="ec-ff-packages-band" aria-label="Sản phẩm tiêu biểu">
      <div className="ec-container">
        <div style={{ textAlign: 'center' }}>
          <h2
            className="ec-section-display"
            style={{ color: '#ffffff', textTransform: 'uppercase' }}
          >
            Các gói ăn 5 ngày
          </h2>
          <div className="ec-section-accent-bar is-center is-light" />
        </div>

        <QueryStateBoundary
          isLoading={catalogQuery.isLoading}
          isError={catalogQuery.isError}
          error={catalogQuery.error}
          onRetry={() => void catalogQuery.refetch()}
          isEmpty={packages.length === 0}
          emptyTitle="Chưa có gói ăn đang mở bán"
          emptyDescription="Vui lòng quay lại sau."
          loadingSkeleton={
            <div className="ec-ff-pkg-grid">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="ec-ff-pkg-card" style={{ padding: 16 }}>
                  <Skeleton active paragraph={{ rows: 2 }} />
                </div>
              ))}
            </div>
          }
        >
          <div className="ec-ff-pkg-grid">
            {packages.map((pkg) => (
              <Link
                key={pkg.id}
                to={`/order?package=${encodeURIComponent(pkg.code)}`}
                className="ec-ff-pkg-card"
              >
                <div className="ec-ff-pkg-media">
                  <img src={pkg.image_url} alt={pkg.name} loading="lazy" />
                </div>

                <div className="ec-ff-pkg-body">
                  <h3
                    style={{
                      margin: 0,
                      fontSize: 15,
                      lineHeight: '21px',
                      fontWeight: 700,
                      color: 'var(--ec-text-primary)',
                    }}
                  >
                    {pkg.name}
                  </h3>

                  <div className="ec-meta-text tabular-nums">
                    {pkg.total_meals} suất · {formatKcalRange(pkg.kcal_min, pkg.kcal_max)}
                  </div>

                  <div className="ec-ff-pkg-footer">
                    <span
                      className="tabular-nums"
                      style={{ fontSize: 16, fontWeight: 800, color: 'var(--ec-primary)' }}
                    >
                      {formatVnd(pkg.price)}
                    </span>
                    <span className="ec-ff-basket-btn" aria-hidden="true">
                      <ShoppingBagIcon size={16} />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </QueryStateBoundary>
      </div>
    </section>
  )
}
