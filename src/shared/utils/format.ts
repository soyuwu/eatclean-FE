const vndFormatter = new Intl.NumberFormat('vi-VN')

export function formatVnd(amount: number): string {
  return `${vndFormatter.format(Math.round(amount))} ₫`
}

export function formatDateVn(input: string | Date): string {
  const date = typeof input === 'string' ? new Date(input) : input
  if (Number.isNaN(date.getTime())) {
    return typeof input === 'string' ? input : ''
  }
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const year = date.getFullYear()
  return `${day}/${month}/${year}`
}

export function formatDateTimeVn(input: string | Date): string {
  const date = typeof input === 'string' ? new Date(input) : input
  if (Number.isNaN(date.getTime())) {
    return typeof input === 'string' ? input : ''
  }
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${hours}:${minutes} ${formatDateVn(date)}`
}

export function formatKcal(kcal: number): string {
  return `${vndFormatter.format(Math.round(kcal))} kcal`
}

export function formatKcalRange(min: number | null, max: number | null): string {
  if (min !== null && max !== null) {
    return `${vndFormatter.format(min)} – ${vndFormatter.format(max)} kcal`
  }
  if (min !== null) {
    return `Từ ${vndFormatter.format(min)} kcal`
  }
  if (max !== null) {
    return `Đến ${vndFormatter.format(max)} kcal`
  }
  return 'Chưa công bố kcal'
}

export function formatMacroSummary(proteinG: number, carbG: number, fatG: number): string {
  return `P ${proteinG}g · C ${carbG}g · F ${fatG}g`
}

export function maskAccountNumber(accountNo: string): string {
  const trimmed = accountNo.trim()
  if (trimmed.length <= 4) return trimmed
  return `•••• ${trimmed.slice(-4)}`
}

export function formatQty(qty: number, maxDecimals = 3): string {
  if (!Number.isFinite(qty)) return '0'
  const rounded = Number(qty.toFixed(maxDecimals))
  return String(Object.is(rounded, -0) ? 0 : rounded)
}

/**
 * Shorten backend UUID-based codes (e.g. EC-<uuid>-1 -> EC-F1EF00CB-1) for cleaner UI display
 * while preserving short human-readable codes (e.g. EC-261128-0042).
 */
export function formatShortCode(code: string | null | undefined): string {
  if (!code) return ''
  const trimmed = code.trim()
  const uuidMatch = trimmed.match(
    /^(.*?)([0-9a-fA-F]{8})-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12,}(.*)$/,
  )
  if (uuidMatch) {
    const [, prefix, shortHex, suffix] = uuidMatch
    return `${prefix}${shortHex.toUpperCase()}${suffix}`
  }
  return trimmed
}
