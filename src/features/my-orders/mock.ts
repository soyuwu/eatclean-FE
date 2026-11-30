import {
  addBusinessDays,
  addDays,
  buildFiveDaySchedule,
  getMinSelectableDeliveryDate,
  isWeekend,
  parseIsoDate,
  toIsoDate,
} from '../meal-catalog/schedule'
import type { CustomerOrderDetail } from './types'

export function buildSeedCustomerOrders(): CustomerOrderDetail[] {
  const now = new Date()
  const todayIso = now.toISOString()

  // Order 1: Placed TODAY (before 23:59 of order date x -> customer can adjust delivery dates)
  const minStart = toIsoDate(getMinSelectableDeliveryDate(now))
  const todayOrderSchedule = buildFiveDaySchedule(minStart, [])

  const order1: CustomerOrderDetail = {
    order: {
      id: '01937400-0000-7000-8000-000000000001',
      order_code: 'EC-261128-0042',
      customer_profile_id: '01937003-0000-7000-8000-000000000001',
      package_id: '01937101-0000-7000-8000-000000000003',
      package_price: 650000,
      ship_to_name: 'Nguyễn Minh Anh',
      ship_to_phone: '0901234561',
      ship_to_address: '12 Nguyễn Văn Bảo, Phường 4, Quận Gò Vấp, TP.HCM',
      delivery_zone_id: '01937002-0000-7000-8000-000000000005',
      custom_count: 1,
      allergen_confirmed_at: null,
      status: 'CONFIRMED',
      placed_at: todayIso,
      confirmed_at: todayIso,
      rescheduled_at: null,
    },
    package_code: 'FIT 3',
    package_name: 'Gói FIT 3 · Trưa & Tối',
    total_paid_amount: 760000,
    payment: {
      status: 'PAID',
      amount: 760000,
      paid_at: todayIso,
      transaction_ref: 'PAYOS-TX-26112842',
    },
    deliveries: todayOrderSchedule.map((day) => ({
      id: `01937401-0000-7000-8000-00000000000${day.day_sequence}`,
      order_id: '01937400-0000-7000-8000-000000000001',
      delivery_day_plan_id: null,
      delivery_code: `EC-261128-0042-${day.day_sequence}`,
      day_sequence: day.day_sequence,
      delivery_date: day.delivery_date,
      original_delivery_date: day.delivery_date,
      delivery_fee: 22000,
      status: 'SCHEDULED',
      shipment: null,
      review: null,
      meals: [
        {
          id: `m-o1-${day.day_sequence}-l`,
          meal_slot: 'LUNCH',
          dish_name: 'Cá hồi áp chảo sốt chanh dây & hạt diêm mạch',
          kcal: 540,
        },
        {
          id: `m-o1-${day.day_sequence}-d`,
          meal_slot: 'DINNER',
          dish_name: 'Ức gà nướng thảo mộc & khoai lang mật',
          kcal: 495,
        },
      ],
    })),
  }

  // Order 1B: Active IN_FULFILLMENT with Day 1 DELIVERED on previous business day (no open complaint -> ready to test C6 complaint!)
  const s1Date = addBusinessDays(now, -1)
  const s2Date = addBusinessDays(now, 0)
  const s3Date = addBusinessDays(s2Date, 1)
  const s4Date = addBusinessDays(s2Date, 2)
  const s5Date = addBusinessDays(s2Date, 3)
  const order1bPlacedAt = addBusinessDays(s1Date, -4)
  const s1 = toIsoDate(s1Date)
  const s2 = toIsoDate(s2Date)
  const s3 = toIsoDate(s3Date)
  const s4 = toIsoDate(s4Date)
  const s5 = toIsoDate(s5Date)

  const order1b: CustomerOrderDetail = {
    order: {
      id: '01937400-0000-7000-8000-000000000004',
      order_code: 'EC-261124-0031',
      customer_profile_id: '01937003-0000-7000-8000-000000000001',
      package_id: '01937101-0000-7000-8000-000000000007',
      package_price: 600000,
      ship_to_name: 'Nguyễn Minh Anh',
      ship_to_phone: '0901234561',
      ship_to_address: '12 Nguyễn Văn Bảo, Phường 4, Quận Gò Vấp, TP.HCM',
      delivery_zone_id: '01937002-0000-7000-8000-000000000005',
      custom_count: 0,
      allergen_confirmed_at: null,
      status: 'IN_FULFILLMENT',
      placed_at: order1bPlacedAt.toISOString(),
      confirmed_at: order1bPlacedAt.toISOString(),
      rescheduled_at: null,
    },
    package_code: 'SLIM',
    package_name: 'Gói SLIM · Siết cân Low-carb',
    total_paid_amount: 710000,
    payment: {
      status: 'PAID',
      amount: 710000,
      paid_at: order1bPlacedAt.toISOString(),
      transaction_ref: 'PAYOS-TX-26112431',
    },
    deliveries: [
      {
        id: '01937408-0000-7000-8000-000000000001',
        order_id: '01937400-0000-7000-8000-000000000004',
        delivery_day_plan_id: '01937502-0000-7000-8000-000000000001',
        delivery_code: 'EC-261124-0031-1',
        day_sequence: 1,
        delivery_date: s1,
        original_delivery_date: s1,
        delivery_fee: 22000,
        status: 'DELIVERED',
        shipment: {
          id: '01937409-0000-7000-8000-000000000001',
          order_delivery_id: '01937408-0000-7000-8000-000000000001',
          carrier_id: '01937404-0000-7000-8000-000000000001',
          carrier_code: 'AHAMOVE',
          carrier_name: 'Ahamove',
          tracking_code: 'AHM-2611-6401',
          fee: 22000,
          is_simulated: true,
          is_active: 1,
          status: 'DELIVERED',
          booked_at: order1bPlacedAt.toISOString(),
        },
        review: null,
        meals: [
          {
            id: 'm-o4-1-l',
            meal_slot: 'LUNCH',
            dish_name: 'Tôm sú nướng chanh thảo mộc & salad rau chân vịt',
            kcal: 410,
          },
          {
            id: 'm-o4-1-d',
            meal_slot: 'DINNER',
            dish_name: 'Ức gà nướng thảo mộc & khoai lang mật',
            kcal: 495,
          },
        ],
      },
      {
        id: '01937408-0000-7000-8000-000000000002',
        order_id: '01937400-0000-7000-8000-000000000004',
        delivery_day_plan_id: '01937502-0000-7000-8000-000000000002',
        delivery_code: 'EC-261124-0031-2',
        day_sequence: 2,
        delivery_date: s2,
        original_delivery_date: s2,
        delivery_fee: 22000,
        status: isWeekend(now) ? 'PACKED' : 'OUT_FOR_DELIVERY',
        shipment: {
          id: '01937409-0000-7000-8000-000000000002',
          order_delivery_id: '01937408-0000-7000-8000-000000000002',
          carrier_id: '01937404-0000-7000-8000-000000000002',
          carrier_code: 'GRAB_EXPRESS',
          carrier_name: 'GrabExpress',
          tracking_code: 'GRB-2611-6402',
          fee: 22000,
          is_simulated: true,
          is_active: 1,
          status: isWeekend(now) ? 'BOOKED' : 'IN_TRANSIT',
          booked_at: order1bPlacedAt.toISOString(),
        },
        review: null,
        meals: [
          {
            id: 'm-o4-2-l',
            meal_slot: 'LUNCH',
            dish_name: 'Cá hồi áp chảo sốt chanh dây & hạt diêm mạch',
            kcal: 540,
          },
          {
            id: 'm-o4-2-d',
            meal_slot: 'DINNER',
            dish_name: 'Đậu hũ non áp chảo nấm đông cô & bí đỏ nướng',
            kcal: 430,
          },
        ],
      },
      ...([3, 4, 5] as const).map((seq, idx) => {
        const dateStr = [s3, s4, s5][idx]
        return {
          id: `01937408-0000-7000-8000-00000000000${seq}`,
          order_id: '01937400-0000-7000-8000-000000000004',
          delivery_day_plan_id: null,
          delivery_code: `EC-261124-0031-${seq}`,
          day_sequence: seq,
          delivery_date: dateStr,
          original_delivery_date: dateStr,
          delivery_fee: 22000,
          status: (seq === 3 ? 'PLANNED' : 'SCHEDULED') as 'PLANNED' | 'SCHEDULED',
          shipment: null,
          review: null,
          meals: [
            {
              id: `m-o4-${seq}-l`,
              meal_slot: 'LUNCH' as const,
              dish_name: 'Ức gà nướng thảo mộc & khoai lang mật',
              kcal: 495,
            },
            {
              id: `m-o4-${seq}-d`,
              meal_slot: 'DINNER' as const,
              dish_name: 'Tôm sú nướng chanh thảo mộc & salad rau chân vịt',
              kcal: 410,
            },
          ],
        }
      }),
    ],
  }

  // Order 2: Placed > 1 week ago (past 23:59 of order date x -> schedule LOCKED, IN_FULFILLMENT, strictly Mon–Fri)
  const d1Date = addBusinessDays(now, -2) // Delivered 2 business days ago (has seed OPEN complaint KN-2611-0007)
  const d2Date = addBusinessDays(now, -1) // Failed 1 business day ago (carrier fault)
  const d3Date = addBusinessDays(now, 0) // Current/next business day
  const d4Date = addBusinessDays(d3Date, 1) // Next business day + 1
  const d5Date = addBusinessDays(d3Date, 2) // Next business day + 2
  const placed8DaysAgo = addBusinessDays(d1Date, -4)
  const d1 = toIsoDate(d1Date)
  const d2 = toIsoDate(d2Date)
  const d3 = toIsoDate(d3Date)
  const d4 = toIsoDate(d4Date)
  const d5 = toIsoDate(d5Date)

  const order2: CustomerOrderDetail = {
    order: {
      id: '01937400-0000-7000-8000-000000000002',
      order_code: 'EC-261120-0019',
      customer_profile_id: '01937003-0000-7000-8000-000000000001',
      package_id: '01937101-0000-7000-8000-000000000004',
      package_price: 825000,
      ship_to_name: 'Nguyễn Minh Anh',
      ship_to_phone: '0901234561',
      ship_to_address: 'Tầng 12, 65 Lê Lợi, Phường Bến Nghé, Quận 1, TP.HCM',
      delivery_zone_id: '01937002-0000-7000-8000-000000000001',
      custom_count: 2,
      allergen_confirmed_at: null,
      status: 'IN_FULFILLMENT',
      placed_at: placed8DaysAgo.toISOString(),
      confirmed_at: placed8DaysAgo.toISOString(),
      rescheduled_at: null,
    },
    package_code: 'FULL',
    package_name: 'Gói FULL · Sáng, Trưa & Tối',
    total_paid_amount: 915000,
    payment: {
      status: 'PAID',
      amount: 915000,
      paid_at: placed8DaysAgo.toISOString(),
      transaction_ref: 'PAYOS-TX-26112019',
    },
    deliveries: [
      {
        id: '01937402-0000-7000-8000-000000000001',
        order_id: '01937400-0000-7000-8000-000000000002',
        delivery_day_plan_id: '01937500-0000-7000-8000-000000000001',
        delivery_code: 'EC-261120-0019-1',
        day_sequence: 1,
        delivery_date: d1,
        original_delivery_date: d1,
        delivery_fee: 18000,
        status: 'DELIVERED',
        shipment: {
          id: '01937403-0000-7000-8000-000000000001',
          order_delivery_id: '01937402-0000-7000-8000-000000000001',
          carrier_id: '01937404-0000-7000-8000-000000000001',
          carrier_code: 'AHAMOVE',
          carrier_name: 'Ahamove',
          tracking_code: 'AHM-2611-3902',
          fee: 18000,
          is_simulated: true,
          is_active: 1,
          status: 'DELIVERED',
          booked_at: placed8DaysAgo.toISOString(),
        },
        review: null,
        meals: [
          {
            id: 'm-o2-1-b',
            meal_slot: 'BREAKFAST',
            dish_name: 'Yến mạch qua đêm việt quất & hạt chia',
            kcal: 360,
          },
          {
            id: 'm-o2-1-l',
            meal_slot: 'LUNCH',
            dish_name: 'Cá hồi áp chảo sốt chanh dây & hạt diêm mạch',
            kcal: 540,
          },
          {
            id: 'm-o2-1-d',
            meal_slot: 'DINNER',
            dish_name: 'Tôm sú nướng chanh thảo mộc & salad rau chân vịt',
            kcal: 410,
          },
        ],
      },
      {
        id: '01937402-0000-7000-8000-000000000002',
        order_id: '01937400-0000-7000-8000-000000000002',
        delivery_day_plan_id: '01937500-0000-7000-8000-000000000002',
        delivery_code: 'EC-261120-0019-2',
        day_sequence: 2,
        delivery_date: d2,
        original_delivery_date: d2,
        delivery_fee: 18000,
        status: 'FAILED',
        support_note: 'Lỗi đơn vị vận chuyển — CSKH đã mở hoàn tiền 183.000 ₫ (gồm phí giao).',
        shipment: {
          id: '01937403-0000-7000-8000-000000000002',
          order_delivery_id: '01937402-0000-7000-8000-000000000002',
          carrier_id: '01937404-0000-7000-8000-000000000001',
          carrier_code: 'AHAMOVE',
          carrier_name: 'Ahamove',
          tracking_code: 'AHM-2611-4109',
          fee: 18000,
          is_simulated: true,
          is_active: null,
          status: 'FAILED',
          booked_at: placed8DaysAgo.toISOString(),
        },
        review: null,
        meals: [
          {
            id: 'm-o2-2-b',
            meal_slot: 'BREAKFAST',
            dish_name: 'Bánh mì nguyên cám bơ nghiền & trứng chần',
            kcal: 390,
          },
          {
            id: 'm-o2-2-l',
            meal_slot: 'LUNCH',
            dish_name: 'Ức gà nướng thảo mộc & khoai lang mật',
            kcal: 495,
          },
          {
            id: 'm-o2-2-d',
            meal_slot: 'DINNER',
            dish_name: 'Đậu hũ non áp chảo nấm đông cô & bí đỏ nướng',
            kcal: 430,
          },
        ],
      },
      {
        id: '01937402-0000-7000-8000-000000000003',
        order_id: '01937400-0000-7000-8000-000000000002',
        delivery_day_plan_id: '01937500-0000-7000-8000-000000000003',
        delivery_code: 'EC-261120-0019-3',
        day_sequence: 3,
        delivery_date: d3,
        original_delivery_date: d3,
        delivery_fee: 18000,
        status: isWeekend(now) ? 'PACKED' : 'OUT_FOR_DELIVERY',
        shipment: {
          id: '01937403-0000-7000-8000-000000000003',
          order_delivery_id: '01937402-0000-7000-8000-000000000003',
          carrier_id: '01937404-0000-7000-8000-000000000001',
          carrier_code: 'AHAMOVE',
          carrier_name: 'Ahamove',
          tracking_code: 'AHM-2611-5624',
          fee: 18000,
          is_simulated: true,
          is_active: 1,
          status: isWeekend(now) ? 'BOOKED' : 'IN_TRANSIT',
          booked_at: placed8DaysAgo.toISOString(),
        },
        review: null,
        meals: [
          {
            id: 'm-o2-3-b',
            meal_slot: 'BREAKFAST',
            dish_name: 'Yến mạch qua đêm việt quất & hạt chia',
            kcal: 360,
          },
          {
            id: 'm-o2-3-l',
            meal_slot: 'LUNCH',
            dish_name: 'Bò thăn áp chảo tiêu đen & bông cải xanh',
            kcal: 585,
          },
          {
            id: 'm-o2-3-d',
            meal_slot: 'DINNER',
            dish_name: 'Cá hồi áp chảo sốt chanh dây & hạt diêm mạch',
            kcal: 540,
          },
        ],
      },
      {
        id: '01937402-0000-7000-8000-000000000004',
        order_id: '01937400-0000-7000-8000-000000000002',
        delivery_day_plan_id: '01937500-0000-7000-8000-000000000004',
        delivery_code: 'EC-261120-0019-4',
        day_sequence: 4,
        delivery_date: d4,
        original_delivery_date: d4,
        delivery_fee: 18000,
        status: 'PLANNED',
        shipment: {
          id: '01937403-0000-7000-8000-000000000004',
          order_delivery_id: '01937402-0000-7000-8000-000000000004',
          carrier_id: '01937404-0000-7000-8000-000000000002',
          carrier_code: 'GRAB_EXPRESS',
          carrier_name: 'GrabExpress',
          tracking_code: 'GRB-2611-7701',
          fee: 18000,
          is_simulated: true,
          is_active: 1,
          status: 'BOOKED',
          booked_at: now.toISOString(),
        },
        review: null,
        meals: [
          {
            id: 'm-o2-4-b',
            meal_slot: 'BREAKFAST',
            dish_name: 'Bánh mì nguyên cám bơ nghiền & trứng chần',
            kcal: 390,
          },
          {
            id: 'm-o2-4-l',
            meal_slot: 'LUNCH',
            dish_name: 'Ức gà nướng thảo mộc & khoai lang mật',
            kcal: 495,
          },
          {
            id: 'm-o2-4-d',
            meal_slot: 'DINNER',
            dish_name: 'Tôm sú nướng chanh thảo mộc & salad rau chân vịt',
            kcal: 410,
          },
        ],
      },
      {
        id: '01937402-0000-7000-8000-000000000005',
        order_id: '01937400-0000-7000-8000-000000000002',
        delivery_day_plan_id: null,
        delivery_code: 'EC-261120-0019-5',
        day_sequence: 5,
        delivery_date: d5,
        original_delivery_date: d5,
        delivery_fee: 18000,
        status: 'SCHEDULED',
        shipment: null,
        review: null,
        meals: [
          {
            id: 'm-o2-5-b',
            meal_slot: 'BREAKFAST',
            dish_name: 'Yến mạch qua đêm việt quất & hạt chia',
            kcal: 360,
          },
          {
            id: 'm-o2-5-l',
            meal_slot: 'LUNCH',
            dish_name: 'Cá hồi áp chảo sốt chanh dây & hạt diêm mạch',
            kcal: 540,
          },
          {
            id: 'm-o2-5-d',
            meal_slot: 'DINNER',
            dish_name: 'Đậu hũ non áp chảo nấm đông cô & bí đỏ nướng',
            kcal: 430,
          },
        ],
      },
    ],
  }

  // Order 3: Completed ~3 weeks ago (strictly Mon–Fri, past 5-day complaint window -> shows expired complaint button & saved review)
  const order3StartIso = toIsoDate(addBusinessDays(now, -15))
  const order3Schedule = buildFiveDaySchedule(order3StartIso, [])
  const placed20DaysAgo = addBusinessDays(parseIsoDate(order3StartIso), -4)
  const order3: CustomerOrderDetail = {
    order: {
      id: '01937400-0000-7000-8000-000000000003',
      order_code: 'EC-261108-0008',
      customer_profile_id: '01937003-0000-7000-8000-000000000001',
      package_id: '01937101-0000-7000-8000-000000000005',
      package_price: 950000,
      ship_to_name: 'Nguyễn Minh Anh',
      ship_to_phone: '0901234561',
      ship_to_address: '12 Nguyễn Văn Bảo, Phường 4, Quận Gò Vấp, TP.HCM',
      delivery_zone_id: '01937002-0000-7000-8000-000000000005',
      custom_count: 0,
      allergen_confirmed_at: null,
      status: 'COMPLETED',
      placed_at: placed20DaysAgo.toISOString(),
      confirmed_at: placed20DaysAgo.toISOString(),
      rescheduled_at: null,
    },
    package_code: 'MEAT',
    package_name: 'Gói MEAT · Tăng đạm 1,5x',
    total_paid_amount: 1060000,
    payment: {
      status: 'PAID',
      amount: 1060000,
      paid_at: placed20DaysAgo.toISOString(),
      transaction_ref: 'PAYOS-TX-26110808',
    },
    deliveries: order3Schedule.map((day) => {
      const seq = day.day_sequence
      const delDate = day.delivery_date
      return {
        id: `01937405-0000-7000-8000-00000000000${seq}`,
        order_id: '01937400-0000-7000-8000-000000000003',
        delivery_day_plan_id: `01937501-0000-7000-8000-00000000000${seq}`,
        delivery_code: `EC-261108-0008-${seq}`,
        day_sequence: seq,
        delivery_date: delDate,
        original_delivery_date: delDate,
        delivery_fee: 22000,
        status: 'DELIVERED',
        shipment: {
          id: `01937406-0000-7000-8000-00000000000${seq}`,
          order_delivery_id: `01937405-0000-7000-8000-00000000000${seq}`,
          carrier_id: '01937404-0000-7000-8000-000000000001',
          carrier_code: 'AHAMOVE',
          carrier_name: 'Ahamove',
          tracking_code: `AHM-2611-080${seq}`,
          fee: 22000,
          is_simulated: true,
          is_active: 1,
          status: 'DELIVERED',
          booked_at: placed20DaysAgo.toISOString(),
        },
        review:
          seq === 1
            ? {
                id: '01937407-0000-7000-8000-000000000001',
                order_delivery_id: '01937405-0000-7000-8000-000000000001',
                customer_profile_id: '01937003-0000-7000-8000-000000000001',
                rating: 5,
                comment: 'Thịt bò mềm, giao đúng 6h45 sáng, hâm nóng 2 phút ăn rất ngon.',
                created_at: addDays(now, -14).toISOString(),
              }
            : null,
        meals: [
          {
            id: `m-o3-${seq}-l`,
            meal_slot: 'LUNCH',
            dish_name: 'Bò thăn áp chảo tiêu đen & bông cải xanh',
            kcal: 585,
          },
          {
            id: `m-o3-${seq}-d`,
            meal_slot: 'DINNER',
            dish_name: 'Ức gà nướng thảo mộc & khoai lang mật',
            kcal: 495,
          },
        ],
      }
    }),
  }

  return [order1, order1b, order2, order3]
}
