import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { isMockEnabled } from '../../shared/api/client'
import {
  createOrderAndPayment,
  expirePaymentLink,
  getAddOnProducts,
  getCheckoutOrder,
  getCustomerAllergenIds,
  getDeliveryFeeQuote,
  readSavedPlanDraft,
  recreatePaymentLink,
  simulatePaymentSuccess,
} from './api'
import type { CheckoutOrderRecord, CreateOrderRequest } from './types'

export const cartCheckoutKeys = {
  addOns: ['cart', 'add-ons'] as const,
  allergens: ['cart', 'customer-allergens'] as const,
  quote: (zoneId: string) => ['cart', 'quote', zoneId] as const,
  checkoutOrder: (orderCode: string) => ['checkout', 'order', orderCode] as const,
}

export function useSavedPlanDraft() {
  return readSavedPlanDraft()
}

export function useAddOnProducts() {
  return useQuery({
    queryKey: cartCheckoutKeys.addOns,
    queryFn: ({ signal }) => getAddOnProducts(signal),
    staleTime: 1000 * 60 * 10,
  })
}

export function useCustomerAllergenIds() {
  return useQuery({
    queryKey: cartCheckoutKeys.allergens,
    queryFn: ({ signal }) => getCustomerAllergenIds(signal),
    staleTime: 1000 * 60 * 5,
  })
}

export function useDeliveryFeeQuote(delivery_zone_id: string) {
  return useQuery({
    queryKey: cartCheckoutKeys.quote(delivery_zone_id),
    queryFn: ({ signal }) => getDeliveryFeeQuote(delivery_zone_id, signal),
    enabled: Boolean(delivery_zone_id),
  })
}

export function useCheckoutOrder(orderCode: string) {
  return useQuery({
    queryKey: cartCheckoutKeys.checkoutOrder(orderCode),
    queryFn: ({ signal }) => getCheckoutOrder(orderCode, signal),
    enabled: Boolean(orderCode),
    refetchInterval: (query) => {
      if (isMockEnabled()) return false
      const data = query.state.data
      if (!data) return false
      return data.order.status === 'PLACED' && data.payment.status === 'UNPAID' ? 5000 : false
    },
  })
}

export function useCreateOrder() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreateOrderRequest) => createOrderAndPayment(payload),
    onSuccess: (created) => {
      queryClient.setQueryData(cartCheckoutKeys.checkoutOrder(created.order.order_code), created)
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}

export function useSimulatePaymentSuccess(orderCode: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => simulatePaymentSuccess(orderCode),
    onSuccess: (updated) => {
      queryClient.setQueryData<CheckoutOrderRecord | null>(
        cartCheckoutKeys.checkoutOrder(orderCode),
        (prev) => ({
          ...updated,
          payment_simulation_enabled:
            updated.payment_simulation_enabled ?? prev?.payment_simulation_enabled,
          payment_instruction: updated.payment_instruction ?? prev?.payment_instruction,
        }),
      )
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'planning'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] })
    },
  })
}

export function useExpirePaymentLink(orderCode: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => expirePaymentLink(orderCode),
    onSuccess: (updated) => {
      queryClient.setQueryData<CheckoutOrderRecord | null>(
        cartCheckoutKeys.checkoutOrder(orderCode),
        (prev) => ({
          ...updated,
          payment_simulation_enabled:
            updated.payment_simulation_enabled ?? prev?.payment_simulation_enabled,
          payment_instruction: updated.payment_instruction ?? prev?.payment_instruction,
        }),
      )
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] })
    },
  })
}

export function useRecreatePaymentLink(orderCode: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => recreatePaymentLink(orderCode),
    onSuccess: (updated) => {
      queryClient.setQueryData(cartCheckoutKeys.checkoutOrder(orderCode), updated)
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] })
    },
  })
}
