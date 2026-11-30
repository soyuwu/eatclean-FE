import type { ActivityLevel, CustomerProfile, Gender, NutritionGoal } from '../auth-account'
import type { Allergen, PackageDetail } from '../meal-catalog'

export type TastePreference = 'BALANCED' | 'HIGH_PROTEIN' | 'LOW_CARB' | 'VEGETARIAN'

export type BmiCategory = 'UNDERWEIGHT' | 'NORMAL' | 'OVERWEIGHT' | 'OBESE'

export interface CustomerAllergy {
  id: string
  customer_profile_id: string
  allergen_id: string
}

export interface TdeeSurveyInput {
  gender: Gender
  birth_date: string
  height_cm: number
  weight_kg: number
  activity_level: ActivityLevel
  goal: NutritionGoal
  taste_preference: TastePreference
  allergen_ids: string[]
}

export interface MacroBreakdown {
  protein_g: number
  protein_pct: number
  carb_g: number
  carb_pct: number
  fat_g: number
  fat_pct: number
}

export interface PackageRecommendation {
  package: PackageDetail
  match_score: number
  match_reason: string
  is_primary: boolean
}

export interface TdeeCalculationResult {
  input: TdeeSurveyInput
  age: number
  bmi: number
  bmi_category: BmiCategory
  bmi_label: string
  bmr_kcal: number
  tdee_kcal: number
  target_kcal: number
  daily_delta_kcal: number
  macro: MacroBreakdown
  recommendations: PackageRecommendation[]
  saved_profile: CustomerProfile | null
  saved_allergies: CustomerAllergy[]
  computed_at: string
}

export interface TdeeBootstrapResponse {
  customer_profile: CustomerProfile | null
  customer_allergies: CustomerAllergy[]
  allergens: Allergen[]
  packages: PackageDetail[]
  last_result: TdeeCalculationResult | null
}
