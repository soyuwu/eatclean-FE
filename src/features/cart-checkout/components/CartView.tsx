import { useEffect, useMemo, useRef, useState } from 'react'
import {
  App as AntdApp,
  Button,
  DatePicker,
  Input,
  Select,
  Skeleton,
} from 'antd'
import dayjs from 'dayjs'
import type { Dayjs } from 'dayjs'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import {
  getUpcomingLockedDeliveryDates,
  isDeliveryDatePlanLocked,
} from '../../../shared/admin/mockSync'
import { OrderStepProgress, QueryStateBoundary, StatusChip } from '../../../shared/ui'
import {
  formatDateVn,
  formatKcal,
  formatMacroSummary,
  formatVnd,
} from '../../../shared/utils/format'
import { useAccountOverview, useAuthSession } from '../../auth-account'
import {
  buildFiveDaySchedule,
  getMondayOfWeek,
  isDeliveryDateDisabled,
  parseIsoDate,
  toIsoDate,
  useMealCatalog,
  useMidnightCountdown,
} from '../../meal-catalog'
import { buildEffectiveMockCatalog } from '../../meal-catalog/api'
import { findNextUnlockedStartDate } from '../api'
import { removeShoppingCartItem } from '../cartStore'
import type { DishDetail, MealSlot, PackageDetail, WeeklyMenuDetail } from '../../meal-catalog'
import {
  useAddOnProducts,
  useCreateOrder,
  useDeliveryFeeQuote,
  useSavedPlanDraft,
} from '../hooks'
import type { CartMealEntry } from '../types'
import { SwapDishDrawer } from './SwapDishDrawer'
import './cart-checkout.css'

const MEAL_SLOT_LABEL: Record<MealSlot, string> = {
  BREAKFAST: 'Bữa sáng',
  LUNCH: 'Bữa trưa',
  DINNER: 'Bữa tối',
}

function findWeekMenuForDate(
  dateIso: string,
  weeklyMenus: WeeklyMenuDetail[],
): WeeklyMenuDetail | undefined {
  const targetMonday = toIsoDate(getMondayOfWeek(parseIsoDate(dateIso)))
  return weeklyMenus.find((w) => w.week_start_date === targetMonday && w.published_at !== null)
}

function buildDefaultEntries(
  pkg: PackageDetail,
  scheduleDates: string[],
  weeklyMenus: WeeklyMenuDetail[],
): CartMealEntry[] {
  const entries: CartMealEntry[] = []

  scheduleDates.slice(0, 5).forEach((dateIso, idx) => {
    const seq = (idx + 1) as 1 | 2 | 3 | 4 | 5
    const weekMenu = findWeekMenuForDate(dateIso, weeklyMenus)
    const weekDays = weekMenu?.days ?? []
    const menuDay = weekDays.find((d) => d.menu_date === dateIso)

    for (const slot of pkg.meal_slots) {
      for (let sIdx = 1; sIdx <= slot.dish_count; sIdx++) {
        const slotItem = menuDay?.items.find((i) => i.meal_slot === slot.meal_slot)
        const chosenDish: DishDetail | null = slotItem?.dish ?? null

        entries.push({
          day_sequence: seq,
          meal_slot: slot.meal_slot,
          slot_index: sIdx,
          dish: chosenDish,
          default_dish: chosenDish,
          is_customized: false,
        })
      }
    }
  })

  return entries
}

function mergePreservedSwaps(
  prevEntries: CartMealEntry[],
  nextDefaults: CartMealEntry[],
  nextScheduleDates: string[],
  weeklyMenus: WeeklyMenuDetail[],
): {
  merged: CartMealEntry[]
  preservedCount: number
  droppedLabels: string[]
} {
  if (prevEntries.length === 0) {
    return { merged: nextDefaults, preservedCount: 0, droppedLabels: [] }
  }

  let preservedCount = 0
  let keptCustomizedCount = 0
  const droppedLabels: string[] = []

  const merged = nextDefaults.map((def) => {
    const prev = prevEntries.find(
      (e) =>
        e.day_sequence === def.day_sequence &&
        e.meal_slot === def.meal_slot &&
        e.slot_index === def.slot_index,
    )
    const wasCustomized = Boolean(
      prev && prev.default_dish !== null && prev.dish !== null && prev.dish.id !== prev.default_dish.id,
    )
    if (!wasCustomized || !prev?.dish) {
      return def
    }

    const dateIso = nextScheduleDates[def.day_sequence - 1]
    const targetWeek = dateIso ? findWeekMenuForDate(dateIso, weeklyMenus) : undefined
    const matchedInWeek = targetWeek?.days
      .flatMap((d) => d.items)
      .find((i) => i.meal_slot === def.meal_slot && i.dish.id === prev.dish?.id)?.dish

    if (matchedInWeek) {
      const countsAsCustom = def.default_dish !== null && matchedInWeek.id !== def.default_dish.id
      if (!countsAsCustom || keptCustomizedCount < 3) {
        if (countsAsCustom) keptCustomizedCount += 1
        preservedCount += 1
        return {
          ...def,
          dish: matchedInWeek,
          is_customized: countsAsCustom,
        }
      }
    }

    droppedLabels.push(
      `Ngày ${def.day_sequence} (${MEAL_SLOT_LABEL[def.meal_slot]}): ${prev.dish.name}`,
    )
    return def
  })

  return { merged, preservedCount, droppedLabels }
}

