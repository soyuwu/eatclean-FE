import { AccountDashboardView } from '../features/auth-account'
import { CustomerLayout } from '../shared/layouts'

export function AccountPage() {
  return (
    <CustomerLayout title="Tài khoản">
      <AccountDashboardView />
    </CustomerLayout>
  )
}
