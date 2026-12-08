import type { RoleCode, UserStatus } from '../auth-account'
import type { MealSlot } from '../meal-catalog'

export interface AdminPackageItem {
  id: string
  code: string
  name: string
  price: number
  kcal_min: number | null
  kcal_max: number | null
  portion_factor: number
  status: 'ACTIVE' | 'INACTIVE'
  meal_slots: { meal_slot: MealSlot; dish_count: number }[]
}

export interface AdminAddOnItem {
  id: string
  name: string
  price: number
  is_active: boolean
}

export interface RecipeItemRow {
  ingredient_id: string
  ingredient_name: string
  unit: string
  qty_per_portion: number
}

export interface AdminDishItem {
  id: string
  name: string
  kcal: number
  protein_g: number
  carb_g: number
  fat_g: number
  shelf_life_days: number
  is_active: boolean
  allergen_names: string[]
  recipe_items: RecipeItemRow[]
}

export interface AdminWeeklyMenuItem {
  id: string
  week_start_date: string
  week_label: string
  published_at: string | null
  menu_items: {
    id: string
    menu_date: string
    weekday_label: string
    meal_slot: MealSlot
    dish_id: string
  }[]
}

export interface AdminDeliveryZoneItem {
  id: string
  name: string
  district: string
  ward: string | null
  is_active: boolean
}

export interface AdminUserItem {
  id: string
  role_code: RoleCode
  role_name: string
  email: string
  full_name: string
  phone: string | null
  status: UserStatus
}

export interface SystemSettingItem {
  id: string
  setting_key: string
  setting_value: string
  description: string
}

export interface AdminCatalogSystemData {
  packages: AdminPackageItem[]
  add_on_products: AdminAddOnItem[]
  dishes: AdminDishItem[]
  weekly_menus: AdminWeeklyMenuItem[]
  delivery_zones: AdminDeliveryZoneItem[]
  users: AdminUserItem[]
  system_settings: SystemSettingItem[]
}
