const LIVE_SESSION_KEY = 'eatclean_live_token_v1'
export function getAuthAccessToken(): string | null {
  if (typeof window === 'undefined' || isMockEnabled()) return null
  return window.localStorage.getItem(LIVE_SESSION_KEY)
}
export function saveLiveToken(token: string): void { window.localStorage.setItem(LIVE_SESSION_KEY, token) }
export function clearLiveToken(): void { window.localStorage.removeItem(LIVE_SESSION_KEY) }

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
  headers?: Record<string, string>
}

export class ApiError extends Error {
  readonly status: number
  readonly details?: unknown

  constructor(message: string, status: number, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
  }
}

export function isMockEnabled(): boolean {
  return import.meta.env.VITE_USE_MOCK === 'true'
}

export function mockDelay(ms = 250, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'))
      return
    }
    const timer = window.setTimeout(() => {
      cleanup()
      resolve()
    }, ms)
    const onAbort = () => {
      window.clearTimeout(timer)
      cleanup()
      reject(new DOMException('Aborted', 'AbortError'))
    }
    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort)
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export function getApiBaseUrl(): string {
  const baseUrl = import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, '')
  if (!baseUrl) {
    throw new Error('Chưa cấu hình VITE_API_BASE_URL.')
  }
  return baseUrl
}

function localizeApiErrorMessage(joinedMsg: string, status: number): string {
  const normalized = joinedMsg.trim().toLowerCase()

  if (normalized === 'email already registered') {
    return 'Email này đã được đăng ký tài khoản EATCLEAN. Vui lòng dùng email khác hoặc đăng nhập.'
  }
  if (normalized === 'conflicting record' || normalized === 'conflict') {
    return 'Dữ liệu bị trùng lặp với bản ghi đã tồn tại (email hoặc mã đã được sử dụng).'
  }
  if (normalized === 'invalid credentials') {
    return 'Email hoặc mật khẩu không chính xác. Vui lòng kiểm tra lại.'
  }
  if (normalized === 'account inactive' || normalized === 'account locked') {
    return 'Tài khoản hiện đang bị khóa hoặc ngừng hoạt động.'
  }
  if (normalized === 'forbidden' || normalized === 'forbidden resource') {
    return 'Bạn không có quyền thực hiện thao tác này.'
  }
  if (normalized === 'not found') {
    return 'Không tìm thấy dữ liệu yêu cầu.'
  }
  if (normalized === 'bad request') {
    return 'Dữ liệu gửi lên chưa hợp lệ. Vui lòng kiểm tra lại thông tin.'
  }

  if (joinedMsg && normalized !== 'unauthorized') {
    return joinedMsg
  }
  if (status === 401) {
    return 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.'
  }
  if (status === 403) {
    return 'Bạn không có quyền thực hiện thao tác này.'
  }
  if (status === 404) {
    return 'Không tìm thấy dữ liệu yêu cầu.'
  }
  if (status === 409) {
    return 'Dữ liệu bị trùng lặp hoặc xung đột với bản ghi đã có.'
  }
  return joinedMsg || `Hệ thống gặp sự cố (HTTP ${status}). Vui lòng thử lại.`
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const baseUrl = getApiBaseUrl()
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const { method = 'GET', body, signal, headers = {} } = options

  const requestHeaders: Record<string, string> = {
    Accept: 'application/json',
    ...headers,
  }

  const token = getAuthAccessToken()
  if (token && !isMockEnabled()) requestHeaders.Authorization = `Bearer ${token}`

  let serializedBody: string | FormData | undefined
  if (body instanceof FormData) {
    serializedBody = body
  } else if (body !== undefined) {
    requestHeaders['Content-Type'] = 'application/json'
    serializedBody = JSON.stringify(body)
  }

  const response = await fetch(`${baseUrl}${normalizedPath}`, {
    method,
    headers: requestHeaders,
    body: serializedBody,
    signal,
  })

  if (!response.ok) {
    if (response.status === 401 && token) {
      clearLiveToken()
    }
    let errorDetails: unknown
    try {
      errorDetails = await response.json()
    } catch {
      errorDetails = undefined
    }
    const rawMsg =
      errorDetails && typeof errorDetails === 'object' && 'message' in errorDetails
        ? (errorDetails as { message?: unknown }).message
        : undefined
    const joinedMsg = Array.isArray(rawMsg)
      ? rawMsg.filter((m): m is string => typeof m === 'string').join(', ')
      : typeof rawMsg === 'string' && rawMsg.trim()
        ? rawMsg.trim()
        : ''
    const resolvedMessage = localizeApiErrorMessage(joinedMsg, response.status)
    throw new ApiError(resolvedMessage, response.status, errorDetails)
  }

  if (response.status === 204) {
    return undefined as T
  }

  return (await response.json()) as T
}