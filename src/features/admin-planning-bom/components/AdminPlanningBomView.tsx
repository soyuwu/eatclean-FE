import { useMemo } from 'react'
import { App as AntdApp, Button, Empty, Skeleton, Table, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { Link } from 'react-router'
import { useAdminContext } from '../../../shared/admin/AdminContext'
import { QueryStateBoundary, StatusChip } from '../../../shared/ui'
import { formatDateTimeVn, formatDateVn, formatQty, formatShortCode, formatVnd } from '../../../shared/utils/format'
import { isWeekend, parseIsoDate, toIsoDate } from '../../meal-catalog/schedule'
import { usePlanningByDate, useRunManualCutoff } from '../hooks'
import type { DeliveryDayPlanMaterial, PlannedProductionBatch } from '../types'
import './admin-planning.css'

export interface AdminPlanningBomViewProps {
  deliveryDate: string
  searchKeyword?: string
}

const MEAL_SLOT_LABEL: Record<PlannedProductionBatch['meal_slot'], string> = {
  BREAKFAST: 'Sáng',
  LUNCH: 'Trưa',
  DINNER: 'Tối',
}

const MATERIAL_CATEGORY_LABEL: Record<DeliveryDayPlanMaterial['category'], string> = {
  FRESH: 'Tươi sống',
  DRY: 'Đồ khô',
  PACKAGING: 'Bao bì',
}

const PO_TYPE_LABEL: Record<'FRESH' | 'DRY_PACKAGING', string> = {
  FRESH: 'Tươi sống',
  DRY_PACKAGING: 'Đồ khô & Bao bì',
}

function getActiveMilestoneStep(
  status: 'OPEN' | 'LOCKED' | 'CLOSED',
  deliveryDateIso: string,
): number {
  if (status === 'OPEN') return 1
  if (status === 'CLOSED') return 4
  const todayIso = toIsoDate(new Date())
  const target = parseIsoDate(deliveryDateIso)
  const today = parseIsoDate(todayIso)
  const diffDays = Math.round((target.getTime() - today.getTime()) / 86400000)
  if (diffDays <= 0) return 4
  if (diffDays === 1) return 3
  return 2
}

function downloadBomCsv(deliveryDate: string, materials: DeliveryDayPlanMaterial[]): void {
  const header = [
    'Nguyen lieu',
    'Nhom',
    'Don vi',
    'Ty le thu hoi',
    'Nhu cau tinh (net_qty)',
    'Nhu cau tho (gross_qty)',
    'Ton kha dung',
    'Can mua (to_buy_qty)',
  ]
  const rows = materials.map((m) => [
    `"${m.ingredient_name}"`,
    m.category,
    m.unit,
    m.yield_rate,
    m.net_qty,
    m.gross_qty,
    m.available_stock_qty,
    m.to_buy_qty,
  ])
  const csvContent = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n')
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `EATCLEAN-BOM-${deliveryDate}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

export function AdminPlanningBomView({
  deliveryDate,
  searchKeyword = '',
}: AdminPlanningBomViewProps) {
  const { message, modal } = AntdApp.useApp()
  const { hasRole, clearSearch } = useAdminContext()
  const canRunCutoff = hasRole('ADMIN')

  const planningQuery = usePlanningByDate(deliveryDate)
  const cutoffMutation = useRunManualCutoff(deliveryDate)

  const data = planningQuery.data
  const isSelectedWeekend = isWeekend(parseIsoDate(deliveryDate))
  const hasMissingRecipes = (data?.missing_recipe_dishes.length ?? 0) > 0

  const q = searchKeyword.trim().toLowerCase()
  const filteredBatches = useMemo(
    () => (data?.batches ?? []).filter((b) => !q || b.dish_name.toLowerCase().includes(q)),
    [data?.batches, q],
  )
  const filteredMaterials = useMemo(
    () =>
      (data?.materials ?? []).filter((m) => !q || m.ingredient_name.toLowerCase().includes(q)),
    [data?.materials, q],
  )

  const handleManualCutoff = () => {
    if (!data) return
    modal.confirm({
      title: `Chạy chốt nhu cầu thủ công cho ngày giao ${formatDateVn(deliveryDate)}?`,
      content:
        'Hệ thống sẽ gom các lần giao đã lên lịch sang kế hoạch, tính bảng BOM (cộng tỷ lệ hao hụt theo cấu hình hệ thống), giữ chỗ tồn kho FEFO, tạo đơn mua hàng nháp và đặt vận đơn hàng loạt.',
      okText: 'Chạy chốt ngay',
      cancelText: 'Hủy',
      onOk: async () => {
        try {
          const result = await cutoffMutation.mutateAsync()
          const localizedMessage =
            result.message === 'Delivery plan locked'
              ? `Đã chốt kế hoạch ngày giao ${formatDateVn(deliveryDate)} thành công.`
              : result.message === 'Already locked'
                ? `Kế hoạch ngày giao ${formatDateVn(deliveryDate)} đã khóa sổ trước đó — hệ thống không tạo dữ liệu trùng lặp.`
                : result.message
          if (result.idempotent_skipped) {
            message.info(localizedMessage)
          } else {
            message.success(localizedMessage)
          }
        } catch (err) {
          const rawMsg = err instanceof Error ? err.message : ''
          const localizedErr = rawMsg.includes('No paid deliveries to plan')
            ? `Ngày giao ${formatDateVn(deliveryDate)} chưa có lần giao đã thanh toán nào để chốt kế hoạch.`
            : rawMsg || 'Chạy chốt thất bại'
          message.error(localizedErr)
        }
      },
    })
  }

  const batchColumns: ColumnsType<PlannedProductionBatch> = [
    {
      title: 'Món ăn',
      dataIndex: 'dish_name',
      key: 'dish_name',
      render: (name: string, r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{name}</div>
          <div className="ec-meta-text">{MEAL_SLOT_LABEL[r.meal_slot]}</div>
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
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      align: 'center',
      width: 140,
      render: (status: PlannedProductionBatch['status']) => <StatusChip status={status} />,
    },
  ]

  const materialColumns: ColumnsType<DeliveryDayPlanMaterial> = [
    {
      title: 'Nguyên liệu',
      dataIndex: 'ingredient_name',
      key: 'ingredient_name',
      render: (name: string, r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{name}</div>
          <div className="ec-meta-text">
            {MATERIAL_CATEGORY_LABEL[r.category]} · Thu hồi {(r.yield_rate * 100).toFixed(0)}%
          </div>
        </div>
      ),
    },
    {
      title: 'Nhu cầu tịnh',
      dataIndex: 'net_qty',
      key: 'net_qty',
      align: 'right',
      width: 100,
      render: (val: number, r) => (
        <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
          {formatQty(val)} {r.unit}
        </span>
      ),
    },
    {
      title: 'Nhu cầu thô',
      dataIndex: 'gross_qty',
      key: 'gross_qty',
      align: 'right',
      width: 100,
      render: (val: number, r) => (
        <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
          {formatQty(val)} {r.unit}
        </span>
      ),
    },
    {
      title: 'Tồn FEFO',
      dataIndex: 'available_stock_qty',
      key: 'available_stock_qty',
      align: 'right',
      width: 96,
      render: (val: number, r) => (
        <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
          {formatQty(val)} {r.unit}
        </span>
      ),
    },
    {
      title: 'Cần mua',
      dataIndex: 'to_buy_qty',
      key: 'to_buy_qty',
      align: 'right',
      width: 96,
      render: (val: number, r) => (
        <strong
          className="tabular-nums"
          style={{
            color: val > 0 ? 'var(--ec-secondary)' : 'var(--ec-primary)',
            whiteSpace: 'nowrap',
          }}
        >
          {formatQty(val)} {r.unit}
        </strong>
      ),
    },
  ]

  const isPlanLocked = Boolean(data && data.plan.status !== 'OPEN')
  const hasNoDeliveries = Boolean(
    data && data.plan.status === 'OPEN' && data.plan.total_deliveries === 0,
  )
  const cutoffBlockReason = isSelectedWeekend
    ? 'Không chạy chốt cho Thứ Bảy / Chủ Nhật'
    : hasMissingRecipes
      ? 'Có món chưa khai báo công thức định lượng — chặn tính BOM'
      : null
  const cutoffDisabledTooltip = !canRunCutoff
    ? 'Chỉ Quản trị viên mới được phép chạy chốt nhu cầu'
    : isPlanLocked
      ? 'Kế hoạch ngày này đã khóa sổ'
      : cutoffBlockReason
        ? cutoffBlockReason
        : hasNoDeliveries
          ? 'Ngày giao này chưa có lần giao đã thanh toán nào để chốt nhu cầu'
          : undefined
  const activeStep = data ? getActiveMilestoneStep(data.plan.status, data.plan.delivery_date) : 1

  return (
    <QueryStateBoundary
      isLoading={planningQuery.isLoading}
      isError={planningQuery.isError}
      error={planningQuery.error}
      onRetry={() => void planningQuery.refetch()}
      isEmpty={!data}
      emptyTitle="Chưa có kế hoạch ngày giao"
      loadingSkeleton={
        <div className="ec-card" style={{ padding: 20 }}>
          <Skeleton active paragraph={{ rows: 6 }} />
        </div>
      }
    >
      {data && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Action Toolbar */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h1 className="ec-page-title">
                Kế hoạch ngày giao X ·{' '}
                <span className="tabular-nums">{formatDateVn(data.plan.delivery_date)}</span>
              </h1>
              <StatusChip status={data.plan.status} />
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <Tooltip
                title={
                  data.materials.length === 0
                    ? 'Chưa có bảng BOM nguyên liệu để xuất CSV'
                    : undefined
                }
              >
                <span>
                  <Button
                    type="default"
                    disabled={data.materials.length === 0}
                    onClick={() => downloadBomCsv(data.plan.delivery_date, data.materials)}
                  >
                    Xuất CSV / BOM
                  </Button>
                </span>
              </Tooltip>
              <Tooltip title={cutoffDisabledTooltip}>
                <span>
                  <Button
                    type="primary"
                    disabled={
                      !canRunCutoff || isPlanLocked || Boolean(cutoffBlockReason) || hasNoDeliveries
                    }
                    loading={cutoffMutation.isPending}
                    onClick={handleManualCutoff}
                  >
                    Chạy chốt nhu cầu
                  </Button>
                </span>
              </Tooltip>
            </div>
          </div>

          {cutoffBlockReason && (
            <div
              style={{
                padding: '12px 16px',
                borderRadius: 12,
                backgroundColor: 'var(--ec-danger-soft)',
                border: '1px solid #f5b5ad',
                color: 'var(--ec-danger)',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              {cutoffBlockReason}
              {hasMissingRecipes && (
                <ul style={{ margin: '6px 0 0 18px', fontWeight: 500 }}>
                  {data.missing_recipe_dishes.map((dish) => (
                    <li key={dish.dish_id}>
                      {dish.dish_name} ({dish.affected_portions} suất) — cần cập nhật công thức
                      định lượng trong mục Danh mục trước khi tính BOM.
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* 4-Milestone Operational Timeline */}
          <section className="ec-timeline-4" aria-label="Chu kỳ 4 mốc vận hành">
            <div
              className={`ec-timeline-step${activeStep === 1 ? ' is-active' : activeStep > 1 ? ' is-done' : ''}`}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span className="ec-meta-text tabular-nums">1. 23:59 ngày X−3</span>
                {activeStep === 1 ? (
                  <StatusChip label="Đang thực hiện" tone="brand" />
                ) : (
                  <StatusChip label="Hoàn tất" tone="success" />
                )}
              </div>
              <strong style={{ fontSize: 14 }}>Chốt nhu cầu &amp; BOM</strong>
              <span className="ec-meta-text">
                {data.plan.locked_at
                  ? `Đã khóa lúc ${formatDateTimeVn(data.plan.locked_at)}`
                  : 'Gom đơn, giữ chỗ FEFO, tạo PO & đặt chuyến'}
              </span>
            </div>

            <div
              className={`ec-timeline-step${activeStep === 2 ? ' is-active' : activeStep > 2 ? ' is-done' : ''}`}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span className="ec-meta-text tabular-nums">2. Ngày X−2</span>
                {activeStep === 2 ? (
                  <StatusChip label="Đang thực hiện" tone="brand" />
                ) : activeStep > 2 ? (
                  <StatusChip label="Hoàn tất" tone="success" />
                ) : null}
              </div>
              <strong style={{ fontSize: 14 }}>Mua hàng &amp; Nhập kho</strong>
              <span className="ec-meta-text">Admin duyệt PO, Kho gửi PDF &amp; nhập theo lô HSD</span>
            </div>

            <div
              className={`ec-timeline-step${activeStep === 3 ? ' is-active' : activeStep > 3 ? ' is-done' : ''}`}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span className="ec-meta-text tabular-nums">3. Ngày X−1</span>
                {activeStep === 3 ? (
                  <StatusChip label="Đang thực hiện" tone="brand" />
                ) : activeStep > 3 ? (
                  <StatusChip label="Hoàn tất" tone="success" />
                ) : null}
              </div>
              <strong style={{ fontSize: 14 }}>Nấu &amp; Đóng gói A6</strong>
              <span className="ec-meta-text">Xuất FEFO, QC nhiệt độ lõi, dán phiếu A6, lưu kho lạnh</span>
            </div>

            <div className={`ec-timeline-step${activeStep === 4 ? ' is-active' : ''}`}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span className="ec-meta-text tabular-nums">4. 06:00–08:00 ngày X</span>
                {activeStep === 4 && (
                  <StatusChip
                    label={data.plan.status === 'CLOSED' ? 'Hoàn tất' : 'Đang thực hiện'}
                    tone={data.plan.status === 'CLOSED' ? 'success' : 'brand'}
                  />
                )}
              </div>
              <strong style={{ fontSize: 14 }}>Giao hàng chặng cuối</strong>
              <span className="ec-meta-text">Bàn giao tài xế &amp; đồng bộ Webhook thời gian thực</span>
            </div>
          </section>

          {/* Summary KPI Strip */}
          <div className="ec-planning-kpi-grid">
            <div className="ec-card" style={{ padding: 16, textAlign: 'center' }}>
              <div className="ec-meta-text">Tổng lần giao ngày X</div>
              <div className="tabular-nums" style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>
                {data.plan.total_deliveries}
              </div>
            </div>
            <div className="ec-card" style={{ padding: 16, textAlign: 'center' }}>
              <div className="ec-meta-text">Tổng số suất ăn</div>
              <div
                className="tabular-nums"
                style={{ fontSize: 24, fontWeight: 700, color: 'var(--ec-primary)', marginTop: 4 }}
              >
                {data.plan.total_meals}
              </div>
            </div>
            <div className="ec-card" style={{ padding: 16, textAlign: 'center' }}>
              <div className="ec-meta-text">Vận đơn đã đặt</div>
              <div className="tabular-nums" style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>
                {data.shipment_booked_count} / {data.plan.total_deliveries}
              </div>
            </div>
            <div className="ec-card" style={{ padding: 16, textAlign: 'center' }}>
              <div className="ec-meta-text">Đơn mua hàng từ kế hoạch</div>
              <div
                className="tabular-nums"
                style={{ fontSize: 24, fontWeight: 700, color: 'var(--ec-secondary)', marginTop: 4 }}
              >
                {data.draft_purchase_orders.length}
              </div>
            </div>
          </div>

          {/* 2 Tables: Portions by Dish & BOM Materials */}
          <div className="ec-dashboard-row-2">
            <section className="ec-card" style={{ padding: 20 }}>
              <h2 className="ec-section-title" style={{ marginBottom: 14 }}>
                Tổng hợp số suất theo món &amp; biến thể
              </h2>
              <Table<PlannedProductionBatch>
                rowKey="id"
                columns={batchColumns}
                dataSource={filteredBatches}
                pagination={false}
                size="small"
                locale={{
                  emptyText: (
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description={
                        Boolean(q)
                          ? 'Không tìm thấy món ăn phù hợp từ khóa'
                          : 'Chưa có món ăn nào trong kế hoạch ngày này'
                      }
                    >
                      {Boolean(q) && (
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
                <h2 className="ec-section-title">Bảng nhu cầu nguyên liệu (BOM)</h2>
                <span className="ec-meta-text">
                  {data.bom_waste_pct != null
                    ? `Đã cộng ${data.bom_waste_pct}% hao hụt & trừ tồn FEFO`
                    : 'Đã cộng hao hụt theo cấu hình & trừ tồn FEFO'}
                </span>
              </div>
              <Table<DeliveryDayPlanMaterial>
                rowKey="id"
                columns={materialColumns}
                dataSource={filteredMaterials}
                pagination={false}
                size="small"
                locale={{
                  emptyText: (
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description={
                        Boolean(q)
                          ? 'Không tìm thấy nguyên liệu phù hợp'
                          : 'Chưa có nhu cầu nguyên liệu cho ngày này'
                      }
                    >
                      {Boolean(q) && (
                        <Button size="small" onClick={clearSearch}>
                          Xóa bộ lọc
                        </Button>
                      )}
                    </Empty>
                  ),
                }}
              />
            </section>
          </div>

          {/* Draft POs Generated */}
          <section className="ec-card" style={{ padding: 20 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                marginBottom: 14,
                flexWrap: 'wrap',
              }}
            >
              <h2 className="ec-section-title">Đơn mua hàng sinh từ kế hoạch</h2>
              <Link to="/admin/procurement" style={{ fontSize: 13, fontWeight: 600 }}>
                Sang màn hình Duyệt PO &amp; Nhập kho →
              </Link>
            </div>

            {data.draft_purchase_orders.length > 0 ? (
              <div className="ec-po-cards-grid">
                {data.draft_purchase_orders.map((po) => (
                  <article
                    key={po.id}
                    style={{
                      padding: 16,
                      borderRadius: 12,
                      border: '1px solid var(--ec-border)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <strong className="tabular-nums" title={po.po_code}>
                        {formatShortCode(po.po_code)}
                      </strong>
                      <StatusChip status={po.status} />
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{po.supplier_name}</div>
                    <div className="ec-meta-text tabular-nums">
                      {po.item_count} mặt hàng ({PO_TYPE_LABEL[po.po_type]}) · Dự kiến giao{' '}
                      {formatDateVn(po.expected_date)}
                    </div>
                    <div
                      className="tabular-nums"
                      style={{
                        fontSize: 16,
                        fontWeight: 700,
                        color:
                          po.estimated_total_vnd == null || po.pricing_status === 'MISSING_PRICE'
                            ? '#9A5B00'
                            : 'var(--ec-primary)',
                      }}
                    >
                      {po.estimated_total_vnd == null || po.pricing_status === 'MISSING_PRICE'
                        ? 'Chưa nhập đơn giá'
                        : formatVnd(po.estimated_total_vnd)}
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="ec-meta-text">
                Chưa có đơn mua hàng — chạy chốt nhu cầu lúc 23:59 X−3 (hoặc bấm nút Chạy chốt nhu
                cầu) để tự động sinh đơn mua nguyên liệu tươi còn thiếu.
              </div>
            )}
          </section>
        </div>
      )}
    </QueryStateBoundary>
  )
}
