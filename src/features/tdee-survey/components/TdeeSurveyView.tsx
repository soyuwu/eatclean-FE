import { useEffect, useMemo, useState } from 'react'
import { Alert, App as AntdApp, Button, DatePicker, Empty, InputNumber, Slider, Tag } from 'antd'
import dayjs from 'dayjs'
import { useNavigate } from 'react-router'
import type { ActivityLevel, Gender, NutritionGoal } from '../../auth-account'
import { getMinSelectableDeliveryDate, persistPlanSelection } from '../../meal-catalog'
import type { MealSlot, PackageDetail } from '../../meal-catalog'
import { QueryStateBoundary } from '../../../shared/ui/QueryStateBoundary'
import { formatKcal, formatVnd } from '../../../shared/utils/format'
import {
  calculateAgeFromBirthDate,
  calculateBmi,
  calculateBmrMifflinStJeor,
  classifyBmi,
} from '../calculator'
import { useResetTdeeSurvey, useSubmitTdeeSurvey, useTdeeBootstrap } from '../hooks'
import type { TastePreference, TdeeCalculationResult, TdeeSurveyInput } from '../types'
import './tdee-survey.css'

type SurveyStep = 1 | 2 | 3 | 4

const STEP_ITEMS: { step: SurveyStep; code: string; label: string }[] = [
  { step: 1, code: 'Bước 1', label: 'Thông tin cơ thể' },
  { step: 2, code: 'Bước 2', label: 'Vận động & Mục tiêu' },
  { step: 3, code: 'Bước 3', label: 'Khẩu vị & Dị ứng' },
  { step: 4, code: 'Bước 4', label: 'Kết quả & Gợi ý gói' },
]

const ACTIVITY_OPTIONS: {
  value: ActivityLevel
  title: string
  description: string
  factor: string
}[] = [
  {
    value: 'SEDENTARY',
    title: 'Ít vận động',
    description: 'Làm việc văn phòng, ít đi lại hoặc không tập thể thao.',
    factor: '× 1.20',
  },
  {
    value: 'LIGHT',
    title: 'Vận động nhẹ',
    description: 'Tập luyện nhẹ hoặc đi bộ nhanh 1–3 buổi mỗi tuần.',
    factor: '× 1.375',
  },
  {
    value: 'MODERATE',
    title: 'Vận động vừa',
    description: 'Tập gym, chạy bộ hoặc thể thao cường độ vừa 3–5 buổi/tuần.',
    factor: '× 1.55',
  },
  {
    value: 'ACTIVE',
    title: 'Vận động cao',
    description: 'Tập luyện cường độ cao 6–7 buổi mỗi tuần.',
    factor: '× 1.725',
  },
  {
    value: 'VERY_ACTIVE',
    title: 'Rất năng động',
    description: 'Lao động thể chất nặng hoặc tập chuyên sâu 2 buổi/ngày.',
    factor: '× 1.90',
  },
]

const GOAL_OPTIONS: {
  value: NutritionGoal
  title: string
  description: string
  deltaLabel: string
}[] = [
  {
    value: 'LOSE_WEIGHT',
    title: 'Giảm mỡ an toàn',
    description: 'Thâm hụt khoảng 400 kcal/ngày, ưu tiên đạm giữ cơ và chất xơ.',
    deltaLabel: '−400 kcal/ngày',
  },
  {
    value: 'MAINTAIN',
    title: 'Giữ dáng & Ăn sạch',
    description: 'Duy trì đúng mức TDEE, cân bằng năng lượng ổn định cả tuần.',
    deltaLabel: 'Bằng TDEE',
  },
  {
    value: 'GAIN_MUSCLE',
    title: 'Tăng cơ săn chắc',
    description: 'Dư khoảng 300 kcal/ngày với khẩu phần đạm cao hỗ trợ phục hồi.',
    deltaLabel: '+300 kcal/ngày',
  },
]

const TASTE_OPTIONS: {
  value: TastePreference
  title: string
  description: string
}[] = [
  {
    value: 'BALANCED',
    title: 'Cân bằng tự nhiên',
    description: 'Đa dạng thịt trắng, cá hồi, tinh bột chậm và rau củ theo mùa.',
  },
  {
    value: 'HIGH_PROTEIN',
    title: 'Ưu tiên giàu đạm',
    description: 'Tăng cường ức gà, thịt bò nạc, cá áp chảo cho người tập luyện.',
  },
  {
    value: 'LOW_CARB',
    title: 'Giảm tinh bột',
    description: 'Hạn chế cơm và tinh bột tinh chế, tăng rau xanh và chất béo tốt.',
  },
  {
    value: 'VEGETARIAN',
    title: 'Thuần chay / Thực vật',
    description: 'Đạm thực vật từ đậu phụ, nấm, các loại hạt và ngũ cốc nguyên cám.',
  },
]

