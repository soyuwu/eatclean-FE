import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Alert, App as AntdApp, Button, Checkbox, Empty, InputNumber, Modal, Progress, Table, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { StatusChip } from '../../../shared/ui'
import { formatDateVn, formatQty, formatShortCode } from '../../../shared/utils/format'
import { getPlanningByDate } from '../../admin-planning-bom/api'
import { adminPlanningKeys } from '../../admin-planning-bom/hooks'
import type { ProductionBatchDetail } from '../../admin-production-packing/types'
import {
  buildDailyFefoPlan,
  FEFO_EPS,
  roundFefoQty,
  validateEditedAllocations,
} from '../fefoPlan'
import type {
  DailyFefoAllocationItem,
  DailyFefoRequirementSummary,
  IngredientMeta,
} from '../fefoPlan'
import { useIssueFefoBatch } from '../hooks'
import type { IssueFefoBatchResult } from '../hooks'
import type { InventoryLot, StockMovement } from '../types'

export interface DailyFefoIssueModalProps {
  open: boolean
  onClose: () => void
  deliveryDate: string
  requiredMinExpiry: string
  batches: ProductionBatchDetail[]
  lots: InventoryLot[]
  movements: StockMovement[]
  isWarehouse: boolean
  isProductionLoading: boolean
}

const REQ_STATUS_META: Record<
  DailyFefoRequirementSummary['status'],
  { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }
> = {
  ALREADY_ISSUED: { label: 'Đã xuất đủ', tone: 'neutral' },
  READY: { label: 'Đủ tồn', tone: 'success' },
  PARTIAL: { label: 'Thiếu tồn', tone: 'danger' },
  OUT_OF_STOCK: { label: 'Hết tồn', tone: 'danger' },
}

