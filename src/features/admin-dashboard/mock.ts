import { getMockTimeline } from '../../shared/admin/mockDates'
import { ADMIN_STORAGE_KEYS, readOrSeed } from '../../shared/admin/mockSync'
import { buildSeedAdminRefunds, buildSeedAdminSupportCases } from '../admin-cskh-refund/mock'
import type { AdminRefundRecord, AdminSupportCaseRecord } from '../admin-cskh-refund/types'
import { buildSeedDispatchByDate } from '../admin-delivery-dispatch/mock'
import type { DispatchDeliveryRecord } from '../admin-delivery-dispatch/types'
import { buildSeedPlanningByDate } from '../admin-planning-bom/mock'
import type { PlanningBomResponse } from '../admin-planning-bom/types'
import { buildSeedProcurementData } from '../admin-procurement-inventory/mock'
import type { ProcurementInventoryData } from '../admin-procurement-inventory/types'
import { buildSeedProductionPackingByDate } from '../admin-production-packing/mock'
import type { ProductionPackingData } from '../admin-production-packing/types'
import type {
  AdminDashboardResponse,
  DishPortionSummary,
  MaterialShortageAlert,
  OperationalActionItem,
} from './types'

const VOLUME_PRESETS = [
  { total_deliveries: 118, total_meals: 248 },
  { total_deliveries: 124, total_meals: 262 },
  { total_deliveries: 132, total_meals: 280 },
  { total_deliveries: 128, total_meals: 274 },
  { total_deliveries: 136, total_meals: 291 },
]

