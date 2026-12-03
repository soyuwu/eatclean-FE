import { getMockTimeline } from '../../shared/admin/mockDates'
import {
  ADMIN_STORAGE_KEYS,
  readAdminCatalogIfPresent,
  syncCutoffPoToProcurement,
} from '../../shared/admin/mockSync'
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

function buildDefaultOpenPlan(
  delivery_date: string,
  plans: Record<string, PlanningBomResponse>,
): PlanningBomResponse {
  const seed = buildSeedPlanningByDate()
  const templateKey = getMockTimeline().dayXPlus1
  const template = plans[templateKey] ?? seed[templateKey] ?? Object.values(seed)[0]
  const planId = `plan-${delivery_date}`
  return {
    plan: {
      id: planId,
      delivery_date,
      cutoff_at: `${delivery_date}T23:59:00+07:00`,
      total_deliveries: 96,
      total_meals: 204,
      status: 'OPEN',
      locked_at: null,
    },
    shipment_booked_count: 0,
    missing_recipe_dishes: [],
    batches: template.batches.map((b, idx) => ({
      ...b,
      id: `pb-${delivery_date}-${idx + 1}`,
      delivery_day_plan_id: planId,
    })),
    materials: template.materials.map((m, idx) => ({
      ...m,
      id: `mat-${delivery_date}-${idx + 1}`,
      delivery_day_plan_id: planId,
    })),
    draft_purchase_orders: [],
  }
}

/**
 * Re-evaluate missing_recipe_dishes against the live F13 Admin Catalog dishes
 * so adding recipe_items in /admin/catalog immediately unlocks BOM calculation.
 */
function reconcileMissingRecipesWithCatalog(
  planResp: PlanningBomResponse,
  plans: Record<string, PlanningBomResponse>,
): PlanningBomResponse {
  if (planResp.missing_recipe_dishes.length === 0) return planResp
  const adminCatalog = readAdminCatalogIfPresent()
  if (!adminCatalog) return planResp

  const dishById = new Map(adminCatalog.dishes.map((d) => [d.id, d]))
  const dishByName = new Map(adminCatalog.dishes.map((d) => [d.name.trim().toLowerCase(), d]))

  const remainingMissing = planResp.missing_recipe_dishes.filter((item) => {
    const normalizedId = item.dish_id === 'dish-missing-01' ? 'dish-no-recipe' : item.dish_id
    const matched =
      dishById.get(normalizedId) ?? dishByName.get(item.dish_name.trim().toLowerCase())
    if (!matched) return true
    return matched.recipe_items.length === 0
  })

  if (remainingMissing.length === planResp.missing_recipe_dishes.length) {
    return planResp
  }

  let materials = planResp.materials
  if (remainingMissing.length === 0 && materials.length === 0) {
    const seed = buildSeedPlanningByDate()
    const templateKey = getMockTimeline().dayXPlus1
    const template = plans[templateKey] ?? seed[templateKey] ?? Object.values(seed)[0]
    materials = template.materials.map((m, idx) => ({
      ...m,
      id: `mat-rec-${planResp.plan.delivery_date}-${idx + 1}`,
      delivery_day_plan_id: planResp.plan.id,
    }))
  }

  return {
    ...planResp,
    missing_recipe_dishes: remainingMissing,
    materials,
  }
}

export async function getPlanningByDate(
  delivery_date: string,
  signal?: AbortSignal,
): Promise<PlanningBomResponse> {
  if (isMockEnabled()) {
    await mockDelay(220, signal)
    const plans = loadMockPlans()
    if (plans[delivery_date]) {
      const reconciled = reconcileMissingRecipesWithCatalog(plans[delivery_date], plans)
      if (reconciled !== plans[delivery_date]) {
        plans[delivery_date] = reconciled
        saveMockPlans(plans)
      }
      return reconciled
    }

    return buildDefaultOpenPlan(delivery_date, plans)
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
    const basePlan = plans[delivery_date] ?? buildDefaultOpenPlan(delivery_date, plans)
    const current = reconcileMissingRecipesWithCatalog(basePlan, plans)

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
