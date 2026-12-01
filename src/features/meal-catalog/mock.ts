import { addDays, getMondayOfWeek, toIsoDate } from './schedule'
import type {
  Allergen,
  DeliveryZone,
  DishDetail,
  MealCatalogResponse,
  MealSlot,
  PackageDetail,
  WeeklyMenuDetail,
} from './types'

export const MOCK_ALLERGENS: Allergen[] = [
  { id: '01937100-0000-7000-8000-000000000001', name: 'Đậu phộng' },
  { id: '01937100-0000-7000-8000-000000000002', name: 'Hải sản' },
  { id: '01937100-0000-7000-8000-000000000003', name: 'Trứng' },
  { id: '01937100-0000-7000-8000-000000000004', name: 'Sữa & chế phẩm sữa' },
  { id: '01937100-0000-7000-8000-000000000005', name: 'Hạt cây (óc chó, hạnh nhân)' },
  { id: '01937100-0000-7000-8000-000000000006', name: 'Đậu nành' },
]

export const MOCK_CATALOG_ZONES: DeliveryZone[] = [
  {
    id: '01937002-0000-7000-8000-000000000001',
    name: 'Quận 1 — Trung tâm TP.HCM',
    district: 'Quận 1',
    ward: 'Phường Bến Nghé',
    is_active: true,
  },
  {
    id: '01937002-0000-7000-8000-000000000002',
    name: 'Quận 3 — Khu vực nội thành',
    district: 'Quận 3',
    ward: 'Phường Võ Thị Sáu',
    is_active: true,
  },
  {
    id: '01937002-0000-7000-8000-000000000003',
    name: 'Quận Bình Thạnh',
    district: 'Quận Bình Thạnh',
    ward: 'Phường 22',
    is_active: true,
  },
  {
    id: '01937002-0000-7000-8000-000000000004',
    name: 'Quận Phú Nhuận',
    district: 'Quận Phú Nhuận',
    ward: 'Phường 7',
    is_active: true,
  },
  {
    id: '01937002-0000-7000-8000-000000000005',
    name: 'Quận Gò Vấp',
    district: 'Quận Gò Vấp',
    ward: 'Phường 4',
    is_active: true,
  },
  {
    id: '01937002-0000-7000-8000-000000000006',
    name: 'Quận 7 — Phú Mỹ Hưng',
    district: 'Quận 7',
    ward: 'Phường Tân Phong',
    is_active: true,
  },
  {
    id: '01937002-0000-7000-8000-000000000007',
    name: 'TP. Thủ Đức — Thảo Điền',
    district: 'TP. Thủ Đức',
    ward: 'Phường Thảo Điền',
    is_active: true,
  },
  {
    id: '01937002-0000-7000-8000-000000000008',
    name: 'Huyện Cần Giờ (Ngoài phạm vi giao)',
    district: 'Huyện Cần Giờ',
    ward: null,
    is_active: false,
  },
]

