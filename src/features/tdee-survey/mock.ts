import {
  getActiveStorageOwnerKey,
  readUserAllergies,
  readUserProfile,
  readUserTdeeResult,
  writeUserAllergies,
  writeUserProfile,
  writeUserTdeeResult,
} from '../../shared/admin/mockSync'
import type { CustomerProfile } from '../auth-account'
import { buildEffectiveMockCatalog } from '../meal-catalog/api'
import { MOCK_ALLERGENS } from '../meal-catalog/mock'
import { computeTdeeResult } from './calculator'
import type {
  CustomerAllergy,
  TdeeBootstrapResponse,
  TdeeCalculationResult,
  TdeeSurveyInput,
} from './types'

interface StoredTdeeState {
  customer_profile: CustomerProfile
  customer_allergies: CustomerAllergy[]
  last_result: TdeeCalculationResult | null
}

function readStoredState(): StoredTdeeState {
  const ownerKey = getActiveStorageOwnerKey()
  const customer_profile = readUserProfile(ownerKey)
  const customer_allergies = readUserAllergies(ownerKey)
  const last_result = readUserTdeeResult<TdeeCalculationResult>(ownerKey)

  return {
    customer_profile,
    customer_allergies,
    last_result,
  }
}

function writeStoredState(state: StoredTdeeState): void {
  const ownerKey = getActiveStorageOwnerKey()
  writeUserProfile(ownerKey, state.customer_profile)
  writeUserAllergies(ownerKey, state.customer_allergies)
  writeUserTdeeResult(ownerKey, state.last_result)
}

export function getMockTdeeBootstrap(): TdeeBootstrapResponse {
  const state = readStoredState()
  const livePackages = buildEffectiveMockCatalog().packages
  return {
    customer_profile: state.customer_profile,
    customer_allergies: state.customer_allergies,
    allergens: MOCK_ALLERGENS,
    packages: livePackages,
    last_result: state.last_result,
  }
}

export function submitMockTdeeSurvey(input: TdeeSurveyInput): TdeeCalculationResult {
  const current = readStoredState()
  const livePackages = buildEffectiveMockCatalog().packages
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

  const result = computeTdeeResult(input, livePackages, updatedProfile, updatedAllergies)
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