export function getMockDashboardForDate(deliveryDate: string): AdminDashboardResponse {
  const tl = getMockTimeline()

  const plans = readOrSeed<Record<string, PlanningBomResponse>>(
    ADMIN_STORAGE_KEYS.planning,
    buildSeedPlanningByDate,
  )
  const procurement = readOrSeed<ProcurementInventoryData>(
    ADMIN_STORAGE_KEYS.procurement,
    buildSeedProcurementData,
  )
  const productionByDate = readOrSeed<Record<string, ProductionPackingData>>(
    ADMIN_STORAGE_KEYS.production,
    buildSeedProductionPackingByDate,
  )
  const dispatchByDate = readOrSeed<Record<string, DispatchDeliveryRecord[]>>(
    ADMIN_STORAGE_KEYS.dispatch,
    buildSeedDispatchByDate,
  )
  const cases = readOrSeed<AdminSupportCaseRecord[]>(
    ADMIN_STORAGE_KEYS.cases,
    buildSeedAdminSupportCases,
  )
  const refunds = readOrSeed<AdminRefundRecord[]>(
    ADMIN_STORAGE_KEYS.refunds,
    buildSeedAdminRefunds,
  )

  const dailyVolumes = tl.dateOptions.map((opt, idx) => {
    const livePlan = plans[opt.value]
    const fallback = VOLUME_PRESETS[idx] ?? VOLUME_PRESETS[0]
    return {
      delivery_date: opt.value,
      label: opt.shortLabel,
      total_deliveries: livePlan?.plan.total_deliveries ?? fallback.total_deliveries,
      total_meals: livePlan?.plan.total_meals ?? fallback.total_meals,
    }
  })

  const planForDate = plans[deliveryDate]
  const prodForDate = productionByDate[deliveryDate]
  const dispatchForDate = dispatchByDate[deliveryDate] ?? []
  const volForDate = dailyVolumes.find((v) => v.delivery_date === deliveryDate)
  const totalDeliveries = planForDate?.plan.total_deliveries ?? volForDate?.total_deliveries ?? 96
  const planStatus = planForDate?.plan.status ?? 'OPEN'

  // Sync dish portions live from Production batches overlaid onto Planning batches
  const prodBatchByDish = new Map(
    (prodForDate?.batches ?? []).map((b) => [b.dish_name.trim().toLowerCase(), b]),
  )
  const dishPortions: DishPortionSummary[] =
    (planForDate?.batches ?? []).length > 0
      ? planForDate!.batches.map((b) => {
          const live = prodBatchByDish.get(b.dish_name.trim().toLowerCase())
          return {
            dish_id: b.dish_id,
            dish_name: b.dish_name,
            meal_slot: b.meal_slot,
            portion_factor: b.portion_factor,
            planned_portions: live?.planned_portions ?? b.planned_portions,
            batch_status: live?.status ?? b.status,
          }
        })
      : (prodForDate?.batches ?? []).map((b) => ({
          dish_id: b.dish_id,
          dish_name: b.dish_name,
          meal_slot: 'LUNCH',
          portion_factor: b.portion_factor,
          planned_portions: b.planned_portions,
          batch_status: b.status,
        }))

  // Compute live material shortages directly from PARTIALLY_RECEIVED POs (exact kg numbers!)
  const partialPos = procurement.purchase_orders.filter((po) => po.status === 'PARTIALLY_RECEIVED')
  const materialShortages: MaterialShortageAlert[] = []
  for (const po of partialPos) {
    for (const item of po.items) {
      const shortage = Number((item.ordered_qty - item.received_qty_total).toFixed(3))
      if (shortage > 0) {
        materialShortages.push({
          ingredient_id: item.ingredient_id,
          ingredient_name: item.ingredient_name,
          unit: item.unit,
          required_qty: item.ordered_qty,
          available_qty: item.received_qty_total,
          shortage_qty: shortage,
          affected_portions: Math.max(1, Math.round(shortage * 4)),
        })
      }
    }
  }

  // Live action items synced with Procurement, Refunds, Dispatch, Support & Planning
  const actionItems: OperationalActionItem[] = []
  for (const po of partialPos) {
    const shortDesc = po.items
      .filter((i) => i.ordered_qty > i.received_qty_total)
      .map(
        (i) =>
          `${Number((i.ordered_qty - i.received_qty_total).toFixed(2))} ${i.unit} ${i.ingredient_name}`,
      )
      .join(', ')
    if (shortDesc) {
      actionItems.push({
        id: `act-po-${po.id}`,
        title: `${po.po_code} nhận thiếu ${shortDesc}`,
        subtitle:
          'Cần quyết định mua bù khẩn ngày X−2 hoặc đóng – nhận thiếu & báo bếp chuyển hoàn tiền.',
        severity: 'danger',
        action_label: 'Xử lý PO',
        target_path: '/admin/procurement',
      })
    }
  }

  const pendingOrFailedRefunds = refunds.filter(
    (r) => r.status === 'PENDING' || r.status === 'FAILED',
  ).length
  if (pendingOrFailedRefunds > 0) {
    actionItems.push({
      id: 'act-refunds',
      title: `${pendingOrFailedRefunds} yêu cầu hoàn tiền chờ Admin duyệt / xử lý lỗi`,
      subtitle: 'Kiểm tra tài khoản nhận hoàn và xử lý trong hạn 48 giờ.',
      severity: 'warning',
      action_label: 'Duyệt hoàn tiền',
      target_path: '/admin/refunds',
    })
  }

  const dispatchIssues = dispatchForDate.filter(
    (r) =>
      !r.tracking_code || Boolean(r.rebooked_from_tracking_code) || r.delivery_status === 'FAILED',
  ).length
  if (dispatchIssues > 0) {
    actionItems.push({
      id: 'act-dispatch',
      title: `${dispatchIssues} vận đơn cần xử lý giao hàng`,
      subtitle: 'Kiểm tra đặt lại chuyến lỗi API, in lại phiếu A6 hoặc xử lý giao thất bại.',
      severity: 'warning',
      action_label: 'Xem giao hàng',
      target_path: '/admin/delivery',
    })
  }

  const openCasesCount = cases.filter((c) => c.status === 'OPEN').length
  if (openCasesCount > 0) {
    actionItems.push({
      id: 'act-support',
      title: `${openCasesCount} hồ sơ khiếu nại & sự cố đang mở`,
      subtitle: 'CSKH xác minh khiếu nại món, thiếu hộp và giao thất bại trong hạn 48 giờ.',
      severity: 'info',
      action_label: 'Hàng đợi hỗ trợ',
      target_path: '/admin/support',
    })
  }

  if (planForDate && planForDate.missing_recipe_dishes.length > 0) {
    actionItems.push({
      id: 'act-missing-recipe',
      title: `${planForDate.missing_recipe_dishes.length} món chưa khai báo công thức BOM`,
      subtitle: 'Cần bổ sung công thức định lượng tại Danh mục trước khi chốt nhu cầu.',
      severity: 'danger',
      action_label: 'Cập nhật công thức',
      target_path: '/admin/catalog',
    })
  }

  const isDayX = deliveryDate === tl.dayX
  const aovVnd = isDayX ? 742000 : 765000
  const estimatedDayRevenueVnd = Math.round((totalDeliveries * aovVnd) / 5)

  const packedCount = isDayX
    ? Math.max(
        totalDeliveries - 2,
        (prodForDate?.packings ?? []).filter((p) => p.delivery_status === 'PACKED').length,
      )
    : planStatus === 'LOCKED'
      ? Math.round(totalDeliveries * 0.5)
      : 0
  const failedCount = dispatchForDate.filter((d) => d.delivery_status === 'FAILED').length
  const outCount = dispatchForDate.filter((d) => d.delivery_status === 'OUT_FOR_DELIVERY').length

  return {
    kpi: {
      delivery_date: deliveryDate,
      plan_status: planStatus,
      total_orders: totalDeliveries,
      total_revenue_vnd: estimatedDayRevenueVnd,
      aov_vnd: aovVnd,
      food_cost_pct: isDayX ? 31.8 : 33.4,
      material_waste_pct: isDayX ? 2.1 : 1.8,
      packing_error_pct: isDayX ? 0.6 : 0.4,
      on_time_delivery_pct: isDayX ? 93.5 : 96.8,
      reorder_rate_pct: isDayX ? 44.2 : 45.6,
      support_sla_48h_pct: isDayX ? 92.4 : 95.0,
    },
    daily_volumes: dailyVolumes,
    pipeline_stages: isDayX
      ? [
          { status: 'PLANNED', label: 'Đã chốt kế hoạch', count: totalDeliveries, total: totalDeliveries },
          {
            status: 'IN_PRODUCTION',
            label: 'Đã nấu & đạt QC',
            count: Math.max(0, totalDeliveries - 1),
            total: totalDeliveries,
          },
          { status: 'PACKED', label: 'Đã đóng gói kho lạnh', count: packedCount, total: totalDeliveries },
          {
            status: 'OUT_FOR_DELIVERY',
            label: 'Đang giao chặng cuối',
            count: Math.max(14, outCount),
            total: totalDeliveries,
          },
          {
            status: 'DELIVERED',
            label: 'Giao thành công',
            count: Math.max(0, totalDeliveries - Math.max(14, outCount) - failedCount - 2),
            total: totalDeliveries,
          },
          { status: 'FAILED', label: 'Giao thất bại', count: failedCount, total: totalDeliveries },
        ]
      : [
          {
            status: 'PLANNED',
            label: 'Đã chốt kế hoạch',
            count: planStatus === 'LOCKED' ? totalDeliveries : 0,
            total: totalDeliveries,
          },
          {
            status: 'IN_PRODUCTION',
            label: 'Đã nấu & đạt QC',
            count: planStatus === 'LOCKED' ? Math.round(totalDeliveries * 0.7) : 0,
            total: totalDeliveries,
          },
          { status: 'PACKED', label: 'Đã đóng gói kho lạnh', count: packedCount, total: totalDeliveries },
          { status: 'OUT_FOR_DELIVERY', label: 'Đang giao chặng cuối', count: 0, total: totalDeliveries },
          { status: 'DELIVERED', label: 'Giao thành công', count: 0, total: totalDeliveries },
          { status: 'FAILED', label: 'Giao thất bại', count: 0, total: totalDeliveries },
        ],
    dish_portions: dishPortions,
    material_shortages: materialShortages,
    action_items: actionItems,
  }
}
