import { getMockTimeline } from '../../shared/admin/mockDates'
import { addDays, parseIsoDate } from '../meal-catalog/schedule'
import type {
  BankOption,
  ComplaintEligibleDelivery,
  SupportCaseDetail,
} from './types'

function computeDaysRemaining(deliveryDateIso: string, now: Date): number {
  const delDate = parseIsoDate(deliveryDateIso)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const diffDays = Math.floor((today.getTime() - delDate.getTime()) / (1000 * 60 * 60 * 24))
  return Math.max(0, 5 - diffDays)
}

export const VIETNAM_BANKS: BankOption[] = [
  { bank_bin: '970436', short_name: 'Vietcombank', label: 'Vietcombank (970436)' },
  { bank_bin: '970407', short_name: 'Techcombank', label: 'Techcombank (970407)' },
  { bank_bin: '970422', short_name: 'MB Bank', label: 'MB Bank (970422)' },
  { bank_bin: '970416', short_name: 'ACB', label: 'ACB (970416)' },
  { bank_bin: '970418', short_name: 'BIDV', label: 'BIDV (970418)' },
  { bank_bin: '970415', short_name: 'VietinBank', label: 'VietinBank (970415)' },
  { bank_bin: '970432', short_name: 'VPBank', label: 'VPBank (970432)' },
]

