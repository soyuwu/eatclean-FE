import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { RoleCode, UserStatus } from '../auth-account'
import {
  getCatalogSystemData,
  publishWeeklyMenu,
  saveDishRecipe,
  toggleZoneActive,
  updateSystemSetting,
  updateUserRoleOrStatus,
  upsertAdminAddOn,
  upsertAdminDish,
  upsertAdminPackage,
  upsertAdminUser,
  upsertWeeklyMenu,
} from './api'
import type {
  UpsertAdminAddOnPayload,
  UpsertAdminDishPayload,
  UpsertAdminPackagePayload,
  UpsertAdminUserPayload,
  UpsertWeeklyMenuPayload,
} from './api'
import type { RecipeItemRow } from './types'

export const adminCatalogKeys = {
  all: ['admin', 'catalog-system'] as const,
}

export function useCatalogSystemData(enabled = true) {
  return useQuery({
    queryKey: adminCatalogKeys.all,
    queryFn: ({ signal }) => getCatalogSystemData(signal),
    enabled,
  })
}

export function useUpsertAdminUser() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: UpsertAdminUserPayload) => upsertAdminUser(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminCatalogKeys.all })
      void qc.invalidateQueries({ queryKey: ['auth', 'session'] })
    },
  })
}

export function useUpdateUserRoleOrStatus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({
      user_id,
      payload,
    }: {
      user_id: string
      payload: { role_code?: RoleCode; status?: UserStatus }
    }) => updateUserRoleOrStatus(user_id, payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminCatalogKeys.all })
      void qc.invalidateQueries({ queryKey: ['auth', 'session'] })
    },
  })
}

export function useUpsertAdminPackage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: UpsertAdminPackagePayload) => upsertAdminPackage(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminCatalogKeys.all })
      void qc.invalidateQueries({ queryKey: ['meal-catalog'] })
    },
  })
}

export function useUpsertAdminAddOn() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: UpsertAdminAddOnPayload) => upsertAdminAddOn(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminCatalogKeys.all })
      void qc.invalidateQueries({ queryKey: ['meal-catalog'] })
      void qc.invalidateQueries({ queryKey: ['cart', 'add-ons'] })
    },
  })
}

export function useUpsertAdminDish() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: UpsertAdminDishPayload) => upsertAdminDish(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminCatalogKeys.all })
      void qc.invalidateQueries({ queryKey: ['meal-catalog'] })
      void qc.invalidateQueries({ queryKey: ['admin', 'planning'] })
    },
  })
}

export function useSaveDishRecipe() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ dish_id, recipe_items }: { dish_id: string; recipe_items: RecipeItemRow[] }) =>
      saveDishRecipe(dish_id, recipe_items),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminCatalogKeys.all })
      void qc.invalidateQueries({ queryKey: ['admin', 'planning'] })
    },
  })
}

export function useUpsertWeeklyMenu() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: UpsertWeeklyMenuPayload) => upsertWeeklyMenu(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminCatalogKeys.all })
      void qc.invalidateQueries({ queryKey: ['meal-catalog'] })
    },
  })
}

export function usePublishWeeklyMenu() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (weekly_menu_id: string) => publishWeeklyMenu(weekly_menu_id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminCatalogKeys.all })
      void qc.invalidateQueries({ queryKey: ['meal-catalog'] })
    },
  })
}

export function useToggleZoneActive() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (zone_id: string) => toggleZoneActive(zone_id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminCatalogKeys.all })
      void qc.invalidateQueries({ queryKey: ['delivery-zones'] })
      void qc.invalidateQueries({ queryKey: ['meal-catalog'] })
    },
  })
}

export function useUpdateSystemSetting() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ setting_id, setting_value }: { setting_id: string; setting_value: string }) =>
      updateSystemSetting(setting_id, setting_value),
    onSuccess: () => void qc.invalidateQueries({ queryKey: adminCatalogKeys.all }),
  })
}
