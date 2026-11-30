import type { AdminDashboardResponse } from './types'

const BASE_DAILY_VOLUMES = [
  { delivery_date: '2026-11-30', label: 'T2 30/11', total_deliveries: 118, total_meals: 248 },
  { delivery_date: '2026-12-01', label: 'T3 01/12', total_deliveries: 124, total_meals: 262 },
  { delivery_date: '2026-12-02', label: 'T4 02/12', total_deliveries: 132, total_meals: 280 },
  { delivery_date: '2026-12-03', label: 'T5 03/12', total_deliveries: 128, total_meals: 274 },
  { delivery_date: '2026-12-04', label: 'T6 04/12', total_deliveries: 136, total_meals: 291 },
]

export const MOCK_DASHBOARD_BY_DATE: Record<string, AdminDashboardResponse> = {
  '2026-11-30': {
    kpi: {
      delivery_date: '2026-11-30',
      plan_status: 'LOCKED',
      total_orders: 118,
      total_revenue_vnd: 48600000,
      aov_vnd: 742000,
      food_cost_pct: 31.8,
      material_waste_pct: 2.1,
      packing_error_pct: 0.6,
      on_time_delivery_pct: 93.5, // Below 95% threshold -> warning badge
      reorder_rate_pct: 44.2,
      support_sla_48h_pct: 92.4,
    },
    daily_volumes: BASE_DAILY_VOLUMES,
    pipeline_stages: [
      { status: 'PLANNED', label: 'Đã chốt kế hoạch', count: 118, total: 118 },
      { status: 'IN_PRODUCTION', label: 'Đã nấu & đạt QC', count: 118, total: 118 },
      { status: 'PACKED', label: 'Đã đóng gói kho lạnh', count: 116, total: 118 },
      { status: 'OUT_FOR_DELIVERY', label: 'Đang giao chặng cuối', count: 14, total: 118 },
      { status: 'DELIVERED', label: 'Giao thành công', count: 101, total: 118 },
      { status: 'FAILED', label: 'Giao thất bại', count: 1, total: 118 },
    ],
    dish_portions: [
      {
        dish_id: '01937103-0000-7000-8000-000000000003',
        dish_name: 'Cá hồi áp chảo sốt chanh dây & hạt diêm mạch',
        meal_slot: 'LUNCH',
        portion_factor: 1.0,
        planned_portions: 68,
        batch_status: 'QC_PASSED',
      },
      {
        dish_id: '01937103-0000-7000-8000-000000000004',
        dish_name: 'Ức gà nướng thảo mộc & khoai lang mật',
        meal_slot: 'DINNER',
        portion_factor: 1.0,
        planned_portions: 74,
        batch_status: 'IN_PROGRESS',
      },
      {
        dish_id: '01937103-0000-7000-8000-000000000005',
        dish_name: 'Bò thăn áp chảo tiêu đen & bông cải xanh',
        meal_slot: 'LUNCH',
        portion_factor: 1.5,
        planned_portions: 36,
        batch_status: 'QC_PASSED',
      },
      {
        dish_id: '01937103-0000-7000-8000-000000000001',
        dish_name: 'Yến mạch qua đêm việt quất & hạt chia',
        meal_slot: 'BREAKFAST',
        portion_factor: 1.0,
        planned_portions: 42,
        batch_status: 'PORTIONED',
      },
      {
        dish_id: '01937103-0000-7000-8000-000000000007',
        dish_name: 'Đậu hũ non áp chảo nấm đông cô & bí đỏ nướng',
        meal_slot: 'DINNER',
        portion_factor: 1.0,
        planned_portions: 28,
        batch_status: 'IN_PROGRESS',
      },
    ],
    material_shortages: [
      {
        ingredient_id: 'ing-01',
        ingredient_name: 'Thăn bò Úc tươi',
        unit: 'kg',
        required_qty: 10.5,
        available_qty: 9.0,
        shortage_qty: 1.5,
        affected_portions: 6,
      },
      {
        ingredient_id: 'ing-02',
        ingredient_name: 'Bông cải xanh Đà Lạt',
        unit: 'kg',
        required_qty: 14.0,
        available_qty: 12.8,
        shortage_qty: 1.2,
        affected_portions: 8,
      },
    ],
    action_items: [
      {
        id: 'act-1',
        title: 'PO-202611-X2-01 nhận thiếu 1,5 kg thăn bò',
        subtitle: 'Cần quyết định mua bù khẩn ngày X−2 hoặc báo bàn đóng gói thiếu hộp để hoàn tiền.',
        severity: 'danger',
        action_label: 'Xử lý PO',
        target_path: '/admin/procurement',
      },
      {
        id: 'act-2',
        title: '3 yêu cầu hoàn tiền chờ duyệt / xử lý lỗi',
        subtitle: 'Kiểm tra tài khoản nhận hoàn và xử lý trong hạn 48 giờ.',
        severity: 'warning',
        action_label: 'Duyệt hoàn tiền',
        target_path: '/admin/refunds',
      },
      {
        id: 'act-3',
        title: '2 vận đơn cần xử lý giao hàng',
        subtitle: 'Kiểm tra đặt lại chuyến và in lại phiếu giao A6.',
        severity: 'warning',
        action_label: 'Xem giao hàng',
        target_path: '/admin/delivery',
      },
      {
        id: 'act-4',
        title: '3 hồ sơ khiếu nại & sự cố đang mở',
        subtitle: 'Xác minh khiếu nại món, thiếu hộp và giao thất bại trong hạn 48 giờ.',
        severity: 'info',
        action_label: 'Hàng đợi hỗ trợ',
        target_path: '/admin/support',
      },
    ],
  },
  '2026-12-01': {
    kpi: {
      delivery_date: '2026-12-01',
      plan_status: 'LOCKED',
      total_orders: 124,
      total_revenue_vnd: 52400000,
      aov_vnd: 765000,
      food_cost_pct: 33.4,
      material_waste_pct: 1.8,
      packing_error_pct: 0.4,
      on_time_delivery_pct: 96.8,
      reorder_rate_pct: 45.6,
      support_sla_48h_pct: 95.0,
    },
    daily_volumes: BASE_DAILY_VOLUMES,
    pipeline_stages: [
      { status: 'PLANNED', label: 'Đã chốt kế hoạch', count: 124, total: 124 },
      { status: 'IN_PRODUCTION', label: 'Đã nấu & đạt QC', count: 92, total: 124 },
      { status: 'PACKED', label: 'Đã đóng gói kho lạnh', count: 64, total: 124 },
      { status: 'OUT_FOR_DELIVERY', label: 'Đang giao chặng cuối', count: 0, total: 124 },
      { status: 'DELIVERED', label: 'Giao thành công', count: 0, total: 124 },
      { status: 'FAILED', label: 'Giao thất bại', count: 0, total: 124 },
    ],
    dish_portions: [
      {
        dish_id: '01937103-0000-7000-8000-000000000003',
        dish_name: 'Cá hồi áp chảo sốt chanh dây & hạt diêm mạch',
        meal_slot: 'LUNCH',
        portion_factor: 1.0,
        planned_portions: 76,
        batch_status: 'QC_PASSED',
      },
      {
        dish_id: '01937103-0000-7000-8000-000000000004',
        dish_name: 'Ức gà nướng thảo mộc & khoai lang mật',
        meal_slot: 'DINNER',
        portion_factor: 1.0,
        planned_portions: 82,
        batch_status: 'IN_PROGRESS',
      },
      {
        dish_id: '01937103-0000-7000-8000-000000000005',
        dish_name: 'Bò thăn áp chảo tiêu đen & bông cải xanh',
        meal_slot: 'LUNCH',
        portion_factor: 1.5,
        planned_portions: 40,
        batch_status: 'PLANNED',
      },
    ],
    material_shortages: [],
    action_items: [
      {
        id: 'act-t3-1',
        title: '2 PO nháp cho ngày giao 04/12 chờ Admin phê duyệt',
        subtitle: 'Đã trừ tồn kho FEFO và làm tròn theo quy cách nhà cung cấp.',
        severity: 'info',
        action_label: 'Xem kế hoạch',
        target_path: '/admin/planning',
      },
    ],
  },
}

export function getMockDashboardForDate(deliveryDate: string): AdminDashboardResponse {
  const exact = MOCK_DASHBOARD_BY_DATE[deliveryDate]
  if (exact) return exact

  // Fallback synthetic snapshot for other weekdays in Topbar selector
  const fallback = MOCK_DASHBOARD_BY_DATE['2026-12-01']
  return {
    ...fallback,
    kpi: {
      ...fallback.kpi,
      delivery_date: deliveryDate,
      plan_status: 'OPEN',
    },
  }
}
