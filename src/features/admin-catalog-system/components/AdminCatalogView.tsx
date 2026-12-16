import { useEffect, useMemo, useState } from 'react'
import {
  App as AntdApp,
  Button,
  DatePicker,
  Drawer,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Skeleton,
  Switch,
  Table,
  Tabs,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import dayjs from 'dayjs'
import { useAdminContext } from '../../../shared/admin/AdminContext'
import { QueryStateBoundary, StatusChip } from '../../../shared/ui'
import {
  formatDateTimeVn,
  formatDateVn,
  formatKcalRange,
  formatVnd,
} from '../../../shared/utils/format'
import type { MealSlot } from '../../meal-catalog'
import {
  useCatalogSystemData,
  usePublishWeeklyMenu,
  useSaveDishRecipe,
  useUpsertAdminAddOn,
  useUpsertAdminDish,
  useUpsertAdminPackage,
  useUpsertWeeklyMenu,
} from '../hooks'
import type {
  AdminAddOnItem,
  AdminDishItem,
  AdminPackageItem,
  AdminWeeklyMenuItem,
  RecipeItemRow,
} from '../types'

export interface AdminCatalogViewProps {
  searchKeyword?: string
}

const WEEKDAYS = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu']
const SLOTS: { key: MealSlot; label: string }[] = [
  { key: 'BREAKFAST', label: 'Sáng' },
  { key: 'LUNCH', label: 'Trưa' },
  { key: 'DINNER', label: 'Tối' },
]

export function AdminCatalogView({ searchKeyword = '' }: AdminCatalogViewProps) {
  const { message } = AntdApp.useApp()
  const { clearSearch } = useAdminContext()
  const query = useCatalogSystemData()

  const upsertPkgMutation = useUpsertAdminPackage()
  const upsertAddOnMutation = useUpsertAdminAddOn()
  const upsertDishMutation = useUpsertAdminDish()
  const saveRecipeMutation = useSaveDishRecipe()
  const upsertMenuMutation = useUpsertWeeklyMenu()
  const publishMenuMutation = usePublishWeeklyMenu()

  const [pkgForm] = Form.useForm()
  const [addOnForm] = Form.useForm()
  const [dishForm] = Form.useForm()

  const data = query.data

  // Package Modal State
  const [pkgModalOpen, setPkgModalOpen] = useState(false)
  const [editingPkg, setEditingPkg] = useState<AdminPackageItem | null>(null)

  // Add-on Modal State
  const [addOnModalOpen, setAddOnModalOpen] = useState(false)
  const [editingAddOn, setEditingAddOn] = useState<AdminAddOnItem | null>(null)

  // Dish Modal State
  const [dishModalOpen, setDishModalOpen] = useState(false)
  const [editingDish, setEditingDish] = useState<AdminDishItem | null>(null)

  // Recipe Drawer State (kept intact)
  const [recipeDish, setRecipeDish] = useState<AdminDishItem | null>(null)
  const [recipeRows, setRecipeRows] = useState<RecipeItemRow[]>([])
  const [newIngName, setNewIngName] = useState('')
  const [newIngQty, setNewIngQty] = useState<number>(0.15)
  const [newIngUnit, setNewIngUnit] = useState('kg')

  // Weekly Menu Drawer State (Create / Edit)
  const [menuDrawerOpen, setMenuDrawerOpen] = useState(false)
  const [editingMenu, setEditingMenu] = useState<AdminWeeklyMenuItem | null>(null)
  const [menuStartDate, setMenuStartDate] = useState<string>(
    dayjs().startOf('week').add(1, 'day').format('YYYY-MM-DD'),
  )
  const [menuLabel, setMenuLabel] = useState<string>('')
  const [menuSlotMap, setMenuSlotMap] = useState<Record<string, string>>({})

  const dishById = useMemo(
    () => new Map((data?.dishes ?? []).map((d) => [d.id, d])),
    [data?.dishes],
  )
  const dishOptions = useMemo(
    () => (data?.dishes ?? []).map((d) => ({ value: d.id, label: `${d.name} (${d.kcal} kcal)` })),
    [data?.dishes],
  )

  // Sync modal forms after Modal mounts its Form (prevents AntD useForm not-connected warning)
  useEffect(() => {
    if (!pkgModalOpen) return
    if (editingPkg) {
      pkgForm.setFieldsValue({
        code: editingPkg.code,
        name: editingPkg.name,
        price: editingPkg.price,
        kcal_min: editingPkg.kcal_min,
        kcal_max: editingPkg.kcal_max,
        portion_factor: editingPkg.portion_factor,
        status: editingPkg.status,
      })
    } else {
      pkgForm.resetFields()
      pkgForm.setFieldsValue({ portion_factor: 1.0, status: 'ACTIVE' })
    }
  }, [pkgModalOpen, editingPkg, pkgForm])

  useEffect(() => {
    if (!addOnModalOpen) return
    if (editingAddOn) {
      addOnForm.setFieldsValue({
        name: editingAddOn.name,
        price: editingAddOn.price,
        is_active: editingAddOn.is_active,
      })
    } else {
      addOnForm.resetFields()
      addOnForm.setFieldsValue({ is_active: true })
    }
  }, [addOnModalOpen, editingAddOn, addOnForm])

  useEffect(() => {
    if (!dishModalOpen) return
    if (editingDish) {
      dishForm.setFieldsValue({
        name: editingDish.name,
        kcal: editingDish.kcal,
        protein_g: editingDish.protein_g,
        carb_g: editingDish.carb_g,
        fat_g: editingDish.fat_g,
        shelf_life_days: editingDish.shelf_life_days,
        is_active: editingDish.is_active,
      })
    } else {
      dishForm.resetFields()
      dishForm.setFieldsValue({ shelf_life_days: 3, is_active: true })
    }
  }, [dishModalOpen, editingDish, dishForm])

  // Package Handlers
  const openPkgModal = (pkg: AdminPackageItem | null) => {
    setEditingPkg(pkg)
    setPkgModalOpen(true)
  }

  const handleSavePkg = async (values: {
    code: string
    name: string
    price: number
    kcal_min?: number
    kcal_max?: number
    portion_factor: number
    status: 'ACTIVE' | 'INACTIVE'
  }) => {
    try {
      await upsertPkgMutation.mutateAsync({
        id: editingPkg?.id,
        code: values.code,
        name: values.name,
        price: values.price,
        kcal_min: values.kcal_min ?? null,
        kcal_max: values.kcal_max ?? null,
        portion_factor: values.portion_factor,
        status: values.status,
      })
      message.success(editingPkg ? 'Đã cập nhật gói ăn.' : 'Đã thêm gói ăn mới.')
      setPkgModalOpen(false)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể lưu gói ăn')
    }
  }

  // Add-on Handlers
  const openAddOnModal = (item: AdminAddOnItem | null) => {
    setEditingAddOn(item)
    setAddOnModalOpen(true)
  }

  const handleSaveAddOn = async (values: { name: string; price: number; is_active: boolean }) => {
    try {
      await upsertAddOnMutation.mutateAsync({
        id: editingAddOn?.id,
        name: values.name,
        price: values.price,
        is_active: values.is_active,
      })
      message.success(editingAddOn ? 'Đã cập nhật sản phẩm bán kèm.' : 'Đã thêm sản phẩm bán kèm.')
      setAddOnModalOpen(false)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể lưu sản phẩm bán kèm')
    }
  }

  // Dish Handlers
  const openDishModal = (dish: AdminDishItem | null) => {
    setEditingDish(dish)
    setDishModalOpen(true)
  }

  const handleSaveDish = async (values: {
    name: string
    kcal: number
    protein_g: number
    carb_g: number
    fat_g: number
    shelf_life_days: number
    is_active: boolean
  }) => {
    try {
      await upsertDishMutation.mutateAsync({
        id: editingDish?.id,
        name: values.name,
        kcal: values.kcal,
        protein_g: values.protein_g,
        carb_g: values.carb_g,
        fat_g: values.fat_g,
        shelf_life_days: values.shelf_life_days,
        allergen_names: editingDish?.allergen_names ?? [],
        is_active: values.is_active,
      })
      message.success(editingDish ? 'Đã cập nhật món ăn.' : 'Đã thêm món ăn mới.')
      setDishModalOpen(false)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể lưu món ăn')
    }
  }

  // Recipe Handlers (unchanged behavior)
  const openRecipeDrawer = (dish: AdminDishItem) => {
    setRecipeDish(dish)
    setRecipeRows([...dish.recipe_items])
  }

  const handleAddRecipeRow = () => {
    if (!newIngName.trim() || newIngQty <= 0) return
    setRecipeRows((prev) => [
      ...prev,
      {
        ingredient_id: `ing-${Date.now()}`,
        ingredient_name: newIngName.trim(),
        unit: newIngUnit,
        qty_per_portion: newIngQty,
      },
    ])
    setNewIngName('')
  }

  const handleSaveRecipe = async () => {
    if (!recipeDish) return
    try {
      await saveRecipeMutation.mutateAsync({ dish_id: recipeDish.id, recipe_items: recipeRows })
      message.success(`Đã lưu công thức cho "${recipeDish.name}".`)
      setRecipeDish(null)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể lưu công thức')
    }
  }

  // Weekly Menu Handlers (Create / Edit / Publish)
  const openMenuDrawer = (menu: AdminWeeklyMenuItem | null) => {
    setEditingMenu(menu)
    const fallbackDishId = data?.dishes[0]?.id ?? ''
    if (menu) {
      setMenuStartDate(menu.week_start_date)
      setMenuLabel(menu.week_label)
      const dates = Array.from(new Set(menu.menu_items.map((m) => m.menu_date))).sort()
      const nextMap: Record<string, string> = {}
      menu.menu_items.forEach((mi) => {
        const dayIdx = dates.indexOf(mi.menu_date)
        if (dayIdx >= 0) {
          nextMap[`${dayIdx}-${mi.meal_slot}`] = mi.dish_id
        }
      })
      setMenuSlotMap(nextMap)
    } else {
      const nextMonday = dayjs().startOf('week').add(15, 'day')
      const nextFriday = nextMonday.add(4, 'day')
      setMenuStartDate(nextMonday.format('YYYY-MM-DD'))
      setMenuLabel(
        `Tuần mới (${nextMonday.format('DD/MM')} – ${nextFriday.format('DD/MM')})`,
      )
      const nextMap: Record<string, string> = {}
      for (let d = 0; d < 5; d += 1) {
        for (const s of SLOTS) {
          nextMap[`${d}-${s.key}`] = fallbackDishId
        }
      }
      setMenuSlotMap(nextMap)
    }
    setMenuDrawerOpen(true)
  }

  const handleSaveWeeklyMenu = async () => {
    if (!menuLabel.trim() || !menuStartDate) {
      message.warning('Vui lòng nhập tên thực đơn và ngày bắt đầu tuần.')
      return
    }
    try {
      await upsertMenuMutation.mutateAsync({
        id: editingMenu?.id,
        week_start_date: menuStartDate,
        week_label: menuLabel,
        slot_dish_map: menuSlotMap,
      })
      message.success(
        editingMenu
          ? 'Đã cập nhật thực đơn tuần.'
          : 'Đã tạo thực đơn tuần ở trạng thái Nháp — bấm Công bố khi đã đủ công thức.',
      )
      setMenuDrawerOpen(false)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể lưu thực đơn tuần')
    }
  }

  const handlePublishWeeklyMenu = async (menu: AdminWeeklyMenuItem) => {
    try {
      await publishMenuMutation.mutateAsync(menu.id)
      message.success(`Đã công bố thực đơn ${menu.week_label}.`)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể công bố thực đơn tuần')
    }
  }

  const normalizedQuery = searchKeyword.trim().toLowerCase()
  const filteredPackages = useMemo(
    () =>
      (data?.packages ?? []).filter(
        (p) =>
          !normalizedQuery ||
          p.code.toLowerCase().includes(normalizedQuery) ||
          p.name.toLowerCase().includes(normalizedQuery),
      ),
    [data?.packages, normalizedQuery],
  )
  const filteredAddOns = useMemo(
    () =>
      (data?.add_on_products ?? []).filter(
        (a) => !normalizedQuery || a.name.toLowerCase().includes(normalizedQuery),
      ),
    [data?.add_on_products, normalizedQuery],
  )
  const filteredDishes = useMemo(
    () =>
      (data?.dishes ?? []).filter(
        (d) => !normalizedQuery || d.name.toLowerCase().includes(normalizedQuery),
      ),
    [data?.dishes, normalizedQuery],
  )
  const filteredMenus = useMemo(
    () =>
      (data?.weekly_menus ?? []).filter(
        (m) =>
          !normalizedQuery ||
          m.week_label.toLowerCase().includes(normalizedQuery) ||
          m.week_start_date.includes(normalizedQuery),
      ),
    [data?.weekly_menus, normalizedQuery],
  )

  const packageColumns: ColumnsType<AdminPackageItem> = [
    {
      title: 'Gói ăn',
      key: 'pkg',
      render: (_, r) => (
        <div>
          <strong className="tabular-nums">{r.code}</strong> · {r.name}
          <div className="ec-meta-text tabular-nums">
            {formatKcalRange(r.kcal_min, r.kcal_max)} · Hệ số {r.portion_factor.toFixed(1)}x
          </div>
        </div>
      ),
    },
    {
      title: 'Giá / 5 ngày',
      dataIndex: 'price',
      key: 'price',
      align: 'right',
      width: 150,
      render: (v: number) => (
        <strong className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
          {formatVnd(v)}
        </strong>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      align: 'center',
      width: 130,
      render: (s: AdminPackageItem['status']) => <StatusChip status={s} />,
    },
    {
      title: 'Thao tác',
      key: 'act',
      align: 'center',
      width: 100,
      render: (_, r) => (
        <Button size="small" onClick={() => openPkgModal(r)}>
          Sửa
        </Button>
      ),
    },
  ]

  const addOnColumns: ColumnsType<AdminAddOnItem> = [
    { title: 'Sản phẩm bán kèm', dataIndex: 'name', key: 'name', render: (v: string) => <strong>{v}</strong> },
    {
      title: 'Đơn giá',
      dataIndex: 'price',
      key: 'price',
      align: 'right',
      width: 150,
      render: (v: number) => (
        <strong className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
          {formatVnd(v)}
        </strong>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'is_active',
      key: 'is_active',
      align: 'center',
      width: 130,
      render: (active: boolean) => <StatusChip status={active ? 'ACTIVE' : 'INACTIVE'} />,
    },
    {
      title: 'Thao tác',
      key: 'act',
      align: 'center',
      width: 100,
      render: (_, r) => (
        <Button size="small" onClick={() => openAddOnModal(r)}>
          Sửa
        </Button>
      ),
    },
  ]

  const dishColumns: ColumnsType<AdminDishItem> = [
    {
      title: 'Món ăn',
      key: 'name',
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 700 }}>{r.name}</div>
          <div className="ec-meta-text tabular-nums">
            {r.kcal} kcal · P {r.protein_g}g · C {r.carb_g}g · F {r.fat_g}g
          </div>
        </div>
      ),
    },
    {
      title: 'Công thức',
      key: 'recipe',
      align: 'center',
      width: 160,
      render: (_, r) =>
        r.recipe_items.length > 0 ? (
          <StatusChip label={`${r.recipe_items.length} nguyên liệu`} tone="success" />
        ) : (
          <StatusChip label="Thiếu công thức" tone="danger" />
        ),
    },
    {
      title: 'Thao tác',
      key: 'act',
      align: 'center',
      width: 200,
      render: (_, r) => (
        <div style={{ display: 'inline-flex', gap: 8, justifyContent: 'center' }}>
          <Button size="small" onClick={() => openDishModal(r)}>
            Sửa món
          </Button>
          <Button size="small" type="default" onClick={() => openRecipeDrawer(r)}>
            Công thức
          </Button>
        </div>
      ),
    },
  ]

  return (
    <QueryStateBoundary
      isLoading={query.isLoading}
      isError={query.isError}
      error={query.error}
      onRetry={() => void query.refetch()}
      isEmpty={!data}
      emptyTitle="Chưa có dữ liệu danh mục"
      loadingSkeleton={
        <div className="ec-card" style={{ padding: 20 }}>
          <Skeleton active paragraph={{ rows: 6 }} />
        </div>
      }
    >
      {data && (
        <>
          <Tabs
            items={[
              {
                key: 'packages',
                label: `Gói ăn (${data.packages.length}) & Bán kèm (${data.add_on_products.length})`,
                children: (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                    <section className="ec-card" style={{ padding: 20 }}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: 14,
                          gap: 10,
                        }}
                      >
                        <h2 className="ec-section-title">Gói ăn 5 ngày</h2>
                        <Button type="primary" onClick={() => openPkgModal(null)}>
                          + Thêm gói ăn
                        </Button>
                      </div>
                      <Table<AdminPackageItem>
                        rowKey="id"
                        columns={packageColumns}
                        dataSource={filteredPackages}
                        pagination={false}
                        size="small"
                        locale={{
                          emptyText: (
                            <Empty
                              image={Empty.PRESENTED_IMAGE_SIMPLE}
                              description="Không có gói ăn phù hợp từ khóa"
                            >
                              {Boolean(normalizedQuery) && (
                                <Button size="small" onClick={clearSearch}>
                                  Xóa bộ lọc
                                </Button>
                              )}
                            </Empty>
                          ),
                        }}
                      />
                    </section>

                    <section className="ec-card" style={{ padding: 20 }}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: 14,
                          gap: 10,
                        }}
                      >
                        <h2 className="ec-section-title">Sản phẩm bán kèm</h2>
                        <Button type="default" onClick={() => openAddOnModal(null)}>
                          + Thêm bán kèm
                        </Button>
                      </div>
                      <Table<AdminAddOnItem>
                        rowKey="id"
                        columns={addOnColumns}
                        dataSource={filteredAddOns}
                        pagination={false}
                        size="small"
                        locale={{
                          emptyText: (
                            <Empty
                              image={Empty.PRESENTED_IMAGE_SIMPLE}
                              description="Không có sản phẩm bán kèm phù hợp từ khóa"
                            >
                              {Boolean(normalizedQuery) && (
                                <Button size="small" onClick={clearSearch}>
                                  Xóa bộ lọc
                                </Button>
                              )}
                            </Empty>
                          ),
                        }}
                      />
                    </section>
                  </div>
                ),
              },
              {
                key: 'dishes',
                label: `Món ăn & Công thức (${data.dishes.length})`,
                children: (
                  <section className="ec-card" style={{ padding: 20 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: 14,
                        gap: 10,
                      }}
                    >
                      <h2 className="ec-section-title">Món ăn &amp; Công thức</h2>
                      <Button type="primary" onClick={() => openDishModal(null)}>
                        + Thêm món ăn
                      </Button>
                    </div>
                    <Table<AdminDishItem>
                      rowKey="id"
                      columns={dishColumns}
                      dataSource={filteredDishes}
                      pagination={false}
                      size="middle"
                      locale={{
                        emptyText: (
                          <Empty
                            image={Empty.PRESENTED_IMAGE_SIMPLE}
                            description="Không tìm thấy món ăn phù hợp từ khóa"
                          >
                            {Boolean(normalizedQuery) && (
                              <Button size="small" onClick={clearSearch}>
                                Xóa bộ lọc
                              </Button>
                            )}
                          </Empty>
                        ),
                      }}
                    />
                  </section>
                ),
              },
              {
                key: 'menus',
                label: `Thực đơn tuần (${data.weekly_menus.length})`,
                children: (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <Button type="primary" onClick={() => openMenuDrawer(null)}>
                        + Thêm thực đơn tuần
                      </Button>
                    </div>

                    {filteredMenus.length === 0 ? (
                      <div className="ec-card" style={{ padding: 32, textAlign: 'center' }}>
                        <Empty description="Không có thực đơn tuần phù hợp từ khóa">
                          {Boolean(normalizedQuery) && (
                            <Button size="small" onClick={clearSearch}>
                              Xóa bộ lọc
                            </Button>
                          )}
                        </Empty>
                      </div>
                    ) : (
                      filteredMenus.map((menu) => {
                        const violatingDishes = Array.from(
                          new Set(
                            menu.menu_items
                              .map((mi) => dishById.get(mi.dish_id))
                              .filter((d): d is AdminDishItem =>
                                Boolean(
                                  d &&
                                    (d.recipe_items.length === 0 ||
                                      d.kcal <= 0 ||
                                      (d.protein_g <= 0 && d.carb_g <= 0 && d.fat_g <= 0)),
                                ),
                              )
                              .map((d) =>
                                d.recipe_items.length === 0
                                  ? `${d.name} (thiếu công thức)`
                                  : `${d.name} (thiếu kcal/macro)`,
                              ),
                          ),
                        )
                        const isPublished = Boolean(menu.published_at)
                        const isPublishingThis =
                          publishMenuMutation.isPending && publishMenuMutation.variables === menu.id

                        return (
                          <section
                            key={menu.id}
                            className="ec-card"
                            style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                gap: 10,
                              }}
                            >
                              <div>
                                <h3 className="ec-section-title">{menu.week_label}</h3>
                                <div className="ec-meta-text tabular-nums">
                                  Tuần bắt đầu {formatDateVn(menu.week_start_date)} ·{' '}
                                  {menu.menu_items.length} suất (T2–T6)
                                  {isPublished && menu.published_at
                                    ? ` · Công bố lúc ${formatDateTimeVn(menu.published_at)}`
                                    : ''}
                                </div>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <StatusChip
                                  label={isPublished ? 'Đã công bố' : 'Bản nháp'}
                                  tone={isPublished ? 'success' : 'warning'}
                                />
                                <Button onClick={() => openMenuDrawer(menu)}>Sửa thực đơn</Button>
                                {!isPublished && (
                                  <Button
                                    type="default"
                                    disabled={violatingDishes.length > 0}
                                    loading={isPublishingThis}
                                    onClick={() => void handlePublishWeeklyMenu(menu)}
                                  >
                                    Công bố thực đơn
                                  </Button>
                                )}
                              </div>
                            </div>

                            {violatingDishes.length > 0 && (
                              <div
                                style={{
                                  padding: '8px 12px',
                                  borderRadius: 8,
                                  backgroundColor: 'var(--ec-danger-soft)',
                                  color: 'var(--ec-danger)',
                                  fontSize: 12,
                                  fontWeight: 600,
                                }}
                              >
                                {isPublished
                                  ? `Cảnh báo dữ liệu: thực đơn đã công bố nhưng còn món thiếu công thức/dinh dưỡng — ${violatingDishes.join(', ')}.`
                                  : `Chặn công bố — có món chưa đủ điều kiện: ${violatingDishes.join(', ')}.`}
                              </div>
                            )}
                          </section>
                        )
                      })
                    )}
                  </div>
                ),
              },
            ]}
          />

          {/* Package Create / Edit Modal */}
          <Modal
            title={editingPkg ? 'Chỉnh sửa gói ăn' : 'Thêm gói ăn mới'}
            open={pkgModalOpen}
            onCancel={() => setPkgModalOpen(false)}
            footer={null}
            destroyOnHidden
          >
            <Form
              form={pkgForm}
              layout="vertical"
              onFinish={(vals) => void handleSavePkg(vals)}
              requiredMark={false}
              style={{ marginTop: 12 }}
            >
              <div className="ec-grid-2">
                <Form.Item name="code" label="Mã gói" rules={[{ required: true, message: 'Vui lòng nhập mã gói' }]}>
                  <Input placeholder="VD: FIT 3" />
                </Form.Item>
                <Form.Item name="status" label="Trạng thái" rules={[{ required: true, message: 'Vui lòng chọn trạng thái' }]}>
                  <Select
                    options={[
                      { value: 'ACTIVE', label: 'Đang bán' },
                      { value: 'INACTIVE', label: 'Tạm ngưng' },
                    ]}
                  />
                </Form.Item>
              </div>
              <Form.Item name="name" label="Tên gói" rules={[{ required: true, message: 'Vui lòng nhập tên gói' }]}>
                <Input placeholder="Gói FIT 3 · Trưa & Tối" />
              </Form.Item>
              <div className="ec-grid-2">
                <Form.Item name="price" label="Giá / 5 ngày (VND)" rules={[{ required: true, message: 'Vui lòng nhập giá gói' }]}>
                  <InputNumber min={0} step={25000} style={{ width: '100%' }} className="tabular-nums" />
                </Form.Item>
                <Form.Item name="portion_factor" label="Hệ số khẩu phần" rules={[{ required: true, message: 'Vui lòng nhập hệ số khẩu phần' }]}>
                  <InputNumber min={0.5} max={2.5} step={0.25} style={{ width: '100%' }} className="tabular-nums" />
                </Form.Item>
              </div>
              <div className="ec-grid-2">
                <Form.Item name="kcal_min" label="Kcal tối thiểu">
                  <InputNumber min={300} max={3500} style={{ width: '100%' }} className="tabular-nums" />
                </Form.Item>
                <Form.Item
                  name="kcal_max"
                  label="Kcal tối đa"
                  dependencies={['kcal_min']}
                  rules={[
                    ({ getFieldValue }) => ({
                      validator(_, value) {
                        const minVal = getFieldValue('kcal_min')
                        if (
                          value == null ||
                          minVal == null ||
                          Number(value) >= Number(minVal)
                        ) {
                          return Promise.resolve()
                        }
                        return Promise.reject(
                          new Error('Kcal tối đa phải lớn hơn hoặc bằng Kcal tối thiểu'),
                        )
                      },
                    }),
                  ]}
                >
                  <InputNumber min={300} max={4000} style={{ width: '100%' }} className="tabular-nums" />
                </Form.Item>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <Button onClick={() => setPkgModalOpen(false)}>Hủy</Button>
                <Button type="primary" htmlType="submit" loading={upsertPkgMutation.isPending}>
                  Lưu gói ăn
                </Button>
              </div>
            </Form>
          </Modal>

          {/* Add-on Create / Edit Modal */}
          <Modal
            title={editingAddOn ? 'Chỉnh sửa sản phẩm bán kèm' : 'Thêm sản phẩm bán kèm'}
            open={addOnModalOpen}
            onCancel={() => setAddOnModalOpen(false)}
            footer={null}
            destroyOnHidden
          >
            <Form
              form={addOnForm}
              layout="vertical"
              onFinish={(vals) => void handleSaveAddOn(vals)}
              requiredMark={false}
              style={{ marginTop: 12 }}
            >
              <Form.Item name="name" label="Tên sản phẩm" rules={[{ required: true, message: 'Vui lòng nhập tên sản phẩm' }]}>
                <Input placeholder="Nước ép cần tây táo xanh 300ml" />
              </Form.Item>
              <div className="ec-grid-2">
                <Form.Item name="price" label="Đơn giá (VND)" rules={[{ required: true, message: 'Vui lòng nhập đơn giá' }]}>
                  <InputNumber min={0} step={5000} style={{ width: '100%' }} className="tabular-nums" />
                </Form.Item>
                <Form.Item name="is_active" label="Đang bán" valuePropName="checked">
                  <Switch />
                </Form.Item>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <Button onClick={() => setAddOnModalOpen(false)}>Hủy</Button>
                <Button type="primary" htmlType="submit" loading={upsertAddOnMutation.isPending}>
                  Lưu sản phẩm
                </Button>
              </div>
            </Form>
          </Modal>

          {/* Dish Create / Edit Modal */}
          <Modal
            title={editingDish ? 'Chỉnh sửa món ăn' : 'Thêm món ăn mới'}
            open={dishModalOpen}
            onCancel={() => setDishModalOpen(false)}
            footer={null}
            destroyOnHidden
          >
            <Form
              form={dishForm}
              layout="vertical"
              onFinish={(vals) => void handleSaveDish(vals)}
              requiredMark={false}
              style={{ marginTop: 12 }}
            >
              <Form.Item name="name" label="Tên món ăn" rules={[{ required: true, message: 'Vui lòng nhập tên món ăn' }]}>
                <Input placeholder="Cá hồi áp chảo sốt chanh dây" />
              </Form.Item>
              <div className="ec-grid-2">
                <Form.Item name="kcal" label="Kcal" rules={[{ required: true, message: 'Vui lòng nhập chỉ số Kcal' }]}>
                  <InputNumber min={50} max={2000} style={{ width: '100%' }} className="tabular-nums" />
                </Form.Item>
                <Form.Item name="shelf_life_days" label="Hạn bảo quản (ngày)" rules={[{ required: true, message: 'Vui lòng nhập hạn bảo quản' }]}>
                  <InputNumber min={1} max={7} style={{ width: '100%' }} className="tabular-nums" />
                </Form.Item>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                <Form.Item name="protein_g" label="Đạm (g)" rules={[{ required: true, message: 'Nhập đạm (g)' }]}>
                  <InputNumber min={0} style={{ width: '100%' }} className="tabular-nums" />
                </Form.Item>
                <Form.Item name="carb_g" label="Tinh bột (g)" rules={[{ required: true, message: 'Nhập tinh bột (g)' }]}>
                  <InputNumber min={0} style={{ width: '100%' }} className="tabular-nums" />
                </Form.Item>
                <Form.Item name="fat_g" label="Chất béo (g)" rules={[{ required: true, message: 'Nhập chất béo (g)' }]}>
                  <InputNumber min={0} style={{ width: '100%' }} className="tabular-nums" />
                </Form.Item>
              </div>
              <Form.Item name="is_active" label="Đang phục vụ" valuePropName="checked">
                <Switch />
              </Form.Item>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <Button onClick={() => setDishModalOpen(false)}>Hủy</Button>
                <Button type="primary" htmlType="submit" loading={upsertDishMutation.isPending}>
                  Lưu món ăn
                </Button>
              </div>
            </Form>
          </Modal>

          {/* Recipe Drawer (Kept intact) */}
          <Drawer
            open={Boolean(recipeDish)}
            onClose={() => setRecipeDish(null)}
            title={`Công thức · ${recipeDish?.name ?? ''}`}
            width={460}
            footer={
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <Button onClick={() => setRecipeDish(null)}>Hủy</Button>
                <Button
                  type="primary"
                  loading={saveRecipeMutation.isPending}
                  onClick={() => void handleSaveRecipe()}
                >
                  Lưu công thức
                </Button>
              </div>
            }
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {recipeRows.map((row, idx) => (
                <div key={row.ingredient_id} className="ec-check-row">
                  <span>
                    <strong>{row.ingredient_name}</strong> ({row.qty_per_portion} {row.unit}/suất)
                  </span>
                  <Button
                    size="small"
                    type="text"
                    danger
                    onClick={() => setRecipeRows((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    Xóa
                  </Button>
                </div>
              ))}

              <div
                style={{
                  padding: 12,
                  borderRadius: 12,
                  border: '1px solid var(--ec-border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <strong style={{ fontSize: 13 }}>Thêm nguyên liệu</strong>
                <Input
                  placeholder="Tên nguyên liệu (VD: Ức vịt phi lê)"
                  value={newIngName}
                  onChange={(e) => setNewIngName(e.target.value)}
                />
                <div style={{ display: 'flex', gap: 8 }}>
                  <InputNumber
                    min={0.01}
                    step={0.05}
                    value={newIngQty}
                    onChange={(v) => setNewIngQty(Number(v ?? 0))}
                    style={{ flex: 1 }}
                  />
                  <Input
                    value={newIngUnit}
                    onChange={(e) => setNewIngUnit(e.target.value)}
                    style={{ width: 80 }}
                  />
                  <Button type="default" onClick={handleAddRecipeRow}>
                    Thêm
                  </Button>
                </div>
              </div>
            </div>
          </Drawer>

          {/* Weekly Menu Create / Edit Drawer */}
          <Drawer
            open={menuDrawerOpen}
            onClose={() => setMenuDrawerOpen(false)}
            title={editingMenu ? `Sửa ${editingMenu.week_label}` : 'Thêm thực đơn tuần mới'}
            width={640}
            footer={
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <Button onClick={() => setMenuDrawerOpen(false)}>Hủy</Button>
                <Button
                  type="primary"
                  loading={upsertMenuMutation.isPending}
                  onClick={() => void handleSaveWeeklyMenu()}
                >
                  Lưu thực đơn tuần
                </Button>
              </div>
            }
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="ec-grid-2">
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Tên tuần</div>
                  <Input
                    value={menuLabel}
                    onChange={(e) => setMenuLabel(e.target.value)}
                    placeholder="VD: Tuần 4 (21/12 – 25/12)"
                  />
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
                    Ngày Thứ Hai đầu tuần
                  </div>
                  <DatePicker
                    format="DD/MM/YYYY"
                    value={menuStartDate ? dayjs(menuStartDate) : null}
                    onChange={(d) => d && setMenuStartDate(d.format('YYYY-MM-DD'))}
                    disabledDate={(d) => d.day() !== 1}
                    style={{ width: '100%' }}
                    allowClear={false}
                  />
                </div>
              </div>

              {WEEKDAYS.map((dayName, dayIdx) => (
                <div
                  key={dayName}
                  style={{
                    padding: 14,
                    borderRadius: 12,
                    border: '1px solid var(--ec-border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <strong style={{ fontSize: 13.5, color: 'var(--ec-primary)' }}>{dayName}</strong>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {SLOTS.map((slot) => {
                      const mapKey = `${dayIdx}-${slot.key}`
                      return (
                        <div
                          key={slot.key}
                          style={{
                            display: 'grid',
                            gridTemplateColumns: '64px minmax(0, 1fr)',
                            alignItems: 'center',
                            gap: 10,
                          }}
                        >
                          <span className="ec-meta-text" style={{ fontWeight: 600 }}>
                            {slot.label}
                          </span>
                          <Select
                            value={menuSlotMap[mapKey]}
                            options={dishOptions}
                            onChange={(dishId: string) =>
                              setMenuSlotMap((prev) => ({ ...prev, [mapKey]: dishId }))
                            }
                            style={{ width: '100%' }}
                          />
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </Drawer>
        </>
      )}
    </QueryStateBoundary>
  )
}