export const MOCK_PACKAGES: PackageDetail[] = [
  {
    id: '01937101-0000-7000-8000-000000000003',
    code: 'FIT 3',
    name: 'Gói FIT 3 · Trưa & Tối',
    price: 650000,
    kcal_min: 1100,
    kcal_max: 1200,
    portion_factor: 1.0,
    status: 'ACTIVE',
    meal_slots: [
      {
        id: '01937102-0000-7000-8000-000000000005',
        package_id: '01937101-0000-7000-8000-000000000003',
        meal_slot: 'LUNCH',
        dish_count: 1,
      },
      {
        id: '01937102-0000-7000-8000-000000000006',
        package_id: '01937101-0000-7000-8000-000000000003',
        meal_slot: 'DINNER',
        dish_count: 1,
      },
    ],
    total_meals: 10,
    summary: 'Gói tiêu chuẩn bán chạy nhất, tối ưu cho nhân viên văn phòng bận rộn.',
    badge_label: 'Bán chạy nhất',
    badge_tone: 'brand',
    category: 'LOSE_WEIGHT',
    image_url: '/images/pkg-fit3.jpg',
    is_featured: true,
  },
  {
    id: '01937101-0000-7000-8000-000000000004',
    code: 'FULL',
    name: 'Gói FULL · Sáng, Trưa & Tối',
    price: 825000,
    kcal_min: 1300,
    kcal_max: 1500,
    portion_factor: 1.0,
    status: 'ACTIVE',
    meal_slots: [
      {
        id: '01937102-0000-7000-8000-000000000007',
        package_id: '01937101-0000-7000-8000-000000000004',
        meal_slot: 'BREAKFAST',
        dish_count: 1,
      },
      {
        id: '01937102-0000-7000-8000-000000000008',
        package_id: '01937101-0000-7000-8000-000000000004',
        meal_slot: 'LUNCH',
        dish_count: 1,
      },
      {
        id: '01937102-0000-7000-8000-000000000009',
        package_id: '01937101-0000-7000-8000-000000000004',
        meal_slot: 'DINNER',
        dish_count: 1,
      },
    ],
    total_meals: 15,
    summary: 'Cung cấp trọn vẹn dinh dưỡng cả ngày, phục vụ chế độ ăn sạch dài hạn.',
    badge_label: 'Trọn vẹn 3 bữa',
    badge_tone: 'success',
    category: 'MAINTAIN',
    image_url: '/images/pkg-full.jpg',
    is_featured: true,
  },
  {
    id: '01937101-0000-7000-8000-000000000005',
    code: 'MEAT',
    name: 'Gói MEAT · Tăng đạm 1,5x',
    price: 950000,
    kcal_min: 1500,
    kcal_max: 1700,
    portion_factor: 1.5,
    status: 'ACTIVE',
    meal_slots: [
      {
        id: '01937102-0000-7000-8000-000000000010',
        package_id: '01937101-0000-7000-8000-000000000005',
        meal_slot: 'LUNCH',
        dish_count: 1,
      },
      {
        id: '01937102-0000-7000-8000-000000000011',
        package_id: '01937101-0000-7000-8000-000000000005',
        meal_slot: 'DINNER',
        dish_count: 1,
      },
    ],
    total_meals: 10,
    summary: 'Tăng gấp 1,5 lần định lượng thịt (protein), dành cho người tập luyện tăng cơ.',
    badge_label: 'Tăng cơ 1,5x đạm',
    badge_tone: 'orange',
    category: 'GAIN_MUSCLE',
    image_url: '/images/pkg-meat.jpg',
    is_featured: true,
  },
  {
    id: '01937101-0000-7000-8000-000000000001',
    code: 'FIT 1',
    name: 'Gói FIT 1 · Sáng & Trưa',
    price: 650000,
    kcal_min: 1000,
    kcal_max: 1100,
    portion_factor: 1.0,
    status: 'ACTIVE',
    meal_slots: [
      {
        id: '01937102-0000-7000-8000-000000000001',
        package_id: '01937101-0000-7000-8000-000000000001',
        meal_slot: 'BREAKFAST',
        dish_count: 1,
      },
      {
        id: '01937102-0000-7000-8000-000000000002',
        package_id: '01937101-0000-7000-8000-000000000001',
        meal_slot: 'LUNCH',
        dish_count: 1,
      },
    ],
    total_meals: 10,
    summary: 'Hỗ trợ giảm cân, phù hợp khách hàng giữ thói quen ăn tối cùng gia đình.',
    badge_label: 'Giảm cân',
    badge_tone: 'brand',
    category: 'LOSE_WEIGHT',
    image_url: '/images/hero-meal.jpg',
    is_featured: false,
  },
  {
    id: '01937101-0000-7000-8000-000000000002',
    code: 'FIT 2',
    name: 'Gói FIT 2 · Sáng & Tối',
    price: 650000,
    kcal_min: 1000,
    kcal_max: 1100,
    portion_factor: 1.0,
    status: 'ACTIVE',
    meal_slots: [
      {
        id: '01937102-0000-7000-8000-000000000003',
        package_id: '01937101-0000-7000-8000-000000000002',
        meal_slot: 'BREAKFAST',
        dish_count: 1,
      },
      {
        id: '01937102-0000-7000-8000-000000000004',
        package_id: '01937101-0000-7000-8000-000000000002',
        meal_slot: 'DINNER',
        dish_count: 1,
      },
    ],
    total_meals: 10,
    summary: 'Hỗ trợ giảm cân, phù hợp nhân viên văn phòng thường ăn trưa cùng đồng nghiệp.',
    badge_label: 'Giảm cân',
    badge_tone: 'brand',
    category: 'LOSE_WEIGHT',
    image_url: '/images/pkg-fit3.jpg',
    is_featured: false,
  },
  {
    id: '01937101-0000-7000-8000-000000000006',
    code: 'MEAT-S',
    name: 'Gói MEAT-S · Sáng, Trưa & Tối (1,5x)',
    price: 1225000,
    kcal_min: 1800,
    kcal_max: 2100,
    portion_factor: 1.5,
    status: 'ACTIVE',
    meal_slots: [
      {
        id: '01937102-0000-7000-8000-000000000012',
        package_id: '01937101-0000-7000-8000-000000000006',
        meal_slot: 'BREAKFAST',
        dish_count: 1,
      },
      {
        id: '01937102-0000-7000-8000-000000000013',
        package_id: '01937101-0000-7000-8000-000000000006',
        meal_slot: 'LUNCH',
        dish_count: 1,
      },
      {
        id: '01937102-0000-7000-8000-000000000014',
        package_id: '01937101-0000-7000-8000-000000000006',
        meal_slot: 'DINNER',
        dish_count: 1,
      },
    ],
    total_meals: 15,
    summary: 'Gói MEAT nâng cấp bổ sung thêm bữa sáng giàu năng lượng cho lịch tập cường độ cao.',
    badge_label: 'Tăng cơ nâng cao',
    badge_tone: 'orange',
    category: 'GAIN_MUSCLE',
    image_url: '/images/pkg-meat.jpg',
    is_featured: false,
  },
  {
    id: '01937101-0000-7000-8000-000000000007',
    code: 'SLIM',
    name: 'Gói SLIM · Siết cân Low-carb',
    price: 600000,
    kcal_min: 800,
    kcal_max: 950,
    portion_factor: 1.0,
    status: 'ACTIVE',
    meal_slots: [
      {
        id: '01937102-0000-7000-8000-000000000015',
        package_id: '01937101-0000-7000-8000-000000000007',
        meal_slot: 'LUNCH',
        dish_count: 1,
      },
      {
        id: '01937102-0000-7000-8000-000000000016',
        package_id: '01937101-0000-7000-8000-000000000007',
        meal_slot: 'DINNER',
        dish_count: 1,
      },
    ],
    total_meals: 10,
    summary: 'Tăng gấp đôi khẩu phần rau xanh, cắt giảm tinh bột hỗ trợ siết cân nhanh và nhẹ bụng.',
    badge_label: 'Siết cân',
    badge_tone: 'info',
    category: 'LOSE_WEIGHT',
    image_url: '/images/pkg-slim.jpg',
    is_featured: false,
  },
  {
    id: '01937101-0000-7000-8000-000000000008',
    code: 'CHAY',
    name: 'Gói CHAY · Thuần chay cân bằng',
    price: 650000,
    kcal_min: 1000,
    kcal_max: 1200,
    portion_factor: 1.0,
    status: 'ACTIVE',
    meal_slots: [
      {
        id: '01937102-0000-7000-8000-000000000017',
        package_id: '01937101-0000-7000-8000-000000000008',
        meal_slot: 'LUNCH',
        dish_count: 1,
      },
      {
        id: '01937102-0000-7000-8000-000000000018',
        package_id: '01937101-0000-7000-8000-000000000008',
        meal_slot: 'DINNER',
        dish_count: 1,
      },
    ],
    total_meals: 10,
    summary: 'Thực đơn thuần chay riêng biệt (2 suất/ngày), đảm bảo cân bằng đạm thực vật.',
    badge_label: 'Thuần chay',
    badge_tone: 'success',
    category: 'VEGAN',
    image_url: '/images/pkg-chay.jpg',
    is_featured: false,
  },
  {
    id: '01937101-0000-7000-8000-000000000009',
    code: 'LUNCH',
    name: 'Gói LUNCH · Bữa trưa văn phòng',
    price: 375000,
    kcal_min: 500,
    kcal_max: 650,
    portion_factor: 1.0,
    status: 'ACTIVE',
    meal_slots: [
      {
        id: '01937102-0000-7000-8000-000000000019',
        package_id: '01937101-0000-7000-8000-000000000009',
        meal_slot: 'LUNCH',
        dish_count: 1,
      },
    ],
    total_meals: 5,
    summary: 'Phục vụ 1 bữa trưa chất lượng mỗi ngày làm việc trong tuần cho giới văn phòng.',
    badge_label: 'Gọn nhẹ 1 bữa',
    badge_tone: 'neutral',
    category: 'MAINTAIN',
    image_url: '/images/pkg-slim.jpg',
    is_featured: false,
  },
]

