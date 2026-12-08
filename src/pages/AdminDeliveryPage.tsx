import { AdminDeliveryDispatchView } from '../features/admin-delivery-dispatch'
import { useAdminContext } from '../shared/admin/AdminContext'
import { AdminLayout } from '../shared/layouts'

export function AdminDeliveryPage() {
  const { deliveryDate, searchKeyword } = useAdminContext()

  return (
    <AdminLayout breadcrumb="Vận hành / Giao hàng">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <h1 className="ec-page-title">Điều phối giao hàng</h1>
        <AdminDeliveryDispatchView
          deliveryDate={deliveryDate}
          searchKeyword={searchKeyword}
        />
      </div>
    </AdminLayout>
  )
}
