import { useEffect, useRef, useState } from 'react'
import { Button, Modal, Skeleton } from 'antd'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { QueryStateBoundary } from '../../../shared/ui'
import { useMealCatalog } from '../hooks'
import { addDays, getMondayOfWeek, toIsoDate } from '../schedule'
import type { DishDetail, MealSlot } from '../types'
import './meal-catalog.css'

const MEAL_SLOT_LABEL: Record<MealSlot, string> = {
  BREAKFAST: 'Bữa sáng',
  LUNCH: 'Bữa trưa',
  DINNER: 'Bữa tối',
}

export function WeeklyMenuTableView() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const catalogQuery = useMealCatalog()
  const catalog = catalogQuery.data

  // Index 0 = Tuần hiện tại (mặc định), Index 1..3 = các tuần kế tiếp đã công bố
  const [selectedWeekIndex, setSelectedWeekIndex] = useState(0)
  const weekInitializedRef = useRef(false)
  const [activeDish, setActiveDish] = useState<DishDetail | null>(null)

  useEffect(() => {
    const pkgParam = searchParams.get('package')
    if (pkgParam) {
      navigate(`/order?package=${encodeURIComponent(pkgParam)}`, { replace: true })
    }
  }, [searchParams, navigate])

  const weeklyMenus = catalog?.weekly_menus ?? []

  useEffect(() => {
    if (weekInitializedRef.current || weeklyMenus.length === 0) return
    const today = new Date()
    const baseMonday =
      today.getDay() === 0 || today.getDay() === 6
        ? getMondayOfWeek(addDays(today, today.getDay() === 6 ? 2 : 1))
        : getMondayOfWeek(today)
    const baseMondayIso = toIsoDate(baseMonday)
    const matchIdx = weeklyMenus.findIndex((w) => w.week_start_date >= baseMondayIso)
    if (matchIdx >= 0) {
      setSelectedWeekIndex(matchIdx)
    }
    weekInitializedRef.current = true
  }, [weeklyMenus])

  const currentWeek = weeklyMenus[selectedWeekIndex] ?? weeklyMenus[0] ?? null
  const todayIso = toIsoDate(new Date())

  return (
    <QueryStateBoundary
      isLoading={catalogQuery.isLoading}
      isError={catalogQuery.isError}
      error={catalogQuery.error}
      onRetry={() => void catalogQuery.refetch()}
      isEmpty={!catalog || weeklyMenus.length === 0}
      emptyTitle="Chưa có thực đơn tuần"
      emptyDescription="Thực đơn tuần đang được bếp cập nhật."
      loadingSkeleton={
        <div className="ec-catalog-box">
          <Skeleton active paragraph={{ rows: 6 }} />
        </div>
      }
    >
      <div>
        {/* Clean Fitfood-style Header */}
        <div style={{ textAlign: 'center', marginBottom: 22 }}>
          <h1 className="ec-page-title" style={{ fontSize: 28, textTransform: 'uppercase' }}>
            Thực đơn tuần
          </h1>
          <div className="ec-section-accent-bar is-center" />
        </div>

        {/* Week Switcher (Tuần trước | Tuần hiện tại | Tuần sau) + CTA */}
        <div className="ec-week-switcher">
          <div className="ec-week-nav-group">
            {weeklyMenus.map((week, idx) => (
              <button
                key={week.id}
                type="button"
                className={`ec-filter-chip tabular-nums${selectedWeekIndex === idx ? ' is-active' : ''}`}
                onClick={() => setSelectedWeekIndex(idx)}
              >
                {week.week_label}
              </button>
            ))}
          </div>

          <Link to="/order">
            <Button type="primary" size="large">
              Đặt gói ngay
            </Button>
          </Link>
        </div>

        {/* Fitfood 1:1 Vertical-Divider Table: NGÀY | BỮA SÁNG | BỮA TRƯA | BỮA TỐI */}
        {currentWeek && (
          <div className="ec-menu-table-shell">
            <div className="ec-menu-matrix-head">
              <div>Ngày</div>
              <div>Bữa sáng</div>
              <div>Bữa trưa</div>
              <div>Bữa tối</div>
            </div>

            {currentWeek.days.map((day) => {
              const [weekdayName, datePart] = day.weekday_label.split(' · ')
              const isPastDay = day.menu_date < todayIso
              const shortDay = weekdayName
                .replace('Thứ Hai', 'T2')
                .replace('Thứ Ba', 'T3')
                .replace('Thứ Tư', 'T4')
                .replace('Thứ Năm', 'T5')
                .replace('Thứ Sáu', 'T6')
              return (
                <div key={day.menu_date} className="ec-menu-day-row">
                  <div className="ec-menu-day-badge-col">
                    <div className={`ec-menu-day-circle tabular-nums${isPastDay ? ' is-past' : ''}`}>
                      <span style={{ fontSize: 12, fontWeight: 700, lineHeight: '15px' }}>
                        {shortDay}
                      </span>
                      <span style={{ fontSize: 13.5, fontWeight: 800, lineHeight: '17px' }}>
                        {datePart}
                      </span>
                    </div>
                  </div>

                  {day.items.map(({ id, meal_slot, dish }) => (
                    <button
                      key={id}
                      type="button"
                      className="ec-menu-meal-cell"
                      onClick={() => setActiveDish(dish)}
                    >
                      <div>
                        <div className="ec-menu-cell-slot-mobile">
                          {MEAL_SLOT_LABEL[meal_slot]}
                        </div>
                        <div className="ec-menu-cell-title">{dish.name}</div>
                      </div>

                      <div className="ec-menu-cell-macro tabular-nums">
                        <span className="ec-menu-kcal-accent">{dish.kcal} Kcal</span>
                        <span style={{ color: '#c4d2c9' }}>|</span>
                        <span className="ec-menu-macro-nums">
                          {dish.protein_g}P · {dish.carb_g}C · {dish.fat_g}F
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )
            })}
          </div>
        )}

        {/* Dish Detail Modal (Opens Photo + Macros on Click) */}
        <Modal
          open={Boolean(activeDish)}
          onCancel={() => setActiveDish(null)}
          footer={
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="ec-meta-text">Có thể đổi tối đa 3 món khi đặt gói</span>
              <Link to="/order">
                <Button type="primary" onClick={() => setActiveDish(null)}>
                  Chọn gói ăn 5 ngày
                </Button>
              </Link>
            </div>
          }
          width={520}
          destroyOnHidden
        >
          {activeDish && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div
                style={{
                  borderRadius: 12,
                  overflow: 'hidden',
                  aspectRatio: '16 / 10',
                  backgroundColor: '#eef3ef',
                }}
              >
                <img
                  src={activeDish.image_url}
                  alt={activeDish.name}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
              </div>

              <div>
                <h2 style={{ margin: '0 0 6px', fontSize: 19, fontWeight: 700 }}>
                  {activeDish.name}
                </h2>
                <p style={{ margin: 0, fontSize: 14, color: 'var(--ec-text-secondary)' }}>
                  {activeDish.description}
                </p>
              </div>

              <div className="ec-macro-grid">
                <div className="ec-macro-cell">
                  <span className="ec-meta-text">Calo</span>
                  <strong className="tabular-nums" style={{ color: '#c84b14' }}>
                    {activeDish.kcal} kcal
                  </strong>
                </div>
                <div className="ec-macro-cell">
                  <span className="ec-meta-text">Đạm</span>
                  <strong className="tabular-nums">{activeDish.protein_g}g</strong>
                </div>
                <div className="ec-macro-cell">
                  <span className="ec-meta-text">Tinh bột</span>
                  <strong className="tabular-nums">{activeDish.carb_g}g</strong>
                </div>
                <div className="ec-macro-cell">
                  <span className="ec-meta-text">Chất béo</span>
                  <strong className="tabular-nums">{activeDish.fat_g}g</strong>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="ec-meta-text">Bảo quản ngăn mát</span>
                <span className="tabular-nums" style={{ fontWeight: 600 }}>
                  {activeDish.shelf_life_days} ngày
                </span>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </QueryStateBoundary>
  )
}
