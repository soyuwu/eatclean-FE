import { useEffect, useMemo, useState } from 'react'
import {
  App as AntdApp,
  Button,
  DatePicker,
  Input,
  Modal,
  Progress,
  Rate,
  Select,
  Skeleton,
} from 'antd'
import dayjs from 'dayjs'
import { Link, useNavigate, useParams } from 'react-router'
import { QueryStateBoundary, StatusChip } from '../../../shared/ui'
import { formatDateVn, formatKcal, formatVnd } from '../../../shared/utils/format'
import { useAuthSession } from '../../auth-account'
import { useSubmitRefundAccount, useSupportCases } from '../../customer-support/hooks'
import { VIETNAM_BANKS } from '../../customer-support/mock'
import type { SupportCaseDetail } from '../../customer-support/types'
import {
  buildFiveDaySchedule,
  getMinSelectableDeliveryDate,
  isDeliveryDateDisabled,
  persistPlanSelection,
  useMealCatalog,
  useMidnightCountdown,
} from '../../meal-catalog'
import type { MealSlot } from '../../meal-catalog'
import {
  getComplaintDaysRemaining,
  getOrderCancelEligibility,
  isSameDayBeforeMidnight,
  useCancelMyOrder,
  useOrderDetail,
  useSubmitDeliveryReview,
  useUpdateOrderDeliveryDates,
} from '../hooks'
import type { DeliveryDetailItem } from '../types'
import './my-orders.css'

const MEAL_SLOT_LABEL: Record<MealSlot, string> = {
  BREAKFAST: 'Sáng',
  LUNCH: 'Trưa',
  DINNER: 'Tối',
}

