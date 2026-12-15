import { MOCK_ROLES, MOCK_USERS } from '../auth-account/mock'
import { MOCK_ADD_ON_PRODUCTS } from '../cart-checkout/mock'
import { MOCK_CATALOG_ZONES, MOCK_DISHES, MOCK_PACKAGES } from '../meal-catalog/mock'
import { addDays, getMondayOfWeek, toIsoDate } from '../meal-catalog/schedule'
import type { AdminCatalogSystemData, AdminDishItem, AdminWeeklyMenuItem } from './types'

const ROLE_BY_ID = new Map(Object.values(MOCK_ROLES).map((r) => [r.id, r]))

export function buildSeedCatalogSystemData(now: Date = new Date()): AdminCatalogSystemData {
  const dishes: AdminDishItem[] = [
    ...MOCK_DISHES.map((d) => ({
      id: d.id,
      name: d.name,
      kcal: d.kcal,
      protein_g: d.protein_g,
      carb_g: d.carb_g,
      fat_g: d.fat_g,
      shelf_life_days: d.shelf_life_days,
      is_active: d.is_active,
      allergen_names: d.allergens.map((a) => a.name),
      recipe_items: [
        {
          ingredient_id: 'ing-main',
          ingredient_name: 'Nguyên liệu chính (Thịt / Cá / Đậu)',
          unit: 'kg',
          qty_per_portion: 0.16,
        },
        {
          ingredient_id: 'ing-veg',
          ingredient_name: 'Rau củ hữu cơ sơ chế',
          unit: 'kg',
          qty_per_portion: 0.12,
        },
      ],
    })),
    // Edge case dish without recipe_items to test blocking weekly_menu publishing!
    {
      id: 'dish-no-recipe',
      name: 'Salad ức vịt xông khói cam vàng',
      kcal: 460,
      protein_g: 32,
      carb_g: 28,
      fat_g: 18,
      shelf_life_days: 2,
      is_active: true,
      allergen_names: [],
      recipe_items: [],
    },
  ]

  const today = now
  const monday =
    today.getDay() === 0 || today.getDay() === 6
      ? getMondayOfWeek(addDays(today, today.getDay() === 6 ? 2 : 1))
      : getMondayOfWeek(today)
  const weekdays = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu']
  const formatShort = (d: Date) =>
    `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`

  const weekPrefixes = ['Tuần hiện tại', 'Tuần sau', 'Tuần +2', 'Tuần +3', 'Tuần +4 (Bản nháp)']

  const weeklyMenus: AdminWeeklyMenuItem[] = [0, 1, 2, 3, 4].map((wIdx) => {
    const ws = addDays(monday, wIdx * 7)
    const wsIso = toIsoDate(ws)
    const we = addDays(ws, 4)
    return {
      id: `wm-${wIdx + 1}`,
      week_start_date: wsIso,
      week_label: `${weekPrefixes[wIdx]} (${formatShort(ws)} – ${formatShort(we)})`,
      published_at: wIdx < 4 ? `${wsIso}T08:00:00+07:00` : null,
      menu_items: [0, 1, 2, 3, 4].flatMap((dIdx) => {
        const dObj = addDays(ws, dIdx)
        const dIso = toIsoDate(dObj)
        const lunchIdx = (wIdx * 5 + dIdx) % 6
        const dinnerIdx = (lunchIdx + 3) % 6
        return [
          {
            id: `mi-${wsIso}-${dIdx}-b`,
            menu_date: dIso,
            weekday_label: `${weekdays[dIdx]} · ${formatShort(dObj)}`,
            meal_slot: 'BREAKFAST' as const,
            dish_id: dishes[(wIdx + dIdx) % 2].id,
          },
          {
            id: `mi-${wsIso}-${dIdx}-l`,
            menu_date: dIso,
            weekday_label: `${weekdays[dIdx]} · ${formatShort(dObj)}`,
            meal_slot: 'LUNCH' as const,
            dish_id: wIdx === 4 && dIdx === 0 ? 'dish-no-recipe' : dishes[2 + lunchIdx].id,
          },
          {
            id: `mi-${wsIso}-${dIdx}-d`,
            menu_date: dIso,
            weekday_label: `${weekdays[dIdx]} · ${formatShort(dObj)}`,
            meal_slot: 'DINNER' as const,
            dish_id: dishes[2 + dinnerIdx].id,
          },
        ]
      }),
    }
  })

  return {
    packages: MOCK_PACKAGES.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      price: p.price,
      kcal_min: p.kcal_min,
      kcal_max: p.kcal_max,
      portion_factor: p.portion_factor,
      status: p.status,
      meal_slots: p.meal_slots.map((s) => ({
        meal_slot: s.meal_slot,
        dish_count: s.dish_count,
      })),
    })),
    add_on_products: MOCK_ADD_ON_PRODUCTS.map((a) => ({
      id: a.id,
      name: a.name,
      price: a.price,
      is_active: a.is_active,
    })),
    dishes,
    weekly_menus: weeklyMenus,
    delivery_zones: MOCK_CATALOG_ZONES,
    users: MOCK_USERS.map((u) => {
      const role = ROLE_BY_ID.get(u.role_id) ?? MOCK_ROLES.CUSTOMER
      return {
        id: u.id,
        role_code: role.code,
        role_name: role.name,
        email: u.email,
        full_name: u.full_name,
        phone: u.phone,
        status: u.status,
      }
    }),
    system_settings: [
      {
        id: 'set-1',
        setting_key: 'CUTOFF_TIME',
        setting_value: '23:59',
        description: 'Giờ chốt nhu cầu & tính BOM hằng ngày (mốc X−3)',
      },
      {
        id: 'set-2',
        setting_key: 'PREP_LEAD_DAYS',
        setting_value: '3',
        description: 'Số ngày chuẩn bị tối thiểu (ngày giao phải > x + 3)',
      },
      {
        id: 'set-3',
        setting_key: 'BOM_WASTE_PCT',
        setting_value: '3',
        description: 'Tỷ lệ hao hụt cộng thêm khi tính nhu cầu thô BOM (%)',
      },
      {
        id: 'set-4',
        setting_key: 'PAYOUT_MODE',
        setting_value: 'SIMULATED',
        description: 'Chế độ kênh chi hoàn tiền payOS (SIMULATED / LIVE)',
      },
      {
        id: 'set-5',
        setting_key: 'DELIVERY_DATE_LOCK_TIME',
        setting_value: '23:59',
        description: 'Giờ khóa cứng chỉnh sửa ngày giao trong ngày đặt hàng x',
      },
    ],
  }
}
