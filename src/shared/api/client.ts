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
    const resolvedMessage =
      joinedMsg && joinedMsg.toLowerCase() !== 'unauthorized'
        ? joinedMsg
        : response.status === 401
          ? 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.'
          : response.status === 403
            ? 'Bạn không có quyền thực hiện thao tác này.'
            : response.status === 404
              ? 'Không tìm thấy dữ liệu yêu cầu.'
              : joinedMsg || `API trả về HTTP ${response.status}`
    throw new ApiError(resolvedMessage, response.status, errorDetails)
  }

  if (response.status === 204) {
    return undefined as T
  }

  return (await response.json()) as T
}