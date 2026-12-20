import { useEffect, useMemo, useState } from 'react'
import {
  App as AntdApp,
  Button,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Skeleton,
  Space,
  Table,
  Tabs,
  Tooltip,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useAdminContext } from '../../../shared/admin/AdminContext'
import { isMockEnabled } from '../../../shared/api/client'
import { QueryStateBoundary, StatusChip } from '../../../shared/ui'
import { formatDateTimeVn, formatDateVn, formatQty, formatShortCode, formatVnd } from '../../../shared/utils/format'
import { useProductionPacking } from '../../admin-production-packing/hooks'
import { toIsoDate } from '../../meal-catalog/schedule'
import { buildDailyFefoPlan } from '../fefoPlan'
import {
  useApprovePo,
  useCloseShortPo,
  useCreateManualPo,
  useCreateSupplier,
  useDiscardLot,
  useIssueFefo,
  useProcurementInventory,
  useReceivePo,
  useResolvePoShortage,
  useSendPo,
  useToggleSupplierActive,
  useUpdatePoPrices,
} from '../hooks'
import type {
  CreateManualPoPayload,
  CreateSupplierPayload,
  InventoryLot,
  PurchaseOrderDetail,
  PurchaseOrderStatus,
  PurchaseOrderType,
  StockMovement,
  Supplier,
} from '../types'
import { DailyFefoIssueModal } from './DailyFefoIssueModal'
import './admin-procurement.css'

export interface AdminProcurementInventoryViewProps {
  deliveryDate: string
  searchKeyword?: string
}

const PO_STATUS_FILTERS: { key: 'ALL' | PurchaseOrderStatus; label: string }[] = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'DRAFT', label: 'Nháp' },
  { key: 'APPROVED', label: 'Đã duyệt' },
  { key: 'SENT', label: 'Đã gửi NCC' },
  { key: 'PARTIALLY_RECEIVED', label: 'Nhận một phần' },
  { key: 'RECEIVED', label: 'Đã nhập đủ' },
  { key: 'CLOSED_SHORT', label: 'Đóng – nhận thiếu' },
  { key: 'CANCELLED', label: 'Đã hủy' },
]

const PO_TYPE_LABEL: Record<PurchaseOrderType, string> = {
  FRESH: 'Tươi sống',
  DRY_PACKAGING: 'Đồ khô',
}

const MOVEMENT_REASON_LABEL: Record<StockMovement['reason'], string> = {
  RECEIPT: 'Nhập kho',
  ISSUE_TO_KITCHEN: 'Xuất bếp',
  DISCARD_EXPIRED: 'Hủy hết hạn',
  DISCARD_DAMAGED: 'Hủy hư hỏng',
}

