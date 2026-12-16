import { formatCodeYymm } from '../../shared/admin/mockDates'
import {
  ADMIN_STORAGE_KEYS,
  getCurrentMockSession,
  syncFefoIssueToProduction,
} from '../../shared/admin/mockSync'
import { apiRequest, isMockEnabled, mockDelay } from '../../shared/api/client'
import { toIsoDate } from '../meal-catalog/schedule'
import { buildSeedProcurementData } from './mock'
import type {
  CreateManualPoPayload,
  CreateSupplierPayload,
  DiscardLotPayload,
  IssueFefoPayload,
  ProcurementInventoryData,
  PurchaseOrderDetail,
  ReceivePoPayload,
  Supplier,
  UpdatePoPricesPayload,
} from './types'

const PROCUREMENT_STORAGE_KEY = ADMIN_STORAGE_KEYS.procurement

function loadMockData(): ProcurementInventoryData {
  try {
    const raw = window.localStorage.getItem(PROCUREMENT_STORAGE_KEY)
    if (raw) return JSON.parse(raw) as ProcurementInventoryData
  } catch {
    // fallback
  }
  const seed = buildSeedProcurementData()
  try {
    window.localStorage.setItem(PROCUREMENT_STORAGE_KEY, JSON.stringify(seed))
  } catch {
    // ignore
  }
  return seed
}

function saveMockData(data: ProcurementInventoryData): void {
  try {
    window.localStorage.setItem(PROCUREMENT_STORAGE_KEY, JSON.stringify(data))
  } catch {
    // ignore
  }
}

export async function getProcurementInventoryData(
  signal?: AbortSignal,
): Promise<ProcurementInventoryData> {
  if (isMockEnabled()) {
    await mockDelay(220, signal)
    return loadMockData()
  }
  return apiRequest<ProcurementInventoryData>('/admin/procurement-inventory', { signal })
}

export async function approvePurchaseOrder(po_id: string): Promise<PurchaseOrderDetail> {
  if (isMockEnabled()) {
    await mockDelay(240)
    const data = loadMockData()
    let updated: PurchaseOrderDetail | null = null
    data.purchase_orders = data.purchase_orders.map((po) => {
      if (po.id !== po_id) return po
      if (po.status !== 'DRAFT') {
        throw new Error('Chỉ đơn mua hàng ở trạng thái DRAFT mới được phê duyệt.')
      }
      updated = {
        ...po,
        status: 'APPROVED',
        approved_by_user_id: '01937001-0000-7000-8000-000000000002',
      }
      return updated
    })
    if (!updated) throw new Error('Không tìm thấy PO.')
    saveMockData(data)
    return updated
  }
  return apiRequest<PurchaseOrderDetail>(`/admin/purchase-orders/${po_id}/approve`, {
    method: 'POST',
  })
}

export async function updatePurchaseOrderPrices(
  payload: UpdatePoPricesPayload,
): Promise<PurchaseOrderDetail> {
  if (isMockEnabled()) {
    await mockDelay(220)
    const data = loadMockData()
    let updated: PurchaseOrderDetail | null = null
    data.purchase_orders = data.purchase_orders.map((po) => {
      if (po.id !== payload.purchase_order_id) return po
      if (po.status !== 'DRAFT') {
        throw new Error('Chỉ được cập nhật đơn giá cho đơn mua hàng ở trạng thái Nháp (DRAFT).')
      }
      const priceById = new Map(payload.items.map((i) => [i.purchase_order_item_id, i.unit_price]))
      const nextItems = po.items.map((item) => {
        const nextPrice = priceById.get(item.id)
        if (nextPrice === undefined) return item
        return { ...item, unit_price: Math.round(nextPrice) }
      })
      const allPriced = nextItems.every((i) => i.unit_price != null && i.unit_price > 0)
      const estimatedTotal = allPriced
        ? Math.round(nextItems.reduce((sum, i) => sum + i.ordered_qty * (i.unit_price ?? 0), 0))
        : null
      updated = {
        ...po,
        items: nextItems,
        pricing_status: allPriced ? 'PRICED' : 'MISSING_PRICE',
        estimated_total_vnd: estimatedTotal,
      }
      return updated
    })
    if (!updated) throw new Error('Không tìm thấy PO.')
    saveMockData(data)
    return updated
  }

  return apiRequest<PurchaseOrderDetail>(
    `/admin/purchase-orders/${encodeURIComponent(payload.purchase_order_id)}/prices`,
    {
      method: 'PATCH',
      body: { items: payload.items },
    },
  )
}

