import { useState } from 'react'
import type { ReactNode } from 'react'
import { App as AntdApp, Button, Drawer, Input, Select } from 'antd'
import { Link, useLocation, useNavigate } from 'react-router'
import { useLogout } from '../../features/auth-account'
import {
  canRoleAccessRoute,
  getDefaultAdminRoute,
  useAdminContext,
} from '../admin/AdminContext'
import {
  BellIcon,
  BookOpenIcon,
  CalendarIcon,
  ClipboardListIcon,
  DashboardIcon,
  HeadsetIcon,
  LeafLogoIcon,
  MenuIcon,
  ReceiptIcon,
  RefundIcon,
  SearchIcon,
  SettingsIcon,
  TruckIcon,
  UtensilsIcon,
  WarehouseIcon,
} from '../ui/Icons'

export interface AdminLayoutProps {
  breadcrumb?: string
  deliveryDate?: string
  onDeliveryDateChange?: (date: string) => void
  onSearch?: (keyword: string) => void
  children: ReactNode
}

export const DELIVERY_DATE_OPTIONS = [
  { value: '2026-11-30', label: 'Ngày giao X: Thứ Hai 30/11/2026' },
  { value: '2026-12-01', label: 'Ngày giao X: Thứ Ba 01/12/2026' },
  { value: '2026-12-02', label: 'Ngày giao X: Thứ Tư 02/12/2026' },
  { value: '2026-12-03', label: 'Ngày giao X: Thứ Năm 03/12/2026' },
  { value: '2026-12-04', label: 'Ngày giao X: Thứ Sáu 04/12/2026' },
]

const SIDEBAR_GROUPS = [
  {
    label: 'Vận hành',
    items: [
      { to: '/admin', label: 'Dashboard', Icon: DashboardIcon, exact: true },
      { to: '/admin/planning', label: 'Kế hoạch ngày giao', Icon: ClipboardListIcon },
      { to: '/admin/procurement', label: 'Mua hàng & Kho', Icon: WarehouseIcon },
      { to: '/admin/production', label: 'Sản xuất & Đóng gói', Icon: UtensilsIcon },
      { to: '/admin/delivery', label: 'Giao hàng', Icon: TruckIcon },
    ],
  },
  {
    label: 'CSKH',
    items: [
      { to: '/admin/orders', label: 'Đơn hàng', Icon: ReceiptIcon },
      { to: '/admin/support', label: 'Hàng đợi hỗ trợ & Khiếu nại', Icon: HeadsetIcon },
      { to: '/admin/refunds', label: 'Duyệt hoàn tiền', Icon: RefundIcon },
    ],
  },
  {
    label: 'Cấu hình',
    items: [
      { to: '/admin/catalog', label: 'Gói, Thực đơn & Công thức', Icon: BookOpenIcon },
      { to: '/admin/system', label: 'Hệ thống & Phân quyền', Icon: SettingsIcon },
    ],
  },
]

