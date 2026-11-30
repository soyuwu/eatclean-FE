import { LoginView } from '../features/auth-account'
import { CustomerLayout } from '../shared/layouts'

export function LoginPage() {
  return (
    <CustomerLayout title="Đăng nhập" showBack>
      <LoginView />
    </CustomerLayout>
  )
}
