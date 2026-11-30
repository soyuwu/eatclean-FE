import { apiRequest, isMockEnabled, mockDelay } from '../../shared/api/client'
import { getMockDashboardForDate } from './mock'
import type { AdminDashboardResponse } from './types'

export async function getAdminDashboard(
  delivery_date: string,
  signal?: AbortSignal,
): Promise<AdminDashboardResponse> {
  if (isMockEnabled()) {
    await mockDelay(250, signal)
    return getMockDashboardForDate(delivery_date)
  }

  return apiRequest<AdminDashboardResponse>(
    `/admin/dashboard?delivery_date=${encodeURIComponent(delivery_date)}`,
    { signal },
  )
}
