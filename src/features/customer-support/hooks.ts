import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createConsultation,
  getBankOptions,
  getComplaintEligibleDeliveries,
  getConsultations,
  getSupportCases,
  submitComplaint,
  submitRefundAccount,
} from './api'
import type {
  CreateConsultationRequest,
  SubmitComplaintRequest,
  SubmitRefundAccountRequest,
} from './types'

export const customerSupportKeys = {
  cases: ['customer-support', 'cases'] as const,
  eligibleDeliveries: ['customer-support', 'eligible-deliveries'] as const,
  consultations: ['customer-support', 'consultations'] as const,
}

export function useBankOptions() {
  return getBankOptions()
}

export function useSupportCases(enabled = true) {
  return useQuery({
    queryKey: customerSupportKeys.cases,
    queryFn: ({ signal }) => getSupportCases(signal),
    enabled,
  })
}

export function useComplaintEligibleDeliveries(enabled = true) {
  return useQuery({
    queryKey: customerSupportKeys.eligibleDeliveries,
    queryFn: ({ signal }) => getComplaintEligibleDeliveries(signal),
    enabled,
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
      void queryClient.invalidateQueries({ queryKey: ['admin', 'support-cases'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'refunds'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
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
      void queryClient.invalidateQueries({ queryKey: ['admin', 'support-cases'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'refunds'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}

export function useConsultations(enabled = true) {
  return useQuery({
    queryKey: customerSupportKeys.consultations,
    queryFn: ({ signal }) => getConsultations(signal),
    enabled,
  })
}

export function useCreateConsultation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreateConsultationRequest) => createConsultation(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: customerSupportKeys.consultations })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'consultations'] })
    },
  })
}
