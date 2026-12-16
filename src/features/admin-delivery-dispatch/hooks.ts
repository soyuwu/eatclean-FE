import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  getDeliveryDispatchData,
  retryBookShipment,
  simulateCarrierWebhook,
} from './api'
import type { SimulatedWebhookEvent } from './types'

export const adminDispatchKeys = {
  byDate: (delivery_date: string) => ['admin', 'delivery-dispatch', delivery_date] as const,
}

export function useDeliveryDispatch(delivery_date: string) {
  return useQuery({
    queryKey: adminDispatchKeys.byDate(delivery_date),
    queryFn: ({ signal }) => getDeliveryDispatchData(delivery_date, signal),
  })
}

export function useRetryBookShipment(delivery_date: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (order_delivery_id: string) => retryBookShipment(order_delivery_id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminDispatchKeys.byDate(delivery_date) })
      void qc.invalidateQueries({ queryKey: ['admin', 'planning'] })
      void qc.invalidateQueries({ queryKey: ['admin', 'production-packing'] })
      void qc.invalidateQueries({ queryKey: ['admin', 'orders'] })
      void qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
      void qc.invalidateQueries({ queryKey: ['my-orders'] })
    },
  })
}

export function useSimulateCarrierWebhook(delivery_date: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      order_delivery_id,
      event,
    }: {
      order_delivery_id: string
      event: SimulatedWebhookEvent
    }) => simulateCarrierWebhook(order_delivery_id, event),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminDispatchKeys.byDate(delivery_date) })
      void qc.invalidateQueries({ queryKey: ['admin', 'production-packing'] })
      void qc.invalidateQueries({ queryKey: ['admin', 'support-cases'] })
      void qc.invalidateQueries({ queryKey: ['admin', 'orders'] })
      void qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
      void qc.invalidateQueries({ queryKey: ['my-orders'] })
      void qc.invalidateQueries({ queryKey: ['customer-support'] })
    },
  })
}
