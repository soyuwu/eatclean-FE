import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  getBankOptions,
  getComplaintEligibleDeliveries,
  getSupportCases,
  submitComplaint,
  submitRefundAccount,
} from './api'
import type { SubmitComplaintRequest, SubmitRefundAccountRequest } from './types'

export const customerSupportKeys = {
  cases: ['customer-support', 'cases'] as const,
  eligibleDeliveries: ['customer-support', 'eligible-deliveries'] as const,
}

export function useBankOptions() {
  return getBankOptions()
}

export function useSupportCases() {
  return useQuery({
    queryKey: customerSupportKeys.cases,
    queryFn: ({ signal }) => getSupportCases(signal),
  })
}

export function useComplaintEligibleDeliveries() {
  return useQuery({
    queryKey: customerSupportKeys.eligibleDeliveries,
    queryFn: ({ signal }) => getComplaintEligibleDeliveries(signal),
  })
}

export function useSubmitComplaint() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: SubmitComplaintRequest) => submitComplaint(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: customerSupportKeys.cases })
      void queryClient.invalidateQueries({ queryKey: customerSupportKeys.eligibleDeliveries })
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] })
    },
  })
}

export function useSubmitRefundAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: SubmitRefundAccountRequest) => submitRefundAccount(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: customerSupportKeys.cases })
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] })
    },
  })
}
