import { useEffect, useMemo, useState } from 'react'
import {
  App as AntdApp,
  Button,
  Checkbox,
  Form,
  Input,
  Modal,
  Select,
  Skeleton,
} from 'antd'
import { Link, useNavigate } from 'react-router'
import { QueryStateBoundary, StatusChip } from '../../../shared/ui'
import { formatKcal } from '../../../shared/utils/format'
import {
  calculateAgeFromBirthDate,
  calculateBmi,
  calculateBmrMifflinStJeor,
  calculateDailyTdee,
  calculateTargetKcal,
} from '../../tdee-survey/calculator'
import {
  useAccountOverview,
  useCreateAddress,
  useDeleteAddress,
  useDeliveryZones,
  useLogout,
  useSetDefaultAddress,
  useUpdateAddress,
  useUpdateUserProfile,
} from '../hooks'
import type {
  AddressUpsertRequest,
  CustomerAddress,
  CustomerProfile,
  DeliveryZone,
  NutritionGoal,
  UpdateUserProfileRequest,
} from '../types'
import './auth-account.css'

const GOAL_LABEL: Record<NutritionGoal, string> = {
  LOSE_WEIGHT: 'Giảm mỡ an toàn',
  MAINTAIN: 'Giữ dáng & Ăn sạch',
  GAIN_MUSCLE: 'Tăng cơ săn chắc',
}

function computeBodyMetrics(profile: CustomerProfile | null): {
  bmi: number | null
  tdee: number | null
  targetKcal: number | null
} {
  if (!profile?.height_cm || !profile.weight_kg) {
    return { bmi: null, tdee: null, targetKcal: null }
  }
  const bmi = calculateBmi(profile.height_cm, profile.weight_kg)

  if (!profile.gender || !profile.birth_date || !profile.activity_level) {
    return { bmi, tdee: null, targetKcal: null }
  }
  const age = calculateAgeFromBirthDate(profile.birth_date)
  const bmr = calculateBmrMifflinStJeor(
    profile.gender,
    profile.height_cm,
    profile.weight_kg,
    age,
  )
  const tdee = calculateDailyTdee(bmr, profile.activity_level)
  const targetKcal = calculateTargetKcal(tdee, profile.goal ?? 'MAINTAIN')

  return { bmi, tdee, targetKcal }
}

