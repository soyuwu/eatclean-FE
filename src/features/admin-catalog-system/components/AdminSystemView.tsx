import { useEffect, useMemo, useState } from 'react'
import {
  App as AntdApp,
  Button,
  Empty,
  Form,
  Input,
  Modal,
  Select,
  Skeleton,
  Table,
  Tabs,
  Tooltip,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { useAdminContext } from '../../../shared/admin/AdminContext'
import { ApiError } from '../../../shared/api/client'
import { QueryStateBoundary, StatusChip } from '../../../shared/ui'
import type { RoleCode, UserStatus } from '../../auth-account'
import {
  useCatalogSystemData,
  useUpdateSystemSetting,
  useUpdateUserRoleOrStatus,
  useUpsertAdminUser,
} from '../hooks'
import type { AdminUserItem, SystemSettingItem } from '../types'

export interface AdminSystemViewProps {
  searchKeyword?: string
}

const ROLE_OPTIONS: { value: RoleCode; label: string }[] = [
  { value: 'CUSTOMER', label: 'Khách hàng' },
  { value: 'ADMIN', label: 'Quản trị viên' },
  { value: 'CSKH', label: 'CSKH' },
  { value: 'WAREHOUSE', label: 'Nhân viên Kho' },
  { value: 'KITCHEN', label: 'Nhân viên Bếp' },
  { value: 'PACKER', label: 'Nhân viên Đóng gói' },
]

const STATUS_OPTIONS: { value: UserStatus; label: string }[] = [
  { value: 'ACTIVE', label: 'Hoạt động' },
  { value: 'LOCKED', label: 'Đã khóa' },
  { value: 'DEACTIVATED', label: 'Ngừng kích hoạt' },
]

interface UserFormValues {
  full_name: string
  email: string
  phone?: string
  role_code: RoleCode
  status: UserStatus
  password?: string
}

export function AdminSystemView({ searchKeyword = '' }: AdminSystemViewProps) {
  const { message } = AntdApp.useApp()
  const { clearSearch, session } = useAdminContext()
  const query = useCatalogSystemData()
  const upsertUserMutation = useUpsertAdminUser()
  const updateStatusMutation = useUpdateUserRoleOrStatus()
  const updateSettingMutation = useUpdateSystemSetting()
  const [form] = Form.useForm<UserFormValues>()

  const data = query.data
  const [roleFilter, setRoleFilter] = useState<'ALL' | RoleCode>('ALL')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<AdminUserItem | null>(null)
  const [settingDrafts, setSettingDrafts] = useState<Record<string, string>>({})

  const filteredUsers = useMemo(() => {
    const q = searchKeyword.trim().toLowerCase()
    const list = data?.users ?? []
    return list.filter((u) => {
      const matchRole = roleFilter === 'ALL' || u.role_code === roleFilter
      const matchSearch =
        !q ||
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone?.includes(q) ?? false)
      return matchRole && matchSearch
    })
  }, [data?.users, roleFilter, searchKeyword])

  useEffect(() => {
    if (!modalOpen) return
    if (editingUser) {
      form.setFieldsValue({
        full_name: editingUser.full_name,
        email: editingUser.email,
        phone: editingUser.phone ?? '',
        role_code: editingUser.role_code,
        status: editingUser.status,
        password: '',
      })
    } else {
      form.resetFields()
      form.setFieldsValue({ role_code: 'CSKH', status: 'ACTIVE', password: '' })
    }
  }, [modalOpen, editingUser, form])

  const openCreateModal = () => {
    setEditingUser(null)
    setModalOpen(true)
  }

  const openEditModal = (user: AdminUserItem) => {
    setEditingUser(user)
    setModalOpen(true)
  }

  const handleSaveUser = async (values: UserFormValues) => {
    try {
      await upsertUserMutation.mutateAsync({
        id: editingUser?.id,
        full_name: values.full_name,
        email: values.email,
        phone: values.phone?.trim() || null,
        role_code: values.role_code,
        status: values.status,
        password: values.password ? values.password : undefined,
      })
      message.success(
        editingUser ? 'Đã cập nhật thông tin tài khoản.' : 'Đã thêm tài khoản mới.',
      )
      setModalOpen(false)
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        message.error('Email này đã tồn tại trên hệ thống. Vui lòng sử dụng địa chỉ email khác.')
        return
      }
      message.error(err instanceof Error ? err.message : 'Không thể lưu tài khoản')
    }
  }

  const handleToggleLock = async (user: AdminUserItem) => {
    const nextStatus: UserStatus = user.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE'
    try {
      await updateStatusMutation.mutateAsync({
        user_id: user.id,
        payload: { status: nextStatus },
      })
      message.success(
        nextStatus === 'LOCKED' ? `Đã khóa ${user.full_name}.` : `Đã mở khóa ${user.full_name}.`,
      )
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái tài khoản')
    }
  }

  const handleSaveSetting = async (item: SystemSettingItem) => {
    const val = (settingDrafts[item.id] ?? item.setting_value).trim()
    try {
      await updateSettingMutation.mutateAsync({ setting_id: item.id, setting_value: val })
      message.success(`Đã cập nhật tham số ${item.setting_key}.`)
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể lưu tham số hệ thống')
    }
  }

  const userColumns: ColumnsType<AdminUserItem> = [
    {
      title: 'Tài khoản',
      key: 'user',
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 700 }}>{r.full_name}</div>
          <div className="ec-meta-text">{r.email}</div>
        </div>
      ),
    },
    {
      title: 'Số điện thoại',
      dataIndex: 'phone',
      key: 'phone',
      align: 'center',
      width: 140,
      render: (v: string | null) => <span className="tabular-nums">{v ?? '—'}</span>,
    },
    {
      title: 'Vai trò',
      dataIndex: 'role_name',
      key: 'role_name',
      align: 'center',
      width: 170,
      render: (roleName: string, r) => (
        <StatusChip
          label={roleName}
          tone={r.role_code === 'ADMIN' ? 'brand' : r.role_code === 'CUSTOMER' ? 'neutral' : 'info'}
        />
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      align: 'center',
      width: 145,
      render: (s: AdminUserItem['status']) =>
        s === 'LOCKED' ? <StatusChip label="Đã khóa" tone="danger" /> : <StatusChip status={s} />,
    },
    {
      title: 'Thao tác',
      key: 'action',
      align: 'center',
      width: 180,
      render: (_, r) => {
        const isRowUpdating =
          updateStatusMutation.isPending && updateStatusMutation.variables?.user_id === r.id
        const isSelf = r.id === session?.user.id
        return (
          <div style={{ display: 'inline-flex', gap: 8, justifyContent: 'center' }}>
            <Button size="small" onClick={() => openEditModal(r)}>
              Sửa
            </Button>
            <Tooltip title={isSelf ? 'Không thể tự khóa tài khoản đang đăng nhập' : undefined}>
              <span>
                <Button
                  size="small"
                  danger={r.status === 'ACTIVE'}
                  type="default"
                  disabled={isSelf}
                  loading={isRowUpdating}
                  onClick={() => void handleToggleLock(r)}
                >
                  {r.status === 'ACTIVE' ? 'Khóa' : 'Mở khóa'}
                </Button>
              </span>
            </Tooltip>
          </div>
        )
      },
    },
  ]

  const settingColumns: ColumnsType<SystemSettingItem> = [
    {
      title: 'Khóa tham số',
      dataIndex: 'setting_key',
      key: 'setting_key',
      width: 220,
      render: (k: string) => <strong className="tabular-nums">{k}</strong>,
    },
    {
      title: 'Mô tả vận hành',
      dataIndex: 'description',
      key: 'description',
    },
    {
      title: 'Giá trị hiện tại',
      key: 'value',
      width: 180,
      render: (_, r) => (
        <Input
          size="small"
          className="tabular-nums"
          value={settingDrafts[r.id] ?? r.setting_value}
          onChange={(e) => setSettingDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))}
        />
      ),
    },
    {
      title: 'Thao tác',
      key: 'save',
      align: 'center',
      width: 100,
      render: (_, r) => {
        const isRowSaving =
          updateSettingMutation.isPending && updateSettingMutation.variables?.setting_id === r.id
        const draftVal = settingDrafts[r.id]?.trim()
        const isDirty =
          settingDrafts[r.id] !== undefined &&
          Boolean(draftVal) &&
          draftVal !== r.setting_value
        return (
          <Button
            size="small"
            type="default"
            disabled={!isDirty}
            loading={isRowSaving}
            onClick={() => void handleSaveSetting(r)}
          >
            Lưu
          </Button>
        )
      },
    },
  ]

  const hasActiveUserFilters = roleFilter !== 'ALL' || Boolean(searchKeyword.trim())

  return (
    <QueryStateBoundary
      isLoading={query.isLoading}
      isError={query.isError}
      error={query.error}
      onRetry={() => void query.refetch()}
      isEmpty={!data}
      emptyTitle="Chưa có dữ liệu hệ thống"
      loadingSkeleton={
        <div className="ec-card" style={{ padding: 20 }}>
          <Skeleton active paragraph={{ rows: 5 }} />
        </div>
      }
    >
      {data && (
        <>
          <Tabs
            items={[
              {
                key: 'users',
                label: `Tài khoản & Phân quyền (${data.users.length})`,
                children: (
                  <section
                    className="ec-card"
                    style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div className="ec-filter-row">
                        <button
                          type="button"
                          className={`ec-filter-chip${roleFilter === 'ALL' ? ' is-active' : ''}`}
                          onClick={() => setRoleFilter('ALL')}
                        >
                          Tất cả ({data.users.length})
                        </button>
                        {ROLE_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            className={`ec-filter-chip${roleFilter === opt.value ? ' is-active' : ''}`}
                            onClick={() => setRoleFilter(opt.value)}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      <Button type="primary" onClick={openCreateModal}>
                        + Thêm tài khoản
                      </Button>
                    </div>

                    <Table<AdminUserItem>
                      rowKey="id"
                      columns={userColumns}
                      dataSource={filteredUsers}
                      pagination={false}
                      size="middle"
                      locale={{
                        emptyText: (
                          <Empty
                            image={Empty.PRESENTED_IMAGE_SIMPLE}
                            description="Không có tài khoản khớp bộ lọc"
                          >
                            {hasActiveUserFilters && (
                              <Button
                                size="small"
                                onClick={() => {
                                  setRoleFilter('ALL')
                                  clearSearch()
                                }}
                              >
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
                key: 'settings',
                label: `Tham số hệ thống (${data.system_settings.length})`,
                children: (
                  <section className="ec-card" style={{ padding: 20 }}>
                    <h2 className="ec-section-title" style={{ marginBottom: 14 }}>
                      Cấu hình tham số vận hành
                    </h2>
                    <Table<SystemSettingItem>
                      rowKey="id"
                      columns={settingColumns}
                      dataSource={data.system_settings}
                      pagination={false}
                      size="middle"
                    />
                  </section>
                ),
              },
            ]}
          />

          <Modal
            title={editingUser ? 'Chỉnh sửa thông tin tài khoản' : 'Thêm tài khoản mới'}
            open={modalOpen}
            onCancel={() => setModalOpen(false)}
            footer={null}
            destroyOnHidden
          >
            <Form<UserFormValues>
              form={form}
              layout="vertical"
              onFinish={(vals) => void handleSaveUser(vals)}
              requiredMark={false}
              style={{ marginTop: 12 }}
            >
              <Form.Item
                name="full_name"
                label="Họ và tên"
                rules={[{ required: true, message: 'Vui lòng nhập họ và tên' }]}
              >
                <Input placeholder="Nguyễn Văn A" />
              </Form.Item>

              <Form.Item
                name="email"
                label="Email"
                rules={[
                  { required: true, message: 'Vui lòng nhập email' },
                  { type: 'email', message: 'Email không đúng định dạng' },
                ]}
              >
                <Input placeholder="nhanvien@eatclean.vn" />
              </Form.Item>

              <Form.Item name="phone" label="Số điện thoại">
                <Input className="tabular-nums" placeholder="0901234567" />
              </Form.Item>

              <Form.Item
                name="password"
                label={editingUser ? 'Mật khẩu mới (để trống nếu không đổi)' : 'Mật khẩu đăng nhập'}
                rules={
                  editingUser
                    ? [
                        {
                          validator: (_, value?: string) => {
                            if (!value) return Promise.resolve()
                            if (value.length < 8 || value.length > 256) {
                              return Promise.reject(
                                new Error('Mật khẩu phải có từ 8 đến 256 ký tự'),
                              )
                            }
                            return Promise.resolve()
                          },
                        },
                      ]
                    : [
                        { required: true, message: 'Vui lòng nhập mật khẩu cho tài khoản mới' },
                        { min: 8, message: 'Mật khẩu phải có ít nhất 8 ký tự' },
                        { max: 256, message: 'Mật khẩu tối đa 256 ký tự' },
                      ]
                }
              >
                <Input.Password
                  autoComplete="new-password"
                  placeholder={
                    editingUser
                      ? 'Nhập mật khẩu mới (8–256 ký tự) nếu muốn đổi'
                      : 'Nhập mật khẩu tối thiểu 8 ký tự'
                  }
                />
              </Form.Item>

              <div className="ec-grid-2">
                <Form.Item
                  name="role_code"
                  label="Vai trò"
                  rules={[{ required: true, message: 'Vui lòng chọn vai trò' }]}
                >
                  <Select options={ROLE_OPTIONS} />
                </Form.Item>

                <Form.Item
                  name="status"
                  label="Trạng thái"
                  rules={[{ required: true, message: 'Vui lòng chọn trạng thái' }]}
                >
                  <Select options={STATUS_OPTIONS} />
                </Form.Item>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                <Button onClick={() => setModalOpen(false)}>Hủy</Button>
                <Button type="primary" htmlType="submit" loading={upsertUserMutation.isPending}>
                  {editingUser ? 'Lưu thay đổi' : 'Tạo tài khoản'}
                </Button>
              </div>
            </Form>
          </Modal>
        </>
      )}
    </QueryStateBoundary>
  )
}
