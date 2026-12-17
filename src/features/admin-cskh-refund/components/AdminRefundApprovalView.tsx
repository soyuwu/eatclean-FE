import { useEffect, useMemo, useState } from 'react'
import {
  App as AntdApp,
  Button,
  Empty,
  Input,
  Modal,
  Select,
  Skeleton,
  Table,
  Tooltip,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { maskBankAccountNo, useAdminContext } from '../../../shared/admin/AdminContext'
import { QueryStateBoundary, StatusChip } from '../../../shared/ui'
import type { StatusTone } from '../../../shared/ui'
import { formatDateTimeVn, formatShortCode, formatVnd } from '../../../shared/utils/format'
import { VIETNAM_BANKS } from '../../customer-support/mock'
import {
  useAdminRefunds,
  useApproveAdminRefund,
  useReconcileAdminRefund,
  useRejectAdminRefund,
  useRetryFailedAdminRefund,
  useUpdateAdminSupportCaseBankAccount,
} from '../hooks'
import type { AdminRefundRecord, RefundStatus } from '../types'
import { computeDynamicAlreadyRefunded } from '../utils'
import './admin-cskh.css'

export interface AdminRefundApprovalViewProps {
  searchKeyword?: string
}

const REFUND_STATUS_META: Record<RefundStatus, { label: string; tone: StatusTone; color: string }> =
  {
    PENDING: { label: 'Chờ duyệt', tone: 'warning', color: '#9A5B00' },
    PROCESSING: { label: 'Đang chuyển khoản', tone: 'info', color: '#0F5F7A' },
    SUCCEEDED: { label: 'Đã hoàn tiền', tone: 'success', color: '#006B2C' },
    FAILED: { label: 'Chi hoàn lỗi', tone: 'danger', color: '#C62828' },
    CANCELLED: { label: 'Đã hủy', tone: 'neutral', color: '#5F6B5E' },
  }

const CASE_LABEL: Record<string, string> = {
  COMPLAINT: 'Khiếu nại món',
  SHORTAGE: 'Thiếu hộp',
  DELIVERY_FAILED: 'Giao thất bại',
  CANCEL_ADJUST: 'Hủy cả đơn',
}

export function AdminRefundApprovalView({ searchKeyword = '' }: AdminRefundApprovalViewProps) {
  const { message } = AntdApp.useApp()
  const { hasRole, clearSearch } = useAdminContext()
  const canApproveRefund = hasRole('ADMIN')
  const canUpdateRefundBank = hasRole('CSKH')
  const canViewFullBank = hasRole('CSKH', 'ADMIN')

  const refundsQuery = useAdminRefunds()
  const approveMutation = useApproveAdminRefund()
  const retryMutation = useRetryFailedAdminRefund()
  const rejectMutation = useRejectAdminRefund()
  const reconcileMutation = useReconcileAdminRefund()
  const updateBankMutation = useUpdateAdminSupportCaseBankAccount()

  const refunds = refundsQuery.data ?? []

  const [statusFilter, setStatusFilter] = useState<'ALL' | RefundStatus>('ALL')
  const [selectedId, setSelectedId] = useState<string>('')
  const [rejectModalOpen, setRejectModalOpen] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [bankModalOpen, setBankModalOpen] = useState(false)
  const [editBankBin, setEditBankBin] = useState('970436')
  const [editAccountNo, setEditAccountNo] = useState('')
  const [editAccountName, setEditAccountName] = useState('')

  const filteredRefunds = useMemo(() => {
    const q = searchKeyword.trim().toLowerCase()
    return refunds.filter((r) => {
      const matchStatus = statusFilter === 'ALL' || r.status === statusFilter
      const matchSearch =
        !q ||
        r.refund_code.toLowerCase().includes(q) ||
        r.order_code.toLowerCase().includes(q) ||
        r.case_code.toLowerCase().includes(q) ||
        r.customer_name.toLowerCase().includes(q)
      return matchStatus && matchSearch
    })
  }, [refunds, statusFilter, searchKeyword])

  useEffect(() => {
    if (filteredRefunds.length > 0 && !filteredRefunds.some((r) => r.id === selectedId)) {
      setSelectedId(filteredRefunds[0].id)
    }
  }, [selectedId, filteredRefunds])

  const selectedRefund = useMemo(
    () => filteredRefunds.find((r) => r.id === selectedId) ?? filteredRefunds[0] ?? null,
    [filteredRefunds, selectedId],
  )

  const counts = useMemo(
    () => ({
      PENDING: refunds.filter((r) => r.status === 'PENDING').length,
      PROCESSING: refunds.filter((r) => r.status === 'PROCESSING').length,
      SUCCEEDED: refunds.filter((r) => r.status === 'SUCCEEDED').length,
      FAILED: refunds.filter((r) => r.status === 'FAILED').length,
      CANCELLED: refunds.filter((r) => r.status === 'CANCELLED').length,
    }),
    [refunds],
  )

  const dynamicAlreadyRefunded = useMemo(() => {
    if (!selectedRefund) return 0
    return computeDynamicAlreadyRefunded(refunds, selectedRefund.payment_id, selectedRefund.id)
  }, [refunds, selectedRefund])

  const columns: ColumnsType<AdminRefundRecord> = [
    {
      title: 'Yêu cầu & Khách hàng',
      key: 'info',
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 700 }} className="tabular-nums" title={r.refund_code}>
            {formatShortCode(r.refund_code)} · {r.customer_name}
          </div>
          <div className="ec-meta-text tabular-nums">
            {CASE_LABEL[r.case_type] ?? r.case_type} · {formatShortCode(r.order_code)}
          </div>
        </div>
      ),
    },
    {
      title: 'Số tiền',
      dataIndex: 'amount',
      key: 'amount',
      align: 'right',
      width: 120,
      render: (val: number) => (
        <strong
          className="tabular-nums"
          style={{ color: 'var(--ec-primary)', whiteSpace: 'nowrap' }}
        >
          {formatVnd(val)}
        </strong>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      align: 'center',
      width: 155,
      render: (status: RefundStatus) => {
        const meta = REFUND_STATUS_META[status]
        return <StatusChip label={meta.label} tone={meta.tone} />
      },
    },
  ]

  const hasCompleteBank = Boolean(
    selectedRefund?.bank_bin && selectedRefund.account_no && selectedRefund.account_name,
  )
  const withinPaymentCap = selectedRefund
    ? dynamicAlreadyRefunded + selectedRefund.amount <= selectedRefund.payment_amount
    : false

  const approveBlockReason = useMemo(() => {
    if (!selectedRefund) return null
    if (!hasCompleteBank) return 'Khách chưa nhập đủ thông tin tài khoản nhận hoàn.'
    if (!withinPaymentCap) {
      return `Vượt trần thanh toán đơn hàng: đã hoàn/đang xử lý ${formatVnd(dynamicAlreadyRefunded)} + yêu cầu này ${formatVnd(selectedRefund.amount)} > ${formatVnd(selectedRefund.payment_amount)}.`
    }
    return null
  }, [selectedRefund, hasCompleteBank, withinPaymentCap, dynamicAlreadyRefunded])

  const handleApprove = async () => {
    if (!selectedRefund) return
    try {
      await approveMutation.mutateAsync(selectedRefund.id)
      message.success(`Đã duyệt ${formatShortCode(selectedRefund.refund_code)} — chuyển sang đang chuyển khoản.`)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể duyệt hoàn tiền')
    }
  }

  const handleRetryFailed = async () => {
    if (!selectedRefund) return
    try {
      await retryMutation.mutateAsync(selectedRefund.id)
      message.success(`Đã gửi lại lệnh chi hoàn cho ${formatShortCode(selectedRefund.refund_code)}.`)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể gửi lại lệnh chi hoàn')
    }
  }

  const handleReject = async () => {
    if (!selectedRefund) return
    try {
      await rejectMutation.mutateAsync({ refund_id: selectedRefund.id, reason: rejectReason })
      message.success(`Đã từ chối và hủy yêu cầu ${formatShortCode(selectedRefund.refund_code)}.`)
      setRejectReason('')
      setRejectModalOpen(false)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể từ chối')
    }
  }

  const handleReconcile = async () => {
    if (!selectedRefund) return
    try {
      await reconcileMutation.mutateAsync(selectedRefund.id)
      message.success(`Đã xác nhận chuyển khoản hoàn tất cho ${formatShortCode(selectedRefund.refund_code)}.`)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể xác nhận chuyển khoản')
    }
  }

  const openBankModal = () => {
    if (!selectedRefund) return
    setEditBankBin(selectedRefund.bank_bin || '970436')
    setEditAccountNo(selectedRefund.account_no || '')
    setEditAccountName(selectedRefund.account_name || '')
    setBankModalOpen(true)
  }

  const handleSaveRefundBank = async () => {
    if (!selectedRefund) return
    if (!editBankBin || !editAccountNo.trim() || !editAccountName.trim()) {
      message.warning('Vui lòng nhập đầy đủ ngân hàng, số tài khoản và tên chủ tài khoản.')
      return
    }
    try {
      await updateBankMutation.mutateAsync({
        support_case_id: selectedRefund.support_case_id,
        refund_bank_bin: editBankBin,
        refund_account_no: editAccountNo.trim(),
        refund_account_name: editAccountName.trim().toUpperCase(),
      })
      message.success(`Đã cập nhật tài khoản nhận hoàn cho ${formatShortCode(selectedRefund.refund_code)}.`)
      setBankModalOpen(false)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể cập nhật tài khoản')
    }
  }

  const hasActiveFilters = statusFilter !== 'ALL' || Boolean(searchKeyword.trim())

  return (
    <QueryStateBoundary
      isLoading={refundsQuery.isLoading}
      isError={refundsQuery.isError}
      error={refundsQuery.error}
      onRetry={() => void refundsQuery.refetch()}
      isEmpty={refunds.length === 0}
      emptyTitle="Chưa có yêu cầu hoàn tiền nào"
      loadingSkeleton={
        <div className="ec-card" style={{ padding: 20 }}>
          <Skeleton active paragraph={{ rows: 6 }} />
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* 5-State ERD Summary Strip */}
        <div className="ec-refund-stat-grid">
          {(['PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'CANCELLED'] as const).map((st) => {
            const meta = REFUND_STATUS_META[st]
            return (
              <div
                key={st}
                className="ec-card"
                style={{
                  padding: 14,
                  cursor: 'pointer',
                  borderTop: `3px solid ${meta.color}`,
                  outline: statusFilter === st ? `2px solid ${meta.color}` : undefined,
                }}
                onClick={() => setStatusFilter(statusFilter === st ? 'ALL' : st)}
              >
                <div className="ec-meta-text">{meta.label}</div>
                <div
                  className="tabular-nums"
                  style={{ fontSize: 22, fontWeight: 700, color: meta.color }}
                >
                  {counts[st]}
                </div>
              </div>
            )
          })}
        </div>

        {/* Filter Pills */}
        <div className="ec-filter-row">
          <button
            type="button"
            className={`ec-filter-chip${statusFilter === 'ALL' ? ' is-active' : ''}`}
            onClick={() => setStatusFilter('ALL')}
          >
            Tất cả ({refunds.length})
          </button>
          {(['PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'CANCELLED'] as const).map((st) => (
            <button
              key={st}
              type="button"
              className={`ec-filter-chip${statusFilter === st ? ' is-active' : ''}`}
              onClick={() => setStatusFilter(st)}
            >
              {REFUND_STATUS_META[st].label} ({counts[st]})
            </button>
          ))}
        </div>

        <div className="ec-split-pane is-table-left">
          <section className="ec-card" style={{ padding: 14 }}>
            <Table<AdminRefundRecord>
              rowKey="id"
              columns={columns}
              dataSource={filteredRefunds}
              pagination={false}
              size="middle"
              locale={{
                emptyText: (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="Không có bản ghi hoàn tiền khớp bộ lọc"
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
                onClick: () => setSelectedId(record.id),
                style: {
                  cursor: 'pointer',
                  backgroundColor: selectedRefund?.id === record.id ? '#F4FBF6' : undefined,
                },
              })}
            />
          </section>

          {selectedRefund && (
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
                  <h2 className="ec-section-title tabular-nums" title={selectedRefund.refund_code}>
                    {formatShortCode(selectedRefund.refund_code)}
                  </h2>
                  <div className="ec-meta-text tabular-nums">
                    {CASE_LABEL[selectedRefund.case_type] ?? selectedRefund.case_type} · Đơn{' '}
                    {formatShortCode(selectedRefund.order_code)} · Hồ sơ{' '}
                    {formatShortCode(selectedRefund.case_code)}
                  </div>
                </div>
                <StatusChip
                  label={REFUND_STATUS_META[selectedRefund.status].label}
                  tone={REFUND_STATUS_META[selectedRefund.status].tone}
                />
              </div>

              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: 12,
                  backgroundColor: 'var(--ec-primary-soft)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--ec-primary)' }}>
                  Số tiền yêu cầu hoàn
                </span>
                <strong
                  className="tabular-nums"
                  style={{ fontSize: 22, color: 'var(--ec-primary)' }}
                >
                  {formatVnd(selectedRefund.amount)}
                </strong>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className="ec-check-row">
                  <span className="ec-meta-text">Tổng đơn khách đã thanh toán</span>
                  <strong className="tabular-nums">{formatVnd(selectedRefund.payment_amount)}</strong>
                </div>
                <div className="ec-check-row">
                  <span className="ec-meta-text">Đã hoàn / Đang xử lý cùng đơn</span>
                  <strong className="tabular-nums">{formatVnd(dynamicAlreadyRefunded)}</strong>
                </div>
                <div className="ec-check-row">
                  <span className="ec-meta-text">Khách hàng</span>
                  <strong>{selectedRefund.customer_name}</strong>
                </div>
                <div className="ec-check-row">
                  <span className="ec-meta-text">Mã ngân hàng</span>
                  <strong className="tabular-nums">
                    {selectedRefund.bank_bin || 'Chưa cung cấp'}
                  </strong>
                </div>
                <div className="ec-check-row">
                  <span className="ec-meta-text">Số tài khoản</span>
                  <strong className="tabular-nums">
                    {maskBankAccountNo(selectedRefund.account_no, canViewFullBank)}
                  </strong>
                </div>
                <div className="ec-check-row">
                  <span className="ec-meta-text">Chủ tài khoản</span>
                  <strong>{selectedRefund.account_name || 'Chưa cung cấp'}</strong>
                </div>
              </div>

              {selectedRefund.failure_reason && (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    backgroundColor: 'var(--ec-danger-soft)',
                    color: 'var(--ec-danger)',
                    fontSize: 12.5,
                    fontWeight: 600,
                  }}
                >
                  Lý do: {selectedRefund.failure_reason}
                </div>
              )}

              {selectedRefund.approved_at && (
                <div className="ec-meta-text tabular-nums">
                  Cập nhật:{' '}
                  {formatDateTimeVn(selectedRefund.refunded_at ?? selectedRefund.approved_at)}
                </div>
              )}

              {selectedRefund.status === 'PENDING' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {approveBlockReason && (
                    <div
                      style={{
                        padding: '8px 12px',
                        borderRadius: 10,
                        backgroundColor: 'var(--ec-warning-soft)',
                        color: '#9A5B00',
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    >
                      {approveBlockReason}
                    </div>
                  )}
                  <Tooltip
                    title={
                      !canApproveRefund
                        ? 'Chỉ Quản trị viên (ADMIN) mới được phép duyệt hoàn tiền'
                        : approveBlockReason ?? undefined
                    }
                  >
                    <span>
                      <Button
                        type="primary"
                        size="large"
                        block
                        disabled={!canApproveRefund || Boolean(approveBlockReason)}
                        loading={approveMutation.isPending}
                        onClick={() => void handleApprove()}
                      >
                        Duyệt hoàn tiền
                      </Button>
                    </span>
                  </Tooltip>
                  <Tooltip
                    title={
                      !canUpdateRefundBank
                        ? 'Chỉ nhân viên CSKH mới được phép cập nhật tài khoản nhận hoàn của khách'
                        : undefined
                    }
                  >
                    <span>
                      <Button block disabled={!canUpdateRefundBank} onClick={openBankModal}>
                        Cập nhật tài khoản nhận hoàn
                      </Button>
                    </span>
                  </Tooltip>
                  <Tooltip
                    title={
                      !canApproveRefund
                        ? 'Chỉ Quản trị viên (ADMIN) mới được phép từ chối hoàn tiền'
                        : undefined
                    }
                  >
                    <span>
                      <Button
                        danger
                        block
                        disabled={!canApproveRefund}
                        onClick={() => setRejectModalOpen(true)}
                      >
                        Từ chối
                      </Button>
                    </span>
                  </Tooltip>
                </div>
              )}

              {selectedRefund.status === 'FAILED' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <Tooltip
                    title={
                      !canApproveRefund
                        ? 'Chỉ Quản trị viên (ADMIN) mới được phép thử gửi chi hoàn lại'
                        : approveBlockReason ?? undefined
                    }
                  >
                    <span>
                      <Button
                        type="primary"
                        size="large"
                        block
                        disabled={!canApproveRefund || Boolean(approveBlockReason)}
                        loading={retryMutation.isPending}
                        onClick={() => void handleRetryFailed()}
                      >
                        Thử gửi chi hoàn lại
                      </Button>
                    </span>
                  </Tooltip>
                  <Tooltip
                    title={
                      !canUpdateRefundBank
                        ? 'Chỉ nhân viên CSKH mới được phép cập nhật tài khoản nhận hoàn của khách'
                        : undefined
                    }
                  >
                    <span>
                      <Button block disabled={!canUpdateRefundBank} onClick={openBankModal}>
                        Cập nhật tài khoản nhận hoàn
                      </Button>
                    </span>
                  </Tooltip>
                  <Tooltip
                    title={
                      !canApproveRefund
                        ? 'Chỉ Quản trị viên (ADMIN) mới được phép hủy lệnh chi hoàn lỗi'
                        : undefined
                    }
                  >
                    <span>
                      <Button
                        danger
                        block
                        disabled={!canApproveRefund}
                        onClick={() => setRejectModalOpen(true)}
                      >
                        Hủy lệnh chi hoàn
                      </Button>
                    </span>
                  </Tooltip>
                </div>
              )}

              {selectedRefund.status === 'PROCESSING' && (
                <Tooltip
                  title={
                    !canApproveRefund
                      ? 'Chỉ Quản trị viên (ADMIN) mới được phép xác nhận đã chuyển khoản'
                      : undefined
                  }
                >
                  <span>
                    <Button
                      type="primary"
                      size="large"
                      block
                      disabled={!canApproveRefund}
                      loading={reconcileMutation.isPending}
                      onClick={() => void handleReconcile()}
                    >
                      Xác nhận đã chuyển khoản
                    </Button>
                  </span>
                </Tooltip>
              )}
            </aside>
          )}
        </div>
      </div>

      <Modal
        title={`Từ chối yêu cầu ${formatShortCode(selectedRefund?.refund_code)}`}
        open={rejectModalOpen}
        onCancel={() => setRejectModalOpen(false)}
        onOk={() => void handleReject()}
        okText="Xác nhận từ chối"
        cancelText="Hủy"
        okButtonProps={{ danger: true, disabled: rejectReason.trim().length < 5 }}
        confirmLoading={rejectMutation.isPending}
      >
        <div style={{ marginTop: 8 }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
            Lý do từ chối (bắt buộc, tối thiểu 5 ký tự) *
          </div>
          <Input.TextArea
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Nhập lý do từ chối chi hoàn để gửi thông báo tới khách hàng..."
          />
        </div>
      </Modal>

      <Modal
        title={`Cập nhật tài khoản nhận hoàn · ${formatShortCode(selectedRefund?.refund_code)}`}
        open={bankModalOpen}
        onCancel={() => setBankModalOpen(false)}
        onOk={() => void handleSaveRefundBank()}
        okText="Lưu tài khoản"
        cancelText="Hủy"
        confirmLoading={updateBankMutation.isPending}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 8 }}>
          <Select
            value={editBankBin}
            onChange={(val: string) => setEditBankBin(val)}
            options={VIETNAM_BANKS.map((b) => ({ value: b.bank_bin, label: b.label }))}
            placeholder="Chọn ngân hàng"
          />
          <Input
            className="tabular-nums"
            value={editAccountNo}
            onChange={(e) => setEditAccountNo(e.target.value)}
            placeholder="Số tài khoản ngân hàng"
          />
          <Input
            value={editAccountName}
            onChange={(e) => setEditAccountName(e.target.value.toUpperCase())}
            placeholder="TÊN CHỦ TÀI KHOẢN (KHÔNG DẤU)"
          />
        </div>
      </Modal>
    </QueryStateBoundary>
  )
}
