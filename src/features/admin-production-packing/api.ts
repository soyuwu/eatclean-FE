import {
  ADMIN_STORAGE_KEYS,
  getCurrentMockSession,
  revokePackingShortageSupportCase,
  syncPackingCompletedToDispatch,
  syncPackingShortageToSupportCase,
} from '../../shared/admin/mockSync'
import { apiRequest, isMockEnabled, mockDelay } from '../../shared/api/client'
import {
  buildEmptyProductionPackingData,
  buildSeedProductionPackingByDate,
} from './mock'
import type {
  CompletePackingPayload,
  OrderPackingDetail,
  ProductionBatchDetail,
  ProductionPackingData,
  RecordQcPayload,
} from './types'

export interface UnreadyQcItem {
  itemId: string
  dishName: string
  batchStatus: ProductionBatchDetail['status']
  reason: string
}

export function findUnreadyQcItems(
  packing: OrderPackingDetail,
  batches: ProductionBatchDetail[],
): UnreadyQcItem[] {
  const result: UnreadyQcItem[] = []
  for (const item of packing.items) {
    if (item.is_missing) continue
    const normalizedDish = item.dish_name.trim().toLowerCase()
    const matchedBatch = batches.find((b) => b.dish_name.trim().toLowerCase() === normalizedDish)
    if (!matchedBatch) continue

    const isQcReady = matchedBatch.status === 'QC_PASSED' || matchedBatch.status === 'PORTIONED'
    if (!isQcReady) {
      const reason =
        matchedBatch.core_temp_c !== null && matchedBatch.core_temp_c > 5.0
          ? `nhiệt độ lõi ${matchedBatch.core_temp_c}°C vượt ngưỡng ≤ 5.0°C`
          : matchedBatch.status === 'IN_PROGRESS'
            ? 'đang nấu — chưa đạt QC'
            : 'mới lên kế hoạch — chưa đạt QC'
      result.push({
        itemId: item.id,
        dishName: item.dish_name,
        batchStatus: matchedBatch.status,
        reason,
      })
      continue
    }

    if (matchedBatch.expiry_date && matchedBatch.expiry_date < matchedBatch.delivery_date) {
      result.push({
        itemId: item.id,
        dishName: item.dish_name,
        batchStatus: matchedBatch.status,
        reason: `HSD (${matchedBatch.expiry_date}) sớm hơn ngày giao`,
      })
    }
  }
  return result
}

const STORAGE_KEY = ADMIN_STORAGE_KEYS.production

function loadAllByDate(): Record<string, ProductionPackingData> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw) return JSON.parse(raw) as Record<string, ProductionPackingData>
  } catch {
    // ignore
  }
  const seed = buildSeedProductionPackingByDate()
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed))
  } catch {
    // ignore
  }
  return seed
}

function saveAllByDate(data: Record<string, ProductionPackingData>): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch {
    // ignore
  }
}

export async function getProductionPackingData(
  delivery_date: string,
  signal?: AbortSignal,
): Promise<ProductionPackingData> {
  if (isMockEnabled()) {
    await mockDelay(220, signal)
    const all = loadAllByDate()
    return all[delivery_date] ?? buildEmptyProductionPackingData(delivery_date)
  }
  return apiRequest<ProductionPackingData>(
    `/admin/production-packing?delivery_date=${encodeURIComponent(delivery_date)}`,
    { signal },
  )
}