export async function sendPurchaseOrderToSupplier(po_id: string): Promise<PurchaseOrderDetail> {
  if (isMockEnabled()) {
    await mockDelay(240)
    const data = loadMockData()
    let updated: PurchaseOrderDetail | null = null
    data.purchase_orders = data.purchase_orders.map((po) => {
      if (po.id !== po_id) return po
      if (po.status !== 'APPROVED') {
        throw new Error('Chỉ PO đã được Admin duyệt (APPROVED) mới được xuất PDF & gửi NCC.')
      }
      updated = {
        ...po,
        status: 'SENT',
        sent_at: new Date().toISOString(),
      }
      return updated
    })
    if (!updated) throw new Error('Không tìm thấy PO.')
    saveMockData(data)
    return updated
  }
  return apiRequest<PurchaseOrderDetail>(`/admin/purchase-orders/${po_id}/send`, {
    method: 'POST',
  })
}

export async function receivePurchaseOrderGoods(
  payload: ReceivePoPayload,
): Promise<PurchaseOrderDetail> {
  if (isMockEnabled()) {
    await mockDelay(260)
    const data = loadMockData()
    const targetPo = data.purchase_orders.find((p) => p.id === payload.purchase_order_id)
    if (!targetPo) throw new Error('Không tìm thấy đơn mua hàng.')

    const todayIso = toIsoDate(new Date())
    const totalReceiving = payload.items.reduce((sum, i) => sum + (i.received_qty > 0 ? i.received_qty : 0), 0)
    if (totalReceiving <= 0) {
      throw new Error('Vui lòng nhập số lượng thực nhận lớn hơn 0 cho ít nhất một dòng hàng.')
    }

    for (const rec of payload.items) {
      if (rec.received_qty <= 0) continue
      const poItem = targetPo.items.find((i) => i.id === rec.purchase_order_item_id)
      if (!poItem) continue
      const remaining = Number((poItem.ordered_qty - poItem.received_qty_total).toFixed(3))
      if (rec.received_qty > remaining + 0.0001) {
        throw new Error(
          `Số lượng nhập của "${poItem.ingredient_name}" (${rec.received_qty} ${poItem.unit}) vượt quá phần còn thiếu (${remaining} ${poItem.unit}).`,
        )
      }
      const exp = rec.expiry_date || poItem.default_expiry_date
      if (exp < todayIso) {
        throw new Error(
          `Chặn nhập kho: Hạn sử dụng của "${poItem.ingredient_name}" (${exp}) đã quá hạn.`,
        )
      }
    }

    const nowIso = new Date().toISOString()
    const updatedItems = targetPo.items.map((item) => {
      const rec = payload.items.find((i) => i.purchase_order_item_id === item.id)
      if (!rec || rec.received_qty <= 0) return item

      const newLotId = `lot-${Date.now()}-${item.id}`
      data.inventory_lots.push({
        id: newLotId,
        ingredient_id: item.ingredient_id,
        ingredient_name: item.ingredient_name,
        unit: item.unit,
        purchase_order_item_id: item.id,
        lot_code: rec.lot_code.trim() || item.default_lot_code,
        received_qty: rec.received_qty,
        quantity_on_hand: rec.received_qty,
        reserved_qty: 0,
        received_at: nowIso,
        expiry_date: rec.expiry_date || item.default_expiry_date,
      })

      data.stock_movements.unshift({
        id: `mv-${Date.now()}-${item.id}`,
        inventory_lot_id: newLotId,
        lot_code: rec.lot_code.trim() || item.default_lot_code,
        ingredient_name: item.ingredient_name,
        unit: item.unit,
        production_batch_id: null,
        created_by_user_id: '01937001-0000-7000-8000-000000000004',
        reason: 'RECEIPT',
        qty: rec.received_qty,
        moved_at: nowIso,
      })

      return {
        ...item,
        received_qty_total: Number((item.received_qty_total + rec.received_qty).toFixed(3)),
      }
    })

    const hasShortage = updatedItems.some((i) => i.received_qty_total < i.ordered_qty)
    const nextStatus = payload.is_partial || hasShortage ? 'PARTIALLY_RECEIVED' : 'RECEIVED'

    const updatedPo: PurchaseOrderDetail = {
      ...targetPo,
      status: nextStatus,
      items: updatedItems,
    }
    const parentPoCodeFromCode =
      targetPo.po_code.endsWith('-BU') ? targetPo.po_code.slice(0, -3) : null

    data.purchase_orders = data.purchase_orders.map((po) => {
      if (po.id === targetPo.id) return updatedPo
      if (
        nextStatus === 'RECEIVED' &&
        po.status === 'PARTIALLY_RECEIVED' &&
        ((targetPo.parent_po_id && po.id === targetPo.parent_po_id) ||
          (parentPoCodeFromCode && po.po_code === parentPoCodeFromCode))
      ) {
        return {
          ...po,
          status: 'CLOSED_SHORT',
          shortage_resolution: po.shortage_resolution ?? 'EMERGENCY_PO',
          emergency_po_code: targetPo.po_code,
        }
      }
      return po
    })
    saveMockData(data)
    return updatedPo
  }

  return apiRequest<PurchaseOrderDetail>(
    `/admin/purchase-orders/${payload.purchase_order_id}/receive`,
    { method: 'POST', body: payload },
  )
}

