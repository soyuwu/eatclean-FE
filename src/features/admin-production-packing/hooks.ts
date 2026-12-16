import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  completeOrderPacking,
  getProductionPackingData,
  markBatchPortioned,
  recordBatchQc,
  togglePackingItem,
} from './api'
import type { CompletePackingPayload, RecordQcPayload } from './types'

export const adminProductionKeys = {
  byDate: (delivery_date: string) => ['admin', 'production-packing', delivery_date] as const,
}

export function useProductionPacking(delivery_date: string) {
  return useQuery({
    queryKey: adminProductionKeys.byDate(delivery_date),
    queryFn: ({ signal }) => getProductionPackingData(delivery_date, signal),
  })
}

export function useRecordBatchQc(delivery_date: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: RecordQcPayload) => recordBatchQc(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminProductionKeys.byDate(delivery_date) })
      void qc.invalidateQueries({ queryKey: ['admin', 'planning'] })
      void qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}

export function useMarkBatchPortioned(delivery_date: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (batch_id: string) => markBatchPortioned(batch_id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminProductionKeys.byDate(delivery_date) })
      void qc.invalidateQueries({ queryKey: ['admin', 'planning'] })
      void qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}

export function useTogglePackingItem(delivery_date: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      order_packing_id,
      item_id,
      mode,
    }: {
      order_packing_id: string
      item_id: string
      mode: 'CHECK' | 'MISSING'
    }) => togglePackingItem(order_packing_id, item_id, mode),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminProductionKeys.byDate(delivery_date) })
      void qc.invalidateQueries({ queryKey: ['admin', 'support-cases'] })
      void qc.invalidateQueries({ queryKey: ['admin', 'refunds'] })
      void qc.invalidateQueries({ queryKey: ['customer-support'] })
      void qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}

export function useCompletePacking(delivery_date: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: CompletePackingPayload) => completeOrderPacking(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminProductionKeys.byDate(delivery_date) })
      void qc.invalidateQueries({ queryKey: ['admin', 'delivery-dispatch'] })
      void qc.invalidateQueries({ queryKey: ['admin', 'orders'] })
      void qc.invalidateQueries({ queryKey: ['my-orders'] })
      void qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}
