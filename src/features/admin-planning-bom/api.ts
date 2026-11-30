import { ADMIN_STORAGE_KEYS, syncCutoffPoToProcurement } from '../../shared/admin/mockSync'
import { apiRequest, isMockEnabled, mockDelay } from '../../shared/api/client'
import { isWeekend, parseIsoDate } from '../meal-catalog/schedule'
import { buildSeedPlanningByDate } from './mock'
import type { ManualCutoffResult, PlanningBomResponse } from './types'

const PLANNING_STORAGE_KEY = ADMIN_STORAGE_KEYS.planning

function loadMockPlans(): Record<string, PlanningBomResponse> {
  try {
    const raw = window.localStorage.getItem(PLANNING_STORAGE_KEY)
    if (raw) return JSON.parse(raw) as Record<string, PlanningBomResponse>
  } catch {
    // fallback
  }
  const seed = buildSeedPlanningByDate()
  try {
    window.localStorage.setItem(PLANNING_STORAGE_KEY, JSON.stringify(seed))
  } catch {
    // ignore
  }
  return seed
}

function saveMockPlans(plans: Record<string, PlanningBomResponse>): void {
  try {
    window.localStorage.setItem(PLANNING_STORAGE_KEY, JSON.stringify(plans))
  } catch {
    // ignore
  }
}

export async function getPlanningByDate(
  delivery_date: string,
  signal?: AbortSignal,
): Promise<PlanningBomResponse> {
  if (isMockEnabled()) {
    await mockDelay(220, signal)
    const plans = loadMockPlans()
    if (plans[delivery_date]) return plans[delivery_date]

    // Default OPEN plan for other dates
    return {
      plan: {
        id: `plan-${delivery_date}`,
        delivery_date,
        cutoff_at: `${delivery_date}T23:59:00+07:00`,
        total_deliveries: 96,
        total_meals: 204,
        status: 'OPEN',
        locked_at: null,
      },
      shipment_booked_count: 0,
      missing_recipe_dishes: [],
      batches: plans['2026-12-01'].batches,
      materials: plans['2026-12-01'].materials,
      draft_purchase_orders: [],
    }
  }

  return apiRequest<PlanningBomResponse>(
    `/admin/planning?delivery_date=${encodeURIComponent(delivery_date)}`,
    { signal },
  )
}

export async function runManualCutoff(delivery_date: string): Promise<ManualCutoffResult> {
  if (isMockEnabled()) {
    await mockDelay(320)
    if (isWeekend(parseIsoDate(delivery_date))) {
      throw new Error('Không chạy tác vụ chốt nhu cầu cho ngày Thứ Bảy hoặc Chủ Nhật.')
    }

    const plans = loadMockPlans()
    const current = plans[delivery_date]
    if (!current) {
      throw new Error('Không tìm thấy kế hoạch cho ngày giao này.')
    }

    if (current.plan.status === 'LOCKED' || current.plan.status === 'CLOSED') {
      return {
        plan: current.plan,
        idempotent_skipped: true,
        message: `Kế hoạch ngày ${delivery_date} đã khóa sổ — hệ thống không tạo dữ liệu trùng lặp.`,
      }
    }

    if (current.missing_recipe_dishes.length > 0) {
      const names = current.missing_recipe_dishes.map((d) => d.dish_name).join(', ')
      throw new Error(`Chặn tính BOM: Món chưa có công thức định lượng (${names}).`)
    }

    const nowIso = new Date().toISOString()
    const newDraftPo = {
      id: `po-auto-${Date.now()}`,
      po_code: `PO-${delivery_date.replace(/-/g, '').slice(2)}-01`,
      supplier_name: 'Thực phẩm Sạch Việt Sinh',
      delivery_day_plan_id: current.plan.id,
      po_type: 'FRESH' as const,
      status: 'DRAFT' as const,
      expected_date: delivery_date,
      item_count: current.materials.filter((m) => m.to_buy_qty > 0).length,
      estimated_total_vnd: 6150000,
    }
    const lockedPlan: PlanningBomResponse = {
      ...current,
      plan: {
        ...current.plan,
        status: 'LOCKED',
        locked_at: nowIso,
      },
      shipment_booked_count: current.plan.total_deliveries,
      draft_purchase_orders: [newDraftPo],
    }

    plans[delivery_date] = lockedPlan
    saveMockPlans(plans)
    syncCutoffPoToProcurement(newDraftPo, current.materials)

    return {
      plan: lockedPlan.plan,
      idempotent_skipped: false,
      message: `Đã chốt nhu cầu ngày ${delivery_date}: tính BOM, giữ chỗ FEFO, tạo đơn mua hàng nháp, khóa kế hoạch và đặt ${lockedPlan.shipment_booked_count} vận đơn.`,
    }
  }

  return apiRequest<ManualCutoffResult>('/admin/planning/cutoff', {
    method: 'POST',
    body: { delivery_date },
  })
}
