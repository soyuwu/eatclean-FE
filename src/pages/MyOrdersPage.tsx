import { MyOrdersListView } from '../features/my-orders'
import { CustomerLayout } from '../shared/layouts'

export function MyOrdersPage() {
  return (
    <CustomerLayout title="Đơn của tôi">
      <MyOrdersListView />
    </CustomerLayout>
  )
}
