import { useQuery } from '@tanstack/react-query'
import { getAdminDashboard } from './api'

export const adminDashboardKeys = {
  byDate: (delivery_date: string) => ['admin', 'dashboard', delivery_date] as const,
}

export function useAdminDashboard(delivery_date: string) {
  return useQuery({
    queryKey: adminDashboardKeys.byDate(delivery_date),
    queryFn: ({ signal }) => getAdminDashboard(delivery_date, signal),
    enabled: Boolean(delivery_date),
  })
}
