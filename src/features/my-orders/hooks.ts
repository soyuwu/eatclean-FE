import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  cancelMyOrder,
  getComplaintDaysRemaining,
  getMyOrders,
  getOrderCancelEligibility,
  getOrderDetail,
  isSameDayBeforeMidnight,
  submitDeliveryReview,
  updateOrderDeliveryDates,
} from './api'
import type { CancelMyOrderOptions } from './api'
import type { SubmitReviewRequest, UpdateDeliveryScheduleRequest } from './types'

export { getComplaintDaysRemaining, getOrderCancelEligibility, isSameDayBeforeMidnight }
export type { CancelMyOrderOptions }

export const myOrdersKeys = {
  list: ['my-orders'] as const,
  detail: (orderCode: string) => ['my-orders', 'detail', orderCode] as const,
}

export function useMyOrders(enabled = true) {
  return useQuery({
    queryKey: myOrdersKeys.list,
    queryFn: ({ signal }) => getMyOrders(signal),
    enabled,
  })
}

export function useOrderDetail(orderCode: string, enabled = true) {
  return useQuery({
    queryKey: myOrdersKeys.detail(orderCode),
    queryFn: ({ signal }) => getOrderDetail(orderCode, signal),
    enabled: Boolean(orderCode) && enabled,
  })
}

export function useUpdateOrderDeliveryDates(orderCode: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: UpdateDeliveryScheduleRequest) => updateOrderDeliveryDates(payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(myOrdersKeys.detail(orderCode), updated)
      void queryClient.invalidateQueries({ queryKey: myOrdersKeys.list })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'planning'] })
    },
  })
}

export function useSubmitDeliveryReview(orderCode: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: SubmitReviewRequest) => submitDeliveryReview(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: myOrdersKeys.detail(orderCode) })
      void queryClient.invalidateQueries({ queryKey: myOrdersKeys.list })
    },
  })
}

export function useCancelMyOrder(orderCode: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (options?: CancelMyOrderOptions) => cancelMyOrder(orderCode, options),
    onSuccess: (updated) => {
      queryClient.setQueryData(myOrdersKeys.detail(orderCode), updated)
      void queryClient.invalidateQueries({ queryKey: myOrdersKeys.list })
      void queryClient.invalidateQueries({ queryKey: ['checkout'] })
      void queryClient.invalidateQueries({ queryKey: ['customer-support'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'planning'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'support-cases'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'refunds'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}