export function buildSeedSupportCases(): SupportCaseDetail[] {
  const tl = getMockTimeline()
  const now = tl.now
  const rfDayMinus1 = tl.dayXMinus1.replace(/-/g, '').slice(2)
  const rfDayMinus5 = tl.dayXMinus5.replace(/-/g, '').slice(2)

  return [
    {
      id: '01937600-0000-7000-8000-000000000001',
      case_code: `SH-${tl.yymm}-0004`,
      order_id: '01937400-0000-7000-8000-000000000002',
      order_code: tl.orderFullCode,
      order_delivery_id: '01937402-0000-7000-8000-000000000003',
      delivery_code: `${tl.orderFullCode}-3`,
      delivery_date: tl.dayX,
      case_type: 'SHORTAGE',
      reason_code: null,
      status: 'OPEN',
      description:
        'Bàn đóng gói báo thiếu 1 hộp Bò thăn áp chảo tiêu đen do nguyên liệu nhập thiếu. Hệ thống tự tạo khoản hoàn 55.000 ₫ (không tự đổi món).',
      image_url: null,
      refund_bank_bin: null,
      refund_account_no: null,
      refund_account_name: null,
      handled_by_user_id: null,
      created_at: addDays(now, 0).toISOString(),
      resolved_at: null,
      estimated_refund_amount: 55000,
      items: [
        {
          id: '01937601-0000-7000-8000-000000000001',
          support_case_id: '01937600-0000-7000-8000-000000000001',
          order_item_id: 'm-o2-3-l',
          quantity: 1,
          item_name: 'Bò thăn áp chảo tiêu đen & bông cải xanh',
          item_type: 'DISH',
          unit_price: 55000,
        },
      ],
      refunds: [],
    },
    {
      id: '01937600-0000-7000-8000-000000000002',
      case_code: `KN-${tl.yymm}-0007`,
      order_id: '01937400-0000-7000-8000-000000000002',
      order_code: tl.orderFullCode,
      order_delivery_id: '01937402-0000-7000-8000-000000000001',
      delivery_code: `${tl.orderFullCode}-1`,
      delivery_date: tl.bizMinus2,
      case_type: 'COMPLAINT',
      reason_code: 'MISSING_ITEM',
      status: 'OPEN',
      description: 'Túi giao thiếu hộp Bữa trưa, chỉ có bữa sáng và bữa tối.',
      image_url: '/images/pkg-full.jpg',
      refund_bank_bin: '970436',
      refund_account_no: '0071000456789',
      refund_account_name: 'NGUYEN MINH ANH',
      handled_by_user_id: '01937001-0000-7000-8000-000000000003',
      created_at: addDays(now, -1).toISOString(),
      resolved_at: null,
      estimated_refund_amount: 55000,
      items: [
        {
          id: '01937601-0000-7000-8000-000000000002',
          support_case_id: '01937600-0000-7000-8000-000000000002',
          order_item_id: 'm-o2-1-l',
          quantity: 1,
          item_name: 'Cá hồi áp chảo sốt chanh dây & hạt diêm mạch',
          item_type: 'DISH',
          unit_price: 55000,
        },
      ],
      refunds: [
        {
          id: '01937700-0000-7000-8000-000000000001',
          support_case_id: '01937600-0000-7000-8000-000000000002',
          payment_id: '01937303-0000-7000-8000-000000000002',
          refund_code: `RF-${tl.dayX.replace(/-/g, '').slice(2)}-0001`,
          amount: 55000,
          bank_bin: '970436',
          account_no: '0071000456789',
          account_name: 'NGUYEN MINH ANH',
          payos_payout_id: null,
          status: 'PENDING',
          failure_reason: null,
          approved_by_user_id: null,
          created_at: addDays(now, -1).toISOString(),
          approved_at: null,
          refunded_at: null,
        },
      ],
    },
    {
      id: '01937600-0000-7000-8000-000000000009',
      case_code: `GT-${tl.yymm}-0005`,
      order_id: '01937400-0000-7000-8000-000000000002',
      order_code: tl.orderFullCode,
      order_delivery_id: '01937402-0000-7000-8000-000000000002',
      delivery_code: `${tl.orderFullCode}-2`,
      delivery_date: tl.bizMinus1,
      case_type: 'DELIVERY_FAILED',
      reason_code: null,
      status: 'OPEN',
      description:
        'Đối tác Ahamove báo giao thất bại lúc 07:42. CSKH đang liên hệ xác minh nguyên nhân.',
      image_url: null,
      refund_bank_bin: '970436',
      refund_account_no: '0071000456789',
      refund_account_name: 'NGUYEN MINH ANH',
      handled_by_user_id: null,
      created_at: addDays(now, -1).toISOString(),
      resolved_at: null,
      estimated_refund_amount: 183000,
      items: [
        {
          id: 'sci-2',
          support_case_id: '01937600-0000-7000-8000-000000000009',
          order_item_id: 'm-o2-2-all',
          quantity: 3,
          item_name: 'Trọn bộ 3 suất ngày 2 + phí giao 18.000 ₫',
          item_type: 'DISH',
          unit_price: 55000,
        },
      ],
      refunds: [
        {
          id: '01937700-0000-7000-8000-000000000005',
          support_case_id: '01937600-0000-7000-8000-000000000009',
          payment_id: '01937303-0000-7000-8000-000000000002',
          refund_code: `RF-${rfDayMinus1}-0004`,
          amount: 183000,
          bank_bin: '970436',
          account_no: '0071000999999',
          account_name: 'NGUYEN MINH ANH',
          payos_payout_id: 'POUT-SIM-98140',
          status: 'FAILED',
          failure_reason:
            'Tên chủ tài khoản thụ hưởng không khớp — vui lòng kiểm tra và cập nhật lại tài khoản nhận hoàn.',
          approved_by_user_id: '01937001-0000-7000-8000-000000000002',
          created_at: addDays(now, -1).toISOString(),
          approved_at: addDays(now, -1).toISOString(),
          refunded_at: null,
        },
      ],
    },
    {
      id: '01937600-0000-7000-8000-000000000004',
      case_code: `KN-${tl.yymm}-0001`,
      order_id: '01937400-0000-7000-8000-000000000003',
      order_code: tl.orderMeatCode,
      order_delivery_id: '01937405-0000-7000-8000-000000000002',
      delivery_code: `${tl.orderMeatCode}-2`,
      delivery_date: tl.orderMeatSchedule[1].delivery_date,
      case_type: 'COMPLAINT',
      reason_code: 'DAMAGED',
      status: 'OPEN',
      description: 'Hộp bữa tối bị móp nắp trong quá trình giao.',
      image_url: '/images/pkg-meat.jpg',
      refund_bank_bin: '970407',
      refund_account_no: '1903344556611',
      refund_account_name: 'NGUYEN MINH AN',
      handled_by_user_id: '01937001-0000-7000-8000-000000000003',
      created_at: addDays(now, -13).toISOString(),
      resolved_at: null,
      estimated_refund_amount: 95000,
      items: [
        {
          id: '01937601-0000-7000-8000-000000000004',
          support_case_id: '01937600-0000-7000-8000-000000000004',
          order_item_id: 'm-o3-2-d',
          quantity: 1,
          item_name: 'Ức gà nướng thảo mộc & khoai lang mật',
          item_type: 'DISH',
          unit_price: 95000,
        },
      ],
      refunds: [
        {
          id: '01937602-0000-7000-8000-000000000004',
          support_case_id: '01937600-0000-7000-8000-000000000004',
          payment_id: '01937303-0000-7000-8000-000000000003',
          refund_code: `RF-${rfDayMinus5}-0009`,
          amount: 95000,
          bank_bin: '970407',
          account_no: '1903344556611',
          account_name: 'NGUYEN MINH AN',
          payos_payout_id: 'POUT-SIM-97200',
          status: 'FAILED',
          failure_reason:
            'Tên chủ tài khoản ngân hàng không khớp. Vui lòng nhập lại tài khoản nhận hoàn.',
          approved_by_user_id: '01937001-0000-7000-8000-000000000002',
          created_at: addDays(now, -13).toISOString(),
          approved_at: addDays(now, -13).toISOString(),
          refunded_at: null,
        },
      ],
    },
  ]
}