export async function closeShortPurchaseOrder(po_id: string): Promise<PurchaseOrderDetail> {
  if (isMockEnabled()) {
    await mockDelay(200)
    const data = loadMockData()
    let updated: PurchaseOrderDetail | null = null
    data.purchase_orders = data.purchase_orders.map((po) => {
      if (po.id !== po_id) return po
      if (po.status !== 'PARTIALLY_RECEIVED') {
        throw new Error('Chỉ đơn mua hàng đang Nhận một phần mới có thể đóng – nhận thiếu.')
      }
      updated = {
        ...po,
        status: 'CLOSED_SHORT',
      }
      return updated
    })
    if (!updated) throw new Error('Không tìm thấy đơn mua hàng.')
    saveMockData(data)
    return updated
  }
  throw new Error(
    'Backend hiện chưa hỗ trợ đóng trực tiếp PO nhận thiếu — vui lòng chọn phương án xử lý thiếu hàng (SHORTAGE_P6 / EMERGENCY_PO).',
  )
}

export async function resolvePoShortage(
  po_id: string,
  strategy: 'EMERGENCY_PO' | 'SHORTAGE_P6',
): Promise<PurchaseOrderDetail> {
  if (isMockEnabled()) {
    await mockDelay(260)
    const data = loadMockData()
    const target = data.purchase_orders.find((p) => p.id === po_id)
    if (!target) throw new Error('Không tìm thấy PO.')

    const emergencyCode = `${target.po_code}-BU`
    const approverId =
      getCurrentMockSession()?.user.id ?? '01937001-0000-7000-8000-000000000002'

    const updated: PurchaseOrderDetail = {
      ...target,
      shortage_resolution: strategy,
      status: strategy === 'SHORTAGE_P6' ? 'CLOSED_SHORT' : target.status,
      emergency_po_code: strategy === 'EMERGENCY_PO' ? emergencyCode : target.emergency_po_code,
    }
    data.purchase_orders = data.purchase_orders.map((p) => (p.id === po_id ? updated : p))

    if (strategy === 'EMERGENCY_PO') {
      const alreadyExists = data.purchase_orders.some((p) => p.po_code === emergencyCode)
      const shortageItems = target.items
        .filter((i) => i.ordered_qty > i.received_qty_total)
        .map((i, idx) => ({
          ...i,
          id: `poi-emg-${Date.now()}-${idx}`,
          ordered_qty: Number((i.ordered_qty - i.received_qty_total).toFixed(3)),
          received_qty_total: 0,
          default_lot_code: `${i.default_lot_code}-BU`,
        }))

      if (!alreadyExists && shortageItems.length > 0) {
        const emergencyPo: PurchaseOrderDetail = {
          id: `po-emg-${Date.now()}`,
          po_code: emergencyCode,
          supplier_id: target.supplier_id,
          supplier_name: target.supplier_name,
          supplier_email: target.supplier_email,
          delivery_day_plan_id: target.delivery_day_plan_id,
          approved_by_user_id: approverId,
          po_type: 'FRESH',
          status: 'APPROVED',
          expected_date: target.expected_date,
          sent_at: null,
          shortage_resolution: null,
          parent_po_id: target.id,
          items: shortageItems,
        }
        data.purchase_orders.unshift(emergencyPo)
      }
    }

    saveMockData(data)
    return updated
  }

  return apiRequest<PurchaseOrderDetail>(`/admin/purchase-orders/${po_id}/shortage`, {
    method: 'POST',
    body: { strategy },
  })
}

