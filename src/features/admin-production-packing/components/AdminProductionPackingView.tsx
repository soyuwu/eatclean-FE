import { useEffect, useMemo, useState } from 'react'
import {
  App as AntdApp,
  Button,
  Checkbox,
  Empty,
  Input,
  InputNumber,
  Modal,
  Select,
  Skeleton,
  Table,
  Tabs,
  Tooltip,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useAdminContext } from '../../../shared/admin/AdminContext'
import { QueryStateBoundary, StatusChip } from '../../../shared/ui'
import { formatDateVn, formatKcal, formatMacroSummary, formatQty, formatShortCode } from '../../../shared/utils/format'
import { findUnreadyQcItems } from '../api'
import {
  useCompletePacking,
  useMarkBatchPortioned,
  useProductionPacking,
  useRecordBatchQc,
  useTogglePackingItem,
} from '../hooks'
import type {
  OrderPackingDetail,
  OrderPackingItemDetail,
  ProductionBatchDetail,
} from '../types'

export interface AdminProductionPackingViewProps {
  deliveryDate: string
  searchKeyword?: string
}

const MEAL_SLOT_LABEL = {
  BREAKFAST: 'Sáng',
  LUNCH: 'Trưa',
  DINNER: 'Tối',
}

export function AdminProductionPackingView({
  deliveryDate,
  searchKeyword = '',
}: AdminProductionPackingViewProps) {
  const { message, modal } = AntdApp.useApp()
  const { hasRole, roleCode, clearSearch } = useAdminContext()
  const isKitchen = hasRole('KITCHEN')
  const isPacker = hasRole('PACKER')

  const query = useProductionPacking(deliveryDate)
  const recordQcMutation = useRecordBatchQc(deliveryDate)
  const portionedMutation = useMarkBatchPortioned(deliveryDate)
  const toggleItemMutation = useTogglePackingItem(deliveryDate)
  const completePackingMutation = useCompletePacking(deliveryDate)

  const data = query.data
  const batches = data?.batches ?? []
  const packings = data?.packings ?? []
  const slots = data?.cold_storage_slots ?? []

  const [qcBatch, setQcBatch] = useState<ProductionBatchDetail | null>(null)
  const [coreTemp, setCoreTemp] = useState<number | null>(null)
  const [qcNote, setQcNote] = useState<string>('')
  const [labelPreviewBatch, setLabelPreviewBatch] = useState<ProductionBatchDetail | null>(null)
  const [bulkLabelsOpen, setBulkLabelsOpen] = useState(false)

  const [selectedPackingId, setSelectedPackingId] = useState<string>('')
  const [selectedSlotId, setSelectedSlotId] = useState<string>('')
  const [bulkA6Open, setBulkA6Open] = useState(false)

  const q = searchKeyword.trim().toLowerCase()
  const filteredBatches = useMemo(
    () =>
      batches.filter(
        (b) =>
          !q ||
          b.dish_name.toLowerCase().includes(q) ||
          b.material_lots.some((l) => l.lot_code.toLowerCase().includes(q)),
      ),
    [batches, q],
  )
  const filteredPackings = useMemo(
    () =>
      packings.filter(
        (p) =>
          !q ||
          p.delivery_code.toLowerCase().includes(q) ||
          p.order_code.toLowerCase().includes(q) ||
          p.ship_to_name.toLowerCase().includes(q) ||
          p.ship_to_phone.includes(q) ||
          (p.tracking_code?.toLowerCase().includes(q) ?? false),
      ),
    [packings, q],
  )

  const validLabelBatches = useMemo(
    () =>
      batches.filter(
        (b) =>
          (b.status === 'QC_PASSED' || b.status === 'PORTIONED') &&
          !(b.expiry_date && b.expiry_date < b.delivery_date),
      ),
    [batches],
  )
  const expiredLabelBatches = useMemo(
    () =>
      batches.filter(
        (b) =>
          (b.status === 'QC_PASSED' || b.status === 'PORTIONED') &&
          Boolean(b.expiry_date && b.expiry_date < b.delivery_date),
      ),
    [batches],
  )

  useEffect(() => {
    if (
      filteredPackings.length > 0 &&
      !filteredPackings.some((p) => p.id === selectedPackingId)
    ) {
      setSelectedPackingId(filteredPackings[0].id)
    }
  }, [selectedPackingId, filteredPackings])

  const activePacking: OrderPackingDetail | null = useMemo(
    () => filteredPackings.find((p) => p.id === selectedPackingId) ?? filteredPackings[0] ?? null,
    [filteredPackings, selectedPackingId],
  )

  useEffect(() => {
    if (activePacking?.cold_storage_slot_id) {
      setSelectedSlotId(activePacking.cold_storage_slot_id)
    } else if (slots.length > 0) {
      setSelectedSlotId(slots[0].id)
    }
  }, [activePacking?.id, activePacking?.cold_storage_slot_id, slots])

  const handleSaveQc = async () => {
    if (!qcBatch) return
    if (coreTemp === null || Number.isNaN(coreTemp)) {
      message.warning('Vui lòng nhập nhiệt độ lõi đo được trước khi lưu.')
      return
    }
    try {
      const res = await recordQcMutation.mutateAsync({
        production_batch_id: qcBatch.id,
        core_temp_c: coreTemp,
        qc_note: qcNote,
      })
      if (res.passed) {
        message.success(res.message)
      } else {
        message.warning(res.message)
      }
      setQcBatch(null)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Lỗi ghi nhận QC')
    }
  }

  const handleMarkPortioned = async (batchId: string) => {
    try {
      await portionedMutation.mutateAsync(batchId)
      message.success('Đã xác nhận hoàn tất chia suất.')
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể chuyển trạng thái chia suất')
    }
  }

  const handleToggleItem = async (
    packingId: string,
    itemId: string,
    mode: 'CHECK' | 'MISSING',
    dishName: string,
    wasMissing: boolean,
  ) => {
    try {
      await toggleItemMutation.mutateAsync({
        order_packing_id: packingId,
        item_id: itemId,
        mode,
      })
      if (mode === 'MISSING' && !wasMissing) {
        message.warning(
          `Đã báo thiếu hộp cho "${dishName}" — hệ thống đã tự mở hồ sơ hỗ trợ hoàn tiền cho CSKH.`,
        )
      } else if (wasMissing) {
        message.info(
          `Đã hủy đánh dấu thiếu hộp cho "${dishName}" và thu hồi hồ sơ hoàn tiền thiếu hộp liên quan.`,
        )
      }
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể cập nhật checklist')
    }
  }

  const handleConfirmToggleMissing = (
    packing: OrderPackingDetail,
    item: OrderPackingItemDetail,
  ) => {
    if (!item.is_missing) {
      modal.confirm({
        title: 'Xác nhận báo thiếu hộp suất ăn?',
        content: (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
            <div>
              <strong>Món:</strong> [{MEAL_SLOT_LABEL[item.meal_slot]}] {item.dish_name}
            </div>
            <div>
              <strong>Số lượng:</strong> 1 hộp (1 suất) · Túi{' '}
              <strong className="tabular-nums">{formatShortCode(packing.delivery_code)}</strong>
            </div>
            <div style={{ color: 'var(--ec-danger)', fontSize: 13 }}>
              Hệ thống sẽ tự động mở hồ sơ hỗ trợ thiếu hộp (SHORTAGE) để CSKH liên hệ hoàn tiền
              cho khách hàng.
            </div>
          </div>
        ),
        okText: 'Xác nhận báo thiếu hộp',
        okButtonProps: { danger: true },
        cancelText: 'Hủy',
        onOk: () =>
          handleToggleItem(packing.id, item.id, 'MISSING', item.dish_name, item.is_missing),
      })
    } else {
      modal.confirm({
        title: 'Hủy đánh dấu báo thiếu hộp?',
        content: `Bỏ đánh dấu thiếu hộp cho món "${item.dish_name}" (1 suất) trong túi ${formatShortCode(packing.delivery_code)} và tự động thu hồi hồ sơ thiếu hộp (SHORTAGE) đang mở?`,
        okText: 'Đồng ý',
        cancelText: 'Giữ nguyên',
        onOk: () =>
          handleToggleItem(packing.id, item.id, 'MISSING', item.dish_name, item.is_missing),
      })
    }
  }
  const handleCompletePacking = async () => {
    if (!activePacking) return
    try {
      await completePackingMutation.mutateAsync({
        order_packing_id: activePacking.id,
        cold_storage_slot_id: selectedSlotId,
      })
      message.success(
        `Đã xác nhận hoàn tất đóng gói và xếp kho lạnh cho ${formatShortCode(activePacking.delivery_code)}.`,
      )
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể hoàn tất đóng gói')
    }
  }

  const batchColumns: ColumnsType<ProductionBatchDetail> = [
    {
      title: 'Món ăn & Lô nguyên liệu (FEFO)',
      key: 'dish',
      render: (_, r) => {
        const reqs = r.material_requirements ?? []
        const issuedByIng = new Map<string, number>()
        for (const lot of r.material_lots) {
          if (lot.ingredient_id) {
            issuedByIng.set(lot.ingredient_id, (issuedByIng.get(lot.ingredient_id) ?? 0) + lot.used_qty)
          }
        }
        const satisfiedCount = reqs.filter(
          (req) => (issuedByIng.get(req.ingredient_id) ?? 0) + 0.0001 >= req.required_qty,
        ).length
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 700 }}>{r.dish_name}</span>
              {reqs.length > 0 && (
                <StatusChip
                  label={
                    satisfiedCount >= reqs.length
                      ? `Đủ nguyên liệu (${satisfiedCount}/${reqs.length})`
                      : `Chưa xuất đủ NL (${satisfiedCount}/${reqs.length})`
                  }
                  tone={satisfiedCount >= reqs.length ? 'success' : 'orange'}
                />
              )}
            </div>
            <div className="ec-meta-text tabular-nums">
              Lô đã xuất:{' '}
              {r.material_lots.length > 0
                ? r.material_lots
                    .map(
                      (l) =>
                        `${formatShortCode(l.lot_code)} (${formatQty(l.used_qty)}${l.unit}${l.expiry_date ? ` · HSD ${formatDateVn(l.expiry_date)}` : ''})`,
                    )
                    .join(', ')
                : 'Chưa xuất lô nguyên liệu'}
            </div>
            {r.customer_notes && r.customer_notes.length > 0 && (
              <div
                style={{
                  marginTop: 2,
                  padding: '6px 10px',
                  borderRadius: 8,
                  backgroundColor: '#fffbf2',
                  border: '1px solid #f0cfa0',
                  color: '#9A5B00',
                  fontSize: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2,
                }}
              >
                {r.customer_notes.map((n, idx) => (
                  <div key={`${n.order_code}-${n.meal_slot}-${idx}`}>
                    <strong>
                      Lưu ý khách ({formatShortCode(n.order_code)} · {n.ship_to_name} ·{' '}
                      {MEAL_SLOT_LABEL[n.meal_slot]}):
                    </strong>{' '}
                    “{n.note}”
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      },
    },
    {
      title: 'Biến thể / Suất',
      key: 'portions',
      align: 'right',
      width: 135,
      render: (_, r) => (
        <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
          <strong>{r.planned_portions} suất</strong> · {r.portion_factor.toFixed(2)}x
        </span>
      ),
    },
    {
      title: 'QC & HSD',
      key: 'qc',
      align: 'center',
      width: 190,
      render: (_, r) => (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
          <StatusChip status={r.status} />
          <div className="ec-meta-text tabular-nums" style={{ whiteSpace: 'nowrap' }}>
            {r.core_temp_c !== null ? `Lõi: ${r.core_temp_c}°C` : 'Chưa đo lõi'}
            {r.expiry_date ? ` · HSD: ${formatDateVn(r.expiry_date)}` : ''}
          </div>
        </div>
      ),
    },
    {
      title: 'Thao tác bếp',
      key: 'actions',
      align: 'center',
      width: 300,
      render: (_, r) => {
        const isExpiredForDelivery = Boolean(r.expiry_date && r.expiry_date < r.delivery_date)
        const isPortioned = r.status === 'PORTIONED'
        const canPrintLabel =
          isKitchen &&
          (r.status === 'QC_PASSED' || r.status === 'PORTIONED') &&
          !isExpiredForDelivery
        const isRowPortioning =
          portionedMutation.isPending && portionedMutation.variables === r.id
        return (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'nowrap' }}>
              <Tooltip
                title={
                  !isKitchen
                    ? 'Chỉ nhân viên Bếp mới được ghi nhận nhiệt độ QC'
                    : isPortioned
                      ? 'Mẻ đã hoàn tất chia suất — khóa nhập lại QC'
                      : undefined
                }
              >
                <span>
                  <Button
                    size="small"
                    type="default"
                    disabled={!isKitchen || isPortioned}
                    onClick={() => {
                      setQcBatch(r)
                      setCoreTemp(r.core_temp_c ?? null)
                      setQcNote(r.qc_note ?? '')
                    }}
                  >
                    Nhập QC
                  </Button>
                </span>
              </Tooltip>
              <Tooltip
                title={
                  !isKitchen
                    ? 'Chỉ nhân viên Bếp mới được in nhãn hộp'
                    : isExpiredForDelivery
                      ? `Chặn in nhãn: HSD (${formatDateVn(r.expiry_date!)}) sớm hơn ngày giao`
                      : undefined
                }
              >
                <span>
                  <Button
                    size="small"
                    type="default"
                    disabled={!canPrintLabel}
                    onClick={() => setLabelPreviewBatch(r)}
                  >
                    In nhãn
                  </Button>
                </span>
              </Tooltip>
              {r.status === 'QC_PASSED' && !isExpiredForDelivery && (
                <Tooltip
                  title={!isKitchen ? 'Chỉ nhân viên Bếp mới được xác nhận chia suất' : undefined}
                >
                  <span>
                    <Button
                      size="small"
                      type="default"
                      disabled={!isKitchen}
                      loading={isRowPortioning}
                      onClick={() => void handleMarkPortioned(r.id)}
                    >
                      Xong chia suất
                    </Button>
                  </span>
                </Tooltip>
              )}
            </div>
            {isExpiredForDelivery && (
              <span style={{ fontSize: 11, color: 'var(--ec-danger)', textAlign: 'center' }}>
                Chặn in nhãn: HSD ({formatDateVn(r.expiry_date!)}) sớm hơn ngày giao
              </span>
            )}
          </div>
        )
      },
    },
  ]

  const allPackingItemsHandled = Boolean(
    activePacking && activePacking.items.every((i) => i.is_checked || i.is_missing),
  )
  const hasAtLeastOneCheckedItem = Boolean(
    activePacking && activePacking.items.some((i) => i.is_checked),
  )
  const selectedSlot = slots.find((s) => s.id === selectedSlotId) ?? null
  const isSelectedSlotFull = Boolean(
    selectedSlot && selectedSlot.used_bags >= selectedSlot.capacity_bags,
  )

  const unreadyQcItems = useMemo(
    () => (activePacking ? findUnreadyQcItems(activePacking, batches) : []),
    [activePacking, batches],
  )
  const unreadyQcByItemId = useMemo(
    () => new Map(unreadyQcItems.map((u) => [u.itemId, u])),
    [unreadyQcItems],
  )

  const packingBlockReason = useMemo(() => {
    if (!activePacking) return null
    if (!isPacker) return 'Chỉ nhân viên Đóng gói mới được xác nhận hoàn tất đóng gói.'
    if (!activePacking.tracking_code)
      return 'Túi chưa có mã vận đơn — cần đặt lại chuyến trước khi in phiếu A6 và đóng gói.'
    if (unreadyQcItems.length > 0) {
      const details = unreadyQcItems.map((u) => `"${u.dishName}" (${u.reason})`).join('; ')
      return `Chặn đóng gói — món thuộc mẻ chưa đạt QC hợp lệ: ${details}.`
    }
    if (!allPackingItemsHandled)
      return 'Cần tick đủ mọi hộp hoặc đánh dấu báo thiếu trước khi hoàn tất đóng gói.'
    if (!hasAtLeastOneCheckedItem)
      return 'Chặn đóng gói: Tất cả món trong túi đều báo thiếu (0 hộp thực tế) — không thể đóng gói túi rỗng giao shipper.'
    if (!selectedSlot) return 'Vui lòng chọn kệ kho lạnh.'
    if (isSelectedSlotFull)
      return `Kệ kho lạnh "${selectedSlot.code}" đã đầy sức chứa (${selectedSlot.used_bags}/${selectedSlot.capacity_bags} túi).`
    return null
  }, [
    activePacking,
    isPacker,
    unreadyQcItems,
    allPackingItemsHandled,
    hasAtLeastOneCheckedItem,
    selectedSlot,
    isSelectedSlotFull,
  ])

  const emptyDescription = useMemo(() => {
    return `Ngày giao ${formatDateVn(deliveryDate)} chưa có lệnh sản xuất hoặc túi đóng gói nào. Vui lòng chạy Chốt nhu cầu tại mục Kế hoạch ngày giao hoặc chọn một ngày giao khác trên thanh Topbar.`
  }, [deliveryDate])

  const printablePackings = packings.filter((p) => Boolean(p.tracking_code))
  const blockedA6Packings = packings.filter((p) => !p.tracking_code)

  return (
    <QueryStateBoundary
      isLoading={query.isLoading}
      isError={query.isError}
      error={query.error}
      onRetry={() => void query.refetch()}
      isEmpty={!data || (batches.length === 0 && packings.length === 0)}
      emptyTitle={`Chưa có lệnh sản xuất & đóng gói cho ngày ${formatDateVn(deliveryDate)}`}
      emptyDescription={emptyDescription}
      loadingSkeleton={
        <div className="ec-card" style={{ padding: 20 }}>
          <Skeleton active paragraph={{ rows: 6 }} />
        </div>
      }
    >
      <Tabs
        defaultActiveKey={roleCode === 'PACKER' ? 'packing' : 'kitchen'}
        items={[
          {
            key: 'kitchen',
            label: `Bếp & Kiểm tra chất lượng QC (${batches.length} mẻ)`,
            children: (
              <section className="ec-card" style={{ padding: 20 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 14,
                    flexWrap: 'wrap',
                    gap: 8,
                  }}
                >
                  <h2 className="ec-section-title">
                    Lệnh sản xuất ngày X ({formatDateVn(deliveryDate)})
                  </h2>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <StatusChip label="Ngưỡng làm lạnh nhanh: ≤ 5.0°C" tone="brand" />
                    <Tooltip
                      title={
                        !isKitchen
                          ? 'Chỉ nhân viên Bếp mới được in hàng loạt nhãn hộp'
                          : validLabelBatches.length === 0
                            ? 'Chưa có mẻ đạt QC hợp lệ để in nhãn'
                            : undefined
                      }
                    >
                      <span>
                        <Button
                          type="primary"
                          disabled={!isKitchen || validLabelBatches.length === 0}
                          onClick={() => setBulkLabelsOpen(true)}
                        >
                          In hàng loạt nhãn hộp ({validLabelBatches.length} mẻ)
                        </Button>
                      </span>
                    </Tooltip>
                  </div>
                </div>
                <Table<ProductionBatchDetail>
                  rowKey="id"
                  columns={batchColumns}
                  dataSource={filteredBatches}
                  pagination={false}
                  size="middle"
                  locale={{
                    emptyText: (
                      <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description={
                          Boolean(q)
                            ? 'Không tìm thấy mẻ sản xuất phù hợp từ khóa'
                            : 'Chưa có mẻ sản xuất nào cho ngày này'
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
            ),
          },
          {
            key: 'packing',
            label: `Đóng gói A6 & Kho lạnh (${packings.filter((p) => ['PACKED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED'].includes(p.delivery_status)).length}/${packings.length} túi)`,
            children: (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div
                  className="ec-card"
                  style={{
                    padding: '14px 20px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <strong>In hàng loạt phiếu giao hàng khổ A6</strong>
                    <div className="ec-meta-text tabular-nums">
                      Hợp lệ để in: {printablePackings.length} túi · Chặn in (chưa có mã vận đơn):{' '}
                      <strong style={{ color: 'var(--ec-danger)' }}>
                        {blockedA6Packings.length}
                      </strong>
                    </div>
                  </div>
                  <Tooltip
                    title={
                      !isPacker
                        ? 'Chỉ nhân viên Đóng gói mới được in phiếu A6'
                        : printablePackings.length === 0
                          ? 'Không có túi hàng nào đủ điều kiện in phiếu A6'
                          : undefined
                    }
                  >
                    <span>
                      <Button
                        type="primary"
                        disabled={!isPacker || printablePackings.length === 0}
                        onClick={() => setBulkA6Open(true)}
                      >
                        In hàng loạt phiếu A6 ({printablePackings.length})
                      </Button>
                    </span>
                  </Tooltip>
                </div>

                {filteredPackings.length === 0 ? (
                  <div className="ec-card" style={{ padding: 32, textAlign: 'center' }}>
                    <Empty description="Không có túi đóng gói khớp bộ lọc">
                      {Boolean(q) && (
                        <Button size="small" onClick={clearSearch}>
                          Xóa bộ lọc
                        </Button>
                      )}
                    </Empty>
                  </div>
                ) : (
                  <div className="ec-split-pane">
                    {/* Left Packing Queue */}
                    <div className="ec-queue-list">
                      {filteredPackings.map((p) => (
                        <article
                          key={p.id}
                          className={`ec-queue-item${activePacking?.id === p.id ? ' is-selected' : ''}`}
                          onClick={() => setSelectedPackingId(p.id)}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                            <strong className="tabular-nums" title={p.delivery_code}>
                              {formatShortCode(p.delivery_code)}
                            </strong>
                            <StatusChip status={p.delivery_status} />
                          </div>
                          <div style={{ fontSize: 13, fontWeight: 600 }}>
                            {p.ship_to_name} · {p.zone_name}
                          </div>
                          <div className="ec-meta-text tabular-nums">
                            Mã vận đơn:{' '}
                            {p.tracking_code ? (
                              <strong>{p.tracking_code}</strong>
                            ) : (
                              <span style={{ color: 'var(--ec-danger)' }}>
                                Chưa có mã vận đơn (chặn in A6)
                              </span>
                            )}
                          </div>
                          {p.order_note && (
                            <div
                              style={{
                                marginTop: 4,
                                fontSize: 11.5,
                                fontWeight: 600,
                                color: '#9A5B00',
                              }}
                            >
                              Ghi chú bếp: {p.order_note}
                            </div>
                          )}
                        </article>
                      ))}
                    </div>

                    {/* Right Packing Bench Checklist */}
                    {activePacking && (
                      <section
                        className="ec-card"
                        style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: 8,
                          }}
                        >
                          <div>
                            <h2 className="ec-section-title tabular-nums">
                              Túi {formatShortCode(activePacking.delivery_code)} (Ngày{' '}
                              {activePacking.day_sequence}/5)
                            </h2>
                            <div className="ec-meta-text">
                              {activePacking.ship_to_name} · {activePacking.ship_to_phone} ·{' '}
                              {activePacking.ship_to_address}
                            </div>
                          </div>
                          <StatusChip status={activePacking.delivery_status} />
                        </div>

                        {activePacking.order_note && (
                          <div
                            style={{
                              padding: '10px 12px',
                              borderRadius: 10,
                              backgroundColor: '#fffbf2',
                              border: '1px solid #f0cfa0',
                              color: '#9A5B00',
                              fontSize: 13,
                            }}
                          >
                            <strong>Ghi chú bếp / Dị ứng:</strong> {activePacking.order_note}
                          </div>
                        )}

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                          <div style={{ fontSize: 13, fontWeight: 700 }}>
                            Checklist món ăn theo phiếu A6
                          </div>
                          {activePacking.items.map((item) => {
                            const isTogglingThis =
                              toggleItemMutation.isPending &&
                              toggleItemMutation.variables?.item_id === item.id
                            const unreadyInfo = unreadyQcByItemId.get(item.id)
                            return (
                              <div
                                key={item.id}
                                className="ec-check-row"
                                style={{
                                  backgroundColor: item.is_missing
                                    ? 'var(--ec-danger-soft)'
                                    : unreadyInfo
                                      ? 'var(--ec-warning-soft)'
                                      : item.is_checked
                                        ? 'var(--ec-primary-soft)'
                                        : 'var(--ec-surface-low)',
                                }}
                              >
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                  <Checkbox
                                    checked={item.is_checked}
                                    disabled={
                                      !isPacker ||
                                      ['PACKED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED', 'CANCELLED'].includes(
                                        activePacking.delivery_status,
                                      )
                                    }
                                    onChange={() =>
                                      void handleToggleItem(
                                        activePacking.id,
                                        item.id,
                                        'CHECK',
                                        item.dish_name,
                                        item.is_missing,
                                      )
                                    }
                                  >
                                    <span style={{ fontWeight: 600 }}>
                                      [{MEAL_SLOT_LABEL[item.meal_slot]}] {item.dish_name}
                                    </span>
                                  </Checkbox>
                                  {unreadyInfo && (
                                    <span
                                      style={{
                                        fontSize: 11.5,
                                        color: 'var(--ec-danger)',
                                        fontWeight: 600,
                                        paddingLeft: 24,
                                      }}
                                    >
                                      Chặn đóng gói: mẻ {unreadyInfo.reason}
                                    </span>
                                  )}
                                </div>

                                <Tooltip
                                  title={
                                    !isPacker
                                      ? 'Chỉ nhân viên Đóng gói mới được báo thiếu hộp'
                                      : ['PACKED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED', 'CANCELLED'].includes(
                                            activePacking.delivery_status,
                                          )
                                        ? 'Túi hàng đã hoàn tất đóng gói hoặc đã bàn giao'
                                        : undefined
                                  }
                                >
                                  <span>
                                    <Button
                                      size="small"
                                      danger
                                      type="default"
                                      loading={isTogglingThis}
                                      disabled={
                                        !isPacker ||
                                        ['PACKED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED', 'CANCELLED'].includes(
                                          activePacking.delivery_status,
                                        )
                                      }
                                      onClick={() => handleConfirmToggleMissing(activePacking, item)}
                                    >
                                      {item.is_missing ? 'Đã báo thiếu hộp' : 'Báo thiếu hộp'}
                                    </Button>
                                  </span>
                                </Tooltip>
                              </div>
                            )
                          })}
                        </div>

                        <div>
                          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                            Xếp kệ kho lạnh theo khu vực giao
                          </div>
                          <Select
                            value={selectedSlotId}
                            onChange={setSelectedSlotId}
                            disabled={
                              !isPacker ||
                              ['PACKED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED', 'CANCELLED'].includes(
                                activePacking.delivery_status,
                              )
                            }
                            options={slots.map((s) => ({
                              value: s.id,
                              label: `${s.code} (${s.used_bags}/${s.capacity_bags} túi)${s.used_bags >= s.capacity_bags ? ' · Đã đầy' : ''}`,
                            }))}
                            style={{ width: '100%' }}
                          />
                        </div>

                        {!['PACKED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED', 'CANCELLED'].includes(
                          activePacking.delivery_status,
                        ) && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                            <Tooltip title={packingBlockReason ?? undefined}>
                              <span>
                                <Button
                                  type="default"
                                  size="large"
                                  block
                                  disabled={Boolean(packingBlockReason)}
                                  loading={completePackingMutation.isPending}
                                  onClick={() => void handleCompletePacking()}
                                >
                                  Xác nhận Đã đóng gói
                                </Button>
                              </span>
                            </Tooltip>
                            {packingBlockReason && (
                              <span
                                className="ec-meta-text"
                                style={{
                                  color:
                                    unreadyQcItems.length > 0 ||
                                    !activePacking.tracking_code ||
                                    !hasAtLeastOneCheckedItem
                                      ? 'var(--ec-danger)'
                                      : 'var(--ec-warning)',
                                  fontWeight: 600,
                                }}
                              >
                                {packingBlockReason}
                              </span>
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
        ]}
      />

      {/* QC Temperature Modal */}
      <Modal
        title={`Ghi nhận nhiệt độ lõi QC · ${qcBatch?.dish_name ?? ''}`}
        open={Boolean(qcBatch)}
        onCancel={() => setQcBatch(null)}
        onOk={() => void handleSaveQc()}
        okText="Lưu kết quả QC"
        cancelText="Hủy"
        okButtonProps={{ disabled: coreTemp === null }}
        confirmLoading={recordQcMutation.isPending}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 8 }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
              Nhiệt độ lõi sau làm lạnh nhanh (°C — đạt chuẩn ≤ 5.0°C) *
            </div>
            <InputNumber
              step={0.1}
              min={-10}
              max={100}
              value={coreTemp}
              placeholder="Nhập nhiệt độ lõi đo thực tế (VD: 3.8)"
              onChange={(v) =>
                setCoreTemp(typeof v === 'number' && !Number.isNaN(v) ? v : null)
              }
              style={{ width: '100%' }}
              suffix="°C"
            />
            {coreTemp === null && (
              <div className="ec-meta-text" style={{ marginTop: 4, color: 'var(--ec-warning)' }}>
                Bắt buộc đo và nhập nhiệt độ lõi thực tế trước khi lưu kết quả QC.
              </div>
            )}
          </div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Ghi chú QC</div>
            <Input.TextArea
              rows={2}
              value={qcNote}
              onChange={(e) => setQcNote(e.target.value)}
              placeholder="Cảm quan món ăn, độ chín, tình trạng làm lạnh..."
            />
          </div>
        </div>
      </Modal>

      {/* Meal Box Label Print Preview Modal */}
      <Modal
        title="Bản xem trước nhãn hộp suất ăn"
        open={Boolean(labelPreviewBatch)}
        onCancel={() => setLabelPreviewBatch(null)}
        footer={[
          <Button key="close" onClick={() => setLabelPreviewBatch(null)}>
            Đóng
          </Button>,
          <Button
            key="print"
            type="primary"
            onClick={() => {
              window.print()
              setLabelPreviewBatch(null)
            }}
          >
            In nhãn hộp ({labelPreviewBatch?.planned_portions} nhãn)
          </Button>,
        ]}
      >
        {labelPreviewBatch && (
          <div
            style={{
              padding: 18,
              borderRadius: 12,
              border: '1.5px solid #191C1E',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
              <span style={{ color: 'var(--ec-primary)' }}>EATCLEAN TP.HCM</span>
              <span className="tabular-nums">
                Khẩu phần {labelPreviewBatch.portion_factor.toFixed(2)}x
              </span>
            </div>
            <div style={{ fontSize: 16, fontWeight: 700 }}>{labelPreviewBatch.dish_name}</div>
            <div className="tabular-nums" style={{ fontSize: 13, fontWeight: 600 }}>
              {formatKcal(labelPreviewBatch.kcal)} ·{' '}
              {formatMacroSummary(
                labelPreviewBatch.protein_g,
                labelPreviewBatch.carb_g,
                labelPreviewBatch.fat_g,
              )}
            </div>
            <div className="ec-meta-text tabular-nums">
              Ngày ăn: <strong>{formatDateVn(labelPreviewBatch.delivery_date)}</strong> · HSD:{' '}
              <strong>
                {labelPreviewBatch.expiry_date ? formatDateVn(labelPreviewBatch.expiry_date) : '—'}
              </strong>
            </div>
            <div style={{ fontSize: 12, borderTop: '1px dashed #9AA599', paddingTop: 6 }}>
              Bảo quản ngăn mát 2–5°C (không cấp đông). Mở hé nắp, hâm lò vi sóng 2 phút trước khi
              dùng.
            </div>
          </div>
        )}
      </Modal>

      {/* Bulk Meal Box Labels Print Preview Modal */}
      <Modal
        title={`In hàng loạt nhãn hộp suất ăn (${validLabelBatches.reduce((sum, b) => sum + b.planned_portions, 0)} nhãn)`}
        open={bulkLabelsOpen}
        onCancel={() => setBulkLabelsOpen(false)}
        width={640}
        footer={[
          <Button key="close" onClick={() => setBulkLabelsOpen(false)}>
            Đóng
          </Button>,
          <Button
            key="print"
            type="primary"
            disabled={validLabelBatches.length === 0}
            onClick={() => {
              window.print()
              setBulkLabelsOpen(false)
            }}
          >
            In toàn bộ ({validLabelBatches.reduce((sum, b) => sum + b.planned_portions, 0)} nhãn)
          </Button>,
        ]}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
          {expiredLabelBatches.length > 0 && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 10,
                backgroundColor: 'var(--ec-danger-soft)',
                color: 'var(--ec-danger)',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              Tự động bỏ qua {expiredLabelBatches.length} mẻ có HSD sớm hơn ngày giao:{' '}
              {expiredLabelBatches.map((b) => b.dish_name).join(', ')}.
            </div>
          )}

          {validLabelBatches.map((batch) => (
            <div
              key={batch.id}
              style={{
                padding: 16,
                borderRadius: 12,
                border: '1.5px solid #191C1E',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                <span style={{ color: 'var(--ec-primary)' }}>EATCLEAN TP.HCM</span>
                <span className="tabular-nums">
                  {batch.planned_portions} nhãn · {batch.portion_factor.toFixed(2)}x
                </span>
              </div>
              <div style={{ fontSize: 15, fontWeight: 700 }}>{batch.dish_name}</div>
              <div className="tabular-nums" style={{ fontSize: 13, fontWeight: 600 }}>
                {formatKcal(batch.kcal)} ·{' '}
                {formatMacroSummary(batch.protein_g, batch.carb_g, batch.fat_g)}
              </div>
              <div className="ec-meta-text tabular-nums">
                Ngày ăn: <strong>{formatDateVn(batch.delivery_date)}</strong> · HSD:{' '}
                <strong>{batch.expiry_date ? formatDateVn(batch.expiry_date) : '—'}</strong>
              </div>
            </div>
          ))}
        </div>
      </Modal>

      {/* Bulk A6 Delivery Slip Preview Modal */}
      <Modal
        title="Xem trước phiếu giao hàng khổ A6 (In hàng loạt)"
        open={bulkA6Open}
        onCancel={() => setBulkA6Open(false)}
        width={680}
        footer={[
          <Button key="close" onClick={() => setBulkA6Open(false)}>
            Đóng
          </Button>,
          <Button
            key="print"
            type="primary"
            disabled={printablePackings.length === 0}
            onClick={() => {
              window.print()
              setBulkA6Open(false)
            }}
          >
            In {printablePackings.length} phiếu A6
          </Button>,
        ]}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
          {blockedA6Packings.length > 0 && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 10,
                backgroundColor: 'var(--ec-danger-soft)',
                color: 'var(--ec-danger)',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              Đã chặn in {blockedA6Packings.length} túi chưa có mã vận đơn:{' '}
              {blockedA6Packings.map((p) => formatShortCode(p.delivery_code)).join(', ')}.
            </div>
          )}

          {printablePackings.map((p) => (
            <div
              key={p.id}
              style={{
                padding: 16,
                borderRadius: 12,
                border: '1.5px solid #191C1E',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                <span>EATCLEAN · PHIẾU GIAO A6 (Ngày {p.day_sequence}/5)</span>
                <span className="tabular-nums">Vận đơn: {p.tracking_code}</span>
              </div>
              <div className="ec-meta-text tabular-nums">
                QR Mã lần giao: <strong>{formatShortCode(p.delivery_code)}</strong> · Khu vực:{' '}
                {p.zone_name}
              </div>
              <div style={{ fontSize: 13 }}>
                <strong>{p.ship_to_name}</strong> ({p.ship_to_phone}) — {p.ship_to_address}
              </div>
              <div style={{ fontSize: 12, borderTop: '1px dashed #9AA599', paddingTop: 6 }}>
                <strong>Danh sách món ({p.items.length} hộp):</strong>{' '}
                {p.items.map((i) => `[${MEAL_SLOT_LABEL[i.meal_slot]}] ${i.dish_name}`).join(' · ')}
              </div>
              {p.order_note && (
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: '#9A5B00',
                    backgroundColor: '#fffbf2',
                    border: '1px solid #f0cfa0',
                    borderRadius: 8,
                    padding: '6px 10px',
                  }}
                >
                  Ghi chú bếp / Dị ứng: {p.order_note}
                </div>
              )}
            </div>
          ))}
        </div>
      </Modal>
    </QueryStateBoundary>
  )
}
