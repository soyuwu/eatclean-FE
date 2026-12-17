import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { App as AntdApp, Button, Checkbox, Input, Select, Skeleton } from 'antd'
import { DEMO_CUSTOMER_USER_ID } from '../../../shared/admin/mockSync'
import { QueryStateBoundary, StatusChip } from '../../../shared/ui'
import { formatDateVn, formatShortCode, formatVnd } from '../../../shared/utils/format'
import { useAuthSession } from '../../auth-account'
import {
  useBankOptions,
  useComplaintEligibleDeliveries,
  useSubmitComplaint,
} from '../hooks'
import type { ComplaintReasonCode } from '../types'

export interface ComplaintFormSectionProps {
  initialDeliveryCode?: string | null
  onSubmittedSuccess: () => void
}

const REASON_OPTIONS: { code: ComplaintReasonCode; label: string }[] = [
  { code: 'MISSING_ITEM', label: 'Thiếu món' },
  { code: 'WRONG_ITEM', label: 'Sai món' },
  { code: 'DAMAGED', label: 'Hư hỏng / đổ vỡ' },
  { code: 'QUALITY', label: 'Chất lượng món' },
  { code: 'OTHER', label: 'Khác' },
]

const MAX_IMAGE_BYTES = 5 * 1024 * 1024