export async function recordBatchQc(
  payload: RecordQcPayload,
): Promise<{ passed: boolean; message: string }> {
  if (isMockEnabled()) {
    await mockDelay(240)
    const all = loadAllByDate()
    let targetBatch = null
    for (const dayData of Object.values(all)) {
      const found = dayData.batches.find((b) => b.id === payload.production_batch_id)
      if (found) {
        targetBatch = found
        break
      }
    }
    if (!targetBatch) throw new Error('Không tìm thấy lệnh sản xuất.')
    if (targetBatch.status === 'PORTIONED') {
      throw new Error('Mẻ đã hoàn tất chia suất — không thể nhập lại kết quả QC.')
    }
    if (typeof payload.core_temp_c !== 'number' || Number.isNaN(payload.core_temp_c)) {
      throw new Error('Vui lòng nhập nhiệt độ lõi hợp lệ trước khi lưu.')
    }

    targetBatch.core_temp_c = payload.core_temp_c
    targetBatch.qc_note = payload.qc_note.trim() || null

    if (payload.core_temp_c > 5.0) {
      targetBatch.status = 'IN_PROGRESS'
      targetBatch.cooked_at = null
      targetBatch.expiry_date = null
      saveAllByDate(all)
      return {
        passed: false,
        message: `Nhiệt độ lõi ${payload.core_temp_c}°C vượt ngưỡng an toàn (≤ 5.0°C). Mẻ đã chuyển về "Đang nấu" (chưa đạt QC), khóa in nhãn và chia suất — cần làm lạnh nhanh thêm rồi nhập lại.`,
      }
    }

    const now = new Date()
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    // Kitchen cooks on X - 1 for delivery date X; if QC is recorded ahead of time for a future delivery date X,
    // calculate shelf-life expiry from max(today, X - 1) while still strictly bounding by material_lots expiry dates.
    const deliveryDateObj = new Date(`${targetBatch.delivery_date}T00:00:00`)
    const scheduledCookDate = new Date(deliveryDateObj.getTime() - 86400000)
    const scheduledCookIso = `${scheduledCookDate.getFullYear()}-${String(scheduledCookDate.getMonth() + 1).padStart(2, '0')}-${String(scheduledCookDate.getDate()).padStart(2, '0')}`
    const cookBaseDate = scheduledCookIso > todayIso ? scheduledCookDate : now
    const shelfExp = new Date(cookBaseDate.getTime() + targetBatch.shelf_life_days * 86400000)
    const shelfExpIso = `${shelfExp.getFullYear()}-${String(shelfExp.getMonth() + 1).padStart(2, '0')}-${String(shelfExp.getDate()).padStart(2, '0')}`

    // Always bound expiry_date by min(now + shelf_life_days, ...material_lots.expiry_date)
    const candidateExpiries = [
      shelfExpIso,
      ...targetBatch.material_lots
        .map((l) => l.expiry_date)
        .filter((d): d is string => Boolean(d)),
    ]
    const minExpiryIso = candidateExpiries.sort()[0]

    targetBatch.status = 'QC_PASSED'
    targetBatch.cooked_at = now.toISOString()
    targetBatch.expiry_date = minExpiryIso
    saveAllByDate(all)

    if (minExpiryIso < targetBatch.delivery_date) {
      return {
        passed: true,
        message: `Mẻ "${targetBatch.dish_name}" đạt nhiệt độ QC (${payload.core_temp_c}°C), nhưng hạn dùng theo lô nguyên liệu (${minExpiryIso}) sớm hơn ngày giao — hệ thống tiếp tục khóa in nhãn hộp.`,
      }
    }

    return {
      passed: true,
      message: `Mẻ "${targetBatch.dish_name}" đạt chuẩn QC (${payload.core_temp_c}°C) — đã mở khóa in nhãn hộp.`,
    }
  }

  return apiRequest<{ passed: boolean; message: string }>(
    `/admin/production-batches/${payload.production_batch_id}/qc`,
    {
      method: 'POST',
      body: {
        core_temp_c: payload.core_temp_c,
        qc_note: payload.qc_note,
      },
    },
  )
}

export async function markBatchPortioned(batch_id: string): Promise<void> {
  if (isMockEnabled()) {
    await mockDelay(200)
    const all = loadAllByDate()
    let found = null
    for (const dayData of Object.values(all)) {
      const b = dayData.batches.find((item) => item.id === batch_id)
      if (b) {
        found = b
        break
      }
    }
    if (!found) throw new Error('Không tìm thấy mẻ nấu.')
    if (found.status !== 'QC_PASSED' || found.core_temp_c === null || found.core_temp_c > 5.0) {
      throw new Error('Chỉ mẻ đã đạt chuẩn QC (nhiệt độ lõi ≤ 5.0°C) mới được chuyển chia suất.')
    }
    if (found.expiry_date && found.expiry_date < found.delivery_date) {
      throw new Error('Không thể chuyển chia suất cho mẻ có hạn sử dụng sớm hơn ngày giao.')
    }
    found.status = 'PORTIONED'
    saveAllByDate(all)
    return
  }
  await apiRequest<void>(`/admin/production-batches/${batch_id}/portioned`, { method: 'POST' })
}

