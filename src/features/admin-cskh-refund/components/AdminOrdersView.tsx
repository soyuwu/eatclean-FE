import { useEffect, useMemo, useState } from 'react'
import { App as AntdApp, Button, Empty, Input, Modal, Select, Skeleton, Table, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useAdminContext } from '../../../shared/admin/AdminContext'
import { QueryStateBoundary, StatusChip } from '../../../shared/ui'
import { formatDateTimeVn, formatDateVn, formatShortCode, formatVnd } from '../../../shared/utils/format'
import type { OrderStatus } from '../../cart-checkout'
import { VIETNAM_BANKS } from '../../customer-support/mock'
import { useAdminOrders, useCancelAdminOrder } from '../hooks'
import type { AdminOrderRecord } from '../types'
import { evaluateAdminOrderCancelEligibility } from '../utils'
import './admin-cskh.css'

export interface AdminOrdersViewProps {
  searchKeyword?: string
}

const ORDER_STATUS_FILTERS: { key: 'ALL' | OrderStatus; label: string }[] = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'PLACED', label: 'Chờ thanh toán' },
  { key: 'CONFIRMED', label: 'Đã xác nhận' },
  { key: 'IN_FULFILLMENT', label: 'Đang thực hiện' },
  { key: 'COMPLETED', label: 'Hoàn tất' },
  { key: 'CANCELLED', label: 'Đã hủy' },
]