export const MOCK_DISHES: DishDetail[] = [
  {
    id: '01937103-0000-7000-8000-000000000001',
    name: 'Yến mạch qua đêm việt quất & hạt chia',
    kcal: 360,
    protein_g: 18,
    carb_g: 46,
    fat_g: 11,
    shelf_life_days: 3,
    is_active: true,
    allergens: [MOCK_ALLERGENS[3], MOCK_ALLERGENS[4]],
    image_url: '/images/pkg-full.jpg',
    description: 'Yến mạch nguyên cám ngâm sữa hạnh nhân ít đường, việt quất tươi và hạt chia hữu cơ.',
    tags: ['Bữa sáng', 'Giàu chất xơ'],
  },
  {
    id: '01937103-0000-7000-8000-000000000002',
    name: 'Bánh mì nguyên cám bơ nghiền & trứng chần',
    kcal: 390,
    protein_g: 21,
    carb_g: 38,
    fat_g: 16,
    shelf_life_days: 2,
    is_active: true,
    allergens: [MOCK_ALLERGENS[2]],
    image_url: '/images/hero-meal.jpg',
    description: 'Bánh mì sourdough nguyên cám nướng nhẹ, bơ Hass tươi và trứng gà ta chần lòng đào.',
    tags: ['Bữa sáng', 'Ít đường'],
  },
  {
    id: '01937103-0000-7000-8000-000000000003',
    name: 'Cá hồi áp chảo sốt chanh dây & hạt diêm mạch',
    kcal: 540,
    protein_g: 42,
    carb_g: 48,
    fat_g: 16,
    shelf_life_days: 3,
    is_active: true,
    allergens: [MOCK_ALLERGENS[1]],
    image_url: '/images/hero-meal.jpg',
    description: 'Phi lê cá hồi Na Uy áp chảo da giòn, diêm mạch 3 màu, bơ tươi và rau củ nướng thảo mộc.',
    tags: ['Giàu Omega-3', 'Ít tinh bột xấu'],
  },
  {
    id: '01937103-0000-7000-8000-000000000004',
    name: 'Ức gà nướng thảo mộc & khoai lang mật',
    kcal: 495,
    protein_g: 44,
    carb_g: 45,
    fat_g: 12,
    shelf_life_days: 3,
    is_active: true,
    allergens: [],
    image_url: '/images/pkg-fit3.jpg',
    description: 'Ức gà ướp hương thảo áp chảo mềm ẩm, khoai lang mật nướng và đậu que xanh hấp giòn.',
    tags: ['Không chất dị ứng', 'Giàu đạm'],
  },
  {
    id: '01937103-0000-7000-8000-000000000005',
    name: 'Bò thăn áp chảo tiêu đen & bông cải xanh',
    kcal: 585,
    protein_g: 48,
    carb_g: 42,
    fat_g: 19,
    shelf_life_days: 3,
    is_active: true,
    allergens: [MOCK_ALLERGENS[2]],
    image_url: '/images/pkg-meat.jpg',
    description: 'Thăn bò Úc áp chảo chín vừa, trứng lòng đào, bông cải xanh nướng xém và khoai bi.',
    tags: ['Tăng cơ', 'Đạm cao'],
  },
  {
    id: '01937103-0000-7000-8000-000000000006',
    name: 'Tôm sú nướng chanh thảo mộc & salad rau chân vịt',
    kcal: 410,
    protein_g: 36,
    carb_g: 24,
    fat_g: 15,
    shelf_life_days: 2,
    is_active: true,
    allergens: [MOCK_ALLERGENS[1]],
    image_url: '/images/pkg-slim.jpg',
    description: 'Tôm sú tươi nướng chanh, gấp đôi rau chân vịt non, đậu nành Nhật và sốt mè rang nhẹ.',
    tags: ['Low-carb', 'Siết cân'],
  },
  {
    id: '01937103-0000-7000-8000-000000000007',
    name: 'Đậu hũ non áp chảo nấm đông cô & bí đỏ nướng',
    kcal: 430,
    protein_g: 24,
    carb_g: 52,
    fat_g: 13,
    shelf_life_days: 3,
    is_active: true,
    allergens: [MOCK_ALLERGENS[5]],
    image_url: '/images/pkg-chay.jpg',
    description: 'Đậu hũ hữu cơ áp chảo vàng, nấm đông cô xào dầu ô liu, gạo lứt đỏ và cải thìa hấp.',
    tags: ['Thuần chay', 'Đạm thực vật'],
  },
  {
    id: '01937103-0000-7000-8000-000000000008',
    name: 'Gà xé sốt đậu phộng nhẹ & gạo lứt tím',
    kcal: 510,
    protein_g: 39,
    carb_g: 50,
    fat_g: 15,
    shelf_life_days: 3,
    is_active: true,
    allergens: [MOCK_ALLERGENS[0]],
    image_url: '/images/pkg-fit3.jpg',
    description: 'Ức gà hấp xé sợi trộn sốt bơ đậu phộng ít béo, gạo lứt tím dẻo và cà chua bi hữu cơ.',
    tags: ['Cân bằng', 'Có đậu phộng'],
  },
]

