import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  approveAdminRefund,
  cancelAdminOrder,
  getAdminConsultations,
  getAdminOrders,
  getAdminRefunds,
  getAdminSupportCases,
  reconcileAdminRefund,
  rejectAdminRefund,
  replyAdminConsultation,
  resolveAdminSupportCase,
  retryFailedAdminRefund,
  updateAdminSupportCaseBankAccount,
} from './api'
import type {
  CancelOrderPayload,
  RejectRefundPayload,
  ResolveSupportCasePayload,
  UpdateSupportCaseBankPayload,
} from './types'

export const adminCskhKeys = {
  orders: ['admin', 'orders'] as const,
  cases: ['admin', 'support-cases'] as const,
  consultations: ['admin', 'consultations'] as const,
  refunds: ['admin', 'refunds'] as const,
}

export function useAdminOrders() {
  return useQuery({
    queryKey: adminCskhKeys.orders,
    queryFn: ({ signal }) => getAdminOrders(signal),
  })
}

export function useCancelAdminOrder() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: CancelOrderPayload) => cancelAdminOrder(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminCskhKeys.orders })
      void queryClient.invalidateQueries({ queryKey: adminCskhKeys.cases })
      void queryClient.invalidateQueries({ queryKey: adminCskhKeys.refunds })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] })
      void queryClient.invalidateQueries({ queryKey: ['checkout'] })
      void queryClient.invalidateQueries({ queryKey: ['customer-support'] })
    },
  })
}

export function useAdminSupportCases() {
  return useQuery({
    queryKey: adminCskhKeys.cases,
    queryFn: ({ signal }) => getAdminSupportCases(signal),
  })
}

export function useUpdateAdminSupportCaseBankAccount() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: UpdateSupportCaseBankPayload) =>
      updateAdminSupportCaseBankAccount(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminCskhKeys.cases })
      void queryClient.invalidateQueries({ queryKey: adminCskhKeys.refunds })
      void queryClient.invalidateQueries({ queryKey: ['customer-support'] })
    },
  })
}

export function useResolveAdminSupportCase() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: ResolveSupportCasePayload) => resolveAdminSupportCase(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminCskhKeys.cases })
      void queryClient.invalidateQueries({ queryKey: adminCskhKeys.refunds })
      void queryClient.invalidateQueries({ queryKey: adminCskhKeys.orders })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
      void queryClient.invalidateQueries({ queryKey: ['customer-support'] })
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] })
    },
  })
}

export function useAdminConsultations() {
  return useQuery({
    queryKey: adminCskhKeys.consultations,
    queryFn: ({ signal }) => getAdminConsultations(signal),
  })
}

export function useReplyAdminConsultation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ ticket_id, reply }: { ticket_id: string; reply: string }) =>
      replyAdminConsultation(ticket_id, reply),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminCskhKeys.consultations })
      void queryClient.invalidateQueries({ queryKey: ['customer-support', 'consultations'] })
    },
  })
}

export function useAdminRefunds() {
  return useQuery({
    queryKey: adminCskhKeys.refunds,
    queryFn: ({ signal }) => getAdminRefunds(signal),
  })
}

export function useApproveAdminRefund() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (refund_id: string) => approveAdminRefund(refund_id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminCskhKeys.refunds })
      void queryClient.invalidateQueries({ queryKey: adminCskhKeys.cases })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
      void queryClient.invalidateQueries({ queryKey: ['customer-support'] })
    },
  })
}

export function useRetryFailedAdminRefund() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (refund_id: string) => retryFailedAdminRefund(refund_id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminCskhKeys.refunds })
      void queryClient.invalidateQueries({ queryKey: adminCskhKeys.cases })
      void queryClient.invalidateQueries({ queryKey: ['customer-support'] })
    },
  })
}

export function useRejectAdminRefund() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: RejectRefundPayload) => rejectAdminRefund(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminCskhKeys.refunds })
      void queryClient.invalidateQueries({ queryKey: adminCskhKeys.cases })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
      void queryClient.invalidateQueries({ queryKey: ['customer-support'] })
    },
  })
}

export function useReconcileAdminRefund() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (refund_id: string) => reconcileAdminRefund(refund_id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminCskhKeys.refunds })
      void queryClient.invalidateQueries({ queryKey: adminCskhKeys.cases })
      void queryClient.invalidateQueries({ queryKey: adminCskhKeys.orders })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
      void queryClient.invalidateQueries({ queryKey: ['customer-support'] })
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] })
    },
  })
}
