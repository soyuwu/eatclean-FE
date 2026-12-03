import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  approvePurchaseOrder,
  closeShortPurchaseOrder,
  createManualPurchaseOrder,
  createSupplier,
  discardInventoryLot,
  getProcurementInventoryData,
  issueFefoToKitchen,
  receivePurchaseOrderGoods,
  resolvePoShortage,
  sendPurchaseOrderToSupplier,
  toggleSupplierActive,
} from './api'
import type {
  CreateManualPoPayload,
  CreateSupplierPayload,
  DiscardLotPayload,
  IssueFefoPayload,
  ReceivePoPayload,
} from './types'

export const adminProcurementKeys = {
  all: ['admin', 'procurement-inventory'] as const,
}

export function useProcurementInventory() {
  return useQuery({
    queryKey: adminProcurementKeys.all,
    queryFn: ({ signal }) => getProcurementInventoryData(signal),
  })
}

export function useApprovePo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (po_id: string) => approvePurchaseOrder(po_id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: adminProcurementKeys.all }),
  })
}

export function useSendPo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (po_id: string) => sendPurchaseOrderToSupplier(po_id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: adminProcurementKeys.all }),
  })
}

export function useReceivePo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: ReceivePoPayload) => receivePurchaseOrderGoods(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminProcurementKeys.all })
      void qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}

export function useResolvePoShortage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      po_id,
      strategy,
    }: {
      po_id: string
      strategy: 'EMERGENCY_PO' | 'SHORTAGE_P6'
    }) => resolvePoShortage(po_id, strategy),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminProcurementKeys.all })
      void qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}

export function useCloseShortPo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (po_id: string) => closeShortPurchaseOrder(po_id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminProcurementKeys.all })
      void qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}

export function useIssueFefo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: IssueFefoPayload) => issueFefoToKitchen(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminProcurementKeys.all })
      void qc.invalidateQueries({ queryKey: ['admin', 'production-packing'] })
      void qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}

export function useDiscardLot() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: DiscardLotPayload) => discardInventoryLot(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminProcurementKeys.all })
      void qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}

export function useCreateManualPo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreateManualPoPayload) => createManualPurchaseOrder(payload),
    onSuccess: () => void qc.invalidateQueries({ queryKey: adminProcurementKeys.all }),
  })
}

export function useCreateSupplier() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreateSupplierPayload) => createSupplier(payload),
    onSuccess: () => void qc.invalidateQueries({ queryKey: adminProcurementKeys.all }),
  })
}

export function useToggleSupplierActive() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (supplier_id: string) => toggleSupplierActive(supplier_id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: adminProcurementKeys.all }),
  })
}
