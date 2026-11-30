import { useMemo, useState } from 'react'
import { Button, Drawer, Input } from 'antd'
import { StatusChip } from '../../../shared/ui'
import { formatKcal, formatMacroSummary } from '../../../shared/utils/format'
import type { DishDetail, MealSlot } from '../../meal-catalog'

export interface SwapDishDrawerProps {
  open: boolean
  onClose: () => void
  mealSlot: MealSlot
  dayLabel: string
  currentDishId: string | null
  candidates: DishDetail[]
  declaredAllergenIds: string[]
  remainingSwaps: number
  isFillingEmptySlot: boolean
  onConfirmSwap: (dish: DishDetail) => void
}

type SwapFilter = 'ALL' | 'NO_ALLERGEN' | 'HIGH_PROTEIN' | 'LOW_KCAL'

const MEAL_SLOT_LABEL: Record<MealSlot, string> = {
  BREAKFAST: 'Bữa sáng',
  LUNCH: 'Bữa trưa',
  DINNER: 'Bữa tối',
}

export function SwapDishDrawer({
  open,
  onClose,
  mealSlot,
  dayLabel,
  currentDishId,
  candidates,
  declaredAllergenIds,
  remainingSwaps,
  isFillingEmptySlot,
  onConfirmSwap,
}: SwapDishDrawerProps) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<SwapFilter>('ALL')
  const [selectedDishId, setSelectedDishId] = useState<string | null>(null)

  const filteredCandidates = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return candidates.filter((dish) => {
      if (keyword && !dish.name.toLowerCase().includes(keyword)) return false
      const hasAllergen = dish.allergens.some((a) => declaredAllergenIds.includes(a.id))
      if (filter === 'NO_ALLERGEN' && hasAllergen) return false
      if (filter === 'HIGH_PROTEIN' && dish.protein_g < 35) return false
      if (filter === 'LOW_KCAL' && dish.kcal > 450) return false
      return true
    })
  }, [candidates, search, filter, declaredAllergenIds])

  const selectedDish = useMemo(
    () => candidates.find((d) => d.id === selectedDishId) ?? null,
    [candidates, selectedDishId],
  )

  const handleConfirm = () => {
    if (!selectedDish) return
    onConfirmSwap(selectedDish)
    setSelectedDishId(null)
    setSearch('')
    onClose()
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={`Đổi món · ${MEAL_SLOT_LABEL[mealSlot]}`}
      width={460}
      destroyOnClose
      footer={
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <Button type="default" onClick={onClose}>
            Hủy
          </Button>
          <Button
            type="primary"
            disabled={!selectedDish || selectedDish.id === currentDishId}
            onClick={handleConfirm}
          >
            {isFillingEmptySlot
              ? 'Thêm món vào bữa'
              : `Đổi món (còn ${remainingSwaps}/3 lượt)`}
          </Button>
        </div>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div
          style={{
            padding: '10px 12px',
            borderRadius: 10,
            backgroundColor: 'var(--ec-secondary-soft)',
            color: 'var(--ec-secondary)',
            fontSize: 12,
            fontWeight: 600,
          }}
        >
          {dayLabel} · Chỉ hỗ trợ đổi món cùng bữa ({MEAL_SLOT_LABEL[mealSlot]}). Tối đa 3 lượt đổi
          cho toàn gói 5 ngày.
        </div>

        <Input
          size="large"
          placeholder="Tìm món theo tên..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          allowClear
        />

        <div className="ec-filter-row">
          {(
            [
              ['ALL', 'Tất cả'],
              ['NO_ALLERGEN', 'Không chất dị ứng'],
              ['HIGH_PROTEIN', 'Giàu đạm'],
              ['LOW_KCAL', 'Ít calo'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`ec-filter-chip${filter === key ? ' is-active' : ''}`}
              style={{ height: 32, fontSize: 12, padding: '0 12px' }}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filteredCandidates.map((dish) => {
            const isSelected = selectedDishId === dish.id
            const isCurrent = dish.id === currentDishId
            const matchedAllergens = dish.allergens.filter((a) =>
              declaredAllergenIds.includes(a.id),
            )

            return (
              <div
                key={dish.id}
                role="button"
                tabIndex={0}
                className={`ec-swap-option-card${isSelected ? ' is-selected' : ''}`}
                onClick={() => setSelectedDishId(dish.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setSelectedDishId(dish.id)
                  }
                }}
              >
                <div className="ec-cart-meal-thumb" style={{ width: 68, height: 68 }}>
                  <img src={dish.image_url} alt={dish.name} />
                </div>

                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--ec-text-primary)' }}>
                      {dish.name}
                    </span>
                    {isCurrent && <StatusChip label="Đang chọn" tone="neutral" />}
                  </div>

                  <div className="ec-meta-text tabular-nums">
                    {formatKcal(dish.kcal)} · {formatMacroSummary(dish.protein_g, dish.carb_g, dish.fat_g)}
                  </div>

                  {matchedAllergens.length > 0 && (
                    <div style={{ marginTop: 2 }}>
                      <StatusChip
                        label={`Cảnh báo dị ứng: ${matchedAllergens.map((a) => a.name).join(', ')}`}
                        tone="danger"
                      />
                    </div>
                  )}
                </div>
              </div>
            )
          })}

          {filteredCandidates.length === 0 && (
            <div className="ec-meta-text" style={{ textAlign: 'center', padding: 24 }}>
              Không tìm thấy món phù hợp với bộ lọc hiện tại.
            </div>
          )}
        </div>
      </div>
    </Drawer>
  )
}
