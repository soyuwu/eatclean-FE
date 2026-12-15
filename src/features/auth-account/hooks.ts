import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  clearDraftSelectionOnLogout,
  emitCartChanged,
  mergeGuestCartToUser,
} from '../cart-checkout/cartStore'
import {
  createAddress,
  deleteAddress,
  getAccountOverview,
  getCurrentSession,
  getDeliveryZones,
  getDemoAccountPresets,
  login,
  logout,
  register,
  requestPasswordReset,
  setDefaultAddress,
  updateAddress,
  updateCustomerProfile,
  updateUserProfile,
} from './api'
import type {
  AddressUpsertRequest,
  ForgotPasswordRequest,
  LoginRequest,
  RegisterRequest,
  UpdateCustomerProfileRequest,
  UpdateUserProfileRequest,
} from './types'

export const authAccountKeys = {
  session: ['auth', 'session'] as const,
  overview: ['account', 'overview'] as const,
  deliveryZones: ['delivery-zones'] as const,
}

export function useDemoAccountPresets() {
  return getDemoAccountPresets()
}

export function useAuthSession() {
  return useQuery({
    queryKey: authAccountKeys.session,
    queryFn: ({ signal }) => getCurrentSession(signal),
  })
}

export function useAccountOverview() {
  return useQuery({
    queryKey: authAccountKeys.overview,
    queryFn: ({ signal }) => getAccountOverview(signal),
  })
}

export function useDeliveryZones() {
  return useQuery({
    queryKey: authAccountKeys.deliveryZones,
    queryFn: ({ signal }) => getDeliveryZones(signal),
    staleTime: 1000 * 60 * 10,
  })
}

export function useLogin() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: LoginRequest) => login(payload),
    onSuccess: (session) => {
      if (session.role.code === 'CUSTOMER') {
        mergeGuestCartToUser(session.user.id)
      } else {
        emitCartChanged()
      }
      queryClient.setQueryData(authAccountKeys.session, session)
      queryClient.removeQueries({ queryKey: ['checkout'] })
      void queryClient.invalidateQueries({ queryKey: authAccountKeys.overview })
      void queryClient.invalidateQueries({ queryKey: ['tdee'] })
      void queryClient.invalidateQueries({ queryKey: ['cart'] })
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] })
      void queryClient.invalidateQueries({ queryKey: ['customer-support'] })
      void queryClient.invalidateQueries({ queryKey: ['admin'] })
    },
  })
}

export function useRegister() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: RegisterRequest) => register(payload),
    onSuccess: (session) => {
      mergeGuestCartToUser(session.user.id)
      queryClient.setQueryData(authAccountKeys.session, session)
      queryClient.removeQueries({ queryKey: ['checkout'] })
      void queryClient.invalidateQueries({ queryKey: authAccountKeys.overview })
      void queryClient.invalidateQueries({ queryKey: ['tdee'] })
      void queryClient.invalidateQueries({ queryKey: ['cart'] })
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] })
      void queryClient.invalidateQueries({ queryKey: ['customer-support'] })
      void queryClient.invalidateQueries({ queryKey: ['admin'] })
    },
  })
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: (payload: ForgotPasswordRequest) => requestPasswordReset(payload),
  })
}

export function useLogout() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => logout(),
    onSuccess: () => {
      clearDraftSelectionOnLogout()
      queryClient.setQueryData(authAccountKeys.session, null)
      queryClient.setQueryData(authAccountKeys.overview, null)
      queryClient.removeQueries({ queryKey: ['my-orders'] })
      queryClient.removeQueries({ queryKey: ['customer-support'] })
      queryClient.removeQueries({ queryKey: ['tdee'] })
      queryClient.removeQueries({ queryKey: ['cart'] })
      queryClient.removeQueries({ queryKey: ['checkout'] })
      queryClient.removeQueries({ queryKey: ['admin'] })
    },
  })
}

export function useUpdateUserProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: UpdateUserProfileRequest) => updateUserProfile(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: authAccountKeys.session })
      void queryClient.invalidateQueries({ queryKey: authAccountKeys.overview })
    },
  })
}

export function useUpdateCustomerProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: UpdateCustomerProfileRequest) => updateCustomerProfile(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: authAccountKeys.overview })
      void queryClient.invalidateQueries({ queryKey: ['tdee'] })
    },
  })
}

export function useCreateAddress() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: AddressUpsertRequest) => createAddress(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: authAccountKeys.overview })
    },
  })
}

export function useUpdateAddress() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: AddressUpsertRequest }) =>
      updateAddress(id, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: authAccountKeys.overview })
    },
  })
}

export function useSetDefaultAddress() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => setDefaultAddress(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: authAccountKeys.overview })
    },
  })
}

export function useDeleteAddress() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteAddress(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: authAccountKeys.overview })
    },
  })
}
