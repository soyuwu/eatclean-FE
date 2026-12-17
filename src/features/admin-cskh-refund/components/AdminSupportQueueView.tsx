import { useEffect, useMemo, useState } from 'react'
import {
  App as AntdApp,
  Button,
  Empty,
  Image,
  Input,
  Modal,
  Radio,
  Select,
  Skeleton,
  Tabs,
  Tooltip,
} from 'antd'
import { maskBankAccountNo, useAdminContext } from '../../../shared/admin/AdminContext'
import { QueryStateBoundary, StatusChip } from '../../../shared/ui'
import { formatDateTimeVn, formatShortCode, formatVnd } from '../../../shared/utils/format'
import { VIETNAM_BANKS } from '../../customer-support/mock'
import {
  useAdminConsultations,
  useAdminSupportCases,
  useReplyAdminConsultation,
  useResolveAdminSupportCase,
  useUpdateAdminSupportCaseBankAccount,
} from '../hooks'
import type {
  AdminSupportCaseRecord,
  DeliveryFailedReasonCode,
  SupportCaseStatus,
  SupportCaseType,
} from '../types'
import './admin-cskh.css'

export interface AdminSupportQueueViewProps {
  searchKeyword?: string
}

const CASE_TYPE_LABEL: Record<SupportCaseType, string> = {
  COMPLAINT: 'Khiếu nại món',
  SHORTAGE: 'Thiếu hộp',
  DELIVERY_FAILED: 'Giao thất bại',
  CANCEL_ADJUST: 'Hủy cả đơn',
}

const REASON_CODE_LABEL: Record<string, string> = {
  MISSING_ITEM: 'Thiếu món trong túi',
  WRONG_ITEM: 'Giao sai món',
  DAMAGED: 'Hộp bị hư hỏng / đổ vỡ',
  QUALITY: 'Chất lượng món ăn chưa đạt',
  OTHER: 'Lý do khác',
  DAMAGED_BOX: 'Hộp bị vỡ / đổ',
  WRONG_DISH: 'Giao sai món',
  QUALITY_ISSUE: 'Chất lượng món ăn',
  CANCEL_ORDER: 'Hủy cả đơn trước mốc chốt',
  CUSTOMER_ABSENT: 'Khách vắng mặt / không liên lạc được',
  CARRIER_FAULT: 'Lỗi đối tác vận chuyển',
  KITCHEN_FAULT: 'Lỗi bếp trung tâm',
}

