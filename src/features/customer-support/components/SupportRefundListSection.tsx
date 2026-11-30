import { useMemo, useState } from 'react'
import { App as AntdApp, Button, Empty, Input, Modal, Select, Skeleton } from 'antd'
import { QueryStateBoundary, StatusChip } from '../../../shared/ui'
import {
  formatDateTimeVn,
  formatVnd,
  maskAccountNumber,
} from '../../../shared/utils/format'
import {
  useBankOptions,
  useSubmitRefundAccount,
  useSupportCases,
} from '../hooks'
import type { Refund, SupportCaseDetail, SupportCaseType } from '../types'

const CASE_TYPE_LABEL: Record<SupportCaseType, string> = {
  SHORTAGE: 'Thiếu hộp đóng gói',
  COMPLAINT: 'Khiếu nại món ăn',
  DELIVERY_FAILED: 'Giao thất bại',
  CANCEL_ADJUST: 'Hủy cả đơn hàng',
}

type CaseFilter = 'ALL' | 'OPEN' | 'RESOLVED' | 'REJECTED'

export function SupportRefundListSection() {
  const { message } = AntdApp.useApp()
  const casesQuery = useSupportCases()
  const submitAccountMutation = useSubmitRefundAccount()
  const banks = useBankOptions()

  const cases = casesQuery.data ?? []

  const [filter, setFilter] = useState<CaseFilter>('ALL')
  const [accountTargetCaseId, setAccountTargetCaseId] = useState<string | null>(null)
  const [bankBin, setBankBin] = useState<string>('970436')
  const [accountNo, setAccountNo] = useState<string>('')
  const [accountName, setAccountName] = useState<string>('')
  const [receiptModal, setReceiptModal] = useState<{
    supportCase: SupportCaseDetail
    refund: Refund
  } | null>(null)

  const caseNeedingAccount = useMemo(() => {
    if (accountTargetCaseId) {
      return cases.find((c) => c.id === accountTargetCaseId) ?? null
    }
    return (
      cases.find((c) => {
        if (c.status !== 'OPEN') return false
        const latestRefund = c.refunds[0]
        const missingBank = !c.refund_account_no && c.estimated_refund_amount > 0
        const failedRefund = latestRefund?.status === 'FAILED'
        return missingBank || failedRefund
      }) ?? null
    )
  }, [cases, accountTargetCaseId])

  const filteredCases = useMemo(() => {
    if (filter === 'ALL') return cases
    return cases.filter((c) => c.status === filter)
  }, [cases, filter])

  const bankNameByBin = (bin: string | null) => {
    if (!bin) return '—'
    return banks.find((b) => b.bank_bin === bin)?.short_name ?? bin
  }

  const handleSaveBankAccount = async () => {
    if (!caseNeedingAccount) return
    if (!bankBin || !accountNo.trim() || !accountName.trim()) {
      message.warning('Vui lòng điền đủ ngân hàng, số tài khoản và tên chủ tài khoản.')
      return
    }
    try {
      await submitAccountMutation.mutateAsync({
        support_case_id: caseNeedingAccount.id,
        refund_bank_bin: bankBin,
        refund_account_no: accountNo,
        refund_account_name: accountName,
      })
      message.success('Đã lưu tài khoản nhận hoàn tiền! Yêu cầu đã chuyển CSKH duyệt.')
      setAccountNo('')
      setAccountName('')
      setAccountTargetCaseId(null)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể lưu tài khoản')
    }
  }

  return (
    <QueryStateBoundary
      isLoading={casesQuery.isLoading}
      isError={casesQuery.isError}
      error={casesQuery.error}
      onRetry={() => void casesQuery.refetch()}
      isEmpty={cases.length === 0}
      emptyTitle="Chưa có yêu cầu hỗ trợ hoặc hoàn tiền"
      emptyDescription="Mọi yêu cầu khiếu nại, báo thiếu hộp hoặc hoàn tiền của bạn sẽ hiển thị minh bạch tại đây."
      loadingSkeleton={
        <div className="ec-support-card">
          <Skeleton active paragraph={{ rows: 5 }} />
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* Action Banner for Missing / Failed Bank Account (Figma C7 Top Card) */}
        {caseNeedingAccount && (
          <section className="ec-refund-action-banner">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <span style={{ fontSize: 15, fontWeight: 700, color: '#9A5B00' }}>
                Cần nhập tài khoản để hoàn{' '}
                <span className="tabular-nums">
                  {formatVnd(caseNeedingAccount.estimated_refund_amount)}
                </span>
              </span>
              <StatusChip
                label={caseNeedingAccount.case_code}
                tone="orange"
              />
            </div>

            <p style={{ margin: 0, fontSize: 13, color: 'var(--ec-text-variant)' }}>
              {caseNeedingAccount.refunds[0]?.status === 'FAILED'
                ? `Lệnh chi trước đó thất bại: ${caseNeedingAccount.refunds[0].failure_reason}`
                : `${CASE_TYPE_LABEL[caseNeedingAccount.case_type]} (${caseNeedingAccount.delivery_code ?? caseNeedingAccount.order_code}). Nhập tài khoản ngân hàng để hệ thống tạo lệnh chi hoàn tiền.`}
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <Select
                size="large"
                value={bankBin}
                onChange={(val: string) => setBankBin(val)}
                options={banks.map((b) => ({ value: b.bank_bin, label: b.label }))}
                placeholder="Chọn ngân hàng"
              />
              <div className="ec-grid-2">
                <Input
                  size="large"
                  className="tabular-nums"
                  value={accountNo}
                  onChange={(e) => setAccountNo(e.target.value)}
                  placeholder="Số tài khoản ngân hàng"
                />
                <Input
                  size="large"
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value.toUpperCase())}
                  placeholder="TÊN CHỦ TÀI KHOẢN (KHÔNG DẤU)"
                />
              </div>
              <Button
                type="primary"
                size="large"
                loading={submitAccountMutation.isPending}
                onClick={() => void handleSaveBankAccount()}
              >
                Lưu tài khoản nhận hoàn
              </Button>
            </div>
          </section>
        )}

        {/* Filter Chips */}
        <div className="ec-filter-row" role="tablist" aria-label="Lọc yêu cầu hỗ trợ">
          {(
            [
              ['ALL', `Tất cả (${cases.length})`],
              ['OPEN', 'Đang xử lý'],
              ['RESOLVED', 'Đã xong'],
              ['REJECTED', 'Từ chối'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              className={`ec-filter-chip${filter === key ? ' is-active' : ''}`}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Support Case & Refund Progress Cards */}
        {filteredCases.length === 0 ? (
          <div className="ec-support-card" style={{ padding: '32px 20px', textAlign: 'center' }}>
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                <span className="ec-meta-text">
                  Không có yêu cầu hỗ trợ nào thuộc trạng thái đang lọc.
                </span>
              }
            >
              <Button type="default" onClick={() => setFilter('ALL')}>
                Xem tất cả yêu cầu
              </Button>
            </Empty>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {filteredCases.map((item) => {
            const latestRefund = item.refunds[0] ?? null
            const refundStatus = latestRefund?.status ?? null

            return (
              <article key={item.id} className="ec-support-card">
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
                    <span style={{ fontSize: 15, fontWeight: 700 }}>
                      {CASE_TYPE_LABEL[item.case_type]}
                    </span>
                    <span className="ec-meta-text tabular-nums">{item.case_code}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <StatusChip status={item.status} />
                    {refundStatus && <StatusChip status={refundStatus} />}
                  </div>
                </div>

                <div className="ec-meta-text tabular-nums">
                  Đơn <strong>{item.order_code}</strong>
                  {item.delivery_code ? ` · Lần giao ${item.delivery_code}` : ''} · Tạo lúc{' '}
                  {formatDateTimeVn(item.created_at)}
                </div>

                <p style={{ margin: 0, fontSize: 13, color: 'var(--ec-text-variant)' }}>
                  {item.description}
                </p>

                {/* Refund Summary Row */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    flexWrap: 'wrap',
                    paddingTop: 10,
                    borderTop: '1px solid var(--ec-storefront-border)',
                  }}
                >
                  <div>
                    <div className="ec-meta-text">Số tiền hoàn</div>
                    <div
                      className="tabular-nums"
                      style={{ fontSize: 18, fontWeight: 700, color: 'var(--ec-primary)' }}
                    >
                      {formatVnd(latestRefund?.amount ?? item.estimated_refund_amount)}
                    </div>
                  </div>

                  {item.refund_account_no ? (
                    <div style={{ textAlign: 'right' }}>
                      <div className="ec-meta-text">Tài khoản nhận hoàn (đã che)</div>
                      <div className="tabular-nums" style={{ fontSize: 13, fontWeight: 600 }}>
                        {bankNameByBin(item.refund_bank_bin)} ·{' '}
                        {maskAccountNumber(item.refund_account_no)}
                      </div>
                    </div>
                  ) : (
                    <StatusChip label="Chưa có tài khoản nhận hoàn" tone="warning" />
                  )}
                </div>

                {/* Progress Timeline (PENDING -> PROCESSING -> SUCCEEDED / FAILED) */}
                {latestRefund && (
                  <div className="ec-refund-timeline">
                    <div className="ec-refund-step">
                      <span className="ec-refund-dot is-done" />
                      <span>
                        Đã tạo mã hoàn tiền{' '}
                        <strong className="tabular-nums">{latestRefund.refund_code}</strong>
                      </span>
                    </div>
                    <div className="ec-refund-step">
                      <span
                        className={`ec-refund-dot ${
                          latestRefund.approved_at
                            ? 'is-done'
                            : refundStatus === 'PENDING'
                              ? 'is-active'
                              : ''
                        }`}
                      />
                      <span>
                        {latestRefund.approved_at
                          ? 'CSKH đã duyệt hoàn tiền'
                          : 'Đang chờ CSKH xác minh & duyệt (trong vòng 48 giờ)'}
                      </span>
                    </div>
                    <div className="ec-refund-step">
                      <span
                        className={`ec-refund-dot ${
                          refundStatus === 'SUCCEEDED'
                            ? 'is-done'
                            : refundStatus === 'PROCESSING'
                              ? 'is-active'
                              : refundStatus === 'FAILED'
                                ? 'is-failed'
                                : ''
                        }`}
                      />
                      <span>
                        {refundStatus === 'SUCCEEDED'
                          ? `Đã chuyển khoản thành công (${formatDateTimeVn(latestRefund.refunded_at ?? latestRefund.created_at)})`
                          : refundStatus === 'PROCESSING'
                            ? 'Đang chuyển khoản hoàn tiền về ngân hàng của bạn'
                            : refundStatus === 'FAILED'
                              ? `Chuyển khoản thất bại: ${latestRefund.failure_reason ?? 'Sai thông tin tài khoản'}`
                              : refundStatus === 'CANCELLED'
                                ? 'Yêu cầu hoàn tiền đã bị từ chối'
                                : 'Chờ thực hiện lệnh chuyển khoản'}
                      </span>
                    </div>
                  </div>
                )}

                {/* Action Footer */}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {latestRefund?.status === 'SUCCEEDED' && (
                    <Button
                      size="small"
                      type="default"
                      onClick={() => setReceiptModal({ supportCase: item, refund: latestRefund })}
                    >
                      Xem biên lai hoàn tiền
                    </Button>
                  )}

                  {(latestRefund?.status === 'FAILED' ||
                    (!item.refund_account_no && item.status === 'OPEN')) && (
                    <Button
                      size="small"
                      type="default"
                      onClick={() => {
                        setAccountTargetCaseId(item.id)
                        setBankBin(item.refund_bank_bin ?? '970436')
                        setAccountName(item.refund_account_name ?? '')
                        window.scrollTo({ top: 0, behavior: 'smooth' })
                      }}
                    >
                      {latestRefund?.status === 'FAILED'
                        ? 'Nhập lại tài khoản nhận hoàn'
                        : 'Nhập tài khoản nhận hoàn'}
                    </Button>
                  )}
                </div>
              </article>
            )
          })}
          </div>
        )}

        {/* Refund Receipt Modal */}
        <Modal
          title="Biên lai hoàn tiền điện tử"
          open={Boolean(receiptModal)}
          onCancel={() => setReceiptModal(null)}
          footer={
            <Button type="primary" onClick={() => setReceiptModal(null)}>
              Đóng
            </Button>
          }
        >
          {receiptModal && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 8 }}>
              <div className="ec-summary-row">
                <span className="ec-meta-text">Mã hoàn tiền</span>
                <strong className="tabular-nums">{receiptModal.refund.refund_code}</strong>
              </div>
              <div className="ec-summary-row">
                <span className="ec-meta-text">Mã đơn hàng</span>
                <strong className="tabular-nums">{receiptModal.supportCase.order_code}</strong>
              </div>
              <div className="ec-summary-row">
                <span className="ec-meta-text">Số tiền đã chi</span>
                <strong className="tabular-nums" style={{ color: 'var(--ec-primary)', fontSize: 16 }}>
                  {formatVnd(receiptModal.refund.amount)}
                </strong>
              </div>
              <div className="ec-summary-row">
                <span className="ec-meta-text">Tài khoản nhận (che 4 số cuối)</span>
                <strong className="tabular-nums">
                  {bankNameByBin(receiptModal.refund.bank_bin)} ·{' '}
                  {maskAccountNumber(receiptModal.refund.account_no)}
                </strong>
              </div>
              <div className="ec-summary-row">
                <span className="ec-meta-text">Chủ tài khoản</span>
                <strong>{receiptModal.refund.account_name}</strong>
              </div>
              <div className="ec-summary-row">
                <span className="ec-meta-text">Thời điểm hoàn tất</span>
                <span className="tabular-nums">
                  {formatDateTimeVn(
                    receiptModal.refund.refunded_at ?? receiptModal.refund.created_at,
                  )}
                </span>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </QueryStateBoundary>
  )
}