export async function issueFefoToKitchen(payload: IssueFefoPayload): Promise<void> {
  if (isMockEnabled()) {
    await mockDelay(240)
    const data = loadMockData()
    const lot = data.inventory_lots.find((l) => l.id === payload.inventory_lot_id)
    if (!lot) throw new Error('Không tìm thấy lô tồn kho.')
    const todayIso = toIsoDate(new Date())
    const requiredMinExpiry =
      payload.delivery_date && payload.delivery_date > todayIso ? payload.delivery_date : todayIso
    if (lot.expiry_date < requiredMinExpiry) {
      throw new Error(
        `Chặn xuất kho FEFO: Lô ${lot.lot_code} (HSD ${lot.expiry_date}) sớm hơn ngày giao ${requiredMinExpiry} — không được phép xuất bếp.`,
      )
    }
    if (payload.qty <= 0) throw new Error('Số lượng xuất phải lớn hơn 0.')
    if (payload.qty > lot.quantity_on_hand) {
      throw new Error(
        `Chặn xuất kho: Số lượng xuất (${payload.qty} ${lot.unit}) vượt quá tồn hiện có (${lot.quantity_on_hand} ${lot.unit}) — tồn kho không được âm.`,
      )
    }

    lot.quantity_on_hand = Number((lot.quantity_on_hand - payload.qty).toFixed(3))
    lot.reserved_qty = Math.max(0, Number((lot.reserved_qty - payload.qty).toFixed(3)))

    data.stock_movements.unshift({
      id: `mv-${Date.now()}`,
      inventory_lot_id: lot.id,
      lot_code: lot.lot_code,
      ingredient_name: lot.ingredient_name,
      unit: lot.unit,
      production_batch_id: payload.production_batch_id,
      created_by_user_id: '01937001-0000-7000-8000-000000000004',
      reason: 'ISSUE_TO_KITCHEN',
      qty: payload.qty,
      moved_at: new Date().toISOString(),
    })

    saveMockData(data)
    syncFefoIssueToProduction(lot, payload.production_batch_id, payload.qty)
    return
  }

  await apiRequest<void>('/admin/inventory/issue-fefo', { method: 'POST', body: payload })
}

export async function discardInventoryLot(payload: DiscardLotPayload): Promise<void> {
  if (isMockEnabled()) {
    await mockDelay(240)
    const data = loadMockData()
    const lot = data.inventory_lots.find((l) => l.id === payload.inventory_lot_id)
    if (!lot) throw new Error('Không tìm thấy lô tồn kho.')
    if (payload.qty <= 0 || payload.qty > lot.quantity_on_hand) {
      throw new Error('Số lượng hủy vượt quá tồn hiện có của lô.')
    }

    lot.quantity_on_hand = Number((lot.quantity_on_hand - payload.qty).toFixed(3))
    data.stock_movements.unshift({
      id: `mv-${Date.now()}`,
      inventory_lot_id: lot.id,
      lot_code: lot.lot_code,
      ingredient_name: lot.ingredient_name,
      unit: lot.unit,
      production_batch_id: null,
      created_by_user_id: '01937001-0000-7000-8000-000000000004',
      reason: payload.reason,
      qty: payload.qty,
      moved_at: new Date().toISOString(),
    })

    saveMockData(data)
    return
  }

  await apiRequest<void>('/admin/inventory/discard', { method: 'POST', body: payload })
}

