import {
  ADMIN_STORAGE_KEYS,
  readOrSeedAdminCatalog,
  syncAdminUsersToAuthStorage,
} from '../../shared/admin/mockSync'
import { apiRequest, isMockEnabled, mockDelay } from '../../shared/api/client'
import type { RoleCode, UserStatus } from '../auth-account'
import { MOCK_ROLES } from '../auth-account/mock'
import type { MealSlot } from '../meal-catalog'
import { addDays, toIsoDate } from '../meal-catalog/schedule'
import type {
  AdminAddOnItem,
  AdminCatalogSystemData,
  AdminDishItem,
  AdminPackageItem,
  AdminUserItem,
  AdminWeeklyMenuItem,
  RecipeItemRow,
  SystemSettingItem,
} from './types'

const STORAGE_KEY = ADMIN_STORAGE_KEYS.catalog
const WEEKDAY_NAMES = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu']
const SLOTS: MealSlot[] = ['BREAKFAST', 'LUNCH', 'DINNER']

function loadMock(): AdminCatalogSystemData {
  return readOrSeedAdminCatalog()
}

function saveMock(data: AdminCatalogSystemData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch {
    // ignore
  }
}

export async function getCatalogSystemData(
  signal?: AbortSignal,
): Promise<AdminCatalogSystemData> {
  if (isMockEnabled()) {
    await mockDelay(200, signal)
    return loadMock()
  }
  return apiRequest<AdminCatalogSystemData>('/admin/catalog-system', { signal })
}

export interface UpsertAdminUserPayload {
  id?: string
  full_name: string
  email: string
  phone: string | null
  role_code: RoleCode
  status: UserStatus
  password?: string
}

export async function upsertAdminUser(payload: UpsertAdminUserPayload): Promise<AdminUserItem> {
  if (isMockEnabled()) {
    await mockDelay(200)
    const data = loadMock()
    const normalizedEmail = payload.email.trim().toLowerCase()
    const duplicate = data.users.find(
      (u) => u.email.toLowerCase() === normalizedEmail && u.id !== payload.id,
    )
    if (duplicate) {
      throw new Error('Email này đã tồn tại trong hệ thống.')
    }

    if (payload.id) {
      const target = data.users.find((u) => u.id === payload.id)
      if (!target) throw new Error('Không tìm thấy tài khoản.')
      target.full_name = payload.full_name.trim()
      target.email = normalizedEmail
      target.phone = payload.phone?.trim() || null
      target.role_code = payload.role_code
      target.role_name = MOCK_ROLES[payload.role_code].name
      target.status = payload.status
      saveMock(data)
      syncAdminUsersToAuthStorage(data.users)
      return target
    }

    const created: AdminUserItem = {
      id: `user-${Date.now()}`,
      full_name: payload.full_name.trim(),
      email: normalizedEmail,
      phone: payload.phone?.trim() || null,
      role_code: payload.role_code,
      role_name: MOCK_ROLES[payload.role_code].name,
      status: payload.status,
    }
    data.users.unshift(created)
    saveMock(data)
    syncAdminUsersToAuthStorage(data.users)
    return created
  }

  const userBody: Record<string, unknown> = {
    full_name: payload.full_name.trim(),
    email: payload.email.trim().toLowerCase(),
    phone: payload.phone?.trim() || null,
    role_code: payload.role_code,
    status: payload.status,
  }
  if (typeof payload.password === 'string' && payload.password.length > 0) {
    userBody.password = payload.password
  }

  if (payload.id) {
    return apiRequest<AdminUserItem>(`/admin/users/${encodeURIComponent(payload.id)}`, {
      method: 'PUT',
      body: userBody,
    })
  }
  return apiRequest<AdminUserItem>('/admin/users', { method: 'POST', body: userBody })
}

