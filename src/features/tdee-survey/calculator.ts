import type { ActivityLevel, CustomerProfile, NutritionGoal } from '../auth-account'
import type { PackageDetail } from '../meal-catalog'
import type {
  BmiCategory,
  CustomerAllergy,
  MacroBreakdown,
  PackageRecommendation,
  TastePreference,
  TdeeCalculationResult,
  TdeeSurveyInput,
} from './types'

const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  SEDENTARY: 1.2,
  LIGHT: 1.375,
  MODERATE: 1.55,
  ACTIVE: 1.725,
  VERY_ACTIVE: 1.9,
}

export function calculateAgeFromBirthDate(birthDate: string): number {
  const parsed = new Date(birthDate)
  if (Number.isNaN(parsed.getTime())) {
    return 28
  }
  const today = new Date()
  let age = today.getFullYear() - parsed.getFullYear()
  const monthDiff = today.getMonth() - parsed.getMonth()
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < parsed.getDate())) {
    age -= 1
  }
  return Math.max(14, Math.min(85, age))
}

export function classifyBmi(bmi: number): { category: BmiCategory; label: string } {
  if (bmi < 18.5) {
    return { category: 'UNDERWEIGHT', label: 'Thiếu cân' }
  }
  if (bmi < 23) {
    return { category: 'NORMAL', label: 'Cân đối' }
  }
  if (bmi < 25) {
    return { category: 'OVERWEIGHT', label: 'Thừa cân nhẹ' }
  }
  return { category: 'OBESE', label: 'Cần giảm mỡ' }
}

export function calculateBmi(heightCm: number, weightKg: number): number {
  if (heightCm <= 0 || weightKg <= 0) {
    return 0
  }
  const heightM = heightCm / 100
  return Number((weightKg / (heightM * heightM)).toFixed(1))
}

export function calculateBmrMifflinStJeor(
  gender: 'MALE' | 'FEMALE',
  heightCm: number,
  weightKg: number,
  age: number,
): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age
  return Math.round(gender === 'MALE' ? base + 5 : base - 161)
}

function getMacroRatios(
  goal: NutritionGoal,
  taste: TastePreference,
): { protein_pct: number; carb_pct: number; fat_pct: number } {
  if (taste === 'VEGETARIAN') {
    return { protein_pct: 25, carb_pct: 50, fat_pct: 25 }
  }
  if (taste === 'LOW_CARB') {
    return { protein_pct: 35, carb_pct: 25, fat_pct: 40 }
  }
  if (taste === 'HIGH_PROTEIN' || goal === 'GAIN_MUSCLE') {
    return { protein_pct: 35, carb_pct: 40, fat_pct: 25 }
  }
  if (goal === 'LOSE_WEIGHT') {
    return { protein_pct: 35, carb_pct: 35, fat_pct: 30 }
  }
  return { protein_pct: 30, carb_pct: 45, fat_pct: 25 }
}

export function calculateMacroBreakdown(
  targetKcal: number,
  goal: NutritionGoal,
  taste: TastePreference,
): MacroBreakdown {
  const ratios = getMacroRatios(goal, taste)
  return {
    protein_pct: ratios.protein_pct,
    carb_pct: ratios.carb_pct,
    fat_pct: ratios.fat_pct,
    protein_g: Math.round((targetKcal * (ratios.protein_pct / 100)) / 4),
    carb_g: Math.round((targetKcal * (ratios.carb_pct / 100)) / 4),
    fat_g: Math.round((targetKcal * (ratios.fat_pct / 100)) / 9),
  }
}

