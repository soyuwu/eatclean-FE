import { Button, Empty, Progress, Skeleton, Table } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { Link } from 'react-router'
import { useAdminContext } from '../../../shared/admin/AdminContext'
import { QueryStateBoundary, StatusChip } from '../../../shared/ui'
import { formatDateVn, formatVnd } from '../../../shared/utils/format'
import { useAdminDashboard } from '../hooks'
import type { DishPortionSummary, MaterialShortageAlert } from '../types'
import './admin-dashboard.css'

export interface AdminDashboardViewProps {
  deliveryDate: string
  searchKeyword?: string
}

const MEAL_SLOT_LABEL: Record<DishPortionSummary['meal_slot'], string> = {
  BREAKFAST: 'Sáng',
  LUNCH: 'Trưa',
  DINNER: 'Tối',
}

function formatKpiPercent(value: number | null | undefined): string {
  if (value == null) return '—'
  const num = Number(value)
  if (!Number.isFinite(num)) return '—'
  return `${num.toFixed(2)}%`
}

export function AdminDashboardView({
  deliveryDate,
  searchKeyword = '',
}: AdminDashboardViewProps) {
  const { clearSearch } = useAdminContext()
  const dashboardQuery = useAdminDashboard(deliveryDate)
  const data = dashboardQuery.data
  const aovGrowthPct = data?.kpi_metrics?.aov_growth_pct?.rate_pct

  const dishColumns: ColumnsType<DishPortionSummary> = [
    {
      title: 'Món ăn',
      dataIndex: 'dish_name',
      key: 'dish_name',
      render: (name: string, record) => (
        <div>
          <div style={{ fontWeight: 600, color: 'var(--ec-text-primary)' }}>{name}</div>
          <div className="ec-meta-text">{MEAL_SLOT_LABEL[record.meal_slot]}</div>
        </div>
      ),
    },
    {
      title: 'Biến thể',
      dataIndex: 'portion_factor',
      key: 'portion_factor',
      align: 'right',
      width: 96,
      render: (val: number) => (
        <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
          {val.toFixed(2)}x
        </span>
      ),
    },
    {
      title: 'Số suất',
      dataIndex: 'planned_portions',
      key: 'planned_portions',
      align: 'right',
      width: 90,
      render: (val: number) => (
        <strong className="tabular-nums" style={{ color: 'var(--ec-primary)', whiteSpace: 'nowrap' }}>
          {val}
        </strong>
      ),
    },
    {
      title: 'Trạng thái mẻ',
      dataIndex: 'batch_status',
      key: 'batch_status',
      align: 'center',
      width: 140,
      render: (status: DishPortionSummary['batch_status']) => <StatusChip status={status} />,
    },
  ]

  const shortageColumns: ColumnsType<MaterialShortageAlert> = [
    {
      title: 'Nguyên liệu thiếu',
      dataIndex: 'ingredient_name',
      key: 'ingredient_name',
      render: (name: string) => <span style={{ fontWeight: 600 }}>{name}</span>,
    },
    {
      title: 'Nhu cầu / Tồn',
      key: 'qty',
      align: 'right',
      render: (_, r) => (
        <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
          {r.required_qty} / {r.available_qty} {r.unit}
        </span>
      ),
    },
    {
      title: 'Thiếu hụt',
      dataIndex: 'shortage_qty',
      key: 'shortage_qty',
      align: 'right',
      render: (val: number, r) => (
        <strong className="tabular-nums" style={{ color: 'var(--ec-danger)', whiteSpace: 'nowrap' }}>
          −{val} {r.unit} (~{r.affected_portions} suất)
        </strong>
      ),
    },
  ]

  const normalizedSearch = searchKeyword.trim().toLowerCase()
  const filteredDishes =
    data?.dish_portions.filter((d) =>
      normalizedSearch ? d.dish_name.toLowerCase().includes(normalizedSearch) : true,
    ) ?? []

  const maxVolume = Math.max(
    1,
    ...(data?.daily_volumes.map((v) => v.total_deliveries) ?? [1]),
  )

  return (
    <QueryStateBoundary
      isLoading={dashboardQuery.isLoading}
      isError={dashboardQuery.isError}
      error={dashboardQuery.error}
      onRetry={() => void dashboardQuery.refetch()}
      isEmpty={!data}
      emptyTitle="Chưa có số liệu cho ngày giao này"
      emptyDescription="Chọn một ngày giao làm việc khác trên thanh Topbar để xem báo cáo vận hành."
      loadingSkeleton={
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="ec-kpi-grid">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="ec-kpi-card">
                <Skeleton active paragraph={{ rows: 2 }} title={false} />
              </div>
            ))}
          </div>
          <div className="ec-card" style={{ padding: 20 }}>
            <Skeleton active paragraph={{ rows: 5 }} />
          </div>
        </div>
      }
    >
      {data && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Reference Summary Strip: Orders, Revenue & Support SLA 48h */}
          <div
            className="ec-card"
            style={{
              padding: '14px 20px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 14, fontWeight: 700 }}>
                Ngày giao X: <span className="tabular-nums">{formatDateVn(data.kpi.delivery_date)}</span>
              </span>
              <StatusChip status={data.kpi.plan_status} />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 24, flexWrap: 'wrap' }}>
              <div>
                <span className="ec-meta-text">Tổng lần giao: </span>
                <strong className="tabular-nums">{data.kpi.total_orders}</strong>
              </div>
              <div>
                <span className="ec-meta-text">Doanh thu tham khảo: </span>
                <strong className="tabular-nums" style={{ color: 'var(--ec-primary)' }}>
                  {formatVnd(data.kpi.total_revenue_vnd)}
                </strong>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="ec-meta-text">SLA hỗ trợ ≤ 48h:</span>
                <strong className="tabular-nums">
                  {formatKpiPercent(data.kpi.support_sla_48h_pct)}
                </strong>
                {data.kpi.support_sla_48h_pct == null ? (
                  <StatusChip label="Chưa có dữ liệu" tone="neutral" />
                ) : (
                  <StatusChip
                    label={data.kpi.support_sla_48h_pct >= 90 ? 'Đạt' : 'Cảnh báo'}
                    tone={data.kpi.support_sla_48h_pct >= 90 ? 'success' : 'danger'}
                  />
                )}
              </div>
            </div>
          </div>

          {/* 6 Primary KPI Cards with Threshold Alerts */}
          <section className="ec-kpi-grid" aria-label="6 chỉ số KPI vận hành">
            <article className="ec-kpi-card">
              <div className="ec-meta-text">Giá trị đơn TB (AOV)</div>
              <div className="ec-kpi-value tabular-nums">
                {data.kpi.aov_vnd != null ? formatVnd(data.kpi.aov_vnd) : '—'}
              </div>
              <div className="ec-kpi-footer">
                <span className="ec-meta-text">Mục tiêu tăng trưởng ≥ 15%</span>
                {aovGrowthPct != null ? (
                  <StatusChip
                    label={
                      aovGrowthPct >= 15
                        ? `Đạt · ${formatKpiPercent(aovGrowthPct)}`
                        : formatKpiPercent(aovGrowthPct)
                    }
                    tone={aovGrowthPct >= 15 ? 'success' : 'warning'}
                  />
                ) : (
                  <StatusChip
                    label={data.kpi.aov_vnd != null ? 'Chưa đủ kỳ gốc' : 'Chưa có dữ liệu'}
                    tone="neutral"
                  />
                )}
              </div>
            </article>

            <article
              className={`ec-kpi-card${data.kpi.food_cost_pct != null && data.kpi.food_cost_pct > 35 ? ' is-alert' : ''}`}
            >
              <div className="ec-meta-text">Food Cost %</div>
              <div className="ec-kpi-value tabular-nums">
                {formatKpiPercent(data.kpi.food_cost_pct)}
              </div>
              <div className="ec-kpi-footer">
                <span className="ec-meta-text">Ngưỡng ≤ 35%</span>
                {data.kpi.food_cost_pct == null ? (
                  <StatusChip label="Chưa có dữ liệu" tone="neutral" />
                ) : (
                  <StatusChip
                    label={data.kpi.food_cost_pct <= 35 ? 'Đạt' : 'Vượt ngưỡng'}
                    tone={data.kpi.food_cost_pct <= 35 ? 'success' : 'danger'}
                  />
                )}
              </div>
            </article>

            <article
              className={`ec-kpi-card${data.kpi.material_waste_pct != null && data.kpi.material_waste_pct > 3 ? ' is-alert' : ''}`}
            >
              <div className="ec-meta-text">Hao hụt nguyên liệu</div>
              <div className="ec-kpi-value tabular-nums">
                {formatKpiPercent(data.kpi.material_waste_pct)}
              </div>
              <div className="ec-kpi-footer">
                <span className="ec-meta-text">Ngưỡng ≤ 3%</span>
                {data.kpi.material_waste_pct == null ? (
                  <StatusChip label="Chưa có dữ liệu" tone="neutral" />
                ) : (
                  <StatusChip
                    label={data.kpi.material_waste_pct <= 3 ? 'Đạt' : 'Vượt ngưỡng'}
                    tone={data.kpi.material_waste_pct <= 3 ? 'success' : 'danger'}
                  />
                )}
              </div>
            </article>

            <article
              className={`ec-kpi-card${data.kpi.packing_error_pct != null && data.kpi.packing_error_pct >= 1 ? ' is-alert' : ''}`}
            >
              <div className="ec-meta-text">Đóng gói sai / thiếu</div>
              <div className="ec-kpi-value tabular-nums">
                {formatKpiPercent(data.kpi.packing_error_pct)}
              </div>
              <div className="ec-kpi-footer">
                <span className="ec-meta-text">Ngưỡng &lt; 1%</span>
                {data.kpi.packing_error_pct == null ? (
                  <StatusChip label="Chưa có dữ liệu" tone="neutral" />
                ) : (
                  <StatusChip
                    label={data.kpi.packing_error_pct < 1 ? 'Đạt' : 'Vượt ngưỡng'}
                    tone={data.kpi.packing_error_pct < 1 ? 'success' : 'danger'}
                  />
                )}
              </div>
            </article>

            <article
              className={`ec-kpi-card${data.kpi.on_time_delivery_pct != null && data.kpi.on_time_delivery_pct < 95 ? ' is-alert' : ''}`}
            >
              <div className="ec-meta-text">Giao đúng giờ (6–8h)</div>
              <div className="ec-kpi-value tabular-nums">
                {formatKpiPercent(data.kpi.on_time_delivery_pct)}
              </div>
              <div className="ec-kpi-footer">
                <span className="ec-meta-text">Ngưỡng ≥ 95%</span>
                {data.kpi.on_time_delivery_pct == null ? (
                  <StatusChip label="Chưa có dữ liệu" tone="neutral" />
                ) : (
                  <StatusChip
                    label={data.kpi.on_time_delivery_pct >= 95 ? 'Đạt' : 'Dưới ngưỡng'}
                    tone={data.kpi.on_time_delivery_pct >= 95 ? 'success' : 'danger'}
                  />
                )}
              </div>
            </article>

            <article
              className={`ec-kpi-card${data.kpi.reorder_rate_pct != null && data.kpi.reorder_rate_pct < 40 ? ' is-alert' : ''}`}
            >
              <div className="ec-meta-text">Khách đặt lại (3 tháng)</div>
              <div className="ec-kpi-value tabular-nums">
                {formatKpiPercent(data.kpi.reorder_rate_pct)}
              </div>
              <div className="ec-kpi-footer">
                <span className="ec-meta-text">Ngưỡng ≥ 40%</span>
                {data.kpi.reorder_rate_pct == null ? (
                  <StatusChip label="Chưa có dữ liệu" tone="neutral" />
                ) : (
                  <StatusChip
                    label={data.kpi.reorder_rate_pct >= 40 ? 'Đạt' : 'Dưới ngưỡng'}
                    tone={data.kpi.reorder_rate_pct >= 40 ? 'success' : 'warning'}
                  />
                )}
              </div>
            </article>
          </section>

          {/* Row 2: Daily Volume Chart & Delivery Pipeline Progress */}
          <div className="ec-dashboard-row-2">
            <section className="ec-card" style={{ padding: 20 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 8,
                }}
              >
                <h2 className="ec-section-title">Sản lượng lần giao 5 ngày làm việc</h2>
                <span className="ec-meta-text">Đơn vị: lần giao</span>
              </div>

              <div className="ec-bar-chart">
                {data.daily_volumes.map((item) => {
                  const pct = Math.max(18, Math.round((item.total_deliveries / maxVolume) * 100))
                  const isActive = item.delivery_date === deliveryDate
                  return (
                    <div key={item.delivery_date} className="ec-bar-col">
                      <span
                        className="tabular-nums"
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          color: isActive ? 'var(--ec-primary)' : 'var(--ec-text-secondary)',
                        }}
                      >
                        {item.total_deliveries}
                      </span>
                      <div
                        className={`ec-bar-track${isActive ? ' is-active' : ''}`}
                        style={{ height: `${pct}%` }}
                      />
                      <span className="ec-meta-text tabular-nums" style={{ fontSize: 11 }}>
                        {item.label}
                      </span>
                    </div>
                  )
                })}
              </div>
            </section>

            <section className="ec-card" style={{ padding: 20 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 14,
                }}
              >
                <h2 className="ec-section-title">
                  Tiến độ thực hiện ngày X ({formatDateVn(deliveryDate)})
                </h2>
                <span className="ec-meta-text tabular-nums">
                  {data.kpi.total_orders} lần giao
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {data.pipeline_stages.map((stage) => {
                  const percent =
                    stage.total > 0 ? Math.round((stage.count / stage.total) * 100) : 0
                  const strokeColor =
                    stage.status === 'FAILED'
                      ? '#C62828'
                      : stage.status === 'OUT_FOR_DELIVERY'
                        ? '#0F5F7A'
                        : '#006B2C'
                  return (
                    <div key={stage.status}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: 12,
                          marginBottom: 2,
                        }}
                      >
                        <span style={{ color: 'var(--ec-text-variant)', fontWeight: 500 }}>
                          {stage.label}
                        </span>
                        <strong className="tabular-nums">
                          {stage.count} / {stage.total}
                        </strong>
                      </div>
                      <Progress
                        percent={percent}
                        showInfo={false}
                        strokeColor={strokeColor}
                        trailColor="#ECEEF0"
                        size="small"
                      />
                    </div>
                  )
                })}
              </div>
            </section>
          </div>

          {/* Row 3: Dish Portions Table & Material Shortages */}
          <div className="ec-dashboard-row-2">
            <section className="ec-card" style={{ padding: 20 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 14,
                }}
              >
                <h2 className="ec-section-title">Số suất theo món &amp; biến thể</h2>
                <Link to="/admin/planning" className="ec-meta-text" style={{ fontWeight: 600 }}>
                  Xem kế hoạch BOM →
                </Link>
              </div>

              <Table<DishPortionSummary>
                rowKey={(r) => `${r.dish_id}-${r.portion_factor}`}
                columns={dishColumns}
                dataSource={filteredDishes}
                pagination={false}
                size="small"
                locale={{
                  emptyText: (
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description={
                        Boolean(searchKeyword.trim())
                          ? 'Không tìm thấy món ăn phù hợp từ khóa'
                          : 'Chưa có món ăn nào trong ngày giao này'
                      }
                    >
                      {Boolean(searchKeyword.trim()) && (
                        <Button size="small" onClick={clearSearch}>
                          Xóa bộ lọc
                        </Button>
                      )}
                    </Empty>
                  ),
                }}
              />
            </section>

            <section className="ec-card" style={{ padding: 20 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 14,
                }}
              >
                <h2 className="ec-section-title">Cảnh báo nguyên liệu thiếu</h2>
                <StatusChip
                  label={
                    data.material_shortages.length > 0
                      ? `${data.material_shortages.length} mặt hàng thiếu`
                      : 'Đủ nguyên liệu'
                  }
                  tone={data.material_shortages.length > 0 ? 'danger' : 'success'}
                />
              </div>

              {data.material_shortages.length > 0 ? (
                <Table<MaterialShortageAlert>
                  rowKey="ingredient_id"
                  columns={shortageColumns}
                  dataSource={data.material_shortages}
                  pagination={false}
                  size="small"
                />
              ) : (
                <div
                  style={{
                    padding: '28px 16px',
                    textAlign: 'center',
                    borderRadius: 12,
                    backgroundColor: 'var(--ec-primary-soft)',
                    color: 'var(--ec-primary)',
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  Tồn kho FEFO và đơn mua hàng đã đáp ứng 100% định mức BOM cho ngày giao này.
                </div>
              )}
            </section>
          </div>

          {/* Row 4: Action Items Queue (links to A3-A8) */}
          <section className="ec-card" style={{ padding: 20 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 14,
              }}
            >
              <h2 className="ec-section-title">Việc cần xử lý ngay</h2>
              <span className="ec-meta-text tabular-nums">
                {data.action_items.length} đầu việc ưu tiên
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {data.action_items.map((item) => (
                <div key={item.id} className={`ec-action-row is-${item.severity}`}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--ec-text-primary)' }}>
                      {item.title}
                    </div>
                    <div className="ec-meta-text">{item.subtitle}</div>
                  </div>
                  <Link to={item.target_path}>
                    <Button type="default" size="small">
                      {item.action_label}
                    </Button>
                  </Link>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </QueryStateBoundary>
  )
}