export async function togglePackingItem(
  order_packing_id: string,
  item_id: string,
  mode: 'CHECK' | 'MISSING',
): Promise<void> {
  if (isMockEnabled()) {
    await mockDelay(140)
    const all = loadAllByDate()
    let targetPacking = null
    for (const dayData of Object.values(all)) {
      const p = dayData.packings.find((pk) => pk.id === order_packing_id)
      if (p) {
        targetPacking = p
        break
      }
    }
    const item = targetPacking?.items.find((i) => i.id === item_id)
    if (!targetPacking || !item) throw new Error('Không tìm thấy món trong checklist.')
    if (mode === 'CHECK') {
      if (!item.is_checked && item.is_missing) {
        const revoked = revokePackingShortageSupportCase(targetPacking, item)
        if (revoked.blockedReason) {
          throw new Error(revoked.blockedReason)
        }
      }
      item.is_checked = !item.is_checked
      if (item.is_checked) item.is_missing = false
    } else {
      if (item.is_missing) {
        const revoked = revokePackingShortageSupportCase(targetPacking, item)
        if (revoked.blockedReason) {
          throw new Error(revoked.blockedReason)
        }
        item.is_missing = false
      } else {
        item.is_missing = true
        item.is_checked = false
        syncPackingShortageToSupportCase(targetPacking, item)
      }
    }
    saveAllByDate(all)
    return
  }
  await apiRequest<void>(`/admin/packings/${order_packing_id}/items/${item_id}`, {
    method: 'PATCH',
    body: { mode },
  })
}

export async function completeOrderPacking(payload: CompletePackingPayload): Promise<void> {
  if (isMockEnabled()) {
    await mockDelay(240)
    const all = loadAllByDate()
    let targetDay: ProductionPackingData | null = null
    let packing = null
    for (const dayData of Object.values(all)) {
      const p = dayData.packings.find((pk) => pk.id === payload.order_packing_id)
      if (p) {
        targetDay = dayData
        packing = p
        break
      }
    }
    if (!targetDay || !packing) throw new Error('Không tìm thấy túi đóng gói.')
    if (!packing.tracking_code) {
      throw new Error('Chặn đóng gói: Túi hàng chưa có mã vận đơn, chưa thể in phiếu giao A6.')
    }
    const unreadyQc = findUnreadyQcItems(packing, targetDay.batches)
    if (unreadyQc.length > 0) {
      const details = unreadyQc.map((u) => `"${u.dishName}" (${u.reason})`).join(', ')
      throw new Error(`Chặn đóng gói: Món thuộc mẻ chưa đạt QC hợp lệ — ${details}.`)
    }
    const unhandled = packing.items.some((i) => !i.is_checked && !i.is_missing)
    if (unhandled) {
      throw new Error('Cần tick đủ hộp hoặc đánh dấu báo thiếu trước khi hoàn tất đóng gói.')
    }
    const checkedCount = packing.items.filter((i) => i.is_checked).length
    if (checkedCount === 0) {
      throw new Error(
        'Chặn đóng gói: Tất cả món trong túi đều báo thiếu (0 hộp thực tế) — không thể đóng gói túi rỗng giao shipper.',
      )
    }
    const slot = targetDay.cold_storage_slots.find((s) => s.id === payload.cold_storage_slot_id)
    if (!slot) throw new Error('Không tìm thấy kệ kho lạnh được chọn.')
    if (slot.used_bags >= slot.capacity_bags) {
      throw new Error(
        `Kệ kho lạnh "${slot.code}" đã đầy sức chứa (${slot.used_bags}/${slot.capacity_bags} túi). Vui lòng chọn kệ khác.`,
      )
    }

    packing.delivery_status = 'PACKED'
    packing.cold_storage_slot_id = payload.cold_storage_slot_id
    packing.packed_by_user_id =
      getCurrentMockSession()?.user.id ?? '01937001-0000-7000-8000-000000000006'
    packing.packed_at = new Date().toISOString()
    slot.used_bags += 1

    saveAllByDate(all)
    syncPackingCompletedToDispatch(packing, slot.code.split('·')[0].trim())
    return
  }
  await apiRequest<void>(`/admin/packings/${payload.order_packing_id}/complete`, {
    method: 'POST',
    body: { cold_storage_slot_id: payload.cold_storage_slot_id },
  })
}
