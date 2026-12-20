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
  updatePurchaseOrderPrices,
} from './api'
import type {
  CreateManualPoPayload,
  CreateSupplierPayload,
  DiscardLotPayload,
  IssueFefoPayload,
  ReceivePoPayload,
  UpdatePoPricesPayload,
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
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminProcurementKeys.all })
      void qc.invalidateQueries({ queryKey: ['admin', 'planning'] })
      void qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}

export function useUpdatePoPrices() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: UpdatePoPricesPayload) => updatePurchaseOrderPrices(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminProcurementKeys.all })
      void qc.invalidateQueries({ queryKey: ['admin', 'planning'] })
      void qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}

export function useSendPo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (po_id: string) => sendPurchaseOrderToSupplier(po_id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminProcurementKeys.all })
      void qc.invalidateQueries({ queryKey: ['admin', 'planning'] })
      void qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}

export function useReceivePo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: ReceivePoPayload) => receivePurchaseOrderGoods(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminProcurementKeys.all })
      void qc.invalidateQueries({ queryKey: ['admin', 'planning'] })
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
      void qc.invalidateQueries({ queryKey: ['admin', 'planning'] })
      void qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
      void qc.invalidateQueries({ queryKey: ['admin', 'support-cases'] })
      void qc.invalidateQueries({ queryKey: ['admin', 'refunds'] })
    },
  })
}

export function useCloseShortPo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (po_id: string) => closeShortPurchaseOrder(po_id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminProcurementKeys.all })
      void qc.invalidateQueries({ queryKey: ['admin', 'planning'] })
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
      void qc.invalidateQueries({ queryKey: ['admin', 'planning'] })
      void qc.invalidateQueries({ queryKey: ['admin', 'production-packing'] })
      void qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}

export interface IssueFefoBatchItem {
  key: string
  label: string
  inventory_lot_id: string
  production_batch_id: string
  qty: number
}

export interface IssueFefoBatchResult {
  succeeded: number
  failed: Array<{ key: string; label: string; error: string }>
}

export function useIssueFefoBatch() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      items,
      delivery_date,
      onProgress,
    }: {
      items: IssueFefoBatchItem[]
      delivery_date: string
      onProgress?: (done: number, total: number) => void
    }): Promise<IssueFefoBatchResult> => {
      let succeeded = 0
      const failed: IssueFefoBatchResult['failed'] = []
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i]
        try {
          await issueFefoToKitchen({
            inventory_lot_id: item.inventory_lot_id,
            production_batch_id: item.production_batch_id,
            qty: item.qty,
            delivery_date,
          })
          succeeded += 1
        } catch (err) {
          failed.push({
            key: item.key,
            label: item.label,
            error: err instanceof Error ? err.message : 'Lỗi không xác định khi xuất FEFO',
          })
        } finally {
          onProgress?.(i + 1, items.length)
        }
      }
      return { succeeded, failed }
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: adminProcurementKeys.all })
      void qc.invalidateQueries({ queryKey: ['admin', 'planning'] })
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
      void qc.invalidateQueries({ queryKey: ['admin', 'planning'] })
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
