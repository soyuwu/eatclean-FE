import { apiRequest, isMockEnabled, mockDelay } from '../../shared/api/client'
import { buildMockCatalog } from './mock'
import type { MealCatalogResponse, PackageDetail } from './types'

const DRAFT_SELECTION_KEY = 'eatclean_selected_plan_draft_v1'

export interface SelectedPlanDraft {
  package_id: string
  package_code: string
  delivery_zone_id: string
  start_delivery_date: string
  saved_at: string
}

export async function getMealCatalog(signal?: AbortSignal): Promise<MealCatalogResponse> {
  if (isMockEnabled()) {
    await mockDelay(250, signal)
    return buildMockCatalog()
  }
  return apiRequest<MealCatalogResponse>('/catalog', { signal })
}

export async function getFeaturedPackages(signal?: AbortSignal): Promise<PackageDetail[]> {
  if (isMockEnabled()) {
    await mockDelay(200, signal)
    return buildMockCatalog().packages.filter((p) => p.is_featured)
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