export function scorePackagesForTdee(
  packages: PackageDetail[],
  targetKcal: number,
  goal: NutritionGoal,
  taste: TastePreference,
): PackageRecommendation[] {
  const activePackages = packages.filter((pkg) => pkg.status === 'ACTIVE')
  if (activePackages.length === 0) {
    return []
  }

  const scored = activePackages.map((pkg) => {
    let score = 68
    const reasons: string[] = []

    const kcalMid =
      pkg.kcal_min !== null && pkg.kcal_max !== null
        ? (pkg.kcal_min + pkg.kcal_max) / 2
        : (pkg.kcal_min ?? pkg.kcal_max ?? 1200)

    const diff = Math.abs(targetKcal - kcalMid)
    if (diff <= 150) {
      score += 18
      reasons.push('sát mức calo mục tiêu hằng ngày')
    } else if (diff <= 350) {
      score += 10
      reasons.push('dễ điều chỉnh theo ngân sách calo')
    } else {
      score -= Math.min(18, Math.round(diff / 90))
    }

    if (taste === 'VEGETARIAN') {
      if (pkg.category === 'VEGAN' || pkg.code === 'CHAY') {
        score += 28
        reasons.unshift('thuần thực vật đúng khẩu vị ăn chay')
      } else {
        score -= 14
      }
    } else {
      if (pkg.category === goal) {
        score += 14
        if (goal === 'LOSE_WEIGHT') {
          reasons.unshift('tối ưu thâm hụt calo an toàn')
        } else if (goal === 'GAIN_MUSCLE') {
          reasons.unshift('tỷ lệ đạm cao hỗ trợ phục hồi cơ')
        } else {
          reasons.unshift('cân bằng dưỡng chất giữ dáng ổn định')
        }
      }
      if (taste === 'HIGH_PROTEIN' && pkg.portion_factor >= 1.5) {
        score += 12
        reasons.push('khẩu phần đạm tăng cường 1,5x')
      }
      if (taste === 'LOW_CARB' && (pkg.code === 'SLIM' || pkg.code === 'FIT 3')) {
        score += 10
        reasons.push('giảm tinh bột tinh chế, no lâu')
      }
    }

    const clampedScore = Math.max(62, Math.min(99, score))
    const matchReason =
      reasons.length > 0
        ? `Phù hợp vì ${reasons.slice(0, 2).join(' và ')}.`
        : 'Đáp ứng tốt nhu cầu năng lượng và lịch sinh hoạt từ Thứ Hai đến Thứ Sáu.'

    return {
      package: pkg,
      match_score: clampedScore,
      match_reason: matchReason,
      is_primary: false,
    }
  })

  scored.sort((a, b) => b.match_score - a.match_score)
  return scored.slice(0, 3).map((item, idx) => ({
    ...item,
    is_primary: idx === 0,
  }))
}

export function calculateDailyTdee(bmrKcal: number, activityLevel: ActivityLevel): number {
  return Math.round(bmrKcal * ACTIVITY_MULTIPLIERS[activityLevel])
}

export function calculateTargetKcal(tdeeKcal: number, goal: NutritionGoal): number {
  if (goal === 'LOSE_WEIGHT') {
    return Math.max(1100, Math.round(tdeeKcal - 400))
  }
  if (goal === 'GAIN_MUSCLE') {
    return Math.round(tdeeKcal + 300)
  }
  return tdeeKcal
}

export function computeTdeeResult(
  input: TdeeSurveyInput,
  packages: PackageDetail[],
  savedProfile: CustomerProfile | null,
  savedAllergies: CustomerAllergy[],
): TdeeCalculationResult {
  const age = calculateAgeFromBirthDate(input.birth_date)
  const bmi = calculateBmi(input.height_cm, input.weight_kg)
  const { category: bmi_category, label: bmi_label } = classifyBmi(bmi)
  const bmr_kcal = calculateBmrMifflinStJeor(input.gender, input.height_cm, input.weight_kg, age)
  const tdee_kcal = calculateDailyTdee(bmr_kcal, input.activity_level)
  const target_kcal = calculateTargetKcal(tdee_kcal, input.goal)

  const daily_delta_kcal = target_kcal - tdee_kcal
  const macro = calculateMacroBreakdown(target_kcal, input.goal, input.taste_preference)
  const recommendations = scorePackagesForTdee(
    packages,
    target_kcal,
    input.goal,
    input.taste_preference,
  )

  return {
    input,
    age,
    bmi,
    bmi_category,
    bmi_label,
    bmr_kcal,
    tdee_kcal,
    target_kcal,
    daily_delta_kcal,
    macro,
    recommendations,
    saved_profile: savedProfile,
    saved_allergies: savedAllergies,
    computed_at: new Date().toISOString(),
  }
}
