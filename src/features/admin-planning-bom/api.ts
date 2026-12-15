import { getMockTimeline } from '../../shared/admin/mockDates'
import {
  ADMIN_STORAGE_KEYS,
  collectLiveDeliveriesForDate,
  readAdminCatalogIfPresent,
  syncCutoffDeliveriesToOrders,
  syncCutoffPoToProcurement,
  syncCutoffToProductionAndDispatch,
} from '../../shared/admin/mockSync'
import { apiRequest, isMockEnabled, mockDelay } from '../../shared/api/client'
import { addDays, isWeekend, parseIsoDate, toIsoDate } from '../meal-catalog/schedule'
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

/**
 * Add newly placed customer checkout orders for `delivery_date` into OPEN plans
 * so total deliveries, total meals, planned batches, and BOM reflect real orders live.
 */
function enrichOpenPlanWithLiveOrders(
  planResp: PlanningBomResponse,
  delivery_date: string,
): PlanningBomResponse {
  if (planResp.plan.status !== 'OPEN') return planResp

  const liveCheckoutDeliveries = collectLiveDeliveriesForDate(delivery_date).filter(
    (d) => d.is_live_checkout_order,
  )
  if (liveCheckoutDeliveries.length === 0) return planResp

  const extraDeliveries = liveCheckoutDeliveries.length
  const extraMeals = liveCheckoutDeliveries.reduce((sum, d) => sum + d.meals.length, 0)
  const nextBatches = planResp.batches.map((b) => ({ ...b }))

  liveCheckoutDeliveries.forEach((del) => {
    del.meals.forEach((meal) => {
      const normalized = meal.dish_name.trim().toLowerCase()
      const existing = nextBatches.find(
        (b) =>
          (meal.dish_id && b.dish_id === meal.dish_id) ||
          b.dish_name.trim().toLowerCase() === normalized,
      )
      if (existing) {
        existing.planned_portions += 1
      } else {
        nextBatches.push({
          id: `pb-live-${delivery_date}-${nextBatches.length + 1}`,
          delivery_day_plan_id: planResp.plan.id,
          dish_id: meal.dish_id || `dish-live-${nextBatches.length + 1}`,
          dish_name: meal.dish_name,
          meal_slot: meal.meal_slot,
          portion_factor: del.portion_factor,
          planned_portions: 1,
          status: 'PLANNED',
        })
      }
    })
  })

  const baseMeals = Math.max(1, planResp.plan.total_meals)
  const scale = (baseMeals + extraMeals) / baseMeals
  const nextMaterials = planResp.materials.map((m) => {
    if (m.category === 'PACKAGING') {
      const nextNet = m.net_qty + extraMeals
      const nextGross = m.gross_qty + extraMeals
      const nextToBuy = Math.max(0, Math.ceil(nextGross - m.available_stock_qty - m.incoming_qty))
      return { ...m, net_qty: nextNet, gross_qty: nextGross, to_buy_qty: nextToBuy }
    }
    const nextNet = Number((m.net_qty * scale).toFixed(2))
    const nextGross = Number((m.gross_qty * scale).toFixed(2))
    const rawNeeded = Math.max(0, nextGross - m.available_stock_qty - m.incoming_qty)
    const nextToBuy = rawNeeded > 0 ? Math.ceil(rawNeeded * 2) / 2 : 0
    return { ...m, net_qty: nextNet, gross_qty: nextGross, to_buy_qty: nextToBuy }
  })

  return {
    ...planResp,
    plan: {
      ...planResp.plan,
      total_deliveries: planResp.plan.total_deliveries + extraDeliveries,
      total_meals: planResp.plan.total_meals + extraMeals,
    },
    batches: nextBatches,
    materials: nextMaterials,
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
      return enrichOpenPlanWithLiveOrders(reconciled, delivery_date)
    }

    return enrichOpenPlanWithLiveOrders(buildDefaultOpenPlan(delivery_date, plans), delivery_date)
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
    const reconciled = reconcileMissingRecipesWithCatalog(basePlan, plans)

    if (reconciled.plan.status === 'LOCKED' || reconciled.plan.status === 'CLOSED') {
      syncCutoffDeliveriesToOrders(delivery_date, reconciled.plan.id)
      syncCutoffToProductionAndDispatch(delivery_date, reconciled)
      return {
        plan: reconciled.plan,
        idempotent_skipped: true,
        message: `Kế hoạch ngày ${delivery_date} đã khóa sổ — hệ thống không tạo dữ liệu trùng lặp.`,
      }
    }

    if (reconciled.missing_recipe_dishes.length > 0) {
      const names = reconciled.missing_recipe_dishes.map((d) => d.dish_name).join(', ')
      throw new Error(`Chặn tính BOM: Món chưa có công thức định lượng (${names}).`)
    }

    const current = enrichOpenPlanWithLiveOrders(reconciled, delivery_date)
    const nowIso = new Date().toISOString()
    // PO fresh ingredient expected delivery date is X - 2 (before kitchen cooks on X - 1)
    const expectedPoDate = toIsoDate(addDays(parseIsoDate(delivery_date), -2))
    const freshToBuy = current.materials.filter((m) => m.to_buy_qty > 0 && m.category === 'FRESH')
    const estimatedTotal =
      Math.round(freshToBuy.reduce((sum, m) => sum + m.to_buy_qty * 95000, 0)) || 6150000

    const newDraftPo = {
      id: `po-auto-${Date.now()}`,
      po_code: `PO-${delivery_date.replace(/-/g, '').slice(2)}-01`,
      supplier_name: 'Thực phẩm Sạch Việt Sinh',
      delivery_day_plan_id: current.plan.id,
      po_type: 'FRESH' as const,
      status: 'DRAFT' as const,
      expected_date: expectedPoDate,
      item_count: current.materials.filter((m) => m.to_buy_qty > 0).length,
      estimated_total_vnd: estimatedTotal,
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
    const { affectedDeliveries } = syncCutoffDeliveriesToOrders(delivery_date, lockedPlan.plan.id)
    const { createdPackings } = syncCutoffToProductionAndDispatch(delivery_date, lockedPlan)

    return {
      plan: lockedPlan.plan,
      idempotent_skipped: false,
      message: `Đã chốt nhu cầu ngày ${delivery_date}: chuyển ${affectedDeliveries > 0 ? `${affectedDeliveries} lần giao` : 'các lần giao'} sang PLANNED, khởi tạo ${createdPackings > 0 ? `${createdPackings} túi đóng gói & vận đơn` : 'lệnh sản xuất'}, tính BOM, tạo PO nháp (nhận hàng ${expectedPoDate}) và đặt ${lockedPlan.shipment_booked_count} vận đơn.`,
    }
  }

  return apiRequest<ManualCutoffResult>('/admin/planning/cutoff', {
    method: 'POST',
    body: { delivery_date },
  })
}
