import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { App as AntdApp, Spin } from 'antd'
import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuthSession } from '../../features/auth-account'
import type { AuthSession, RoleCode } from '../../features/auth-account'
import { getDefaultAdminDeliveryDate } from './mockDates'

export const STAFF_ROLES: readonly RoleCode[] = [
  'ADMIN',
  'CSKH',
  'WAREHOUSE',
  'KITCHEN',
  'PACKER',
]

export const ROUTE_ALLOWED_ROLES: Record<string, readonly RoleCode[]> = {
  '/admin': ['ADMIN'],
  '/admin/planning': ['ADMIN', 'WAREHOUSE', 'KITCHEN'],
  '/admin/procurement': ['ADMIN', 'WAREHOUSE'],
  '/admin/production': ['ADMIN', 'KITCHEN', 'PACKER'],
  '/admin/delivery': ['ADMIN', 'WAREHOUSE', 'CSKH'],
  '/admin/orders': ['ADMIN', 'CSKH'],
  '/admin/support': ['ADMIN', 'CSKH'],
  '/admin/refunds': ['ADMIN', 'CSKH'],
  '/admin/catalog': ['ADMIN'],
  '/admin/system': ['ADMIN'],
}

export function isStaffRole(role: RoleCode | null | undefined): role is RoleCode {
  return Boolean(role && STAFF_ROLES.includes(role))
}

export function getDefaultAdminRoute(role: RoleCode): string {
  switch (role) {
    case 'ADMIN':
      return '/admin'
    case 'CSKH':
      return '/admin/orders'
    case 'WAREHOUSE':
      return '/admin/procurement'
    case 'KITCHEN':
    case 'PACKER':
      return '/admin/production'
    default:
      return '/'
  }
}

export function canRoleAccessRoute(pathname: string, role: RoleCode | null | undefined): boolean {
  if (!role || !isStaffRole(role)) return false
  const exact = ROUTE_ALLOWED_ROLES[pathname]
  if (exact) return exact.includes(role)
  const matchedKey = Object.keys(ROUTE_ALLOWED_ROLES)
    .filter((k) => k !== '/admin')
    .find((k) => pathname.startsWith(`${k}/`))
  if (matchedKey) return ROUTE_ALLOWED_ROLES[matchedKey].includes(role)
  return role === 'ADMIN'
}

export interface AdminContextValue {
  session: AuthSession | null
  roleCode: RoleCode | null
  deliveryDate: string
  setDeliveryDate: (date: string) => void
  searchKeyword: string
  setSearchKeyword: (keyword: string) => void
  clearSearch: () => void
  hasRole: (...roles: RoleCode[]) => boolean
}

const AdminContext = createContext<AdminContextValue | null>(null)

export function AdminProvider({
  session,
  children,
}: {
  session: AuthSession | null
  children: ReactNode
}) {
  const location = useLocation()
  const [deliveryDate, setDeliveryDate] = useState<string>(() => getDefaultAdminDeliveryDate())
  const [searchKeyword, setSearchKeyword] = useState<string>('')
  const roleCode = session?.role.code ?? null

  useEffect(() => {
    setSearchKeyword('')
  }, [location.pathname])

  const value = useMemo<AdminContextValue>(
    () => ({
      session,
      roleCode,
      deliveryDate,
      setDeliveryDate,
      searchKeyword,
      setSearchKeyword,
      clearSearch: () => setSearchKeyword(''),
      hasRole: (...roles: RoleCode[]) => Boolean(roleCode && roles.includes(roleCode)),
    }),
    [session, roleCode, deliveryDate, searchKeyword],
  )

  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>
}

export function useAdminContext(): AdminContextValue {
  const ctx = useContext(AdminContext)
  if (!ctx) {
    throw new Error('useAdminContext phải được sử dụng bên trong AdminRouteGuard / AdminProvider.')
  }
  return ctx
}

export function maskBankAccountNo(accountNo: string | null | undefined, canViewFull: boolean): string {
  if (!accountNo) return 'Chưa cung cấp'
  if (canViewFull) return accountNo
  const cleaned = accountNo.trim()
  if (cleaned.length <= 4) return '****'
  return `${'*'.repeat(Math.max(4, cleaned.length - 4))}${cleaned.slice(-4)}`
}

function AccessDeniedRedirect({ to, notice }: { to: string; notice: string }) {
  const { message } = AntdApp.useApp()
  const notifiedRef = useRef(false)

  useEffect(() => {
    if (!notifiedRef.current) {
      notifiedRef.current = true
      message.warning({ key: 'admin-access-denied', content: notice })
    }
  }, [message, notice])

  return <Navigate to={to} replace />
}

export function AdminRouteGuard() {
  const location = useLocation()
  const sessionQuery = useAuthSession()

  if (sessionQuery.isLoading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'var(--ec-surface)',
        }}
      >
        <Spin size="large" />
      </div>
    )
  }

  const session = sessionQuery.data ?? null
  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  const roleCode = session.role.code
  if (!isStaffRole(roleCode)) {
    return (
      <AccessDeniedRedirect
        to="/"
        notice="Bạn không có quyền truy cập khu vực quản trị."
      />
    )
  }

  if (!canRoleAccessRoute(location.pathname, roleCode)) {
    return (
      <AccessDeniedRedirect
        to={getDefaultAdminRoute(roleCode)}
        notice="Bạn không có quyền truy cập màn hình này."
      />
    )
  }

  return (
    <AdminProvider session={session}>
      <Outlet />
    </AdminProvider>
  )
}