export function AdminSupportQueueView({ searchKeyword = '' }: AdminSupportQueueViewProps) {
  const { message } = AntdApp.useApp()
  const { hasRole, clearSearch } = useAdminContext()
  const canHandleSupport = hasRole('CSKH')
  const canViewFullBank = hasRole('CSKH', 'ADMIN')

  const casesQuery = useAdminSupportCases()
  const resolveCaseMutation = useResolveAdminSupportCase()
  const updateBankMutation = useUpdateAdminSupportCaseBankAccount()

  const consultationsQuery = useAdminConsultations()
  const replyConsultationMutation = useReplyAdminConsultation()

  const cases = casesQuery.data ?? []
  const consultations = consultationsQuery.data ?? []

  // Tab 1: ERD support_cases state
  const [statusFilter, setStatusFilter] = useState<'ALL' | SupportCaseStatus>('ALL')
  const [typeFilter, setTypeFilter] = useState<'ALL' | SupportCaseType>('ALL')
  const [selectedCaseId, setSelectedCaseId] = useState<string>('')
  const [failedReason, setFailedReason] = useState<DeliveryFailedReasonCode | null>(null)
  const [resolutionNote, setResolutionNote] = useState('')
  const [rejectModalOpen, setRejectModalOpen] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [caseBankBin, setCaseBankBin] = useState<string>('970436')
  const [caseAccountNo, setCaseAccountNo] = useState<string>('')
  const [caseAccountName, setCaseAccountName] = useState<string>('')

  // Tab 2: Consultation tickets state
  const [consStatusFilter, setConsStatusFilter] = useState<'ALL' | 'OPEN' | 'ANSWERED'>('ALL')
  const [selectedTicketId, setSelectedTicketId] = useState<string>('')
  const [replyText, setReplyText] = useState('')

  const filteredCases = useMemo(() => {
    const q = searchKeyword.trim().toLowerCase()
    return cases.filter((c) => {
      const matchStatus = statusFilter === 'ALL' || c.status === statusFilter
      const matchType = typeFilter === 'ALL' || c.case_type === typeFilter
      const matchSearch =
        !q ||
        c.case_code.toLowerCase().includes(q) ||
        c.order_code.toLowerCase().includes(q) ||
        (c.delivery_code?.toLowerCase().includes(q) ?? false) ||
        c.customer_name.toLowerCase().includes(q) ||
        c.customer_phone.includes(q)
      return matchStatus && matchType && matchSearch
    })
  }, [cases, statusFilter, typeFilter, searchKeyword])

  useEffect(() => {
    if (filteredCases.length > 0 && !filteredCases.some((c) => c.id === selectedCaseId)) {
      setSelectedCaseId(filteredCases[0].id)
    }
  }, [filteredCases, selectedCaseId])

  const activeCase: AdminSupportCaseRecord | null = useMemo(
    () => filteredCases.find((c) => c.id === selectedCaseId) ?? filteredCases[0] ?? null,
    [filteredCases, selectedCaseId],
  )

  useEffect(() => {
    if (activeCase) {
      setCaseBankBin(activeCase.refund_bank_bin ?? '970436')
      setCaseAccountNo(activeCase.refund_account_no ?? '')
      setCaseAccountName(activeCase.refund_account_name ?? '')
      if (
        activeCase.case_type === 'DELIVERY_FAILED' &&
        (activeCase.reason_code === 'CARRIER_FAULT' ||
          activeCase.reason_code === 'KITCHEN_FAULT' ||
          activeCase.reason_code === 'CUSTOMER_ABSENT')
      ) {
        setFailedReason(activeCase.reason_code)
      } else {
        setFailedReason(null)
      }
      setResolutionNote('')
    }
  }, [
    activeCase?.id,
    activeCase?.case_type,
    activeCase?.reason_code,
    activeCase?.refund_bank_bin,
    activeCase?.refund_account_no,
    activeCase?.refund_account_name,
  ])

  const filteredConsultations = useMemo(() => {
    const q = searchKeyword.trim().toLowerCase()
    return consultations.filter((t) => {
      const matchStatus = consStatusFilter === 'ALL' || t.status === consStatusFilter
      const matchSearch =
        !q ||
        t.ticket_code.toLowerCase().includes(q) ||
        t.topic.toLowerCase().includes(q) ||
        t.question.toLowerCase().includes(q)
      return matchStatus && matchSearch
    })
  }, [consultations, consStatusFilter, searchKeyword])

  useEffect(() => {
    if (
      filteredConsultations.length > 0 &&
      !filteredConsultations.some((t) => t.id === selectedTicketId)
    ) {
      setSelectedTicketId(filteredConsultations[0].id)
    }
  }, [filteredConsultations, selectedTicketId])

  const activeTicket = useMemo(
    () =>
      filteredConsultations.find((t) => t.id === selectedTicketId) ??
      filteredConsultations[0] ??
      null,
    [filteredConsultations, selectedTicketId],
  )

  useEffect(() => {
    setReplyText(activeTicket?.reply ?? '')
  }, [activeTicket?.id])

  const handleSaveCaseBank = async () => {
    if (!activeCase) return
    if (!caseBankBin || !caseAccountNo.trim() || !caseAccountName.trim()) {
      message.warning('Vui lòng nhập đủ ngân hàng, số tài khoản và tên chủ tài khoản.')
      return
    }
    try {
      await updateBankMutation.mutateAsync({
        support_case_id: activeCase.id,
        refund_bank_bin: caseBankBin,
        refund_account_no: caseAccountNo.trim(),
        refund_account_name: caseAccountName.trim().toUpperCase(),
      })
      message.success(
        `Đã cập nhật tài khoản nhận hoàn cho hồ sơ ${formatShortCode(activeCase.case_code)}.`,
      )
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể cập nhật tài khoản nhận hoàn')
    }
  }

  const handleResolveCase = async (
    decision: 'ACCEPT_REFUND' | 'RESOLVE_NO_REFUND' | 'REJECT_COMPLAINT',
    overrideNote?: string,
  ) => {
    if (!activeCase) return
    if (activeCase.case_type === 'DELIVERY_FAILED' && !failedReason) {
      message.warning('Vui lòng xác minh và chọn nguyên nhân giao thất bại trước khi xử lý.')
      return
    }
    const effectiveNote = (overrideNote ?? resolutionNote).trim()
    if (decision === 'REJECT_COMPLAINT' && effectiveNote.length < 5) {
      message.warning('Vui lòng nhập lý do từ chối khiếu nại tối thiểu 5 ký tự để gửi cho khách hàng.')
      return
    }
    try {
      await resolveCaseMutation.mutateAsync({
        support_case_id: activeCase.id,
        decision,
        delivery_failed_reason:
          activeCase.case_type === 'DELIVERY_FAILED' ? (failedReason ?? undefined) : undefined,
        note: effectiveNote || undefined,
        refund_bank_bin:
          decision === 'ACCEPT_REFUND' ? caseBankBin || activeCase.refund_bank_bin || undefined : undefined,
        refund_account_no:
          decision === 'ACCEPT_REFUND'
            ? caseAccountNo.trim() || activeCase.refund_account_no || undefined
            : undefined,
        refund_account_name:
          decision === 'ACCEPT_REFUND'
            ? caseAccountName.trim().toUpperCase() || activeCase.refund_account_name || undefined
            : undefined,
      })
      if (decision === 'ACCEPT_REFUND') {
        message.success(
          `Đã chấp nhận ${formatShortCode(activeCase.case_code)} và tạo lệnh hoàn tiền chờ Quản trị viên duyệt.`,
        )
      } else if (decision === 'RESOLVE_NO_REFUND') {
        message.success(
          `Đã đóng hồ sơ ${formatShortCode(activeCase.case_code)} (không phát sinh hoàn tiền).`,
        )
      } else {
        message.info(
          `Đã từ chối khiếu nại ${formatShortCode(activeCase.case_code)} và gửi lý do tới khách hàng.`,
        )
        setRejectModalOpen(false)
        setRejectReason('')
      }
      setResolutionNote('')
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể xử lý yêu cầu hỗ trợ')
    }
  }

  const openRejectComplaintModal = () => {
    setRejectReason(resolutionNote.trim())
    setRejectModalOpen(true)
  }

  const handleSendConsultationReply = async () => {
    if (!activeTicket) return
    const trimmed = replyText.trim()
    if (trimmed.length < 5) {
      message.warning('Vui lòng nhập nội dung phản hồi tối thiểu 5 ký tự.')
      return
    }
    try {
      await replyConsultationMutation.mutateAsync({
        ticket_id: activeTicket.id,
        reply: trimmed,
      })
      setReplyText('')
      message.success(`Đã gửi phản hồi cho câu hỏi ${activeTicket.ticket_code}.`)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể gửi phản hồi')
    }
  }

  const openCasesCount = cases.filter((c) => c.status === 'OPEN').length
  const openConsCount = consultations.filter((t) => t.status === 'OPEN').length
  const hasCaseFilters =
    statusFilter !== 'ALL' || typeFilter !== 'ALL' || Boolean(searchKeyword.trim())

  return (
    <QueryStateBoundary
      isLoading={casesQuery.isLoading}
      isError={casesQuery.isError}
      error={casesQuery.error}
      onRetry={() => void casesQuery.refetch()}
      isEmpty={!casesQuery.data}
      emptyTitle="Chưa có dữ liệu hỗ trợ khách hàng"
      loadingSkeleton={
        <div className="ec-card" style={{ padding: 20 }}>
          <Skeleton active paragraph={{ rows: 6 }} />
        </div>
      }
    >
      <Tabs
        items={[
          {
            key: 'cases',
            label: `Sự cố & Khiếu nại (${openCasesCount} đang mở)`,
            children: (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                  <div className="ec-filter-row">
                    {(
                      [
                        { key: 'ALL', label: `Tất cả (${cases.length})` },
                        { key: 'OPEN', label: `Đang mở (${openCasesCount})` },
                        {
                          key: 'RESOLVED',
                          label: `Đã xử lý (${cases.filter((c) => c.status === 'RESOLVED').length})`,
                        },
                        {
                          key: 'REJECTED',
                          label: `Từ chối (${cases.filter((c) => c.status === 'REJECTED').length})`,
                        },
                      ] as const
                    ).map((f) => (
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

                  <div className="ec-filter-row">
                    {(
                      [
                        { key: 'ALL', label: 'Mọi phân loại' },
                        { key: 'COMPLAINT', label: 'Khiếu nại món' },
                        { key: 'SHORTAGE', label: 'Thiếu hộp' },
                        { key: 'DELIVERY_FAILED', label: 'Giao thất bại' },
                        { key: 'CANCEL_ADJUST', label: 'Hủy cả đơn' },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.key}
                        type="button"
                        className={`ec-filter-chip${typeFilter === t.key ? ' is-active' : ''}`}
                        onClick={() => setTypeFilter(t.key)}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredCases.length === 0 ? (
                  <div className="ec-card" style={{ padding: 36, textAlign: 'center' }}>
                    <Empty
                      image={Empty.PRESENTED_IMAGE_SIMPLE}
                      description="Không có hồ sơ sự cố khớp bộ lọc hiện tại"
                    >
                      {hasCaseFilters && (
                        <Button
                          size="small"
                          onClick={() => {
                            setStatusFilter('ALL')
                            setTypeFilter('ALL')
                            clearSearch()
                          }}
                        >
                          Xóa bộ lọc
                        </Button>
                      )}
                    </Empty>
                  </div>
                ) : (
                  <div className="ec-split-pane">
                    {/* Left: Support Cases Queue */}
                    <div className="ec-queue-list">
                      {filteredCases.map((c) => {
                        const slaDanger = c.status === 'OPEN' && c.sla_hours_elapsed >= 36
                        return (
                          <article
                            key={c.id}
                            className={`ec-queue-item${activeCase?.id === c.id ? ' is-selected' : ''}`}
                            onClick={() => setSelectedCaseId(c.id)}
                          >
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 8,
                              }}
                            >
                              <strong className="tabular-nums" title={c.case_code}>
                                {formatShortCode(c.case_code)}
                              </strong>
                              <div style={{ display: 'inline-flex', gap: 6 }}>
                                <StatusChip
                                  label={CASE_TYPE_LABEL[c.case_type]}
                                  tone={
                                    c.case_type === 'DELIVERY_FAILED' || c.case_type === 'SHORTAGE'
                                      ? 'orange'
                                      : 'info'
                                  }
                                />
                                <StatusChip status={c.status} />
                              </div>
                            </div>

                            <div style={{ fontSize: 13, fontWeight: 600 }}>
                              {c.customer_name} ·{' '}
                              <span className="tabular-nums" title={c.order_code}>
                                {formatShortCode(c.order_code)}
                              </span>
                            </div>

                            <div
                              className="ec-meta-text"
                              style={{
                                display: '-webkit-box',
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: 'vertical',
                                overflow: 'hidden',
                              }}
                            >
                              {c.description}
                            </div>

                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                fontSize: 12,
                              }}
                            >
                              <span
                                className="tabular-nums"
                                style={{
                                  color: slaDanger
                                    ? 'var(--ec-danger)'
                                    : 'var(--ec-text-secondary)',
                                  fontWeight: slaDanger ? 700 : 500,
                                }}
                              >
                                SLA 48h: {c.sla_hours_elapsed}h / 48h
                              </span>
                              <strong
                                className="tabular-nums"
                                style={{ color: 'var(--ec-primary)' }}
                              >
                                Dự kiến hoàn {formatVnd(c.estimated_refund_amount)}
                              </strong>
                            </div>
                          </article>
                        )
                      })}
                    </div>

                    {/* Right: Case Detail & P6 Resolution */}
                    {activeCase && (
                      <section
                        className="ec-card"
                        style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            gap: 10,
                            flexWrap: 'wrap',
                          }}
                        >
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <h2 className="ec-section-title tabular-nums" title={activeCase.case_code}>
                                {formatShortCode(activeCase.case_code)}
                              </h2>
                              <StatusChip
                                label={CASE_TYPE_LABEL[activeCase.case_type]}
                                tone="info"
                              />
                              <StatusChip status={activeCase.status} />
                            </div>
                            <div className="ec-meta-text tabular-nums" style={{ marginTop: 4 }}>
                              Đơn {formatShortCode(activeCase.order_code)}
                              {activeCase.delivery_code
                                ? ` · Túi ${formatShortCode(activeCase.delivery_code)}`
                                : ''}{' '}
                              · Tạo lúc {formatDateTimeVn(activeCase.created_at)}
                            </div>
                          </div>

                          <StatusChip
                            label={`SLA: ${activeCase.sla_hours_elapsed}h / 48h`}
                            tone={
                              activeCase.sla_hours_elapsed >= 36
                                ? 'danger'
                                : activeCase.sla_hours_elapsed >= 24
                                  ? 'warning'
                                  : 'brand'
                            }
                          />
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          <div className="ec-check-row">
                            <span className="ec-meta-text">Khách hàng</span>
                            <span>
                              <strong>{activeCase.customer_name}</strong> ·{' '}
                              <span className="tabular-nums">{activeCase.customer_phone}</span>
                            </span>
                          </div>
                          {activeCase.reason_code && (
                            <div className="ec-check-row">
                              <span className="ec-meta-text">Lý do ghi nhận</span>
                              <strong>
                                {REASON_CODE_LABEL[activeCase.reason_code] ??
                                  activeCase.reason_code}
                              </strong>
                            </div>
                          )}
                          <div className="ec-check-row">
                            <span className="ec-meta-text">Tài khoản nhận hoàn</span>
                            <span className="tabular-nums">
                              {activeCase.refund_bank_bin
                                ? `${activeCase.refund_bank_bin} · ${maskBankAccountNo(activeCase.refund_account_no, canViewFullBank)} · ${activeCase.refund_account_name}`
                                : 'Chưa cung cấp'}
                            </span>
                          </div>
                          <div className="ec-check-row">
                            <span className="ec-meta-text">Số tiền hoàn dự kiến</span>
                            <strong className="tabular-nums" style={{ color: 'var(--ec-primary)' }}>
                              {formatVnd(activeCase.estimated_refund_amount)}
                            </strong>
                          </div>
                        </div>

                        <div
                          style={{
                            padding: '12px 14px',
                            borderRadius: 10,
                            backgroundColor: 'var(--ec-surface-low)',
                            fontSize: 13.5,
                            lineHeight: '21px',
                          }}
                        >
                          {activeCase.description}
                        </div>

                        {activeCase.items.length > 0 && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            <div style={{ fontSize: 13, fontWeight: 700 }}>
                              Hạng mục bị ảnh hưởng ({activeCase.items.length})
                            </div>
                            {activeCase.items.map((item) => (
                              <div key={item.id} className="ec-check-row">
                                <span>
                                  {item.item_name} ×{' '}
                                  <strong className="tabular-nums">{item.quantity}</strong>
                                </span>
                                <strong className="tabular-nums">
                                  {formatVnd(item.unit_price * item.quantity)}
                                </strong>
                              </div>
                            ))}
                          </div>
                        )}

                        {activeCase.image_url && (
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>
                              Ảnh bằng chứng khách hàng đính kèm
                            </div>
                            <Image
                              src={activeCase.image_url}
                              alt="Ảnh bằng chứng khiếu nại"
                              width={180}
                              height={120}
                              style={{ objectFit: 'cover', borderRadius: 10 }}
                            />
                          </div>
                        )}

                        {/* Resolution Controls (CSKH only, OPEN & no active refund) */}
                        {activeCase.status === 'OPEN' && !activeCase.has_active_refund && (
                          <div
                            style={{
                              borderTop: '1px solid var(--ec-border)',
                              paddingTop: 14,
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 12,
                            }}
                          >
                            {activeCase.case_type === 'DELIVERY_FAILED' && (
                              <div>
                                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>
                                  Xác định nguyên nhân giao thất bại (bắt buộc) *
                                </div>
                                <Radio.Group
                                  value={failedReason ?? undefined}
                                  disabled={!canHandleSupport}
                                  onChange={(e) => setFailedReason(e.target.value)}
                                  style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
                                >
                                  <Radio value="CARRIER_FAULT">
                                    Lỗi đối tác vận chuyển — Hoàn 100% lần giao + phí giao
                                  </Radio>
                                  <Radio value="KITCHEN_FAULT">
                                    Lỗi bếp trung tâm — Hoàn 100% lần giao + phí giao
                                  </Radio>
                                  <Radio value="CUSTOMER_ABSENT">
                                    Khách không nghe máy / vắng mặt — Đóng hồ sơ không hoàn tiền
                                  </Radio>
                                </Radio.Group>
                                {!failedReason && (
                                  <div
                                    className="ec-meta-text"
                                    style={{ marginTop: 6, color: 'var(--ec-warning)', fontWeight: 600 }}
                                  >
                                    Chưa chọn nguyên nhân — vui lòng liên hệ xác minh rồi chọn 1
                                    trong 3 phương án trên để mở nút xử lý.
                                  </div>
                                )}
                              </div>
                            )}

                            {!activeCase.refund_account_no && (
                              <div
                                style={{
                                  padding: 12,
                                  borderRadius: 10,
                                  backgroundColor: 'var(--ec-warning-soft)',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: 8,
                                }}
                              >
                                <div style={{ fontSize: 12.5, fontWeight: 700, color: '#9A5B00' }}>
                                  Hồ sơ chưa có tài khoản nhận hoàn — nhập thông tin khách cung cấp
                                  trước khi tạo lệnh hoàn tiền
                                </div>
                                <Select
                                  value={caseBankBin}
                                  onChange={(val: string) => setCaseBankBin(val)}
                                  options={VIETNAM_BANKS.map((b) => ({
                                    value: b.bank_bin,
                                    label: b.label,
                                  }))}
                                  disabled={!canHandleSupport}
                                />
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                                  <Input
                                    className="tabular-nums"
                                    value={caseAccountNo}
                                    onChange={(e) => setCaseAccountNo(e.target.value)}
                                    placeholder="Số tài khoản ngân hàng"
                                    disabled={!canHandleSupport}
                                  />
                                  <Input
                                    value={caseAccountName}
                                    onChange={(e) =>
                                      setCaseAccountName(e.target.value.toUpperCase())
                                    }
                                    placeholder="TÊN CHỦ TÀI KHOẢN"
                                    disabled={!canHandleSupport}
                                  />
                                </div>
                                <div>
                                  <Button
                                    size="small"
                                    disabled={
                                      !canHandleSupport ||
                                      !caseAccountNo.trim() ||
                                      !caseAccountName.trim()
                                    }
                                    loading={updateBankMutation.isPending}
                                    onClick={() => void handleSaveCaseBank()}
                                  >
                                    Lưu tài khoản nhận hoàn
                                  </Button>
                                </div>
                              </div>
                            )}

                            <Input.TextArea
                              rows={2}
                              value={resolutionNote}
                              onChange={(e) => setResolutionNote(e.target.value)}
                              placeholder="Ghi chú xác minh của CSKH..."
                              disabled={!canHandleSupport}
                            />

                            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                              {activeCase.case_type === 'DELIVERY_FAILED' &&
                              failedReason === 'CUSTOMER_ABSENT' ? (
                                <Tooltip
                                  title={
                                    !canHandleSupport
                                      ? 'Chỉ nhân viên CSKH được phép xử lý hồ sơ hỗ trợ'
                                      : undefined
                                  }
                                >
                                  <span>
                                    <Button
                                      type="primary"
                                      disabled={!canHandleSupport}
                                      loading={resolveCaseMutation.isPending}
                                      onClick={() => void handleResolveCase('RESOLVE_NO_REFUND')}
                                    >
                                      Đóng hồ sơ (Không hoàn tiền)
                                    </Button>
                                  </span>
                                </Tooltip>
                              ) : (
                                <Tooltip
                                  title={
                                    !canHandleSupport
                                      ? 'Chỉ nhân viên CSKH được phép xử lý hồ sơ hỗ trợ'
                                      : activeCase.case_type === 'DELIVERY_FAILED' && !failedReason
                                        ? 'Vui lòng chọn nguyên nhân giao thất bại trước khi tạo lệnh hoàn tiền'
                                        : !(
                                              caseAccountNo.trim() &&
                                              caseAccountName.trim() &&
                                              caseBankBin
                                            )
                                          ? 'Cần nhập đầy đủ tài khoản nhận hoàn trước khi tạo lệnh chi hoàn'
                                          : undefined
                                  }
                                >
                                  <span>
                                    <Button
                                      type="primary"
                                      disabled={
                                        !canHandleSupport ||
                                        (activeCase.case_type === 'DELIVERY_FAILED' &&
                                          !failedReason) ||
                                        !(
                                          caseBankBin &&
                                          caseAccountNo.trim() &&
                                          caseAccountName.trim()
                                        )
                                      }
                                      loading={resolveCaseMutation.isPending}
                                      onClick={() => void handleResolveCase('ACCEPT_REFUND')}
                                    >
                                      Chấp nhận &amp; Tạo lệnh hoàn tiền (
                                      {formatVnd(activeCase.estimated_refund_amount)})
                                    </Button>
                                  </span>
                                </Tooltip>
                              )}

                              {activeCase.case_type === 'COMPLAINT' && (
                                <Tooltip
                                  title={
                                    !canHandleSupport
                                      ? 'Chỉ nhân viên CSKH được phép từ chối khiếu nại'
                                      : undefined
                                  }
                                >
                                  <span>
                                    <Button
                                      danger
                                      disabled={!canHandleSupport}
                                      loading={resolveCaseMutation.isPending}
                                      onClick={openRejectComplaintModal}
                                    >
                                      Từ chối khiếu nại
                                    </Button>
                                  </span>
                                </Tooltip>
                              )}
                            </div>
                          </div>
                        )}

                        {activeCase.status === 'OPEN' && activeCase.has_active_refund && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            <div
                              style={{
                                padding: '10px 14px',
                                borderRadius: 10,
                                backgroundColor: 'var(--ec-primary-soft)',
                                color: 'var(--ec-primary)',
                                fontSize: 13,
                                fontWeight: 600,
                              }}
                            >
                              Đã có lệnh hoàn tiền đang hoạt động cho hồ sơ này — Quản trị viên sẽ
                              duyệt chi tại màn hình Duyệt hoàn tiền (không tạo lệnh trùng).
                            </div>
                            {activeCase.case_type === 'COMPLAINT' && (
                              <div>
                                <Tooltip
                                  title={
                                    !canHandleSupport
                                      ? 'Chỉ nhân viên CSKH được phép từ chối khiếu nại'
                                      : undefined
                                  }
                                >
                                  <span>
                                    <Button
                                      danger
                                      size="small"
                                      disabled={!canHandleSupport}
                                      loading={resolveCaseMutation.isPending}
                                      onClick={openRejectComplaintModal}
                                    >
                                      Từ chối khiếu nại &amp; Hủy lệnh hoàn chờ
                                    </Button>
                                  </span>
                                </Tooltip>
                              </div>
                            )}
                          </div>
                        )}
                      </section>
                    )}
                  </div>
                )}
              </div>
            ),
          },
          {
            key: 'consultations',
            label: `Câu hỏi tư vấn (${openConsCount} chờ trả lời)`,
            children: (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="ec-filter-row">
                  {(
                    [
                      { key: 'ALL', label: `Tất cả (${consultations.length})` },
                      { key: 'OPEN', label: `Chờ phản hồi (${openConsCount})` },
                      {
                        key: 'ANSWERED',
                        label: `Đã phản hồi (${consultations.length - openConsCount})`,
                      },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      className={`ec-filter-chip${consStatusFilter === f.key ? ' is-active' : ''}`}
                      onClick={() => setConsStatusFilter(f.key)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {filteredConsultations.length === 0 ? (
                  <div className="ec-card" style={{ padding: 36, textAlign: 'center' }}>
                    <Empty description="Không có câu hỏi tư vấn nào khớp bộ lọc." />
                  </div>
                ) : (
                  <div className="ec-split-pane">
                    <div className="ec-queue-list">
                      {filteredConsultations.map((t) => (
                        <article
                          key={t.id}
                          className={`ec-queue-item${activeTicket?.id === t.id ? ' is-selected' : ''}`}
                          onClick={() => {
                            setSelectedTicketId(t.id)
                            setReplyText(t.reply ?? '')
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 8,
                            }}
                          >
                            <strong className="tabular-nums">{t.ticket_code}</strong>
                            <StatusChip
                              label={t.status === 'ANSWERED' ? 'Đã phản hồi' : 'Chờ phản hồi'}
                              tone={t.status === 'ANSWERED' ? 'success' : 'warning'}
                            />
                          </div>
                          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ec-primary)' }}>
                            {t.topic}
                          </div>
                          <div className="ec-meta-text">{t.question}</div>
                        </article>
                      ))}
                    </div>

                    {activeTicket && (
                      <section
                        className="ec-card"
                        style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <div>
                            <h2 className="ec-section-title tabular-nums">
                              {activeTicket.ticket_code}
                            </h2>
                            <div className="ec-meta-text tabular-nums">
                              {activeTicket.topic} · Gửi lúc{' '}
                              {formatDateTimeVn(activeTicket.created_at)}
                            </div>
                          </div>
                          <StatusChip
                            label={
                              activeTicket.status === 'ANSWERED' ? 'Đã phản hồi' : 'Chờ phản hồi'
                            }
                            tone={activeTicket.status === 'ANSWERED' ? 'success' : 'warning'}
                          />
                        </div>

                        <div
                          style={{
                            padding: '14px 16px',
                            borderRadius: 12,
                            backgroundColor: 'var(--ec-surface-low)',
                            fontSize: 14,
                            lineHeight: '22px',
                          }}
                        >
                          {activeTicket.question}
                        </div>

                        {activeTicket.reply && (
                          <div
                            style={{
                              padding: '14px 16px',
                              borderRadius: 12,
                              backgroundColor: '#eef6f0',
                              border: '1px solid #cce3d4',
                              fontSize: 13.5,
                              lineHeight: '21px',
                            }}
                          >
                            <div
                              style={{ fontWeight: 700, color: 'var(--ec-primary)', marginBottom: 4 }}
                            >
                              Phản hồi đã gửi
                              {activeTicket.replied_at
                                ? ` · ${formatDateTimeVn(activeTicket.replied_at)}`
                                : ''}
                            </div>
                            {activeTicket.reply}
                          </div>
                        )}

                        <Input.TextArea
                          rows={4}
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder="Nhập nội dung tư vấn / giải đáp gửi cho khách hàng..."
                          disabled={!canHandleSupport}
                        />

                        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                          <Tooltip
                            title={
                              !canHandleSupport
                                ? 'Chỉ nhân viên CSKH được phép trả lời câu hỏi tư vấn'
                                : undefined
                            }
                          >
                            <span>
                              <Button
                                type="primary"
                                disabled={!canHandleSupport || replyText.trim().length < 5}
                                loading={replyConsultationMutation.isPending}
                                onClick={() => void handleSendConsultationReply()}
                              >
                                {activeTicket.reply
                                  ? 'Cập nhật phản hồi'
                                  : 'Gửi phản hồi cho khách'}
                              </Button>
                            </span>
                          </Tooltip>
                        </div>
                      </section>
                    )}
                  </div>
                )}
              </div>
            ),
          },
        ]}
      />

      <Modal
        title={`Xác nhận từ chối khiếu nại · ${activeCase?.case_code ?? ''}`}
        open={rejectModalOpen}
        onCancel={() => setRejectModalOpen(false)}
        onOk={() => void handleResolveCase('REJECT_COMPLAINT', rejectReason)}
        okText="Xác nhận từ chối & Gửi khách"
        cancelText="Hủy"
        okButtonProps={{ danger: true, disabled: rejectReason.trim().length < 5 }}
        confirmLoading={resolveCaseMutation.isPending}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 8 }}>
          <div className="ec-meta-text">
            Khách hàng: <strong>{activeCase?.customer_name}</strong> · Đơn{' '}
            <strong className="tabular-nums">{formatShortCode(activeCase?.order_code)}</strong>
          </div>
          {activeCase?.has_active_refund && (
            <div
              style={{
                padding: '8px 12px',
                borderRadius: 10,
                backgroundColor: 'var(--ec-danger-soft)',
                color: 'var(--ec-danger)',
                fontSize: 12.5,
                fontWeight: 600,
              }}
            >
              Lệnh hoàn tiền đang chờ gắn với khiếu nại này cũng sẽ bị hủy.
            </div>
          )}
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
              Lý do từ chối gửi tới khách hàng (bắt buộc, tối thiểu 5 ký tự) *
            </div>
            <Input.TextArea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="VD: Ảnh bằng chứng không khớp món trong túi giao hoặc quá hạn 5 ngày khiếu nại..."
            />
          </div>
        </div>
      </Modal>
    </QueryStateBoundary>
  )
}
