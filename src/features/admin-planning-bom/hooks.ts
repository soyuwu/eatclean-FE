import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getPlanningByDate, runManualCutoff } from './api'

export const adminPlanningKeys = {
  byDate: (delivery_date: string) => ['admin', 'planning', delivery_date] as const,
}

export function usePlanningByDate(delivery_date: string) {
  return useQuery({
    queryKey: adminPlanningKeys.byDate(delivery_date),
    queryFn: ({ signal }) => getPlanningByDate(delivery_date, signal),
    enabled: Boolean(delivery_date),
  })
}

export function useRunManualCutoff(delivery_date: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => runManualCutoff(delivery_date),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminPlanningKeys.byDate(delivery_date) })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'procurement-inventory'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'production-packing'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'delivery-dispatch'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] })
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] })
      void queryClient.invalidateQueries({ queryKey: ['checkout'] })
    },
  })
}
