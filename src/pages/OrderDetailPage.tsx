import { OrderDetailView } from '../features/my-orders'
import { CustomerLayout } from '../shared/layouts'

export function OrderDetailPage() {
  return (
    <CustomerLayout title="Chi tiết đơn hàng" showBack>
      <OrderDetailView />
    </CustomerLayout>
  )
}
