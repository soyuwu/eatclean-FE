import { RegisterView } from '../features/auth-account'
import { CustomerLayout } from '../shared/layouts'

export function RegisterPage() {
  return (
    <CustomerLayout title="Đăng ký" showBack>
      <RegisterView />
    </CustomerLayout>
  )
}
