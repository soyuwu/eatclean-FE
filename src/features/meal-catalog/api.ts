import { readAdminCatalogIfPresent } from '../../shared/admin/mockSync'
import { apiRequest, isMockEnabled, mockDelay } from '../../shared/api/client'
import {
  MOCK_ALLERGENS,
  MOCK_DISHES,
  MOCK_PACKAGES,
  buildMockCatalog,
} from './mock'
import type {
  DishDetail,
  MealCatalogResponse,
  MealSlot,
  PackageDetail,
  WeeklyMenuDetail,
} from './types'

const DRAFT_SELECTION_KEY = 'eatclean_selected_plan_draft_v1'

export interface SelectedPlanDraft {
  package_id: string
  package_code: string
  delivery_zone_id: string
  start_delivery_date: string
  saved_at: string
}

export function buildEffectiveMockCatalog(): MealCatalogResponse {
  const base = buildMockCatalog()
  const adminCatalog = readAdminCatalogIfPresent()
  if (!adminCatalog) return base

  const basePkgById = new Map(MOCK_PACKAGES.map((p) => [p.id, p]))
  const basePkgByCode = new Map(MOCK_PACKAGES.map((p) => [p.code.toUpperCase(), p]))
  const allergenByName = new Map(MOCK_ALLERGENS.map((a) => [a.name.toLowerCase(), a]))
  const baseDishById = new Map(MOCK_DISHES.map((d) => [d.id, d]))

  const packages: PackageDetail[] = adminCatalog.packages
    .filter((p) => p.status === 'ACTIVE')
    .map((p) => {
      const ref = basePkgById.get(p.id) ?? basePkgByCode.get(p.code.toUpperCase())
      const mealSlots = p.meal_slots.map((s, idx) => ({
        id: ref?.meal_slots[idx]?.id ?? `ms-${p.id}-${s.meal_slot}`,
        package_id: p.id,
        meal_slot: s.meal_slot,
        dish_count: s.dish_count,
      }))
      const totalMeals = mealSlots.reduce((sum, s) => sum + s.dish_count * 5, 0)
      return {
        id: p.id,
        code: p.code,
        name: p.name,
        price: p.price,
        kcal_min: p.kcal_min,
        kcal_max: p.kcal_max,
        portion_factor: p.portion_factor,
        status: p.status,
        meal_slots: mealSlots,
        total_meals: totalMeals || ref?.total_meals || 10,
        summary: ref?.summary ?? 'Gói ăn chuẩn EatClean 5 ngày, cân bằng dinh dưỡng mỗi bữa.',
        badge_label: ref?.badge_label ?? 'Gói 5 ngày',
        badge_tone: ref?.badge_tone ?? 'brand',
        category: ref?.category ?? 'MAINTAIN',
        image_url: ref?.image_url ?? '/images/pkg-fit3.jpg',
        is_featured: ref?.is_featured ?? false,
      }
    })

  const dishDetailById = new Map<string, DishDetail>()
  for (const d of adminCatalog.dishes) {
    const ref = baseDishById.get(d.id)
    dishDetailById.set(d.id, {
      id: d.id,
      name: d.name,
      kcal: d.kcal,
      protein_g: d.protein_g,
      carb_g: d.carb_g,
      fat_g: d.fat_g,
      shelf_life_days: d.shelf_life_days,
      is_active: d.is_active,
      allergens: d.allergen_names
        .map((name) => allergenByName.get(name.toLowerCase()))
        .filter((a): a is NonNullable<typeof a> => Boolean(a)),
      image_url: ref?.image_url ?? '/images/hero-meal.jpg',
      description: ref?.description ?? 'Suất ăn EatClean chế biến tươi mỗi ngày, cân bằng macro.',
      tags: ref?.tags ?? ['EatClean'],
    })
  }

  const slotOrder: Record<MealSlot, number> = { BREAKFAST: 0, LUNCH: 1, DINNER: 2 }
  const publishedAdminMenus: WeeklyMenuDetail[] = adminCatalog.weekly_menus
    .filter((wm) => wm.published_at !== null)
    .sort((a, b) => a.week_start_date.localeCompare(b.week_start_date))
    .map((wm) => {
      const byDate = new Map<
        string,
        { menu_date: string; weekday_label: string; items: { id: string; meal_slot: MealSlot; dish: DishDetail }[] }
      >()
      for (const mi of wm.menu_items) {
        const dish = dishDetailById.get(mi.dish_id) ?? MOCK_DISHES[0]
        const existing = byDate.get(mi.menu_date)
        if (existing) {
          existing.items.push({ id: mi.id, meal_slot: mi.meal_slot, dish })
        } else {
          byDate.set(mi.menu_date, {
            menu_date: mi.menu_date,
            weekday_label: mi.weekday_label,
            items: [{ id: mi.id, meal_slot: mi.meal_slot, dish }],
          })
        }
      }
      const days = Array.from(byDate.values())
        .sort((a, b) => a.menu_date.localeCompare(b.menu_date))
        .map((day) => ({
          ...day,
          items: day.items.sort((a, b) => slotOrder[a.meal_slot] - slotOrder[b.meal_slot]),
        }))
      return {
        id: wm.id,
        week_start_date: wm.week_start_date,
        published_at: wm.published_at,
        week_label: wm.week_label,
        days,
      }
    })

  return {
    packages: packages.length > 0 ? packages : base.packages,
    weekly_menus: publishedAdminMenus.length > 0 ? publishedAdminMenus : base.weekly_menus,
    allergens: base.allergens,
    delivery_zones:
      adminCatalog.delivery_zones.length > 0 ? adminCatalog.delivery_zones : base.delivery_zones,
  }
}

export async function getMealCatalog(signal?: AbortSignal): Promise<MealCatalogResponse> {
  if (isMockEnabled()) {
    await mockDelay(250, signal)
    return buildEffectiveMockCatalog()
  }
  return apiRequest<MealCatalogResponse>('/catalog', { signal })
}

export async function getFeaturedPackages(signal?: AbortSignal): Promise<PackageDetail[]> {
  if (isMockEnabled()) {
    await mockDelay(200, signal)
    return buildEffectiveMockCatalog().packages.filter((p) => p.is_featured)
  }
  return apiRequest<PackageDetail[]>('/packages?featured=true', { signal })
}

export function saveSelectedPlanDraft(draft: SelectedPlanDraft): void {
  try {
    window.localStorage.setItem(DRAFT_SELECTION_KEY, JSON.stringify(draft))
  } catch {
    // Ignore storage errors
  }
}
