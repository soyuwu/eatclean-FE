import { CartView } from '../features/cart-checkout'
import { CustomerLayout } from '../shared/layouts'

export function CartCustomizePage() {
  return (
    <CustomerLayout title="Chỉnh sửa món & Đặt hàng" showBack>
      <CartView />
    </CustomerLayout>
  )
}