export function OrderDetailView() {
  const { orderCode = '' } = useParams<{ orderCode: string }>()
  const navigate = useNavigate()
  const { message } = AntdApp.useApp()
  const { now, remainingText: remainingCountdown } = useMidnightCountdown()
  const sessionQuery = useAuthSession()
  const session = sessionQuery.data ?? null

  const orderQuery = useOrderDetail(orderCode, Boolean(session))
  const supportCasesQuery = useSupportCases(Boolean(session))
  const submitRefundAccountMutation = useSubmitRefundAccount()
  const catalogQuery = useMealCatalog()
  const updateScheduleMutation = useUpdateOrderDeliveryDates(orderCode)
  const submitReviewMutation = useSubmitDeliveryReview(orderCode)
  const cancelOrderMutation = useCancelMyOrder(orderCode)

  const detail = orderQuery.data
  const weeklyMenus = catalogQuery.data?.weekly_menus ?? []

  const [newStartDate, setNewStartDate] = useState<string>('')
  const [reviewTarget, setReviewTarget] = useState<DeliveryDetailItem | null>(null)
  const [reviewRating, setReviewRating] = useState<number>(5)
  const [reviewComment, setReviewComment] = useState<string>('')
  const [trackingTarget, setTrackingTarget] = useState<DeliveryDetailItem | null>(null)
  const [cancelModalOpen, setCancelModalOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelBankBin, setCancelBankBin] = useState('970436')
  const [cancelAccountNo, setCancelAccountNo] = useState('')
  const [cancelAccountName, setCancelAccountName] = useState('')
  const [refundBankTarget, setRefundBankTarget] = useState<SupportCaseDetail | null>(null)
  const [refundBankBin, setRefundBankBin] = useState('970436')
  const [refundAccountNo, setRefundAccountNo] = useState('')
  const [refundAccountName, setRefundAccountName] = useState('')

  const orderCasesNeedingBank = useMemo(() => {
    if (!detail) return []
    return (supportCasesQuery.data ?? []).filter((c) => {
      if (c.order_code !== detail.order.order_code || c.status !== 'OPEN') return false
      const latestRefund = c.refunds[0]
      const missingBank = !c.refund_account_no && c.estimated_refund_amount > 0
      const failedRefund = latestRefund?.status === 'FAILED'
      return missingBank || failedRefund
    })
  }, [detail, supportCasesQuery.data])

  useEffect(() => {
    if (detail?.deliveries[0]) {
      setNewStartDate(detail.deliveries[0].delivery_date)
    }
  }, [detail?.deliveries])

  const canEditSchedule =
    Boolean(detail) &&
    detail!.order.status === 'CONFIRMED' &&
    isSameDayBeforeMidnight(detail!.order.placed_at, now)

  const previewSchedule = useMemo(() => {
    if (!newStartDate || weeklyMenus.length === 0) return []
    return buildFiveDaySchedule(newStartDate, weeklyMenus)
  }, [newStartDate, weeklyMenus])

  const hasUnpublishedScheduleDay = useMemo(
    () => previewSchedule.some((day) => !day.is_menu_published),
    [previewSchedule],
  )

  const handleSaveSchedule = async () => {
    if (!detail || !newStartDate) return
    try {
      await updateScheduleMutation.mutateAsync({
        order_code: detail.order.order_code,
        start_delivery_date: newStartDate,
      })
      message.success('Đã cập nhật lại lịch 5 ngày giao thành công!')
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể cập nhật ngày giao')
    }
  }

  const handleOpenReview = (delivery: DeliveryDetailItem) => {
    setReviewTarget(delivery)
    setReviewRating(delivery.review?.rating ?? 5)
    setReviewComment(delivery.review?.comment ?? '')
  }

  const handleSubmitReview = async () => {
    if (!reviewTarget) return
    try {
      await submitReviewMutation.mutateAsync({
        order_delivery_id: reviewTarget.id,
        rating: reviewRating,
        comment: reviewComment,
      })
      message.success('Cảm ơn bạn đã đánh giá bữa ăn!')
      setReviewTarget(null)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể gửi đánh giá')
    }
  }

  const handleReorder = () => {
    if (!detail) return
    const nextStart = getMinSelectableDeliveryDate(new Date())
    const iso = `${nextStart.getFullYear()}-${String(nextStart.getMonth() + 1).padStart(2, '0')}-${String(nextStart.getDate()).padStart(2, '0')}`
    persistPlanSelection({
      package_id: detail.order.package_id,
      package_code: detail.package_code,
      delivery_zone_id: detail.order.delivery_zone_id,
      start_delivery_date: iso,
      saved_at: new Date().toISOString(),
    })
    navigate(`/cart/customize?package=${encodeURIComponent(detail.package_code)}`)
  }

  const cancelEligibility = detail
    ? getOrderCancelEligibility(detail, now)
    : { canCancel: false, reason: null }

  const handleCancelOrder = () => {
    if (!detail || !cancelEligibility.canCancel) return
    setCancelModalOpen(true)
  }

  const handleConfirmCancelOrder = async () => {
    if (!detail) return
    const hasPartialBank =
      Boolean(cancelAccountNo.trim()) !== Boolean(cancelAccountName.trim())
    if (hasPartialBank) {
      message.warning(
        'Vui lòng nhập đủ cả Số tài khoản và Tên chủ tài khoản (hoặc để trống cả hai để nhập sau ở trang Hỗ trợ).',
      )
      return
    }
    const hasCompleteBank = Boolean(cancelBankBin && cancelAccountNo.trim() && cancelAccountName.trim())
    try {
      await cancelOrderMutation.mutateAsync({
        reason: cancelReason.trim() || undefined,
        refund_bank_bin: hasCompleteBank ? cancelBankBin : undefined,
        refund_account_no: hasCompleteBank ? cancelAccountNo.trim() : undefined,
        refund_account_name: hasCompleteBank ? cancelAccountName.trim().toUpperCase() : undefined,
      })
      message.success(
        hasCompleteBank
          ? 'Đơn hàng đã được hủy và lệnh hoàn tiền 100% đã chuyển sang bộ phận CSKH.'
          : 'Đơn hàng đã được hủy. Vui lòng bổ sung tài khoản nhận hoàn tiền tại mục Hỗ trợ.',
      )
      setCancelModalOpen(false)
      setCancelReason('')
      setCancelAccountNo('')
      setCancelAccountName('')
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể hủy đơn hàng')
    }
  }

  const handleOpenRefundBankModal = (supportCase: SupportCaseDetail) => {
    setRefundBankTarget(supportCase)
    setRefundBankBin(supportCase.refund_bank_bin ?? '970436')
    setRefundAccountNo(supportCase.refund_account_no ?? '')
    setRefundAccountName(supportCase.refund_account_name ?? '')
  }

  const handleSaveOrderRefundBank = async () => {
    if (!refundBankTarget) return
    if (!refundBankBin || !refundAccountNo.trim() || !refundAccountName.trim()) {
      message.warning('Vui lòng điền đủ ngân hàng, số tài khoản và tên chủ tài khoản.')
      return
    }
    try {
      await submitRefundAccountMutation.mutateAsync({
        support_case_id: refundBankTarget.id,
        refund_bank_bin: refundBankBin,
        refund_account_no: refundAccountNo.trim(),
        refund_account_name: refundAccountName.trim().toUpperCase(),
      })
      message.success(
        `Đã cập nhật tài khoản nhận hoàn cho hồ sơ ${refundBankTarget.case_code}.`,
      )
      setRefundBankTarget(null)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể lưu tài khoản nhận hoàn')
    }
  }

  const doneCount =
    detail?.deliveries.filter((d) => d.status === 'DELIVERED' || d.status === 'FAILED').length ?? 0

  if (sessionQuery.isLoading) {
    return (
      <div className="ec-delivery-card" style={{ padding: 24 }}>
        <Skeleton active paragraph={{ rows: 5 }} />
      </div>
    )
  }

  if (!session) {
    return (
      <section
        className="ec-delivery-card"
        style={{
          maxWidth: 640,
          margin: '24px auto',
          padding: '40px 24px',
          textAlign: 'center',
          alignItems: 'center',
        }}
      >
        <h1 className="ec-page-title" style={{ fontSize: 22 }}>
          Đăng nhập để xem chi tiết đơn hàng
        </h1>
        <p className="ec-meta-text" style={{ margin: 0, maxWidth: 440 }}>
          Vui lòng đăng nhập đúng tài khoản đặt hàng để xem tiến độ 5 lần giao, đánh giá hoặc hủy đơn.
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to="/login" state={{ from: `/orders/${encodeURIComponent(orderCode)}` }}>
            <Button type="primary" size="large">
              Đăng nhập ngay
            </Button>
          </Link>
          <Link to="/orders">
            <Button size="large">Quay lại</Button>
          </Link>
        </div>
      </section>
    )
  }

  return (
    <QueryStateBoundary
      isLoading={orderQuery.isLoading}
      isError={orderQuery.isError}
      error={orderQuery.error}
      onRetry={() => void orderQuery.refetch()}
      isEmpty={!detail}
      emptyTitle="Không tìm thấy đơn hàng"
      emptyDescription="Đơn hàng bạn tìm kiếm không tồn tại hoặc không thuộc tài khoản này."
      emptyAction={
        <Link to="/orders">
          <Button type="primary">Quay về danh sách đơn</Button>
        </Link>
      }
      loadingSkeleton={
        <div className="ec-order-detail-grid">
          <div className="ec-delivery-card">
            <Skeleton active paragraph={{ rows: 6 }} />
          </div>
          <div className="ec-delivery-card">
            <Skeleton active paragraph={{ rows: 4 }} />
          </div>
        </div>
      }
    >
      {detail && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div>
            <Link to="/orders" className="ec-meta-text" style={{ fontWeight: 600 }}>
              ← Quay về Đơn của tôi
            </Link>
          </div>

          <div className="ec-order-detail-grid">
            {/* LEFT COLUMN: Schedule Control + 5 Deliveries */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              {/* Order Header & Progress (with Package Photo) */}
              <section className="ec-delivery-card">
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
                      width: 84,
                      height: 64,
                      borderRadius: 10,
                      overflow: 'hidden',
                      flexShrink: 0,
                      backgroundColor: '#eef3ef',
                    }}
                  >
                    <img
                      src={
                        catalogQuery.data?.packages.find((p) => p.code === detail.package_code)
                          ?.image_url ?? '/images/pkg-fit3.jpg'
                      }
                      alt={detail.package_name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <h1 className="ec-page-title tabular-nums">Đơn {detail.order.order_code}</h1>
                      <StatusChip status={detail.order.status} />
                    </div>
                    <div className="ec-meta-text" style={{ marginTop: 4, fontSize: 13 }}>
                      {detail.package_name} ·{' '}
                      <strong className="tabular-nums" style={{ color: 'var(--ec-primary)' }}>
                        {formatVnd(detail.total_paid_amount)}
                      </strong>
                    </div>
                  </div>
                </div>

                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      marginBottom: 6,
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    <span>Tiến độ giao hàng</span>
                    <span className="tabular-nums" style={{ color: 'var(--ec-primary)' }}>
                      {doneCount}/5 lần giao có kết quả
                    </span>
                  </div>
                  <Progress
                    percent={Math.round((doneCount / 5) * 100)}
                    showInfo={false}
                    strokeColor="#006B2C"
                    trailColor="#E2E6DF"
                  />
                </div>
              </section>

              {/* Self-Service Delivery Schedule Box (Rule: Editable before 23:59 of order date x, > x + 3) */}
              {canEditSchedule ? (
                <section className="ec-schedule-edit-box">
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      flexWrap: 'wrap',
                    }}
                  >
                    <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--ec-primary)' }}>
                      Thiết lập lại ngày giao (trong ngày đặt)
                    </span>
                    <StatusChip label={`Còn ${remainingCountdown} đến 23:59`} tone="orange" />
                  </div>

                  <p style={{ margin: 0, fontSize: 13, color: 'var(--ec-text-variant)' }}>
                    Bạn có thể tự chọn lại ngày giao bắt đầu (chỉ Thứ 2 – Thứ 6,{' '}
                    <strong>từ 3 ngày sau ngày đặt</strong>). Sau 23:59 hôm nay, lịch giao sẽ được
                    khóa cứng.
                  </p>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <DatePicker
                      size="large"
                      format="DD/MM/YYYY"
                      allowClear={false}
                      value={newStartDate ? dayjs(newStartDate) : undefined}
                      disabledDate={(d) => {
                        if (isDeliveryDateDisabled(d.toDate(), new Date(detail.order.placed_at))) {
                          return true
                        }
                        if (weeklyMenus.length > 0) {
                          const candidateSchedule = buildFiveDaySchedule(
                            d.format('YYYY-MM-DD'),
                            weeklyMenus,
                          )
                          return candidateSchedule.some((day) => !day.is_menu_published)
                        }
                        return false
                      }}
                      onChange={(d) => {
                        if (d) setNewStartDate(d.format('YYYY-MM-DD'))
                      }}
                    />
                    <Button
                      type="primary"
                      size="large"
                      disabled={hasUnpublishedScheduleDay}
                      loading={updateScheduleMutation.isPending}
                      onClick={() => void handleSaveSchedule()}
                    >
                      Lưu ngày giao mới
                    </Button>
                  </div>
                  {hasUnpublishedScheduleDay && (
                    <div style={{ fontSize: 12, color: 'var(--ec-danger)', fontWeight: 600 }}>
                      Lịch 5 ngày giao đang chọn có ngày thuộc tuần chưa công bố thực đơn. Vui lòng
                      chọn ngày bắt đầu sớm hơn.
                    </div>
                  )}
                </section>
              ) : (
                <section className="ec-schedule-locked-box">
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 700 }}>
                      Đã chốt lịch giao lúc 23:59 ngày đặt
                    </div>
                    <div className="ec-meta-text">
                      Đơn đặt ngày {formatDateVn(detail.order.placed_at)} — lịch giao 5 ngày đã được
                      khóa để bếp chuẩn bị nguyên liệu và vận chuyển.
                    </div>
                  </div>
                  <Button type="default" disabled>
                    Đã khóa chỉnh sửa
                  </Button>
                </section>
              )}

              {/* 5 Deliveries List */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <h2 className="ec-section-title">Lịch giao 5 ngày ({detail.deliveries.length} lần giao)</h2>

                {detail.deliveries.map((del) => {
                  const daysLeftToComplain = getComplaintDaysRemaining(del.delivery_date)
                  const hasOpenComplaint = Boolean(del.has_open_complaint)
                  const canComplain =
                    del.status === 'DELIVERED' && daysLeftToComplain > 0 && !hasOpenComplaint

                  return (
                    <article key={del.id} className="ec-delivery-card">
                      <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                        <div className="ec-delivery-date-badge">
                          <div className="ec-meta-text tabular-nums" style={{ fontSize: 11 }}>
                            Ngày {del.day_sequence}
                          </div>
                          <div className="tabular-nums" style={{ fontSize: 14, fontWeight: 700 }}>
                            {formatDateVn(del.delivery_date).slice(0, 5)}
                          </div>
                        </div>

                        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 8,
                              flexWrap: 'wrap',
                            }}
                          >
                            <StatusChip status={del.status} />
                            <span className="ec-meta-text tabular-nums">{del.delivery_code}</span>
                          </div>

                          {del.shipment && (
                            <div className="ec-meta-text tabular-nums">
                              Đơn vị giao: <strong>{del.shipment.carrier_name}</strong> · Mã vận đơn:{' '}
                              <strong>{del.shipment.tracking_code}</strong>
                            </div>
                          )}

                          {del.support_note && (
                            <div
                              style={{
                                padding: '8px 12px',
                                borderRadius: 10,
                                backgroundColor: 'var(--ec-danger-soft)',
                                color: 'var(--ec-danger)',
                                fontSize: 12,
                                fontWeight: 600,
                              }}
                            >
                              {del.support_note}
                            </div>
                          )}

                          {/* Meals inside this delivery */}
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {del.meals.map((meal) => (
                              <div
                                key={meal.id}
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  gap: 8,
                                  fontSize: 13,
                                  color: 'var(--ec-text-variant)',
                                }}
                              >
                                <span>
                                  <strong>{MEAL_SLOT_LABEL[meal.meal_slot]}:</strong> {meal.dish_name}
                                </span>
                                <span className="ec-meta-text tabular-nums" style={{ flexShrink: 0 }}>
                                  {formatKcal(meal.kcal)}
                                </span>
                              </div>
                            ))}
                          </div>

                          {/* Saved Review Preview */}
                          {del.review && (
                            <div
                              style={{
                                padding: '8px 12px',
                                borderRadius: 10,
                                backgroundColor: 'var(--ec-storefront-bg)',
                                fontSize: 12,
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <Rate disabled value={del.review.rating} style={{ fontSize: 13 }} />
                                <span className="ec-meta-text">Đã đánh giá</span>
                              </div>
                              {del.review.comment && (
                                <div style={{ marginTop: 4, color: 'var(--ec-text-variant)' }}>
                                  “{del.review.comment}”
                                </div>
                              )}
                            </div>
                          )}

                          {/* Action Buttons */}
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                            {del.shipment && (
                              <Button
                                size="small"
                                type="default"
                                onClick={() => setTrackingTarget(del)}
                              >
                                Theo dõi vận đơn
                              </Button>
                            )}

                            {del.status === 'DELIVERED' && (
                              <Button
                                size="small"
                                type="default"
                                onClick={() => handleOpenReview(del)}
                              >
                                {del.review ? 'Xem / Sửa đánh giá' : 'Đánh giá món'}
                              </Button>
                            )}

                            {del.status === 'DELIVERED' &&
                              (canComplain ? (
                                <Link
                                  to={`/support?complaint=${encodeURIComponent(del.delivery_code)}`}
                                >
                                  <Button size="small" type="default" danger>
                                    Khiếu nại (còn {daysLeftToComplain} ngày)
                                  </Button>
                                </Link>
                              ) : hasOpenComplaint ? (
                                <Button size="small" type="default" disabled>
                                  Đang có khiếu nại chờ xử lý
                                </Button>
                              ) : (
                                <Button size="small" type="default" disabled>
                                  Đã hết hạn khiếu nại 5 ngày
                                </Button>
                              ))}

                            {del.status === 'FAILED' && (
                              <Link to="/support">
                                <Button size="small" type="default">
                                  Xem yêu cầu hoàn tiền
                                </Button>
                              </Link>
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            </div>

            {/* RIGHT STICKY COLUMN: Shipping Info, Cancellation Policy & Reorder */}
            <aside className="ec-order-sidebar-sticky">
              <div className="ec-delivery-card">
                <h2 className="ec-section-title">Thông tin giao nhận</h2>
                <div style={{ fontSize: 14, fontWeight: 700 }}>{detail.order.ship_to_name}</div>
                <div className="ec-meta-text tabular-nums">{detail.order.ship_to_phone}</div>
                <div style={{ fontSize: 13, color: 'var(--ec-text-variant)' }}>
                  {detail.order.ship_to_address}
                </div>
                <div
                  style={{
                    paddingTop: 10,
                    borderTop: '1px solid var(--ec-storefront-border)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 14,
                  }}
                >
                  <span>Tổng đã thanh toán</span>
                  <strong className="tabular-nums" style={{ color: 'var(--ec-primary)' }}>
                    {formatVnd(detail.total_paid_amount)}
                  </strong>
                </div>
              </div>

              {orderCasesNeedingBank.length > 0 && (
                <div
                  className="ec-delivery-card"
                  style={{
                    borderColor: '#f0cfa0',
                    backgroundColor: '#fffbf2',
                  }}
                >
                  <h2 className="ec-section-title" style={{ color: '#9A5B00' }}>
                    Tài khoản nhận hoàn tiền
                  </h2>
                  {orderCasesNeedingBank.map((sc) => (
                    <div
                      key={sc.id}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                        paddingTop: 4,
                      }}
                    >
                      <div className="ec-meta-text" style={{ color: 'var(--ec-text-variant)' }}>
                        Hồ sơ <strong className="tabular-nums">{sc.case_code}</strong> cần cập nhật
                        tài khoản để hoàn{' '}
                        <strong className="tabular-nums" style={{ color: 'var(--ec-primary)' }}>
                          {formatVnd(sc.estimated_refund_amount)}
                        </strong>
                        .
                      </div>
                      <Button
                        type="primary"
                        block
                        onClick={() => handleOpenRefundBankModal(sc)}
                      >
                        {sc.refunds[0]?.status === 'FAILED'
                          ? 'Cập nhật lại tài khoản hoàn'
                          : 'Cập nhật tài khoản nhận hoàn'}
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {detail.order.status !== 'CANCELLED' && (
                <div className="ec-delivery-card">
                  <h2 className="ec-section-title">Hủy đơn hàng</h2>
                  <p className="ec-meta-text" style={{ margin: 0, lineHeight: '19px' }}>
                    {cancelEligibility.canCancel
                      ? 'Bạn có thể hủy cả đơn (hoàn 100%) trước 23:59 của 3 ngày trước lần giao đầu tiên.'
                      : cancelEligibility.reason}
                  </p>
                  <Button
                    danger
                    block
                    disabled={!cancelEligibility.canCancel}
                    loading={cancelOrderMutation.isPending}
                    onClick={handleCancelOrder}
                  >
                    {cancelEligibility.canCancel ? 'Hủy đơn hàng' : 'Đã khóa hủy đơn'}
                  </Button>
                </div>
              )}

              <Button type="primary" size="large" block onClick={handleReorder}>
                Đặt lại gói này
              </Button>
            </aside>
          </div>

          {/* Review Modal (1-5 stars) */}
          <Modal
            title={
              reviewTarget
                ? `Đánh giá bữa ăn · Ngày ${reviewTarget.day_sequence} (${formatDateVn(reviewTarget.delivery_date)})`
                : 'Đánh giá bữa ăn'
            }
            open={Boolean(reviewTarget)}
            onCancel={() => setReviewTarget(null)}
            onOk={() => void handleSubmitReview()}
            okText="Gửi đánh giá"
            cancelText="Hủy"
            confirmLoading={submitReviewMutation.isPending}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, paddingTop: 8 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  Mức độ hài lòng của bạn
                </div>
                <Rate value={reviewRating} onChange={setReviewRating} />
              </div>

              <div>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                  Nhận xét chi tiết (không bắt buộc)
                </div>
                <Input.TextArea
                  rows={3}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Chia sẻ cảm nhận về hương vị, độ tươi hoặc thời gian giao hàng..."
                />
              </div>
            </div>
          </Modal>

          {/* Cancel Order Modal (with refund bank account) */}
          <Modal
            title={`Xác nhận hủy đơn ${detail.order.order_code}`}
            open={cancelModalOpen}
            onCancel={() => setCancelModalOpen(false)}
            onOk={() => void handleConfirmCancelOrder()}
            okText="Xác nhận hủy đơn"
            cancelText="Giữ lại đơn"
            okButtonProps={{ danger: true }}
            confirmLoading={cancelOrderMutation.isPending}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 8 }}>
              <div className="ec-meta-text">
                Toàn bộ 5 lần giao sẽ bị hủy và yêu cầu hoàn tiền{' '}
                <strong>100% ({formatVnd(detail.total_paid_amount)})</strong> sẽ được chuyển sang bộ
                phận CSKH.
              </div>
              <Input.TextArea
                rows={2}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Lý do hủy đơn (không bắt buộc)..."
              />
              <div
                style={{
                  padding: 12,
                  borderRadius: 10,
                  backgroundColor: 'var(--ec-storefront-bg)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 700 }}>
                  Tài khoản nhận hoàn tiền (có thể bổ sung sau ở trang Hỗ trợ)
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
                  placeholder="Số tài khoản ngân hàng"
                />
                <Input
                  value={cancelAccountName}
                  onChange={(e) => setCancelAccountName(e.target.value.toUpperCase())}
                  placeholder="TÊN CHỦ TÀI KHOẢN (KHÔNG DẤU)"
                />
              </div>
            </div>
          </Modal>

          {/* Per-Order Refund Bank Account Update Modal */}
          <Modal
            title={
              refundBankTarget
                ? `Cập nhật tài khoản nhận hoàn · ${refundBankTarget.case_code}`
                : 'Cập nhật tài khoản nhận hoàn'
            }
            open={Boolean(refundBankTarget)}
            onCancel={() => setRefundBankTarget(null)}
            onOk={() => void handleSaveOrderRefundBank()}
            okText="Lưu tài khoản nhận hoàn"
            cancelText="Hủy"
            confirmLoading={submitRefundAccountMutation.isPending}
          >
            {refundBankTarget && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 8 }}>
                <div className="ec-meta-text">
                  Đơn <strong>{refundBankTarget.order_code}</strong> · Số tiền hoàn:{' '}
                  <strong className="tabular-nums" style={{ color: 'var(--ec-primary)' }}>
                    {formatVnd(refundBankTarget.estimated_refund_amount)}
                  </strong>
                </div>
                {refundBankTarget.refunds[0]?.status === 'FAILED' &&
                  refundBankTarget.refunds[0].failure_reason && (
                    <div style={{ fontSize: 12.5, color: 'var(--ec-danger)' }}>
                      Lý do thất bại trước đó: {refundBankTarget.refunds[0].failure_reason}
                    </div>
                  )}
                <Select
                  size="large"
                  value={refundBankBin}
                  onChange={(val: string) => setRefundBankBin(val)}
                  options={VIETNAM_BANKS.map((b) => ({ value: b.bank_bin, label: b.label }))}
                  placeholder="Chọn ngân hàng"
                />
                <Input
                  size="large"
                  className="tabular-nums"
                  value={refundAccountNo}
                  onChange={(e) => setRefundAccountNo(e.target.value)}
                  placeholder="Số tài khoản ngân hàng"
                />
                <Input
                  size="large"
                  value={refundAccountName}
                  onChange={(e) => setRefundAccountName(e.target.value.toUpperCase())}
                  placeholder="TÊN CHỦ TÀI KHOẢN (KHÔNG DẤU)"
                />
              </div>
            )}
          </Modal>

          {/* Shipment Tracking Modal */}
          <Modal
            title="Theo dõi vận đơn giao hàng"
            open={Boolean(trackingTarget)}
            onCancel={() => setTrackingTarget(null)}
            footer={
              <Button type="primary" onClick={() => setTrackingTarget(null)}>
                Đóng
              </Button>
            }
          >
            {trackingTarget?.shipment && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 8 }}>
                <div className="ec-summary-row">
                  <span className="ec-meta-text">Mã lần giao</span>
                  <strong className="tabular-nums">{trackingTarget.delivery_code}</strong>
                </div>
                <div className="ec-summary-row">
                  <span className="ec-meta-text">Đơn vị vận chuyển</span>
                  <strong>{trackingTarget.shipment.carrier_name}</strong>
                </div>
                <div className="ec-summary-row">
                  <span className="ec-meta-text">Mã vận đơn</span>
                  <strong className="tabular-nums">{trackingTarget.shipment.tracking_code}</strong>
                </div>
                <div className="ec-summary-row">
                  <span className="ec-meta-text">Trạng thái vận đơn</span>
                  <StatusChip status={trackingTarget.shipment.status} />
                </div>
                <div className="ec-summary-row">
                  <span className="ec-meta-text">Phí giao</span>
                  <strong className="tabular-nums">{formatVnd(trackingTarget.shipment.fee)}</strong>
                </div>
              </div>
            )}
          </Modal>
        </div>
      )}
    </QueryStateBoundary>
  )
}