export function buildComplaintEligibleDeliveries(): ComplaintEligibleDelivery[] {
  const tl = getMockTimeline()
  const now = tl.now

  return [
    {
      order_id: '01937400-0000-7000-8000-000000000004',
      order_code: tl.orderSlimCode,
      order_delivery_id: '01937408-0000-7000-8000-000000000001',
      delivery_code: `${tl.orderSlimCode}-1`,
      delivery_date: tl.bizMinus1,
      delivery_status: 'DELIVERED',
      package_name: 'Gói SLIM · Siết cân Low-carb (10 suất)',
      package_price: 600000,
      total_main_dishes: 10,
      days_remaining: computeDaysRemaining(tl.bizMinus1, now),
      has_open_complaint: false,
      items: [
        {
          order_item_id: 'm-o4-1-l',
          meal_slot: 'LUNCH',
          item_type: 'DISH',
          name: 'Tôm sú nướng chanh thảo mộc & salad rau chân vịt',
          max_quantity: 1,
          unit_price: 60000,
        },
        {
          order_item_id: 'm-o4-1-d',
          meal_slot: 'DINNER',
          item_type: 'DISH',
          name: 'Ức gà nướng thảo mộc & khoai lang mật',
          max_quantity: 1,
          unit_price: 60000,
        },
        {
          order_item_id: 'addon-o4-1',
          meal_slot: 'LUNCH',
          item_type: 'ADDON',
          name: 'Trái cây tươi theo mùa cắt sẵn 200g',
          max_quantity: 2,
          unit_price: 32000,
        },
      ],
    },
    {
      order_id: '01937400-0000-7000-8000-000000000002',
      order_code: tl.orderFullCode,
      order_delivery_id: '01937402-0000-7000-8000-000000000001',
      delivery_code: `${tl.orderFullCode}-1`,
      delivery_date: tl.bizMinus2,
      delivery_status: 'DELIVERED',
      package_name: 'Gói FULL · Sáng, Trưa & Tối (15 suất)',
      package_price: 825000,
      total_main_dishes: 15,
      days_remaining: computeDaysRemaining(tl.bizMinus2, now),
      has_open_complaint: false,
      items: [
        {
          order_item_id: 'm-o2-1-b',
          meal_slot: 'BREAKFAST',
          item_type: 'DISH',
          name: 'Yến mạch qua đêm việt quất & hạt chia',
          max_quantity: 1,
          unit_price: 55000,
        },
        {
          order_item_id: 'm-o2-1-l',
          meal_slot: 'LUNCH',
          item_type: 'DISH',
          name: 'Cá hồi áp chảo sốt chanh dây & hạt diêm mạch',
          max_quantity: 1,
          unit_price: 55000,
        },
        {
          order_item_id: 'm-o2-1-d',
          meal_slot: 'DINNER',
          item_type: 'DISH',
          name: 'Tôm sú nướng chanh thảo mộc & salad rau chân vịt',
          max_quantity: 1,
          unit_price: 55000,
        },
        {
          order_item_id: 'addon-o2-1',
          meal_slot: 'LUNCH',
          item_type: 'ADDON',
          name: 'Nước ép cần tây táo xanh ép lạnh 300ml',
          max_quantity: 2,
          unit_price: 35000,
        },
      ],
    },
    {
      order_id: '01937400-0000-7000-8000-000000000003',
      order_code: tl.orderMeatCode,
      order_delivery_id: '01937405-0000-7000-8000-000000000001',
      delivery_code: `${tl.orderMeatCode}-1`,
      delivery_date: tl.orderMeatSchedule[0].delivery_date,
      delivery_status: 'DELIVERED',
      package_name: 'Gói MEAT · Tăng đạm 1,5x (10 suất)',
      package_price: 950000,
      total_main_dishes: 10,
      days_remaining: computeDaysRemaining(tl.orderMeatSchedule[0].delivery_date, now),
      has_open_complaint: false,
      items: [
        {
          order_item_id: 'm-o3-1-l',
          meal_slot: 'LUNCH',
          item_type: 'DISH',
          name: 'Bò thăn áp chảo tiêu đen & bông cải xanh',
          max_quantity: 1,
          unit_price: 95000,
        },
      ],
    },
  ]
}
