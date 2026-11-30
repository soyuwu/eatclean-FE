import { CheckoutPaymentView } from '../features/cart-checkout'
import { CustomerLayout } from '../shared/layouts'

export function CheckoutPage() {
  return (
    <CustomerLayout title="Thanh toán VietQR" showBack hideMobileTabBar>
      <CheckoutPaymentView />
    </CustomerLayout>
  )
}
