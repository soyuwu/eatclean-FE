import { ShoppingCartView } from '../features/cart-checkout'
import { CustomerLayout } from '../shared/layouts'

export function CartPage() {
  return (
    <CustomerLayout title="Giỏ hàng">
      <ShoppingCartView />
    </CustomerLayout>
  )
}