function isNavActive(pathname: string, to: string, exact?: boolean): boolean {
  if (exact) {
    return pathname === to
  }
  return pathname === to || pathname.startsWith(`${to}/`)
}

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'EC'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { message } = AntdApp.useApp()
  const { session, roleCode } = useAdminContext()
  const logoutMutation = useLogout()

  const visibleGroups = SIDEBAR_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => canRoleAccessRoute(item.to, roleCode)),
  })).filter((group) => group.items.length > 0)

  const homeTarget = roleCode ? getDefaultAdminRoute(roleCode) : '/admin'
  const displayName = session?.user.full_name ?? 'Nhân sự vận hành'
  const displayRole = session?.role.name ?? 'Quản trị'

  const handleLogout = async () => {
    try {
      await logoutMutation.mutateAsync()
      message.success('Đã đăng xuất khỏi Cổng quản trị.')
      navigate('/login', { replace: true })
    } catch {
      message.error('Không thể đăng xuất, vui lòng thử lại.')
    }
  }

  return (
    <div className="ec-admin-sidebar-inner">
      <Link to={homeTarget} className="ec-admin-brand" onClick={onNavigate}>
        <span className="ec-brand-badge" style={{ width: 36, height: 36 }}>
          <LeafLogoIcon size={19} />
        </span>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span
            style={{
              fontWeight: 700,
              fontSize: 16,
              lineHeight: '22px',
              color: 'var(--ec-primary)',
            }}
          >
            EATCLEAN
          </span>
          <span className="ec-meta-text">Cổng quản trị</span>
        </div>
      </Link>

      <nav aria-label="Điều hướng quản trị">
        {visibleGroups.map((group) => (
          <div key={group.label}>
            <div className="ec-admin-nav-group-label">{group.label}</div>
            {group.items.map(({ to, label, Icon, exact }) => {
              const active = isNavActive(pathname, to, exact)
              return (
                <Link
                  key={to}
                  to={to}
                  onClick={onNavigate}
                  className={`ec-admin-nav-link${active ? ' is-active' : ''}`}
                >
                  <Icon size={18} />
                  <span>{label}</span>
                </Link>
              )
            })}
          </div>
        ))}
      </nav>

      <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="ec-admin-user-card" style={{ marginTop: 0 }}>
          <span className="ec-admin-avatar">{getInitials(displayName)}</span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: 'var(--ec-text-primary)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {displayName}
            </div>
            <div className="ec-meta-text">{displayRole}</div>
          </div>
        </div>
        <Button
          size="small"
          block
          loading={logoutMutation.isPending}
          onClick={() => void handleLogout()}
        >
          Đăng xuất
        </Button>
      </div>
    </div>
  )
}

export function AdminLayout({
  breadcrumb = 'Quản trị / Tổng quan',
  deliveryDate: propDate,
  onDeliveryDateChange,
  onSearch,
  children,
}: AdminLayoutProps) {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const { deliveryDate, setDeliveryDate, searchKeyword, setSearchKeyword } = useAdminContext()

  const activeDate = propDate ?? deliveryDate
  const handleDateChange = (value: string) => {
    setDeliveryDate(value)
    onDeliveryDateChange?.(value)
  }

  const handleSearchChange = (value: string) => {
    setSearchKeyword(value)
    onSearch?.(value)
  }

  return (
    <div className="ec-admin-shell">
      <aside className="ec-admin-sidebar">
        <SidebarContent />
      </aside>

      <Drawer
        placement="left"
        width={260}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        styles={{ body: { padding: 0 } }}
        closable={false}
      >
        <SidebarContent onNavigate={() => setDrawerOpen(false)} />
      </Drawer>

      <div className="ec-admin-body">
        <header className="ec-admin-topbar">
          <div className="ec-admin-topbar-left">
            <button
              type="button"
              className="ec-admin-menu-trigger"
              onClick={() => setDrawerOpen(true)}
              aria-label="Mở menu quản trị"
            >
              <MenuIcon size={18} />
            </button>
            <span className="ec-meta-text" style={{ fontSize: 13 }}>
              {breadcrumb}
            </span>
          </div>

          <div className="ec-admin-topbar-right">
            <Select
              value={activeDate}
              onChange={handleDateChange}
              options={DELIVERY_DATE_OPTIONS}
              suffixIcon={<CalendarIcon size={15} />}
              className="tabular-nums"
              style={{ minWidth: 250 }}
              aria-label="Chọn ngày giao X"
            />

            <Input
              value={searchKeyword}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Tìm mã đơn, SĐT, mã vận đơn…"
              prefix={<SearchIcon size={15} style={{ color: 'var(--ec-text-secondary)' }} />}
              style={{
                width: 240,
                backgroundColor: 'var(--ec-surface-low)',
                borderColor: 'transparent',
              }}
              allowClear
            />

            <Button
              type="text"
              aria-label="Thông báo vận hành"
              icon={<BellIcon size={19} />}
              style={{ color: 'var(--ec-text-variant)' }}
            />

            <Link to="/" className="ec-meta-text" style={{ fontWeight: 600 }}>
              Trang khách
            </Link>
          </div>
        </header>

        <main className="ec-admin-main">{children}</main>
      </div>
    </div>
  )
}
