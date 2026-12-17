export async function checkHealth(signal: AbortSignal): Promise<boolean> {
  const baseUrl = import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, '')
  if (!baseUrl) throw new Error('Chưa cấu hình VITE_API_BASE_URL.')
  const response = await fetch(baseUrl + '/health', {
    signal,
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) throw new Error('API trả về HTTP ' + response.status)
  const data = await response.json().catch(() => null)
  if (data?.status !== 'ok' || data?.database !== 'up') {
    throw new Error('Phản hồi kiểm tra API không hợp lệ. Kiểm tra đường dẫn /api/health.')
  }
  return true
}
