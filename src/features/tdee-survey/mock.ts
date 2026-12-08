import type { CustomerProfile } from '../auth-account'
import { INITIAL_CUSTOMER_PROFILE } from '../auth-account/mock'
import { MOCK_ALLERGENS, MOCK_PACKAGES } from '../meal-catalog/mock'
import { computeTdeeResult } from './calculator'
import type {
  CustomerAllergy,
  TdeeBootstrapResponse,
  TdeeCalculationResult,
  TdeeSurveyInput,
} from './types'

const SURVEY_RESULT_STORAGE_KEY = 'eatclean_tdee_survey_v1'
const SHARED_PROFILE_STORAGE_KEY = 'eatclean_mock_profile_v1'
const SHARED_ALLERGIES_STORAGE_KEY = 'eatclean_mock_allergies_v1'

interface StoredTdeeState {
  customer_profile: CustomerProfile
  customer_allergies: CustomerAllergy[]
  last_result: TdeeCalculationResult | null
}

const DEFAULT_ALLERGIES: CustomerAllergy[] = [
  {
    id: '01937200-0000-7000-8000-000000000001',
    customer_profile_id: INITIAL_CUSTOMER_PROFILE.id,
    allergen_id: MOCK_ALLERGENS[0].id, // Đậu phộng
  },
]

function readJsonStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeJsonStorage<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore storage quota errors in mock mode
  }
}

function readStoredState(): StoredTdeeState {
  const storedSurvey = readJsonStorage<Partial<StoredTdeeState> | null>(
    SURVEY_RESULT_STORAGE_KEY,
    null,
  )
  const customer_profile = readJsonStorage<CustomerProfile>(
    SHARED_PROFILE_STORAGE_KEY,
    storedSurvey?.customer_profile ?? INITIAL_CUSTOMER_PROFILE,
  )
  const customer_allergies = readJsonStorage<CustomerAllergy[]>(
    SHARED_ALLERGIES_STORAGE_KEY,
    storedSurvey?.customer_allergies ?? DEFAULT_ALLERGIES,
  )

  return {
    customer_profile,
    customer_allergies,
    last_result: storedSurvey?.last_result ?? null,
  }
}

function writeStoredState(state: StoredTdeeState): void {
  writeJsonStorage(SHARED_PROFILE_STORAGE_KEY, state.customer_profile)
  writeJsonStorage(SHARED_ALLERGIES_STORAGE_KEY, state.customer_allergies)
  writeJsonStorage(SURVEY_RESULT_STORAGE_KEY, state)
}

export function getMockTdeeBootstrap(): TdeeBootstrapResponse {
  const state = readStoredState()
  return {
    customer_profile: state.customer_profile,
    customer_allergies: state.customer_allergies,
    allergens: MOCK_ALLERGENS,
    packages: MOCK_PACKAGES,
    last_result: state.last_result,
  }
}

export function submitMockTdeeSurvey(input: TdeeSurveyInput): TdeeCalculationResult {
  const current = readStoredState()
  const updatedProfile: CustomerProfile = {
    ...current.customer_profile,
    gender: input.gender,
    birth_date: input.birth_date,
    height_cm: input.height_cm,
    weight_kg: input.weight_kg,
    activity_level: input.activity_level,
    goal: input.goal,
  }

  const updatedAllergies: CustomerAllergy[] = input.allergen_ids.map((allergenId, idx) => ({
    id: `01937200-0000-7000-8000-0000000000${String(idx + 1).padStart(2, '0')}`,
    customer_profile_id: updatedProfile.id,
    allergen_id: allergenId,
  }))

  const result = computeTdeeResult(input, MOCK_PACKAGES, updatedProfile, updatedAllergies)
  writeStoredState({
    customer_profile: updatedProfile,
    customer_allergies: updatedAllergies,
    last_result: result,
  })
  return result
}

export function clearMockTdeeResult(): void {
  const current = readStoredState()
  writeStoredState({
    ...current,
    last_result: null,
  })
}