export function AccountDashboardView() {
  const [addressModalOpen, setAddressModalOpen] = useState(false)
  const [manageAddressesOpen, setManageAddressesOpen] = useState(false)
  const [editingAddress, setEditingAddress] = useState<CustomerAddress | null>(null)
  const [pendingAddressId, setPendingAddressId] = useState<string | null>(null)

  const [userForm] = Form.useForm<UpdateUserProfileRequest>()
  const [addressForm] = Form.useForm<AddressUpsertRequest>()

  const navigate = useNavigate()
  const { message, modal } = AntdApp.useApp()

  const overviewQuery = useAccountOverview()
  const zonesQuery = useDeliveryZones()

  const logoutMutation = useLogout()
  const updateUserMutation = useUpdateUserProfile()
  const createAddressMutation = useCreateAddress()
  const updateAddressMutation = useUpdateAddress()
  const setDefaultAddressMutation = useSetDefaultAddress()
  const deleteAddressMutation = useDeleteAddress()

  const overview = overviewQuery.data
  const zones = zonesQuery.data ?? []

  const zoneById = useMemo(() => {
    const map = new Map<string, DeliveryZone>()
    for (const z of zones) {
      map.set(z.id, z)
    }
    return map
  }, [zones])

  const selectedZoneId = Form.useWatch('delivery_zone_id', addressForm)
  const selectedZone = selectedZoneId ? zoneById.get(selectedZoneId) : undefined
  const isSelectedZoneInactive = Boolean(selectedZone && !selectedZone.is_active)

  useEffect(() => {
    if (overview?.user) {
      userForm.setFieldsValue({
        full_name: overview.user.full_name,
        phone: overview.user.phone,
      })
    }
  }, [overview?.user, userForm])

  const handleLogout = async () => {
    await logoutMutation.mutateAsync()
    message.success('Đã đăng xuất khỏi tài khoản')
    navigate('/login')
  }

  const handleSaveUser = async (values: UpdateUserProfileRequest) => {
    try {
      await updateUserMutation.mutateAsync(values)
      message.success('Đã cập nhật thông tin cá nhân')
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể lưu thông tin')
    }
  }

  const openCreateAddress = () => {
    setEditingAddress(null)
    addressForm.resetFields()
    addressForm.setFieldsValue({
      recipient_name: overview?.user.full_name ?? '',
      phone: overview?.user.phone ?? '',
      is_default: (overview?.addresses.length ?? 0) === 0,
    })
    setAddressModalOpen(true)
  }

  const openEditAddress = (address: CustomerAddress) => {
    setEditingAddress(address)
    addressForm.setFieldsValue({
      delivery_zone_id: address.delivery_zone_id,
      recipient_name: address.recipient_name,
      phone: address.phone,
      address_line: address.address_line,
      is_default: address.is_default,
    })
    setAddressModalOpen(true)
  }

  const handleSubmitAddress = async (values: AddressUpsertRequest) => {
    try {
      if (editingAddress) {
        await updateAddressMutation.mutateAsync({ id: editingAddress.id, payload: values })
        message.success('Đã cập nhật địa chỉ giao hàng')
      } else {
        await createAddressMutation.mutateAsync(values)
        message.success('Đã lưu địa chỉ giao hàng')
      }
      setAddressModalOpen(false)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể lưu địa chỉ')
    }
  }

  const handleSetDefaultAddress = async (addressId: string) => {
    setPendingAddressId(addressId)
    try {
      await setDefaultAddressMutation.mutateAsync(addressId)
      message.success('Đã đặt làm địa chỉ mặc định')
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể đặt địa chỉ mặc định')
    } finally {
      setPendingAddressId(null)
    }
  }

  const handleDeleteAddress = (address: CustomerAddress) => {
    modal.confirm({
      title: 'Xóa địa chỉ nhận hàng?',
      content: `Địa chỉ "${address.address_line}" sẽ bị xóa khỏi danh sách đã lưu.`,
      okText: 'Xóa',
      cancelText: 'Hủy',
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await deleteAddressMutation.mutateAsync(address.id)
          message.success('Đã xóa địa chỉ')
        } catch (err) {
          message.error(err instanceof Error ? err.message : 'Không thể xóa địa chỉ')
        }
      },
    })
  }

  const metrics = computeBodyMetrics(overview?.customer_profile ?? null)
  const defaultAddress =
    overview?.addresses.find((a) => a.is_default) ?? overview?.addresses[0] ?? null
  const defaultZone = defaultAddress ? zoneById.get(defaultAddress.delivery_zone_id) : undefined

  return (
    <QueryStateBoundary
      isLoading={overviewQuery.isLoading}
      isError={overviewQuery.isError}
      error={overviewQuery.error}
      onRetry={() => void overviewQuery.refetch()}
      loadingSkeleton={
        <div style={{ maxWidth: 820, margin: '0 auto' }}>
          <div className="ec-account-main-card">
            <Skeleton active paragraph={{ rows: 5 }} />
          </div>
        </div>
      }
      isEmpty={!overview}
      emptyTitle="Bạn chưa đăng nhập"
      emptyDescription="Đăng nhập để quản lý tài khoản và theo dõi các gói ăn 5 ngày của bạn."
      emptyAction={
        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Link to="/login">
            <Button type="primary" size="large">
              Đăng nhập
            </Button>
          </Link>
          <Link to="/register">
            <Button type="default" size="large">
              Đăng ký
            </Button>
          </Link>
        </div>
      }
    >
      {overview && (
        <div style={{ maxWidth: 820, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Compact Account Header */}
          <div
            className="ec-account-main-card"
            style={{
              padding: '20px 24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <span
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: '50%',
                  backgroundColor: 'var(--ec-primary-soft)',
                  color: 'var(--ec-primary)',
                  fontWeight: 700,
                  fontSize: 16,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {overview.user.full_name.trim().slice(0, 2).toUpperCase()}
              </span>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <h1 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
                    {overview.user.full_name}
                  </h1>
                  <StatusChip label={overview.role.name} tone="brand" />
                </div>
                <div className="ec-meta-text">{overview.user.email}</div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              {overview.role.code !== 'CUSTOMER' && (
                <Link to="/admin">
                  <Button type="default">Mở Cổng quản trị</Button>
                </Link>
              )}
              <Button
                danger
                type="default"
                loading={logoutMutation.isPending}
                onClick={() => void handleLogout()}
              >
                Đăng xuất
              </Button>
            </div>
          </div>

          {/* Core Profile Form */}
          <section className="ec-account-main-card">
            <h2 style={{ margin: '0 0 4px', fontSize: 18, fontWeight: 700 }}>
              Thông tin tài khoản
            </h2>
            <p className="ec-meta-text" style={{ margin: '0 0 20px' }}>
              Dùng để nhận thông báo xác nhận đơn và liên hệ giao bữa sáng.
            </p>

            <Form<UpdateUserProfileRequest>
              form={userForm}
              layout="vertical"
              onFinish={(values) => void handleSaveUser(values)}
              requiredMark={false}
            >
              <div className="ec-grid-2">
                <Form.Item label="Email đăng nhập">
                  <Input size="large" value={overview.user.email} disabled />
                </Form.Item>

                <Form.Item
                  name="phone"
                  label="Số điện thoại"
                  rules={[
                    {
                      pattern: /^$|^0\d{9,10}$/,
                      message: 'Số điện thoại gồm 10–11 chữ số, bắt đầu bằng 0',
                    },
                  ]}
                >
                  <Input size="large" className="tabular-nums" placeholder="0901234567" />
                </Form.Item>
              </div>

              <Form.Item
                name="full_name"
                label="Họ và tên"
                rules={[
                  { required: true, message: 'Vui lòng nhập họ và tên' },
                  { min: 2, message: 'Họ và tên tối thiểu 2 ký tự' },
                ]}
              >
                <Input size="large" placeholder="Nguyễn Minh Anh" />
              </Form.Item>

              <Button
                type="primary"
                htmlType="submit"
                size="large"
                loading={updateUserMutation.isPending}
              >
                Lưu thay đổi
              </Button>
            </Form>
          </section>

          {/* Lightweight Shortcuts (Only for Customer — no duplicate forms!) */}
          {overview.role.code === 'CUSTOMER' && (
            <div className="ec-grid-2">
              <section
                className="ec-account-main-card"
                style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Chỉ số TDEE của bạn</h3>
                  {overview.customer_profile?.goal && (
                    <StatusChip label={GOAL_LABEL[overview.customer_profile.goal]} tone="brand" />
                  )}
                </div>

                {metrics.targetKcal ? (
                  <div style={{ display: 'flex', gap: 20 }}>
                    <div>
                      <div className="ec-meta-text">BMI</div>
                      <div className="tabular-nums" style={{ fontSize: 18, fontWeight: 700 }}>
                        {metrics.bmi}
                      </div>
                    </div>
                    <div>
                      <div className="ec-meta-text">Mục tiêu calo/ngày</div>
                      <div
                        className="tabular-nums"
                        style={{ fontSize: 18, fontWeight: 700, color: 'var(--ec-primary)' }}
                      >
                        {formatKcal(metrics.targetKcal)}
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="ec-meta-text" style={{ margin: 0 }}>
                    Chưa có kết quả khảo sát. Tính TDEE để nhận gợi ý gói ăn chuẩn calo và tự lọc dị
                    ứng.
                  </p>
                )}

                <div style={{ marginTop: 'auto', paddingTop: 4 }}>
                  <Link to="/tdee">
                    <Button type="default">
                      {metrics.targetKcal ? 'Cập nhật qua Khảo sát TDEE' : 'Làm khảo sát TDEE'}
                    </Button>
                  </Link>
                </div>
              </section>

              <section
                className="ec-account-main-card"
                style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Địa chỉ giao mặc định</h3>
                  {defaultZone && (
                    <StatusChip
                      label={defaultZone.is_active ? defaultZone.district : 'Ngoài vùng giao'}
                      tone={defaultZone.is_active ? 'neutral' : 'danger'}
                    />
                  )}
                </div>

                {defaultAddress ? (
                  <div style={{ fontSize: 13.5, lineHeight: '20px', color: 'var(--ec-text-variant)' }}>
                    <div style={{ fontWeight: 600, color: 'var(--ec-text-primary)' }}>
                      {defaultAddress.recipient_name} ·{' '}
                      <span className="tabular-nums">{defaultAddress.phone}</span>
                    </div>
                    <div>{defaultAddress.address_line}</div>
                  </div>
                ) : (
                  <p className="ec-meta-text" style={{ margin: 0 }}>
                    Địa chỉ nhận hàng tại TP.HCM sẽ tự lưu khi bạn đặt đơn, hoặc bạn có thể lưu sẵn
                    tại đây.
                  </p>
                )}

                <div style={{ marginTop: 'auto', paddingTop: 4, display: 'flex', gap: 8 }}>
                  {overview.addresses.length > 0 ? (
                    <Button type="default" onClick={() => setManageAddressesOpen(true)}>
                      Quản lý địa chỉ ({overview.addresses.length})
                    </Button>
                  ) : (
                    <Button type="default" onClick={openCreateAddress}>
                      Lưu địa chỉ nhận hàng
                    </Button>
                  )}
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      {/* Compact Address List Modal */}
      <Modal
        title="Địa chỉ giao hàng đã lưu"
        open={manageAddressesOpen}
        onCancel={() => setManageAddressesOpen(false)}
        footer={
          <Button type="primary" onClick={openCreateAddress}>
            Thêm địa chỉ mới
          </Button>
        }
        width={560}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
          {(overview?.addresses ?? []).map((addr) => {
            const zone = zoneById.get(addr.delivery_zone_id)
            return (
              <div
                key={addr.id}
                className={`ec-address-card${addr.is_default ? ' is-default' : ''}`}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    flexWrap: 'wrap',
                  }}
                >
                  <span style={{ fontWeight: 700, fontSize: 14 }}>
                    {addr.recipient_name} · <span className="tabular-nums">{addr.phone}</span>
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {addr.is_default && <StatusChip label="Mặc định" tone="brand" />}
                    {zone && <StatusChip label={zone.district} tone="neutral" />}
                  </div>
                </div>
                <div style={{ fontSize: 13.5, color: 'var(--ec-text-variant)' }}>
                  {addr.address_line}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {!addr.is_default && (
                    <Button
                      size="small"
                      loading={pendingAddressId === addr.id}
                      onClick={() => void handleSetDefaultAddress(addr.id)}
                    >
                      Đặt mặc định
                    </Button>
                  )}
                  <Button size="small" type="text" onClick={() => openEditAddress(addr)}>
                    Sửa
                  </Button>
                  <Button
                    size="small"
                    type="text"
                    danger
                    onClick={() => handleDeleteAddress(addr)}
                  >
                    Xóa
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      </Modal>

      {/* Add / Edit Address Modal */}
      <Modal
        title={editingAddress ? 'Chỉnh sửa địa chỉ' : 'Thêm địa chỉ giao hàng TP.HCM'}
        open={addressModalOpen}
        onCancel={() => setAddressModalOpen(false)}
        footer={null}
        destroyOnHidden
      >
        <Form<AddressUpsertRequest>
          form={addressForm}
          layout="vertical"
          onFinish={(values) => void handleSubmitAddress(values)}
          requiredMark={false}
          style={{ marginTop: 12 }}
        >
          <Form.Item
            name="recipient_name"
            label="Tên người nhận"
            rules={[{ required: true, message: 'Vui lòng nhập tên người nhận' }]}
          >
            <Input size="large" placeholder="Nguyễn Minh Anh" />
          </Form.Item>

          <Form.Item
            name="phone"
            label="Số điện thoại người nhận"
            rules={[
              { required: true, message: 'Vui lòng nhập số điện thoại' },
              {
                pattern: /^0\d{9,10}$/,
                message: 'Số điện thoại gồm 10–11 chữ số, bắt đầu bằng 0',
              },
            ]}
          >
            <Input size="large" className="tabular-nums" placeholder="0901234567" />
          </Form.Item>

          <Form.Item
            name="delivery_zone_id"
            label="Khu vực giao hàng (TP.HCM)"
            rules={[{ required: true, message: 'Vui lòng chọn khu vực giao hàng' }]}
            help={
              isSelectedZoneInactive ? (
                <span style={{ color: 'var(--ec-danger)' }}>
                  Khu vực này hiện nằm ngoài phạm vi phục vụ TP.HCM.
                </span>
              ) : undefined
            }
          >
            <Select
              size="large"
              placeholder="Chọn quận / khu vực tại TP.HCM"
              options={zones.map((z) => ({
                value: z.id,
                label: z.ward ? `${z.district} — ${z.ward}` : z.name,
              }))}
            />
          </Form.Item>

          <Form.Item
            name="address_line"
            label="Địa chỉ chi tiết (Số nhà, tên đường)"
            rules={[{ required: true, message: 'Vui lòng nhập địa chỉ chi tiết' }]}
          >
            <Input size="large" placeholder="12 Nguyễn Văn Bảo, Phường 4, Quận Gò Vấp" />
          </Form.Item>

          <Form.Item name="is_default" valuePropName="checked">
            <Checkbox>Đặt làm địa chỉ mặc định</Checkbox>
          </Form.Item>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <Button onClick={() => setAddressModalOpen(false)}>Hủy</Button>
            <Button
              type="primary"
              htmlType="submit"
              disabled={isSelectedZoneInactive}
              loading={createAddressMutation.isPending || updateAddressMutation.isPending}
            >
              Lưu địa chỉ
            </Button>
          </div>
        </Form>
      </Modal>
    </QueryStateBoundary>
  )
}