export async function updateUserRoleOrStatus(
  user_id: string,
  payload: { role_code?: RoleCode; status?: UserStatus },
): Promise<void> {
  if (isMockEnabled()) {
    await mockDelay(180)
    const data = loadMock()
    const user = data.users.find((u) => u.id === user_id)
    if (!user) throw new Error('Không tìm thấy tài khoản.')
    if (payload.role_code) {
      user.role_code = payload.role_code
      user.role_name = MOCK_ROLES[payload.role_code].name
    }
    if (payload.status) {
      user.status = payload.status
    }
    saveMock(data)
    syncAdminUsersToAuthStorage(data.users)
    return
  }
  await apiRequest<void>(`/admin/users/${user_id}`, { method: 'PATCH', body: payload })
}

export interface UpsertAdminPackagePayload {
  id?: string
  code: string
  name: string
  price: number
  kcal_min: number | null
  kcal_max: number | null
  portion_factor: number
  status: 'ACTIVE' | 'INACTIVE'
}

export async function upsertAdminPackage(
  payload: UpsertAdminPackagePayload,
): Promise<AdminPackageItem> {
  if (isMockEnabled()) {
    await mockDelay(200)
    const data = loadMock()
    const codeUpper = payload.code.trim().toUpperCase()
    if (payload.id) {
      const target = data.packages.find((p) => p.id === payload.id)
      if (!target) throw new Error('Không tìm thấy gói ăn.')
      target.code = codeUpper
      target.name = payload.name.trim()
      target.price = payload.price
      target.kcal_min = payload.kcal_min
      target.kcal_max = payload.kcal_max
      target.portion_factor = payload.portion_factor
      target.status = payload.status
      saveMock(data)
      return target
    }
    const created: AdminPackageItem = {
      id: `pkg-${Date.now()}`,
      code: codeUpper,
      name: payload.name.trim(),
      price: payload.price,
      kcal_min: payload.kcal_min,
      kcal_max: payload.kcal_max,
      portion_factor: payload.portion_factor,
      status: payload.status,
      meal_slots: [
        { meal_slot: 'LUNCH', dish_count: 1 },
        { meal_slot: 'DINNER', dish_count: 1 },
      ],
    }
    data.packages.unshift(created)
    saveMock(data)
    return created
  }
  const { id: pkgId, ...pkgBody } = payload
  return apiRequest<AdminPackageItem>(
    pkgId ? `/admin/packages/${encodeURIComponent(pkgId)}` : '/admin/packages',
    { method: pkgId ? 'PUT' : 'POST', body: pkgBody },
  )
}

export interface UpsertAdminAddOnPayload {
  id?: string
  name: string
  price: number
  is_active: boolean
}

export async function upsertAdminAddOn(payload: UpsertAdminAddOnPayload): Promise<AdminAddOnItem> {
  if (isMockEnabled()) {
    await mockDelay(180)
    const data = loadMock()
    if (payload.id) {
      const target = data.add_on_products.find((a) => a.id === payload.id)
      if (!target) throw new Error('Không tìm thấy sản phẩm bán kèm.')
      target.name = payload.name.trim()
      target.price = payload.price
      target.is_active = payload.is_active
      saveMock(data)
      return target
    }
    const created: AdminAddOnItem = {
      id: `addon-${Date.now()}`,
      name: payload.name.trim(),
      price: payload.price,
      is_active: payload.is_active,
    }
    data.add_on_products.unshift(created)
    saveMock(data)
    return created
  }
  const { id: addOnId, ...addOnBody } = payload
  return apiRequest<AdminAddOnItem>(
    addOnId ? `/admin/add-ons/${encodeURIComponent(addOnId)}` : '/admin/add-ons',
    { method: addOnId ? 'PUT' : 'POST', body: addOnBody },
  )
}

export interface UpsertAdminDishPayload {
  id?: string
  name: string
  kcal: number
  protein_g: number
  carb_g: number
  fat_g: number
  shelf_life_days: number
  allergen_names: string[]
  is_active: boolean
}