export async function createManualPurchaseOrder(
  payload: CreateManualPoPayload,
): Promise<PurchaseOrderDetail> {
  if (isMockEnabled()) {
    await mockDelay(240)
    const data = loadMockData()
    const sup = data.suppliers.find((s) => s.id === payload.supplier_id)
    if (!sup) throw new Error('Không tìm thấy nhà cung cấp.')

    const poId = `po-man-${Date.now()}`
    const seq = String(data.purchase_orders.length + 1).padStart(2, '0')
    const prefix = payload.po_type === 'FRESH' ? 'FR' : 'DRY'
    const poCode = `PO-${formatCodeYymm(new Date())}-${prefix}-${seq}`
    const created: PurchaseOrderDetail = {
      id: poId,
      po_code: poCode,
      supplier_id: sup.id,
      supplier_name: sup.name,
      supplier_email: sup.email,
      delivery_day_plan_id: null,
      approved_by_user_id: null,
      po_type: payload.po_type,
      status: 'DRAFT',
      expected_date: payload.expected_date,
      sent_at: null,
      shortage_resolution: null,
      items: [
        {
          id: `poi-man-${Date.now()}`,
          purchase_order_id: poId,
          ingredient_id: `ing-man-${Date.now()}`,
          ingredient_name: payload.ingredient_name.trim(),
          unit: payload.unit.trim() || 'kg',
          ordered_qty: payload.ordered_qty,
          received_qty_total: 0,
          unit_price: payload.unit_price,
          default_lot_code: `LOT-${prefix}-${seq}`,
          default_expiry_date: payload.expected_date,
        },
      ],
    }
    data.purchase_orders.unshift(created)
    saveMockData(data)
    return created
  }

  return apiRequest<PurchaseOrderDetail>('/admin/purchase-orders', {
    method: 'POST',
    body: payload,
  })
}

export async function createSupplier(payload: CreateSupplierPayload): Promise<Supplier> {
  if (isMockEnabled()) {
    await mockDelay(220)
    const data = loadMockData()
    if (payload.id) {
      const target = data.suppliers.find((s) => s.id === payload.id)
      if (!target) throw new Error('Không tìm thấy nhà cung cấp.')
      target.name = payload.name.trim()
      target.email = payload.email?.trim() || null
      target.phone = payload.phone?.trim() || null
      target.address = payload.address?.trim() || null
      saveMockData(data)
      return target
    }
    const created: Supplier = {
      id: `sup-${Date.now()}`,
      name: payload.name.trim(),
      email: payload.email?.trim() || null,
      phone: payload.phone?.trim() || null,
      address: payload.address?.trim() || null,
    }
    data.suppliers.unshift(created)
    saveMockData(data)
    return created
  }

  const { id: supplierId, ...supplierBody } = payload
  return apiRequest<Supplier>(
    supplierId ? `/admin/suppliers/${encodeURIComponent(supplierId)}` : '/admin/suppliers',
    {
      method: supplierId ? 'PUT' : 'POST',
      body: supplierBody,
    },
  )
}

export async function toggleSupplierActive(
  supplier_id: string,
): Promise<{ supplier: Supplier; is_paused: boolean }> {
  if (isMockEnabled()) {
    await mockDelay(180)
    const data = loadMockData()
    const target = data.suppliers.find((s) => s.id === supplier_id)
    if (!target) throw new Error('Không tìm thấy nhà cung cấp.')
    const pausedSet = new Set(data.paused_supplier_ids ?? [])
    let is_paused = false
    if (pausedSet.has(supplier_id)) {
      pausedSet.delete(supplier_id)
      is_paused = false
    } else {
      pausedSet.add(supplier_id)
      is_paused = true
    }
    data.paused_supplier_ids = Array.from(pausedSet)
    saveMockData(data)
    return { supplier: target, is_paused }
  }
  return apiRequest<{ supplier: Supplier; is_paused: boolean }>(
    `/admin/suppliers/${supplier_id}/toggle`,
    { method: 'PATCH' },
  )
}
