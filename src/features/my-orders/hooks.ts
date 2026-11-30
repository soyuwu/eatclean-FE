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
import type { SubmitReviewRequest, UpdateDeliveryScheduleRequest } from './types'

export { getComplaintDaysRemaining, getOrderCancelEligibility, isSameDayBeforeMidnight }

export const myOrdersKeys = {
  list: ['my-orders'] as const,
  detail: (orderCode: string) => ['my-orders', 'detail', orderCode] as const,
}

export function useMyOrders() {
  return useQuery({
    queryKey: myOrdersKeys.list,
    queryFn: ({ signal }) => getMyOrders(signal),
  })
}

export function useOrderDetail(orderCode: string) {
  return useQuery({
    queryKey: myOrdersKeys.detail(orderCode),
    queryFn: ({ signal }) => getOrderDetail(orderCode, signal),
    enabled: Boolean(orderCode),
  })
}

export function useUpdateOrderDeliveryDates(orderCode: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: UpdateDeliveryScheduleRequest) => updateOrderDeliveryDates(payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(myOrdersKeys.detail(orderCode), updated)
      void queryClient.invalidateQueries({ queryKey: myOrdersKeys.list })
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
    mutationFn: () => cancelMyOrder(orderCode),
    onSuccess: (updated) => {
      queryClient.setQueryData(myOrdersKeys.detail(orderCode), updated)
      void queryClient.invalidateQueries({ queryKey: myOrdersKeys.list })
    },
  })
}
