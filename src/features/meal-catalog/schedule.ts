import type { ScheduledDeliveryDay, WeeklyMenu } from './types'

const WEEKDAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']

export function toIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  next.setDate(next.getDate() + days)
  return next
}

export function isWeekend(date: Date): boolean {
  const day = date.getDay()
  return day === 0 || day === 6
}

export function addBusinessDays(date: Date, businessDays: number): Date {
  let cursor = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  if (businessDays === 0) {
    while (isWeekend(cursor)) {
      cursor = addDays(cursor, 1)
    }
    return cursor
  }
  const step = businessDays > 0 ? 1 : -1
  let remaining = Math.abs(businessDays)
  while (remaining > 0) {
    cursor = addDays(cursor, step)
    if (!isWeekend(cursor)) {
      remaining -= 1
    }
  }
  return cursor
}

/**
 * Luật ngày giao (docs/processes.md):
 * - Ngày đặt là x (trước 23:59 ngày x = mốc X-3 chốt nhu cầu).
 * - Ngày giao sớm nhất là x + 3 (VD: đặt 29/11 -> giao sớm nhất 02/12), chỉ chọn Thứ 2 – Thứ 6.
 */
export function getMinSelectableDeliveryDate(orderDate: Date = new Date()): Date {
  let candidate = addDays(orderDate, 3)
  while (isWeekend(candidate)) {
    candidate = addDays(candidate, 1)
  }
  return candidate
}

export function isDeliveryDateDisabled(candidate: Date, orderDate: Date = new Date()): boolean {
  if (isWeekend(candidate)) return true
  const minDate = addDays(orderDate, 3)
  const candTime = new Date(
    candidate.getFullYear(),
    candidate.getMonth(),
    candidate.getDate(),
  ).getTime()
  const minTime = new Date(
    minDate.getFullYear(),
    minDate.getMonth(),
    minDate.getDate(),
  ).getTime()
  return candTime < minTime
}

export function getMondayOfWeek(date: Date): Date {
  const day = date.getDay()
  const diff = day === 0 ? -6 : 1 - day
  return addDays(date, diff)
}

export function buildFiveDaySchedule(
  startIsoDate: string,
  weeklyMenus: Pick<WeeklyMenu, 'week_start_date' | 'published_at'>[],
): ScheduledDeliveryDay[] {
  const publishedWeeks = new Set(
    weeklyMenus.filter((w) => w.published_at !== null).map((w) => w.week_start_date),
  )

  const result: ScheduledDeliveryDay[] = []
  let cursor = parseIsoDate(startIsoDate)

  while (result.length < 5) {
    if (!isWeekend(cursor)) {
      const iso = toIsoDate(cursor)
      const mondayIso = toIsoDate(getMondayOfWeek(cursor))
      const dayNum = (result.length + 1) as 1 | 2 | 3 | 4 | 5
      result.push({
        day_sequence: dayNum,
        delivery_date: iso,
        weekday_short: WEEKDAY_SHORT[cursor.getDay()],
        date_short: `${String(cursor.getDate()).padStart(2, '0')}/${String(cursor.getMonth() + 1).padStart(2, '0')}`,
        is_menu_published: publishedWeeks.has(mondayIso),
      })
    }
    cursor = addDays(cursor, 1)
  }

  return result
}

export function getRemainingTimeUntilMidnight(now: Date = new Date()): string {
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59)
  const diffMs = Math.max(0, endOfDay.getTime() - now.getTime())
  const totalMinutes = Math.floor(diffMs / 60000)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return `${String(hours).padStart(2, '0')} giờ ${String(minutes).padStart(2, '0')} phút`
}