const WEEKDAY_LABELS = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu']

export function buildWeeklyMenus(): WeeklyMenuDetail[] {
  const today = new Date()
  const currentMonday =
    today.getDay() === 0 || today.getDay() === 6
      ? getMondayOfWeek(addDays(today, today.getDay() === 6 ? 2 : 1))
      : getMondayOfWeek(today)

  const weekSpecs: { offset: number; prefix: string }[] = [
    { offset: 0, prefix: 'Tuần hiện tại' },
    { offset: 1, prefix: 'Tuần sau' },
    { offset: 2, prefix: 'Tuần +2' },
    { offset: 3, prefix: 'Tuần +3' },
  ]

  return weekSpecs.map(({ offset, prefix }, idx) => {
    const weekStart = addDays(currentMonday, offset * 7)
    const weekStartIso = toIsoDate(weekStart)
    const weekEnd = addDays(weekStart, 4)

    const formatShort = (d: Date) =>
      `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`

    const weekTitle = `${prefix} (${formatShort(weekStart)} – ${formatShort(weekEnd)})`

    const days = [0, 1, 2, 3, 4].map((dayOffset) => {
      const menuDate = addDays(weekStart, dayOffset)
      const menuDateIso = toIsoDate(menuDate)
      const lunchIdx = (idx * 5 + dayOffset) % 6
      const dinnerIdx = (lunchIdx + 3) % 6

      const breakfastDish = MOCK_DISHES[(idx + dayOffset) % 2]
      const lunchDish = MOCK_DISHES[2 + lunchIdx]
      const dinnerDish = MOCK_DISHES[2 + dinnerIdx]

      const items: { id: string; meal_slot: MealSlot; dish: DishDetail }[] = [
        {
          id: `mi-${idx}-${dayOffset}-b`,
          meal_slot: 'BREAKFAST',
          dish: breakfastDish,
        },
        {
          id: `mi-${idx}-${dayOffset}-l`,
          meal_slot: 'LUNCH',
          dish: lunchDish,
        },
        {
          id: `mi-${idx}-${dayOffset}-d`,
          meal_slot: 'DINNER',
          dish: dinnerDish,
        },
      ]

      return {
        menu_date: menuDateIso,
        weekday_label: `${WEEKDAY_LABELS[dayOffset]} · ${formatShort(menuDate)}`,
        items,
      }
    })

    return {
      id: `01937104-0000-7000-8000-00000000000${idx + 1}`,
      week_start_date: weekStartIso,
      published_at: `${weekStartIso}T08:00:00+07:00`,
      week_label: weekTitle,
      days,
    }
  })
}

export function buildMockCatalog(): MealCatalogResponse {
  return {
    packages: MOCK_PACKAGES,
    weekly_menus: buildWeeklyMenus(),
    allergens: MOCK_ALLERGENS,
    delivery_zones: MOCK_CATALOG_ZONES,
  }
}