export function ComplaintFormSection({
  initialDeliveryCode,
  onSubmittedSuccess,
}: ComplaintFormSectionProps) {
  const { message } = AntdApp.useApp()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const sessionQuery = useAuthSession()
  const isDemoCustomer = sessionQuery.data?.user.id === DEMO_CUSTOMER_USER_ID

  const deliveriesQuery = useComplaintEligibleDeliveries(Boolean(sessionQuery.data))
  const submitComplaintMutation = useSubmitComplaint()
  const banks = useBankOptions()

  const deliveries = deliveriesQuery.data ?? []

  const [selectedDeliveryCode, setSelectedDeliveryCode] = useState<string>(
    initialDeliveryCode ?? '',
  )
  const [selectedQuantities, setSelectedQuantities] = useState<Record<string, number>>({})
  const [reasonCode, setReasonCode] = useState<ComplaintReasonCode>('MISSING_ITEM')
  const [description, setDescription] = useState('')
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string>('')
  const [bankBin, setBankBin] = useState<string>('970436')
  const [accountNo, setAccountNo] = useState<string>(() =>
    isDemoCustomer ? '0071000456789' : '',
  )
  const [accountName, setAccountName] = useState<string>(() =>
    isDemoCustomer ? 'NGUYEN MINH ANH' : '',
  )

  useEffect(() => {
    if (initialDeliveryCode) {
      setSelectedDeliveryCode(initialDeliveryCode)
    } else if (!selectedDeliveryCode && deliveries.length > 0) {
      const firstOpen =
        deliveries.find(
          (d) =>
            d.days_remaining > 0 &&
            !d.has_open_complaint &&
            d.items.some((item) => !item.already_claimed),
        ) ??
        deliveries.find((d) => d.days_remaining > 0 && !d.has_open_complaint) ??
        deliveries[0]
      setSelectedDeliveryCode(firstOpen.delivery_code)
    }
  }, [initialDeliveryCode, selectedDeliveryCode, deliveries])

  const activeDelivery = useMemo(
    () =>
      deliveries.find((d) => d.delivery_code === selectedDeliveryCode) ?? deliveries[0] ?? null,
    [deliveries, selectedDeliveryCode],
  )

  useEffect(() => {
    if (activeDelivery && activeDelivery.items.length > 0) {
      const firstUnclaimed = activeDelivery.items.find((item) => !item.already_claimed)
      setSelectedQuantities(firstUnclaimed ? { [firstUnclaimed.order_item_id]: 1 } : {})
    } else {
      setSelectedQuantities({})
    }
  }, [activeDelivery?.order_delivery_id, activeDelivery?.items])

  const selectedItems = useMemo(() => {
    if (!activeDelivery) return []
    return activeDelivery.items
      .filter((item) => !item.already_claimed && (selectedQuantities[item.order_item_id] ?? 0) > 0)
      .map((item) => ({
        order_item_id: item.order_item_id,
        quantity: selectedQuantities[item.order_item_id] ?? 1,
        item_name: item.name,
        item_type: item.item_type,
        unit_price: item.unit_price,
      }))
  }, [activeDelivery, selectedQuantities])

  const allItemsClaimed = Boolean(
    activeDelivery &&
      activeDelivery.items.length > 0 &&
      activeDelivery.items.every((item) => item.already_claimed),
  )

  const estimatedRefund = useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.unit_price * item.quantity, 0),
    [selectedItems],
  )

  const blockReason = useMemo(() => {
    if (!activeDelivery) return 'Không tìm thấy lần giao hợp lệ'
    if (activeDelivery.days_remaining <= 0) {
      return 'Đã hết hạn khiếu nại 5 ngày kể từ ngày giao'
    }
    if (activeDelivery.has_open_complaint) {
      return 'Lần giao này đang có yêu cầu khiếu nại chờ xử lý'
    }
    if (allItemsClaimed) {
      return 'Tất cả món trong lần giao này đã được xử lý khiếu nại (đang xử lý, đã hoàn tiền hoặc đã bị từ chối)'
    }
    if (selectedItems.length === 0) {
      return 'Vui lòng chọn ít nhất 1 món bị ảnh hưởng'
    }
    if (!description.trim()) {
      return 'Vui lòng nhập mô tả chi tiết sự cố'
    }
    if (!imagePreviewUrl) {
      return 'Vui lòng tải lên 1 ảnh minh chứng (JPG/PNG ≤ 5MB)'
    }
    if (!bankBin || !accountNo.trim() || !accountName.trim()) {
      return 'Vui lòng nhập đầy đủ thông tin tài khoản nhận hoàn tiền'
    }
    return null
  }, [
    activeDelivery,
    allItemsClaimed,
    selectedItems.length,
    description,
    imagePreviewUrl,
    bankBin,
    accountNo,
    accountName,
  ])

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      message.error('Chỉ chấp nhận tệp ảnh định dạng JPG hoặc PNG.')
      e.target.value = ''
      return
    }
    if (file.size > MAX_IMAGE_BYTES) {
      message.error('Dung lượng ảnh vượt quá giới hạn 5 MB.')
      e.target.value = ''
      return
    }

    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImagePreviewUrl(reader.result)
      }
    }
    reader.readAsDataURL(file)
  }

  const handleSubmit = async () => {
    if (blockReason || !activeDelivery) {
      message.warning(blockReason ?? 'Vui lòng kiểm tra lại thông tin')
      return
    }

    try {
      const created = await submitComplaintMutation.mutateAsync({
        order_id: activeDelivery.order_id,
        order_delivery_id: activeDelivery.order_delivery_id,
        delivery_code: activeDelivery.delivery_code,
        delivery_date: activeDelivery.delivery_date,
        order_code: activeDelivery.order_code,
        reason_code: reasonCode,
        description,
        image_url: imagePreviewUrl,
        refund_bank_bin: bankBin,
        refund_account_no: accountNo,
        refund_account_name: accountName,
        items: selectedItems,
      })
      message.success(`Đã gửi khiếu nại ${formatShortCode(created.case_code)} thành công!`)
      setDescription('')
      setImagePreviewUrl('')
      onSubmittedSuccess()
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể gửi khiếu nại')
    }
  }

  return (
    <QueryStateBoundary
      isLoading={deliveriesQuery.isLoading}
      isError={deliveriesQuery.isError}
      error={deliveriesQuery.error}
      onRetry={() => void deliveriesQuery.refetch()}
      isEmpty={deliveries.length === 0}
      emptyTitle="Chưa có lần giao nào đã hoàn tất"
      emptyDescription="Nút Khiếu nại chỉ mở cho các lần giao đã hoàn tất trong vòng 5 ngày gần nhất."
      loadingSkeleton={
        <div className="ec-support-card">
          <Skeleton active paragraph={{ rows: 6 }} />
        </div>
      }
    >
      {activeDelivery && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Delivery Selector */}
          <section className="ec-support-card">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <span style={{ fontSize: 15, fontWeight: 700 }}>Chọn lần giao đã nhận</span>
              {activeDelivery.days_remaining > 0 &&
              !activeDelivery.has_open_complaint &&
              !allItemsClaimed ? (
                <StatusChip
                  label={`Còn ${activeDelivery.days_remaining} ngày gửi khiếu nại`}
                  tone="brand"
                />
              ) : (
                <StatusChip
                  label={
                    activeDelivery.has_open_complaint
                      ? 'Đang có khiếu nại chờ xử lý'
                      : allItemsClaimed
                        ? 'Đã xử lý khiếu nại hết món'
                        : 'Đã hết hạn khiếu nại 5 ngày'
                  }
                  tone={allItemsClaimed && !activeDelivery.has_open_complaint ? 'neutral' : 'danger'}
                />
              )}
            </div>

            <Select
              size="large"
              value={activeDelivery.delivery_code}
              onChange={(val: string) => setSelectedDeliveryCode(val)}
              options={deliveries.map((d) => ({
                value: d.delivery_code,
                label: `${formatShortCode(d.delivery_code)} · Giao ${formatDateVn(d.delivery_date)} (${
                  d.days_remaining > 0 ? `Còn ${d.days_remaining} ngày` : 'Hết hạn 5 ngày'
                })`,
              }))}
            />
          </section>

          {/* Step 1: Affected Items */}
          <section className="ec-support-card">
            <div>
              <h2 className="ec-section-title">1. Món bị ảnh hưởng</h2>
              <p className="ec-meta-text" style={{ margin: '4px 0 0' }}>
                Đơn giá món chính = giá gói ({formatVnd(activeDelivery.package_price)}) ÷{' '}
                {activeDelivery.total_main_dishes} suất. Món bán kèm hoàn theo đơn giá lúc đặt.
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {activeDelivery.items.map((item) => {
                const isClaimed = Boolean(item.already_claimed)
                const qty = isClaimed ? 0 : (selectedQuantities[item.order_item_id] ?? 0)
                const checked = qty > 0
                return (
                  <div
                    key={item.order_item_id}
                    className={`ec-complaint-item-row${checked ? ' is-selected' : ''}`}
                    style={isClaimed ? { opacity: 0.65 } : undefined}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, minWidth: 0 }}>
                      <Checkbox
                        checked={checked}
                        disabled={isClaimed}
                        onChange={(e) =>
                          setSelectedQuantities((prev) => ({
                            ...prev,
                            [item.order_item_id]: e.target.checked ? 1 : 0,
                          }))
                        }
                      />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 14, fontWeight: 600 }}>{item.name}</div>
                        <div className="ec-meta-text tabular-nums">
                          {item.item_type === 'ADDON' ? 'Bán kèm' : 'Món trong gói'} ·{' '}
                          {formatVnd(item.unit_price)} / suất
                        </div>
                        {isClaimed && (
                          <div style={{ marginTop: 4 }}>
                            <StatusChip
                              label={item.claimed_reason ?? 'Đã hoàn tiền / đang xử lý'}
                              tone="neutral"
                            />
                          </div>
                        )}
                      </div>
                    </div>

                    {checked && item.max_quantity > 1 && (
                      <div className="ec-qty-stepper">
                        <button
                          type="button"
                          className="ec-qty-btn"
                          disabled={qty <= 1}
                          onClick={() =>
                            setSelectedQuantities((prev) => ({
                              ...prev,
                              [item.order_item_id]: Math.max(1, qty - 1),
                            }))
                          }
                        >
                          −
                        </button>
                        <span className="tabular-nums" style={{ fontWeight: 700, minWidth: 20, textAlign: 'center' }}>
                          {qty}
                        </span>
                        <button
                          type="button"
                          className="ec-qty-btn"
                          disabled={qty >= item.max_quantity}
                          onClick={() =>
                            setSelectedQuantities((prev) => ({
                              ...prev,
                              [item.order_item_id]: Math.min(item.max_quantity, qty + 1),
                            }))
                          }
                        >
                          +
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </section>

          {/* Step 2: Reason & Description */}
          <section className="ec-support-card">
            <h2 className="ec-section-title">2. Lý do &amp; Mô tả chi tiết</h2>
            <div className="ec-filter-row">
              {REASON_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  className={`ec-filter-chip${reasonCode === opt.code ? ' is-active' : ''}`}
                  onClick={() => setReasonCode(opt.code)}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <Input.TextArea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mô tả ngắn gọn sự cố (VD: Túi giao thiếu hộp bữa trưa, chỉ có bữa sáng và bữa tối)..."
            />
          </section>

          {/* Step 3: 1 Photo Upload (JPG/PNG <= 5MB) */}
          <section className="ec-support-card">
            <div>
              <h2 className="ec-section-title">3. Ảnh minh chứng (bắt buộc 1 ảnh)</h2>
              <p className="ec-meta-text" style={{ margin: '4px 0 0' }}>
                Định dạng JPG hoặc PNG, dung lượng tối đa 5 MB. Chỉ CSKH và Quản trị viên được xem.
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />

            <div className="ec-upload-dropzone">
              {imagePreviewUrl ? (
                <>
                  <div className="ec-upload-preview">
                    <img src={imagePreviewUrl} alt="Ảnh minh chứng khiếu nại" />
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Button size="small" onClick={() => fileInputRef.current?.click()}>
                      Đổi ảnh khác
                    </Button>
                    <Button size="small" danger type="text" onClick={() => setImagePreviewUrl('')}>
                      Xóa ảnh
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <div className="ec-meta-text">Chụp rõ hộp ăn hoặc phiếu giao nhận đính kèm túi</div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                    <Button type="default" onClick={() => fileInputRef.current?.click()}>
                      Tải ảnh từ máy (JPG/PNG)
                    </Button>
                    <Button
                      type="text"
                      onClick={() => setImagePreviewUrl('/images/pkg-full.jpg')}
                    >
                      Dùng ảnh mẫu thử nghiệm
                    </Button>
                  </div>
                </>
              )}
            </div>
          </section>

          {/* Step 4: Refund Bank Account & Estimate */}
          <section className="ec-support-card">
            <h2 className="ec-section-title">4. Tài khoản nhận hoàn tiền</h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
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
            </div>

            <div className="ec-refund-estimate-box">
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--ec-primary)' }}>
                  Dự kiến tiền hoàn (không gồm phí giao)
                </div>
                <div className="ec-meta-text">
                  CSKH duyệt trong 48 giờ, hệ thống chuyển khoản hoàn tự động và gửi biên lai qua email.
                </div>
              </div>
              <div
                className="tabular-nums"
                style={{ fontSize: 22, fontWeight: 700, color: 'var(--ec-primary)' }}
              >
                {formatVnd(estimatedRefund)}
              </div>
            </div>

            {blockReason && (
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
                {blockReason}
              </div>
            )}

            <Button
              type="primary"
              size="large"
              block
              disabled={Boolean(blockReason)}
              loading={submitComplaintMutation.isPending}
              onClick={() => void handleSubmit()}
            >
              Gửi khiếu nại
            </Button>
          </section>
        </div>
      )}
    </QueryStateBoundary>
  )
}
