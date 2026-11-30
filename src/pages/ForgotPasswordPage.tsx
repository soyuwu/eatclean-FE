import { ForgotPasswordView } from '../features/auth-account'
import { CustomerLayout } from '../shared/layouts'

export function ForgotPasswordPage() {
  return (
    <CustomerLayout title="Quên mật khẩu" showBack>
      <ForgotPasswordView />
    </CustomerLayout>
  )
}
