export type PackageStatus = 'ACTIVE' | 'INACTIVE'

export type MealSlot = 'BREAKFAST' | 'LUNCH' | 'DINNER'

export type PackageCategoryFilter = 'ALL' | 'LOSE_WEIGHT' | 'MAINTAIN' | 'GAIN_MUSCLE' | 'VEGAN'

export interface Package {
  id: string
  code: string
  name: string
  price: number
  kcal_min: number | null
  kcal_max: number | null
  portion_factor: number
  status: PackageStatus
}

export interface PackageMealSlot {
  id: string
  package_id: string
  meal_slot: MealSlot
  dish_count: number
}

export interface Allergen {
  id: string
  name: string
}

export interface Dish {
  id: string
  name: string
  kcal: number
  protein_g: number
  carb_g: number
  fat_g: number
  shelf_life_days: number
  is_active: boolean
}

export interface DishAllergen {
  id: string
  dish_id: string
  allergen_id: string
}

export interface WeeklyMenu {
  id: string
  week_start_date: string
  published_at: string | null
}

export interface MenuItem {
  id: string
  weekly_menu_id: string
  menu_date: string
  meal_slot: MealSlot
  dish_id: string
}

export interface DeliveryZone {
  id: string
  name: string
  district: string
  ward: string | null
  is_active: boolean
}

export interface PackageDetail extends Package {
  meal_slots: PackageMealSlot[]
  total_meals: number
  summary: string
  badge_label: string
  badge_tone: 'brand' | 'success' | 'orange' | 'info' | 'neutral'
  category: Exclude<PackageCategoryFilter, 'ALL'>
  image_url: string
  is_featured: boolean
}

export interface DishDetail extends Dish {
  allergens: Allergen[]
  image_url: string
  description: string
  tags: string[]
}

export interface WeeklyMenuDay {
  menu_date: string
  weekday_label: string
  items: {
    id: string
    meal_slot: MealSlot
    dish: DishDetail
  }[]
}

export interface WeeklyMenuDetail extends WeeklyMenu {
  week_label: string
  days: WeeklyMenuDay[]
}

export interface MealCatalogResponse {
  packages: PackageDetail[]
  weekly_menus: WeeklyMenuDetail[]
  allergens: Allergen[]
  delivery_zones: DeliveryZone[]
}

export interface ScheduledDeliveryDay {
  day_sequence: 1 | 2 | 3 | 4 | 5
  delivery_date: string
  weekday_short: string
  date_short: string
  is_menu_published: boolean
}