export function DailyFefoIssueModal({
  open,
  onClose,
  deliveryDate,
  requiredMinExpiry,
  batches,
  lots,
  movements,
  isWarehouse,
  isProductionLoading,
}: DailyFefoIssueModalProps) {
  const { message } = AntdApp.useApp()
  const batchIssueMutation = useIssueFefoBatch()

  const basePlan = useMemo(
    () =>
      buildDailyFefoPlan({
        batches,
        lots,
        movements,
        requiredMinExpiry,
      }),
    [batches, lots, movements, requiredMinExpiry],
  )

  const needsPlanningFallback = open && basePlan.missingMetaIngredientIds.length > 0
  const planningQuery = useQuery({
    queryKey: adminPlanningKeys.byDate(deliveryDate),
    queryFn: ({ signal }) => getPlanningByDate(deliveryDate, signal),
    enabled: needsPlanningFallback && Boolean(deliveryDate),
  })

  const fallbackIngredientMeta = useMemo(() => {
    const map = new Map<string, IngredientMeta>()
    for (const m of planningQuery.data?.materials ?? []) {
      map.set(m.ingredient_id, { name: m.ingredient_name, unit: m.unit })
    }
    return map
  }, [planningQuery.data?.materials])

  const plan = useMemo(
    () =>
      buildDailyFefoPlan({
        batches,
        lots,
        movements,
        requiredMinExpiry,
        fallbackIngredientMeta,
      }),
    [batches, lots, movements, requiredMinExpiry, fallbackIngredientMeta],
  )

  const lotsById = useMemo(() => new Map(lots.map((l) => [l.id, l])), [lots])
  const requirementByKey = useMemo(
    () => new Map(plan.requirements.map((r) => [r.key, r])),
    [plan.requirements],
  )

  const [qtyByKey, setQtyByKey] = useState<Record<string, number>>({})
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set())
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [lastResult, setLastResult] = useState<IssueFefoBatchResult | null>(null)

  const allocSignature = useMemo(
    () => plan.allocations.map((a) => `${a.key}:${a.qty}`).join('|'),
    [plan.allocations],
  )

  useEffect(() => {
    if (!open) return
    setProgress(null)
    setLastResult(null)
  }, [open, deliveryDate])

  useEffect(() => {
    if (!open) return
    const nextQty: Record<string, number> = {}
    const nextSelected = new Set<string>()
    for (const alloc of plan.allocations) {
      nextQty[alloc.key] = alloc.qty
      if (alloc.qty > FEFO_EPS) nextSelected.add(alloc.key)
    }
    setQtyByKey(nextQty)
    setSelectedKeys(nextSelected)
  }, [open, deliveryDate, allocSignature])

  const selectedAllocations = useMemo(
    () => plan.allocations.filter((a) => selectedKeys.has(a.key)),
    [plan.allocations, selectedKeys],
  )

  const activeItemsToSubmit = useMemo(
    () =>
      selectedAllocations
        .map((a) => ({
          alloc: a,
          qty: roundFefoQty(Math.max(0, qtyByKey[a.key] ?? a.qty)),
        }))
        .filter((item) => item.qty > FEFO_EPS),
    [selectedAllocations, qtyByKey],
  )

  const validation = useMemo(
    () => validateEditedAllocations(selectedAllocations, qtyByKey, lotsById),
    [selectedAllocations, qtyByKey, lotsById],
  )

  const allAlreadyIssued =
    plan.batchCountWithReq > 0 &&
    plan.requirements.length > 0 &&
    plan.requirements.every((r) => r.status === 'ALREADY_ISSUED')

  const isPending = batchIssueMutation.isPending
  const allChecked =
    plan.allocations.length > 0 &&
    plan.allocations.every((a) => selectedKeys.has(a.key))
  const someChecked =
    !allChecked && plan.allocations.some((a) => selectedKeys.has(a.key))

  const disableReason = !isWarehouse
    ? 'Chỉ nhân viên Kho mới được phép xuất kho FEFO'
    : isProductionLoading
      ? 'Đang tải danh sách mẻ sản xuất...'
      : plan.batchCountWithReq === 0
        ? 'Ngày giao này chưa có mẻ sản xuất kèm định mức nguyên liệu'
        : plan.hasInventoryShortage
          ? 'Tồn kho hợp lệ không đủ cho toàn bộ định mức ngày — không thể xuất FEFO theo ngày'
          : validation.hasLotOverflow
            ? 'Tổng số lượng xuất của một số lô vượt quá tồn hiện có'
            : activeItemsToSubmit.length === 0
              ? 'Chưa có dòng phân bổ nào có số lượng > 0 được chọn'
              : undefined

  const handleToggleAll = (checked: boolean) => {
    if (checked) {
      setSelectedKeys(new Set(plan.allocations.map((a) => a.key)))
    } else {
      setSelectedKeys(new Set())
    }
  }

  const handleToggleRow = (key: string, checked: boolean) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev)
      if (checked) next.add(key)
      else next.delete(key)
      return next
    })
  }

  const handleConfirm = async () => {
    if (disableReason || isPending) return
    setLastResult(null)
    setProgress({ done: 0, total: activeItemsToSubmit.length })

    const payloadItems = activeItemsToSubmit.map(({ alloc, qty }) => ({
      key: alloc.key,
      label: `${alloc.dish_name} · ${alloc.ingredient_name} (${formatShortCode(alloc.lot_code)})`,
      inventory_lot_id: alloc.lot_id,
      production_batch_id: alloc.batch_id,
      qty,
    }))

    const result = await batchIssueMutation.mutateAsync({
      items: payloadItems,
      delivery_date: deliveryDate,
      onProgress: (done, total) => setProgress({ done, total }),
    })

    setLastResult(result)
    setProgress(null)

    if (result.failed.length === 0) {
      message.success(
        `Đã xuất FEFO thành công ${result.succeeded} dòng cho ngày ${formatDateVn(deliveryDate)}.`,
      )
      onClose()
    } else {
      message.warning(
        `Đã xuất thành công ${result.succeeded}/${payloadItems.length} dòng; ${result.failed.length} dòng gặp lỗi.`,
      )
    }
  }

  const columns: ColumnsType<DailyFefoAllocationItem> = [
    {
      title: (
        <Checkbox
          checked={allChecked}
          indeterminate={someChecked}
          disabled={isPending || plan.allocations.length === 0}
          onChange={(e) => handleToggleAll(e.target.checked)}
        />
      ),
      key: 'select',
      width: 44,
      align: 'center',
      render: (_, r) => (
        <Checkbox
          checked={selectedKeys.has(r.key)}
          disabled={isPending}
          onChange={(e) => handleToggleRow(r.key, e.target.checked)}
        />
      ),
    },
    {
      title: 'Món ăn / Mẻ',
      key: 'batch',
      width: 210,
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{r.dish_name}</div>
          <div className="ec-meta-text tabular-nums">
            {r.portion_factor.toFixed(2)}x · {r.planned_portions} suất
          </div>
        </div>
      ),
    },
    {
      title: 'Nguyên liệu',
      key: 'ingredient',
      width: 170,
      render: (_, r) => {
        const req = requirementByKey.get(r.requirement_key)
        return (
          <div>
            <div style={{ fontWeight: 600 }}>{r.ingredient_name}</div>
            {req && (
              <div className="ec-meta-text tabular-nums">
                Còn cần: {formatQty(req.remaining_qty)} {r.unit}
                {req.already_issued_qty > FEFO_EPS && (
                  <> (đã xuất {formatQty(req.already_issued_qty)})</>
                )}
              </div>
            )}
          </div>
        )
      },
    },
    {
      title: 'Lô FEFO & HSD',
      key: 'lot',
      width: 190,
      render: (_, r) => {
        const lot = lotsById.get(r.lot_id)
        return (
          <div>
            <div className="tabular-nums" style={{ fontWeight: 600 }} title={r.lot_code}>
              {formatShortCode(r.lot_code)}
            </div>
            <div className="ec-meta-text tabular-nums">
              HSD {formatDateVn(r.expiry_date)} · Tồn {formatQty(lot?.quantity_on_hand ?? r.lot_quantity_on_hand)} {r.unit}
            </div>
          </div>
        )
      },
    },
    {
      title: 'SL xuất',
      key: 'qty',
      width: 185,
      align: 'right',
      render: (_, r) => {
        const isSelected = selectedKeys.has(r.key)
        const currentQty = qtyByKey[r.key] ?? r.qty
        const isLotOverflow = isSelected && validation.overflowLotIds.has(r.lot_id)
        const lotSum = validation.lotRequestedSum.get(r.lot_id) ?? 0
        const lotOnHand = lotsById.get(r.lot_id)?.quantity_on_hand ?? r.lot_quantity_on_hand
        const req = requirementByKey.get(r.requirement_key)
        const reqEditedSum = validation.requirementEditedSum.get(r.requirement_key) ?? 0
        const diffFromRemaining = req ? roundFefoQty(reqEditedSum - req.remaining_qty) : 0

        return (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 3 }}>
            <InputNumber
              size="small"
              min={0}
              step={0.001}
              precision={3}
              disabled={isPending || !isSelected}
              status={isLotOverflow ? 'error' : undefined}
              value={currentQty}
              onChange={(v) =>
                setQtyByKey((prev) => ({
                  ...prev,
                  [r.key]: typeof v === 'number' && Number.isFinite(v) ? v : 0,
                }))
              }
              suffix={r.unit}
              style={{ width: 150 }}
              className="tabular-nums"
            />
            {isLotOverflow && (
              <span style={{ color: 'var(--ec-danger)', fontSize: 11 }}>
                Vượt tồn lô: tổng {formatQty(lotSum)} / {formatQty(lotOnHand)} {r.unit}
              </span>
            )}
            {!isLotOverflow && isSelected && req && Math.abs(diffFromRemaining) > FEFO_EPS && (
              <span style={{ color: '#9A5B00', fontSize: 11 }}>
                {diffFromRemaining < 0
                  ? `Đang xuất thiếu ${formatQty(Math.abs(diffFromRemaining))} ${r.unit}`
                  : `Đang xuất dư ${formatQty(diffFromRemaining)} ${r.unit}`}
              </span>
            )}
          </div>
        )
      },
    },
    {
      title: 'Trạng thái',
      key: 'status',
      width: 115,
      align: 'center',
      render: (_, r) => {
        const req = requirementByKey.get(r.requirement_key)
        const status = req?.status ?? 'READY'
        const meta = REQ_STATUS_META[status]
        return <StatusChip label={meta.label} tone={meta.tone} />
      },
    },
  ]

  const missingMetaOverflowLots = useMemo(() => {
    const items: Array<{ lotCode: string; unit: string; requested: number; onHand: number }> = []
    for (const lotId of validation.overflowLotIds) {
      const lot = lotsById.get(lotId)
      if (!lot) continue
      items.push({
        lotCode: lot.lot_code,
        unit: lot.unit,
        requested: validation.lotRequestedSum.get(lotId) ?? 0,
        onHand: lot.quantity_on_hand,
      })
    }
    return items
  }, [validation.overflowLotIds, validation.lotRequestedSum, lotsById])

  return (
    <Modal
      title={`Xuất kho FEFO theo ngày · ${formatDateVn(deliveryDate)}`}
      open={open}
      onCancel={isPending ? undefined : onClose}
      closable={!isPending}
      maskClosable={!isPending}
      width={1020}
      footer={
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span className="ec-meta-text tabular-nums">
            Đã chọn {activeItemsToSubmit.length} / {plan.allocations.length} dòng (gửi tuần tự{' '}
            <code>POST /admin/inventory/issue-fefo</code>)
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <Button disabled={isPending} onClick={onClose}>
              Hủy
            </Button>
            <Tooltip title={disableReason}>
              <span>
                <Button
                  type="primary"
                  disabled={Boolean(disableReason)}
                  loading={isPending}
                  onClick={() => void handleConfirm()}
                >
                  Xác nhận xuất FEFO ({activeItemsToSubmit.length} dòng)
                </Button>
              </span>
            </Tooltip>
          </div>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <StatusChip label={`Ngày giao: ${formatDateVn(deliveryDate)}`} tone="brand" />
          <StatusChip label={`Chặn lô HSD < ${formatDateVn(requiredMinExpiry)}`} tone="neutral" />
          <StatusChip
            label={`${plan.batchCountWithReq} mẻ có định mức`}
            tone={plan.batchCountWithReq > 0 ? 'info' : 'warning'}
          />
          {plan.batchCountWithoutReq > 0 && (
            <StatusChip
              label={`${plan.batchCountWithoutReq} mẻ chưa có định mức`}
              tone="warning"
            />
          )}
        </div>

        {plan.batchCountWithReq === 0 && (
          <Alert
            type="warning"
            showIcon
            message="Chưa có định mức nguyên liệu cho ngày giao này"
            description={`Ngày ${formatDateVn(deliveryDate)} hiện chưa có mẻ sản xuất kèm material_requirements để phân bổ FEFO.`}
          />
        )}

        {plan.hasInventoryShortage && (
          <Alert
            type="error"
            showIcon
            message={`Thiếu tồn kho hợp lệ cho ${plan.shortageRequirements.length} dòng định mức — khóa xuất FEFO theo ngày`}
            description={
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                {plan.shortageRequirements.map((r) => (
                  <li key={r.key} className="tabular-nums">
                    <strong>{r.dish_name}</strong> ({r.portion_factor.toFixed(2)}x) —{' '}
                    <strong>{r.ingredient_name}</strong>: cần {formatQty(r.remaining_qty)} {r.unit},
                    tồn hợp lệ chỉ có {formatQty(r.allocated_qty)} {r.unit} (thiếu{' '}
                    <strong>
                      {formatQty(r.shortage_qty)} {r.unit}
                    </strong>
                    )
                  </li>
                ))}
              </ul>
            }
          />
        )}

        {missingMetaOverflowLots.length > 0 && (
          <Alert
            type="error"
            showIcon
            message="Tổng số lượng xuất đang vượt tồn kho của lô"
            description={
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                {missingMetaOverflowLots.map((l) => (
                  <li key={l.lotCode} className="tabular-nums">
                    Lô <strong>{formatShortCode(l.lotCode)}</strong>: tổng xuất{' '}
                    {formatQty(l.requested)} / tồn {formatQty(l.onHand)} {l.unit}
                  </li>
                ))}
              </ul>
            }
          />
        )}

        {allAlreadyIssued && (
          <Alert
            type="success"
            showIcon
            message={`Toàn bộ định mức nguyên liệu cho ngày ${formatDateVn(deliveryDate)} đã được xuất đủ.`}
          />
        )}

        {lastResult && lastResult.failed.length > 0 && (
          <Alert
            type="error"
            showIcon
            message={`Đã xuất thành công ${lastResult.succeeded} dòng, còn ${lastResult.failed.length} dòng lỗi`}
            description={
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                {lastResult.failed.map((f) => (
                  <li key={f.key}>
                    <strong>{f.label}:</strong> {f.error}
                  </li>
                ))}
              </ul>
            }
          />
        )}

        {progress && (
          <div style={{ padding: '8px 12px', borderRadius: 10, background: 'var(--ec-surface-subtle, #f6f8f7)' }}>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }} className="tabular-nums">
              Đang gửi tuần tự {progress.done} / {progress.total} yêu cầu xuất FEFO...
            </div>
            <Progress
              percent={progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0}
              size="small"
              status="active"
            />
          </div>
        )}

        <Table<DailyFefoAllocationItem>
          rowKey="key"
          columns={columns}
          dataSource={plan.allocations}
          pagination={false}
          size="small"
          scroll={{ x: 880, y: 400 }}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  allAlreadyIssued
                    ? 'Không còn dòng nào cần xuất thêm'
                    : plan.hasInventoryShortage
                      ? 'Không có lô hợp lệ nào để phân bổ cho định mức còn thiếu'
                      : 'Chưa có dòng phân bổ FEFO cho ngày giao này'
                }
              />
            ),
          }}
        />
      </div>
    </Modal>
  )
}