export function AdminProcurementInventoryView({
  deliveryDate,
  searchKeyword = '',
}: AdminProcurementInventoryViewProps) {
  const { message } = AntdApp.useApp()
  const { hasRole, clearSearch } = useAdminContext()
  const isAdmin = hasRole('ADMIN')
  const isWarehouse = hasRole('WAREHOUSE')

  const query = useProcurementInventory()
  const productionQuery = useProductionPacking(deliveryDate)
  const approvePoMutation = useApprovePo()
  const updatePoPricesMutation = useUpdatePoPrices()
  const sendPoMutation = useSendPo()
  const receivePoMutation = useReceivePo()
  const resolveShortageMutation = useResolvePoShortage()
  const closeShortPoMutation = useCloseShortPo()
  const createManualPoMutation = useCreateManualPo()
  const issueFefoMutation = useIssueFefo()
  const discardLotMutation = useDiscardLot()
  const upsertSupplierMutation = useCreateSupplier()
  const toggleSupplierMutation = useToggleSupplierActive()

  const todayIso = toIsoDate(new Date())
  const requiredMinExpiry = deliveryDate > todayIso ? deliveryDate : todayIso

  const data = query.data
  const pos = data?.purchase_orders ?? []
  const pausedSupplierIds = useMemo(
    () => new Set(data?.paused_supplier_ids ?? []),
    [data?.paused_supplier_ids],
  )
  const lots = useMemo(
    () =>
      [...(data?.inventory_lots ?? [])].sort((a, b) =>
        a.expiry_date.localeCompare(b.expiry_date),
      ),
    [data?.inventory_lots],
  )
  const movements = data?.stock_movements ?? []
  const suppliers = data?.suppliers ?? []

  const [statusFilter, setStatusFilter] = useState<'ALL' | PurchaseOrderStatus>('ALL')
  const [lotStockFilter, setLotStockFilter] = useState<'IN_STOCK' | 'DEPLETED' | 'ALL'>('IN_STOCK')
  const [filterByDeliveryDate, setFilterByDeliveryDate] = useState(false)
  const [dailyFefoModalOpen, setDailyFefoModalOpen] = useState(false)
  const [selectedPoId, setSelectedPoId] = useState<string>('')
  const [receiveQtyMap, setReceiveQtyMap] = useState<Record<string, number>>({})
  const [lotCodeMap, setLotCodeMap] = useState<Record<string, string>>({})
  const [expiryMap, setExpiryMap] = useState<Record<string, string>>({})
  const [priceMap, setPriceMap] = useState<Record<string, number | null>>({})

  const [createPoModalOpen, setCreatePoModalOpen] = useState(false)
  const [manualPoForm] = Form.useForm<CreateManualPoPayload>()
  const [pdfPreviewPo, setPdfPreviewPo] = useState<PurchaseOrderDetail | null>(null)

  const batchOptions = useMemo(() => {
    const batches = productionQuery.data?.batches ?? []
    return batches.map((b) => ({
      value: b.id,
      label: `Mẻ ${b.dish_name} (${b.portion_factor.toFixed(2)}x · ${b.planned_portions} suất)`,
    }))
  }, [productionQuery.data?.batches])

  const [issueLot, setIssueLot] = useState<InventoryLot | null>(null)
  const [issueBatchId, setIssueBatchId] = useState<string>('')
  const [issueQty, setIssueQty] = useState<number>(1)
  const selectedIssueBatch = productionQuery.data?.batches.find((batch) => batch.id === issueBatchId)
  const issueMaterialRequirement = selectedIssueBatch?.material_requirements?.find(
    (requirement) => requirement.ingredient_id === issueLot?.ingredient_id,
  )
  const lotIngredientById = useMemo(
    () => new Map(lots.map((lot) => [lot.id, lot.ingredient_id])),
    [lots],
  )
  const alreadyIssuedQty = issueLot
    ? movements.reduce((total, movement) => {
        if (
          movement.reason !== 'ISSUE_TO_KITCHEN' ||
          movement.production_batch_id !== issueBatchId ||
          lotIngredientById.get(movement.inventory_lot_id) !== issueLot.ingredient_id
        ) {
          return total
        }
        return total + movement.qty
      }, 0)
    : 0
  const remainingRequiredQty = issueMaterialRequirement
    ? Math.max(0, Number((issueMaterialRequirement.required_qty - alreadyIssuedQty).toFixed(3)))
    : null
  const suggestedIssueQty = issueLot
    ? Math.min(issueLot.quantity_on_hand, remainingRequiredQty ?? 0.001)
    : 0

  useEffect(() => {
    if (batchOptions.length > 0 && !batchOptions.some((o) => o.value === issueBatchId)) {
      setIssueBatchId(batchOptions[0].value)
    } else if (batchOptions.length === 0) {
      setIssueBatchId('')
    }
  }, [batchOptions, issueBatchId])

  useEffect(() => {
    if (issueLot) setIssueQty(suggestedIssueQty)
  }, [issueLot, issueBatchId, suggestedIssueQty])

  const [discardLot, setDiscardLot] = useState<InventoryLot | null>(null)
  const [discardReason, setDiscardReason] = useState<'DISCARD_EXPIRED' | 'DISCARD_DAMAGED'>(
    'DISCARD_EXPIRED',
  )
  const [discardQty, setDiscardQty] = useState<number>(0.5)

  const [supplierModalOpen, setSupplierModalOpen] = useState(false)
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null)
  const [supplierForm] = Form.useForm<CreateSupplierPayload>()

  const q = searchKeyword.trim().toLowerCase()

  const filteredPos = useMemo(() => {
    return pos.filter((p) => {
      const matchStatus = statusFilter === 'ALL' || p.status === statusFilter
      const matchSearch =
        !q ||
        p.po_code.toLowerCase().includes(q) ||
        p.supplier_name.toLowerCase().includes(q) ||
        p.items.some((i) => i.ingredient_name.toLowerCase().includes(q))
      return matchStatus && matchSearch
    })
  }, [pos, statusFilter, q])

  const dailyFefoPlan = useMemo(
    () =>
      buildDailyFefoPlan({
        batches: productionQuery.data?.batches ?? [],
        lots,
        movements,
        requiredMinExpiry,
      }),
    [productionQuery.data?.batches, lots, movements, requiredMinExpiry],
  )

  const inStockLotsCount = useMemo(
    () => lots.filter((l) => l.quantity_on_hand > 0).length,
    [lots],
  )
  const depletedLotsCount = lots.length - inStockLotsCount
  const dayMatchedLotsCount = useMemo(
    () =>
      lots.filter((l) => dailyFefoPlan.requiredIngredientIds.has(l.ingredient_id)).length,
    [lots, dailyFefoPlan.requiredIngredientIds],
  )

  const filteredLots = useMemo(
    () =>
      lots.filter((l) => {
        const matchStock =
          lotStockFilter === 'ALL'
            ? true
            : lotStockFilter === 'IN_STOCK'
              ? l.quantity_on_hand > 0
              : l.quantity_on_hand <= 0
        const matchDay =
          !filterByDeliveryDate ||
          dailyFefoPlan.requiredIngredientIds.has(l.ingredient_id)
        const matchSearch =
          !q ||
          l.lot_code.toLowerCase().includes(q) ||
          l.ingredient_name.toLowerCase().includes(q)
        return matchStock && matchDay && matchSearch
      }),
    [lots, lotStockFilter, filterByDeliveryDate, dailyFefoPlan.requiredIngredientIds, q],
  )

  const filteredSuppliers = useMemo(
    () =>
      suppliers.filter(
        (s) =>
          !q ||
          s.name.toLowerCase().includes(q) ||
          (s.email?.toLowerCase().includes(q) ?? false) ||
          (s.phone?.includes(q) ?? false),
      ),
    [suppliers, q],
  )

  useEffect(() => {
    if (filteredPos.length > 0 && !filteredPos.some((p) => p.id === selectedPoId)) {
      setSelectedPoId(filteredPos[0].id)
    }
  }, [selectedPoId, filteredPos])

  const activePo: PurchaseOrderDetail | null = useMemo(
    () => filteredPos.find((p) => p.id === selectedPoId) ?? filteredPos[0] ?? null,
    [filteredPos, selectedPoId],
  )

  const activePoItemsSignature = useMemo(
    () =>
      activePo
        ? activePo.items.map((i) => `${i.id}:${i.received_qty_total}:${i.unit_price ?? ''}`).join('|')
        : '',
    [activePo],
  )

  useEffect(() => {
    if (!activePo) return
    const nextQty: Record<string, number> = {}
    const nextLot: Record<string, string> = {}
    const nextExp: Record<string, string> = {}
    const nextPrices: Record<string, number | null> = {}
    for (const item of activePo.items) {
      nextQty[item.id] = Math.max(0, Number((item.ordered_qty - item.received_qty_total).toFixed(3)))
      nextLot[item.id] = item.default_lot_code
      nextExp[item.id] = item.default_expiry_date
      nextPrices[item.id] = item.unit_price ?? null
    }
    setReceiveQtyMap(nextQty)
    setLotCodeMap(nextLot)
    setExpiryMap(nextExp)
    setPriceMap(nextPrices)
  }, [activePo?.id, activePo?.status, activePoItemsSignature])

  const poShortages = useMemo(() => {
    if (!activePo) return []
    return activePo.items
      .filter((i) => i.ordered_qty > i.received_qty_total)
      .map((i) => ({
        ...i,
        shortage_qty: Number((i.ordered_qty - i.received_qty_total).toFixed(3)),
        approx_portions: Math.max(1, Math.round((i.ordered_qty - i.received_qty_total) * 4)),
      }))
  }, [activePo])

  const handleSavePoPrices = async (po: PurchaseOrderDetail) => {
    const itemsToUpdate: Array<{ purchase_order_item_id: string; unit_price: number }> = []
    for (const item of po.items) {
      const val = priceMap[item.id]
      if (val != null && Number.isFinite(val)) {
        const rounded = Math.round(val)
        if (rounded < 1 || rounded > 999999999999) {
          message.error(`Đơn giá của "${item.ingredient_name}" phải là số nguyên dương hợp lệ.`)
          return
        }
        itemsToUpdate.push({ purchase_order_item_id: item.id, unit_price: rounded })
      }
    }
    if (itemsToUpdate.length === 0) {
      message.warning('Vui lòng nhập đơn giá (> 0 VND) cho ít nhất một dòng nguyên liệu.')
      return
    }
    try {
      await updatePoPricesMutation.mutateAsync({
        purchase_order_id: po.id,
        items: itemsToUpdate,
      })
      message.success(`Đã lưu đơn giá cho đơn mua hàng ${formatShortCode(po.po_code)}.`)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể cập nhật đơn giá PO')
    }
  }

  const handleApprovePo = async (po: PurchaseOrderDetail) => {
    try {
      await approvePoMutation.mutateAsync(po.id)
      message.success(`Quản trị viên đã phê duyệt đơn mua hàng ${formatShortCode(po.po_code)}.`)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể phê duyệt PO')
    }
  }

  const handleSendPo = async (po: PurchaseOrderDetail) => {
    try {
      await sendPoMutation.mutateAsync(po.id)
      message.success(
        `Kho đã xuất PDF và gửi ${formatShortCode(po.po_code)} tới ${po.supplier_email ?? 'NCC'}.`,
      )
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể gửi PO tới nhà cung cấp')
    }
  }

  const handleResolveShortage = async (
    po: PurchaseOrderDetail,
    strategy: 'EMERGENCY_PO' | 'SHORTAGE_P6',
  ) => {
    try {
      await resolveShortageMutation.mutateAsync({ po_id: po.id, strategy })
      if (strategy === 'EMERGENCY_PO') {
        message.success(
          `Đã tạo đơn mua bù khẩn ${formatShortCode(po.po_code)}-BU. Khi đơn bù nhập đủ kho, ${formatShortCode(po.po_code)} sẽ tự động chuyển "Đóng – nhận thiếu".`,
        )
      } else {
        message.info(
          `Đã báo bếp ghi nhận thiếu hàng, mở hoàn tiền và đóng ${formatShortCode(po.po_code)} (Đóng – nhận thiếu).`,
        )
      }
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể xử lý thiếu hàng')
    }
  }

  const handleCloseShortPo = async (po: PurchaseOrderDetail) => {
    try {
      await closeShortPoMutation.mutateAsync(po.id)
      message.success(
        `Đã chuyển đơn ${formatShortCode(po.po_code)} sang trạng thái "Đóng – nhận thiếu".`,
      )
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể đóng PO nhận thiếu')
    }
  }

  const handleCreateManualPo = async (values: CreateManualPoPayload) => {
    try {
      const created = await createManualPoMutation.mutateAsync(values)
      message.success(`Đã tạo đơn mua hàng thủ công ${formatShortCode(created.po_code)}.`)
      setCreatePoModalOpen(false)
      manualPoForm.resetFields()
      setStatusFilter('ALL')
      setSelectedPoId(created.id)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể tạo PO thủ công')
    }
  }

  const handleReceive = async (isPartial: boolean) => {
    if (!activePo) return
    try {
      await receivePoMutation.mutateAsync({
        purchase_order_id: activePo.id,
        is_partial: isPartial,
        items: activePo.items.map((item) => ({
          purchase_order_item_id: item.id,
          lot_code: lotCodeMap[item.id] ?? item.default_lot_code,
          received_qty: receiveQtyMap[item.id] ?? 0,
          expiry_date: expiryMap[item.id] ?? item.default_expiry_date,
        })),
      })
      message.success(
        isPartial
          ? `Đã ghi nhận nhập một phần cho ${formatShortCode(activePo.po_code)}.`
          : `Đã hoàn tất nhập kho theo lô cho ${formatShortCode(activePo.po_code)}.`,
      )
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Lỗi nhập kho')
    }
  }

  const handleIssueFefo = async () => {
    if (!issueLot) return
    try {
      await issueFefoMutation.mutateAsync({
        inventory_lot_id: issueLot.id,
        production_batch_id: issueBatchId,
        qty: issueQty,
        delivery_date: deliveryDate,
      })
      message.success(
        `Đã xuất ${issueQty} ${issueLot.unit} từ lô ${formatShortCode(issueLot.lot_code)} cho bếp.`,
      )
      setIssueLot(null)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể xuất kho')
    }
  }

  const handleDiscard = async () => {
    if (!discardLot) return
    try {
      await discardLotMutation.mutateAsync({
        inventory_lot_id: discardLot.id,
        reason: discardReason,
        qty: discardQty,
      })
      message.success(
        `Đã ghi nhận hủy ${discardQty} ${discardLot.unit} (${MOVEMENT_REASON_LABEL[discardReason]}).`,
      )
      setDiscardLot(null)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể ghi nhận hủy hàng')
    }
  }

  useEffect(() => {
    if (!createPoModalOpen) return
    manualPoForm.resetFields()
    manualPoForm.setFieldsValue({
      supplier_id:
        suppliers.find((s) => !pausedSupplierIds.has(s.id))?.id ?? suppliers[0]?.id,
      po_type: 'DRY_PACKAGING',
      expected_date: todayIso,
      unit: 'kg',
      ordered_qty: 10,
      unit_price: 50000,
    })
  }, [createPoModalOpen, manualPoForm, suppliers, pausedSupplierIds, todayIso])

  useEffect(() => {
    if (!supplierModalOpen) return
    if (editingSupplier) {
      supplierForm.setFieldsValue({
        name: editingSupplier.name,
        email: editingSupplier.email ?? '',
        phone: editingSupplier.phone ?? '',
        address: editingSupplier.address ?? '',
      })
    } else {
      supplierForm.resetFields()
    }
  }, [supplierModalOpen, editingSupplier, supplierForm])

  const openSupplierModal = (sup: Supplier | null) => {
    setEditingSupplier(sup)
    setSupplierModalOpen(true)
  }

  const handleSaveSupplier = async (values: CreateSupplierPayload) => {
    try {
      await upsertSupplierMutation.mutateAsync({
        ...values,
        id: editingSupplier?.id,
      })
      message.success(
        editingSupplier ? 'Đã cập nhật thông tin nhà cung cấp.' : 'Đã thêm nhà cung cấp mới.',
      )
      supplierForm.resetFields()
      setSupplierModalOpen(false)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể lưu nhà cung cấp')
    }
  }

  const handleToggleSupplier = async (sup: Supplier) => {
    try {
      const res = await toggleSupplierMutation.mutateAsync(sup.id)
      message.success(
        res.is_paused
          ? `Đã tạm ngưng nhà cung cấp ${res.supplier.name}.`
          : `Đã kích hoạt nhà cung cấp ${res.supplier.name}.`,
      )
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái NCC')
    }
  }

  const lotColumns: ColumnsType<InventoryLot> = [
    {
      title: 'Nguyên liệu & Mã lô (FEFO)',
      key: 'lot',
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 700 }}>{r.ingredient_name}</div>
          <div className="ec-meta-text tabular-nums" title={r.lot_code}>
            {formatShortCode(r.lot_code)}
          </div>
        </div>
      ),
    },
    {
      title: 'Hạn sử dụng',
      dataIndex: 'expiry_date',
      key: 'expiry_date',
      align: 'center',
      width: 185,
      render: (val: string) => {
        const isExpiredToday = val < todayIso
        const isShortForDelivery = val < requiredMinExpiry
        return (
          <StatusChip
            label={
              isExpiredToday
                ? `Hết hạn · ${formatDateVn(val)}`
                : isShortForDelivery
                  ? `Ngắn hạn cho ${formatDateVn(deliveryDate)} · ${formatDateVn(val)}`
                  : formatDateVn(val)
            }
            tone={isExpiredToday ? 'danger' : isShortForDelivery ? 'warning' : 'brand'}
          />
        )
      },
    },
    {
      title: 'Tồn thực tế',
      dataIndex: 'quantity_on_hand',
      key: 'quantity_on_hand',
      align: 'right',
      width: 120,
      render: (val: number, r) => (
        <strong className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
          {formatQty(val)} {r.unit}
        </strong>
      ),
    },
    {
      title: 'Đang giữ chỗ',
      dataIndex: 'reserved_qty',
      key: 'reserved_qty',
      align: 'right',
      width: 120,
      render: (val: number, r) => {
        const isBlocked = r.expiry_date < requiredMinExpiry
        const effectiveReserved = isBlocked ? 0 : val
        return (
          <span
            className="tabular-nums"
            style={{
              color: effectiveReserved > 0 ? 'var(--ec-secondary)' : 'var(--ec-text-secondary)',
              whiteSpace: 'nowrap',
            }}
          >
            {formatQty(effectiveReserved)} {r.unit}
          </span>
        )
      },
    },
    {
      title: 'Thao tác',
      key: 'actions',
      align: 'center',
      width: 205,
      render: (_, r) => {
        const isExpiredOrShort = r.expiry_date < requiredMinExpiry
        const canIssue = isWarehouse && r.quantity_on_hand > 0 && !isExpiredOrShort
        const issueTooltip = !isWarehouse
          ? 'Chỉ nhân viên Kho mới được phép xuất kho FEFO'
          : isExpiredOrShort
            ? `Lô có HSD (${formatDateVn(r.expiry_date)}) sớm hơn ngày giao ${formatDateVn(deliveryDate)} — khóa xuất bếp`
            : undefined
        return (
          <div style={{ display: 'inline-flex', gap: 6, justifyContent: 'center' }}>
            <Tooltip title={issueTooltip}>
              <span>
                <Button
                  size="small"
                  type="default"
                  disabled={!canIssue}
                  onClick={() => {
                    setIssueLot(r)
                  }}
                >
                  Xuất FEFO
                </Button>
              </span>
            </Tooltip>
            <Tooltip
              title={!isWarehouse ? 'Chỉ nhân viên Kho mới được phép hủy lô tồn kho' : undefined}
            >
              <span>
                <Button
                  size="small"
                  type="default"
                  danger
                  disabled={!isWarehouse || r.quantity_on_hand <= 0}
                  onClick={() => {
                    setDiscardLot(r)
                    setDiscardReason(r.expiry_date < todayIso ? 'DISCARD_EXPIRED' : 'DISCARD_DAMAGED')
                    setDiscardQty(
                      r.expiry_date < todayIso ? r.quantity_on_hand : Math.min(r.quantity_on_hand, 0.5),
                    )
                  }}
                >
                  Hủy lô
                </Button>
              </span>
            </Tooltip>
          </div>
        )
      },
    },
  ]

  const movementColumns: ColumnsType<StockMovement> = [
    {
      title: 'Thời điểm',
      dataIndex: 'moved_at',
      key: 'moved_at',
      align: 'center',
      width: 165,
      render: (val: string) => (
        <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
          {formatDateTimeVn(val)}
        </span>
      ),
    },
    {
      title: 'Lô & Nguyên liệu',
      key: 'lot',
      render: (_, r) => (
        <span>
          <strong>{r.ingredient_name}</strong>{' '}
          <span className="ec-meta-text tabular-nums" title={r.lot_code}>
            ({formatShortCode(r.lot_code)})
          </span>
        </span>
      ),
    },
    {
      title: 'Loại biến động',
      dataIndex: 'reason',
      key: 'reason',
      align: 'center',
      width: 140,
      render: (reason: StockMovement['reason']) => (
        <StatusChip
          label={MOVEMENT_REASON_LABEL[reason]}
          tone={
            reason === 'RECEIPT'
              ? 'success'
              : reason === 'ISSUE_TO_KITCHEN'
                ? 'info'
                : 'danger'
          }
        />
      ),
    },
    {
      title: 'Số lượng',
      dataIndex: 'qty',
      key: 'qty',
      align: 'right',
      width: 110,
      render: (val: number, r) => (
        <strong className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
          {r.reason === 'RECEIPT' ? '+' : '−'}
          {formatQty(val)} {r.unit}
        </strong>
      ),
    },
  ]

  const supplierColumns: ColumnsType<Supplier> = [
    {
      title: 'Nhà cung cấp',
      dataIndex: 'name',
      key: 'name',
      render: (v: string, r) => (
        <div>
          <div style={{ fontWeight: 700 }}>{v}</div>
          <div className="ec-meta-text">{r.address ?? '—'}</div>
        </div>
      ),
    },
    {
      title: 'Email nhận PO (PDF)',
      dataIndex: 'email',
      key: 'email',
      align: 'center',
      render: (v: string | null) => <span>{v ?? '—'}</span>,
    },
    {
      title: 'Điện thoại',
      dataIndex: 'phone',
      key: 'phone',
      align: 'center',
      width: 140,
      render: (v: string | null) => (
        <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
          {v ?? '—'}
        </span>
      ),
    },
    {
      title: 'Trạng thái',
      key: 'is_active',
      align: 'center',
      width: 130,
      render: (_, r) => {
        const active = !pausedSupplierIds.has(r.id)
        return (
          <StatusChip
            label={active ? 'Hoạt động' : 'Tạm ngưng'}
            tone={active ? 'success' : 'neutral'}
          />
        )
      },
    },
    {
      title: 'Thao tác',
      key: 'actions',
      align: 'center',
      width: 190,
      render: (_, r) => {
        const active = !pausedSupplierIds.has(r.id)
        const isRowToggling =
          toggleSupplierMutation.isPending && toggleSupplierMutation.variables === r.id
        return (
          <div style={{ display: 'inline-flex', gap: 6, justifyContent: 'center' }}>
            <Tooltip title={!isAdmin ? 'Chỉ Quản trị viên mới được sửa nhà cung cấp' : undefined}>
              <span>
                <Button size="small" disabled={!isAdmin} onClick={() => openSupplierModal(r)}>
                  Sửa
                </Button>
              </span>
            </Tooltip>
            <Tooltip
              title={!isAdmin ? 'Chỉ Quản trị viên mới được thay đổi trạng thái NCC' : undefined}
            >
              <span>
                <Button
                  size="small"
                  danger={active}
                  disabled={!isAdmin}
                  loading={isRowToggling}
                  onClick={() => void handleToggleSupplier(r)}
                >
                  {active ? 'Tạm ngưng' : 'Kích hoạt'}
                </Button>
              </span>
            </Tooltip>
          </div>
        )
      },
    },
  ]

  const isPoSentOrReceived = Boolean(
    activePo &&
      (activePo.status === 'SENT' ||
        activePo.status === 'PARTIALLY_RECEIVED' ||
        activePo.status === 'RECEIVED' ||
        activePo.status === 'CLOSED_SHORT'),
  )
  const isPartialLoading =
    receivePoMutation.isPending && receivePoMutation.variables?.is_partial === true
  const isFullReceiveLoading =
    receivePoMutation.isPending && receivePoMutation.variables?.is_partial === false
  const isEmergencyPoLoading =
    resolveShortageMutation.isPending &&
    resolveShortageMutation.variables?.strategy === 'EMERGENCY_PO'
  const isShortageP6Loading =
    resolveShortageMutation.isPending &&
    resolveShortageMutation.variables?.strategy === 'SHORTAGE_P6'

  return (
    <QueryStateBoundary
      isLoading={query.isLoading}
      isError={query.isError}
      error={query.error}
      onRetry={() => void query.refetch()}
      isEmpty={!data}
      emptyTitle="Chưa có dữ liệu mua hàng & kho"
      loadingSkeleton={
        <div className="ec-card" style={{ padding: 20 }}>
          <Skeleton active paragraph={{ rows: 6 }} />
        </div>
      }
    >
      <Tabs
        items={[
          {
            key: 'po',
            label: `Đơn mua hàng (PO) & Kiểm nhận X−2 (${pos.length})`,
            children: (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <div className="ec-filter-row">
                    {PO_STATUS_FILTERS.map((f) => (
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

                  <Tooltip
                    title={!isAdmin ? 'Chỉ Quản trị viên mới được phép tạo PO thủ công' : undefined}
                  >
                    <span>
                      <Button
                        type="primary"
                        disabled={!isAdmin}
                        onClick={() => setCreatePoModalOpen(true)}
                      >
                        + Tạo PO thủ công
                      </Button>
                    </span>
                  </Tooltip>
                </div>

                <div className="ec-split-pane">
                  {/* Left: PO List */}
                  <div className="ec-queue-list">
                    {filteredPos.length === 0 ? (
                      <div className="ec-card" style={{ padding: 24, textAlign: 'center' }}>
                        <Empty
                          image={Empty.PRESENTED_IMAGE_SIMPLE}
                          description="Không có đơn mua hàng khớp bộ lọc"
                        >
                          {(statusFilter !== 'ALL' || Boolean(q)) && (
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
                      </div>
                    ) : (
                      filteredPos.map((po) => {
                        const totalVnd = po.items.reduce(
                          (s, i) => s + i.ordered_qty * (i.unit_price ?? 0),
                          0,
                        )
                        return (
                          <article
                            key={po.id}
                            className={`ec-queue-item${activePo?.id === po.id ? ' is-selected' : ''}`}
                            onClick={() => setSelectedPoId(po.id)}
                          >
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 8,
                              }}
                            >
                              <strong className="tabular-nums" title={po.po_code}>
                                {formatShortCode(po.po_code)}
                              </strong>
                              <StatusChip status={po.status} />
                            </div>
                            <div style={{ fontSize: 13, fontWeight: 600 }}>{po.supplier_name}</div>
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                fontSize: 12,
                              }}
                            >
                              <span className="ec-meta-text">
                                {po.items.length} dòng hàng · {PO_TYPE_LABEL[po.po_type]}
                              </span>
                              <strong
                                className="tabular-nums"
                                style={{ color: 'var(--ec-primary)' }}
                              >
                                {formatVnd(totalVnd)}
                              </strong>
                            </div>
                          </article>
                        )
                      })
                    )}
                  </div>

                  {/* Right: PO Detail, Approve/Send/PDF & Batch Goods Receipt */}
                  {activePo && (
                    <section
                      className="ec-card"
                      style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: 12,
                          flexWrap: 'wrap',
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <h2 className="ec-section-title tabular-nums" title={activePo.po_code}>
                              {formatShortCode(activePo.po_code)}
                            </h2>
                            <StatusChip status={activePo.status} />
                            <StatusChip label={PO_TYPE_LABEL[activePo.po_type]} tone="neutral" />
                          </div>
                          <div className="ec-meta-text" style={{ marginTop: 4 }}>
                            NCC: <strong>{activePo.supplier_name}</strong>
                            {activePo.supplier_email ? ` (${activePo.supplier_email})` : ''}
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          {activePo.status === 'DRAFT' && isAdmin && (
                            <Button
                              type="primary"
                              loading={updatePoPricesMutation.isPending}
                              onClick={() => void handleSavePoPrices(activePo)}
                            >
                              Lưu đơn giá (Admin)
                            </Button>
                          )}
                          {activePo.status === 'DRAFT' && (() => {
                            const hasMissingPrices =
                              activePo.pricing_status === 'MISSING_PRICE' ||
                              activePo.items.some((i) => !i.unit_price || i.unit_price <= 0)
                            return (
                              <Tooltip
                                title={
                                  !isAdmin
                                    ? 'Chỉ Quản trị viên mới được phép duyệt PO'
                                    : hasMissingPrices
                                      ? 'Vui lòng nhập và lưu đủ đơn giá (> 0 VND) cho tất cả dòng hàng trước khi duyệt PO'
                                      : undefined
                                }
                              >
                                <span>
                                  <Button
                                    type="default"
                                    disabled={!isAdmin || hasMissingPrices}
                                    loading={
                                      approvePoMutation.isPending &&
                                      approvePoMutation.variables === activePo.id
                                    }
                                    onClick={() => void handleApprovePo(activePo)}
                                  >
                                    Duyệt PO (Admin)
                                  </Button>
                                </span>
                              </Tooltip>
                            )
                          })()}

                          {activePo.status === 'APPROVED' && (
                            <Tooltip
                              title={
                                !isWarehouse
                                  ? 'Chỉ nhân viên Kho mới được xuất PDF và gửi PO tới NCC'
                                  : undefined
                              }
                            >
                              <span>
                                <Button
                                  type="default"
                                  disabled={!isWarehouse}
                                  loading={
                                    sendPoMutation.isPending &&
                                    sendPoMutation.variables === activePo.id
                                  }
                                  onClick={() => void handleSendPo(activePo)}
                                >
                                  Xuất PDF &amp; Gửi NCC
                                </Button>
                              </span>
                            </Tooltip>
                          )}

                          {isPoSentOrReceived && (
                            <Button type="default" onClick={() => setPdfPreviewPo(activePo)}>
                              Xem / Tải PDF PO
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Goods Receipt Rows */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div style={{ fontSize: 13, fontWeight: 700 }}>
                          Chi tiết dòng hàng &amp; Kiểm nhận theo lô
                        </div>
                        {activePo.items.map((item) => {
                          const remaining = Math.max(
                            0,
                            Number((item.ordered_qty - item.received_qty_total).toFixed(3)),
                          )
                          return (
                            <div
                              key={item.id}
                              style={{
                                padding: 12,
                                borderRadius: 12,
                                border: '1px solid var(--ec-border)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 10,
                              }}
                            >
                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  gap: 8,
                                  flexWrap: 'wrap',
                                }}
                              >
                                <div>
                                  <strong>{item.ingredient_name}</strong>
                                  <div className="ec-meta-text tabular-nums">
                                    Đặt: {formatQty(item.ordered_qty)} {item.unit} · Đã nhập:{' '}
                                    {formatQty(item.received_qty_total)} {item.unit}
                                    {item.unit_price && item.unit_price > 0
                                      ? ` · ${formatVnd(item.unit_price)}/${item.unit}`
                                      : ' · Chưa có đơn giá'}
                                  </div>
                                </div>
                                {activePo.status === 'CANCELLED' ? (
                                  <StatusChip label="Đã hủy" tone="neutral" />
                                ) : remaining > 0 ? (
                                  <StatusChip
                                    label={`Còn thiếu ${formatQty(remaining)} ${item.unit}`}
                                    tone="orange"
                                  />
                                ) : (
                                  <StatusChip label="Đã nhận đủ" tone="success" />
                                )}
                              </div>

                              {activePo.status === 'DRAFT' && (
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 10,
                                    flexWrap: 'wrap',
                                  }}
                                >
                                  <span className="ec-meta-text">
                                    Đơn giá ({`VND/${item.unit}`}):
                                  </span>
                                  <InputNumber
                                    size="small"
                                    min={1}
                                    max={999999999999}
                                    precision={0}
                                    disabled={!isAdmin}
                                    value={priceMap[item.id] ?? undefined}
                                    onChange={(v) =>
                                      setPriceMap((p) => ({
                                        ...p,
                                        [item.id]: typeof v === 'number' ? v : null,
                                      }))
                                    }
                                    placeholder="Nhập đơn giá..."
                                    style={{ width: 170 }}
                                  />
                                  {(!item.unit_price || item.unit_price <= 0) && (
                                    <StatusChip label="Chưa có giá" tone="orange" />
                                  )}
                                </div>
                              )}

                              {(activePo.status === 'SENT' ||
                                activePo.status === 'PARTIALLY_RECEIVED') &&
                                remaining > 0 && (
                                  <div className="ec-grid-3" style={{ gap: 10 }}>
                                    <div>
                                      <div className="ec-meta-text" style={{ marginBottom: 4 }}>
                                        Mã lô
                                      </div>
                                      <Input
                                        size="small"
                                        disabled={!isWarehouse}
                                        value={lotCodeMap[item.id] ?? item.default_lot_code}
                                        onChange={(e) =>
                                          setLotCodeMap((p) => ({
                                            ...p,
                                            [item.id]: e.target.value,
                                          }))
                                        }
                                        placeholder="VD: LOT-BO-261128-B"
                                      />
                                    </div>
                                    <div>
                                      <div className="ec-meta-text" style={{ marginBottom: 4 }}>
                                        SL nhận thêm (tối đa {remaining} {item.unit})
                                      </div>
                                      <InputNumber
                                        size="small"
                                        disabled={!isWarehouse}
                                        min={0}
                                        max={remaining}
                                        step={0.5}
                                        value={receiveQtyMap[item.id] ?? 0}
                                        onChange={(v) =>
                                          setReceiveQtyMap((p) => ({
                                            ...p,
                                            [item.id]: Number(v ?? 0),
                                          }))
                                        }
                                        style={{ width: '100%' }}
                                        suffix={item.unit}
                                      />
                                    </div>
                                    <div>
                                      <div className="ec-meta-text" style={{ marginBottom: 4 }}>
                                        Hạn sử dụng
                                      </div>
                                      <Input
                                        size="small"
                                        type="date"
                                        disabled={!isWarehouse}
                                        min={todayIso}
                                        value={expiryMap[item.id] ?? item.default_expiry_date}
                                        onChange={(e) =>
                                          setExpiryMap((p) => ({
                                            ...p,
                                            [item.id]: e.target.value,
                                          }))
                                        }
                                      />
                                    </div>
                                  </div>
                                )}
                            </div>
                          )
                        })}
                      </div>

                      {(activePo.status === 'SENT' ||
                        activePo.status === 'PARTIALLY_RECEIVED') && (
                        <div
                          style={{
                            display: 'flex',
                            gap: 10,
                            justifyContent: 'flex-end',
                            flexWrap: 'wrap',
                          }}
                        >
                          <Tooltip
                            title={
                              !isWarehouse ? 'Chỉ nhân viên Kho mới được kiểm nhận nhập kho' : undefined
                            }
                          >
                            <span>
                              <Button
                                type="default"
                                disabled={!isWarehouse}
                                loading={isPartialLoading}
                                onClick={() => void handleReceive(true)}
                              >
                                Lưu nhập một phần
                              </Button>
                            </span>
                          </Tooltip>
                          <Tooltip
                            title={
                              !isWarehouse ? 'Chỉ nhân viên Kho mới được hoàn tất nhập kho' : undefined
                            }
                          >
                            <span>
                              <Button
                                type="default"
                                disabled={!isWarehouse}
                                loading={isFullReceiveLoading}
                                onClick={() => void handleReceive(false)}
                              >
                                Hoàn tất nhập kho
                              </Button>
                            </span>
                          </Tooltip>
                        </div>
                      )}

                      {/* Shortage Decision Card */}
                      {activePo.status === 'PARTIALLY_RECEIVED' && poShortages.length > 0 && (
                        <div className="ec-shortage-decision-box">
                          <div style={{ fontSize: 14, fontWeight: 700, color: '#9A5B00' }}>
                            Thiếu{' '}
                            {poShortages
                              .map(
                                (s) =>
                                  `${s.shortage_qty} ${s.unit} ${s.ingredient_name} (≈ ${s.approx_portions} suất)`,
                              )
                              .join(', ')}
                          </div>
                          {activePo.shortage_resolution ? (
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                flexWrap: 'wrap',
                                gap: 10,
                              }}
                            >
                              <StatusChip
                                label={
                                  activePo.shortage_resolution === 'EMERGENCY_PO'
                                    ? `Đã tạo PO mua bù khẩn (${activePo.emergency_po_code ?? `${activePo.po_code}-BU`}) — sẽ tự đóng khi PO bù nhập đủ`
                                    : 'Đã báo bếp/đóng gói ghi nhận thiếu hàng → mở hoàn tiền'
                                }
                                tone="brand"
                              />
                              {isMockEnabled() && (
                                <Tooltip
                                  title={
                                    !isAdmin
                                      ? 'Chỉ Quản trị viên mới được đóng PO nhận thiếu thủ công'
                                      : undefined
                                  }
                                >
                                  <span>
                                    <Button
                                      size="small"
                                      disabled={!isAdmin}
                                      loading={closeShortPoMutation.isPending}
                                      onClick={() => void handleCloseShortPo(activePo)}
                                    >
                                      Đóng – nhận thiếu
                                    </Button>
                                  </span>
                                </Tooltip>
                              )}
                            </div>
                          ) : (
                            <div className="ec-shortage-options-grid">
                              <div className="ec-shortage-option-card">
                                <strong>Phương án A — Mua bù khẩn ngày X−2</strong>
                                <span className="ec-meta-text">
                                  Tạo PO bổ sung cho đúng lượng thiếu hụt.
                                </span>
                                <Tooltip
                                  title={
                                    !isAdmin
                                      ? 'Chỉ Quản trị viên mới được tạo PO mua bù khẩn'
                                      : undefined
                                  }
                                >
                                  <span>
                                    <Button
                                      type="default"
                                      size="small"
                                      disabled={!isAdmin}
                                      loading={isEmergencyPoLoading}
                                      onClick={() =>
                                        void handleResolveShortage(activePo, 'EMERGENCY_PO')
                                      }
                                    >
                                      Tạo PO mua bù khẩn
                                    </Button>
                                  </span>
                                </Tooltip>
                              </div>

                              <div className="ec-shortage-option-card">
                                <strong>Phương án B — Không mua bù kịp</strong>
                                <span className="ec-meta-text">
                                  Báo bếp ghi nhận thiếu hàng cho các suất ảnh hưởng để hoàn tiền.
                                </span>
                                <Tooltip
                                  title={
                                    !isAdmin && !isWarehouse
                                      ? 'Bạn không có quyền thực hiện thao tác này'
                                      : undefined
                                  }
                                >
                                  <span>
                                    <Button
                                      type="default"
                                      size="small"
                                      disabled={!isAdmin && !isWarehouse}
                                      loading={isShortageP6Loading}
                                      onClick={() =>
                                        void handleResolveShortage(activePo, 'SHORTAGE_P6')
                                      }
                                    >
                                      Báo bếp &amp; chuyển hoàn tiền
                                    </Button>
                                  </span>
                                </Tooltip>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                      {activePo.status === 'CLOSED_SHORT' && (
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
                          {activePo.shortage_resolution === 'EMERGENCY_PO'
                            ? `PO gốc đã tự động đóng (nhận thiếu) vì PO bù ${formatShortCode(activePo.emergency_po_code ?? `${activePo.po_code}-BU`)} đã nhập đủ kho.`
                            : 'PO đã đóng – nhận thiếu (đã báo bếp & chuyển hoàn tiền phần hụt).'}
                        </div>
                      )}
                    </section>
                  )}
                </div>
              </div>
            ),
          },
          {
            key: 'inventory',
            label: `Tồn kho & Xuất FEFO (${inStockLotsCount} lô còn tồn)`,
            children: (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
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
                      Lô tồn kho FEFO (so chuẩn ngày giao {formatDateVn(deliveryDate)})
                    </h2>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <StatusChip
                        label={`Khóa xuất lô HSD < ${formatDateVn(requiredMinExpiry)}`}
                        tone="brand"
                      />
                      <Tooltip
                        title={
                          !isWarehouse
                            ? 'Chỉ nhân viên Kho mới được phép xuất kho FEFO theo ngày'
                            : productionQuery.isLoading
                              ? 'Đang tải danh sách mẻ sản xuất...'
                              : undefined
                        }
                      >
                        <span>
                          <Button
                            type="primary"
                            size="small"
                            disabled={!isWarehouse || productionQuery.isLoading}
                            onClick={() => setDailyFefoModalOpen(true)}
                          >
                            Xuất FEFO theo ngày {formatDateVn(deliveryDate)}
                            {dailyFefoPlan.allocations.length > 0
                              ? ` (${dailyFefoPlan.allocations.length})`
                              : ''}
                          </Button>
                        </span>
                      </Tooltip>
                    </div>
                  </div>
                  <div className="ec-filter-row" style={{ marginBottom: 14 }}>
                    {(
                      [
                        { key: 'IN_STOCK', label: `Còn tồn (${inStockLotsCount})` },
                        { key: 'DEPLETED', label: `Đã hết (${depletedLotsCount})` },
                        { key: 'ALL', label: `Tất cả (${lots.length})` },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.key}
                        type="button"
                        className={`ec-filter-chip${lotStockFilter === f.key ? ' is-active' : ''}`}
                        onClick={() => setLotStockFilter(f.key)}
                      >
                        {f.label}
                      </button>
                    ))}
                    <Tooltip
                      title={
                        dailyFefoPlan.batchCountWithReq === 0
                          ? `Ngày ${formatDateVn(deliveryDate)} chưa có mẻ sản xuất kèm định mức nguyên liệu`
                          : `Chỉ hiển thị lô của các nguyên liệu cần cho ngày giao ${formatDateVn(deliveryDate)}`
                      }
                    >
                      <button
                        type="button"
                        className={`ec-filter-chip${filterByDeliveryDate ? ' is-active' : ''}`}
                        onClick={() => setFilterByDeliveryDate((prev) => !prev)}
                      >
                        Cần cho ngày {formatDateVn(deliveryDate)} ({dayMatchedLotsCount})
                      </button>
                    </Tooltip>
                  </div>
                  <Table<InventoryLot>
                    rowKey="id"
                    columns={lotColumns}
                    dataSource={filteredLots}
                    pagination={false}
                    size="middle"
                    locale={{
                      emptyText: (
                        <Empty
                          image={Empty.PRESENTED_IMAGE_SIMPLE}
                          description={
                            lotStockFilter === 'DEPLETED'
                              ? 'Chưa có lô nào về 0 kg'
                              : 'Không tìm thấy lô tồn kho phù hợp'
                          }
                        >
                          {(Boolean(q) || lotStockFilter !== 'ALL' || filterByDeliveryDate) && (
                            <Button
                              size="small"
                              onClick={() => {
                                setLotStockFilter('ALL')
                                setFilterByDeliveryDate(false)
                                clearSearch()
                              }}
                            >
                              Xem tất cả lô
                            </Button>
                          )}
                        </Empty>
                      ),
                    }}
                  />
                </section>

                <section className="ec-card" style={{ padding: 20 }}>
                  <h2 className="ec-section-title" style={{ marginBottom: 14 }}>
                    Sổ biến động kho gần nhất
                  </h2>
                  <Table<StockMovement>
                    rowKey="id"
                    columns={movementColumns}
                    dataSource={movements}
                    pagination={false}
                    size="small"
                  />
                </section>
              </div>
            ),
          },
          {
            key: 'suppliers',
            label: `Nhà cung cấp (${suppliers.length})`,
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
                  <h2 className="ec-section-title">Danh mục nhà cung cấp nguyên liệu</h2>
                  <Tooltip
                    title={!isAdmin ? 'Chỉ Quản trị viên mới được thêm nhà cung cấp' : undefined}
                  >
                    <span>
                      <Button
                        type="primary"
                        disabled={!isAdmin}
                        onClick={() => openSupplierModal(null)}
                      >
                        + Thêm nhà cung cấp
                      </Button>
                    </span>
                  </Tooltip>
                </div>
                <Table<Supplier>
                  rowKey="id"
                  columns={supplierColumns}
                  dataSource={filteredSuppliers}
                  pagination={false}
                  size="middle"
                  locale={{
                    emptyText: (
                      <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description="Không tìm thấy nhà cung cấp phù hợp"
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
        ]}
      />

      {/* Create Manual PO Modal */}
      <Modal
        title="Tạo đơn mua hàng (PO) thủ công"
        open={createPoModalOpen}
        onCancel={() => setCreatePoModalOpen(false)}
        footer={null}
        destroyOnHidden
      >
        <Form<CreateManualPoPayload>
          form={manualPoForm}
          layout="vertical"
          onFinish={(vals) => void handleCreateManualPo(vals)}
          requiredMark={false}
          style={{ marginTop: 12 }}
        >
          <Form.Item
            name="supplier_id"
            label="Nhà cung cấp"
            rules={[{ required: true, message: 'Vui lòng chọn nhà cung cấp' }]}
          >
            <Select
              options={suppliers
                .filter((s) => !pausedSupplierIds.has(s.id))
                .map((s) => ({ value: s.id, label: s.name }))}
            />
          </Form.Item>

          <div className="ec-grid-2">
            <Form.Item
              name="po_type"
              label="Loại hàng"
              rules={[{ required: true, message: 'Vui lòng chọn loại hàng' }]}
            >
              <Select
                options={[
                  { value: 'FRESH', label: 'Tươi sống' },
                  { value: 'DRY_PACKAGING', label: 'Đồ khô' },
                ]}
              />
            </Form.Item>
            <Form.Item
              name="expected_date"
              label="Ngày dự kiến nhận"
              rules={[{ required: true, message: 'Vui lòng chọn ngày dự kiến nhận' }]}
            >
              <Input type="date" />
            </Form.Item>
          </div>

          <Form.Item
            name="ingredient_name"
            label="Tên nguyên liệu / vật tư"
            rules={[{ required: true, message: 'Vui lòng nhập tên nguyên liệu' }]}
          >
            <Input placeholder="VD: Hộp bã mía 2 ngăn hoặc Gạo lứt tím" />
          </Form.Item>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
            <Form.Item
              name="ordered_qty"
              label="Số lượng đặt"
              rules={[{ required: true, message: 'Vui lòng nhập số lượng' }]}
            >
              <InputNumber min={0.5} step={1} style={{ width: '100%' }} className="tabular-nums" />
            </Form.Item>
            <Form.Item
              name="unit"
              label="Đơn vị"
              rules={[{ required: true, message: 'Vui lòng nhập đơn vị tính' }]}
            >
              <Input placeholder="kg / cái / thùng" />
            </Form.Item>
            <Form.Item
              name="unit_price"
              label="Đơn giá (VND)"
              rules={[{ required: true, message: 'Vui lòng nhập đơn giá' }]}
            >
              <InputNumber min={0} step={5000} style={{ width: '100%' }} className="tabular-nums" />
            </Form.Item>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={() => setCreatePoModalOpen(false)}>Hủy</Button>
            <Button type="primary" htmlType="submit" loading={createManualPoMutation.isPending}>
              Tạo đơn mua hàng
            </Button>
          </div>
        </Form>
      </Modal>

      {/* PO PDF Preview Modal */}
      <Modal
        title={`Phiếu đơn mua hàng (PDF) · ${formatShortCode(pdfPreviewPo?.po_code)}`}
        open={Boolean(pdfPreviewPo)}
        onCancel={() => setPdfPreviewPo(null)}
        width={620}
        footer={[
          <Button key="close" onClick={() => setPdfPreviewPo(null)}>
            Đóng
          </Button>,
          <Button
            key="print"
            type="primary"
            onClick={() => {
              window.print()
              setPdfPreviewPo(null)
            }}
          >
            In / Tải PDF PO
          </Button>,
        ]}
      >
        {pdfPreviewPo && (
          <div
            style={{
              padding: 18,
              borderRadius: 12,
              border: '1px solid var(--ec-border)',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              marginTop: 8,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontWeight: 800, color: 'var(--ec-primary)', fontSize: 16 }}>
                  EATCLEAN CENTRAL KITCHEN · ĐƠN MUA HÀNG
                </div>
                <div className="ec-meta-text tabular-nums">
                  Mã PO: <strong>{formatShortCode(pdfPreviewPo.po_code)}</strong> · Loại:{' '}
                  {PO_TYPE_LABEL[pdfPreviewPo.po_type]}
                </div>
              </div>
              <StatusChip status={pdfPreviewPo.status} />
            </div>

            <div style={{ fontSize: 13 }}>
              <div>
                Nhà cung cấp: <strong>{pdfPreviewPo.supplier_name}</strong>
              </div>
              <div className="ec-meta-text">
                Email nhận PO: {pdfPreviewPo.supplier_email ?? '—'} · Dự kiến giao:{' '}
                {pdfPreviewPo.expected_date ? formatDateVn(pdfPreviewPo.expected_date) : '—'}
              </div>
            </div>

            <div
              style={{
                borderTop: '1px solid var(--ec-border)',
                paddingTop: 10,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              {pdfPreviewPo.items.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 13,
                  }}
                >
                  <span>
                    {item.ingredient_name} ({formatQty(item.ordered_qty)} {item.unit})
                  </span>
                  <strong className="tabular-nums">
                    {formatVnd(item.ordered_qty * (item.unit_price ?? 0))}
                  </strong>
                </div>
              ))}
            </div>

            <div
              style={{
                borderTop: '1px dashed var(--ec-border)',
                paddingTop: 10,
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 15,
              }}
            >
              <strong>Tổng giá trị đơn mua hàng</strong>
              <strong className="tabular-nums" style={{ color: 'var(--ec-primary)' }}>
                {formatVnd(
                  pdfPreviewPo.items.reduce(
                    (sum, i) => sum + i.ordered_qty * (i.unit_price ?? 0),
                    0,
                  ),
                )}
              </strong>
            </div>
          </div>
        )}
      </Modal>

      {/* Daily Batch FEFO Modal */}
      <DailyFefoIssueModal
        open={dailyFefoModalOpen}
        onClose={() => setDailyFefoModalOpen(false)}
        deliveryDate={deliveryDate}
        requiredMinExpiry={requiredMinExpiry}
        batches={productionQuery.data?.batches ?? []}
        lots={lots}
        movements={movements}
        isWarehouse={isWarehouse}
        isProductionLoading={productionQuery.isLoading}
      />

      {/* Issue FEFO Modal */}
      <Modal
        title={`Xuất kho FEFO cho bếp · ${formatShortCode(issueLot?.lot_code)}`}
        open={Boolean(issueLot)}
        onCancel={() => setIssueLot(null)}
        onOk={() => void handleIssueFefo()}
        okText="Xác nhận xuất bếp"
        cancelText="Hủy"
        okButtonProps={{
          disabled:
            !issueBatchId ||
            issueQty <= 0 ||
            (issueLot != null && issueQty > issueLot.quantity_on_hand),
        }}
        confirmLoading={issueFefoMutation.isPending}
      >
        {issueLot && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 8 }}>
            <div className="ec-meta-text">
              Nguyên liệu: <strong>{issueLot.ingredient_name}</strong> · Tồn hiện có:{' '}
              <strong className="tabular-nums">
                {formatQty(issueLot.quantity_on_hand)} {issueLot.unit}
              </strong>{' '}
              (HSD: {formatDateVn(issueLot.expiry_date)})
            </div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
                Gắn lệnh sản xuất bếp (Ngày {formatDateVn(deliveryDate)})
              </div>
              <Select
                value={issueBatchId || undefined}
                onChange={setIssueBatchId}
                options={batchOptions}
                placeholder="Chưa có mẻ nấu cho ngày giao đang chọn"
                notFoundContent="Không có mẻ sản xuất nào cho ngày giao này"
                style={{ width: '100%' }}
              />
              {batchOptions.length === 0 && (
                <div style={{ color: '#9A5B00', fontSize: 12, marginTop: 4 }}>
                  Ngày {formatDateVn(deliveryDate)} chưa có mẻ sản xuất — vui lòng chọn ngày giao có
                  kế hoạch sản xuất trên thanh Topbar.
                </div>
              )}
            </div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
                Số lượng xuất ({issueLot.unit})
              </div>
              <InputNumber
                min={0.001}
                step={0.001}
                precision={3}
                value={issueQty}
                onChange={(v) => setIssueQty(Number(v ?? 0))}
                style={{ width: '100%' }}
              />
              {remainingRequiredQty !== null ? (
                <div className="ec-meta-text" style={{ fontSize: 12, marginTop: 4 }}>
                  Định mức mẻ còn thiếu: {formatQty(remainingRequiredQty)} {issueLot.unit}
                  {alreadyIssuedQty > 0 &&
                    ` (đã xuất ${formatQty(alreadyIssuedQty)} / ${formatQty(issueMaterialRequirement?.required_qty ?? 0)} ${issueLot.unit})`}
                </div>
              ) : (
                <div className="ec-meta-text" style={{ fontSize: 12, marginTop: 4 }}>
                  Mẻ chưa có định mức nguyên liệu này; vui lòng nhập số lượng thực tế.
                </div>
              )}
              {issueQty > issueLot.quantity_on_hand && (
                <div style={{ color: 'var(--ec-danger)', fontSize: 12, marginTop: 4 }}>
                  Vượt tồn kho hiện có ({formatQty(issueLot.quantity_on_hand)} {issueLot.unit}) — hệ thống sẽ
                  chặn.
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Discard Lot Modal */}
      <Modal
        title={`Ghi nhận hủy lô · ${formatShortCode(discardLot?.lot_code)}`}
        open={Boolean(discardLot)}
        onCancel={() => setDiscardLot(null)}
        onOk={() => void handleDiscard()}
        okText="Xác nhận hủy"
        cancelText="Hủy"
        okButtonProps={{ danger: true }}
        confirmLoading={discardLotMutation.isPending}
      >
        {discardLot && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 8 }}>
            <Select
              value={discardReason}
              onChange={(v) => setDiscardReason(v)}
              options={[
                { value: 'DISCARD_EXPIRED', label: 'Hủy do hết hạn sử dụng' },
                { value: 'DISCARD_DAMAGED', label: 'Hủy do hư hỏng' },
              ]}
            />
            <Space.Compact style={{ width: '100%' }}>
              <InputNumber
                min={0.1}
                max={discardLot.quantity_on_hand}
                step={0.5}
                value={discardQty}
                onChange={(v) => setDiscardQty(Number(v ?? 0))}
                style={{ width: '100%' }}
              />
              <Button disabled style={{ pointerEvents: 'none', color: 'var(--ec-text-secondary)' }}>
                {discardLot.unit}
              </Button>
            </Space.Compact>
          </div>
        )}
      </Modal>

      {/* Create / Edit Supplier Modal */}
      <Modal
        title={editingSupplier ? 'Chỉnh sửa nhà cung cấp' : 'Thêm nhà cung cấp mới'}
        open={supplierModalOpen}
        onCancel={() => setSupplierModalOpen(false)}
        footer={null}
        destroyOnHidden
      >
        <Form<CreateSupplierPayload>
          form={supplierForm}
          layout="vertical"
          onFinish={(vals) => void handleSaveSupplier(vals)}
          requiredMark={false}
          style={{ marginTop: 12 }}
        >
          <Form.Item
            name="name"
            label="Tên nhà cung cấp"
            rules={[{ required: true, message: 'Vui lòng nhập tên nhà cung cấp' }]}
          >
            <Input placeholder="Công ty Thực phẩm Sạch..." />
          </Form.Item>
          <Form.Item name="email" label="Email nhận PO (PDF)">
            <Input placeholder="sales@ncc.vn" />
          </Form.Item>
          <Form.Item name="phone" label="Số điện thoại">
            <Input className="tabular-nums" placeholder="028 3888 9999" />
          </Form.Item>
          <Form.Item name="address" label="Địa chỉ">
            <Input placeholder="Quận..., TP.HCM" />
          </Form.Item>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button onClick={() => setSupplierModalOpen(false)}>Hủy</Button>
            <Button type="primary" htmlType="submit" loading={upsertSupplierMutation.isPending}>
              {editingSupplier ? 'Lưu thay đổi' : 'Lưu nhà cung cấp'}
            </Button>
          </div>
        </Form>
      </Modal>
    </QueryStateBoundary>
  )
}
