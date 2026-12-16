import {
  addBusinessDays,
  addDays,
  buildFiveDaySchedule,
  getMinSelectableDeliveryDate,
  toIsoDate,
} from '../../features/meal-catalog/schedule'
import { formatDateVn } from '../utils/format'

const WEEKDAY_FULL = [
  'Chủ Nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
]

const WEEKDAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']

export function formatCodeYymm(date: Date): string {
  const yy = String(date.getFullYear()).slice(-2)
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  return `${yy}${mm}`
}

export function formatCodeYymmdd(date: Date): string {
  const yy = String(date.getFullYear()).slice(-2)
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  return `${yy}${mm}${dd}`
}

export function formatOrderCode(placedDate: Date, seq: string): string {
  return `EC-${formatCodeYymmdd(placedDate)}-${seq}`
}

export interface AdminDeliveryDateOption {
  value: string
  label: string
  shortLabel: string
}

export function getAdminDeliveryDateOptions(now: Date = new Date()): AdminDeliveryDateOption[] {
  const dayXDate = addBusinessDays(now, 0)
  return ([-3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const).map((offset) => {
    const d = offset === 0 ? dayXDate : addBusinessDays(dayXDate, offset)
    const iso = toIsoDate(d)
    const dd = String(d.getDate()).padStart(2, '0')
    const mm = String(d.getMonth() + 1).padStart(2, '0')
    return {
      value: iso,
      label: `Ngày giao X: ${WEEKDAY_FULL[d.getDay()]} ${formatDateVn(d)}`,
      shortLabel: `${WEEKDAY_SHORT[d.getDay()]} ${dd}/${mm}`,
    }
  })
}

export function getDefaultAdminDeliveryDate(now: Date = new Date()): string {
  return toIsoDate(addBusinessDays(now, 0))
}

export function getMockTimeline(now: Date = new Date()) {
  const dayXDate = addBusinessDays(now, 0)
  const dayX = toIsoDate(dayXDate)
  const dayXMinus1 = toIsoDate(addDays(dayXDate, -1))
  const dayXMinus2 = toIsoDate(addDays(dayXDate, -2))
  const dayXMinus3 = toIsoDate(addDays(dayXDate, -3))
  const dayXMinus5 = toIsoDate(addDays(dayXDate, -5))

  const dayXPlus1Date = addBusinessDays(dayXDate, 1)
  const dayXPlus2Date = addBusinessDays(dayXDate, 2)
  const dayXPlus3Date = addBusinessDays(dayXDate, 3)
  const dayXPlus4Date = addBusinessDays(dayXDate, 4)

  const dayXPlus1 = toIsoDate(dayXPlus1Date)
  const dayXPlus2 = toIsoDate(dayXPlus2Date)
  const dayXPlus3 = toIsoDate(dayXPlus3Date)
  const dayXPlus4 = toIsoDate(dayXPlus4Date)

  const bizMinus1Date = addBusinessDays(dayXDate, -1)
  const bizMinus2Date = addBusinessDays(dayXDate, -2)
  const bizMinus3Date = addBusinessDays(dayXDate, -3)
  const bizMinus15Date = addBusinessDays(dayXDate, -15)

  const bizMinus1 = toIsoDate(bizMinus1Date)
  const bizMinus2 = toIsoDate(bizMinus2Date)
  const bizMinus15 = toIsoDate(bizMinus15Date)

  // Shared order timelines strictly aligned to D+3 rule
  const orderFuturePlaced = now
  const orderFutureStart = toIsoDate(getMinSelectableDeliveryDate(orderFuturePlaced))
  const orderFutureSchedule = buildFiveDaySchedule(orderFutureStart, [])
  const orderFutureCode = formatOrderCode(orderFuturePlaced, '0042')

  const orderSlimPlaced = addDays(bizMinus1Date, -3)
  const orderSlimCode = formatOrderCode(orderSlimPlaced, '0031')

  const orderFullPlaced = addDays(bizMinus2Date, -3)
  const orderFullCode = formatOrderCode(orderFullPlaced, '0019')

  const orderMeatPlaced = addDays(bizMinus15Date, -3)
  const orderMeatSchedule = buildFiveDaySchedule(bizMinus15, [])
  const orderMeatCode = formatOrderCode(orderMeatPlaced, '0008')

  const orderDispatchRebookCode = formatOrderCode(addDays(bizMinus1Date, -3), '0035')
  const orderDispatchTransitCode = formatOrderCode(addDays(bizMinus3Date, -3), '0028')
  const orderDispatchFailedCode = formatOrderCode(addDays(bizMinus3Date, -3), '0024')
  const orderDispatchErrorCode = formatOrderCode(addDays(dayXDate, -3), '0049')
  const orderCancelledSeedCode = formatOrderCode(addDays(dayXDate, -4), '0011')

  const yymm = formatCodeYymm(dayXDate)
  const yymmddXMinus2 = formatCodeYymmdd(addDays(dayXDate, -2))
  const yymmddXMinus1 = formatCodeYymmdd(addDays(dayXDate, -1))
  const yymmddXMinus5 = formatCodeYymmdd(addDays(dayXDate, -5))
  const yymmddDry = formatCodeYymmdd(addDays(dayXDate, -15))

  // Unified lot expiry dates shared identically across Procurement & Production
  const lotExpiredDate = toIsoDate(addDays(dayXDate, -2))
  const lotGa1Expiry = toIsoDate(addDays(dayXDate, 2))
  const lotGa2Expiry = toIsoDate(addDays(dayXDate, 3))
  const lotCh1Expiry = toIsoDate(addDays(dayXDate, 3))
  const lotBo1Expiry = toIsoDate(addDays(dayXDate, 3))
  const lotVegExpiry = toIsoDate(addDays(dayXDate, 4))
  const lotRootExpiry = toIsoDate(addDays(dayXDate, 7))
  const lotDryExpiry = toIsoDate(addDays(dayXDate, 90))
  const lotBoxExpiry = toIsoDate(addDays(dayXDate, 365))

  return {
    now,
    yymm,
    dayXDate,
    dayX,
    dayXMinus1,
    dayXMinus2,
    dayXMinus3,
    dayXMinus5,
    dayXPlus1,
    dayXPlus2,
    dayXPlus3,
    dayXPlus4,
    bizMinus1,
    bizMinus2,
    bizMinus15,
    dateOptions: getAdminDeliveryDateOptions(now),

    orderFuturePlaced,
    orderFutureStart,
    orderFutureSchedule,
    orderFutureCode,

    orderSlimPlaced,
    orderSlimCode,

    orderFullPlaced,
    orderFullCode,

    orderMeatPlaced,
    orderMeatSchedule,
    orderMeatCode,

    orderDispatchRebookCode,
    orderDispatchTransitCode,
    orderDispatchFailedCode,
    orderDispatchErrorCode,
    orderCancelledSeedCode,

    poCode1: `PO-${yymm}-X2-01`,
    poCode2: `PO-${yymm}-X2-02`,
    poCode3: `PO-${yymm}-X2-03`,
    poCode4: `PO-${yymm}-DRY-04`,
    poCode5: `PO-${yymm}-X2-00`,

    lotCodeGaExpired: `LOT-GA-${yymmddXMinus5}-B`,
    lotCodeBoExpired: `LOT-BO-${yymmddXMinus5}-OLD`,
    lotCodeGa1: `LOT-GA-${yymmddXMinus2}-A`,
    lotCodeGa2: `LOT-GA-${yymmddXMinus1}-A`,
    lotCodeCh1: `LOT-CH-${yymmddXMinus2}-A`,
    lotCodeBo1: `LOT-BO-${yymmddXMinus2}-A`,
    lotCodeDry1: `LOT-GL-${yymmddDry}-A`,
    lotCodeBox1: `LOT-HOP-${yymmddXMinus5}-A`,
    lotCodeBc1: `LOT-BC-${yymmddXMinus2}-A`,
    lotCodeKl1: `LOT-KL-${yymmddXMinus2}-A`,
    lotCodeXl1: `LOT-XL-${yymmddXMinus5}-A`,

    lotExpiredDate,
    lotGa1Expiry,
    lotGa2Expiry,
    lotCh1Expiry,
    lotBo1Expiry,
    lotVegExpiry,
    lotRootExpiry,
    lotDryExpiry,
    lotBoxExpiry,
  }
}