export async function upsertAdminDish(payload: UpsertAdminDishPayload): Promise<AdminDishItem> {
  if (isMockEnabled()) {
    await mockDelay(200)
    const data = loadMock()
    if (payload.id) {
      const target = data.dishes.find((d) => d.id === payload.id)
      if (!target) throw new Error('Không tìm thấy món ăn.')
      target.name = payload.name.trim()
      target.kcal = payload.kcal
      target.protein_g = payload.protein_g
      target.carb_g = payload.carb_g
      target.fat_g = payload.fat_g
      target.shelf_life_days = payload.shelf_life_days
      target.allergen_names = payload.allergen_names
      target.is_active = payload.is_active
      saveMock(data)
      return target
    }
    const created: AdminDishItem = {
      id: `dish-${Date.now()}`,
      name: payload.name.trim(),
      kcal: payload.kcal,
      protein_g: payload.protein_g,
      carb_g: payload.carb_g,
      fat_g: payload.fat_g,
      shelf_life_days: payload.shelf_life_days,
      is_active: payload.is_active,
      allergen_names: payload.allergen_names,
      recipe_items: [],
    }
    data.dishes.unshift(created)
    saveMock(data)
    return created
  }
  const { id: dishId, ...dishBody } = payload
  return apiRequest<AdminDishItem>(
    dishId ? `/admin/dishes/${encodeURIComponent(dishId)}` : '/admin/dishes',
    { method: dishId ? 'PUT' : 'POST', body: dishBody },
  )
}

export async function saveDishRecipe(
  dish_id: string,
  recipe_items: RecipeItemRow[],
): Promise<void> {
  if (isMockEnabled()) {
    await mockDelay(200)
    const data = loadMock()
    const dish = data.dishes.find((d) => d.id === dish_id)
    if (!dish) throw new Error('Không tìm thấy món ăn.')
    dish.recipe_items = recipe_items
    saveMock(data)
    return
  }
  await apiRequest<void>(`/admin/dishes/${dish_id}/recipe`, {
    method: 'PUT',
    body: { recipe_items },
  })
}

export interface UpsertWeeklyMenuPayload {
  id?: string
  week_start_date: string
  week_label: string
  slot_dish_map: Record<string, string> // key: `${dayIndex}-${meal_slot}` -> dish_id
}

function findMenuDishViolations(
  menuItems: AdminWeeklyMenuItem['menu_items'],
  dishes: AdminDishItem[],
): string[] {
  const dishMap = new Map(dishes.map((d) => [d.id, d]))
  const issues = new Set<string>()
  for (const mi of menuItems) {
    const dish = dishMap.get(mi.dish_id)
    if (!dish) {
      issues.add('Món ăn không tồn tại')
      continue
    }
    const missingRecipe = dish.recipe_items.length === 0
    const missingNutrition =
      dish.kcal <= 0 || (dish.protein_g <= 0 && dish.carb_g <= 0 && dish.fat_g <= 0)
    if (missingRecipe || missingNutrition) {
      const reasons: string[] = []
      if (missingRecipe) reasons.push('thiếu công thức định lượng')
      if (missingNutrition) reasons.push('thiếu chỉ số kcal/macro')
      issues.add(`${dish.name} (${reasons.join(', ')})`)
    }
  }
  return Array.from(issues)
}