const MEAL_SLOT_LABELS: Record<MealSlot, string> = {
  BREAKFAST: 'Sáng',
  LUNCH: 'Trưa',
  DINNER: 'Tối',
}

function formatMealSlots(pkg: PackageDetail): string {
  return pkg.meal_slots.map((slot) => MEAL_SLOT_LABELS[slot.meal_slot]).join(' · ')
}

function getGoalLabel(goal: NutritionGoal): string {
  const found = GOAL_OPTIONS.find((item) => item.value === goal)
  return found ? found.title : goal
}

export function TdeeSurveyView() {
  const navigate = useNavigate()
  const { message } = AntdApp.useApp()
  const { data, isLoading, isError, error, refetch } = useTdeeBootstrap()
  const submitMutation = useSubmitTdeeSurvey()
  const resetMutation = useResetTdeeSurvey()

  const [step, setStep] = useState<SurveyStep>(1)
  const [initialized, setInitialized] = useState(false)
  const [result, setResult] = useState<TdeeCalculationResult | null>(null)

  const [form, setForm] = useState<TdeeSurveyInput>({
    gender: 'FEMALE',
    birth_date: '1996-05-14',
    height_cm: 162,
    weight_kg: 56,
    activity_level: 'LIGHT',
    goal: 'LOSE_WEIGHT',
    taste_preference: 'BALANCED',
    allergen_ids: [],
  })

  useEffect(() => {
    if (!data || initialized) {
      return
    }
    const profile = data.customer_profile
    setForm((prev) => ({
      ...prev,
      gender: profile?.gender ?? prev.gender,
      birth_date: profile?.birth_date ?? prev.birth_date,
      height_cm: profile?.height_cm ?? prev.height_cm,
      weight_kg: profile?.weight_kg ?? prev.weight_kg,
      activity_level: profile?.activity_level ?? prev.activity_level,
      goal: profile?.goal ?? prev.goal,
      allergen_ids: data.customer_allergies.map((item) => item.allergen_id),
    }))
    if (data.last_result) {
      setResult(data.last_result)
      setStep(4)
    }
    setInitialized(true)
  }, [data, initialized])

  const liveStats = useMemo(() => {
    const age = calculateAgeFromBirthDate(form.birth_date)
    const bmi = calculateBmi(form.height_cm, form.weight_kg)
    const bmiInfo = classifyBmi(bmi)
    const bmr = calculateBmrMifflinStJeor(form.gender, form.height_cm, form.weight_kg, age)
    const multiplierMap: Record<ActivityLevel, number> = {
      SEDENTARY: 1.2,
      LIGHT: 1.375,
      MODERATE: 1.55,
      ACTIVE: 1.725,
      VERY_ACTIVE: 1.9,
    }
    const tdee = Math.round(bmr * multiplierMap[form.activity_level])
    return { age, bmi, bmiInfo, bmr, tdee }
  }, [form.activity_level, form.birth_date, form.gender, form.height_cm, form.weight_kg])

  const step1ValidationError = useMemo(() => {
    if (!form.birth_date) {
      return 'Vui lòng chọn ngày sinh để tính chính xác BMR.'
    }
    if (form.height_cm < 120 || form.height_cm > 220) {
      return 'Chiều cao hợp lệ nằm trong khoảng 120 – 220 cm.'
    }
    if (form.weight_kg < 30 || form.weight_kg > 180) {
      return 'Cân nặng hợp lệ nằm trong khoảng 30 – 180 kg.'
    }
    return null
  }, [form.birth_date, form.height_cm, form.weight_kg])

  const toggleAllergen = (allergenId: string) => {
    setForm((prev) => {
      const exists = prev.allergen_ids.includes(allergenId)
      return {
        ...prev,
        allergen_ids: exists
          ? prev.allergen_ids.filter((id) => id !== allergenId)
          : [...prev.allergen_ids, allergenId],
      }
    })
  }

  const handleCalculate = () => {
    if (step1ValidationError) {
      void message.warning(step1ValidationError)
      setStep(1)
      return
    }
    submitMutation.mutate(form, {
      onSuccess: (computed) => {
        setResult(computed)
        setStep(4)
        void message.success('Đã tính TDEE và cập nhật hồ sơ dinh dưỡng của bạn.')
      },
      onError: () => {
        void message.error('Không thể tính TDEE lúc này. Vui lòng thử lại.')
      },
    })
  }

  const handleRetake = () => {
    resetMutation.mutate(undefined, {
      onSuccess: () => {
        setResult(null)
        setStep(1)
      },
    })
  }

  const handleSelectRecommendedPackage = (pkg: PackageDetail) => {
    persistPlanSelection({
      package_id: pkg.id,
      package_code: pkg.code,
      delivery_zone_id: '01937002-0000-7000-8000-000000000001',
      start_delivery_date: dayjs(getMinSelectableDeliveryDate()).format('YYYY-MM-DD'),
      saved_at: new Date().toISOString(),
    })
    void message.success(`Đã chọn ${pkg.name}. Bạn có thể kiểm tra lịch giao và đặt gói ngay.`)
    navigate(`/order?package=${encodeURIComponent(pkg.code)}`)
  }

  const allergenNameMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const allergen of data?.allergens ?? []) {
      map.set(allergen.id, allergen.name)
    }
    return map
  }, [data?.allergens])

  return (
    <div className="ec-tdee-page">
      <div className="ec-tdee-header">
        <h1 className="ec-tdee-title" style={{ fontSize: 28 }}>
          Tính TDEE &amp; Gợi ý gói ăn 5 ngày
        </h1>
        <p className="ec-tdee-subtitle">
          Nhập chiều cao, cân nặng, mức vận động và thực phẩm dị ứng để tính mức calo phù hợp.
        </p>
      </div>

      <QueryStateBoundary
          isLoading={isLoading}
          isError={isError}
          error={error}
          onRetry={() => {
            void refetch()
          }}
        >
          {/* 4-Step Progress Navigation */}
          <div className="ec-tdee-stepper" role="tablist" aria-label="Các bước khảo sát TDEE">
            {STEP_ITEMS.map((item) => {
              const isActive = step === item.step
              const isDone = step > item.step
              const isLocked = item.step === 4 && !result
              return (
                <button
                  key={item.step}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  disabled={isLocked}
                  className={`ec-tdee-step-btn${isActive ? ' is-active' : ''}${isDone ? ' is-done' : ''}`}
                  onClick={() => {
                    if (!isLocked) {
                      setStep(item.step)
                    }
                  }}
                >
                  <span className="ec-tdee-step-num tabular-nums">{item.step}</span>
                  <span className="ec-tdee-step-meta">
                    <span className="ec-tdee-step-code">{item.code}</span>
                    <span className="ec-tdee-step-label">{item.label}</span>
                  </span>
                </button>
              )
            })}
          </div>

          {/* Steps Q1 - Q3: 2-Column Editorial Layout */}
          {step !== 4 && (
            <div className="ec-tdee-grid">
              <div className="ec-tdee-card">
                {step === 1 && (
                  <div>
                    <h2 className="ec-tdee-card-title">Bước 1 · Thông tin cơ thể</h2>
                    <p className="ec-tdee-card-desc">
                      Các chỉ số này dùng để tính tỷ lệ trao đổi chất cơ bản (BMR) và chỉ số khối
                      cơ thể (BMI).
                    </p>

                    <div className="ec-tdee-field-group">
                      <div className="ec-tdee-field-label">
                        <span>Giới tính sinh học</span>
                      </div>
                      <div className="ec-tdee-choice-grid-2">
                        {(
                          [
                            { value: 'FEMALE' as Gender, label: 'Nữ', sub: 'Công thức chuẩn nữ giới' },
                            { value: 'MALE' as Gender, label: 'Nam', sub: 'Công thức chuẩn nam giới' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            className={`ec-tdee-option${form.gender === opt.value ? ' is-selected' : ''}`}
                            onClick={() => setForm((prev) => ({ ...prev, gender: opt.value }))}
                          >
                            <span className="ec-tdee-option-title">{opt.label}</span>
                            <span className="ec-tdee-option-sub">{opt.sub}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="ec-tdee-field-group">
                      <div className="ec-tdee-field-label">
                        <span>Ngày sinh</span>
                        <span className="ec-meta-text tabular-nums">{liveStats.age} tuổi</span>
                      </div>
                      <DatePicker
                        value={form.birth_date ? dayjs(form.birth_date) : null}
                        format="DD/MM/YYYY"
                        style={{ width: '100%' }}
                        size="large"
                        placeholder="Chọn ngày sinh"
                        disabledDate={(current) =>
                          current.isAfter(dayjs().subtract(14, 'year')) ||
                          current.isBefore(dayjs().subtract(85, 'year'))
                        }
                        onChange={(dateVal) =>
                          setForm((prev) => ({
                            ...prev,
                            birth_date: dateVal ? dateVal.format('YYYY-MM-DD') : '',
                          }))
                        }
                      />
                    </div>

                    <div className="ec-tdee-field-group">
                      <div className="ec-tdee-field-label">
                        <span>Chiều cao (cm)</span>
                        <InputNumber
                          min={120}
                          max={220}
                          step={1}
                          value={form.height_cm}
                          onChange={(val) =>
                            setForm((prev) => ({ ...prev, height_cm: Number(val ?? 160) }))
                          }
                          suffix="cm"
                          className="tabular-nums"
                          style={{ width: 120 }}
                        />
                      </div>
                      <Slider
                        min={135}
                        max={205}
                        value={form.height_cm}
                        onChange={(val) => setForm((prev) => ({ ...prev, height_cm: val }))}
                        tooltip={{ formatter: (val) => `${val} cm` }}
                      />
                    </div>

                    <div className="ec-tdee-field-group" style={{ marginBottom: 0 }}>
                      <div className="ec-tdee-field-label">
                        <span>Cân nặng hiện tại (kg)</span>
                        <InputNumber
                          min={30}
                          max={180}
                          step={0.5}
                          value={form.weight_kg}
                          onChange={(val) =>
                            setForm((prev) => ({ ...prev, weight_kg: Number(val ?? 55) }))
                          }
                          suffix="kg"
                          className="tabular-nums"
                          style={{ width: 120 }}
                        />
                      </div>
                      <Slider
                        min={35}
                        max={130}
                        step={0.5}
                        value={form.weight_kg}
                        onChange={(val) => setForm((prev) => ({ ...prev, weight_kg: val }))}
                        tooltip={{ formatter: (val) => `${val} kg` }}
                      />
                    </div>

                    {step1ValidationError && (
                      <Alert
                        type="warning"
                        showIcon
                        message={step1ValidationError}
                        style={{ marginTop: 16 }}
                      />
                    )}
                  </div>
                )}

                {step === 2 && (
                  <div>
                    <h2 className="ec-tdee-card-title">Bước 2 · Vận động &amp; Mục tiêu</h2>
                    <p className="ec-tdee-card-desc">
                      Chọn tần suất vận động thực tế mỗi tuần và mục tiêu thể hình bạn ưu tiên nhất
                      trong 4 tuần tới.
                    </p>

                    <div className="ec-tdee-field-group">
                      <div className="ec-tdee-field-label">
                        <span>Mức độ vận động hằng tuần</span>
                      </div>
                      <div className="ec-tdee-choice-stack">
                        {ACTIVITY_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            className={`ec-tdee-option${
                              form.activity_level === opt.value ? ' is-selected' : ''
                            }`}
                            onClick={() =>
                              setForm((prev) => ({ ...prev, activity_level: opt.value }))
                            }
                          >
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                width: '100%',
                                gap: 8,
                              }}
                            >
                              <span className="ec-tdee-option-title">{opt.title}</span>
                              <span className="ec-meta-text tabular-nums">{opt.factor}</span>
                            </div>
                            <span className="ec-tdee-option-sub">{opt.description}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="ec-tdee-field-group" style={{ marginBottom: 0 }}>
                      <div className="ec-tdee-field-label">
                        <span>Mục tiêu dinh dưỡng</span>
                      </div>
                      <div className="ec-tdee-choice-grid-3">
                        {GOAL_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            className={`ec-tdee-option${form.goal === opt.value ? ' is-selected' : ''}`}
                            onClick={() => setForm((prev) => ({ ...prev, goal: opt.value }))}
                          >
                            <span className="ec-tdee-option-title">{opt.title}</span>
                            <span
                              className="tabular-nums"
                              style={{
                                fontSize: 12,
                                fontWeight: 600,
                                color: 'var(--ec-primary)',
                              }}
                            >
                              {opt.deltaLabel}
                            </span>
                            <span className="ec-tdee-option-sub">{opt.description}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {step === 3 && (
                  <div>
                    <h2 className="ec-tdee-card-title">Bước 3 · Khẩu vị &amp; Dị ứng thực phẩm</h2>
                    <p className="ec-tdee-card-desc">
                      Thông tin dị ứng được lưu vào hồ sơ để hệ thống cảnh báo ngay khi bạn đổi món
                      trong giỏ hàng.
                    </p>

                    <div className="ec-tdee-field-group">
                      <div className="ec-tdee-field-label">
                        <span>Phong cách khẩu vị ưu tiên</span>
                      </div>
                      <div className="ec-tdee-choice-grid-2">
                        {TASTE_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            className={`ec-tdee-option${
                              form.taste_preference === opt.value ? ' is-selected' : ''
                            }`}
                            onClick={() =>
                              setForm((prev) => ({ ...prev, taste_preference: opt.value }))
                            }
                          >
                            <span className="ec-tdee-option-title">{opt.title}</span>
                            <span className="ec-tdee-option-sub">{opt.description}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="ec-tdee-field-group" style={{ marginBottom: 0 }}>
                      <div className="ec-tdee-field-label">
                        <span>Thực phẩm cần tránh (Dị ứng)</span>
                        <span className="ec-meta-text tabular-nums">
                          {form.allergen_ids.length} mục đã chọn
                        </span>
                      </div>
                      <div className="ec-tdee-allergen-wrap">
                        <button
                          type="button"
                          className={`ec-tdee-chip is-none${
                            form.allergen_ids.length === 0 ? ' is-selected' : ''
                          }`}
                          onClick={() => setForm((prev) => ({ ...prev, allergen_ids: [] }))}
                        >
                          Không có dị ứng thực phẩm
                        </button>
                        {(data?.allergens ?? []).map((allergen) => {
                          const selected = form.allergen_ids.includes(allergen.id)
                          return (
                            <button
                              key={allergen.id}
                              type="button"
                              className={`ec-tdee-chip${selected ? ' is-selected' : ''}`}
                              onClick={() => toggleAllergen(allergen.id)}
                            >
                              {allergen.name}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* Navigation Footer */}
                <div className="ec-tdee-actions">
                  {step > 1 ? (
                    <Button
                      size="large"
                      onClick={() => setStep((prev) => (prev > 1 ? ((prev - 1) as SurveyStep) : 1))}
                    >
                      Quay lại
                    </Button>
                  ) : (
                    <span className="ec-meta-text">Mất chưa đến 60 giây</span>
                  )}

                  {step < 3 ? (
                    <Button
                      type="primary"
                      size="large"
                      disabled={step === 1 && Boolean(step1ValidationError)}
                      onClick={() => setStep((prev) => (prev + 1) as SurveyStep)}
                    >
                      Tiếp tục bước {step + 1}
                    </Button>
                  ) : (
                    <Button
                      type="primary"
                      size="large"
                      loading={submitMutation.isPending}
                      disabled={Boolean(step1ValidationError)}
                      onClick={handleCalculate}
                    >
                      Tính TDEE &amp; Xem gói gợi ý
                    </Button>
                  )}
                </div>
              </div>

              {/* Right Column: Live Nutrition Preview */}
              <aside className="ec-tdee-preview">
                <div className="ec-tdee-card">
                  <div className="ec-tdee-preview-media" style={{ marginBottom: 16 }}>
                    <img
                      src="/images/hero-meal.jpg"
                      alt="Suất ăn EatClean cân đo calo và macro tươi mới"
                    />
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 12,
                    }}
                  >
                    <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--ec-text-primary)' }}>
                      Ước tính nhanh thể trạng
                    </span>
                    <Tag bordered={false} color="green">
                      {liveStats.bmiInfo.label}
                    </Tag>
                  </div>

                  <div className="ec-tdee-stat-row" style={{ marginBottom: 14 }}>
                    <div className="ec-tdee-stat-box">
                      <div className="ec-tdee-stat-label">Chỉ số BMI</div>
                      <div className="ec-tdee-stat-value tabular-nums">{liveStats.bmi}</div>
                    </div>
                    <div className="ec-tdee-stat-box">
                      <div className="ec-tdee-stat-label">BMR cơ bản</div>
                      <div className="ec-tdee-stat-value tabular-nums">
                        {formatKcal(liveStats.bmr)}
                      </div>
                    </div>
                  </div>

                  <div className="ec-tdee-stat-box" style={{ marginBottom: 14 }}>
                    <div className="ec-tdee-stat-label">Năng lượng tiêu hao ước tính (TDEE)</div>
                    <div
                      className="ec-tdee-stat-value tabular-nums"
                      style={{ color: 'var(--ec-primary)' }}
                    >
                      {formatKcal(liveStats.tdee)} / ngày
                    </div>
                  </div>

                  <p className="ec-meta-text" style={{ margin: 0, lineHeight: '20px' }}>
                    Mục tiêu hiện chọn: <strong>{getGoalLabel(form.goal)}</strong>. Kết quả sau khi
                    hoàn tất bước 3 sẽ tự động đồng bộ vào trang Tài khoản &amp; Hồ sơ dinh dưỡng.
                  </p>
                </div>
              </aside>
            </div>
          )}

          {/* Step Q4: Result & Package Recommendations */}
          {step === 4 && result && (
            <div>
              <section className="ec-tdee-result-hero">
                <div className="ec-tdee-result-hero-grid">
                  <div>
                    <Tag bordered={false} color="green" style={{ marginBottom: 8 }}>
                      {getGoalLabel(result.input.goal)}
                    </Tag>

                    <h2
                      style={{
                        margin: '0 0 8px',
                        fontSize: 28,
                        lineHeight: 1.2,
                        fontWeight: 700,
                        color: 'var(--ec-text-primary)',
                      }}
                    >
                      Mục tiêu khuyến nghị:{' '}
                      <span className="tabular-nums" style={{ color: 'var(--ec-primary)' }}>
                        {formatKcal(result.target_kcal)} / ngày
                      </span>
                    </h2>

                    <p
                      style={{
                        margin: 0,
                        fontSize: 14,
                        lineHeight: '22px',
                        color: 'var(--ec-text-secondary)',
                      }}
                    >
                      Với thể trạng {result.input.height_cm} cm · {result.input.weight_kg} kg ·{' '}
                      {result.age} tuổi, TDEE duy trì là{' '}
                      <strong className="tabular-nums" style={{ color: 'var(--ec-text-primary)' }}>
                        {formatKcal(result.tdee_kcal)}
                      </strong>
                      {result.daily_delta_kcal !== 0
                        ? ` (${result.daily_delta_kcal > 0 ? '+' : ''}${result.daily_delta_kcal} kcal/ngày theo mục tiêu).`
                        : '.'}
                    </p>

                    <div className="ec-tdee-kpi-grid">
                      <div className="ec-tdee-kpi-box">
                        <div className="ec-meta-text">Chỉ số BMI</div>
                        <div className="tabular-nums" style={{ fontSize: 19, fontWeight: 700 }}>
                          {result.bmi}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--ec-primary)', fontWeight: 600 }}>
                          {result.bmi_label}
                        </div>
                      </div>
                      <div className="ec-tdee-kpi-box">
                        <div className="ec-meta-text">BMR cơ bản</div>
                        <div className="tabular-nums" style={{ fontSize: 19, fontWeight: 700 }}>
                          {result.bmr_kcal.toLocaleString('vi-VN')}
                        </div>
                        <div className="ec-meta-text">kcal / ngày</div>
                      </div>
                      <div className="ec-tdee-kpi-box">
                        <div className="ec-meta-text">TDEE duy trì</div>
                        <div className="tabular-nums" style={{ fontSize: 19, fontWeight: 700 }}>
                          {result.tdee_kcal.toLocaleString('vi-VN')}
                        </div>
                        <div className="ec-meta-text">kcal / ngày</div>
                      </div>
                    </div>
                  </div>

                  {/* Macro Breakdown */}
                  <div className="ec-tdee-macro-card">
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--ec-text-primary)' }}>
                        Phân bổ dưỡng chất mỗi ngày
                      </span>
                      <span className="tabular-nums ec-meta-text">
                        {result.macro.protein_pct}% / {result.macro.carb_pct}% /{' '}
                        {result.macro.fat_pct}%
                      </span>
                    </div>

                    <div className="ec-tdee-macro-bar" aria-label="Tỷ lệ Đạm, Tinh bột, Chất béo">
                      <div
                        style={{
                          width: `${result.macro.protein_pct}%`,
                          backgroundColor: '#006B2C',
                        }}
                      />
                      <div
                        style={{
                          width: `${result.macro.carb_pct}%`,
                          backgroundColor: '#D98A1A',
                        }}
                      />
                      <div
                        style={{
                          width: `${result.macro.fat_pct}%`,
                          backgroundColor: '#A73A00',
                        }}
                      />
                    </div>

                    <div className="ec-tdee-macro-list">
                      <div>
                        <div className="ec-meta-text">Đạm (Protein)</div>
                        <div className="tabular-nums" style={{ fontSize: 19, fontWeight: 700 }}>
                          {result.macro.protein_g}g
                        </div>
                        <div className="tabular-nums" style={{ fontSize: 11.5, color: '#006B2C', fontWeight: 600 }}>
                          {result.macro.protein_pct}% calo
                        </div>
                      </div>
                      <div>
                        <div className="ec-meta-text">Tinh bột (Carb)</div>
                        <div className="tabular-nums" style={{ fontSize: 19, fontWeight: 700 }}>
                          {result.macro.carb_g}g
                        </div>
                        <div className="tabular-nums" style={{ fontSize: 11.5, color: '#B26A00', fontWeight: 600 }}>
                          {result.macro.carb_pct}% calo
                        </div>
                      </div>
                      <div>
                        <div className="ec-meta-text">Chất béo (Fat)</div>
                        <div className="tabular-nums" style={{ fontSize: 19, fontWeight: 700 }}>
                          {result.macro.fat_g}g
                        </div>
                        <div className="tabular-nums" style={{ fontSize: 11.5, color: '#A73A00', fontWeight: 600 }}>
                          {result.macro.fat_pct}% calo
                        </div>
                      </div>
                    </div>

                    <div
                      style={{
                        marginTop: 14,
                        paddingTop: 12,
                        borderTop: '1px solid var(--ec-storefront-border)',
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <span className="ec-meta-text">Lọc dị ứng đã lưu:</span>
                      {result.input.allergen_ids.length === 0 ? (
                        <span style={{ fontSize: 12.5, fontWeight: 600 }}>Không có</span>
                      ) : (
                        result.input.allergen_ids.map((id) => (
                          <Tag key={id} bordered={false} color="orange" style={{ marginInlineEnd: 0 }}>
                            {allergenNameMap.get(id) ?? 'Thực phẩm dị ứng'}
                          </Tag>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </section>

              {/* Recommended Packages */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-end',
                  flexWrap: 'wrap',
                  gap: 12,
                  marginBottom: 16,
                }}
              >
                <div>
                  <h2
                    style={{
                      margin: '0 0 4px',
                      fontSize: 22,
                      lineHeight: '30px',
                      fontWeight: 700,
                      color: 'var(--ec-text-primary)',
                    }}
                  >
                    Gói ăn 5 ngày đề xuất cho bạn
                  </h2>
                  <p className="ec-meta-text" style={{ margin: 0 }}>
                    Sắp xếp theo độ phù hợp giữa mức calo mục tiêu, khẩu vị và định lượng đạm.
                  </p>
                </div>

                <Button loading={resetMutation.isPending} onClick={handleRetake}>
                  Chỉnh sửa &amp; Khảo sát lại
                </Button>
              </div>

              {result.recommendations.length === 0 ? (
                <div className="ec-tdee-card">
                  <Empty description="Hiện chưa có gói ăn đang mở bán phù hợp." />
                </div>
              ) : (
                <>
                  {/* Primary Recommended Package */}
                  {(() => {
                    const primary = result.recommendations[0]
                    const pkg = primary.package
                    return (
                      <article className="ec-tdee-primary-pkg">
                        <div className="ec-tdee-primary-pkg-media">
                          <img src={pkg.image_url} alt={pkg.name} />
                        </div>

                        <div className="ec-tdee-primary-pkg-body">
                          <div>
                            <div
                              style={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                alignItems: 'center',
                                gap: 8,
                                marginBottom: 10,
                              }}
                            >
                              <Tag bordered={false} color="green" className="tabular-nums">
                                Phù hợp nhất · {primary.match_score}%
                              </Tag>
                              <Tag bordered={false} color="default" className="tabular-nums">
                                {pkg.kcal_min}–{pkg.kcal_max} kcal/ngày
                              </Tag>
                            </div>

                            <h3
                              style={{
                                margin: '0 0 8px',
                                fontSize: 24,
                                lineHeight: '32px',
                                fontWeight: 700,
                                color: 'var(--ec-text-primary)',
                              }}
                            >
                              {pkg.name}
                            </h3>

                            <p
                              style={{
                                margin: '0 0 12px',
                                fontSize: 14,
                                lineHeight: '22px',
                                color: 'var(--ec-text-secondary)',
                              }}
                            >
                              {primary.match_reason} {pkg.summary}
                            </p>

                            <div
                              style={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: 16,
                                fontSize: 13,
                                color: 'var(--ec-text-primary)',
                              }}
                            >
                              <span>
                                <strong>Bữa ăn:</strong> {formatMealSlots(pkg)}
                              </span>
                              <span className="tabular-nums">
                                <strong>Tổng định mức:</strong> {pkg.total_meals} suất / 5 ngày
                              </span>
                            </div>
                          </div>

                          <div
                            style={{
                              display: 'flex',
                              flexWrap: 'wrap',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 12,
                              paddingTop: 16,
                              borderTop: '1px solid #e2e6df',
                            }}
                          >
                            <div>
                              <div className="ec-meta-text">Trọn gói 5 ngày (T2–T6)</div>
                              <div
                                className="tabular-nums"
                                style={{
                                  fontSize: 24,
                                  lineHeight: '30px',
                                  fontWeight: 700,
                                  color: 'var(--ec-primary)',
                                }}
                              >
                                {formatVnd(pkg.price)}
                              </div>
                            </div>

                            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                              <Button
                                type="primary"
                                size="large"
                                onClick={() => handleSelectRecommendedPackage(pkg)}
                              >
                                Chọn gói này &amp; Xem thực đơn
                              </Button>
                              <Button size="large" onClick={() => navigate('/menu')}>
                                Xem đủ 9 gói
                              </Button>
                            </div>
                          </div>
                        </div>
                      </article>
                    )
                  })()}

                  {/* 2 Alternative Packages */}
                  {result.recommendations.length > 1 && (
                    <div>
                      <h3
                        style={{
                          margin: '0 0 14px',
                          fontSize: 16,
                          fontWeight: 600,
                          color: 'var(--ec-text-primary)',
                        }}
                      >
                        Lựa chọn thay thế phù hợp
                      </h3>

                      <div className="ec-tdee-alt-grid">
                        {result.recommendations.slice(1).map((rec) => {
                          const pkg = rec.package
                          return (
                            <article key={pkg.id} className="ec-tdee-alt-card">
                              <div className="ec-tdee-alt-media">
                                <img src={pkg.image_url} alt={pkg.name} />
                              </div>

                              <div className="ec-tdee-alt-body">
                                <div>
                                  <div
                                    style={{
                                      display: 'flex',
                                      justifyContent: 'space-between',
                                      alignItems: 'center',
                                      gap: 8,
                                      marginBottom: 8,
                                    }}
                                  >
                                    <Tag bordered={false} color="green" className="tabular-nums">
                                      Khớp {rec.match_score}%
                                    </Tag>
                                    <span className="ec-meta-text tabular-nums">
                                      {pkg.kcal_min}–{pkg.kcal_max} kcal/ngày
                                    </span>
                                  </div>

                                  <h4
                                    style={{
                                      margin: '0 0 6px',
                                      fontSize: 17,
                                      lineHeight: '24px',
                                      fontWeight: 700,
                                      color: 'var(--ec-text-primary)',
                                    }}
                                  >
                                    {pkg.name}
                                  </h4>

                                  <p
                                    className="ec-meta-text"
                                    style={{ margin: 0, lineHeight: '20px' }}
                                  >
                                    {rec.match_reason} ({formatMealSlots(pkg)} · {pkg.total_meals}{' '}
                                    suất)
                                  </p>
                                </div>

                                <div
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    paddingTop: 12,
                                    borderTop: '1px solid #e2e6df',
                                  }}
                                >
                                  <span
                                    className="tabular-nums"
                                    style={{
                                      fontSize: 18,
                                      fontWeight: 700,
                                      color: 'var(--ec-text-primary)',
                                    }}
                                  >
                                    {formatVnd(pkg.price)}
                                  </span>
                                  <Button onClick={() => handleSelectRecommendedPackage(pkg)}>
                                    Chọn gói này
                                  </Button>
                                </div>
                              </div>
                            </article>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
      </QueryStateBoundary>
    </div>
  )
}