export function CartView() {
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { message, modal } = AntdApp.useApp()

  const savedDraft = useSavedPlanDraft()
  const { now, remainingText: remainingCountdown } = useMidnightCountdown()
  const sessionQuery = useAuthSession()
  const session = sessionQuery.data ?? null
  const accountQuery = useAccountOverview()
  const catalogQuery = useMealCatalog()
  const addOnsQuery = useAddOnProducts()
  const createOrderMutation = useCreateOrder()

  const catalog = catalogQuery.data
  const packages = catalog?.packages ?? []
  const weeklyMenus = catalog?.weekly_menus ?? []
  const zones = catalog?.delivery_zones ?? []
  const addOns = addOnsQuery.data ?? []
  const savedAddresses = accountQuery.data?.addresses ?? []

  const selectedPackageCode = searchParams.get('package') ?? savedDraft?.package_code ?? 'FIT 3'
  const [startDeliveryDate, setStartDeliveryDate] = useState<string>(() => {
    const today = new Date()
    const effectiveMenus = buildEffectiveMockCatalog().weekly_menus
    if (savedDraft?.start_delivery_date) {
      const parsed = dayjs(savedDraft.start_delivery_date)
      if (
        parsed.isValid() &&
        !isDeliveryDateDisabled(parsed.toDate(), today) &&
        !isDeliveryDatePlanLocked(savedDraft.start_delivery_date)
      ) {
        const draftSchedule = buildFiveDaySchedule(savedDraft.start_delivery_date, effectiveMenus)
        if (
          draftSchedule.every(
            (day) =>
              !isDeliveryDatePlanLocked(day.delivery_date) &&
              (effectiveMenus.length === 0 || day.is_menu_published),
          )
        ) {
          return savedDraft.start_delivery_date
        }
      }
    }
    return findNextUnlockedStartDate(today, effectiveMenus)
  })
  const prevPackageIdRef = useRef<string | null>(null)
  const [activeDaySeq, setActiveDaySeq] = useState<1 | 2 | 3 | 4 | 5>(1)
  const [entries, setEntries] = useState<CartMealEntry[]>([])
  const [addOnQuantities, setAddOnQuantities] = useState<Record<string, number>>({})

  const [selectedAddressId, setSelectedAddressId] = useState<string>('')
  const [addressHydrated, setAddressHydrated] = useState<boolean>(false)
  const [shipToName, setShipToName] = useState('')
  const [shipToPhone, setShipToPhone] = useState('')
  const [shipToAddress, setShipToAddress] = useState('')
  const [orderNote, setOrderNote] = useState('')
  const [deliveryZoneId, setDeliveryZoneId] = useState<string>(
    () => savedDraft?.delivery_zone_id ?? '',
  )

  const [swapTarget, setSwapTarget] = useState<{
    day_sequence: 1 | 2 | 3 | 4 | 5
    meal_slot: MealSlot
    slot_index: number
  } | null>(null)

  const activePackage = useMemo(
    () =>
      packages.find(
        (p) => p.code.toLowerCase() === selectedPackageCode.trim().toLowerCase(),
      ) ?? packages[0] ?? null,
    [packages, selectedPackageCode],
  )

  useEffect(() => {
    if (accountQuery.isLoading || addressHydrated) return
    const overview = accountQuery.data
    if (overview) {
      const matchingZoneAddr = savedDraft?.delivery_zone_id
        ? overview.addresses.find((a) => a.delivery_zone_id === savedDraft.delivery_zone_id)
        : undefined
      const defaultAddr =
        matchingZoneAddr ??
        overview.addresses.find((a) => a.is_default) ??
        overview.addresses[0] ??
        null

      if (defaultAddr) {
        setSelectedAddressId(defaultAddr.id)
        setShipToName(defaultAddr.recipient_name)
        setShipToPhone(defaultAddr.phone)
        if (!savedDraft?.delivery_zone_id || matchingZoneAddr) {
          setDeliveryZoneId(defaultAddr.delivery_zone_id)
          setShipToAddress(defaultAddr.address_line)
        }
      } else {
        setShipToName(overview.user.full_name)
        setShipToPhone(overview.user.phone ?? '')
      }
    }
    setAddressHydrated(true)
  }, [accountQuery.isLoading, accountQuery.data, addressHydrated, savedDraft?.delivery_zone_id])

  useEffect(() => {
    if (!deliveryZoneId && zones.length > 0 && addressHydrated) {
      const firstActive = zones.find((z) => z.is_active) ?? zones[0]
      setDeliveryZoneId(firstActive.id)
    }
  }, [deliveryZoneId, zones, addressHydrated])

  const scheduleDays = useMemo(
    () => buildFiveDaySchedule(startDeliveryDate, weeklyMenus),
    [startDeliveryDate, weeklyMenus],
  )

  const scheduleKey = scheduleDays.map((d) => d.delivery_date).join(',')

  useEffect(() => {
    if (!activePackage || weeklyMenus.length === 0 || scheduleDays.length < 5) {
      return
    }
    const nextDates = scheduleDays.map((d) => d.delivery_date)
    const nextDefaults = buildDefaultEntries(activePackage, nextDates, weeklyMenus)
    const isSamePackage = prevPackageIdRef.current === activePackage.id
    prevPackageIdRef.current = activePackage.id

    setEntries((prev) => {
      if (!isSamePackage || prev.length === 0) return nextDefaults
      return mergePreservedSwaps(prev, nextDefaults, nextDates, weeklyMenus).merged
    })
  }, [activePackage?.id, scheduleKey, weeklyMenus.length])

  const customCount = useMemo(
    () =>
      entries.filter(
        (e) => e.default_dish !== null && e.dish?.id !== e.default_dish.id,
      ).length,
    [entries],
  )

  const quoteQuery = useDeliveryFeeQuote(deliveryZoneId)
  const deliveryFeePerDay = quoteQuery.data?.delivery_fee_per_day ?? 22000
  const totalDeliveryFee = deliveryFeePerDay * 5

  const selectedZone = useMemo(
    () => zones.find((z) => z.id === deliveryZoneId) ?? null,
    [zones, deliveryZoneId],
  )

  const isZoneInvalid = Boolean(selectedZone && !selectedZone.is_active)
  const hasUnpublishedDay = scheduleDays.some((d) => !d.is_menu_published)
  const lockedScheduleDays = useMemo(
    () => scheduleDays.filter((d) => isDeliveryDatePlanLocked(d.delivery_date)),
    [scheduleDays],
  )
  const upcomingLockedDates = useMemo(
    () => getUpcomingLockedDeliveryDates(now, 21),
    [now],
  )

  const requiredMealsCount = activePackage?.total_meals ?? 0
  const filledMealsCount = entries.filter((e) => e.dish !== null).length
  const missingMealsCount = Math.max(0, requiredMealsCount - filledMealsCount)

  const addOnTotal = useMemo(() => {
    return addOns.reduce((sum, item) => sum + item.price * (addOnQuantities[item.id] ?? 0), 0)
  }, [addOns, addOnQuantities])

  const grandTotal = (activePackage?.price ?? 0) + totalDeliveryFee + addOnTotal

  const checkoutBlockReason = useMemo(() => {
    if (!activePackage) return 'Chưa chọn gói ăn'
    if (!deliveryZoneId) return 'Vui lòng chọn khu vực giao hàng tại TP.HCM'
    if (isZoneInvalid) return 'Khu vực nhận hàng nằm ngoài phạm vi TP.HCM'
    if (lockedScheduleDays.length > 0) {
      return `Ngày giao ${lockedScheduleDays.map((d) => formatDateVn(d.delivery_date)).join(', ')} đã bị khóa sổ chốt nhu cầu (LOCKED) — vui lòng chọn ngày bắt đầu giao khác`
    }
    if (hasUnpublishedDay) return 'Lịch giao có ngày thuộc tuần chưa công bố thực đơn'
    if (missingMealsCount > 0) {
      return `Cần đủ ${filledMealsCount}/${requiredMealsCount} suất để thanh toán`
    }
    if (!shipToName.trim() || !shipToPhone.trim() || !shipToAddress.trim()) {
      return 'Vui lòng điền đủ tên, SĐT và địa chỉ nhận hàng'
    }
    return null
  }, [
    activePackage,
    deliveryZoneId,
    isZoneInvalid,
    lockedScheduleDays,
    hasUnpublishedDay,
    missingMealsCount,
    filledMealsCount,
    requiredMealsCount,
    shipToName,
    shipToPhone,
    shipToAddress,
  ])

  const activeDayEntries = entries.filter((e) => e.day_sequence === activeDaySeq)
  const activeScheduleDay = scheduleDays.find((d) => d.day_sequence === activeDaySeq)

  const swapCandidates = useMemo(() => {
    if (!swapTarget) return []
    const targetDay = scheduleDays.find((d) => d.day_sequence === swapTarget.day_sequence)
    if (!targetDay) return []
    const targetWeek = findWeekMenuForDate(targetDay.delivery_date, weeklyMenus)
    if (!targetWeek) return []

    const unique = new Map<string, DishDetail>()
    for (const day of targetWeek.days) {
      for (const item of day.items) {
        if (item.meal_slot === swapTarget.meal_slot) {
          unique.set(item.dish.id, item.dish)
        }
      }
    }
    return Array.from(unique.values())
  }, [swapTarget, scheduleDays, weeklyMenus])

  const swapCurrentEntry = useMemo(() => {
    if (!swapTarget) return null
    return (
      entries.find(
        (e) =>
          e.day_sequence === swapTarget.day_sequence &&
          e.meal_slot === swapTarget.meal_slot &&
          e.slot_index === swapTarget.slot_index,
      ) ?? null
    )
  }, [entries, swapTarget])

  const handleConfirmSwapDish = (dish: DishDetail) => {
    if (!swapTarget || !swapCurrentEntry) return
    const isAlreadyCounted =
      swapCurrentEntry.default_dish !== null &&
      swapCurrentEntry.dish?.id !== swapCurrentEntry.default_dish.id
    const willBeCounted =
      swapCurrentEntry.default_dish !== null &&
      dish.id !== swapCurrentEntry.default_dish.id

    if (!isAlreadyCounted && willBeCounted && customCount >= 3) {
      message.warning('Bạn đã sử dụng hết 3/3 lượt đổi món trong gói này.')
      return
    }

    setEntries((prev) =>
      prev.map((e) =>
        e.day_sequence === swapTarget.day_sequence &&
        e.meal_slot === swapTarget.meal_slot &&
        e.slot_index === swapTarget.slot_index
          ? {
              ...e,
              dish,
              is_customized: e.default_dish !== null && dish.id !== e.default_dish.id,
            }
          : e,
      ),
    )
    message.success(`Đã cập nhật món "${dish.name}"`)
  }

  const handleStartDateChange = (date: Dayjs | null) => {
    if (!date) return
    const nextIso = date.format('YYYY-MM-DD')
    if (nextIso === startDeliveryDate) return

    if (isDeliveryDateDisabled(date.toDate(), now)) {
      message.warning('Ngày giao không hợp lệ — chỉ nhận Thứ 2 đến Thứ 6 từ D+3 trở đi.')
      return
    }
    const candidateLockedDays = buildFiveDaySchedule(nextIso, []).filter((day) =>
      isDeliveryDatePlanLocked(day.delivery_date),
    )
    if (candidateLockedDays.length > 0) {
      message.warning(
        `Lịch 5 ngày bắt đầu từ ${date.format('DD/MM/YYYY')} trùng ngày đã bị khóa sổ chốt nhu cầu (${candidateLockedDays.map((d) => formatDateVn(d.delivery_date)).join(', ')}) — vui lòng chọn ngày khác.`,
      )
      return
    }

    if (customCount > 0 && activePackage && weeklyMenus.length > 0) {
      const nextSchedule = buildFiveDaySchedule(nextIso, weeklyMenus)
      const nextDates = nextSchedule.map((d) => d.delivery_date)
      const nextDefaults = buildDefaultEntries(activePackage, nextDates, weeklyMenus)
      const { preservedCount, droppedLabels } = mergePreservedSwaps(
        entries,
        nextDefaults,
        nextDates,
        weeklyMenus,
      )

      if (droppedLabels.length > 0) {
        modal.confirm({
          title: 'Xác nhận đổi ngày bắt đầu giao?',
          content: (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div>
                Một số món bạn đã đổi không nằm trong thực đơn tuần mới và sẽ quay về món mặc định:
              </div>
              <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                {droppedLabels.map((lbl) => (
                  <li key={lbl}>{lbl}</li>
                ))}
              </ul>
              {preservedCount > 0 && (
                <div>{preservedCount} món tùy chỉnh hợp lệ khác vẫn được giữ nguyên.</div>
              )}
            </div>
          ),
          okText: 'Đổi ngày giao',
          cancelText: 'Giữ nguyên ngày cũ',
          onOk: () => {
            setStartDeliveryDate(nextIso)
            message.info(`Đã cập nhật lịch 5 ngày giao từ ${date.format('DD/MM/YYYY')}`)
          },
        })
        return
      }

      setStartDeliveryDate(nextIso)
      message.success(
        `Đã cập nhật lịch 5 ngày giao từ ${date.format('DD/MM/YYYY')} và giữ nguyên ${preservedCount} món bạn đã đổi.`,
      )
      return
    }

    setStartDeliveryDate(nextIso)
    message.info(`Đã cập nhật lịch 5 ngày giao từ ${date.format('DD/MM/YYYY')}`)
  }

  const currentReturnPath = `${location.pathname}${location.search}`

  const handlePlaceOrder = async () => {
    if (!session) {
      message.info('Vui lòng đăng nhập tài khoản để hoàn tất đặt đơn và theo dõi lịch giao 5 ngày.')
      navigate('/login', { state: { from: currentReturnPath } })
      return
    }
    if (checkoutBlockReason || !activePackage) {
      message.warning(checkoutBlockReason ?? 'Vui lòng kiểm tra lại giỏ hàng')
      return
    }

    const perDishPrice = Math.round(activePackage.price / Math.max(1, requiredMealsCount))

    const dishItems = entries
      .filter((e): e is CartMealEntry & { dish: DishDetail } => e.dish !== null)
      .map((e) => ({
        day_sequence: e.day_sequence,
        meal_slot: e.meal_slot,
        slot_index: e.slot_index,
        item_type: 'DISH' as const,
        dish_id: e.dish.id,
        dish_name: e.dish.name,
        add_on_product_id: null,
        quantity: 1,
        unit_price: perDishPrice,
      }))

    const addOnItems = addOns
      .filter((a) => (addOnQuantities[a.id] ?? 0) > 0)
      .map((a) => ({
        day_sequence: 1 as const,
        meal_slot: activePackage.meal_slots[0]?.meal_slot ?? ('LUNCH' as const),
        slot_index: null,
        item_type: 'ADDON' as const,
        dish_id: null,
        add_on_product_id: a.id,
        add_on_name: a.name,
        quantity: addOnQuantities[a.id] ?? 1,
        unit_price: a.price,
      }))

    try {
      const record = await createOrderMutation.mutateAsync({
        package_id: activePackage.id,
        package_code: activePackage.code,
        package_name: activePackage.name,
        package_price: activePackage.price,
        delivery_zone_id: deliveryZoneId,
        ship_to_name: shipToName,
        ship_to_phone: shipToPhone,
        ship_to_address: shipToAddress,
        order_note: orderNote.trim() || null,
        custom_count: customCount,
        allergen_confirmed_at: null,
        delivery_fee_per_day: deliveryFeePerDay,
        delivery_dates: scheduleDays.map((d) => d.delivery_date),
        items: [...dishItems, ...addOnItems],
      })
      const cartItemId = searchParams.get('item')
      if (cartItemId) {
        removeShoppingCartItem(cartItemId)
      }
      navigate(`/checkout/${encodeURIComponent(record.order.order_code)}`)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể tạo đơn hàng')
    }
  }

  useEffect(() => {
    if (
      isDeliveryDateDisabled(parseIsoDate(startDeliveryDate), now) ||
      lockedScheduleDays.length > 0
    ) {
      const nextValid = findNextUnlockedStartDate(now, weeklyMenus.length > 0 ? weeklyMenus : undefined)
      if (nextValid !== startDeliveryDate) {
        setStartDeliveryDate(nextValid)
      }
    }
  }, [now, startDeliveryDate, lockedScheduleDays.length, weeklyMenus])

  return (
    <QueryStateBoundary
      isLoading={catalogQuery.isLoading || addOnsQuery.isLoading}
      isError={catalogQuery.isError || addOnsQuery.isError}
      error={catalogQuery.error ?? addOnsQuery.error}
      onRetry={() => {
        if (catalogQuery.isError) void catalogQuery.refetch()
        if (addOnsQuery.isError) void addOnsQuery.refetch()
      }}
      isEmpty={!activePackage}
      emptyTitle="Giỏ món đang trống"
      emptyDescription="Chọn một gói ăn 5 ngày từ thực đơn để hệ thống tự động điền món chuẩn dinh dưỡng."
      emptyAction={
        <Link to="/order">
          <Button type="primary">Chọn gói ăn ngay</Button>
        </Link>
      }
      loadingSkeleton={
        <div className="ec-cart-layout">
          <div className="ec-cart-section-card">
            <Skeleton active paragraph={{ rows: 6 }} />
          </div>
          <div className="ec-cart-section-card">
            <Skeleton active paragraph={{ rows: 5 }} />
          </div>
        </div>
      }
    >
      {activePackage && (
        <>
          <div style={{ marginBottom: 12 }}>
            <Link to="/cart" className="ec-meta-text" style={{ fontWeight: 600 }}>
              ← Quay lại Giỏ hàng
            </Link>
          </div>
          <OrderStepProgress currentStep={2} />
          <div className="ec-cart-layout">
            {/* LEFT COLUMN: 5-Day Meal Customization & Add-ons */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              {/* Header & Swap Counter */}
              <section className="ec-cart-section-card">
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <h1 className="ec-page-title">{activePackage.name}</h1>
                  <strong
                    className="tabular-nums"
                    style={{ fontSize: 18, color: 'var(--ec-primary)' }}
                  >
                    {formatVnd(activePackage.price)}
                  </strong>
                </div>

                {/* Custom swap counter */}
                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: 12,
                    backgroundColor: 'var(--ec-storefront-bg)',
                    border: '1px solid var(--ec-storefront-border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>
                      Lượt đổi món trong gói
                    </div>
                    <div className="ec-meta-text">
                      Chỉ đổi món cùng bữa trong thực đơn tuần chứa ngày giao.
                    </div>
                  </div>
                  <StatusChip
                    label={`${customCount} / 3 lượt`}
                    tone={customCount >= 3 ? 'orange' : 'brand'}
                  />
                </div>

                {/* Delivery Date Picker inside Cart (> x + 3) */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>
                      Ngày bắt đầu giao (T2–T6, từ 3 ngày sau ngày đặt)
                    </div>
                    <div className="ec-meta-text tabular-nums">
                      Còn {remainingCountdown} để điều chỉnh trước 23:59 hôm nay
                    </div>
                  </div>

                  <DatePicker
                    format="DD/MM/YYYY"
                    allowClear={false}
                    value={dayjs(startDeliveryDate)}
                    disabledDate={(d) => {
                      if (isDeliveryDateDisabled(d.toDate(), now)) return true
                      const candidateIso = toIsoDate(d.toDate())
                      if (isDeliveryDatePlanLocked(candidateIso)) return true
                      return buildFiveDaySchedule(candidateIso, []).some((day) =>
                        isDeliveryDatePlanLocked(day.delivery_date),
                      )
                    }}
                    onChange={handleStartDateChange}
                  />
                </div>

                {upcomingLockedDates.length > 0 && (
                  <div
                    style={{
                      padding: '8px 12px',
                      borderRadius: 10,
                      backgroundColor: '#FFFBEB',
                      border: '1px solid #FDE68A',
                      fontSize: 12.5,
                      color: '#92400E',
                      lineHeight: '18px',
                    }}
                  >
                    <strong>Lưu ý lịch giao:</strong> Ngày{' '}
                    <span className="tabular-nums">
                      {upcomingLockedDates.map(formatDateVn).join(', ')}
                    </span>{' '}
                    đã được Admin khóa sổ chốt nhu cầu (LOCKED) nên tạm khóa trên lịch; hệ thống tự
                    động chọn ngày giao mở gần nhất.
                  </div>
                )}

                {/* 5-Day Selector Strip */}
                <div className="ec-cart-day-tabs" role="tablist" aria-label="Chọn ngày giao">
                  {scheduleDays.map((day) => {
                    const dayEntries = entries.filter((e) => e.day_sequence === day.day_sequence)
                    const dayMissing = dayEntries.some((e) => e.dish === null)
                    const isActive = activeDaySeq === day.day_sequence

                    return (
                      <button
                        key={day.day_sequence}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        className={`ec-cart-day-tab${isActive ? ' is-active' : ''}${dayMissing ? ' is-missing' : ''}`}
                        onClick={() => setActiveDaySeq(day.day_sequence)}
                      >
                        <span className="tabular-nums" style={{ fontSize: 11, fontWeight: 600 }}>
                          {day.weekday_short} {day.date_short}
                        </span>
                        <span style={{ fontSize: 11, opacity: isActive ? 0.92 : 0.78 }}>
                          {dayMissing ? 'Thiếu món' : 'Đủ món'}
                        </span>
                      </button>
                    )
                  })}
                </div>

                {/* Active Day Meals */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {activeDayEntries.map((entry) => {
                    const dish = entry.dish

                    return (
                      <div key={`${entry.day_sequence}-${entry.meal_slot}-${entry.slot_index}`}>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            marginBottom: 8,
                          }}
                        >
                          <span style={{ fontSize: 14, fontWeight: 700 }}>
                            {MEAL_SLOT_LABEL[entry.meal_slot]}
                          </span>
                          <StatusChip
                            label={dish ? '1/1 món' : '0/1 món'}
                            tone={dish ? 'success' : 'warning'}
                          />
                        </div>

                        {dish ? (
                          <div className="ec-cart-meal-row">
                            <div className="ec-cart-meal-thumb">
                              <img src={dish.image_url} alt={dish.name} />
                            </div>
                            <div
                              style={{
                                flex: 1,
                                minWidth: 0,
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 6,
                              }}
                            >
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'flex-start',
                                  justifyContent: 'space-between',
                                  gap: 8,
                                }}
                              >
                                <span style={{ fontSize: 15, fontWeight: 700 }}>{dish.name}</span>
                                {entry.is_customized && (
                                  <StatusChip label="Đã đổi" tone="orange" />
                                )}
                              </div>

                              <div className="ec-meta-text tabular-nums">
                                {formatKcal(dish.kcal)} ·{' '}
                                {formatMacroSummary(dish.protein_g, dish.carb_g, dish.fat_g)}
                              </div>

                              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
                                <Button
                                  size="small"
                                  type="default"
                                  disabled={customCount >= 3 && !entry.is_customized}
                                  onClick={() =>
                                    setSwapTarget({
                                      day_sequence: entry.day_sequence,
                                      meal_slot: entry.meal_slot,
                                      slot_index: entry.slot_index,
                                    })
                                  }
                                >
                                  {customCount >= 3 && !entry.is_customized
                                    ? 'Hết lượt đổi (3/3)'
                                    : 'Đổi món'}
                                </Button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="ec-cart-missing-slot">
                            <span style={{ fontSize: 13, fontWeight: 700, color: '#9A5B00' }}>
                              {MEAL_SLOT_LABEL[entry.meal_slot]} đang thiếu 1 món
                            </span>
                            <span className="ec-meta-text">
                              Chọn 1 món cùng bữa từ thực đơn tuần để đủ định mức của gói.
                            </span>
                            <Button
                              type="default"
                              onClick={() =>
                                setSwapTarget({
                                  day_sequence: entry.day_sequence,
                                  meal_slot: entry.meal_slot,
                                  slot_index: entry.slot_index,
                                })
                              }
                            >
                              + Chọn món {MEAL_SLOT_LABEL[entry.meal_slot].toLowerCase()}
                            </Button>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </section>

              {/* Add-on Products */}
              <section className="ec-cart-section-card">
                <div>
                  <h2 className="ec-section-title">Mua kèm (không bắt buộc)</h2>
                  <p className="ec-meta-text" style={{ margin: '4px 0 0' }}>
                    Nước ép lạnh, hạt dinh dưỡng và trái cây tươi giao kèm túi ăn ngày đầu tiên.
                  </p>
                </div>

                <div>
                  {addOns.map((item) => {
                    const qty = addOnQuantities[item.id] ?? 0
                    return (
                      <div key={item.id} className="ec-addon-row">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                          <div
                            style={{
                              width: 64,
                              height: 48,
                              borderRadius: 8,
                              overflow: 'hidden',
                              flexShrink: 0,
                              backgroundColor: '#eef3ef',
                            }}
                          >
                            <img
                              src={item.image_url}
                              alt={item.name}
                              loading="lazy"
                              style={{
                                width: '100%',
                                height: '100%',
                                objectFit: 'cover',
                                display: 'block',
                              }}
                            />
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 14, fontWeight: 600 }}>{item.name}</div>
                            <div className="ec-meta-text tabular-nums">
                              {formatVnd(item.price)} / {item.unit_label}
                            </div>
                          </div>
                        </div>

                        <div className="ec-qty-stepper">
                          <button
                            type="button"
                            className="ec-qty-btn"
                            disabled={qty <= 0}
                            aria-label={`Giảm ${item.name}`}
                            onClick={() =>
                              setAddOnQuantities((prev) => ({
                                ...prev,
                                [item.id]: Math.max(0, (prev[item.id] ?? 0) - 1),
                              }))
                            }
                          >
                            −
                          </button>
                          <span
                            className="tabular-nums"
                            style={{ minWidth: 22, textAlign: 'center', fontWeight: 700 }}
                          >
                            {qty}
                          </span>
                          <button
                            type="button"
                            className="ec-qty-btn"
                            aria-label={`Tăng ${item.name}`}
                            onClick={() =>
                              setAddOnQuantities((prev) => ({
                                ...prev,
                                [item.id]: (prev[item.id] ?? 0) + 1,
                              }))
                            }
                          >
                            +
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            </div>

            {/* RIGHT COLUMN: Shipping Info & Sticky Summary */}
            <aside className="ec-cart-summary-sticky">
              <div className="ec-cart-section-card">
                <h2 className="ec-section-title">Thông tin nhận hàng</h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {savedAddresses.length > 0 && (
                    <Select
                      value={selectedAddressId || undefined}
                      placeholder="Chọn nhanh từ sổ địa chỉ đã lưu"
                      options={savedAddresses.map((addr) => ({
                        value: addr.id,
                        label: `${addr.recipient_name} — ${addr.address_line}`,
                      }))}
                      onChange={(addrId: string) => {
                        setSelectedAddressId(addrId)
                        const chosen = savedAddresses.find((a) => a.id === addrId)
                        if (chosen) {
                          setShipToName(chosen.recipient_name)
                          setShipToPhone(chosen.phone)
                          setDeliveryZoneId(chosen.delivery_zone_id)
                          setShipToAddress(chosen.address_line)
                        }
                      }}
                    />
                  )}
                  <Input
                    value={shipToName}
                    onChange={(e) => setShipToName(e.target.value)}
                    placeholder="Tên người nhận"
                  />
                  <Input
                    className="tabular-nums"
                    value={shipToPhone}
                    onChange={(e) => setShipToPhone(e.target.value)}
                    placeholder="Số điện thoại"
                  />
                  <Select
                    value={deliveryZoneId || undefined}
                    onChange={(val: string) => {
                      setDeliveryZoneId(val)
                      const matchedSaved = savedAddresses.find((a) => a.delivery_zone_id === val)
                      if (matchedSaved) {
                        setSelectedAddressId(matchedSaved.id)
                        setShipToAddress(matchedSaved.address_line)
                      } else if (selectedAddressId) {
                        setSelectedAddressId('')
                        setShipToAddress('')
                      }
                    }}
                    options={zones.map((z) => ({
                      value: z.id,
                      label: z.ward ? `${z.district} — ${z.ward}` : z.name,
                    }))}
                    placeholder="Chọn khu vực TP.HCM"
                  />
                  <Input
                    value={shipToAddress}
                    onChange={(e) => setShipToAddress(e.target.value)}
                    placeholder="Số nhà, tên đường..."
                  />
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>
                      Ghi chú cho bếp / Dị ứng thực phẩm (không bắt buộc)
                    </div>
                    <Input.TextArea
                      rows={2}
                      value={orderNote}
                      onChange={(e) => setOrderNote(e.target.value)}
                      placeholder="VD: Dị ứng đậu phộng, không hành, ít cay, giao giờ hành chính..."
                      maxLength={250}
                    />
                  </div>
                </div>
                <p className="ec-meta-text" style={{ margin: 0 }}>
                  Địa chỉ &amp; SĐT được khóa sau khi thanh toán để đồng bộ thông tin giao nhận.
                </p>
              </div>

              <div className="ec-cart-section-card">
                <h2 className="ec-section-title">Tóm tắt đơn hàng</h2>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div className="ec-summary-row">
                    <span>
                      Gói {activePackage.code} ({requiredMealsCount} suất)
                    </span>
                    <strong className="tabular-nums">{formatVnd(activePackage.price)}</strong>
                  </div>
                  <div className="ec-summary-row">
                    <span>
                      Phí giao (5 ngày × {formatVnd(deliveryFeePerDay)})
                    </span>
                    <strong className="tabular-nums">{formatVnd(totalDeliveryFee)}</strong>
                  </div>
                  {addOnTotal > 0 && (
                    <div className="ec-summary-row">
                      <span>Sản phẩm bán kèm</span>
                      <strong className="tabular-nums">{formatVnd(addOnTotal)}</strong>
                    </div>
                  )}
                  <div
                    className="ec-summary-row"
                    style={{
                      paddingTop: 12,
                      marginTop: 4,
                      borderTop: '1px solid var(--ec-storefront-border)',
                      fontSize: 16,
                    }}
                  >
                    <strong>Tổng thanh toán (100%)</strong>
                    <strong
                      className="tabular-nums"
                      style={{ fontSize: 20, color: 'var(--ec-primary)' }}
                    >
                      {formatVnd(grandTotal)}
                    </strong>
                  </div>
                </div>

                {!sessionQuery.isLoading && !session ? (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: 10,
                      backgroundColor: 'var(--ec-warning-soft)',
                      color: '#9A5B00',
                      fontSize: 12.5,
                      fontWeight: 600,
                    }}
                  >
                    Vui lòng đăng nhập tài khoản khách hàng trước khi tạo đơn để theo dõi lịch giao 5
                    ngày và hỗ trợ hoàn tiền.
                  </div>
                ) : (
                  checkoutBlockReason && (
                    <div
                      style={{
                        padding: '8px 12px',
                        borderRadius: 10,
                        backgroundColor: 'var(--ec-warning-soft)',
                        color: '#9A5B00',
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    >
                      {checkoutBlockReason}
                    </div>
                  )
                )}

                <div className="ec-desktop-checkout-cta">
                  {!sessionQuery.isLoading && !session ? (
                    <Button
                      type="primary"
                      size="large"
                      block
                      onClick={() => navigate('/login', { state: { from: currentReturnPath } })}
                    >
                      Đăng nhập để đặt đơn &amp; Thanh toán
                    </Button>
                  ) : (
                    <Button
                      type="primary"
                      size="large"
                      block
                      disabled={sessionQuery.isLoading || Boolean(checkoutBlockReason)}
                      loading={createOrderMutation.isPending}
                      onClick={() => void handlePlaceOrder()}
                    >
                      Xác nhận &amp; Thanh toán VietQR
                    </Button>
                  )}
                </div>

                <p className="ec-meta-text" style={{ margin: 0, textAlign: 'center' }}>
                  Thanh toán trả trước 100% qua mã VietQR · Không áp dụng COD
                </p>
              </div>
            </aside>
          </div>

          {/* Mobile Sticky Checkout Bar (< 1024px) */}
          <div className="ec-mobile-sticky-checkout">
            <div>
              <div className="ec-meta-text">
                {!sessionQuery.isLoading && !session ? (
                  <span style={{ color: '#9A5B00', fontWeight: 600 }}>
                    Cần đăng nhập để đặt đơn &amp; thanh toán
                  </span>
                ) : checkoutBlockReason ? (
                  <span style={{ color: 'var(--ec-danger)' }}>{checkoutBlockReason}</span>
                ) : (
                  `Đủ ${filledMealsCount}/${requiredMealsCount} suất · Đã gồm phí giao 5 ngày`
                )}
              </div>
              <div
                className="tabular-nums"
                style={{ fontSize: 18, fontWeight: 700, color: 'var(--ec-primary)' }}
              >
                {formatVnd(grandTotal)}
              </div>
            </div>

            {!sessionQuery.isLoading && !session ? (
              <Button
                type="primary"
                size="large"
                onClick={() => navigate('/login', { state: { from: currentReturnPath } })}
              >
                Đăng nhập
              </Button>
            ) : (
              <Button
                type="primary"
                size="large"
                disabled={sessionQuery.isLoading || Boolean(checkoutBlockReason)}
                loading={createOrderMutation.isPending}
                onClick={() => void handlePlaceOrder()}
              >
                Thanh toán
              </Button>
            )}
          </div>

          {/* C3 Swap Dish Drawer */}
          <SwapDishDrawer
            open={Boolean(swapTarget)}
            onClose={() => setSwapTarget(null)}
            mealSlot={swapTarget?.meal_slot ?? 'LUNCH'}
            dayLabel={
              swapTarget
                ? (() => {
                    const targetDay = scheduleDays.find(
                      (d) => d.day_sequence === swapTarget.day_sequence,
                    )
                    return targetDay
                      ? `${targetDay.weekday_short} ${formatDateVn(targetDay.delivery_date)}`
                      : ''
                  })()
                : activeScheduleDay
                  ? `${activeScheduleDay.weekday_short} ${formatDateVn(activeScheduleDay.delivery_date)}`
                  : ''
            }
            currentDishId={swapCurrentEntry?.dish?.id ?? null}
            candidates={swapCandidates}
            remainingSwaps={Math.max(0, 3 - customCount)}
            isFillingEmptySlot={swapCurrentEntry?.dish === null}
            onConfirmSwap={handleConfirmSwapDish}
          />
        </>
      )}
    </QueryStateBoundary>
  )
}