export function AdminOrdersView({ searchKeyword = '' }: AdminOrdersViewProps) {
  const { message } = AntdApp.useApp()
  const { hasRole, clearSearch } = useAdminContext()
  const canManageOrders = hasRole('CSKH')

  const ordersQuery = useAdminOrders()
  const cancelOrderMutation = useCancelAdminOrder()
  const orders = ordersQuery.data ?? []

  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL')
  const [selectedOrderId, setSelectedOrderId] = useState<string>('')
  const [cancelModalOpen, setCancelModalOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelBankBin, setCancelBankBin] = useState<string>('970436')
  const [cancelAccountNo, setCancelAccountNo] = useState<string>('')
  const [cancelAccountName, setCancelAccountName] = useState<string>('')

  const filteredOrders = useMemo(() => {
    const q = searchKeyword.trim().toLowerCase()
    return orders.filter((o) => {
      const matchStatus = statusFilter === 'ALL' || o.order.status === statusFilter
      const matchSearch =
        !q ||
        o.order.order_code.toLowerCase().includes(q) ||
        o.order.ship_to_name.toLowerCase().includes(q) ||
        o.order.ship_to_phone.includes(q) ||
        o.deliveries.some((d) => d.delivery_code.toLowerCase().includes(q))
      return matchStatus && matchSearch
    })
  }, [orders, searchKeyword, statusFilter])

  useEffect(() => {
    if (filteredOrders.length > 0 && !filteredOrders.some((o) => o.order.id === selectedOrderId)) {
      setSelectedOrderId(filteredOrders[0].order.id)
    }
  }, [selectedOrderId, filteredOrders])

  const selectedRecord = useMemo(
    () => filteredOrders.find((o) => o.order.id === selectedOrderId) ?? filteredOrders[0] ?? null,
    [filteredOrders, selectedOrderId],
  )

  const cancelEligibility = useMemo(
    () => (selectedRecord ? evaluateAdminOrderCancelEligibility(selectedRecord) : null),
    [selectedRecord],
  )

  const handleConfirmCancel = async () => {
    if (!selectedRecord) return
    const hasPartialBank =
      Boolean(cancelAccountNo.trim()) !== Boolean(cancelAccountName.trim())
    if (hasPartialBank) {
      message.warning(
        'Vui lòng nhập đủ cả Số tài khoản và Tên chủ tài khoản (hoặc để trống cả hai để khách bổ sung sau).',
      )
      return
    }
    const hasCompleteBank = Boolean(cancelBankBin && cancelAccountNo.trim() && cancelAccountName.trim())
    try {
      await cancelOrderMutation.mutateAsync({
        order_id: selectedRecord.order.id,
        reason: cancelReason.trim() || 'CSKH hủy cả đơn theo yêu cầu khách trước mốc X−3.',
        refund_bank_bin: hasCompleteBank ? cancelBankBin : undefined,
        refund_account_no: hasCompleteBank ? cancelAccountNo.trim() : undefined,
        refund_account_name: hasCompleteBank ? cancelAccountName.trim().toUpperCase() : undefined,
      })
      message.success(
        hasCompleteBank
          ? `Đã hủy cả đơn ${formatShortCode(selectedRecord.order.order_code)} và tạo lệnh hoàn tiền 100% chờ duyệt.`
          : `Đã hủy cả đơn ${formatShortCode(selectedRecord.order.order_code)} và mở hồ sơ hoàn tiền 100% (chờ bổ sung tài khoản nhận hoàn).`,
      )
      setCancelReason('')
      setCancelAccountNo('')
      setCancelAccountName('')
      setCancelModalOpen(false)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể hủy đơn hàng')
    }
  }

  const columns: ColumnsType<AdminOrderRecord> = [
    {
      title: 'Đơn hàng & Khách',
      key: 'order_customer',
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 700 }} className="tabular-nums" title={r.order.order_code}>
            {formatShortCode(r.order.order_code)} ·{' '}
            <span style={{ color: 'var(--ec-primary)' }}>{r.package_code}</span>
          </div>
          <div className="ec-meta-text">
            {r.order.ship_to_name} · <span className="tabular-nums">{r.order.ship_to_phone}</span>
          </div>
        </div>
      ),
    },
    {
      title: 'Tổng thu',
      dataIndex: 'payment_amount',
      key: 'payment_amount',
      align: 'right',
      width: 120,
      render: (val: number) => (
        <strong className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
          {formatVnd(val)}
        </strong>
      ),
    },
    {
      title: 'Trạng thái',
      key: 'status',
      align: 'center',
      width: 135,
      render: (_, r) => <StatusChip status={r.order.status} />,
    },
  ]

  const hasActiveFilters = statusFilter !== 'ALL' || Boolean(searchKeyword.trim())

  return (
    <QueryStateBoundary
      isLoading={ordersQuery.isLoading}
      isError={ordersQuery.isError}
      error={ordersQuery.error}
      onRetry={() => void ordersQuery.refetch()}
      isEmpty={orders.length === 0}
      emptyTitle="Chưa có đơn hàng nào"
      loadingSkeleton={
        <div className="ec-card" style={{ padding: 20 }}>
          <Skeleton active paragraph={{ rows: 6 }} />
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="ec-filter-row">
          {ORDER_STATUS_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              className={`ec-filter-chip${statusFilter === f.key ? ' is-active' : ''}`}
              onClick={() => setStatusFilter(f.key)}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="ec-split-pane is-table-left">
          <section className="ec-card" style={{ padding: 14 }}>
            <Table<AdminOrderRecord>
              rowKey={(r) => r.order.id}
              columns={columns}
              dataSource={filteredOrders}
              pagination={false}
              size="middle"
              locale={{
                emptyText: (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="Không có đơn hàng khớp bộ lọc hiện tại"
                  >
                    {hasActiveFilters && (
                      <Button
                        size="small"
                        onClick={() => {
                          setStatusFilter('ALL')
                          clearSearch()
                        }}
                      >
                        Xóa bộ lọc
                      </Button>
                    )}
                  </Empty>
                ),
              }}
              onRow={(record) => ({
                onClick: () => setSelectedOrderId(record.order.id),
                style: {
                  cursor: 'pointer',
                  backgroundColor:
                    selectedRecord?.order.id === record.order.id ? '#F4FBF6' : undefined,
                },
              })}
            />
          </section>

          {selectedRecord && cancelEligibility && (
            <aside
              className="ec-card"
              style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <h2 className="ec-section-title tabular-nums" title={selectedRecord.order.order_code}>
                    {formatShortCode(selectedRecord.order.order_code)}
                  </h2>
                  <div className="ec-meta-text tabular-nums">
                    Đặt lúc {formatDateTimeVn(selectedRecord.order.placed_at)}
                  </div>
                </div>
                <StatusChip status={selectedRecord.order.status} />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
                <div className="ec-check-row">
                  <span className="ec-meta-text">Gói ăn</span>
                  <strong>{selectedRecord.package_name}</strong>
                </div>
                <div className="ec-check-row">
                  <span className="ec-meta-text">Người nhận</span>
                  <span>
                    <strong>{selectedRecord.order.ship_to_name}</strong> ·{' '}
                    <span className="tabular-nums">{selectedRecord.order.ship_to_phone}</span>
                  </span>
                </div>
                <div className="ec-check-row">
                  <span className="ec-meta-text">Địa chỉ</span>
                  <span style={{ textAlign: 'right' }}>{selectedRecord.order.ship_to_address}</span>
                </div>
                {selectedRecord.order.order_note && (
                  <div
                    style={{
                      padding: '8px 12px',
                      borderRadius: 10,
                      backgroundColor: '#fffbf2',
                      border: '1px solid #f0cfa0',
                      color: '#9A5B00',
                      fontSize: 12.5,
                    }}
                  >
                    <strong>Ghi chú khách hàng / Lưu ý bếp:</strong> {selectedRecord.order.order_note}
                  </div>
                )}
                <div className="ec-check-row">
                  <span className="ec-meta-text">Thanh toán</span>
                  <strong className="tabular-nums" style={{ color: 'var(--ec-primary)' }}>
                    {formatVnd(selectedRecord.payment_amount)}
                  </strong>
                </div>
              </div>

              <div>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>
                  Lịch 5 lần giao ({selectedRecord.deliveries.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {selectedRecord.deliveries.map((del) => (
                    <div
                      key={del.id}
                      className="ec-check-row"
                      style={{ backgroundColor: 'var(--ec-surface)' }}
                    >
                      <span className="tabular-nums">
                        <strong>Ngày {del.day_sequence}</strong> · {formatDateVn(del.delivery_date)}
                      </span>
                      <StatusChip status={del.status} />
                    </div>
                  ))}
                </div>
              </div>

              {/* Hủy cả đơn (Hoàn 100%) — CSKH only + dynamic 3-condition check */}
              <div
                style={{
                  borderTop: '1px solid var(--ec-border)',
                  paddingTop: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 700 }}>Hủy cả đơn (Hoàn 100%)</div>
                {cancelEligibility.canCancel ? (
                  <div className="ec-meta-text">
                    Đơn đủ điều kiện hủy cả đơn (hạn chốt: <strong>{cancelEligibility.deadlineLabel}</strong>).
                  </div>
                ) : (
                  <div
                    style={{
                      padding: '8px 12px',
                      borderRadius: 10,
                      backgroundColor: 'var(--ec-surface-low)',
                      color: 'var(--ec-text-secondary)',
                      fontSize: 12,
                    }}
                  >
                    {cancelEligibility.reason}
                  </div>
                )}

                <Tooltip
                  title={
                    !canManageOrders
                      ? 'Theo phân quyền vận hành, chỉ nhân viên CSKH mới được hủy đơn'
                      : cancelEligibility.reason ?? undefined
                  }
                >
                  <span>
                    <Button
                      danger
                      block
                      disabled={!canManageOrders || !cancelEligibility.canCancel}
                      onClick={() => setCancelModalOpen(true)}
                    >
                      Hủy cả đơn &amp; Hoàn 100% ({formatVnd(selectedRecord.payment_amount)})
                    </Button>
                  </span>
                </Tooltip>
              </div>
            </aside>
          )}
        </div>
      </div>

      <Modal
        title={`Xác nhận hủy cả đơn · ${formatShortCode(selectedRecord?.order.order_code)}`}
        open={cancelModalOpen}
        onCancel={() => {
          setCancelModalOpen(false)
          setCancelReason('')
          setCancelBankBin('')
          setCancelAccountNo('')
          setCancelAccountName('')
        }}
        onOk={() => void handleConfirmCancel()}
        okText="Xác nhận hủy cả đơn"
        cancelText="Đóng"
        okButtonProps={{ danger: true }}
        confirmLoading={cancelOrderMutation.isPending}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 8 }}>
          <div className="ec-meta-text">
            Hệ thống sẽ chuyển đơn và cả 5 lần giao sang trạng thái Đã hủy, đồng thời mở hồ sơ hoàn
            tiền <strong>100% ({selectedRecord ? formatVnd(selectedRecord.payment_amount) : ''})</strong>.
          </div>
          <Input.TextArea
            rows={2}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Nhập lý do khách yêu cầu hủy đơn..."
          />
          <div
            style={{
              padding: 12,
              borderRadius: 10,
              backgroundColor: 'var(--ec-surface-low)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 700 }}>
              Tài khoản nhận hoàn tiền của khách (tạo lệnh hoàn ngay nếu đã có)
            </div>
            <Select
              value={cancelBankBin}
              onChange={(val: string) => setCancelBankBin(val)}
              options={VIETNAM_BANKS.map((b) => ({ value: b.bank_bin, label: b.label }))}
              placeholder="Chọn ngân hàng"
            />
            <Input
              className="tabular-nums"
              value={cancelAccountNo}
              onChange={(e) => setCancelAccountNo(e.target.value)}
              placeholder="Số tài khoản nhận hoàn (để trống nếu khách chưa cung cấp)"
            />
            <Input
              value={cancelAccountName}
              onChange={(e) => setCancelAccountName(e.target.value.toUpperCase())}
              placeholder="TÊN CHỦ TÀI KHOẢN (KHÔNG DẤU)"
            />
          </div>
        </div>
      </Modal>
    </QueryStateBoundary>
  )
}