export async function upsertWeeklyMenu(
  payload: UpsertWeeklyMenuPayload,
): Promise<AdminWeeklyMenuItem> {
  if (isMockEnabled()) {
    await mockDelay(220)
    const data = loadMock()
    const [y, m, d] = payload.week_start_date.split('-').map(Number)
    const startDate = new Date(y, (m || 1) - 1, d || 1)
    const fallbackDishId = data.dishes[0]?.id ?? ''

    const formatShort = (date: Date) =>
      `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`

    const menuItems: AdminWeeklyMenuItem['menu_items'] = []
    for (let dayIdx = 0; dayIdx < 5; dayIdx += 1) {
      const dateObj = addDays(startDate, dayIdx)
      const iso = toIsoDate(dateObj)
      for (const slot of SLOTS) {
        const chosenDishId = payload.slot_dish_map[`${dayIdx}-${slot}`] || fallbackDishId
        menuItems.push({
          id: `mi-${Date.now()}-${dayIdx}-${slot}`,
          menu_date: iso,
          weekday_label: `${WEEKDAY_NAMES[dayIdx]} · ${formatShort(dateObj)}`,
          meal_slot: slot,
          dish_id: chosenDishId,
        })
      }
    }

    if (payload.id) {
      const target = data.weekly_menus.find((w) => w.id === payload.id)
      if (!target) throw new Error('Không tìm thấy thực đơn tuần.')
      if (target.published_at) {
        const violations = findMenuDishViolations(menuItems, data.dishes)
        if (violations.length > 0) {
          throw new Error(
            `Không thể lưu thực đơn đang công bố do còn món chưa đạt chuẩn: ${violations.join('; ')}.`,
          )
        }
      }
      target.week_start_date = payload.week_start_date
      target.week_label = payload.week_label.trim()
      target.menu_items = menuItems
      saveMock(data)
      return target
    }

    const created: AdminWeeklyMenuItem = {
      id: `wm-${Date.now()}`,
      week_start_date: payload.week_start_date,
      week_label: payload.week_label.trim(),
      published_at: null,
      menu_items: menuItems,
    }
    data.weekly_menus.push(created)
    saveMock(data)
    return created
  }

  const { id: menuId, ...menuBody } = payload
  return apiRequest<AdminWeeklyMenuItem>(
    menuId ? `/admin/weekly-menus/${encodeURIComponent(menuId)}` : '/admin/weekly-menus',
    { method: menuId ? 'PUT' : 'POST', body: menuBody },
  )
}

export async function publishWeeklyMenu(weekly_menu_id: string): Promise<void> {
  if (isMockEnabled()) {
    await mockDelay(220)
    const data = loadMock()
    const menu = data.weekly_menus.find((w) => w.id === weekly_menu_id)
    if (!menu) throw new Error('Không tìm thấy thực đơn tuần.')

    const violations = findMenuDishViolations(menu.menu_items, data.dishes)
    if (violations.length > 0) {
      throw new Error(`Không thể công bố thực đơn: ${violations.join('; ')}.`)
    }

    menu.published_at = new Date().toISOString()
    saveMock(data)
    return
  }
  await apiRequest<void>(`/admin/weekly-menus/${weekly_menu_id}/publish`, { method: 'POST' })
}

export async function updateSystemSetting(
  setting_id: string,
  setting_value: string,
): Promise<SystemSettingItem> {
  if (isMockEnabled()) {
    await mockDelay(180)
    const data = loadMock()
    const target = data.system_settings.find((s) => s.id === setting_id)
    if (!target) throw new Error('Không tìm thấy tham số hệ thống.')
    if (!setting_value.trim()) throw new Error('Giá trị tham số không được để trống.')
    target.setting_value = setting_value.trim()
    saveMock(data)
    return target
  }
  return apiRequest<SystemSettingItem>(`/admin/system-settings/${setting_id}`, {
    method: 'PATCH',
    body: { setting_value },
  })
}

export async function toggleZoneActive(zone_id: string): Promise<void> {
  if (isMockEnabled()) {
    await mockDelay(180)
    const data = loadMock()
    const zone = data.delivery_zones.find((z) => z.id === zone_id)
    if (zone) {
      zone.is_active = !zone.is_active
      saveMock(data)
    }
    return
  }
  await apiRequest<void>(`/admin/delivery-zones/${zone_id}/toggle`, { method: 'PATCH' })
}
